/**
 * ORBIS STORE — THE ANSWERS AND WINS OF ONE LEARNER (documentation/orbis/ARCHITECTURE.md section 5). They are the truth, everything else is
 * computed from them. The way is the one of Cogita (`cogita/learn.ts`: the same batches, seals, endpoints and the same waiting place), with a
 * body of its own (`orbis: 1`): neither reader takes the other's.
 *
 *   where     an answer under the collection its QUESTION comes from, a win under the opened world
 *   to whom   only the learner's own area, sealed for the learner alone (`holderOnly`): the owner of a base gets nothing, not even a number
 *   when      at 20 waiting answers, after 20 seconds, on leaving; without a network they wait sealed on this device
 *   devices   the union by id; nothing computed is ever sent
 *   without an account   in this browser, taken along after signing in (`adoptHere`)
 */

import { holderKey, holderOnly, loadOwnBatches, allPages, openOwn, postBatches, sealBatch, type Holder, type SealedBatch, type StoredBatch } from '../../cogita/learn';
import { personalArea } from '../../cogita/holders';
import { seatPlaceFor } from '../../cogita/answersTo';
import { askSince, keepLearnerCopy, openLearnerCopy, stale } from '../../cogita/learnerCopy';
import { idbDelete, idbGet, idbKeys, idbPut } from '../../core/idb';
import { newId } from '../../core/ids';
import { isObject } from '../../core/jsonKit';
import { t } from '../../core/i18n';
import { Unreachable, WorkspaceError } from '../../core/session';
import { isChallenge, loadPortal } from '../../seats/seat';
import { readInnerId, readTowerId } from '../core/ids';
import type { Answer, LayerId, Place, Win } from '../core/types';
import { finite, text } from './read';

export type StoredAnswer = Answer;
export interface StoredWin extends Win { readonly id: string }
type Known = Exclude<Holder, { kind: 'local' }>;

const AT_MOST = 20;
const SOON = 20_000;
/** Bytes of one batch before sealing. The service takes 512 KiB sealed; this stays below 400. */
const BATCH_BYTES = 380 * 1024;
/** A longer answer is cut: no mistake table holds one like it, and one answer must never outgrow a batch. */
const KEY_MAX = 4000;
const POST_AT_ONCE = 40;

/* -- Reading ---------------------------------------------------------------------------------------------------- */

const WAYS: ReadonlySet<unknown> = new Set(['path', 'tower', 'arena', 'repeat', 'tree']);
const share = (v: number): number => Math.max(0, Math.min(1, v));

export function readAnswer(raw: unknown): StoredAnswer | null {
  if (!isObject(raw) || text(raw.id) === '' || !finite(raw.at) || !finite(raw.right) || readInnerId(text(raw.question))?.kind !== 'question') return null;
  const place = isObject(raw.place) && WAYS.has(raw.place.way) ? raw.place as unknown as Place : null;
  if (place === null) return null;
  return {
    id: text(raw.id), question: text(raw.question), at: raw.at, right: share(raw.right),
    ...(text(raw.key) === '' ? {} : { key: text(raw.key).slice(0, KEY_MAX) }), place: { way: place.way, ...(text(place.at) === '' ? {} : { at: text(place.at) }) }
  };
}

export function readWin(raw: unknown): StoredWin | null {
  if (!isObject(raw) || text(raw.id) === '' || !finite(raw.at) || !finite(raw.holds) || readTowerId(text(raw.tower)) === null) return null;
  if ((raw.level !== 1 && raw.level !== 2 && raw.level !== 3) || (raw.by !== 'arena' && raw.by !== 'moment')) return null;
  return { id: text(raw.id), tower: text(raw.tower), at: raw.at, level: raw.level, by: raw.by, holds: raw.holds };
}

interface Body { readonly v: 1; readonly kind: 'answers'; readonly orbis: 1; readonly answers: readonly StoredAnswer[]; readonly wins: readonly StoredWin[] }
interface Kept { readonly answers: readonly unknown[]; readonly wins: readonly unknown[] }

/** The body of an Orbis batch — `null`: one of Cogita's, or not to be read. */
function readBody(raw: unknown): Kept | null {
  if (!isObject(raw) || raw.orbis !== 1) return null;
  return { answers: Array.isArray(raw.answers) ? raw.answers : [], wins: Array.isArray(raw.wins) ? raw.wins : [] };
}

/** Bodies that each fit one batch. */
export function bodies(answers: readonly StoredAnswer[], wins: readonly StoredWin[], most = BATCH_BYTES): Body[] {
  const out: { answers: StoredAnswer[]; wins: StoredWin[]; size: number }[] = [];
  const add = (size: number) => {
    let at = out[out.length - 1];
    if (at === undefined || at.size + size > most) { at = { answers: [], wins: [], size: 100 }; out.push(at); }
    at.size += size;
    return at;
  };
  const sizeOf = (one: unknown): number => new TextEncoder().encode(JSON.stringify(one)).length + 1;
  for (const a of answers) add(sizeOf(a)).answers.push(a);
  for (const w of wins) add(sizeOf(w)).wins.push(w);
  return out.map((b) => ({ v: 1, kind: 'answers', orbis: 1, answers: b.answers, wins: b.wins }));
}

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
const CHAIN = new Map<string, Promise<void>>();
/** One after the other per place: two that read, add and write at once would lose one. */
function inTurn(key: string, work: () => Promise<void>): Promise<void> {
  const run = (CHAIN.get(key) ?? Promise.resolve()).then(work);
  CHAIN.set(key, run.catch(() => undefined));
  return run;
}
const union = <X extends { readonly id: string }>(...lists: readonly (readonly X[])[]): X[] => [...new Map(lists.flat().map((x) => [x.id, x])).values()];
const usable = <X>(list: readonly unknown[], read: (raw: unknown) => X | null): X[] => list.map(read).filter((x): x is X => x !== null);

const keepHere = (key: string, answers: readonly StoredAnswer[], wins: readonly StoredWin[]): Promise<boolean> => {
  let ok = false;
  return inTurn(key, async () => {
    const had = readBody(await idbGet('progress', key));
    ok = await idbPut('progress', key, { v: 1, kind: 'answers', orbis: 1, answers: union(usable(had?.answers ?? [], readAnswer), answers), wins: union(usable(had?.wins ?? [], readWin), wins) } satisfies Body);
  }).then(() => ok);
};

/** What was learned in this browser without an account: per collection how much. */
export async function learnedHere(): Promise<{ readonly key: string; readonly library: LayerId; readonly answers: number; readonly wins: number }[]> {
  const out: { key: string; library: LayerId; answers: number; wins: number }[] = [];
  for (const key of await idbKeys('progress', 'orbis:')) {
    if (key.split(':')[2] !== 'l') continue;
    const had = readBody(await idbGet('progress', key));
    if (had !== null && had.answers.length + had.wins.length > 0) out.push({ key, library: key.split(':')[1]!, answers: had.answers.length, wins: had.wins.length });
  }
  return out;
}

/**
 * TAKE IT ALONG after signing in. Everything is sealed into the waiting place first, only then it leaves the open place; ids stay, so a
 * second attempt after an interruption doubles nothing. Back: how many answers and wins.
 */
export async function adoptHere(holder: Known): Promise<number> {
  const areaId = await ownArea(holder);
  if (areaId === null) return 0;
  let n = 0;
  for (const one of await learnedHere()) {
    await inTurn(one.key, async () => {
      const had = readBody(await idbGet('progress', one.key));
      if (had === null) return;
      const answers = usable(had.answers, readAnswer), wins = usable(had.wins, readWin);
      for (const body of bodies(answers, wins)) if (!await put(holder, areaId, one.library, body)) return;
      await idbDelete('progress', one.key);
      n += answers.length + wins.length;
    });
  }
  await sendWaiting(holder, GOING);
  return n;
}

/* -- Sealing ------------------------------------------------------------------------------------------------------ */

/** The learner's own area — `null`: there is none, then nothing goes out. Never the area of a base. */
export async function ownArea(holder: Known): Promise<string | null> {
  if (holder.kind === 'role') return personalArea();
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

/* -- The learner in one world -------------------------------------------------------------------------------------- */

/** `wins`: of a base, by id — this world does not count them, but the copy of the base must not lose them. */
interface Source { since: string | null; wholeAt: number; readonly wins: Map<string, StoredWin> }

export class OrbisLearner {
  /** By id, the ones of every layer of this world. */
  readonly answers = new Map<string, StoredAnswer>();
  readonly wins = new Map<string, StoredWin>();
  /** Batches that wait on this device. */
  waiting = 0;
  /** Answers of this tab that have not arrived at the service. */
  get unsent(): number { return this.fresh.answers.length + [...this.going.values()].reduce((n, of) => n + of, 0); }
  /** Batch → how many answers of this tab lie in it, while it waits. */
  private readonly going = new Map<string, number>();
  /** Why the service does not take them (`null`: it does, or only the network is missing). */
  problem: string | null = null;
  /** Everything the service has was read. */
  whole = false;

  private readonly sources = new Map<LayerId, Source>();
  private fresh: { answers: StoredAnswer[]; wins: StoredWin[] } = { answers: [], wins: [] };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private area: string | null = null;
  private readonly listeners = new Set<() => void>();
  private sign: readonly [number, number] = [0, 0];

  /** `world`: the opened layer; `layers`: it and everything beneath it (`Stack.layers`). */
  constructor(readonly world: LayerId, layers: readonly LayerId[], readonly holder: Holder) {
    for (const one of new Set([...layers, world])) this.sources.set(one, { since: null, wholeAt: 0, wins: new Map() });
  }

  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { for (const one of [...this.listeners]) one(); }

  /** The same for the same set of answers and wins, in whatever order they came: whether something computed still fits (`kept.ts`). */
  get mark(): string { return `${this.answers.size}.${this.wins.size}.${(this.sign[0] >>> 0).toString(36)}${(this.sign[1] >>> 0).toString(36)}`; }

  private take(library: LayerId, kept: Kept): boolean {
    const before = this.answers.size + this.wins.size;
    for (const a of usable(kept.answers, readAnswer)) if (!this.answers.has(a.id) && layerOfQuestion(a) === library) { this.answers.set(a.id, a); this.note(a.id); }
    /* Wins of a base belong to the base as a world of its own. */
    const other = this.sources.get(library)?.wins ?? new Map<string, StoredWin>(), had = other.size;
    for (const w of usable(kept.wins, readWin)) {
      if (library !== this.world) other.set(w.id, w);
      else if (!this.wins.has(w.id)) { this.wins.set(w.id, w); this.note(w.id); }
    }
    return this.answers.size + this.wins.size > before || other.size > had;
  }
  private note(id: string): void {
    const bits = id.replace(/-/g, '').slice(-16);
    this.sign = [this.sign[0] ^ Number.parseInt(bits.slice(0, 8), 16), this.sign[1] ^ Number.parseInt(bits.slice(8), 16)];
  }

  /**
   * LOAD: what this device has, then what the service has. Resolves when both are in, or at once with what is here when there is no network
   * (`whole` says it). Call it again for what other devices wrote since.
   */
  async load(): Promise<void> {
    const holder = this.holder;
    if (holder.kind === 'local') {
      for (const one of this.sources.keys()) this.take(one, readBody(await idbGet('progress', hereKey(one, holder))) ?? { answers: [], wins: [] });
      this.whole = true;
      this.changed();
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
        if (!stale(copy)) { source.since = askSince(copy); source.wholeAt = copy.wholeAt; }
      }
    }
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
    const kept: Kept = { answers: [...this.answers.values()].filter((a) => layerOfQuestion(a) === library), wins: [...(library === this.world ? this.wins : source.wins).values()] };
    await keepLearnerCopy<Kept>(library, holderKey(holder), { v: 1, since, wholeAt: source.wholeAt, latest: {}, kept }).catch(() => undefined);
  }

  private async pull(holder: Known, library: LayerId): Promise<boolean> {
    const source = this.sources.get(library)!;
    const from = source.since;
    let news = from === null;
    try {
      const { now, complete } = await allPages((after) => loadOwnBatches(holder, library, from, after, ['answers']), async (batches) => {
        for (const batch of batches) {
          if (batch.kind !== 'answers') continue;
          const body = readBody(await openOwn(holder, batch));
          if (body !== null) news = this.take(library, body) || news;
        }
      });
      if (!complete) return false;
      source.since = askSince({ since: now });
      if (from === null) source.wholeAt = Date.now();
      if (news && holder.kind === 'role') await this.copy(holder, library, source, now);
      return true;
    } catch (e) {
      if (e instanceof WorkspaceError) return false;
      throw e;
    }
  }

  /** ONE ANSWER: counted at once, sent with the next batch. */
  answer(answer: Omit<Answer, 'id'> & { readonly id?: string }): StoredAnswer {
    const one = readAnswer({ ...answer, id: answer.id ?? newId() });
    if (one === null) throw new Error(`Orbis: no question "${answer.question}".`);
    this.answers.set(one.id, one);
    this.note(one.id);
    this.fresh.answers.push(one);
    this.changed();
    this.soon();
    return one;
  }
  win(win: Win): StoredWin {
    const one = readWin({ ...win, id: newId() });
    if (one === null) throw new Error(`Orbis: no tower "${win.tower}".`);
    this.wins.set(one.id, one);
    this.note(one.id);
    this.fresh.wins.push(one);
    this.changed();
    this.soon();
    return one;
  }

  private soon(): void {
    if (this.fresh.answers.length >= AT_MOST) { void this.flush().catch(() => undefined); return; }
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
    const { answers, wins } = this.fresh;
    this.fresh = { answers: [], wins: [] };
    const by = new Map<LayerId, { answers: StoredAnswer[]; wins: StoredWin[] }>();
    const at = (library: LayerId) => { let one = by.get(library); if (one === undefined) { one = { answers: [], wins: [] }; by.set(library, one); } return one; };
    for (const a of answers) at(layerOfQuestion(a)).answers.push(a);
    if (wins.length > 0) at(this.world).wins.push(...wins);
    /* What could not be laid down anywhere is fresh again. */
    const back = (one: { readonly answers: readonly StoredAnswer[]; readonly wins: readonly StoredWin[] }) => { this.fresh.answers.unshift(...one.answers); this.fresh.wins.unshift(...one.wins); };
    if (holder.kind === 'local') {
      for (const [library, one] of by) if (!await keepHere(hereKey(library, holder), one.answers, one.wins)) back(one);
      return;
    }
    if (by.size > 0 && this.area === null) {
      try { this.area = await ownArea(holder); } catch (e) { for (const one of by.values()) back(one); if (e instanceof WorkspaceError) { this.again(); return; } throw e; }
      if (this.area === null) { for (const one of by.values()) back(one); this.problem = t('orbisStore.learner.noArea'); this.changed(); return; }
    }
    for (const [library, one] of by) for (const body of bodies(one.answers, one.wins)) if (!await put(holder, this.area!, library, body, (id) => { this.going.set(id, body.answers.length); })) back(body);
    const refused = await sendWaiting(holder, GOING);
    const waiting = new Set((await waitingOf(holder)).map((b) => b.batchId));
    this.waiting = waiting.size;
    for (const id of [...this.going.keys()]) if (!waiting.has(id)) { this.going.delete(id); this.uncopied = true; }
    this.problem = refused === null ? null : refused.message;
    if (this.fresh.answers.length + this.fresh.wins.length > 0) this.again();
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

/** The collection a question comes from: in the long form of its id not the one of its tower. */
export const layerOfQuestion = (answer: Pick<Answer, 'question'>): LayerId => readInnerId(answer.question)?.layer ?? '';
