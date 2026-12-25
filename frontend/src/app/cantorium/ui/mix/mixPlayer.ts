/**
 * 2026-12-25 — PLAYING THE MIX (documentation/CANTORIUM.md "Mix"): what is heard is the bus's output — exactly what the export
 * writes, at the bus's target. A new result (a control changed and the worker mixed again) takes over AT THE SAME PLACE while
 * playing: the new buffer starts at the current position and the two cross over in 30 ms (equal gain ramps on two GainNodes), so a
 * change is heard at once without a gap or a click. A short clip (a preview of one track) plays on its own and pauses the mix.
 * One AudioContext at the mix rate, made on the first play (a user's tap). Browser-only.
 */

const CROSS_S = 0.03;

export class MixPlayer {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private node: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private clip: AudioBufferSourceNode | null = null;
  /** Context time when the current node started and the position it started from. */
  private startedAt = 0;
  private from = 0;
  private paused = 0;
  private listeners = new Set<() => void>();

  constructor(private readonly sr: number) {}

  /** Called when playing starts or stops (also at the end). */
  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private told(): void { for (const fn of this.listeners) fn(); }

  private context(): AudioContext {
    if (this.ctx === null) {
      try { this.ctx = new AudioContext({ sampleRate: this.sr, latencyHint: 'playback' }); } catch { this.ctx = new AudioContext({ latencyHint: 'playback' }); }
    }
    return this.ctx;
  }

  get playing(): boolean { return this.node !== null; }

  /** Seconds of the mix that sound now. */
  get position(): number {
    if (this.node === null || this.ctx === null) return this.paused;
    return Math.min(this.length, this.from + (this.ctx.currentTime - this.startedAt));
  }

  get length(): number { return this.buffer === null ? 0 : this.buffer.duration; }

  /** A new mix: kept for the next play; while playing it takes over at the current position. */
  setMix(left: Float32Array, right: Float32Array): void {
    const ctx = this.context();
    const b = ctx.createBuffer(2, Math.max(1, left.length), this.sr);
    if (left.length > 0) { b.copyToChannel(left as Float32Array<ArrayBuffer>, 0); b.copyToChannel(right as Float32Array<ArrayBuffer>, 1); }
    const at = this.position;
    this.buffer = b;
    if (this.node !== null) this.startAt(Math.min(at, b.duration), true);
    else this.paused = Math.min(this.paused, b.duration);
  }

  private startAt(from: number, cross: boolean): void {
    const ctx = this.context();
    if (this.buffer === null) return;
    const old = this.node;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    const gain = ctx.createGain();
    src.connect(gain).connect(ctx.destination);
    const t = ctx.currentTime + 0.005;
    if (cross && old !== null) {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(1, t + CROSS_S);
      old.gain.gain.setValueAtTime(1, t);
      old.gain.gain.linearRampToValueAtTime(0, t + CROSS_S);
      old.src.onended = null;
      old.src.stop(t + CROSS_S + 0.01);
    } else if (old !== null) {
      old.src.onended = null;
      old.src.stop();
    }
    src.start(t, Math.max(0, from));
    src.onended = () => { if (this.node?.src === src) { this.node = null; this.paused = 0; this.told(); } };
    this.node = { src, gain };
    this.startedAt = t;
    this.from = from;
  }

  async play(from?: number): Promise<void> {
    const ctx = this.context();
    if (ctx.state === 'suspended') await ctx.resume();
    this.stopClip();
    const at = from ?? (this.paused >= this.length - 0.05 ? 0 : this.paused);
    this.startAt(at, false);
    this.told();
  }

  pause(): void {
    if (this.node === null) return;
    this.paused = this.position;
    this.node.src.onended = null;
    this.node.src.stop();
    this.node = null;
    this.told();
  }

  /** Go to a place (playing on from there when playing). */
  seek(seconds: number): void {
    const at = Math.max(0, Math.min(this.length, seconds));
    if (this.node !== null) this.startAt(at, true);
    else this.paused = at;
    this.told();
  }

  /** Play a short clip on its own (the mix pauses). */
  async playClip(channels: readonly Float32Array[], sr: number): Promise<void> {
    const ctx = this.context();
    if (ctx.state === 'suspended') await ctx.resume();
    this.pause();
    this.stopClip();
    const first = channels[0];
    if (first === undefined || first.length === 0) return;
    const b = ctx.createBuffer(channels.length, first.length, sr);
    channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(ctx.destination);
    src.start();
    src.onended = () => { if (this.clip === src) this.clip = null; };
    this.clip = src;
  }

  stopClip(): void {
    if (this.clip === null) return;
    this.clip.onended = null;
    try { this.clip.stop(); } catch { /* already over */ }
    this.clip = null;
  }

  dispose(): void {
    this.pause();
    this.stopClip();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.listeners.clear();
  }
}
