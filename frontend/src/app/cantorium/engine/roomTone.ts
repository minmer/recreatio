/**
 * 2026-12-25 — ROOM TONE (documentation/CANTORIUM.md "Recording engine", order §1.5): before the first take of a session, three
 * seconds of the quiet room. They give the clean-up its noise profile (the samples are kept with the session) and a noise-floor
 * warning above −55 dBFS; mains hum (50/60 Hz and harmonics) is named when it dominates. Pure: results are i18n keys + values.
 */

import { dbOf } from './meters';

export const ROOM_TONE_S = 3;
export const NOISE_WARN_DB = -55;

export interface RoomTone {
  /** The floor: mean power of the quieter 80 % of 50 ms frames, dBFS (a cough or a chair does not count). */
  readonly noiseDb: number;
  readonly peakDb: number;
  /** Mains hum found: its base frequency, and its level, dBFS. */
  readonly humHz: 50 | 60 | null;
  readonly humDb: number | null;
  readonly warning: boolean;
  /** i18n key (`cantoriumEngine.roomTone.*`) and values. */
  readonly key: string;
  readonly values: Readonly<Record<string, number>>;
}

/** Power of one frequency over a signal (Goertzel), as the mean square of that sine component. */
function tonePower(x: Float32Array, from: number, to: number, hz: number, sr: number): number {
  const w = (2 * Math.PI * hz) / sr;
  const k = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = from; i < to; i += 1) { const s0 = x[i]! + k * s1 - s2; s2 = s1; s1 = s0; }
  const n = to - from;
  const re = s1 - s2 * Math.cos(w), im = s2 * Math.sin(w);
  /* |X|² → amplitude² / 4 · n² ; the sine's mean square is amplitude² / 2. */
  return (2 * (re * re + im * im)) / (n * n);
}

/** Analyse the room tone (mono). The first quarter second is skipped (the click of the button, the settling input). */
export function analyseRoomTone(x: Float32Array, sr: number): RoomTone {
  const skip = Math.min(Math.floor(sr * 0.25), Math.floor(x.length / 4));
  const frame = Math.max(1, Math.round(sr * 0.05));
  /* DC off first (a cheap one-pole high-pass at ~20 Hz). */
  const y = new Float32Array(x.length - skip);
  const a = Math.exp((-2 * Math.PI * 20) / sr);
  let px = 0, py = 0, peak = 0;
  for (let i = 0; i < y.length; i += 1) {
    const v = x[i + skip]!;
    const o = a * (py + v - px);
    px = v; py = o; y[i] = o;
    const m = v < 0 ? -v : v;
    if (m > peak) peak = m;
  }
  const powers: number[] = [];
  for (let i = 0; i + frame <= y.length; i += frame) {
    let e = 0;
    for (let j = i; j < i + frame; j += 1) e += y[j]! * y[j]!;
    powers.push(e / frame);
  }
  powers.sort((p, q) => p - q);
  const keep = Math.max(1, Math.floor(powers.length * 0.8));
  let floor = 0;
  for (let i = 0; i < keep && i < powers.length; i += 1) floor += powers[i]!;
  floor /= keep;
  const noiseDb = dbOf(Math.sqrt(floor));
  let total = 0;
  for (let i = 0; i < y.length; i += 1) total += y[i]! * y[i]!;
  total /= Math.max(1, y.length);
  /* Hum: the base and two harmonics, at both mains frequencies; named when they carry most of the noise. */
  let humHz: 50 | 60 | null = null, humPower = 0;
  if (y.length > sr * 0.5) {
    for (const base of [50, 60] as const) {
      let p = 0;
      for (const h of [1, 2, 3]) p += tonePower(y, 0, y.length, base * h, sr);
      if (p > humPower) { humPower = p; humHz = base; }
    }
    if (!(humPower > 0.5 * total) || dbOf(Math.sqrt(humPower)) < -75) humHz = null;
  }
  const humDb = humHz === null ? null : dbOf(Math.sqrt(humPower));
  const warning = noiseDb > NOISE_WARN_DB;
  const key = humHz !== null && warning ? 'cantoriumEngine.roomTone.hum' : warning ? 'cantoriumEngine.roomTone.noisy' : 'cantoriumEngine.roomTone.quiet';
  const values: Record<string, number> = { db: Math.round(noiseDb), limit: NOISE_WARN_DB };
  if (humHz !== null) values.hz = humHz;
  return { noiseDb, peakDb: dbOf(peak), humHz, humDb, warning, key, values };
}
