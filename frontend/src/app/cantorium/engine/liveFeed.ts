/**
 * 2026-12-25 — THE LIVE PITCH WHILE RECORDING (documentation/CANTORIUM.md "Live help while singing", order §8): the writer worker
 * hands every stored block to a `LiveFeed`, which runs the light tracker (`dsp/live.ts`) on it — but the tracker may use only a
 * share of real time (default half a core). When it costs more, the feed rests: it skips blocks until the time is paid back, then
 * tracks a stretch again (a new tracker at the first block after a gap). So the karaoke line drops frames and the writer — which
 * stores every block before it is fed here — never falls behind: the recording never loses audio. A tracker that throws is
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
interface StreamTracker {
  push(block: Float32Array): readonly PitchFrame[];
}

interface LiveFeedOptions {
  /** Share of real time the tracker may use (0..1). */
  readonly share?: number;
  /** Hysteresis: rest when the tracker is this far ahead of its share, track again when this far below it (ms). */
  readonly restMs?: number;
  /** The tracker gets the audio in pieces of this many seconds (its frame step: it computes at most two frames per push). */
  readonly pieceS?: number;
  readonly clock?: () => number;
}

export class LiveFeed {
  private tracker: StreamTracker | null = null;
  /** Take frame of the tracker's first sample, and the frame it expects next (a gap restarts it). */
  private base = 0;
  private expect = -1;
  private pending: { data: Float32Array; frames: number; frame: number } | null = null;
  private buffer = new Float32Array(0);
  /** Tracker time spent minus its share of the audio time pushed (ms). */
  private debt = 0;
  private resting = false;
  private skippedFrames = 0;
  private failed = false;
  private readonly share: number;
  private readonly restMs: number;
  private readonly clock: () => number;
  private readonly piece: number;

  constructor(readonly sr: number, private readonly make: () => StreamTracker, options: LiveFeedOptions = {}) {
    this.share = Math.max(0.05, Math.min(1, options.share ?? 0.5));
    this.restMs = options.restMs ?? 40;
    this.clock = options.clock ?? (() => performance.now());
    this.piece = Math.max(1, Math.round((options.pieceS ?? 0.01) * sr));
  }

  /** Audio frames the live view skipped so far. */
  get skipped(): number { return this.skippedFrames; }
  /** The tracker failed; no live pitch for this take. */
  get off(): boolean { return this.failed; }

  /** Hand over `frames` mono samples of `mono` (copied) that begin at take frame `frame`. */
  push(mono: Float32Array, frames: number, frame: number): void {
    if (this.failed) return;
    this.debt -= (frames / this.sr) * 1000 * this.share;
    if (this.debt < -this.restMs) this.debt = -this.restMs;
    if (this.pending !== null) this.skippedFrames += this.pending.frames;
    if (this.buffer.length < frames) this.buffer = new Float32Array(Math.max(frames, 1024));
    this.buffer.set(mono.subarray(0, frames));
    this.pending = { data: this.buffer, frames, frame };
  }

  /** Track the block handed over, unless the tracker has used up its share. */
  pump(): PitchFrame[] {
    const q = this.pending;
    this.pending = null;
    const out: PitchFrame[] = [];
    if (this.failed || q === null) return out;
    if (this.resting && this.debt <= -this.restMs / 2) this.resting = false;
    if (!this.resting && this.debt > this.restMs) this.resting = true;
    if (this.resting) {
      this.skippedFrames += q.frames;
      this.tracker = null;
      return out;
    }
    const t0 = this.clock();
    try {
      if (this.tracker === null || q.frame !== this.expect) {
        this.tracker = this.make();
        this.base = q.frame;
      }
      this.expect = q.frame + q.frames;
      const offset = this.base / this.sr;
      for (let at = 0; at < q.frames; at += this.piece) {
        const frames = this.tracker.push(q.data.subarray(at, Math.min(q.frames, at + this.piece)));
        for (const f of frames) out.push({ t: offset + f.t, cents: f.cents, conf: f.conf });
      }
    } catch {
      this.failed = true;
      this.tracker = null;
    }
    this.debt += this.clock() - t0;
    return out;
  }
}
