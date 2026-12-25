/**
 * 2026-12-25 — A SINGLE-PRODUCER / SINGLE-CONSUMER FLOAT RING for the recorder (documentation/CANTORIUM.md "Recording engine"):
 * the capture worklet writes the chosen input channels into it on the audio thread, the writer worker reads them interleaved
 * and stores them. Used only when the page is cross-origin isolated (SharedArrayBuffer); otherwise blocks travel by MessagePort.
 *
 * Lock-free: the producer owns the write counter, the consumer the read counter, both are unsigned 32-bit frame counts in an
 * Int32Array read and written with Atomics (sequentially consistent: the samples written before a counter store are seen by
 * the thread that loads the new counter). The capacity is a power of two, so `counter & (capacity − 1)` stays continuous when
 * the counters wrap at 2^32. When the ring is full the producer writes what fits and counts the rest as dropped — it never
 * blocks the audio thread. Pure: runs in worklets, workers and Node.
 */

/** Header slots (Int32). */
const WRITE = 0;
const READ = 1;
const DROPPED = 2;
const CLOSED = 3;
const SLOTS = 4;

/** What both sides need to open the same ring (structured-cloneable). */
export interface RingBuffers {
  readonly header: SharedArrayBuffer;
  readonly data: SharedArrayBuffer;
  /** Interleaved channels per frame. */
  readonly channels: number;
  /** Frames; a power of two. */
  readonly capacity: number;
}

const pow2 = (n: number): number => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

export class FloatRing {
  readonly channels: number;
  readonly capacity: number;
  private readonly mask: number;
  private readonly head: Int32Array;
  private readonly data: Float32Array;

  /**
   * A new ring of at least `frames` frames. `start` presets both counters (the checks use it to cross the 2^32 wrap).
   */
  static create(frames: number, channels: number, start = 0): FloatRing {
    const capacity = pow2(frames);
    const header = new SharedArrayBuffer(SLOTS * 4);
    const data = new SharedArrayBuffer(capacity * channels * 4);
    const head = new Int32Array(header);
    head[WRITE] = start | 0;
    head[READ] = start | 0;
    return new FloatRing({ header, data, channels, capacity });
  }

  constructor(readonly buffers: RingBuffers) {
    if ((buffers.capacity & (buffers.capacity - 1)) !== 0) throw new Error('ring capacity must be a power of two');
    this.channels = buffers.channels;
    this.capacity = buffers.capacity;
    this.mask = buffers.capacity - 1;
    this.head = new Int32Array(buffers.header);
    this.data = new Float32Array(buffers.data);
  }

  /** Frames waiting to be read. */
  available(): number {
    return (Atomics.load(this.head, WRITE) - Atomics.load(this.head, READ)) >>> 0;
  }

  /** Frames that can be written now. */
  space(): number {
    return this.capacity - this.available();
  }

  /** Total frames the producer could not write because the ring was full. */
  dropped(): number {
    return Atomics.load(this.head, DROPPED) >>> 0;
  }

  /** Total frames written so far (unsigned, wraps at 2^32). */
  written(): number {
    return Atomics.load(this.head, WRITE) >>> 0;
  }

  /**
   * Producer: write `count` frames from planar channel arrays (`planar[c][offset + i]`; a missing channel is written as
   * silence). Returns the frames written; frames that do not fit are counted as dropped.
   */
  write(planar: readonly (Float32Array | undefined)[], count: number, offset = 0): number {
    const w = Atomics.load(this.head, WRITE);
    const r = Atomics.load(this.head, READ);
    const free = this.capacity - ((w - r) >>> 0);
    const n = Math.min(count, free);
    const ch = this.channels;
    const data = this.data;
    const mask = this.mask;
    for (let c = 0; c < ch; c += 1) {
      const src = planar[c];
      let pos = w >>> 0;
      if (src === undefined) {
        for (let i = 0; i < n; i += 1, pos += 1) data[(pos & mask) * ch + c] = 0;
      } else {
        for (let i = 0; i < n; i += 1, pos += 1) data[(pos & mask) * ch + c] = src[offset + i]!;
      }
    }
    Atomics.store(this.head, WRITE, (w + n) | 0);
    if (n < count) Atomics.add(this.head, DROPPED, count - n);
    Atomics.notify(this.head, WRITE);
    return n;
  }

  /** Consumer: read up to `maxFrames` frames interleaved into `out` (which must hold them). Returns the frames read. */
  read(out: Float32Array, maxFrames = Math.floor(out.length / this.channels)): number {
    const w = Atomics.load(this.head, WRITE);
    const r = Atomics.load(this.head, READ);
    const n = Math.min(maxFrames, (w - r) >>> 0, Math.floor(out.length / this.channels));
    const ch = this.channels;
    const start = (r >>> 0) & this.mask;
    const first = Math.min(n, this.capacity - start);
    out.set(this.data.subarray(start * ch, (start + first) * ch), 0);
    if (first < n) out.set(this.data.subarray(0, (n - first) * ch), first * ch);
    Atomics.store(this.head, READ, (r + n) | 0);
    return n;
  }

  /** Producer: no more frames will come. */
  close(): void {
    Atomics.store(this.head, CLOSED, 1);
    Atomics.notify(this.head, WRITE);
  }

  /** Producer: open again for a new take (the counters keep running). */
  reopen(): void {
    Atomics.store(this.head, CLOSED, 0);
  }

  closed(): boolean {
    return Atomics.load(this.head, CLOSED) === 1;
  }
}
