/**
 * 2026-12-25 — THE CAPTURE PROCESSOR (documentation/CANTORIUM.md "Recording engine", order §1.1): an AudioWorklet on the audio
 * thread that keeps the chosen input channels as float32, sample-accurately from a start frame to a stop frame of the context's
 * clock, and hands them to the writer worker — through the SharedArrayBuffer ring (`ring.ts`) when the page is cross-origin
 * isolated, otherwise as blocks of 1024 frames posted over a MessagePort that goes straight to the writer (never through the
 * main thread); the writer sends the emptied buffers back for reuse, so the audio thread allocates nothing in steady state.
 * Between takes it can meter the input lightly (peak and RMS) for the level check. Runs in the AudioWorkletGlobalScope.
 */

import { FloatRing } from './ring';
import { CAPTURE_PROCESSOR, type CaptureOptions, type FromWorklet, type ToWorklet, type WorkletToWriter, type WriterToWorklet } from './protocol';

/* The AudioWorkletGlobalScope (not in TypeScript's DOM library). */
declare const currentFrame: number;
declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: new (options: { processorOptions?: unknown }) => AudioWorkletProcessor): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: { processorOptions?: unknown });
}

class CaptureProcessor extends AudioWorkletProcessor {
  private readonly keep: readonly number[];
  private readonly ch: number;
  private readonly blockFrames: number;
  private readonly ring: FloatRing | null;
  private readonly planar: (Float32Array | undefined)[];
  private writer: MessagePort | null = null;
  private take = '';
  private armed = false;
  private recording = false;
  private startFrame = 0;
  private stopFrame = Number.POSITIVE_INFINITY;
  /** Frames of the take on its time line (handed over + dropped), and posted (port path). */
  private taken = 0;
  private posted = 0;
  private droppedBase = 0;
  private block: Float32Array | null = null;
  private fill = 0;
  private readonly pool: ArrayBuffer[] = [];
  private meterOn = false;
  private meterPeak = 0;
  private meterSum = 0;
  private meterN = 0;
  private readonly meterEvery: number;

  constructor(options: { processorOptions?: unknown }) {
    super(options);
    const o = options.processorOptions as CaptureOptions;
    this.keep = o.channels.length > 0 ? o.channels : [0];
    this.ch = this.keep.length;
    this.blockFrames = o.blockFrames;
    this.ring = o.ring === null ? null : new FloatRing(o.ring);
    this.planar = new Array<Float32Array | undefined>(this.ch);
    this.meterEvery = Math.max(128, Math.round(sampleRate / Math.max(1, o.meterRate)));
    this.port.onmessage = (e: MessageEvent<ToWorklet>) => this.command(e.data);
  }

  private toMain(m: FromWorklet): void {
    this.port.postMessage(m);
  }

  private toWriter(m: WorkletToWriter, transfer?: Transferable[]): void {
    this.writer?.postMessage(m, transfer ?? []);
  }

  private command(m: ToWorklet): void {
    if (m.type === 'connect') {
      this.writer = m.port;
      this.writer.onmessage = (e: MessageEvent<WriterToWorklet>) => {
        if (e.data.type === 'recycle' && e.data.buffer.byteLength === this.blockFrames * this.ch * 4) this.pool.push(e.data.buffer);
      };
    } else if (m.type === 'start') {
      if (this.recording) this.finish();
      this.take = m.takeId;
      this.startFrame = m.frame;
      this.stopFrame = Number.POSITIVE_INFINITY;
      this.armed = true;
      this.taken = 0;
      this.posted = 0;
      this.fill = 0;
      if (this.ring !== null) { this.ring.reopen(); this.droppedBase = this.ring.dropped(); }
    } else if (m.type === 'stop') {
      if (m.takeId !== this.take) return;
      this.stopFrame = m.frame;
      /* Stopped before it began: an empty take. */
      if (this.armed && m.frame <= this.startFrame) {
        this.armed = false;
        this.recording = true;
        this.toWriter({ type: 'started', takeId: this.take, frame: this.startFrame });
        this.toMain({ type: 'started', takeId: this.take, frame: this.startFrame });
        this.finish();
      }
    } else {
      this.meterOn = m.on;
    }
  }

  process(inputs: Float32Array[][]): boolean {
    const input = inputs[0] ?? [];
    const n = input[0]?.length ?? 128;
    const f0 = currentFrame;
    if (this.armed && f0 + n > this.startFrame) {
      this.armed = false;
      this.recording = true;
      this.startFrame = Math.max(this.startFrame, f0);
      this.toWriter({ type: 'started', takeId: this.take, frame: this.startFrame });
      this.toMain({ type: 'started', takeId: this.take, frame: this.startFrame });
    }
    if (this.recording) {
      const a = Math.max(0, this.startFrame - f0);
      const b = Math.max(a, Math.min(n, this.stopFrame - f0));
      if (b > a) this.hand(input, a, b);
      if (f0 + n >= this.stopFrame) this.finish();
    }
    if (this.meterOn) this.meter(input[this.keep[0]!], n);
    return true;
  }

  /** Hand frames a..b of this quantum over. */
  private hand(input: readonly Float32Array[], a: number, b: number): void {
    const count = b - a;
    for (let c = 0; c < this.ch; c += 1) this.planar[c] = input[this.keep[c]!];
    if (this.ring !== null) {
      this.ring.write(this.planar, count, a);
      this.taken += count;
      return;
    }
    let done = 0;
    while (done < count) {
      if (this.block === null) {
        const reuse = this.pool.pop();
        this.block = reuse !== undefined ? new Float32Array(reuse) : new Float32Array(this.blockFrames * this.ch);
        this.fill = 0;
      }
      const block = this.block;
      const m = Math.min(count - done, this.blockFrames - this.fill);
      const ch = this.ch;
      for (let c = 0; c < ch; c += 1) {
        const src = this.planar[c];
        let at = this.fill * ch + c;
        if (src === undefined) for (let i = 0; i < m; i += 1, at += ch) block[at] = 0;
        else for (let i = 0; i < m; i += 1, at += ch) block[at] = src[a + done + i]!;
      }
      this.fill += m;
      done += m;
      if (this.fill === this.blockFrames) this.post();
    }
    this.taken += count;
  }

  private post(): void {
    const block = this.block;
    if (block === null || this.fill === 0) return;
    this.toWriter({ type: 'block', takeId: this.take, at: this.posted, frames: this.fill, buffer: block.buffer as ArrayBuffer }, [block.buffer as ArrayBuffer]);
    this.posted += this.fill;
    this.block = null;
    this.fill = 0;
  }

  private finish(): void {
    if (!this.recording) return;
    this.recording = false;
    this.post();
    const dropped = this.ring === null ? 0 : this.ring.dropped() - this.droppedBase;
    this.ring?.close();
    this.toWriter({ type: 'stopped', takeId: this.take, frames: this.taken, dropped });
    this.toMain({ type: 'stopped', takeId: this.take, frame: this.startFrame + this.taken, frames: this.taken, dropped });
  }

  private meter(x: Float32Array | undefined, n: number): void {
    if (x !== undefined) {
      for (let i = 0; i < n; i += 1) {
        const v = x[i]!;
        const a = v < 0 ? -v : v;
        if (a > this.meterPeak) this.meterPeak = a;
        this.meterSum += v * v;
      }
    }
    this.meterN += n;
    if (this.meterN >= this.meterEvery) {
      this.toMain({ type: 'level', peak: this.meterPeak, rms: Math.sqrt(this.meterSum / this.meterN), frame: currentFrame + n });
      this.meterPeak = 0;
      this.meterSum = 0;
      this.meterN = 0;
    }
  }
}

registerProcessor(CAPTURE_PROCESSOR, CaptureProcessor);
