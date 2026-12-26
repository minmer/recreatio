/**
 * 2026-12-10 — DIE GEOMETRIE EINES ```plot, rein (ohne Oberfläche): Striche der Achsen, Bereich, Rahmen, wo die Beschriftung
 * eines Punktes steht — dieselbe Rechnung für das Zeichnen (`visuals/Visuals.tsx`) und für die Prüfung im Import
 * (`plotIssues`: Punkte ausserhalb des Bereichs, abgeschnittene oder überlappende Beschriftungen, zu dichte Striche).
 *
 * <b>Striche</b>: ohne `step` glatte Schritte 1, 2, 5 × 10ⁿ (`niceTicks`) — senkrecht etwa 5, waagrecht etwa einer je 70 px
 * (3 bis 10); mit `step N` (z. B. `x: 0..10 czas [s] step 2`) jedes Vielfache von N im Bereich (höchstens `MAX_TICKS`,
 * sonst wieder glatte Schritte). Gezeichnet werden nur Striche im Bereich.
 */

import { compile, isExprError, toNum } from '../pages/motion/expr';
import { texPlain } from '../core/tex';
import { placeWords } from './placeLink';
import { MAX_STEP_TICKS, type PlotVisual } from './visual';

type Compiled = ReturnType<typeof compile>;

export const PLOT_PAD_T = 12;
export const PLOT_PAD_R = 12;
export const PLOT_AXIS_H = 26;
export const PLOT_SAMPLES = 240;
/** Abstand der Beschriftung vom Punkt (px), Radius des Punktes. */
export const LABEL_GAP = 7;
export const POINT_R = 4.5;
/** So viele Striche je Achse höchstens (mit `step`). */
export const MAX_TICKS = MAX_STEP_TICKS;
/** Die Schrift der Striche und Beschriftungen (0.75rem) — geschätzte Breite eines Zeichens und Höhe einer Zeile. */
const CHAR_W = 6.6;
const ASCENT = 10;
const DESCENT = 3;

/** Glatte Achsenteilung: Schritte 1, 2, 5 × 10ⁿ, etwa `count` Striche, der Bereich nach aussen gerundet. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  const start = Math.floor(lo / step + 1e-9) * step;
  const end = Math.ceil(hi / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step * 1e-6 && out.length < 40; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/** Jedes Vielfache von `step` in [lo, hi] — `null`: kein Schritt oder mehr als `MAX_TICKS` Striche. */
export function stepTicks(lo: number, hi: number, step: number): number[] | null {
  if (!(step > 0) || !(hi > lo) || (hi - lo) / step > MAX_TICKS) return null;
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k += 1) {
    const v = Number((k * step).toPrecision(12));
    out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  }
  return out;
}

/**
 * 2026-12-14 — DAS FADENKREUZ eines ```chart (`pointer: crosshair`): die Stelle des Zeigers, gerundet auf ein Fünftel des
 * Strichabstands — so genau, wie man ein Gerät abliest, nie genauer. `digits`: Nachkommastellen, mit denen sie dasteht.
 */
export function snapToTick(value: number, tickStep: number): { readonly value: number; readonly digits: number } {
  if (!(tickStep > 0) || !Number.isFinite(value)) return { value, digits: 2 };
  const q = tickStep / 5;
  const snapped = Number((Math.round(value / q) * q).toPrecision(12));
  const digits = Math.max(0, Math.min(10, Math.ceil(-Math.log10(q) - 1e-9)));
  /* 0,4 bei einem Schritt von 2 braucht eine Stelle; 0,25 bei 1,25 zwei — so viele, wie das Fünftel selbst hat. */
  const own = Math.max(0, Math.min(10, (String(Number(q.toPrecision(12))).split('.')[1] ?? '').length));
  return { value: Math.abs(snapped) < q * 1e-9 ? 0 : snapped, digits: Math.max(digits, own) };
}

/** Die Funktionen übersetzt (nur `x` ist bekannt) und abgetastet: je Funktion `PLOT_SAMPLES + 1` Punkte, NaN wo nicht definiert. */
export function plotSamples(v: PlotVisual): { readonly compiled: readonly Compiled[]; readonly samples: readonly ([number, number][] | null)[] } {
  const [x0, x1] = v.xRange;
  const compiled = v.functions.map((f) => compile(f.expr, (name) => name === 'x'));
  const samples = compiled.map((c) => {
    if (isExprError(c)) return null;
    const out: [number, number][] = [];
    for (let k = 0; k <= PLOT_SAMPLES; k += 1) {
      const x = x0 + ((x1 - x0) * k) / PLOT_SAMPLES;
      const yv = toNum(c.run({ x }));
      out.push([x, Number.isFinite(yv) ? yv : NaN]);
    }
    return out;
  });
  return { compiled, samples };
}

export interface PlotFrame {
  readonly width: number;
  /** Die Höhe der Zeichenfläche (ohne die Zeile der x-Striche, `PLOT_AXIS_H`). */
  readonly H: number;
  readonly padL: number;
  readonly plotW: number;
  readonly x0: number;
  readonly x1: number;
  /** Der senkrechte Bereich, wie gezeichnet. */
  readonly lo: number;
  readonly hi: number;
  /** Die gezeichneten Striche (alle im Bereich). */
  readonly xTicks: readonly number[];
  readonly yTicks: readonly number[];
  readonly X: (x: number) => number;
  readonly Y: (y: number) => number;
}

/**
 * DER RAHMEN bei dieser Breite: ohne eigenen Bereich zeigt die y-Achse, was die Funktionen und Punkte zeigen, ohne Ausreisser
 * (Polstellen) — das 2.–98. Perzentil, immer mit der Null, nach aussen auf Striche gerundet. `tickText`: die Zahl, wie sie
 * am Strich steht (für die Breite des linken Randes).
 */
export function plotFrame(v: PlotVisual, width: number, samples: readonly ([number, number][] | null)[], tickText: (n: number) => string): PlotFrame {
  const [x0, x1] = v.xRange;
  const ys = samples.flatMap((s) => (s ?? []).map((p) => p[1]).filter(Number.isFinite)).concat(v.points.map((p) => p.y));
  const sorted = [...ys].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))] ?? 0;
  const auto: [number, number] = sorted.length === 0 ? [-1, 1] : [Math.min(q(0.02), 0), Math.max(q(0.98), 0)];
  const [ya, yb] = v.yRange ?? (auto[0] === auto[1] ? [auto[0] - 1, auto[1] + 1] : auto);
  let lo: number;
  let hi: number;
  let yTicks: number[];
  const yStep = v.yStep;
  const ownY = yStep === null ? null : v.yRange !== null ? stepTicks(ya, yb, yStep)
    : stepTicks(Math.floor(ya / yStep + 1e-9) * yStep, Math.max(Math.ceil(yb / yStep - 1e-9) * yStep, Math.floor(ya / yStep + 1e-9) * yStep + yStep), yStep);
  if (ownY !== null) {
    yTicks = ownY;
    lo = v.yRange === null ? ownY[0]! : ya;
    hi = v.yRange === null ? ownY[ownY.length - 1]! : yb;
  } else {
    const nice = niceTicks(ya, yb, 5);
    lo = v.yRange === null ? nice[0]! : ya;
    hi = v.yRange === null ? nice[nice.length - 1]! : yb;
    yTicks = nice.filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9);
  }
  const xTicks = (v.xStep === null ? null : stepTicks(x0, x1, v.xStep))
    ?? niceTicks(x0, x1, Math.max(3, Math.min(10, Math.floor(width / 70)))).filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9);
  const padL = Math.min(56, 14 + 7 * Math.max(1, ...yTicks.map((x) => tickText(x).length)));
  const H = Math.round(Math.max(180, Math.min(340, width * 0.62)));
  const plotW = Math.max(0, width - padL - PLOT_PAD_R);
  const X = (x: number) => padL + (plotW * (x - x0)) / (x1 - x0);
  const Y = (y: number) => PLOT_PAD_T + (H - PLOT_PAD_T) * (1 - (y - lo) / (hi - lo || 1));
  return { width, H, padL, plotW, x0, x1, lo, hi, xTicks, yTicks, X, Y };
}

/** Wo die Beschriftung eines Punktes steht: rechts oben vom Punkt; liegt er in den rechten 40 % der Breite — links oben. */
export function pointLabel(f: PlotFrame, p: { readonly x: number; readonly y: number }, text: string): { readonly x: number; readonly y: number; readonly anchor: 'start' | 'end'; readonly box: Box } {
  const px = f.X(p.x);
  const py = f.Y(p.y);
  const left = px > f.width * 0.6;
  const x = left ? px - LABEL_GAP : px + LABEL_GAP;
  const y = py - LABEL_GAP;
  const w = text.length * CHAR_W;
  return { x, y, anchor: left ? 'end' : 'start', box: { x0: left ? x - w : x, x1: left ? x : x + w, y0: y - ASCENT, y1: y + DESCENT } };
}

interface Box { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
const meets = (a: Box, b: Box, gap = 1) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

export type PlotIssueKey = 'badExpr' | 'pointOutside' | 'labelCut' | 'labelsOverlap' | 'labelOnPoint' | 'ticksCrowded';
export interface PlotIssue { readonly key: PlotIssueKey; readonly params: Readonly<Record<string, string | number>> }

/** Die Breiten, bei denen geprüft wird: breit (Rechner) und schmal (Telefon). */
export const CHECK_WIDTHS = [640, 320] as const;

const num = (n: number): string => String(Number(n.toFixed(2)));

/** Eine Beschriftung, wie sie im SVG steht (wie `plain` in `visuals/Visuals.tsx`): Wzory lesbar, ohne Zapis. */
export const svgText = (text: string): string => placeWords(text).replace(/\$\$?([^$]+)\$\$?/g, (_m, tex: string) => texPlain(tex)).replace(/\*\*?|\[\[(?:[^|\]]*\|)?|\|@[^\]]*\]\]|\]\]/g, '');

/**
 * WAS AM BILD NICHT STIMMT — für die Vorschau des Imports und `check_import`. `plain`: eine Beschriftung, wie sie im SVG steht
 * (ohne Zapis). Je Problem eine Meldung (bei der breitesten Breite, bei der es auftritt).
 */
export function plotIssues(v: PlotVisual, plain: (text: string) => string = svgText, widths: readonly number[] = CHECK_WIDTHS): PlotIssue[] {
  const out: PlotIssue[] = [];
  const seen = new Set<string>();
  const add = (id: string, issue: PlotIssue) => { if (!seen.has(id)) { seen.add(id); out.push(issue); } };
  const { compiled, samples } = plotSamples(v);
  compiled.forEach((c, i) => { if (isExprError(c)) add(`e${i}`, { key: 'badExpr', params: { f: v.functions[i]!.label, error: c.error } }); });
  const name = (i: number) => { const p = v.points[i]!; const l = plain(p.label).trim(); return l === '' ? `(${num(p.x)}; ${num(p.y)})` : l; };
  for (const width of [...widths].sort((a, b) => b - a)) {
    const f = plotFrame(v, width, samples, num);
    const inside = v.points.map((p) => p.x >= f.x0 - 1e-9 && p.x <= f.x1 + 1e-9 && p.y >= f.lo - 1e-9 && p.y <= f.hi + 1e-9);
    v.points.forEach((p, i) => {
      if (!inside[i]) add(`o${i}`, { key: 'pointOutside', params: { label: name(i), x: num(p.x), y: num(p.y), x0: num(f.x0), x1: num(f.x1), y0: num(f.lo), y1: num(f.hi) } });
    });
    const labels = v.points.map((p, i) => (inside[i] && plain(p.label).trim() !== '' ? pointLabel(f, p, plain(p.label).trim()).box : null));
    const bottom = f.H + PLOT_AXIS_H;
    labels.forEach((b, i) => {
      if (b === null) return;
      if (b.x0 < 0 || b.x1 > width || b.y0 < 0 || b.y1 > bottom) add(`c${i}`, { key: 'labelCut', params: { label: name(i), width } });
      labels.forEach((c, j) => { if (j > i && c !== null && meets(b, c)) add(`l${i}:${j}`, { key: 'labelsOverlap', params: { a: name(i), b: name(j), width } }); });
      v.points.forEach((q, j) => {
        if (j === i || !inside[j]) return;
        const cx = f.X(q.x);
        const cy = f.Y(q.y);
        if (meets(b, { x0: cx - POINT_R, x1: cx + POINT_R, y0: cy - POINT_R, y1: cy + POINT_R }, 0)) add(`p${i}:${j}`, { key: 'labelOnPoint', params: { a: name(i), b: name(j), width } });
      });
    });
    /* Mit eigenem `step`: stehen die Zahlen der Striche noch nebeneinander? */
    if (v.xStep !== null && f.xTicks.length > 1) {
      const gap = f.X(f.xTicks[1]!) - f.X(f.xTicks[0]!);
      const widest = Math.max(...f.xTicks.map((x) => num(x).length)) * CHAR_W;
      if (gap < widest + 4) add('tx', { key: 'ticksCrowded', params: { axis: 'x', step: num(v.xStep), width } });
    }
    if (v.yStep !== null && f.yTicks.length > 1) {
      const gap = Math.abs(f.Y(f.yTicks[0]!) - f.Y(f.yTicks[1]!));
      if (gap < ASCENT + DESCENT + 2) add('ty', { key: 'ticksCrowded', params: { axis: 'y', step: num(v.yStep), width } });
    }
  }
  return out;
}
