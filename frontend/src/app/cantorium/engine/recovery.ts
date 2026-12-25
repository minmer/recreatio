/**
 * 2026-12-25 — REBUILDING TAKES FROM THEIR CHUNKS (documentation/CANTORIUM.md "Recording engine", order §1.2 "a crashed tab loses
 * nothing"): when the Cantorium opens, `findTakes` lists every take still lying in the device's recording folder — a take whose tab
 * crashed, or one finished but not yet saved — and `recoverTake` rebuilds its audio from the chunks and the journal. The store
 * then saves it as a take (FLAC, sealed) and calls `discardTake`, which deletes the plaintext chunks. The writer worker uses the
 * same `readTake` + `finalizeTake` when a take stops, so the normal path and the recovery path are one path.
 * Pure (works on any `ChunkStore`; `opfs.ts` gives the browser's).
 */

import { correctDrift } from '../dsp/latency';
import { chunkNumbers, chunkPath, lockedTakes, readJournal, takeDir, takeIds, type ChunkStore, type RecJournal } from './chunks';
import { levelsOf, type TakeLevels } from './meters';
import { cycleLanes, splitLanes, type Lane } from './transport';

/** Below this measured drift a take is left as it is (2 ppm ≈ 0.4 ms over three minutes). */
export const DRIFT_MIN_PPM = 2;

/** A finished take as the recorder (or the recovery) hands it to the store. */
export interface RecordedTake {
  readonly takeId: string;
  /** Planar channels at `sr`, latency not yet taken off (the caller places the take with `latencyMs`). */
  readonly channels: Float32Array[];
  readonly sr: number;
  /** Context time (s) and frame of the first sample. */
  readonly startAt: number;
  readonly startFrame: number;
  readonly frames: number;
  /** The measured round trip to take off when placing it, ms. */
  readonly latencyMs: number;
  /** The drift corrected by resampling, ppm (0: none). */
  readonly driftPpm: number;
  readonly peakDb: number;
  readonly truePeakDb: number;
  readonly clipped: boolean;
  /** Frames the capture could not hand over, and frames filled with silence where a chunk was missing. */
  readonly dropped: number;
  readonly missing: number;
  /** False: rebuilt from a take its tab never finished. */
  readonly complete: boolean;
  readonly journal: RecJournal;
}

/** A take found in the recording folder. `journal` null: unreadable (only deleting is possible). */
export interface FoundTake {
  readonly takeId: string;
  readonly store: ChunkStore;
  readonly journal: RecJournal | null;
  readonly chunks: number;
}

/** The raw audio of a take as it lies in its chunks. */
interface RawTake {
  readonly journal: RecJournal;
  readonly channels: Float32Array[];
  readonly frames: number;
  /** Frames of silence put in for missing or short chunks before the last one. */
  readonly missing: number;
}

/**
 * Every take lying in these stores (the store kinds this device may have used), except the takes being written now — by this or
 * another tab (`busy`, by default the takes under a Web Lock, `lockTake`) — and takes whose files cannot be read yet (still held
 * by a writer that is going away): a later look finds them.
 */
export async function findTakes(stores: readonly ChunkStore[], busy?: ReadonlySet<string>): Promise<FoundTake[]> {
  const skip = busy ?? await lockedTakes();
  const found: FoundTake[] = [];
  for (const store of stores) {
    const ids = await takeIds(store).catch(() => [] as string[]);
    for (const takeId of ids) {
      if (skip.has(takeId)) continue;
      try {
        const journal = await readJournal(store, takeId);
        const chunks = (await chunkNumbers(store, takeId)).length;
        found.push({ takeId, store, journal, chunks });
      } catch { /* held or unreadable now: not offered (and so never thrown away) */ }
    }
  }
  return found;
}

/** Ask every store; a store that throws counts only when none answered (a writer's failed store, its fallback going on). */
async function fromAll<T>(list: readonly ChunkStore[], ask: (s: ChunkStore) => Promise<T>): Promise<T[]> {
  const out: T[] = [];
  let err: unknown = null;
  for (const s of list) {
    try { out.push(await ask(s)); } catch (e) { err ??= e; }
  }
  if (out.length === 0 && err !== null) throw err;
  return out;
}

const floatsOf = (bytes: Uint8Array): Float32Array => {
  const usable = bytes.length - (bytes.length % 4);
  if (bytes.byteOffset % 4 === 0) return new Float32Array(bytes.buffer, bytes.byteOffset, usable / 4);
  return new Float32Array(bytes.slice(0, usable).buffer);
};

/**
 * The raw audio of a take, or null without a journal. Several stores: a take whose writer went on in a fallback — the newest
 * journal wins, and of each chunk the longest copy. A file that exists but cannot be read throws (never silence in its place:
 * the chunks are deleted once the take is saved).
 */
export async function readTake(stores: ChunkStore | readonly ChunkStore[], takeId: string): Promise<RawTake | null> {
  const list = Array.isArray(stores) ? (stores as readonly ChunkStore[]) : [stores as ChunkStore];
  let journal: RecJournal | null = null;
  const numbers = new Set<number>();
  for (const j of await fromAll(list, (s) => readJournal(s, takeId))) {
    if (j !== null && (journal === null || j.seq > journal.seq || (j.finished && !journal.finished))) journal = j;
  }
  for (const ns of await fromAll(list, (s) => chunkNumbers(s, takeId))) for (const n of ns) numbers.add(n);
  if (journal === null) return null;
  const ch = journal.channels;
  const cf = journal.chunkFrames;
  const last = numbers.size === 0 ? -1 : Math.max(...numbers);
  const longest = async (n: number): Promise<Uint8Array | null> => {
    let best: Uint8Array | null = null;
    for (const b of await fromAll(list, (s) => s.read(chunkPath(takeId, n)))) if (b !== null && (best === null || b.length > best.length)) best = b;
    return best;
  };
  const parts: (Float32Array | null)[] = [];
  let frames = 0;
  let missing = 0;
  for (let n = 0; n <= last; n += 1) {
    const bytes = numbers.has(n) ? await longest(n) : null;
    const data = bytes === null ? null : floatsOf(bytes);
    let got = data === null ? 0 : Math.floor(data.length / ch);
    if (got > cf) got = cf;
    /* Before the last chunk every chunk must be full: fill what is missing with silence so the timeline stays right. */
    const len = n < last ? cf : got;
    if (len > got) missing += len - got;
    parts.push(data === null ? null : data.subarray(0, got * ch));
    frames += len;
  }
  const channels = Array.from({ length: ch }, () => new Float32Array(frames));
  let at = 0;
  for (let n = 0; n <= last; n += 1) {
    const data = parts[n] ?? null;
    const got = data === null ? 0 : data.length / ch;
    if (data !== null) {
      if (ch === 1) channels[0]!.set(data, at);
      else for (let c = 0; c < ch; c += 1) { const out = channels[c]!; for (let i = 0; i < got; i += 1) out[at + i] = data[i * ch + c]!; }
    }
    at += n < last ? cf : got;
  }
  return { journal, channels, frames, missing };
}

/**
 * The take as the store gets it: drift corrected (when the device profile measured one of at least `DRIFT_MIN_PPM`), levels
 * measured (or given by the writer's meter).
 */
export function finalizeTake(raw: RawTake, levels?: TakeLevels): RecordedTake {
  const j = raw.journal;
  const fix = Math.abs(j.driftPpm) >= DRIFT_MIN_PPM;
  const channels = fix ? raw.channels.map((x) => correctDrift(x, j.driftPpm)) : raw.channels;
  const lv = levels ?? levelsOf(channels);
  return {
    takeId: j.takeId, channels, sr: j.sr, startAt: j.startFrame >= 0 ? j.startFrame / j.sr : j.startAt, startFrame: j.startFrame,
    frames: channels[0]?.length ?? 0, latencyMs: j.latencyMs, driftPpm: fix ? j.driftPpm : 0, peakDb: lv.peakDb, truePeakDb: lv.truePeakDb,
    clipped: lv.clipped, dropped: j.dropped, missing: raw.missing, complete: j.finished, journal: j
  };
}

/** Rebuild a found take. Null without a journal; throws when its files cannot be read now (try again later). */
export async function recoverTake(found: Pick<FoundTake, 'store' | 'takeId'>): Promise<RecordedTake | null> {
  const raw = await readTake(found.store, found.takeId);
  return raw === null ? null : finalizeTake(raw);
}

/** Delete a take's chunks and journal (after the store saved it sealed, or when the person throws it away). */
export async function discardTake(store: ChunkStore, takeId: string): Promise<void> {
  await store.remove(takeDir(takeId));
}

/**
 * A take (finished or recovered) as the lanes it gives: one for a plain take or a punch, one per pass of a cycle — each with its
 * session time (latency off) and its audio. Without a plan in the journal (a take recorded outside the transport) it is one lane
 * at session time 0.
 */
export function lanesOfTake(take: RecordedTake): { readonly lane: Lane; readonly channels: Float32Array[] }[] {
  const p = take.journal.plan;
  if (p === undefined) return [{ lane: { pass: 0, start: 0, length: take.frames, at: 0, partial: false }, channels: take.channels }];
  const lanes = cycleLanes(p.plan, p.t0, take.startAt, take.frames, take.sr, take.latencyMs);
  const audio = lanes.length === 1 && lanes[0]!.start === 0 && lanes[0]!.length === take.frames ? [take.channels] : splitLanes(take.channels, lanes);
  return lanes.map((lane, i) => ({ lane, channels: audio[i]! }));
}
