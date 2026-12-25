/**
 * 2026-12-25 — THE DEVIATION COLOURS OF THE PITCH CURVE (documentation/CANTORIUM.md "Editor"): a diverging scale, cool below the
 * target (flat) and warm above it (sharp), with the muted ink at its middle (in tune), saturating at ±30 cents. The two poles are the
 * editor's own tokens `--ct-ed-flat` / `--ct-ed-sharp` (`edit.css`, light and dark; blue #257de0 / red #ec4647 on light, #338ced /
 * #eb6263 on dark — checked for colour-blind separation and contrast against both surfaces). The curve is drawn in BINS of 5 cents,
 * one path per bin, so a frame costs no colour of its own.
 *
 * Canvas needs real colours: the tokens are read from the page (`readColors`, through a 1×1 canvas so any CSS colour — `oklch(…)` of
 * the schemes included — becomes sRGB) whenever the theme changes; the voices' colours likewise (`voiceRgb`). Pure apart from those two.
 */

import { voiceClass } from '../voices';

const DEV_LIMIT = 30;
const STEP = 5;
/** Bins −30 … +30 in steps of 5: 13 bins, bin 6 is in tune. */
export const DEV_BINS = 2 * (DEV_LIMIT / STEP) + 1;
const DEV_MID = (DEV_BINS - 1) / 2;

/** The bin of a deviation in cents (beyond ±30 the outer bins); −1 for NaN. */
export function devBin(cents: number): number {
  if (!Number.isFinite(cents)) return -1;
  const k = Math.round(Math.max(-DEV_LIMIT, Math.min(DEV_LIMIT, cents)) / STEP);
  return k + DEV_MID;
}

export type Rgb = readonly [number, number, number];

const lin = (c: number): number => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const gam = (x: number): number => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));

/** A mix of two colours in linear light (t = 0: `a`, 1: `b`). */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const f = (i: 0 | 1 | 2) => gam(lin(a[i]) * (1 - t) + lin(b[i]) * t);
  return [f(0), f(1), f(2)];
}

export const css = (c: Rgb, alpha = 1): string => (alpha >= 1 ? `rgb(${c[0]} ${c[1]} ${c[2]})` : `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha})`);

/** The colour of every bin, from the in-tune colour to the poles. */
function binColors(mid: Rgb, flat: Rgb, sharp: Rgb): string[] {
  const out: string[] = [];
  for (let b = 0; b < DEV_BINS; b += 1) {
    const d = (b - DEV_MID) / DEV_MID;
    out.push(css(d < 0 ? mixRgb(mid, flat, -d) : mixRgb(mid, sharp, d)));
  }
  return out;
}

/** The colours the roll draws with (all from the page's tokens). */
export interface RollColors {
  readonly ink: Rgb;
  readonly muted: Rgb;
  readonly line: Rgb;
  readonly lineStrong: Rgb;
  readonly surface: Rgb;
  readonly sunk: Rgb;
  readonly accent: Rgb;
  readonly warn: Rgb;
  readonly info: Rgb;
  readonly flat: Rgb;
  readonly sharp: Rgb;
  readonly bins: readonly string[];
}

const TOKENS = {
  ink: '--wk-ink', muted: '--wk-muted', line: '--wk-line', lineStrong: '--wk-line-strong', surface: '--wk-surface', sunk: '--wk-sunk',
  accent: '--wk-accent', warn: '--wk-warn', info: '--wk-info', flat: '--ct-ed-flat', sharp: '--ct-ed-sharp'
} as const;

const FALLBACK: Readonly<Record<keyof typeof TOKENS, Rgb>> = {
  ink: [30, 27, 22], muted: [110, 104, 96], line: [222, 216, 206], lineStrong: [201, 193, 179], surface: [255, 255, 255], sunk: [243, 240, 234],
  accent: [122, 90, 46], warn: [138, 86, 0], info: [43, 90, 136], flat: [37, 125, 224], sharp: [236, 70, 71]
};

/** The roll's colours as the element `el` sees its tokens now. */
export function readColors(el: Element): RollColors {
  const style = getComputedStyle(el);
  const probe = document.createElement('canvas');
  probe.width = 1; probe.height = 1;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  const read = (name: keyof typeof TOKENS): Rgb => {
    const v = style.getPropertyValue(TOKENS[name]).trim();
    if (v === '' || ctx === null) return FALLBACK[name];
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
  };
  const c = {
    ink: read('ink'), muted: read('muted'), line: read('line'), lineStrong: read('lineStrong'), surface: read('surface'), sunk: read('sunk'),
    accent: read('accent'), warn: read('warn'), info: read('info'), flat: read('flat'), sharp: read('sharp')
  };
  return { ...c, bins: binColors(c.muted, c.flat, c.sharp) };
}

const voiceColors = new Map<string, Rgb | null>();

/**
 * The colour of a voice's palette slot (ui/voices.ts) as the stylesheet gives it in the current light or dark mode: `--ct-voice`
 * of a probe element carrying `.ct-v<n>`, kept per mode, so the roll draws a voice in the colour of its track row.
 */
export function voiceRgb(slot: number): Rgb | null {
  const key = `${document.documentElement.dataset.mode ?? ''}:${slot}`;
  const kept = voiceColors.get(key);
  if (kept !== undefined) return kept;
  const probe = document.createElement('span');
  probe.className = voiceClass(slot);
  probe.hidden = true;
  document.body.appendChild(probe);
  const v = getComputedStyle(probe).getPropertyValue('--ct-voice').trim();
  probe.remove();
  const canvas = document.createElement('canvas');
  canvas.width = 1; canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let rgb: Rgb | null = null;
  if (v !== '' && ctx !== null) {
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    rgb = [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
  }
  voiceColors.set(key, rgb);
  return rgb;
}
