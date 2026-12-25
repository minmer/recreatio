/**
 * 2026-12-25 — LEVEL CORRECTIONS of an edit list on the rendered time line (documentation/CANTORIUM.md §5.3, §6.1): smooth gain
 * curves with 10 ms raised-cosine ramps for the track (`track.gainDb`), each note (`NoteEdit.gainDb`, over `pre` … `end`), each
 * region (`RegionEdit.gainDb`) and the breaths of a region (`breathDb`, on the frames classed BREATH — lowered, never removed),
 * and the region's de-essing (`sibilanceDb`): a DYNAMIC band cut 5–9 kHz — the zero-phase band is taken away by an amount that
 * follows how much of the energy sits in it (full depth from −6 dB of the frame's energy, none below −18 dB). Applied after the
 * render, so the level gate sees the render alone. Pure.
 */

import { BREATH, type EditList, type SungNote } from '../types';
import { addWindow, nonZero } from './curve';
import { mapForward, type TimeMap } from './timemap';

const RAMP = 0.01;
/** The gain curve's grid: one point per millisecond. */
const GRID = 1000;

/** Multiply `out` (the rendered take) by the gain curves of the edit list. `cls` and `hop`: the take's frame classes. */
export function applyGains(out: Float32Array, sr: number, notes: readonly SungNote[], edits: EditList, map: TimeMap | null,
  cls: Uint8Array, hop: number): void {
  const M = (t: number) => (map === null ? t : mapForward(map, t));
  const points = Math.ceil((out.length / sr) * GRID) + 2;
  const curve = new Float32Array(points);
  let any = false;
  const trackDb = edits.track?.gainDb;
  if (nonZero(trackDb)) { curve.fill(trackDb!); any = true; }
  for (const n of notes) {
    const g = edits.notes[n.id]?.gainDb;
    if (!nonZero(g)) continue;
    addWindow(curve, GRID, M(n.pre), M(n.end), g!, RAMP);
    any = true;
  }
  for (const r of edits.regions) {
    if (nonZero(r.gainDb)) { addWindow(curve, GRID, M(r.from), M(r.to), r.gainDb!, RAMP); any = true; }
    if (!nonZero(r.breathDb)) continue;
    /* Runs of breath frames inside the region. */
    const f0 = Math.max(0, Math.floor(r.from / hop)), f1 = Math.min(cls.length - 1, Math.ceil(r.to / hop));
    let f = f0;
    while (f <= f1) {
      if (cls[f] !== BREATH) { f += 1; continue; }
      let g = f;
      while (g + 1 <= f1 && cls[g + 1] === BREATH) g += 1;
      const a = Math.max(r.from, (f - 0.5) * hop), b = Math.min(r.to, (g + 0.5) * hop);
      addWindow(curve, GRID, M(a), M(b), r.breathDb!, RAMP);
      any = true;
      f = g + 1;
    }
  }
  if (!any) return;
  const lin = new Float32Array(points);
  for (let p = 0; p < points; p += 1) lin[p] = 10 ** (curve[p]! / 20);
  const step = GRID / sr;
  for (let i = 0; i < out.length; i += 1) {
    const pos = i * step;
    const p = Math.floor(pos);
    const a = lin[p]!, b = lin[Math.min(points - 1, p + 1)]!;
    out[i] = out[i]! * (a + (b - a) * (pos - p));
  }
}

interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number }

/** RBJ cookbook low-pass / high-pass, Q = 1/√2. */
function biquad(kind: 'lp' | 'hp', hz: number, sr: number): Biquad {
  const w = (2 * Math.PI * hz) / sr, cw = Math.cos(w), alpha = Math.sin(w) / Math.SQRT2;
  const a0 = 1 + alpha;
  const b0 = kind === 'lp' ? (1 - cw) / 2 : (1 + cw) / 2;
  const b1 = kind === 'lp' ? 1 - cw : -(1 + cw);
  return { b0: b0 / a0, b1: b1 / a0, b2: b0 / a0, a1: (-2 * cw) / a0, a2: (1 - alpha) / a0 };
}

/** Run a biquad over `x` in place, forward or backward. */
function run(x: Float64Array, f: Biquad, backward: boolean): void {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const n = x.length;
  for (let k = 0; k < n; k += 1) {
    const i = backward ? n - 1 - k : k;
    const x0 = x[i]!;
    const y = f.b0 * x0 + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y;
    x[i] = y;
  }
}

/** |H|² of the zero-phase band (HP·LP, forward and backward) at `hz`. */
function bandPower(hp: Biquad, lp: Biquad, hz: number, sr: number): number {
  const mag2 = (f: Biquad) => {
    const w = (2 * Math.PI * hz) / sr;
    const nr = f.b0 + f.b1 * Math.cos(w) + f.b2 * Math.cos(2 * w), ni = -(f.b1 * Math.sin(w) + f.b2 * Math.sin(2 * w));
    const dr = 1 + f.a1 * Math.cos(w) + f.a2 * Math.cos(2 * w), di = -(f.a1 * Math.sin(w) + f.a2 * Math.sin(2 * w));
    return (nr * nr + ni * ni) / (dr * dr + di * di);
  };
  return mag2(hp) * mag2(lp);
}

/** The regions' dynamic de-essing on the rendered take. */
export function applySibilance(out: Float32Array, sr: number, edits: EditList, map: TimeMap | null): void {
  const hi = Math.min(9000, 0.45 * sr), lo = 5000;
  if (hi <= lo * 1.2) return;
  const M = (t: number) => (map === null ? t : mapForward(map, t));
  for (const r of edits.regions) {
    if (!nonZero(r.sibilanceDb)) continue;
    const a = M(r.from), b = M(r.to);
    const i0 = Math.max(0, Math.floor((a - RAMP) * sr)), i1 = Math.min(out.length, Math.ceil((b + RAMP) * sr));
    if (i1 - i0 < 32) continue;
    const seg = new Float64Array(i1 - i0);
    for (let i = 0; i < seg.length; i += 1) seg[i] = out[i0 + i]!;
    const band = Float64Array.from(seg);
    const hp = biquad('hp', lo, sr), lp = biquad('lp', hi, sr);
    run(band, hp, false); run(band, lp, false); run(band, hp, true); run(band, lp, true);
    const peak = bandPower(hp, lp, Math.sqrt(lo * hi), sr);
    /* Energy shares over 5 ms (one pole, forward and backward). */
    const k = Math.exp(-1 / (0.005 * sr));
    const eb = new Float64Array(seg.length), ef = new Float64Array(seg.length);
    let sb = 0, sf = 0;
    for (let i = 0; i < seg.length; i += 1) {
      sb = k * sb + (1 - k) * band[i]! * band[i]!; sf = k * sf + (1 - k) * seg[i]! * seg[i]!;
      eb[i] = sb; ef[i] = sf;
    }
    sb = 0; sf = 0;
    for (let i = seg.length - 1; i >= 0; i -= 1) {
      sb = k * sb + (1 - k) * eb[i]!; sf = k * sf + (1 - k) * ef[i]!;
      eb[i] = sb; ef[i] = sf;
    }
    for (let i = 0; i < seg.length; i += 1) {
      const t = (i0 + i) / sr;
      const win = Math.min(1, Math.max(0, (t - (a - RAMP / 2)) / RAMP)) * Math.min(1, Math.max(0, (b + RAMP / 2 - t) / RAMP));
      if (win <= 0) continue;
      const share = ef[i]! > 0 ? 10 * Math.log10(Math.max(1e-12, eb[i]! / peak) / ef[i]!) : -120;
      const amount = Math.min(1, Math.max(0, (share + 18) / 12)) * win;
      if (amount <= 0) continue;
      const g = 10 ** ((r.sibilanceDb! * amount) / 20);
      out[i0 + i] = seg[i]! + ((g - 1) / peak) * band[i]!;
    }
  }
}
