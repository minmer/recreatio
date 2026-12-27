/**
 * 2026-12-25 — THE CRASH-SAFE RECORDING FORMAT (documentation/CANTORIUM.md "Recording engine", order §1.2): while a take is being
 * recorded, the writer worker keeps it on the device as raw chunks, so a crashed tab loses at most the last flush (¼ s):
 *
 *   cantorium/rec/<takeId>/journal-0.json, journal-1.json   the journal, written alternately (the valid one with the higher `seq` wins,
 *                                                           so a crash while writing one never loses both)
 *   cantorium/rec/<takeId>/<n>.f32                          chunk n: raw little-endian float32, interleaved frames, `chunkFrames`
 *                                                           frames (≈ 1 s) each; the last one may be shorter
 *
 * A chunk file grows while it is filled (appended and flushed every ¼ s); when full it is closed and the journal says so. These
 * files are plaintext on this device only while recording: once the store has saved the take sealed (FLAC), they are deleted
 * (`recovery.ts` `discardTake`). `ChunkStore` is the storage behind it (OPFS with sync handles in the worker, OPFS writables, or
 * IndexedDB — `opfs.ts`; a folder in Node for the checks). Pure.
 */

import type { DeviceProfile, SungAs } from '../store/model';
import type { TakePlan } from './transport';

/** Where the recordings lie (relative to the storage root). */
export const REC_DIR = 'cantorium/rec';
const JOURNAL_FORMAT = 'recreatio.cantorium.rec';

export type StoreKind = 'opfs-sync' | 'opfs' | 'idb' | 'memory';

/** A small file store with append (the recorder's view of OPFS / IndexedDB). Paths use `/`; folders appear when files are written. */
export interface ChunkStore {
  readonly kind: StoreKind;
  /** Append bytes to a file (created if missing). */
  append(path: string, bytes: Uint8Array): Promise<void>;
  /** Make what was appended durable. */
  flush(path: string): Promise<void>;
  /** Release the file (no more appends). */
  close(path: string): Promise<void>;
  /** Replace a whole (small) file. */
  write(path: string, bytes: Uint8Array): Promise<void>;
  /** A file's bytes, or null when it does not exist. */
  read(path: string): Promise<Uint8Array | null>;
  /** The names directly inside a folder (files and folders); empty when it does not exist. */
  list(dir: string): Promise<readonly string[]>;
  /** Remove a file or a folder with everything in it. */
  remove(path: string): Promise<void>;
}

/**
 * The transport plan kept with the take (punch region, cycle) and the context time it was started at, so a recovered take is
 * placed and split into lanes like a finished one (`lanesOfTake`).
 */
export interface JournalPlan {
  readonly plan: TakePlan;
  readonly t0: number;
}

/** What the take will carry: what its row said when it was recorded, and, sung again, the words it is for (session s). */
export interface TakeAbout {
  readonly sung?: SungAs;
  readonly words?: { readonly from: number; readonly to: number };
}

/** What the recorder knows when a take begins. */
export interface JournalStart {
  readonly takeId: string;
  readonly sr: number;
  /** Recorded channels (interleaved in the chunks). */
  readonly channels: number;
  /** Which input channels of the device they are (0-based). */
  readonly inputChannels: readonly number[];
  readonly chunkFrames: number;
  readonly device: DeviceProfile | null;
  readonly latencyMs: number;
  readonly driftPpm: number;
  readonly session?: string;
  readonly track?: string;
  readonly plan?: JournalPlan;
  readonly about?: TakeAbout;
}

export interface RecJournal extends JournalStart {
  readonly format: typeof JOURNAL_FORMAT;
  readonly v: 1;
  /** Increases with every write of the journal. */
  readonly seq: number;
  /** ISO time the take began. */
  readonly started: string;
  /** Context frame of the first sample (−1 until the worklet reports it); `startAt` = startFrame / sr. */
  readonly startFrame: number;
  readonly startAt: number;
  /** Complete chunk files, and frames safely stored when the journal was last written. */
  readonly chunks: number;
  readonly frames: number;
  /** Frames the capture could not hand over (ring full); 0 on a healthy take. */
  readonly dropped: number;
  readonly finished: boolean;
  readonly updated: string;
}

export const takeDir = (takeId: string): string => `${REC_DIR}/${takeId}`;
export const chunkPath = (takeId: string, n: number): string => `${takeDir(takeId)}/${n}.f32`;
const journalPath = (takeId: string, slot: number): string => `${takeDir(takeId)}/journal-${slot}.json`;

/** Bytes of a float32 view (little-endian on every platform the app runs on). */
const bytesOf = (x: Float32Array): Uint8Array => new Uint8Array(x.buffer, x.byteOffset, x.byteLength);

/** Default chunk length: one second. */
export const chunkFramesFor = (sr: number): number => Math.round(sr);

/**
 * The journal of a take: the valid one of the two slots with the higher `seq`, or null. A slot that cannot be read (its file
 * held by a writer, a broken store) throws — only a missing or torn slot counts as absent.
 */
export async function readJournal(store: ChunkStore, takeId: string): Promise<RecJournal | null> {
  let best: RecJournal | null = null;
  for (const slot of [0, 1]) {
    const bytes = await store.read(journalPath(takeId, slot));
    if (bytes === null || bytes.length === 0) continue;
    try {
      const j = JSON.parse(new TextDecoder().decode(bytes)) as RecJournal;
      if (j.format !== JOURNAL_FORMAT || j.takeId !== takeId || !(j.sr > 0) || !(j.channels > 0)) continue;
      if (best === null || j.seq > best.seq) best = j;
    } catch { /* a torn write: the other slot holds the previous state */ }
  }
  return best;
}

interface OpenChunk {
  readonly n: number;
  readonly buf: Float32Array;
  /** Frames copied in, and frames appended to the file. */
  filled: number;
  flushed: number;
}

/**
 * Writes one take as chunks + journal. `push` is synchronous (it copies the frames); `flush` stores what was pushed (called by the
 * worker every ¼ s and whenever a chunk is full); `finish` stores the rest and marks the journal finished. Flushes run one after
 * the other. When the store fails (full disk, a revoked permission), the writer goes on in `fallback` (memory): the open chunks are
 * written there again from their start, so every chunk is whole in one of the two stores (`readTake` takes the longer copy).
 */
export class ChunkWriter {
  private journal: RecJournal;
  private readonly open: OpenChunk[] = [];
  private next = 0;
  private complete = 0;
  private storedFrames = 0;
  private pushed = 0;
  private queue: Promise<void> = Promise.resolve();
  private failure: unknown = null;
  private store: ChunkStore;
  private readonly fallback: ChunkStore | null;
  private readonly onFail: ((e: unknown) => void) | null;

  constructor(readonly primary: ChunkStore, start: JournalStart, options: { readonly fallback?: ChunkStore; readonly onFail?: (e: unknown) => void; readonly now?: Date } = {}) {
    const now = options.now ?? new Date();
    this.store = primary;
    this.fallback = options.fallback ?? null;
    this.onFail = options.onFail ?? null;
    this.journal = {
      ...start, format: JOURNAL_FORMAT, v: 1, seq: 0, started: now.toISOString(), startFrame: -1, startAt: 0, chunks: 0, frames: 0,
      dropped: 0, finished: false, updated: now.toISOString()
    };
  }

  get takeId(): string { return this.journal.takeId; }
  /** Frames pushed so far. */
  get frames(): number { return this.pushed; }
  /** Frames durably stored (appended and flushed). */
  get stored(): number { return this.storedFrames; }
  /** The storage error that made the writer go on in its fallback, if one happened. */
  get error(): unknown { return this.failure; }
  get state(): RecJournal { return this.journal; }
  /** The stores holding this take's chunks (the primary, and the fallback once used). */
  get stores(): readonly ChunkStore[] { return this.store === this.primary ? [this.primary] : [this.primary, this.store]; }

  /** Write the first journal. */
  begin(): Promise<void> {
    return this.enqueue(() => this.writeJournal());
  }

  /** The worklet reported the context frame of the first sample. */
  setStart(frame: number): Promise<void> {
    this.journal = { ...this.journal, startFrame: frame, startAt: frame / this.journal.sr };
    return this.enqueue(() => this.writeJournal());
  }

  /** Copy `frames` interleaved frames (`x` from frame `offset`). Returns true when a chunk became full (flush soon). */
  push(x: Float32Array, frames: number, offset = 0): boolean {
    const ch = this.journal.channels;
    const cf = this.journal.chunkFrames;
    let done = 0;
    let full = false;
    while (done < frames) {
      let cur = this.open[this.open.length - 1];
      if (cur === undefined || cur.filled === cf) {
        cur = { n: this.next, buf: new Float32Array(cf * ch), filled: 0, flushed: 0 };
        this.next += 1;
        this.open.push(cur);
      }
      const n = Math.min(frames - done, cf - cur.filled);
      cur.buf.set(x.subarray((offset + done) * ch, (offset + done + n) * ch), cur.filled * ch);
      cur.filled += n;
      done += n;
      if (cur.filled === cf) full = true;
    }
    this.pushed += frames;
    return full;
  }

  /** Store what was pushed. */
  flush(): Promise<void> {
    return this.enqueue(() => this.doFlush());
  }

  /** Store the rest, mark the journal finished. `dropped`: frames the capture lost. */
  finish(dropped = 0): Promise<void> {
    return this.enqueue(async () => {
      await this.doFlush();
      for (const c of this.open.splice(0)) await this.store.close(chunkPath(this.takeId, c.n));
      this.journal = { ...this.journal, dropped, finished: true };
      await this.writeJournal();
    });
  }

  /** Count frames the capture lost (kept in the journal). */
  noteDropped(dropped: number): void {
    if (dropped !== this.journal.dropped) this.journal = { ...this.journal, dropped };
  }

  private enqueue(job: () => Promise<void>): Promise<void> {
    const run = this.queue.then(async () => {
      try {
        await job();
      } catch (e) {
        if (this.fallback === null || this.store === this.fallback) { this.failure = e; return; }
        /* Go on in the fallback: whole chunks again, the journal there, then the same job. */
        this.failure = e;
        this.store = this.fallback;
        for (const c of this.open) { this.storedFrames -= c.flushed; c.flushed = 0; }
        this.onFail?.(e);
        await this.writeJournal();
        await job();
      }
    });
    this.queue = run.catch((e: unknown) => { this.failure = e; });
    return this.queue;
  }

  private async doFlush(): Promise<void> {
    const ch = this.journal.channels;
    const cf = this.journal.chunkFrames;
    while (this.open.length > 0) {
      const c = this.open[0]!;
      const upto = c.filled;
      if (upto > c.flushed) {
        const path = chunkPath(this.takeId, c.n);
        await this.store.append(path, bytesOf(c.buf.subarray(c.flushed * ch, upto * ch)));
        await this.store.flush(path);
        this.storedFrames += upto - c.flushed;
        c.flushed = upto;
      }
      if (c.flushed < cf) break;
      await this.store.close(chunkPath(this.takeId, c.n));
      this.open.shift();
      this.complete += 1;
      await this.writeJournal();
    }
  }

  private async writeJournal(): Promise<void> {
    const seq = this.journal.seq + 1;
    this.journal = { ...this.journal, seq, chunks: this.complete, frames: this.storedFrames, updated: new Date().toISOString() };
    await this.store.write(journalPath(this.takeId, seq % 2), new TextEncoder().encode(JSON.stringify(this.journal)));
  }
}

/** The chunk numbers present in a take's folder, ascending. */
export async function chunkNumbers(store: ChunkStore, takeId: string): Promise<number[]> {
  const names = await store.list(takeDir(takeId));
  return names.map((n) => /^(\d+)\.f32$/.exec(n)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1])).sort((a, b) => a - b);
}

/** The take ids that have a folder under `REC_DIR`. */
export async function takeIds(store: ChunkStore): Promise<string[]> {
  return [...await store.list(REC_DIR)];
}

/* -- takes being written: a Web Lock per take, seen by every tab and worker of the origin, gone when its holder dies ------------- */

const LOCK_PREFIX = 'cantorium.rec:';
interface Locks {
  request(name: string, options: { readonly ifAvailable: boolean }, fn: (lock: unknown) => Promise<void>): Promise<void>;
  query(): Promise<{ readonly held?: readonly { readonly name?: string }[] }>;
}
const locks = (): Locks | null => (globalThis as { navigator?: { locks?: Locks } }).navigator?.locks ?? null;

/** Mark a take as being written until the returned release is called (or its holder dies). Null without Web Locks. */
export function lockTake(takeId: string): Promise<(() => void) | null> {
  const l = locks();
  if (l === null) return Promise.resolve(null);
  return new Promise((resolve) => {
    l.request(LOCK_PREFIX + takeId, { ifAvailable: true }, (lock) => {
      if (lock === null) { resolve(null); return Promise.resolve(); }
      return new Promise<void>((release) => resolve(() => release()));
    }).catch(() => resolve(null));
  });
}

/** The takes some tab or worker of this origin is writing now (the recovery leaves them alone). */
export async function lockedTakes(): Promise<Set<string>> {
  const l = locks();
  if (l === null) return new Set();
  try {
    const held = (await l.query()).held ?? [];
    return new Set(held.map((h) => h.name ?? '').filter((n) => n.startsWith(LOCK_PREFIX)).map((n) => n.slice(LOCK_PREFIX.length)));
  } catch {
    return new Set();
  }
}
