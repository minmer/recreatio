/**
 * 2026-12-25 — THE GUIDE SYNTH of the headphone mix (documentation/MUSIC.md, "Guide synth"): a voice of the score as a soft,
 * clearly pitched tone, the click of the score's beats (with a count-in) and the reference pitch before a take. Additive tones from
 * band-limited wavetables (6 partials soft, 12 bright, 3 hum; partials above 0.45·sr left out), exact pitch on the session's A4,
 * a gentle ADSR; percussion notes (vocal percussion) become short kick / snare / hat hits by their staff position. Deterministic
 * (no Math.random), sample-accurate on the tempo map, mono Float32Array at `sr`. Pure, runs in a worker and in Node.
 */

import type { Score, TimedNote } from './score';
import { beatGrid, countIn, quartersAt, secondsAt } from './tempo';

export interface GuideOptions {
  readonly a4?: number;
  /** Peak level of a note at mf, dBFS (default −18). */
  readonly levelDb?: number;
  readonly timbre?: 'soft' | 'bright' | 'hum';
  /** Output length in seconds (default: to the end of the last note's release). */
  readonly length?: number;
  readonly attackMs?: number;
  readonly releaseMs?: number;
  /** Follow the notes' dynamics mildly (pp −9 dB … ff +4 dB around mf); default true. */
  readonly dynamics?: boolean;
}

interface ClickOptions {
  readonly sound?: 'wood' | 'beep' | 'soft';
  /** Peak level of the accented beat, dBFS (default −18); the other beats are `accentDb` lower (default 4). */
  readonly levelDb?: number;
  readonly accentDb?: number;
  /**
   * Count-in bars before `from` (default 0). The output then starts `countIn(score, from, bars).seconds` before `from`: sample 0 is
   * the first count-in beat.
   */
  readonly countInBars?: number;
}

const TABLE = 4096;
const PARTIALS: Readonly<Record<'soft' | 'bright' | 'hum', readonly number[]>> = {
  soft: [1, 0.5, 0.26, 0.14, 0.08, 0.045],
  bright: Array.from({ length: 12 }, (_, i) => 1 / (i + 1) ** 1.15),
  hum: [1, 0.22, 0.05]
};
const DYNAMIC_DB: Readonly<Record<string, number>> = { ppp: -12, pp: -9, p: -6, mp: -3, mf: 0, f: 2, ff: 4, fff: 6, sf: 2, sfz: 2, fz: 2, fp: 2 };
const tables = new Map<string, Float32Array>();

/** A single cycle of `count` partials, peak 1, with one extra sample for interpolation. */
function wavetable(timbre: 'soft' | 'bright' | 'hum', count: number): Float32Array {
  const key = `${timbre}:${count}`;
  const hit = tables.get(key);
  if (hit !== undefined) return hit;
  const amps = PARTIALS[timbre].slice(0, Math.max(1, count));
  const t = new Float32Array(TABLE + 1);
  let peak = 0;
  for (let i = 0; i < TABLE; i++) {
    const x = (2 * Math.PI * i) / TABLE;
    let v = 0;
    for (let n = 0; n < amps.length; n++) v += amps[n]! * Math.sin((n + 1) * x);
    t[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < TABLE; i++) t[i]! /= peak;
  t[TABLE] = t[0]!;
  tables.set(key, t);
  return t;
}

const dbToGain = (db: number): number => 10 ** (db / 20);
const hz = (midi: number, a4: number): number => a4 * 2 ** ((midi - 69) / 12);

/** Add one tone: linear attack, decay to 0.8 over 120 ms, quadratic release after `s1`. */
function addTone(out: Float32Array, table: Float32Array, s0: number, s1: number, inc: number, gain: number, att: number, rel: number, decay: number): void {
  const sus = 0.8;
  const dmul = Math.exp(-1 / decay);
  const end = Math.min(out.length, s1 + rel);
  const attEnd = Math.min(s0 + att, s1);
  let phase = 0;
  let x = 1;
  let held = 0;
  let s = s0;
  // Before the first sample of the output (a note starting before 0): only the state moves on.
  for (; s < 0 && s < end; s++) {
    if (s < attEnd) held = (s - s0) / att;
    else if (s < s1) { x *= dmul; held = sus + (1 - sus) * x; }
    phase += inc;
    if (phase >= TABLE) phase -= TABLE;
  }
  // Attack, then decay towards the sustain level, then the release — one loop each, the oscillator inline.
  for (const stop = Math.min(attEnd, end); s < stop; s++) {
    held = (s - s0) / att;
    const i = phase | 0;
    const a = table[i]!;
    out[s]! += gain * held * (a + (table[i + 1]! - a) * (phase - i));
    phase += inc;
    if (phase >= TABLE) phase -= TABLE;
  }
  for (const stop = Math.min(s1, end); s < stop; s++) {
    x *= dmul;
    held = sus + (1 - sus) * x;
    const i = phase | 0;
    const a = table[i]!;
    out[s]! += gain * held * (a + (table[i + 1]! - a) * (phase - i));
    phase += inc;
    if (phase >= TABLE) phase -= TABLE;
  }
  const step = 1 / rel;
  let f = 1 - (s - s1) * step;
  for (; s < end; s++) {
    const env = held * f * f;
    const i = phase | 0;
    const a = table[i]!;
    out[s]! += gain * env * (a + (table[i + 1]! - a) * (phase - i));
    phase += inc;
    if (phase >= TABLE) phase -= TABLE;
    f -= step;
  }
}

/** Xorshift noise in −1..1, seeded. */
function noise(seed: number): () => number {
  let s = (seed | 0) || 0x9e3779b9;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2147483648 - 1; };
}

/** A percussion hit by staff position: kick (F4 and below), snare (up to C5), hat (above). Returns its length in samples. */
function addHit(out: Float32Array, s0: number, sr: number, midi: number, gain: number, seed: number): number {
  const rnd = noise(seed);
  const kind = midi <= 67 ? 0 : midi <= 75 ? 1 : 2;
  const len = Math.round(sr * (kind === 0 ? 0.25 : kind === 1 ? 0.2 : 0.08));
  let phase = 0;
  let prev = 0;
  for (let k = 0; k < len; k++) {
    const s = s0 + k;
    if (s >= out.length) break;
    const t = k / sr;
    let v: number;
    if (kind === 0) {
      phase += (2 * Math.PI * (50 + 100 * Math.exp(-t / 0.03))) / sr;
      v = Math.sin(phase) * Math.exp(-t / 0.12);
    } else if (kind === 1) {
      phase += (2 * Math.PI * 190) / sr;
      v = (0.7 * rnd() * Math.exp(-t / 0.07) + 0.5 * Math.sin(phase) * Math.exp(-t / 0.05));
    } else {
      const n = rnd();
      v = (n - prev) * 0.6 * Math.exp(-t / 0.025);
      prev = n;
    }
    if (s >= 0) out[s]! += gain * v;
  }
  return len;
}

/** One voice as a gentle sung-like guide, sample-accurate on the tempo map (`length` seconds, default: to the last note). */
export function renderGuide(notes: readonly TimedNote[], sr: number, options?: GuideOptions): Float32Array {
  const a4 = options?.a4 ?? 440;
  const timbre = options?.timbre ?? 'soft';
  const att = Math.max(1, Math.round(((options?.attackMs ?? 30) / 1000) * sr));
  const rel = Math.max(1, Math.round(((options?.releaseMs ?? 80) / 1000) * sr));
  const level = options?.levelDb ?? -18;
  const follow = options?.dynamics ?? true;
  const decay = 0.12 * sr;
  let lastEnd = 0;
  for (const n of notes) lastEnd = Math.max(lastEnd, n.end + (n.unpitched === true ? 0.25 : (rel + 1) / sr));
  const out = new Float32Array(Math.max(0, Math.ceil((options?.length ?? lastEnd) * sr)));
  for (const n of notes) {
    const gain = dbToGain(level + (follow && n.dynamic !== undefined ? DYNAMIC_DB[n.dynamic] ?? 0 : 0));
    const s0 = Math.round(n.start * sr);
    if (n.unpitched === true) { addHit(out, s0, sr, n.midi, gain, n.index + 1); continue; }
    const f = hz(n.midi, a4);
    const count = Math.max(1, Math.min(PARTIALS[timbre].length, Math.floor((0.45 * sr) / f)));
    const s1 = Math.max(s0 + 1, Math.round(n.end * sr));
    addTone(out, wavetable(timbre, count), s0, s1, (f / sr) * TABLE, gain, att, rel, decay);
  }
  return out;
}

/** The click sound: starts at full level on its first sample (the beat), then decays. */
function clickWave(sound: 'wood' | 'beep' | 'soft', sr: number, accent: boolean): Float32Array {
  const len = Math.round(sr * (sound === 'soft' ? 0.08 : sound === 'beep' ? 0.05 : 0.04));
  const w = new Float32Array(len);
  const f = sound === 'wood' ? (accent ? 2400 : 1800) : sound === 'beep' ? (accent ? 1500 : 1000) : accent ? 880 : 660;
  const fade = Math.round(sr * 0.005);
  for (let k = 0; k < len; k++) {
    const t = k / sr;
    const c = Math.cos(2 * Math.PI * f * t);
    let v: number;
    if (sound === 'wood') v = (0.8 * c + 0.2 * Math.cos(2 * Math.PI * 2.7 * f * t)) * Math.exp(-t / 0.008);
    else if (sound === 'beep') v = c * (k > len - fade ? (len - k) / fade : 1);
    else v = c * Math.exp(-t / 0.02) * 0.6;
    w[k] = v;
  }
  return w;
}

/**
 * The click of the score's beats from `from` to `to` seconds; the first beat of a bar accented. With `countInBars`, the count-in
 * bars come first (see `ClickOptions.countInBars`).
 */
export function renderClick(score: Score, sr: number, from: number, to: number, options?: ClickOptions): Float32Array {
  const sound = options?.sound ?? 'wood';
  const level = options?.levelDb ?? -18;
  const pre = countIn(score, from, options?.countInBars ?? 0);
  const origin = from - pre.seconds;
  const out = new Float32Array(Math.max(0, Math.round((to - origin) * sr)));
  const strong = clickWave(sound, sr, true);
  const weak = clickWave(sound, sr, false);
  const gStrong = dbToGain(level);
  const gWeak = dbToGain(level - (options?.accentDb ?? 4));
  const put = (t: number, accent: boolean): void => {
    const s0 = Math.round((t - origin) * sr);
    const w = accent ? strong : weak;
    const g = accent ? gStrong : gWeak;
    const end = Math.min(out.length, s0 + w.length);
    for (let s = Math.max(0, s0); s < end; s++) out[s]! += g * w[s - s0]!;
  };
  for (const b of pre.beats) put(from + b.t, b.accent);
  for (const b of beatGrid(score, quartersAt(score, from), quartersAt(score, to))) put(secondsAt(score, b.q), b.accent);
  return out;
}

/** A reference pitch before a take: nearly pure (two weak overtones), 40 ms soft attack, 150 ms release, peak −12 dBFS. */
export function referenceTone(midi: number, sr: number, seconds: number, a4 = 440): Float32Array {
  const n = Math.max(0, Math.round(seconds * sr));
  const out = new Float32Array(n);
  const f = hz(midi, a4);
  const amps = [1, 0.1, 0.03];
  const gain = dbToGain(-12) / amps.reduce((s, a) => s + a, 0);
  const att = 0.04 * sr;
  const rel = Math.min(0.15 * sr, n / 2);
  const w = (2 * Math.PI * f) / sr;
  for (let k = 0; k < n; k++) {
    const up = k < att ? Math.sin((Math.PI / 2) * (k / att)) ** 2 : 1;
    const down = k > n - rel ? Math.sin((Math.PI / 2) * ((n - k) / rel)) ** 2 : 1;
    const x = w * k;
    out[k] = gain * up * down * (Math.sin(x) + amps[1]! * Math.sin(2 * x) + amps[2]! * Math.sin(3 * x));
  }
  return out;
}
