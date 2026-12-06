/**
 * 2026-12-06 — DIE ACHSEN EINES RAHMENS (`frame` mit `axes`), rein gerechnet: Gitter, Striche, Zahlen und Titel — für das
 * Bild (`liveBuild.tsx` drawAxes) und für die Prüfung der Lage ohne Browser (`drawingLayout.ts`, MCP `check_drawing`).
 *
 * <b>Wo was steht</b> (alles in Einheiten der Zeichnung, Texte mit `dominant-baseline: central` — `y` ist ihre Mitte):
 * <code>
 *   Zahlen der x-Achse   6 unter der Achse (Mitte 6 + s/2 darunter), mittig unter ihrem Strich
 *   Zahlen der y-Achse   6 links der Achse, rechtsbündig, mittig auf Höhe ihres Strichs
 *   Titel der x-Achse    UNTER der Fläche und unter den Zahlen (4 Abstand), rechtsbündig am rechten Rand der Fläche
 *   Titel der y-Achse    ÜBER der Fläche (4 Abstand), linksbündig 4 links der y-Achse
 * </code>
 * `s` (Schriftgrösse) = 22-tel der Höhe der Fläche, zwischen 12 und 14. Die Titel liegen so nie auf einer Kurve; die Zahlen
 * zeichnet das Bild NACH den Teilen des Rahmens, mit einem Hof in der Farbe des Grundes — keine Kurve verdeckt sie.
 */

import { fmt } from './expr';

export interface AxesRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type AxesView = readonly [number, number, number, number];

export interface AxesSpec {
  readonly x: string;
  readonly y: string;
  readonly grid: boolean;
}

export interface AxisLine {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly kind: 'grid' | 'tick' | 'axis';
}

export interface AxisText {
  /** `tick`: eine Zahl an einem Strich · `title`: der Titel einer Achse. */
  readonly kind: 'tick' | 'title';
  readonly axis: 'x' | 'y';
  readonly text: string;
  /** Der Anker (`anchor`) und die MITTE der Zeile (`dominant-baseline: central`). */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly weight: number;
  readonly anchor: 'start' | 'middle' | 'end';
}

export interface AxesLayout {
  readonly fontSize: number;
  readonly lines: readonly AxisLine[];
  readonly texts: readonly AxisText[];
}

/** Abstand von der Achse zu ihren Zahlen, Länge eines Strichs, Abstand der Titel. */
export const AXIS_GAP = 6;
export const AXIS_TICK = 4;
export const AXIS_TITLE_GAP = 4;

/** Die Schrift der Achsen: ein 22-tel der Höhe der Fläche, zwischen 12 (2026-12-06, vorher 8: auf dem Telefon unter 8 px) und 14 Einheiten. */
export const axesFontSize = (rect: AxesRect): number => Math.max(12, Math.min(14, rect.h / 22));

/** Ein schöner Abstand der Striche: 1, 2 oder 5 mal eine Zehnerpotenz, etwa fünf bis acht auf der Achse. */
export function niceStep(span: number): number {
  const raw = Math.abs(span) / 6 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/**
 * WIE BREIT EIN TEXT IST — geschätzt, ohne Browser: je Zeichen ein Anteil der Schriftgrösse (eine Sans-Serif wie
 * system-ui/Segoe/Roboto): schmal (i l j t f r ! | . , : ; ' und Abstand) 0,3 · breit (m w M W) 0,85 · Grossbuchstaben
 * 0,66 · Ziffern 0,56 · alles andere 0,53; fett (ab 600) 7 % breiter. Eine Formel ($…$) zählt mit ihren Zeichen.
 */
export function textWidth(text: string, size: number, weight = 400): number {
  let em = 0;
  for (const ch of text) {
    if (/[ilj!|.,:;'`tfr ]/.test(ch)) em += 0.3;
    else if (/[mwMW]/.test(ch)) em += 0.85;
    else if (/[0-9]/.test(ch)) em += 0.56;
    else if (ch !== ch.toLowerCase()) em += 0.66;
    else em += 0.53;
  }
  return em * size * (weight >= 600 ? 1.07 : 1);
}

/** Die Box eines Textes (Anker, Mitte der Zeile, eine Schriftgrösse hoch). */
export function textBox(t: { readonly x: number; readonly y: number; readonly size: number; readonly anchor: 'start' | 'middle' | 'end'; readonly text: string; readonly weight: number }): AxesRect {
  const w = textWidth(t.text, t.size, t.weight);
  const x = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
  return { x, y: t.y - t.size / 2, w, h: t.size };
}

/** DIE ACHSEN: was das Bild zeichnet — und wo. */
export function axesLayout(rect: AxesRect, v: AxesView, axes: AxesSpec): AxesLayout {
  const sx = rect.w / (v[2] - v[0] || 1);
  const sy = rect.h / (v[3] - v[1] || 1);
  const X = (x: number) => rect.x + (x - v[0]) * sx;
  const Y = (y: number) => rect.y + rect.h - (y - v[1]) * sy;
  const x0 = v[0] <= 0 && v[2] >= 0 ? 0 : v[0];
  const y0 = v[1] <= 0 && v[3] >= 0 ? 0 : v[1];
  const fs = axesFontSize(rect);
  const sxStep = niceStep(v[2] - v[0]);
  const syStep = niceStep(v[3] - v[1]);
  const digits = (step: number) => Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const lines: AxisLine[] = [];
  const texts: AxisText[] = [];
  let xLabelsBottom = -Infinity;
  for (let x = Math.ceil(v[0] / sxStep) * sxStep, n = 0; x <= v[2] + 1e-9 && n < 200; x += sxStep, n += 1) {
    if (axes.grid) lines.push({ x1: X(x), y1: rect.y, x2: X(x), y2: rect.y + rect.h, kind: 'grid' });
    lines.push({ x1: X(x), y1: Y(y0), x2: X(x), y2: Y(y0) + AXIS_TICK, kind: 'tick' });
    if (Math.abs(x) > sxStep / 1e6 || x0 !== 0) {
      texts.push({ kind: 'tick', axis: 'x', text: fmt(x, digits(sxStep)), x: X(x), y: Y(y0) + AXIS_GAP + fs / 2, size: fs, weight: 400, anchor: 'middle' });
      xLabelsBottom = Y(y0) + AXIS_GAP + fs;
    }
  }
  for (let y = Math.ceil(v[1] / syStep) * syStep, n = 0; y <= v[3] + 1e-9 && n < 200; y += syStep, n += 1) {
    if (axes.grid) lines.push({ x1: rect.x, y1: Y(y), x2: rect.x + rect.w, y2: Y(y), kind: 'grid' });
    lines.push({ x1: X(x0) - AXIS_TICK, y1: Y(y), x2: X(x0), y2: Y(y), kind: 'tick' });
    if (Math.abs(y) > syStep / 1e6 || y0 !== 0) {
      texts.push({ kind: 'tick', axis: 'y', text: fmt(y, digits(syStep)), x: X(x0) - AXIS_GAP, y: Y(y), size: fs, weight: 400, anchor: 'end' });
    }
  }
  lines.push({ x1: rect.x, y1: Y(y0), x2: rect.x + rect.w, y2: Y(y0), kind: 'axis' });
  lines.push({ x1: X(x0), y1: rect.y, x2: X(x0), y2: rect.y + rect.h, kind: 'axis' });
  /* Die Titel AUSSERHALB der Fläche: x unter der Fläche und unter ihren Zahlen, y über der Fläche an ihrer Achse. */
  if (axes.x !== '') {
    const below = Math.max(rect.y + rect.h, xLabelsBottom);
    texts.push({ kind: 'title', axis: 'x', text: axes.x, x: rect.x + rect.w, y: below + AXIS_TITLE_GAP + fs / 2, size: fs, weight: 600, anchor: 'end' });
  }
  if (axes.y !== '') {
    texts.push({ kind: 'title', axis: 'y', text: axes.y, x: X(x0) - AXIS_TITLE_GAP, y: rect.y - AXIS_TITLE_GAP - fs / 2, size: fs, weight: 600, anchor: 'start' });
  }
  return { fontSize: fs, lines, texts };
}

/** Die Box um die Fläche UND alles, was die Achsen um sie herum schreiben (Zahlen, Titel). */
export function axesBounds(rect: AxesRect, layout: AxesLayout): AxesRect {
  let x0 = rect.x, y0 = rect.y, x1 = rect.x + rect.w, y1 = rect.y + rect.h;
  for (const t of layout.texts) {
    const b = textBox(t);
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  for (const l of layout.lines) {
    x0 = Math.min(x0, l.x1, l.x2); y0 = Math.min(y0, l.y1, l.y2); x1 = Math.max(x1, l.x1, l.x2); y1 = Math.max(y1, l.y1, l.y2);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
