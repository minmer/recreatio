/**
 * 2026-12-25 — THE LIVE PITCH WHILE RECORDING (documentation/CANTORIUM.md "Live help while singing", order §8): the writer worker
 * hands every stored block to a `LiveFeed`, which runs the light tracker (`dsp/live.ts`) on it within a time budget per call.
 * When the tracker falls behind, the oldest queued audio is skipped and the tracker starts again at the newest — the karaoke line
 * drops frames, the recording never loses audio (the chunks are written before the feed is pumped). A tracker that throws is
 * switched off for the take. Frame times are in seconds from the take's first sample. Pure.
 */

export interface PitchFrame {
  /** Seconds from the take's first sample. */
  readonly t: number;
  /** Cents on the MIDI scale, NaN where there is no pitch. */
  readonly cents: number;
  readonly conf: number;
}

/** What the feed needs of a tracker (`LiveTracker` of `dsp/live.ts`): frame times from its own first sample. */
export interface StreamTracker {
  push(block: Float32Array): readonly PitchFrame[];
}

export interface LiveFeedOptions {
  /** Queued audio beyond this is skipped (s). */
  readonly maxLagS?: number;
  /** Time the tracker may take per `pump` (ms). */
  readonly budgetMs?: number;
  readonly clock?: () => number;
}

interface Queued {
  data: Float32Array;
  frames: number;
  frame: number;
}

export class LiveFeed {
  private tracker: StreamTracker | null = null;
  /** Take frame of the tracker's first sample. */
  private base = 0;
  /** Take frame the tracker expects next (a gap restarts it). */
  private expect = -1;
  private readonly queue: Queued[] = [];
  private readonly pool: Float32Array[] = [];
  private queuedFrames = 0;
  private skippedFrames = 0;
  private failed = false;
  private readonly maxLag: number;
  private readonly budget: number;
  private readonly clock: () => number;

  constructor(readonly sr: number, private readonly make: () => StreamTracker, options: LiveFeedOptions = {}) {
    this.maxLag = Math.round((options.maxLagS ?? 0.15) * sr);
    this.budget = options.budgetMs ?? 6;
    this.clock = options.clock ?? (() => performance.now());
  }

  /** Audio frames the live view skipped so far. */
  get skipped(): number { return this.skippedFrames; }
  /** The tracker failed; no live pitch for this take. */
  get off(): boolean { return this.failed; }

  /** Queue `frames` mono samples of `mono` (copied) that begin at take frame `frame`. */
  push(mono: Float32Array, frames: number, frame: number): void {
    if (this.failed) return;
    let data = this.pool.pop();
    if (data === undefined || data.length < frames) data = new Float32Array(Math.max(frames, 1024));
    data.set(mono.subarray(0, frames));
    this.queue.push({ data, frames, frame });
    this.queuedFrames += frames;
    /* Behind: skip the oldest audio, restart the tracker at what is left. */
    while (this.queuedFrames > this.maxLag && this.queue.length > 1) {
      const old = this.queue.shift()!;
      this.queuedFrames -= old.frames;
      this.skippedFrames += old.frames;
      this.pool.push(old.data);
      this.tracker = null;
    }
  }

  /** Track what is queued, as long as the budget allows. */
  pump(): PitchFrame[] {
    const out: PitchFrame[] = [];
    if (this.failed) return out;
    const t0 = this.clock();
    while (this.queue.length > 0 && this.clock() - t0 < this.budget) {
      const q = this.queue.shift()!;
      this.queuedFrames -= q.frames;
      if (this.tracker === null || q.frame !== this.expect) {
        try { this.tracker = this.make(); } catch { this.failed = true; break; }
        this.base = q.frame;
      }
      this.expect = q.frame + q.frames;
      try {
        const frames = this.tracker.push(q.data.subarray(0, q.frames));
        const offset = this.base / this.sr;
        for (const f of frames) out.push({ t: offset + f.t, cents: f.cents, conf: f.conf });
      } catch {
        this.failed = true;
      }
      this.pool.push(q.data);
      if (this.failed) break;
    }
    if (this.failed) { for (const q of this.queue.splice(0)) this.pool.push(q.data); this.queuedFrames = 0; }
    return out;
  }
}
