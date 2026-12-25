/**
 * 2026-12-25 — WHAT THE HEADPHONES PLAY WHILE RECORDING (documentation/CANTORIUM.md "Recording engine", order §1.6): the sources
 * of the headphone mix — the score's other voices from the guide synth, the tracks already recorded (processed or dry, as the
 * caller gives them), the click with its own level and sound, the count-in, a reference pitch before the take — each with a
 * level and a pan. `player.ts` plays them; `mixDown` renders exactly the same sum, which the bleed check after the take compares
 * with the recording. Pure (the guide synth and the tempo map are `music/score/`'s).
 */

import { referenceTone, renderClick, renderGuide } from '../../music/score/guideSynth';
import type { Score, TimedNote } from '../../music/score/score';
import { timedNotes } from '../../music/score/tempo';
import type { SessionSettings } from '../store/model';
import { gainOf } from './meters';
import { barSeconds, type MeterAt, type TakePlan } from './transport';

export type SourceKind = 'guide' | 'track' | 'click' | 'countIn' | 'reference';

/** One source of the headphone mix on the session time line. */
export interface MixSource {
  /** `guide:<partId>/<voice>`, `track:<trackId>`, `click`, `countIn`, `reference`. */
  readonly id: string;
  readonly kind: SourceKind;
  /** Mono, or [left, right]. */
  readonly audio: readonly Float32Array[];
  /** Session time of `audio[…][0]`, seconds (a count-in lies before the music, so it may be negative). */
  readonly at: number;
  readonly levelDb: number;
  /** −1 (left) … 1 (right). */
  readonly pan: number;
  readonly mute?: boolean;
}

/** Constant-power pan: [left, right] gains (−3 dB each in the centre). */
export function panGains(pan: number): readonly [number, number] {
  const p = (Math.max(-1, Math.min(1, pan)) + 1) * (Math.PI / 4);
  return [Math.cos(p), Math.sin(p)];
}

/** The level and pan of one source as gains per output channel. */
export function sourceGains(s: MixSource): readonly [number, number] {
  if (s.mute === true) return [0, 0];
  const g = gainOf(s.levelDb);
  if (s.audio.length >= 2) {
    /* A stereo source: the pan is a balance. */
    const [l, r] = panGains(s.pan);
    return [g * l * Math.SQRT2, g * r * Math.SQRT2];
  }
  const [l, r] = panGains(s.pan);
  return [g * l, g * r];
}

/* -- building the sources ----------------------------------------------------------------------------------------------------- */

export interface GuideVoice {
  readonly partId: string;
  readonly voice: string;
  readonly levelDb: number;
  readonly pan: number;
  readonly timbre?: 'soft' | 'bright' | 'hum';
}

/** The guide synth of each chosen voice of the score, from session time 0. */
export function guideSources(score: Score, voices: readonly GuideVoice[], sr: number, settings: Pick<SessionSettings, 'a4'>): MixSource[] {
  return voices.map((v) => ({
    id: `guide:${v.partId}/${v.voice}`, kind: 'guide' as const, at: 0, levelDb: v.levelDb, pan: v.pan,
    audio: [renderGuide(timedNotes(score, v.partId, v.voice), sr, { a4: settings.a4, timbre: v.timbre ?? 'soft' })]
  }));
}

/** The score's click from `from` to `to` (session seconds), with the session's sound and level. */
export function clickSource(score: Score, sr: number, from: number, to: number, settings: Pick<SessionSettings, 'click'>): MixSource {
  return {
    id: 'click', kind: 'click', at: from, levelDb: 0, pan: 0, mute: !settings.click.on,
    audio: [renderClick(score, sr, from, to, { sound: settings.click.sound, levelDb: settings.click.levelDb })]
  };
}

/** A one-part score of empty bars in the meter at the start point: the count-in is drawn by the score's own click. */
function countInScore(m: MeterAt, bars: number): Score {
  const len = m.beats * (4 / m.beatType);
  return {
    title: '', parts: [], tempo: [{ at: 0, bpm: m.bpm }], times: [{ at: 0, measure: 1, beats: m.beats, beatType: m.beatType }], keys: [], dynamics: [],
    measures: Array.from({ length: bars }, (_, i) => ({ index: i + 1, label: String(i + 1), start: i * len, length: len })), length: bars * len
  };
}

/** The count-in clicks: `bars` bars ending at `plan.playFrom` (always audible, also when the click is off for the take). */
export function countInSource(m: MeterAt, bars: number, sr: number, plan: TakePlan, settings: Pick<SessionSettings, 'click'>): MixSource | null {
  if (bars <= 0 || plan.countInS <= 0) return null;
  const seconds = bars * barSeconds(m);
  return {
    id: 'countIn', kind: 'countIn', at: plan.playFrom - seconds, levelDb: 0, pan: 0,
    audio: [renderClick(countInScore(m, bars), sr, 0, seconds, { sound: settings.click.sound, levelDb: settings.click.levelDb })]
  };
}

/** The first note a voice sings at or after `from` (its pitch is the reference tone). */
export function firstNoteFrom(notes: readonly TimedNote[], from: number): TimedNote | null {
  for (const n of notes) if (n.end > from + 1e-6 && n.unpitched !== true) return n;
  return null;
}

/** The reference pitch before the take: `plan.referenceS` seconds before the count-in. */
export function referenceSource(midi: number, sr: number, plan: TakePlan, a4: number, levelDb = -18): MixSource | null {
  if (plan.referenceS <= 0) return null;
  return {
    id: 'reference', kind: 'reference', at: plan.playFrom - plan.lead, levelDb, pan: 0,
    audio: [referenceTone(midi, sr, plan.referenceS * 0.9, a4)]
  };
}

/* -- the exact sum ------------------------------------------------------------------------------------------------------------ */

/**
 * The headphone mix from session time `from`, `length` samples, as [left, right] — what the player sends to the output
 * (before the output device). `mono: true` gives one channel, the mean of the two (the bleed reference).
 */
export function mixDown(sources: readonly MixSource[], sr: number, from: number, length: number, mono = false): Float32Array[] {
  const left = new Float32Array(length);
  const right = mono ? left : new Float32Array(length);
  for (const s of sources) {
    const [gl, gr] = sourceGains(s);
    if (gl === 0 && gr === 0) continue;
    const a = s.audio[0];
    if (a === undefined) continue;
    const b = s.audio[1] ?? a;
    const offset = Math.round((s.at - from) * sr);
    const i0 = Math.max(0, offset);
    const i1 = Math.min(length, offset + a.length);
    if (mono) {
      const hl = gl / 2, hr = gr / 2;
      for (let i = i0; i < i1; i += 1) left[i] = left[i]! + hl * a[i - offset]! + hr * b[i - offset]!;
    } else {
      for (let i = i0; i < i1; i += 1) { left[i] = left[i]! + gl * a[i - offset]!; right[i] = right[i]! + gr * b[i - offset]!; }
    }
  }
  return mono ? [left] : [left, right];
}

/** The part of one source that falls in session time `from`..`from + length / sr`, zero-padded (cycle loops play these). */
export function sourceSpan(s: MixSource, sr: number, from: number, length: number): Float32Array[] {
  const offset = Math.round((s.at - from) * sr);
  return s.audio.map((a) => {
    const out = new Float32Array(length);
    const i0 = Math.max(0, offset), i1 = Math.min(length, offset + a.length);
    if (i1 > i0) out.set(a.subarray(i0 - offset, i1 - offset), i0);
    return out;
  });
}
