/**
 * 2026-12-25 — THE WRITER WORKER (documentation/CANTORIUM.md "Recording engine", order §1.1/§1.2/§8): receives the frames of the
 * capture worklet — from the SharedArrayBuffer ring, or as blocks over the worklet's own MessagePort — and, while recording,
 * writes them as crash-safe chunks (`chunks.ts`) into OPFS (sync handles) or its fallbacks (`opfs.ts`), flushed every ¼ s. It
 * meters every block (peak, RMS, true peak, clip) and feeds the live pitch tracker within a time budget, posting meters and pitch
 * to the page at most 60 times a second — the live view drops frames, the recording never drops audio. When a take stops it
 * rebuilds the take from its chunks (the same code as the crash recovery), corrects a measured clock drift and hands it over.
 * From its first chunk until the page discards it (saved), a take is under a Web Lock (`lockTake`): the recovery of any tab
 * leaves it alone while this worker lives.
 */

import { LiveTracker } from '../dsp/live';
import type { WorkerCaps } from './caps';
import { ChunkWriter, lockTake, type ChunkStore, type StoreKind } from './chunks';
import { LiveFeed, type PitchFrame } from './liveFeed';
import { Meter } from './meters';
import { hasSyncHandles, memoryChunkStore, openChunkStore } from './opfs';
import type { FromWriter, ToWriter, WorkletToWriter, WriterToWorklet } from './protocol';
import { discardTake, finalizeTake, readTake } from './recovery';
import { FloatRing } from './ring';

const FLUSH_MS = 250;
const LEVEL_MS = 1000 / 60;
const POLL_MS = 10;

interface Scope {
  postMessage(m: FromWriter, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToWriter>) => void) | null;
}
const scope = self as unknown as Scope;
const post = (m: FromWriter, transfer?: Transferable[]): void => scope.postMessage(m, transfer);

interface Take {
  readonly id: string;
  readonly writer: ChunkWriter;
  readonly meter: Meter;
  readonly live: LiveFeed | null;
  readonly sr: number;
  readonly channels: number;
  pitch: PitchFrame[];
  liveOff: boolean;
  lastFlush: number;
  lastLevel: number;
  /** Frames read from the ring (ring path). */
  read: number;
  /** Set when the worklet reported the end: frames to expect in total (ring path), frames it dropped. */
  end: { readonly frames: number; readonly dropped: number } | null;
  finishing: boolean;
}

let store: ChunkStore | null = null;
let worklet: MessagePort | null = null;
let ring: FloatRing | null = null;
let take: Take | null = null;
let scratch = new Float32Array(0);
let mono = new Float32Array(0);
let polling = false;
/** Releases of the Web Locks of the takes written here, until they are discarded. */
const locked = new Map<string, () => void>();
const unlock = (takeId: string): void => { locked.get(takeId)?.(); locked.delete(takeId); };

function errorOf(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e);
}

/* -- frames in ------------------------------------------------------------------------------------------------------------------ */

function feed(t: Take, x: Float32Array, frames: number): void {
  const at = t.writer.frames;
  const full = t.writer.push(x, frames);
  t.meter.push(x, frames);
  if (t.live !== null && !t.liveOff) {
    let m = x;
    if (t.channels > 1) {
      if (mono.length < frames) mono = new Float32Array(frames);
      for (let i = 0; i < frames; i += 1) mono[i] = x[i * t.channels]!;
      m = mono;
    }
    t.live.push(m, frames, at);
    const got = t.live.pump();
    for (const f of got) t.pitch.push(f);
    if (t.live.off) { t.liveOff = true; post({ type: 'pitchOff', takeId: t.id }); }
  }
  const now = performance.now();
  if (full || now - t.lastFlush >= FLUSH_MS) { t.lastFlush = now; void t.writer.flush(); }
  if (now - t.lastLevel >= LEVEL_MS) {
    t.lastLevel = now;
    post({ type: 'level', takeId: t.id, at: t.writer.frames / t.sr, reading: t.meter.reading(), pitch: t.pitch });
    t.pitch = [];
  }
}

function drainRing(t: Take): void {
  if (ring === null) return;
  if (scratch.length < 4096 * t.channels) scratch = new Float32Array(4096 * t.channels);
  for (;;) {
    const n = ring.read(scratch, 4096);
    if (n === 0) break;
    t.read += n;
    feed(t, scratch, n);
  }
}

function poll(): void {
  const t = take;
  if (t === null || ring === null) { polling = false; return; }
  drainRing(t);
  if (t.end !== null && !t.finishing && t.read >= t.end.frames - t.end.dropped) void finish(t);
  setTimeout(poll, POLL_MS);
}

/* -- the end of a take ---------------------------------------------------------------------------------------------------------- */

async function finish(t: Take): Promise<void> {
  if (t.finishing) return;
  t.finishing = true;
  try {
    await t.writer.finish(t.end?.dropped ?? 0);
    if (t.pitch.length > 0 || t.live !== null) post({ type: 'level', takeId: t.id, at: t.writer.frames / t.sr, reading: t.meter.reading(), pitch: t.pitch });
    const raw = await readTake(t.writer.stores, t.id);
    if (raw === null) throw new Error('journal unreadable');
    const done = finalizeTake(raw, t.meter.take());
    post({ type: 'done', take: done, storage: t.writer.stores[t.writer.stores.length - 1]!.kind, skipped: t.live?.skipped ?? 0 }, done.channels.map((c) => c.buffer as ArrayBuffer));
  } catch (e) {
    /* What lies stored is left to the recovery. */
    unlock(t.id);
    post({ type: 'error', key: 'cantoriumEngine.errors.writerFailed', detail: errorOf(e) });
  } finally {
    if (take === t) take = null;
  }
}

function fromWorklet(m: WorkletToWriter): void {
  const t = take;
  if (t === null || m.takeId !== t.id) {
    /* A block of no take (should not happen): give the buffer back. */
    if (m.type === 'block') worklet?.postMessage({ type: 'recycle', buffer: m.buffer } satisfies WriterToWorklet, [m.buffer]);
    return;
  }
  if (m.type === 'started') {
    void t.writer.setStart(m.frame);
  } else if (m.type === 'block') {
    feed(t, new Float32Array(m.buffer, 0, m.frames * t.channels), m.frames);
    worklet?.postMessage({ type: 'recycle', buffer: m.buffer } satisfies WriterToWorklet, [m.buffer]);
  } else {
    t.end = { frames: m.frames, dropped: m.dropped };
    t.writer.noteDropped(m.dropped);
    if (ring === null) void finish(t);
    else { drainRing(t); if (t.read >= m.frames - m.dropped) void finish(t); }
  }
}

/* -- the page ------------------------------------------------------------------------------------------------------------------- */

async function fromMain(m: ToWriter): Promise<void> {
  if (m.type === 'init') {
    worklet = m.port;
    worklet.onmessage = (e: MessageEvent<WorkletToWriter>) => fromWorklet(e.data);
    ring = m.ring === null ? null : new FloatRing(m.ring);
    try {
      store = await openChunkStore(m.prefer);
    } catch {
      store = memoryChunkStore();
      post({ type: 'warn', takeId: '', key: 'cantoriumEngine.errors.noStorage' });
    }
    post({ type: 'ready', storage: store.kind });
  } else if (m.type === 'begin') {
    const s: ChunkStore = m.memory || store === null ? memoryChunkStore() : store;
    const j = m.journal;
    const writer = new ChunkWriter(s, j, {
      fallback: s.kind === 'memory' ? undefined : memoryChunkStore(),
      onFail: () => post({ type: 'warn', takeId: j.takeId, key: 'cantoriumEngine.errors.storageFailed' })
    });
    const live = m.live === null ? null : new LiveFeed(j.sr, () => new LiveTracker(j.sr, m.live?.a4 ?? 440));
    const now = performance.now();
    const t: Take = {
      id: j.takeId, writer, meter: new Meter(j.sr, j.channels), live, sr: j.sr, channels: j.channels, pitch: [], liveOff: false,
      lastFlush: now, lastLevel: now, read: 0, end: null, finishing: false
    };
    take = t;
    if (s.kind !== 'memory') {
      const release = await lockTake(j.takeId);
      if (release !== null) locked.set(j.takeId, release);
    }
    await writer.begin();
    post({ type: 'begun', takeId: j.takeId, storage: s.kind as StoreKind });
    if (ring !== null && !polling) { polling = true; setTimeout(poll, POLL_MS); }
  } else if (m.type === 'discard') {
    if (store !== null) await discardTake(store, m.takeId);
    unlock(m.takeId);
    post({ type: 'discarded', takeId: m.takeId });
  } else {
    const caps: WorkerCaps = {
      opfsSync: hasSyncHandles(), opfs: typeof navigator !== 'undefined' && navigator.storage?.getDirectory !== undefined, idb: typeof indexedDB !== 'undefined'
    };
    post({ type: 'caps', caps });
  }
}

scope.onmessage = (e: MessageEvent<ToWriter>) => {
  fromMain(e.data).catch((err: unknown) => post({ type: 'error', key: 'cantoriumEngine.errors.writerFailed', detail: errorOf(err) }));
};
