/**
 * 2026-12-25 — THE BASS VOICE'S SUB-OCTAVE LAYER (documentation/CANTORIUM.md §6.2): a sine one octave below the bass track's
 * pitch — the corrected pitch the renderer sang, passed as `TrackContext.f0` — for the low end of a cappella pop. Per sample the
 * frequency is interpolated between the 5 ms pitch frames (in Hz) and integrated into a phase (a 4096-point sine table, linear
 * between entries: −100 dB), so the layer follows vibrato and glides without steps. Its amplitude follows the voice: the RMS of
 * the track over 30 ms around each frame × `db`; unvoiced frames fade it out within 10 ms. A 2nd-order low-pass at 160 Hz takes
 * the edges off the fades. Pure.
 */

import type { F0Track } from '../types';
import { centsToHz } from '../types';
import { lowpassSections, runSections } from './filters';

const TABLE = 4096;
const SINE: Float64Array = (() => {
  const t = new Float64Array(TABLE + 1);
  for (let i = 0; i <= TABLE; i += 1) t[i] = Math.sin((2 * Math.PI * i) / TABLE);
  return t;
})();

/** The sub-octave layer of `x` (same length); `db` is its RMS against the voice's. */
export function subOctave(x: Float32Array, sr: number, f0: F0Track, db: number): Float32Array {
  const n = x.length;
  const out = new Float32Array(n);
  const frames = f0.cents.length;
  if (n === 0 || frames === 0) return out;
  const hopS = f0.hop * sr;
  /* Energy per hop-sized block, then the 30 ms RMS around each frame. */
  const blocks = Math.ceil(n / hopS) + 1;
  const e = new Float64Array(blocks);
  for (let i = 0; i < n; i += 1) {
    const b = Math.floor(i / hopS);
    e[b] = e[b]! + x[i]! * x[i]!;
  }
  const level = 10 ** (db / 20) * Math.SQRT2;
  const hz = new Float64Array(frames), amp = new Float64Array(frames);
  const reach = Math.max(1, Math.round(0.015 / f0.hop));
  for (let f = 0; f < frames; f += 1) {
    const c = f0.cents[f]!;
    const on = !Number.isNaN(c) && f0.voiced[f]! >= 0.5;
    hz[f] = on ? centsToHz(c - 1200, f0.a4) : NaN;
    if (!on) continue;
    let acc = 0, count = 0;
    for (let b = Math.max(0, f - reach); b < Math.min(blocks, f + reach); b += 1) { acc += e[b]!; count += 1; }
    amp[f] = count === 0 ? 0 : Math.sqrt(acc / (count * hopS)) * level;
  }
  /* Unvoiced frames hold the nearest voiced pitch (the phase keeps running; the amplitude is 0 there). */
  let last = NaN;
  for (let f = 0; f < frames; f += 1) { if (!Number.isNaN(hz[f]!)) last = hz[f]!; else if (!Number.isNaN(last)) hz[f] = last; }
  last = NaN;
  for (let f = frames - 1; f >= 0; f -= 1) { if (!Number.isNaN(hz[f]!)) last = hz[f]!; else hz[f] = Number.isNaN(last) ? 0 : last; }
  const fade = 1 - Math.exp(-1 / (0.01 * sr / 3));
  let phase = 0, a = 0;
  for (let i = 0; i < n; i += 1) {
    const pos = i / hopS;
    const f = Math.min(frames - 1, Math.floor(pos));
    const g = Math.min(frames - 1, f + 1);
    const t = pos - f;
    const freq = hz[f]! + (hz[g]! - hz[f]!) * t;
    const want = amp[f]! + (amp[g]! - amp[f]!) * t;
    a += (want - a) * fade;
    phase += freq / sr;
    phase -= Math.floor(phase);
    const p = phase * TABLE;
    const k = Math.floor(p);
    out[i] = a * (SINE[k]! + (SINE[k + 1]! - SINE[k]!) * (p - k));
  }
  return runSections(out, lowpassSections(160, sr, 2));
}
