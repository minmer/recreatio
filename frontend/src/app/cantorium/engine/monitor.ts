/**
 * 2026-12-25 — SOFTWARE MONITORING (documentation/CANTORIUM.md "Recording engine", order §1.4): hearing oneself through the browser
 * — the chosen input channel, a level, and a light reverb (a short decaying-noise room, generated here). Hardware direct monitoring
 * through the interface is better and recommended; this one shows its latency (the measured round trip of the device profile:
 * input → output is exactly the monitoring path), which in a browser is at best about 20–30 ms. Browser-only (Web Audio).
 */

import { gainOf } from './meters';
import type { Recorder } from './recorder';

/** A small room: stereo exponentially decaying noise, darker as it decays. Pure (seeded). */
export function reverbImpulse(sr: number, seconds = 0.8, decayS = 0.1, seed = 0x1234567): Float32Array[] {
  const n = Math.max(1, Math.round(sr * seconds));
  const out = [new Float32Array(n), new Float32Array(n)];
  let s = seed >>> 0;
  for (const ch of out) {
    let lp = 0;
    for (let i = 0; i < n; i += 1) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      const t = i / sr;
      /* The low-pass closes as the tail decays (air and walls take the highs first). */
      const a = Math.min(0.95, 0.2 + t * 1.2);
      lp = lp * a + ((s / 4294967296) * 2 - 1) * (1 - a);
      ch[i] = lp * Math.exp(-t / decayS) * (i < sr * 0.004 ? i / (sr * 0.004) : 1);
    }
  }
  return out;
}

export class SoftMonitor {
  private readonly pick: ChannelSplitterNode;
  private readonly dry: GainNode;
  private readonly send: GainNode;
  private readonly verb: ConvolverNode;
  private on = false;

  constructor(readonly rec: Recorder, channel = rec.capture.channels[0] ?? 0) {
    const ctx = rec.ctx;
    this.pick = ctx.createChannelSplitter(Math.max(1, rec.deviceChannels));
    this.dry = ctx.createGain();
    this.send = ctx.createGain();
    this.verb = ctx.createConvolver();
    const ir = reverbImpulse(ctx.sampleRate);
    const b = ctx.createBuffer(2, ir[0]!.length, ctx.sampleRate);
    b.copyToChannel(ir[0]! as Float32Array<ArrayBuffer>, 0);
    b.copyToChannel(ir[1]! as Float32Array<ArrayBuffer>, 1);
    this.verb.buffer = b;
    this.dry.gain.value = 0;
    this.send.gain.value = 0;
    rec.input.connect(this.pick);
    this.pick.connect(this.dry, Math.min(channel, Math.max(0, rec.deviceChannels - 1)));
    this.dry.connect(rec.out);
    this.dry.connect(this.send);
    this.send.connect(this.verb).connect(rec.out);
  }

  /** The round trip of the monitoring path, ms (the calibration's value when there is one). */
  latencyMs(profileLatencyMs?: number | null): number {
    return profileLatencyMs ?? this.rec.latencyHintMs();
  }

  /** Switch on at `levelDb` with `reverb` 0..1 (the reverb's send level). */
  start(levelDb = -6, reverb = 0.15): void {
    this.on = true;
    this.setLevel(levelDb);
    this.setReverb(reverb);
  }

  setLevel(levelDb: number): void {
    if (this.on) this.dry.gain.setTargetAtTime(gainOf(levelDb), this.rec.ctx.currentTime, 0.02);
  }

  setReverb(amount: number): void {
    if (this.on) this.send.gain.setTargetAtTime(Math.max(0, Math.min(1, amount)) * 0.5, this.rec.ctx.currentTime, 0.02);
  }

  stop(): void {
    this.on = false;
    this.dry.gain.setTargetAtTime(0, this.rec.ctx.currentTime, 0.02);
    this.send.gain.setTargetAtTime(0, this.rec.ctx.currentTime, 0.02);
  }

  dispose(): void {
    this.stop();
    try { this.rec.input.disconnect(this.pick); } catch { /* gone */ }
    this.pick.disconnect();
    this.dry.disconnect();
    this.send.disconnect();
    this.verb.disconnect();
  }
}
