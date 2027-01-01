/**
 * ORBIS STORE — THE ANSWERS AND WINS OF ONE LEARNER (documentation/orbis/ARCHITECTURE.md section 5). They are the truth, everything else is
 * computed from them. The way is the one of Cogita (`cogita/learn.ts`: the same batches, seals, endpoints and the same waiting place), with a
 * body of its own (`orbis: 1`): neither reader takes the other's.
 *
 *   where     an answer under the collection its QUESTION comes from, a win under the opened world
 *   to whom   only the learner's own area, sealed for the learner alone (`holderOnly`): the owner of a base gets nothing, not even a number
 *   here      every answer lies on this device at once (`journal.ts`)
 *   when      at 20 waiting answers, after 20 seconds, on leaving; without a network they wait sealed on this device
 *   devices   the union by id; nothing computed is ever sent
 *   restored  answers the service had and has lost (a backup) go out once more: `pull`, `sendLost` (DECISIONS D84)
 *   without an account   in this browser, taken along after signing in (`adoptHere`); a visit only in this tab (`place.ts`)
 *   brought along        what an earlier world left (`carried.ts`) goes the same way as answers and wins
 *   chosen in part       so do what was switched on, and wins over a part of a tower (`choice.ts`)
 */

import { holderKey, holderOnly, loadEverySeatBatch, loadOwnBatches, allPages, openOwn, postBatches, sealBatch, type Holder, type SealedBatch, type StoredBatch } from '../../cogita/learn';
import { ownPlace, personalArea } from '../../cogita/holders';
import { seatPlaceFor } from '../../cogita/answersTo';
import { askSince, keepLearnerCopy, openLearnerCopy, stale } from '../../cogita/learnerCopy';
import { idbDelete, idbGet, idbKeys, idbPut } from '../../core/idb';
import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import { Unreachable, WorkspaceError } from '../../core/session';
import { isChallenge, loadPortal } from '../../seats/seat';
import { layerOf } from '../core/ids';
import type { Answer, LayerId, Win } from '../core/types';
import { bodies, layerOfQuestion, readAnswer, readBody, readWin, type Body, type Kept, type StoredAnswer, type StoredWin } from './answers';
import { activeOf, NO_PAST, partsOf, pastOf, readCarried, wholeOnes, type CarriedRecord, type Past, type StoredCarried } from './carried';
import { laterChoice, readScope, type DocChoice, type StoredScope } from './choice';
import { Journal, notedHere, notedOf } from './journal';
import { DEVICE, placeOf, type Place } from './place';

export { bodies, layerOfQuestion, readAnswer, readWin, type StoredAnswer, type StoredWin } from './answers';

type Known = Exclude<Holder, { kind: 'local' }>;

const AT_MOST = 20;
const SOON = 20_000;
const POST_AT_ONCE = 40;

/* -- The waiting place -------------------------------------------------------------------------------------------- */

/*
 * In the same store as the waiting answers of Cogita (`outbox`), under a sign of its own: the service refuses a whole request for one batch it
 * does not take, and neither part may hold up the other.
 */
const BOX = 'orbis:';
const boxOf = (holder: Holder): string => `${BOX}${holderKey(holder)}:`;

async function waitingOf(holder: Holder): Promise<SealedBatch[]> {
  const out: SealedBatch[] = [];
  for (const key of await idbKeys('outbox', boxOf(holder))) { const one = await idbGet<SealedBatch>('outbox', key); if (one !== null) out.push(one); }
  return out;
}
const asStored = (b: SealedBatch): StoredBatch => ({ ...b, holderRoleId: b.holderRoleId ?? null, holderSeatId: null, key: b.keyForHolder, createdAt: '' });

/** Send what waits. A refused batch goes alone and waits on; the others go. Back: the last refusal (`null`: none). */
async function sendWaiting(holder: Known, going: Map<string, Promise<void>>): Promise<WorkspaceError | null> {
  const slot = holderKey(holder);
  let refused: WorkspaceError | null = null;
  const run = (going.get(slot) ?? Promise.resolve()).then(async () => {
    const post = async (batches: readonly SealedBatch[]): Promise<void> => {
      const done = await postBatches(holder, batches);
      for (const id of done.stored) await idbDelete('outbox', `${boxOf(holder)}${id}`);
    };
    const all = await waitingOf(holder);
    for (let at = 0; at < all.length; at += POST_AT_ONCE) {
      const part = all.slice(at, at + POST_AT_ONCE);
      try { await post(part); } catch (e) {
        if (!(e instanceof WorkspaceError)) throw e;
        if (e instanceof Unreachable) return;
        /* The whole service or the limit of the day, not one of these batches: everything waits. */
        if (busy(e)) { refused = e; return; }
        if (part.length === 1) { refused = e; continue; }
        for (const one of part) {
          try { await post([one]); } catch (alone) {
            if (!(alone instanceof WorkspaceError)) throw alone;
            if (alone instanceof Unreachable) return;
            refused = alone;
          }
        }
      }
    }
  });
  going.set(slot, run.catch(() => undefined));
  await run;
  return refused;
}
const GOING = new Map<string, Promise<void>>();
function busy(e: WorkspaceError): boolean {
  const { status } = e as { status?: unknown };
  return typeof status === 'number' && (status === 401 || status === 429 || status >= 500);
}

/** After signing in or when the network is back: what waits for persons of this account goes out, although no world is open. */
export async function flushWaitingOrbis(): Promise<void> {
  const roles = new Set((await idbKeys('outbox', `${BOX}r:`)).map((key) => key.split(':')[2] ?? '').filter((id) => id !== ''));
  for (const roleId of roles) {
    await sendWaiting({ kind: 'role', roleId, wrapPublicKey: new Uint8Array(0), wrapPrivate: () => Promise.reject(new Error('Not needed.')) }, GOING).catch(() => null);
  }
}

/* -- Without an account ------------------------------------------------------------------------------------------- */

const hereKey = (library: LayerId, holder: Holder): string => `orbis:${library}:${holderKey(holder)}`;
const union = <X extends { readonly id: string }>(...lists: readonly (readonly X[])[]): X[] => [...new Map(lists.flat().map((x) => [x.id, x])).values()];
const usable = <X>(list: readonly unknown[], read: (raw: unknown) => X | null): X[] => list.map(read).filter((x): x is X => x !== null);

/*
 * What was brought along lies under a name of its own: a program that does not know it writes the answers back without what it cannot read.
 */
const PAST = 'orbis-past:';
const pastKey = (library: LayerId, holder: Holder): string => `${PAST}${library}:${holderKey(holder)}`;
const pastHere = (raw: unknown, library: LayerId): StoredCarried[] => usable((raw as { readonly carried?: readonly unknown[] } | null | undefined)?.carried ?? [], (one) => readCarried(one, library));

/* What was chosen and won in part: likewise, for the same reason. */
const SCOPE = 'orbis-scope:';
const scopeKey = (library: LayerId, holder: Holder): string => `${SCOPE}${library}:${holderKey(holder)}`;
const scopeHere = (raw: unknown): StoredScope[] => usable((raw as { readonly scope?: readonly unknown[] } | null | undefined)?.scope ?? [], readScope);

/** Read, added and written in one step (`idbUpdate`): several tabs of a browser learn beside each other, and none may write over another. */
const keepHere = (library: LayerId, holder: Holder, answers: readonly StoredAnswer[], wins: readonly StoredWin[]): Promise<boolean> => placeOf(holder).update(hereKey(library, holder), (raw): Body => {
  const had = readBody(raw);
  return { v: 1, kind: 'answers', orbis: 1, answers: union(usable(had?.answers ?? [], readAnswer), answers), wins: union(usable(had?.wins ?? [], readWin), wins) };
});
/** Takes away exactly these; what another tab has added meanwhile stays. */
const dropHere = (library: LayerId, holder: Holder, ids: ReadonlySet<string>): Promise<boolean> => placeOf(holder).update(hereKey(library, holder), (raw): Body | undefined => {
  const had = readBody(raw);
  const answers = usable(had?.answers ?? [], readAnswer).filter((a) => !ids.has(a.id)), wins = usable(had?.wins ?? [], readWin).filter((w) => !ids.has(w.id));
  return answers.length + wins.length === 0 ? undefined : { v: 1, kind: 'answers', orbis: 1, answers, wins };
});

const keepPast = (library: LayerId, holder: Holder, carried: readonly StoredCarried[]): Promise<boolean> =>
  placeOf(holder).update(pastKey(library, holder), (raw) => ({ v: 1, carried: union(pastHere(raw, library), carried) }));
const dropPast = (library: LayerId, holder: Holder, ids: ReadonlySet<string>): Promise<boolean> => placeOf(holder).update(pastKey(library, holder), (raw) => {
  const carried = pastHere(raw, library).filter((c) => !ids.has(c.id));
  return carried.length === 0 ? undefined : { v: 1, carried };
});

const keepScope = (library: LayerId, holder: Holder, scope: readonly StoredScope[]): Promise<boolean> =>
  placeOf(holder).update(scopeKey(library, holder), (raw) => ({ v: 1, scope: union(scopeHere(raw), scope) }));
const dropScope = (library: LayerId, holder: Holder, ids: ReadonlySet<string>): Promise<boolean> => placeOf(holder).update(scopeKey(library, holder), (raw) => {
  const scope = scopeHere(raw).filter((s) => !ids.has(s.id));
  return scope.length === 0 ? undefined : { v: 1, scope };
});

interface Here { readonly library: LayerId; readonly id: string; readonly answers: StoredAnswer[]; readonly wins: StoredWin[]; readonly carried: StoredCarried[]; readonly scope: StoredScope[] }
async function allHere(place: Place): Promise<Here[]> {
  const places = new Map<string, { readonly library: LayerId; readonly id: string }>();
  for (const key of [...await place.keys('orbis:'), ...await place.keys(PAST), ...await place.keys(SCOPE)]) { const [, library, sort, id] = key.split(':'); if (sort === 'l' && library !== undefined && id !== undefined) places.set(`${library}:${id}`, { library, id }); }
  for (const one of await notedHere(place)) places.set(`${one.library}:${one.id}`, one);
  const out: Here[] = [];
  for (const { library, id } of places.values()) {
    const holder: Holder = { kind: 'local', id };
    const had = readBody(await place.get(hereKey(library, holder))), noted = await new Journal(holder).read(library);
    const answers = union(usable(had?.answers ?? [], readAnswer), usable(noted.answers, readAnswer)), wins = union(usable(had?.wins ?? [], readWin), usable(noted.wins, readWin));
    const carried = union(pastHere(await place.get(pastKey(library, holder)), library), pastHere(noted, library));
    const scope = union(scopeHere(await place.get(scopeKey(library, holder))), scopeHere(noted));
    if (answers.length + wins.length + carried.length + scope.length > 0) out.push({ library, id, answers, wins, carried, scope });
  }
  return out;
}

/** What was learned in this browser without an account (`place`: or in this visit): per collection how much. */
export const learnedHere = async (place: Place = DEVICE): Promise<{ readonly library: LayerId; readonly answers: number; readonly wins: number; readonly carried: number }[]> =>
  (await allHere(place)).map(({ library, answers, wins, carried }) => ({ library, answers: answers.length, wins: wins.length, carried: carried.length }));

/**
 * TAKE IT ALONG after signing in. Everything is sealed into the waiting place first, only then it leaves the open place; ids stay, so a
 * second attempt after an interruption doubles nothing. Only what was taken leaves it: another tab may be learning on. Back: how many answers
 * and wins.
 */
export async function adoptHere(holder: Known, place: Place = DEVICE): Promise<number> {
  const here = await allHere(place), areaId = here.length === 0 ? null : await ownArea(holder, true);
  if (areaId === null) return 0;
  let n = 0;
  for (const { library, id, answers, wins, carried, scope } of here) {
    let whole = true;
    for (const body of bodies(answers, wins, carried, scope)) if (!await put(holder, areaId, library, body)) { whole = false; break; }
    if (!whole) continue;
    const local: Holder = { kind: 'local', id }, ids = new Set([...answers, ...wins, ...carried, ...scope].map((x) => x.id));
    await dropHere(library, local, ids);
    await dropPast(library, local, ids);
    if (scope.length > 0) await dropScope(library, local, ids);
    await new Journal(local).drop(library, ids);
    n += ids.size - scope.length;
  }
  await sendWaiting(holder, GOING);
  return n;
}

/* -- A place linked with an account -------------------------------------------------------------------------------- */

type PlaceHolder = Extract<Holder, { kind: 'seat' }>;
/** What a place learned: from the service, and what lies here and was not sent yet. `docs`: the collections in which it set something (goals, the place on the map). */
export async function atPlace(seat: PlaceHolder): Promise<{ readonly by: ReadonlyMap<LayerId, Fresh>; readonly docs: ReadonlySet<LayerId>; readonly complete: boolean }> {
  const by = new Map<LayerId, Fresh>(), docs = new Set<LayerId>();
  const add = (library: LayerId, kept: Kept): void => {
    const had = by.get(library) ?? { answers: [], wins: [], carried: [], scope: [] };
    by.set(library, {
      answers: union(had.answers, usable(kept.answers, readAnswer)), wins: union(had.wins, usable(kept.wins, readWin)), carried: union(had.carried, pastHere(kept, library)), scope: union(had.scope, scopeHere(kept))
    });
  };
  const open = async (batch: StoredBatch): Promise<void> => {
    const raw = await openOwn(seat, batch), kept = readBody(raw), library = batch.libraryId.toLowerCase();
    if (kept === null) return;
    if (batch.kind === 'values') docs.add(library); else add(library, kept);
  };
  const { complete } = await allPages((after) => loadEverySeatBatch(seat.token, after, ['answers', 'values']), async (batches) => { for (const batch of batches) await open(batch); });
  for (const batch of await waitingOf(seat)) await open(asStored(batch));
  for (const library of await notedOf(seat)) add(library.toLowerCase(), await new Journal(seat).read(library));
  return { by, docs, complete };
}

/**
 * WHAT A PLACE LEARNED, FOR THE PERSON IT WAS LINKED WITH (`placeAlong.ts`). Only what the person does not have is sealed for them, so it may be done again
 * and again. `whole`: all of it is at the service under their name; else begin again later. `layers`: the collections it is about.
 */
export async function adoptPlace(seat: PlaceHolder, holder: Extract<Holder, { kind: 'role' }>): Promise<{ readonly layers: LayerId[]; readonly whole: boolean }> {
  const { by, docs, complete } = await atPlace(seat);
  const layers = [...new Set([...by.keys(), ...docs])];
  if (layers.length === 0) return { layers, whole: complete };
  const areaId = await ownArea(holder, true);
  if (areaId === null) return { layers, whole: false };
  let whole = complete;
  for (const [library, all] of by) {
    const mine = new Set<string>();
    const know = async (batch: StoredBatch): Promise<void> => { const kept = readBody(await openOwn(holder, batch)); if (kept !== null) for (const id of idsOf(kept)) mine.add(id); };
    const had = await allPages((after) => loadOwnBatches(holder, library, null, after, ['answers']), async (batches) => { for (const batch of batches) if (batch.kind === 'answers') await know(batch); });
    if (!had.complete) { whole = false; continue; }
    for (const batch of await waitingOf(holder)) if (batch.libraryId.toLowerCase() === library) await know(asStored(batch));
    const missing = <X extends { readonly id: string }>(list: readonly X[]): X[] => list.filter((x) => !mine.has(x.id));
    for (const body of bodies(missing(all.answers), missing(all.wins), missing(all.carried), missing(all.scope))) if (!await put(holder, areaId, library, body)) whole = false;
  }
  await sendWaiting(holder, GOING);
  const left = await waitingOf(holder);
  return { layers, whole: whole && !left.some((batch) => by.has(batch.libraryId.toLowerCase())) };
}

/* -- Sealing ------------------------------------------------------------------------------------------------------ */

/** The learner's own area — `null`: there is none, then nothing goes out. Never the area of a base. `make`: there is something to keep, so an
 *  account without a private area gets one. */
export async function ownArea(holder: Known, make = false): Promise<string | null> {
  if (holder.kind === 'role') return make ? ownPlace() : personalArea();
  const portal = await loadPortal(holder.token);
  if (isChallenge(portal)) return null;
  const minis = portal.grants.filter((g) => (g.virtualAreaId ?? '') !== '').map((g) => ({ areaId: g.areaId, virtualAreaId: g.virtualAreaId! }));
  return seatPlaceFor(null, minis, portal.areaId).place.areaId;
}

/** Seal a batch and lay it into the waiting place. `false`: this browser keeps nothing. */
async function put(holder: Known, areaId: string, library: LayerId, body: Body, waits?: (batchId: string) => void): Promise<boolean> {
  const batch = await sealBatch(library, holder, holderOnly({ areaId, intake: null }), body as unknown as Parameters<typeof sealBatch>[3]);
  if (await idbPut('outbox', `${boxOf(holder)}${batch.batchId}`, batch)) { waits?.(batch.batchId); return true; }
  /* No place on this device: straight out, or it stays in the memory. */
  try { return (await postBatches(holder, [batch])).stored.length > 0; } catch (e) { if (e instanceof WorkspaceError) return false; throw e; }
}

type Lists = Pick<Body, 'answers' | 'wins' | 'carried' | 'scope'>;

/* -- The learner in one world -------------------------------------------------------------------------------------- */

/** `wins`: of a base, by id — this world does not count them, but the copy of the base must not lose them. */
interface Fresh { answers: StoredAnswer[]; wins: StoredWin[]; carried: StoredCarried[]; scope: StoredScope[] }
const nothingFresh = (): Fresh => ({ answers: [], wins: [], carried: [], scope: [] });
interface Source {
  since: string | null;
  wholeAt: number;
  readonly wins: Map<string, StoredWin>;
  /** Likewise what was chosen there and won in part. */
  readonly scope: Map<string, StoredScope>;
  /** The state given up for a restored backup, as far as the layer knows of one: everything is read once more since then. */
  restored: number;
  /** When the newest batch known here was stored (the service's time). It must be there at every reading. */
  last: number | null;
  /** Everything was read by a program that knows what was brought along. Until then no copy may say so. */
  carried: boolean;
  /** … and that knows the list `scope`. */
  scoped: boolean;
}

/** In the learner's copy, beside its content: the restoring after which everything was read, and `Source.last`. */
const RESTORED = 'restored', LAST = 'last';
/** Written by a program that knows what was brought along: the copy of an older one lacks it although the batches were read. */
const CARRIED = 'carried';
/** The same for the list `scope`. */
const SCOPED = 'scope';
const idsOf = (kept: Kept): Set<string> => new Set([...kept.answers, ...kept.wins, ...kept.carried ?? [], ...kept.scope ?? []].map((x) => (x as { readonly id?: unknown } | null)?.id).filter((id): id is string => typeof id === 'string'));

export class OrbisLearner {
  /** By id, the ones of every layer of this world. */
  readonly answers = new Map<string, StoredAnswer>();
  readonly wins = new Map<string, StoredWin>();
  /** What was brought along from earlier worlds, part by part, under the collection it belongs to. */
  private readonly carried = new Map<string, { readonly library: LayerId; readonly part: StoredCarried }>();
  /** What was chosen in this world and won over a part of a tower, by id. */
  private readonly scope = new Map<string, StoredScope>();
  /** The wins over a part, as `wins`. */
  readonly parts = new Map<string, Win>();
  /** The newest choice in the batches. `null`: none was ever made here. */
  choice: DocChoice | null = null;
  /** Batches that wait on this device. */
  waiting = 0;
  /** Answers of this tab that have not arrived at the service. */
  get unsent(): number { return this.freshAnswers + [...this.going.values()].reduce((n, of) => n + of, 0); }
  /** Batch → how many answers of this tab lie in it, while it waits. */
  private readonly going = new Map<string, number>();
  /** Why the service does not take them (`null`: it does, or only the network is missing). */
  problem: string | null = null;
  /** Everything the service has was read. */
  whole = false;

  private readonly sources = new Map<LayerId, Source>();
  /** Not in a batch yet, by the collection they belong to. They lie in the journal. */
  private fresh = new Map<LayerId, Fresh>();
  private readonly journal: Journal;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private area: string | null = null;
  private readonly listeners = new Set<() => void>();
  private sign: readonly [number, number] = [0, 0];

  /**
   * `world`: the opened layer; `layers`: it and everything beneath it (`Stack.layers`); `restored`: `restoredIn` (`older.ts`) of each;
   * `made`: those made from an earlier world, only there anything can be brought along. `filters`: something can be chosen in this world, or
   * was. Then a copy an older program wrote is not enough: it may lack what was chosen and won in part, and everything is read once more.
   */
  constructor(readonly world: LayerId, layers: readonly LayerId[], readonly holder: Holder, restored: ReadonlyMap<LayerId, number> = new Map(), private readonly made: ReadonlySet<LayerId> = new Set(), private readonly filters = false) {
    this.journal = new Journal(holder);
    for (const one of new Set([...layers, world])) this.sources.set(one, { since: null, wholeAt: 0, wins: new Map(), scope: new Map(), restored: restored.get(one) ?? -1, last: null, carried: false, scoped: false });
  }

  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { for (const one of [...this.listeners]) one(); }

  /** The same for the same set of answers and wins, in whatever order they came: whether something computed still fits (`kept.ts`). */
  get mark(): string { return `${this.answers.size}.${this.wins.size}.${(this.sign[0] >>> 0).toString(36)}${(this.sign[1] >>> 0).toString(36)}`; }

  /* -- Brought along from an earlier world --------------------------------------------------------------------- */

  /** Every whole record of a collection, also those that count no more. */
  records(library: LayerId): CarriedRecord[] { return wholeOnes([...this.carried.values()].filter((c) => c.library === library).map((c) => c.part)); }
  private known: Past | null = null;
  /** What counts of it now. */
  get past(): Past { return this.known ??= this.carried.size === 0 ? NO_PAST : this.pastWith(null); }
  /** What would count with one more record of the opened world. */
  pastWith(more: CarriedRecord | null): Past {
    return pastOf([...this.sources.keys()].flatMap((l) => activeOf([...this.records(l), ...(more !== null && l === this.world ? [more] : [])])).sort((a, b) => a.at - b.at), (r) => Object.keys(r.towers).some((t) => layerOf(t) === this.world));
  }
  /** ONE RECORD: it counts at once and goes out with what waits. */
  bring(library: LayerId, record: CarriedRecord): void {
    const fresh = this.freshOf(library);
    for (const part of partsOf(record, newId)) {
      this.carried.set(part.id, { library, part });
      fresh.carried.push(part);
      this.journal.note(library, 'carried', part);
    }
    this.known = null;
    this.changed();
    this.soon();
  }

  /* -- Chosen, and won in part --------------------------------------------------------------------------------- */

  private takeScope(one: StoredScope): void {
    if (this.scope.has(one.id)) return;
    this.scope.set(one.id, one);
    if (one.win !== undefined) { this.parts.set(one.id, one.win); this.note(one.id); }
    if (one.choice !== undefined) this.choice = laterChoice(this.choice, one.choice);
  }
  private addScope(one: StoredScope): void {
    this.takeScope(one);
    this.freshOf(this.world).scope.push(one);
    this.journal.note(this.world, 'scope', one);
    this.changed();
    this.soon();
  }
  /** A win over a part of a tower (`Win.of`). */
  part(win: Win): string {
    const one = readScope({ id: newId(), win });
    if (one === null) throw new Error(`Orbis: no part of a tower "${win.tower}".`);
    this.addScope(one);
    return one.id;
  }
  /** SWITCHED ON: whatever was chosen last and has not gone out yet need not go out any more. */
  choose(choice: DocChoice): void {
    const { scope } = this.freshOf(this.world), old = scope.filter((s) => s.choice !== undefined);
    if (old.length > 0) {
      scope.splice(0, scope.length, ...scope.filter((s) => s.choice === undefined));
      void this.journal.drop(this.world, old.map((s) => s.id));
    }
    this.addScope({ id: newId(), choice });
  }

  private take(library: LayerId, kept: Kept): boolean {
    const before = this.answers.size + this.wins.size + this.carried.size + this.scope.size;
    if (library === this.world) for (const s of scopeHere(kept)) this.takeScope(s);
    else { const its = this.sources.get(library)?.scope; if (its !== undefined) for (const s of scopeHere(kept)) its.set(s.id, s); }
    for (const c of pastHere(kept, library)) if (!this.carried.has(c.id)) { this.carried.set(c.id, { library, part: c }); this.known = null; }
    for (const a of usable(kept.answers, readAnswer)) if (!this.answers.has(a.id) && layerOfQuestion(a) === library) { this.answers.set(a.id, a); this.note(a.id); }
    /* Wins of a base belong to the base as a world of its own. */
    const other = this.sources.get(library)?.wins ?? new Map<string, StoredWin>(), had = other.size;
    for (const w of usable(kept.wins, readWin)) {
      if (library !== this.world) other.set(w.id, w);
      else if (!this.wins.has(w.id)) { this.wins.set(w.id, w); this.note(w.id); }
    }
    return this.answers.size + this.wins.size + this.carried.size + this.scope.size > before || other.size > had;
  }
  private note(id: string): void {
    const bits = id.replace(/-/g, '').slice(-16);
    this.sign = [this.sign[0] ^ Number.parseInt(bits.slice(0, 8), 16), this.sign[1] ^ Number.parseInt(bits.slice(8), 16)];
  }

  private freshOf(library: LayerId): Fresh { let one = this.fresh.get(library); if (one === undefined) this.fresh.set(library, one = nothingFresh()); return one; }
  private get freshAnswers(): number { return [...this.fresh.values()].reduce((n, one) => n + one.answers.length, 0); }

  /** What another tab, or this one before a crash, had noted and not sent: it counts, and goes out with the next batch. */
  private async found(): Promise<boolean> {
    let came = false;
    for (const [library, source] of this.sources) {
      const noted = await this.journal.read(library);
      const answers = usable(noted.answers, readAnswer).filter((a) => layerOfQuestion(a) === library && !this.answers.has(a.id));
      const wins = usable(noted.wins, readWin).filter((w) => !(library === this.world ? this.wins : source.wins).has(w.id));
      const carried = pastHere(noted, library).filter((c) => !this.carried.has(c.id));
      const scope = scopeHere(noted).filter((s) => !(library === this.world ? this.scope : source.scope).has(s.id));
      if (answers.length + wins.length + carried.length + scope.length === 0) continue;
      came = this.take(library, { answers, wins, carried, scope }) || came;
      const fresh = this.freshOf(library);
      fresh.scope.push(...scope);
      fresh.carried.push(...carried);
      fresh.answers.push(...answers);
      fresh.wins.push(...wins);
    }
    return came;
  }

  /**
   * LOAD: what this device has, then what the service has. Resolves when both are in, or at once with what is here when there is no network
   * (`whole` says it). Call it again for what other devices wrote since.
   */
  async load(): Promise<void> {
    const holder = this.holder;
    if (holder.kind === 'local') {
      for (const one of this.sources.keys()) {
        const had: Kept = { ...readBody(await placeOf(holder).get(hereKey(one, holder))) ?? { answers: [], wins: [] }, carried: pastHere(await placeOf(holder).get(pastKey(one, holder)), one), scope: scopeHere(await placeOf(holder).get(scopeKey(one, holder))) };
        this.take(one, had);
        await this.journal.arrived(one, idsOf(had));
      }
      await this.found();
      this.whole = true;
      this.changed();
      if (this.fresh.size > 0) this.soon();
      return;
    }
    let came = false;
    for (const batch of await waitingOf(holder)) {
      if (!this.sources.has(batch.libraryId)) continue;
      const body = readBody(await openOwn(holder, asStored(batch)));
      if (body !== null) came = this.take(batch.libraryId, body) || came;
    }
    if (holder.kind === 'role') {
      for (const [library, source] of this.sources) {
        const copy = source.since === null ? await openLearnerCopy<Kept>(library, holderKey(holder)) : null;
        if (copy === null || !Array.isArray(copy.kept.answers) || !Array.isArray(copy.kept.wins)) continue;
        came = this.take(library, copy.kept) || came;
        const known = copy.latest[RESTORED] ?? -1, more = source.restored > known || (this.made.has(library) && copy.latest[CARRIED] !== 1) || (this.filters && library === this.world && copy.latest[SCOPED] !== 1);
        source.restored = Math.max(source.restored, known);
        if (more || stale(copy)) continue;
        source.since = askSince(copy);
        source.wholeAt = copy.wholeAt;
        source.last = copy.latest[LAST] ?? null;
        source.carried = copy.latest[CARRIED] === 1;
        source.scoped = copy.latest[SCOPED] === 1;
      }
    }
    came = await this.found() || came;
    if (came) this.changed();
    const read = await Promise.all([...this.sources.keys()].map((library) => this.pull(holder, library)));
    this.whole = read.every((one) => one);
    this.changed();
    void this.flush().catch(() => undefined);
  }

  /** Answers of this tab arrived there, but are not yet in this device's copy. */
  private uncopied = false;
  /**
   * On closing: this device's copies get what was sent since they were written. Otherwise the next opening without a network would not
   * know the last answers. `since` stays, so the next one with a network reads them once more.
   */
  async keepCopies(): Promise<void> {
    const { holder } = this;
    if (holder.kind !== 'role' || !this.uncopied) return;
    this.uncopied = false;
    for (const [library, source] of this.sources) if (source.since !== null) await this.copy(holder, library, source, source.since);
  }
  private async copy(holder: Known, library: LayerId, source: Source, since: string): Promise<void> {
    const kept: Kept = { answers: [...this.answers.values()].filter((a) => layerOfQuestion(a) === library), wins: [...(library === this.world ? this.wins : source.wins).values()], ...this.moreKept(library) };
    await keepLearnerCopy<Kept>(library, holderKey(holder), { v: 1, since, wholeAt: source.wholeAt, latest: { [RESTORED]: source.restored, ...(source.carried ? { [CARRIED]: 1 } : {}), ...(source.scoped ? { [SCOPED]: 1 } : {}), ...(source.last === null ? {} : { [LAST]: source.last }) }, kept }).catch(() => undefined);
  }

  private moreKept(library: LayerId): Pick<Body, 'carried' | 'scope'> {
    const carried = [...this.carried.values()].filter((c) => c.library === library).map((c) => c.part);
    const scope = [...(library === this.world ? this.scope : this.sources.get(library)!.scope).values()];
    return { ...(carried.length === 0 ? {} : { carried }), ...(scope.length === 0 ? {} : { scope }) };
  }

  /** What this device holds of a collection, neither waiting to be sent nor sent only now. */
  private async held(holder: Known, library: LayerId, source: Source): Promise<Lists> {
    const answers = [...this.answers.values()].filter((a) => layerOfQuestion(a) === library), wins = [...(library === this.world ? this.wins : source.wins).values()];
    const { carried = [], scope = [] } = this.moreKept(library);
    if (answers.length + wins.length + carried.length + scope.length === 0) return { answers, wins };
    const waits = idsOf(this.fresh.get(library) ?? { answers: [], wins: [] });
    for (const batch of await waitingOf(holder)) {
      const body = batch.libraryId === library ? readBody(await openOwn(holder, asStored(batch))) : null;
      if (body !== null) for (const id of idsOf(body)) waits.add(id);
    }
    return { answers: answers.filter((a) => !waits.has(a.id)), wins: wins.filter((w) => !waits.has(w.id)), carried: carried.filter((c) => !waits.has(c.id)), scope: scope.filter((s) => !waits.has(s.id)) };
  }
  /**
   * After a COMPLETE reading of everything: what this device holds and the service did not name was lost there. It goes into the waiting place
   * again, under its old ids. A learner cannot delete answers anywhere today, so nothing can come back against their will; whoever builds that
   * has to leave a mark at the service which this asks for. `false`: it could not be laid down, the next reading is a whole one again.
   */
  private async sendLost(holder: Known, library: LayerId, held: Lists, named: ReadonlySet<string>): Promise<boolean> {
    const lost = {
      scope: (held.scope ?? []).filter((s) => !named.has(s.id)), answers: held.answers.filter((a) => !named.has(a.id)), wins: held.wins.filter((w) => !named.has(w.id)), carried: (held.carried ?? []).filter((c) => !named.has(c.id)) };
    if (lost.answers.length + lost.wins.length + lost.carried.length + lost.scope.length === 0) return true;
    try { this.area ??= await ownArea(holder); } catch (e) { if (e instanceof WorkspaceError) return false; throw e; }
    if (this.area === null) return false;
    for (const body of bodies(lost.answers, lost.wins, lost.carried, lost.scope)) if (!await put(holder, this.area, library, body)) return false;
    return true;
  }

  private async pull(holder: Known, library: LayerId): Promise<boolean> {
    const source = this.sources.get(library)!;
    /* From a little before the newest batch known here: if that one is missing, the service was restored from a backup. */
    const { since, last } = source, from = since === null || last === null ? since : new Date(Math.min(Date.parse(since), last - 1000)).toISOString();
    let news = from === null, met = from === null || last === null, newest = last;
    const named = new Set<string>();
    try {
      const held = from === null ? await this.held(holder, library, source) : null;
      const { now, complete } = await allPages((after) => loadOwnBatches(holder, library, from, after, ['answers']), async (batches) => {
        for (const batch of batches) {
          if (batch.kind !== 'answers') continue;
          const stored = Date.parse(batch.createdAt);
          if (stored === last) met = true;
          if (Number.isFinite(stored)) newest = Math.max(newest ?? stored, stored);
          const body = readBody(await openOwn(holder, batch));
          if (body === null) continue;
          news = this.take(library, body) || news;
          for (const id of idsOf(body)) named.add(id);
        }
      });
      if (!complete) return false;
      if (!met) { source.since = null; source.last = null; return await this.pull(holder, library); }
      await this.journal.arrived(library, named);
      source.last = newest;
      if (held !== null && !await this.sendLost(holder, library, held, named)) return true;
      source.since = askSince({ since: now });
      if (from === null) { source.wholeAt = Date.now(); source.carried = true; source.scoped = true; }
      if ((news || newest !== last) && holder.kind === 'role') await this.copy(holder, library, source, now);
      return true;
    } catch (e) {
      if (e instanceof WorkspaceError) return false;
      throw e;
    }
  }

  /** ONE ANSWER: counted and noted on this device at once, sent with the next batch. */
  answer(answer: Omit<Answer, 'id'> & { readonly id?: string }): StoredAnswer {
    const one = readAnswer({ ...answer, id: answer.id ?? newId() });
    if (one === null) throw new Error(`Orbis: no question "${answer.question}".`);
    this.answers.set(one.id, one);
    this.note(one.id);
    const library = layerOfQuestion(one);
    this.freshOf(library).answers.push(one);
    this.journal.note(library, 'answers', one);
    this.changed();
    this.soon();
    return one;
  }
  win(win: Win): StoredWin {
    const one = readWin({ ...win, id: newId() });
    if (one === null) throw new Error(`Orbis: no tower "${win.tower}".`);
    this.wins.set(one.id, one);
    this.note(one.id);
    this.freshOf(this.world).wins.push(one);
    this.journal.note(this.world, 'wins', one);
    this.changed();
    this.soon();
    return one;
  }

  private soon(): void {
    if (this.freshAnswers >= AT_MOST) { void this.flush().catch(() => undefined); return; }
    if (this.timer !== null) return;
    this.timer = setTimeout(() => { void this.flush().catch(() => undefined); }, SOON);
    (this.timer as unknown as { unref?: () => void }).unref?.();
  }

  private flushing: Promise<void> = Promise.resolve();
  /** What is fresh goes sealed into the waiting place and out. Also what waited before. On leaving and when the network is back. */
  flush(): Promise<void> {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    return this.flushing = this.flushing.catch(() => undefined).then(() => this.sendFresh());
  }

  private async sendFresh(): Promise<void> {
    const { holder } = this;
    /* The person of a link who has nothing yet is made with the first thing there is to keep: before anything is taken out of `fresh`. */
    if (holder.kind === 'seat' && this.fresh.size > 0) try { await holder.made?.(); } catch { this.again(); return; }
    const by = this.fresh;
    this.fresh = new Map();
    /* What could not be laid down anywhere is fresh again; it stays in the journal. */
    const back = (library: LayerId, one: Lists): void => { const fresh = this.freshOf(library); fresh.answers.unshift(...one.answers); fresh.wins.unshift(...one.wins); fresh.carried.unshift(...one.carried ?? []); fresh.scope.unshift(...one.scope ?? []); };
    const laid = (library: LayerId, one: Lists): Promise<void> => this.journal.drop(library, idsOf(one));
    if (holder.kind === 'local') {
      for (const [library, one] of by) if ((one.carried.length === 0 || await keepPast(library, holder, one.carried)) && (one.scope.length === 0 || await keepScope(library, holder, one.scope)) && await keepHere(library, holder, one.answers, one.wins)) await laid(library, one); else back(library, one);
      return;
    }
    if (by.size > 0 && this.area === null) {
      try { this.area = await ownArea(holder, true); } catch (e) { for (const [library, one] of by) back(library, one); if (e instanceof WorkspaceError) { this.again(); return; } throw e; }
      if (this.area === null) { for (const [library, one] of by) back(library, one); this.problem = t('orbisStore.learner.noArea'); this.changed(); return; }
    }
    for (const [library, one] of by) for (const body of bodies(one.answers, one.wins, one.carried, one.scope)) {
      const lies = await put(holder, this.area!, library, body, (id) => { this.going.set(id, body.answers.length); }).catch(() => false);
      if (lies) await laid(library, body); else back(library, body);
    }
    const refused = await sendWaiting(holder, GOING);
    const waiting = new Set((await waitingOf(holder)).map((b) => b.batchId));
    this.waiting = waiting.size;
    for (const id of [...this.going.keys()]) if (!waiting.has(id)) { this.going.delete(id); this.uncopied = true; }
    this.problem = refused === null ? null : refused.message;
    if (this.fresh.size > 0) this.again();
    this.changed();
  }
  /** Fresh ones that could go nowhere: once more after the usual time. */
  private again(): void { if (this.timer === null) { this.timer = setTimeout(() => { void this.flush().catch(() => undefined); }, SOON); (this.timer as unknown as { unref?: () => void }).unref?.(); } }
}

/** While a world is open: what is fresh goes out when the tab is left and when the network is back. Back: the end of it. */
export function sendOnLeaving(learner: OrbisLearner): () => void {
  const send = (): void => { void learner.flush().catch(() => undefined); };
  const hidden = (): void => { if (document.visibilityState === 'hidden') send(); };
  window.addEventListener('pagehide', send);
  window.addEventListener('online', send);
  document.addEventListener('visibilitychange', hidden);
  return () => {
    window.removeEventListener('pagehide', send);
    window.removeEventListener('online', send);
    document.removeEventListener('visibilitychange', hidden);
    send();
  };
}
