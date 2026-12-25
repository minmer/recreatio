/**
 * 2026-12-25 — THE WANTED PITCH of an edit list (documentation/CANTORIUM.md §2.4, §5.3; the `NoteEdit` comment in `dsp/types.ts`),
 * per analysis frame: how many cents the renderer moves the take there. A correction never replaces the sung curve, it adds to
 * it — the components come from `noteComponents` (`dsp/decompose.ts`):
 *
 *   target = original
 *          + centerOffset   ramped in over `transition.retuneMs` after the note's start and, where the voice stops, held to its last
 *                           frame (out before the end only into a legato joint); across a legato
 *                           joint it passes straight from one note's offset to the next (no dip), so preparation and overshoot stay
 *          + (driftScale − 1) · drift                       (ramped like the offset, so a note's edge never jumps)
 *          + vibrato change  (depthScale − 1) · vib, or with a rate change the band resynthesised from its envelope with the
 *                            phase advanced at rate · scale (tapered at the stable part's ends)
 *          + transition change  the into-transition (scoop, glide) stretched by `timeScale` and scaled by `depthScale`.
 *
 * `track.hard` (the robot effect, only when chosen) holds every voiced frame of a note on its exact pitch: the score's pitch when
 * the caller gives it, else the corrected center, else the nearest semitone — retune 0, no vibrato. Also the formant curve
 * (semitones per frame) and the smooth windows the gain curves use. Pure.
 */

import { noteComponents } from '../decompose';
import { centsToHz, type EditList, type F0Track, type NoteEdit, type NoteShape, type SungNote } from '../types';

/** The offset's ramp when the edit does not say (ms). */
const DEFAULT_RETUNE_MS = 40;
/** Notes closer than this are a legato joint for the offset (the same limit `decompose` uses). */
const LEGATO_GAP = 0.06;
/** Taper of a vibrato change at the ends of the stable part, seconds. */
const VIB_TAPER = 0.04;

const differs = (v: number | undefined, neutral: number): boolean => v !== undefined && Number.isFinite(v) && Math.abs(v - neutral) > 1e-9;

/** Whether a note's edit changes its pitch curve. */
export function editChangesPitch(e: NoteEdit | undefined): boolean {
  if (e === undefined) return false;
  return differs(e.centerOffsetCents, 0) || differs(e.driftScale, 1) || differs(e.vibratoRateScale, 1) || differs(e.vibratoDepthScale, 1)
    || differs(e.transition?.timeScale, 1) || differs(e.transition?.depthScale, 1);
}

/** Whether a note's edit moves it in time. */
export function editChangesTime(e: NoteEdit | undefined): boolean {
  return e !== undefined && (differs(e.onsetShiftMs, 0) || differs(e.endShiftMs, 0));
}

/** Whether a value (dB, semitones) is set and not zero. */
export const nonZero = (v: number | undefined): boolean => differs(v, 0);

/** 0 → 0, 1 → 1, raised cosine between (clamped). */
const rise = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));

/**
 * A curve at a fractional position, linearly. Out of range: the end value. A NaN neighbour: the other one (so a curve that is NaN
 * where unvoiced reads cleanly at the edge of a voiced run). Used for every per-frame curve of the renderer.
 */
export function curveAt(c: ArrayLike<number>, pos: number): number {
  const n = c.length;
  if (n === 0) return NaN;
  if (pos <= 0) return c[0]!;
  if (pos >= n - 1) return c[n - 1]!;
  const i = Math.floor(pos);
  const a = c[i]!, b = c[i + 1]!;
  if (Number.isNaN(a)) return b;
  if (Number.isNaN(b)) return a;
  return a + (b - a) * (pos - i);
}

/**
 * Add `value` over [from, to] (seconds) to a curve sampled `rate` times per second, with raised-cosine ramps of `ramp` seconds
 * centred on both edges — the smooth windows of gains, breath and formant regions.
 */
export function addWindow(curve: Float32Array, rate: number, from: number, to: number, value: number, ramp: number): void {
  if (!(to > from) || value === 0) return;
  const a = from - ramp / 2, b = to + ramp / 2;
  const p0 = Math.max(0, Math.floor(a * rate)), p1 = Math.min(curve.length - 1, Math.ceil(b * rate));
  for (let p = p0; p <= p1; p += 1) {
    const t = p / rate;
    const w = ramp > 0 ? rise((t - a) / ramp) * rise((b - t) / ramp) : t >= from && t <= to ? 1 : 0;
    if (w > 0) curve[p] = curve[p]! + value * w;
  }
}

/** What the renderer moves: the change of pitch per frame, the robot pitch where chosen, and the notes whose pitch changed. */
export interface PitchCurves {
  /** Target − original, cents per frame of the track (0 = unchanged). */
  readonly delta: Float32Array;
  /** The exact pitch in Hz per frame where `track.hard` holds a note; NaN elsewhere. `null` without the robot effect. */
  readonly hardHz: Float32Array | null;
  /** Ids of the notes whose pitch an edit changes. */
  readonly changed: ReadonlySet<string>;
}

/** The pitch curves of an edit list. `notes` sorted by start; `targets` the score's pitch per note id (cents), for `hard`. */
export function pitchCurves(track: F0Track, notes: readonly SungNote[], shapes: readonly NoteShape[], edits: EditList,
  targets?: Readonly<Record<string, number>>): PitchCurves {
  const frames = track.cents.length;
  const fps = 1 / track.hop;
  const delta = new Float32Array(frames);
  const changed = new Set<string>();
  const centerOf = new Map(shapes.map((s) => [s.id, s.center]));
  const pitched = notes.filter((n) => n.hit === undefined && !Number.isNaN(centerOf.get(n.id) ?? 0));

  if (edits.track?.hard === true) {
    const hardHz = new Float32Array(frames).fill(NaN);
    for (const note of pitched) {
      const e = edits.notes[note.id];
      let center = centerOf.get(note.id);
      if (center === undefined) center = noteComponents(track, note)?.center;
      if (center === undefined || !Number.isFinite(center)) continue;
      const wanted = targets?.[note.id] ?? (e?.centerOffsetCents !== undefined ? center + e.centerOffsetCents : Math.round(center / 100) * 100);
      if (!Number.isFinite(wanted)) continue;
      const hz = centsToHz(wanted, track.a4);
      const from = Math.max(0, Math.round(note.start * fps)), to = Math.min(frames, Math.round(note.end * fps));
      for (let f = from; f < to; f += 1) {
        const c = track.cents[f]!;
        if (Number.isNaN(c)) continue;
        delta[f] = wanted - c;
        hardHz[f] = hz;
      }
      changed.add(note.id);
    }
    return { delta, hardHz, changed };
  }

  /* The offset: keys (frame, value) joined by raised cosines; a legato joint goes from one note's value to the next. */
  const keys: { p: number; v: number }[] = [];
  const rampOf = (note: SungNote, e: NoteEdit | undefined) => {
    const r = (Math.max(0, e?.transition?.retuneMs ?? DEFAULT_RETUNE_MS) / 1000) * fps;
    return Math.min(r, ((note.end - note.start) * fps) / 3);
  };
  for (let i = 0; i < pitched.length; i += 1) {
    const note = pitched[i]!;
    const e = edits.notes[note.id];
    const o = e?.centerOffsetCents !== undefined && Number.isFinite(e.centerOffsetCents) ? e.centerOffsetCents : 0;
    if (editChangesPitch(e)) changed.add(note.id);
    const fs = note.start * fps, fe = note.end * fps, r = rampOf(note, e);
    const prev = i > 0 ? pitched[i - 1]! : null, next = i + 1 < pitched.length ? pitched[i + 1]! : null;
    if (prev === null || note.start - prev.end >= LEGATO_GAP) keys.push({ p: fs, v: 0 });
    /* 2026-12-25 — where the voice stops (no legato joint), the offset holds to the last frame and falls back to 0 only after
       it: ramping out inside the note undid the correction over its last 40 ms (a release heard uncorrected). */
    const freeEnd = next === null || next.start - note.end >= LEGATO_GAP;
    keys.push({ p: fs + r, v: o }, { p: freeEnd ? fe : fe - r, v: o });
    if (freeEnd) keys.push({ p: fe + 1, v: 0 });
  }
  if (keys.some((k) => k.v !== 0)) {
    for (let j = 1; j < keys.length; j += 1) if (keys[j]!.p < keys[j - 1]!.p) keys[j]!.p = keys[j - 1]!.p;
    let j = 0;
    const first = Math.max(0, Math.ceil(keys[0]!.p)), last = Math.min(frames - 1, Math.floor(keys[keys.length - 1]!.p));
    for (let f = first; f <= last; f += 1) {
      while (j + 2 < keys.length && keys[j + 1]!.p <= f) j += 1;
      const a = keys[j]!, b = keys[j + 1] ?? a;
      const v = b.p - a.p <= 0 ? (f >= b.p ? b.v : a.v) : a.v + (b.v - a.v) * rise((f - a.p) / (b.p - a.p));
      delta[f] = delta[f]! + v;
    }
  }

  /* Drift, vibrato and transitions: per note, from its components. */
  for (let k = 0; k < pitched.length; k += 1) {
    const note = pitched[k]!;
    const after = k + 1 < pitched.length ? pitched[k + 1]! : null;
    /* Where the voice stops, a drift change is not ramped out: the sag it straightens lies in exactly those last frames. */
    const freeEnd = after === null || after.start - note.end >= LEGATO_GAP;
    const e = edits.notes[note.id];
    if (e === undefined) continue;
    const ds = (e.driftScale ?? 1) - 1;
    const rate = e.vibratoRateScale ?? 1, depth = e.vibratoDepthScale ?? 1;
    const ts = e.transition?.timeScale ?? 1, dsc = e.transition?.depthScale ?? 1;
    const vibChange = differs(rate, 1) || differs(depth, 1);
    const transChange = differs(ts, 1) || differs(dsc, 1);
    if (!differs(ds, 0) && !vibChange && !transChange) continue;
    const comp = noteComponents(track, note);
    if (comp === null) continue;
    const n = comp.raw.length;
    let a = 0;
    while (a < n && comp.inTransition[a] === 1) a += 1;
    let b = n;
    while (b > a && comp.inTransition[b - 1] === 1) b -= 1;
    const fs = note.start * fps, fe = note.end * fps, r = rampOf(note, e);
    const taper = Math.max(1, VIB_TAPER * fps);
    const phase0 = a < n ? comp.vibPhase[a]! : 0;
    for (let i = 0; i < n; i += 1) {
      const f = comp.from + i;
      if (f >= frames) break;
      let add = 0;
      if (differs(ds, 0)) {
        const w = r > 0 ? rise((f - fs) / r) * (freeEnd ? 1 : rise((fe - f) / r)) : 1;
        add += ds * comp.drift[i]! * w;
      }
      if (vibChange && i >= a && i < b) {
        const wanted = differs(rate, 1)
          ? depth * comp.vibAmp[i]! * Math.cos(phase0 + rate * (comp.vibPhase[i]! - phase0))
          : depth * comp.vib[i]!;
        add += (wanted - comp.vib[i]!) * rise(Math.min(i - a + 0.5, b - 0.5 - i) / taper);
      }
      delta[f] = delta[f]! + add;
    }
    if (transChange && a > 0) {
      /* The into-transition as a function of its own time, faded to 0 over 4 frames after its end, read at u / timeScale. */
      const fade = 4;
      const ext = (v: number): number => {
        if (v <= 0) return comp.trans[0]!;
        if (v <= a - 1) return curveAt(comp.trans.subarray(0, a), v);
        const k = 1 - (v - (a - 1)) / fade;
        return k > 0 ? comp.trans[a - 1]! * k : 0;
      };
      const limit = Math.min(n, Math.ceil((a - 1 + fade) * Math.max(ts, 1)) + 1);
      for (let i = 0; i < limit; i += 1) {
        const f = comp.from + i;
        if (f >= frames) break;
        const was = i < a ? comp.trans[i]! : 0;
        delta[f] = delta[f]! + dsc * ext(i / ts) - was;
      }
    }
  }
  return { delta, hardHz: null, changed };
}

/** The formant shift in semitones per frame (track + note + region, 10 ms ramps), or `null` when there is none. */
export function formantCurve(frames: number, hop: number, notes: readonly SungNote[], edits: EditList): Float32Array | null {
  const base = edits.track?.formantSemitones ?? 0;
  const noteShift = notes.filter((n) => nonZero(edits.notes[n.id]?.formantSemitones));
  const regions = edits.regions.filter((r) => nonZero(r.formantSemitones));
  if (!nonZero(base) && noteShift.length === 0 && regions.length === 0) return null;
  const c = new Float32Array(frames).fill(nonZero(base) ? base : 0);
  for (const n of noteShift) addWindow(c, 1 / hop, n.pre, n.end, edits.notes[n.id]!.formantSemitones!, 0.01);
  for (const r of regions) addWindow(c, 1 / hop, r.from, r.to, r.formantSemitones!, 0.01);
  return c;
}
