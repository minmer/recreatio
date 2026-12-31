/**
 * ORBIS — WHO ELSE MAY HAVE LEARNED IN AN EARLIER WORLD WITH THIS BROWSER, and what somebody said about them here: asked by the way a progress
 * comes along (`brought.ts`) and by the choice of the learner (`openSession.ts`). Only read: looking never makes anything at the service.
 */

import { answeredThere, holderKey, localProgress, type Holder } from '../../cogita/learn';
import { holderOfMe, seatHere } from '../../cogita/holders';
import { noteNothing, nothingThere } from '../../cogita/nothingThere';
import { loadMe } from '../../core/me';
import { whoNow, WorkspaceError } from '../../core/session';
import { freshSeat } from '../../seats/seatKeep';
import { notAnswered, seatsToTry, unlockSeat } from '../../seats/seatUnlock';
import { noteVisit, visitNote, visitNotes } from '../../core/visit';
import type { LayerId } from '../core/types';
import { isNo } from '../store/faults';
import { isVisit } from '../store/place';

/** `me`: the learner. `person`: another person of the account. `link`: the person of a personal link. `browser`: nobody was signed in. */
export type SourceKind = 'me' | 'person' | 'link' | 'browser';
export interface Someone { readonly holder: Holder; readonly kind: SourceKind; readonly name: string | null; readonly later?: () => Holder; readonly token?: string }

/** So many links are asked at once; a browser of a family or a school may hold more, and every one of them is asked. */
const AT_ONCE = 6;
async function inTurns<T, R>(list: readonly T[], one: (x: T) => Promise<R>, heard: () => void): Promise<R[]> {
  const out: R[] = [];
  for (let at = 0; at < list.length; at += AT_ONCE) { out.push(...await Promise.all(list.slice(at, at + AT_ONCE).map(one))); heard(); }
  return out;
}
const QUIET = (): void => undefined;

type Seat = Omit<Someone, 'holder'> & { readonly holder: Holder | null; readonly later: () => Holder; readonly token: string };

/** The persons of all links this browser holds, the ones of this page first. A link whose person never learned has no `holder` yet, only `later`. `missed`: of one or more nobody can say now. `heard`: some have answered. */
export async function seatsHere(heard: () => void = QUIET): Promise<{ readonly seats: readonly Seat[]; readonly missed: boolean }> {
  let missed = false;
  const all = await inTurns(seatsToTry(), async (token): Promise<Seat[]> => {
    if (!await unlockSeat(token).catch(() => false) && notAnswered(token)) { missed = true; return []; }
    const seat = await seatHere(token).catch((e: unknown) => { if (e instanceof WorkspaceError && !isNo(e)) missed = true; return null; });
    return seat === null ? [] : [{ ...seat, token, kind: 'link' }];
  }, heard);
  return { seats: all.flat(), missed };
}

/**
 * Everybody but the learner whose answers this browser could read. A learner without an account keeps to themselves: their place here is open. A visit
 * (`store/place.ts`) begins with nothing, so it is asked about what somebody learned in this browser without signing in, and about nobody with a name.
 */
export async function othersHere(learner: Holder, from: LayerId): Promise<readonly Someone[]> {
  const visit = isVisit(learner);
  if (learner.kind === 'local' && !visit) return [];
  const out: Someone[] = [];
  if (learner.kind === 'role') {
    const who = whoNow(), me = who === null ? null : await loadMe(who).catch(() => null);
    for (const r of me?.roles ?? []) if (r.kind === 'person' && r.id !== learner.roleId) out.push({ holder: holderOfMe(me!, r.id), kind: 'person', name: me!.names.get(r.id) ?? null });
  }
  const local = `local:${from}:l:`;
  for (const { key } of await localProgress(from).catch(() => [])) out.push({ holder: { kind: 'local', id: key.slice(local.length) }, kind: 'browser', name: null });
  if (visit) return out;
  for (const { holder, kind, name } of (await seatsHere()).seats) if (holder !== null && holderKey(holder) !== holderKey(learner)) out.push({ holder, kind, name });
  return out;
}

/* -- What somebody said, on this device ------------------------------------------------------------------------------------------------ */

const kept = (key: string): string | null => { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } };
const keep = (key: string, value: string | null): void => { try { if (value === null) globalThis.localStorage?.removeItem(key); else globalThis.localStorage?.setItem(key, value); } catch { /* as long as the tab */ } };

/** What is said in a visit is forgotten with it (`core/visit.ts`). */
const keptOf = (learner: Holder, key: string): string | null => (isVisit(learner) ? visitNote(key) : kept(key));
const keepOf = (learner: Holder, key: string, value: string | null): void => (isVisit(learner) ? noteVisit(key, value) : keep(key, value));

/** Whose answer it is: of an account, or of whoever uses this browser without one. */
const sayer = (learner: Holder): string => (learner.kind === 'role' ? holderKey(learner) : 'here');
const notMe = (learner: Holder, line: string): string => `recreatio.orbis.carry-not-me:${sayer(learner)}:${line}`;
export const saidNotMe = (learner: Holder, line: string): boolean => keptOf(learner, notMe(learner, line)) !== null;
export const sayNotMe = (learner: Holder, line: string, on: boolean): void => keepOf(learner, notMe(learner, line), on ? '1' : null);

/** Without an account nobody else is ever looked for (`othersHere`), so what was said has to be found by its name. Back: how many. */
export function saidHere(forget = false): number {
  const visited = visitNotes('recreatio.orbis.carry-not-me:here:');
  if (forget) for (const k of visited) noteVisit(k, null);
  try {
    const store = globalThis.localStorage, keys = Array.from({ length: store?.length ?? 0 }, (_, i) => store.key(i) ?? '').filter((k) => k.startsWith('recreatio.orbis.carry-not-me:here:'));
    if (forget) for (const k of keys) store.removeItem(k);
    return keys.length + visited.length;
  } catch { return visited.length; }
}

/**
 * Somebody opened this very link just now: that is the person, whatever was said here before. Once for each opening, so that "That is not me" after it holds.
 */
let opened: ReturnType<typeof freshSeat> = null;
function openedAgain(token: string, line: string): void {
  const fresh = freshSeat();
  if (fresh === null || fresh === opened || fresh.token !== token) return;
  opened = fresh;
  const said = `recreatio.orbis.carry-not-me:here:${line}`;
  keep(said, null);
  noteVisit(said, null);
}

const later = (learner: Holder, world: LayerId, line: string): string => `recreatio.orbis.carry-later:${world}:${sayer(learner)}:${line}`;
export const saidLater = (learner: Holder, world: LayerId, line: string): boolean => keptOf(learner, later(learner, world, line)) !== null;
export const sayLater = (learner: Holder, world: LayerId, line: string, at: number | null): void => keepOf(learner, later(learner, world, line), at === null ? null : String(at));

/** DID THEY LEARN THERE? `null`: nobody can say now. */
export async function learnedThere(holder: Holder, from: LayerId, now: number): Promise<boolean | null> {
  const line = holderKey(holder);
  if (holder.kind !== 'local' && nothingThere(from, line, now)) return false;
  const any = await answeredThere(holder, from).catch(() => null);
  if (holder.kind !== 'local' && any !== null) noteNothing(from, line, any ? null : now);
  return any;
}

/** Who learns in a world on this device without an account, as it was last: the person of a link. */
const chosen = (world: LayerId): string => `recreatio.orbis.learner:${world.toLowerCase()}`;
export const learnerChosen = (world: LayerId): string | null => kept(chosen(world));
export const chooseLearner = (world: LayerId, line: string | null): void => keep(chosen(world), line);

export interface Candidate { readonly line: string; readonly name: string | null }
/** `one` null: nobody of a link, and that is certain. `ask`: several learned here, somebody has to say who it is. `unsure`: of one or more nobody can say now. */
export type LinkFound = { readonly one: { readonly holder: Holder; readonly name: string | null } | null } | { readonly ask: readonly Candidate[] } | { readonly unsure: true };

/**
 * NOBODY IS SIGNED IN (`learned`): the person of a held link who learned here or in the earlier world goes on learning as themselves, not in the open
 * place of this browser; the same one as last time, and if there are several, whoever sits here says who. "Nobody" is said only where the service has
 * answered about every link, however many there are: whoever holds one and has a bad network must not learn in a visit that ends with the tab.
 */
export async function linkLearner(world: LayerId, from: LayerId | null, reads: (token: string) => Promise<boolean | null>, now: number, learned = true, heard: () => void = QUIET): Promise<LinkFound> {
  const { seats, missed } = await seatsHere(heard), everybody = seats.map((s) => { const holder = s.holder ?? s.later(); return { s, holder, line: holderKey(holder) }; });
  for (const { s, line } of everybody) openedAgain(s.token, line);
  const all = everybody.filter((x) => !saidNotMe(x.holder, x.line));
  const before = learned ? learnerChosen(world) : null, same = all.find((x) => x.line === before);
  if (same !== undefined) return { one: { holder: same.holder, name: same.s.name } };
  if (before !== null && missed) return { unsure: true };
  const didLearn = async (x: typeof all[number]): Promise<boolean | null> => {
    if (!learned || x.s.holder === null) return false;
    const there = await answeredThere(x.holder, world).catch(() => null);
    if (there === true || from === null) return there;
    const earlier = await learnedThere(x.holder, from, now);
    return earlier === false ? there : earlier;
  };
  const said = await inTurns(all, async (x) => { const [opens, did] = await Promise.all([reads(x.s.token), didLearn(x)]); return { ...x, opens, learned: did }; }, heard);
  const those = said.filter((x) => x.learned === true), open = missed || said.some((x) => x.learned === null || x.opens === null);
  if (those.length > 1) return { ask: those.map((x) => ({ line: x.line, name: x.s.name })) };
  if (those.length === 0 && open) return { unsure: true };
  const one = those[0] ?? said.find((x) => x.opens);
  if (one === undefined) return { one: null };
  /* Another one may have learned here, too: then the next time asks again. */
  if (one.learned === true && !open) chooseLearner(world, one.line);
  return { one: { holder: one.holder, name: one.s.name } };
}

/** Said when asked: this one, or (`null`) none of them. */
export function whoLearns(world: LayerId, asked: readonly Candidate[], line: string | null): void {
  chooseLearner(world, line);
  if (line === null) for (const one of asked) sayNotMe({ kind: 'local', id: '' }, one.line, true);
}
/** THAT IS NOT ME: the learner of an opened world. */
export function notThisOne(world: LayerId, holder: Holder): void {
  sayNotMe(holder, holderKey(holder), true);
  chooseLearner(world, null);
}
