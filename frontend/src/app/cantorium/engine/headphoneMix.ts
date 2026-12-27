/**
 * 2026-12-25 — WHAT THE HEADPHONES PLAY WHILE RECORDING (documentation/CANTORIUM.md "Recording engine", order §1.6): the sources
 * of the headphone mix — the score's other voices from the guide synth, the tracks already recorded (processed or dry, as the
 * caller gives them), the click with its own level and sound, the count-in, a reference pitch before the take — each with a
 * level and a pan. `player.ts` plays them; `mixDown` renders exactly the same sum, which the bleed check after the take compares
 * with the recording. Pure (the guide synth and the tempo map are `music/score/`'s).
 */

import { referenceTone, renderClick, renderGuide } from '../../music/score/guideSynth';
import type { Score, TimedNote } from '../../music/score/score';
import { countIn, timedNotes } from '../../music/score/tempo';
import type { SessionSettings } from '../store/model';
import { gainOf } from './meters';
import type { TakePlan } from './transport';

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

interface GuideVoice {
  readonly partId: string;
  readonly voice: string;
  readonly levelDb: number;
  readonly pan: number;
  readonly timbre?: 'soft' | 'bright' | 'hum';
  /** Semitones from the written notes: the octave the row sings in. */
  readonly transpose?: number;
}

const movedBy = (notes: TimedNote[], by: number): TimedNote[] => (by === 0 ? notes : notes.map((n) => ({ ...n, midi: n.midi + by })));

/** The guide synth of each chosen voice of the score, from session time 0. */
export function guideSources(score: Score, voices: readonly GuideVoice[], sr: number, settings: Pick<SessionSettings, 'a4'>): MixSource[] {
  return voices.map((v) => ({
    id: `guide:${v.partId}/${v.voice}`, kind: 'guide' as const, at: 0, levelDb: v.levelDb, pan: v.pan,
    audio: [renderGuide(movedBy(timedNotes(score, v.partId, v.voice), v.transpose ?? 0), sr, { a4: settings.a4, timbre: v.timbre ?? 'soft' })]
  }));
}

/** The score's click from `from` to `to` (session seconds), with the session's sound and level. */
export function clickSource(score: Score, sr: number, from: number, to: number, settings: Pick<SessionSettings, 'click'>): MixSource {
  return {
    id: 'click', kind: 'click', at: from, levelDb: 0, pan: 0, mute: !settings.click.on,
    audio: [renderClick(score, sr, from, to, { sound: settings.click.sound, levelDb: settings.click.levelDb })]
  };
}

/**
 * A score of empty bars at one tempo and time signature: the time line of a session in free mode (no MusicXML), so the click, the
 * count-in and the beats come from the same score core as in score mode.
 */
export function meterScore(bpm: number, beats: number, beatType: number, bars: number): Score {
  const len = beats * (4 / beatType);
  return {
    title: '', parts: [], tempo: [{ at: 0, bpm }], times: [{ at: 0, measure: 1, beats, beatType }], keys: [], dynamics: [],
    measures: Array.from({ length: Math.max(1, bars) }, (_, i) => ({ index: i + 1, label: String(i + 1), start: i * len, length: len })), length: Math.max(1, bars) * len
  };
}

/** The count-in before session time `at`, seconds: `bars` whole bars of the meter and tempo in force there. */
export const countInSeconds = (score: Score, at: number, bars: number): number => countIn(score, at, bars).seconds;

/**
 * The pre-roll rounded up to whole beats at `from`, so the music — and the count-in before it — starts on a beat.
 */
export function preRollOnBeat(score: Score, from: number, preRollS: number): number {
  if (!(preRollS > 0)) return 0;
  const one = countIn(score, from, 1);
  const beat = one.beats.length > 0 ? one.seconds / one.beats.length : 0;
  return beat > 0 ? Math.ceil(preRollS / beat - 1e-6) * beat : preRollS;
}

/** The count-in clicks: `bars` bars ending where the music starts (`plan.playFrom`); audible also when the take's click is off. */
export function countInSource(score: Score, bars: number, sr: number, plan: TakePlan, settings: Pick<SessionSettings, 'click'>): MixSource | null {
  if (bars <= 0 || plan.countInS <= 0) return null;
  const pre = countIn(score, plan.playFrom, bars);
  return {
    id: 'countIn', kind: 'countIn', at: plan.playFrom - pre.seconds, levelDb: 0, pan: 0,
    audio: [renderClick(score, sr, plan.playFrom, plan.playFrom, { sound: settings.click.sound, levelDb: settings.click.levelDb, countInBars: bars })]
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
