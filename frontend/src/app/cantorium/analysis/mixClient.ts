/**
 * 2026-12-25 — THE PAGE'S SIDE OF THE MIX WORKER (`mix.worker.ts`): one worker per open mix, started on first use and ended with
 * `dispose()`. Every call is a promise; big arrays are copied before they travel (the caller keeps its own). `mixLatest` is what the
 * mixer calls on every change: while one mix runs, only the newest request waits behind it — a request overtaken by a newer one is
 * answered `null` (the mixer drops it), so moving a fader quickly never stacks up work. Browser glue.
 */

import type { BusChain, TrackChain } from '../dsp/mix/types';
import type { MixOptions, MixResult, MixTrack, TrackInput } from '../ui/mix/mixEngine';
import type { EncodeFormat, MixJob, MixReply } from './mix.worker';

interface Waiting {
  readonly resolve: (r: MixReply) => void;
  readonly reject: (e: Error) => void;
}

const buf = (a: ArrayBufferView): ArrayBuffer => a.buffer as ArrayBuffer;

/** Copies of a track input's arrays (the caller's stay usable) and the buffers to hand over. */
function copyInput(input: TrackInput): { readonly input: TrackInput; readonly transfer: ArrayBuffer[] } {
  const transfer: ArrayBuffer[] = [];
  const pieces = input.pieces.map((p) => { const audio = p.audio.slice(); transfer.push(buf(audio)); return { ...p, audio }; });
  const roomTone = input.roomTone === undefined ? undefined : { sr: input.roomTone.sr, audio: input.roomTone.audio.slice() };
  if (roomTone !== undefined) transfer.push(buf(roomTone.audio));
  return { input: { ...input, pieces, ...(roomTone === undefined ? {} : { roomTone }) }, transfer };
}

export class MixClient {
  private worker: Worker | null = null;
  private next = 1;
  private readonly waiting = new Map<number, Waiting>();
  private running: Promise<MixResult | null> | null = null;
  private pending: { readonly bus: BusChain; readonly tracks: readonly MixTrack[]; readonly options: MixOptions; readonly done: (r: MixResult | null) => void; readonly fail: (e: Error) => void } | null = null;

  private start(): Worker {
    if (this.worker !== null) return this.worker;
    const w = new Worker(new URL('./mix.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<MixReply>) => {
      const one = this.waiting.get(e.data.id);
      if (one === undefined) return;
      this.waiting.delete(e.data.id);
      if (e.data.error !== undefined) one.reject(new Error(e.data.error));
      else one.resolve(e.data);
    };
    w.onerror = (e) => { for (const one of this.waiting.values()) one.reject(new Error(e.message)); this.waiting.clear(); };
    this.worker = w;
    return w;
  }

  private ask(job: MixJob, transfer: ArrayBuffer[] = []): Promise<MixReply> {
    const w = this.start();
    const id = this.next++;
    return new Promise<MixReply>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      w.postMessage({ ...job, id }, transfer);
    });
  }

  /** A track's input (its takes on the time line, the context of its chain). Resolves with its length in samples. */
  async setTrack(track: string, input: TrackInput): Promise<number> {
    const c = copyInput(input);
    return (await this.ask({ op: 'track', track, input: c.input }, c.transfer)).length ?? 0;
  }

  async dropTrack(track: string): Promise<void> { await this.ask({ op: 'drop', track }); }

  /** The denoise model's result for a track's input (`null`: back to the chain's own gating). */
  async setDenoised(track: string, denoised: { readonly maxDb: number; readonly audio: Float32Array } | null): Promise<void> {
    if (denoised === null) { await this.ask({ op: 'denoised', track, denoised: null }); return; }
    const audio = denoised.audio.slice();
    await this.ask({ op: 'denoised', track, denoised: { maxDb: denoised.maxDb, audio } }, [buf(audio)]);
  }

  /** One mix, in order with every other request (exports). */
  async mix(bus: BusChain, tracks: readonly MixTrack[], options: MixOptions = {}): Promise<MixResult> {
    const r = await this.ask({ op: 'mix', bus, tracks, options });
    if (r.mix === undefined) throw new Error('mix: no result');
    return r.mix;
  }

  /** The newest mix only: a request that a newer one overtook while it waited is answered `null`. */
  mixLatest(bus: BusChain, tracks: readonly MixTrack[], options: MixOptions = {}): Promise<MixResult | null> {
    return new Promise<MixResult | null>((done, fail) => {
      if (this.pending !== null) this.pending.done(null);
      this.pending = { bus, tracks, options, done, fail };
      if (this.running === null) this.drain();
    });
  }

  private drain(): void {
    const job = this.pending;
    if (job === null) { this.running = null; return; }
    this.pending = null;
    this.running = this.mix(job.bus, job.tracks, job.options).then(
      (r) => { job.done(r); return r; },
      (e: unknown) => { job.fail(e instanceof Error ? e : new Error(String(e))); return null; }
    ).finally(() => this.drain());
  }

  async input(track: string): Promise<Float32Array> {
    return (await this.ask({ op: 'input', track })).channels?.[0] ?? new Float32Array(0);
  }

  /** A track's stem: stereo, panned (`mono`: one channel after the fader, before the pan). */
  async stem(track: string, chain: TrackChain, mono = false): Promise<Float32Array[]> {
    return (await this.ask({ op: 'stem', track, chain, mono })).channels ?? [];
  }

  /** One input through a chain (mono after the fader); `null` chain: only placed and resampled to the mix rate. */
  async oneOff(input: TrackInput, chain: TrackChain | null): Promise<Float32Array> {
    const c = copyInput(input);
    return (await this.ask({ op: 'oneOff', input: c.input, chain }, c.transfer)).channels?.[0] ?? new Float32Array(0);
  }

  /** File bytes of audio (WAV/FLAC 24-bit, MP3). The channels are copied. */
  async encode(channels: readonly Float32Array[], sr: number, format: EncodeFormat): Promise<Uint8Array> {
    const copies = channels.map((c) => c.slice());
    const r = await this.ask({ op: 'encode', channels: copies, sr, format }, [...new Set(copies.map(buf))]);
    if (r.bytes === undefined) throw new Error('mix: no bytes');
    return r.bytes;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const one of this.waiting.values()) one.reject(new Error('mix: stopped'));
    this.waiting.clear();
    this.pending?.done(null);
    this.pending = null;
  }
}
