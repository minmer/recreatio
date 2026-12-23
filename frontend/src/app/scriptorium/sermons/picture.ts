/**
 * THE PICTURE OF A SERIES (2026-12-23) — one designed picture per structure (Roraty 2024), optionally one per day or text. It is
 * not described or explained: it only shows the series. Pure; drawing in `pictures/SeriesPicture.tsx`.
 *
 * <code>
 *   field     `picture` on project, node, text (and station): { file | package, alt, caption, credit, focus: {x,y} 0–1, accent }
 *   wins      the text's own → the deepest node of its place that has one → the structure's
 *   focus     the point that stays in view when the picture is cut to a wide (desktop) or narrow (phone) header
 *   accent    the author's colour, else the picture's dominant colour (measured once when attached, stored); for light and dark
 *             mode it is darkened / lightened until text in it reads (≥ 4.5 : 1)
 * </code>
 */

import type { MediaRef } from '../../cogita/schema';
import { mediaOf } from '../../library/music';
import { str, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import type { Place } from './sermonModel';

export interface Picture {
  readonly file: MediaRef | null;
  /** The path in an import package while the file is not there yet. */
  readonly package: string;
  readonly alt: string;
  readonly caption: string;
  readonly credit: string;
  readonly focus: { readonly x: number; readonly y: number };
  /** `#rrggbb` or empty. */
  readonly accent: string;
}

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5);
const HEX = /^#[0-9a-f]{6}$/i;

export function readPicture(data: EntryData | undefined): Picture | null {
  const raw = data?.picture;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const file = mediaOf(o.file);
  const pack = str(o, 'package').trim();
  if (file === null && pack === '') return null;
  const focus = typeof o.focus === 'object' && o.focus !== null ? o.focus as Record<string, unknown> : {};
  const accent = str(o, 'accent').trim();
  return {
    file, package: pack, alt: str(o, 'alt').trim(), caption: str(o, 'caption').trim(), credit: str(o, 'credit').trim(),
    focus: { x: clamp01(Number(focus.x ?? 0.5)), y: clamp01(Number(focus.y ?? 0.5)) }, accent: HEX.test(accent) ? accent.toLowerCase() : ''
  };
}

/** Where a shown picture comes from: the entry that holds it, and at which level. */
export interface PictureAt {
  readonly picture: Picture;
  readonly owner: string;
  readonly level: 'text' | 'node' | 'project';
}

/** The picture of a place in a structure: the deepest node that has one, else the structure's. */
export function pictureOfPlace(place: Pick<Place, 'model' | 'path'>, look: Lookup): PictureAt | null {
  for (let i = place.path.length - 1; i >= 0; i -= 1) {
    const node = place.path[i]!;
    const pic = readPicture(look.get(node.id)?.data);
    if (pic !== null) return { picture: pic, owner: node.id, level: 'node' };
  }
  const project = look.get(place.model.project.id) ?? place.model.project;
  const pic = readPicture(project.data);
  return pic === null ? null : { picture: pic, owner: project.id, level: 'project' };
}

/** The picture a text shows: its own, else that of its (first) place. */
export function pictureOfText(text: LibEntry, places: readonly Pick<Place, 'model' | 'path'>[], look: Lookup): PictureAt | null {
  const own = readPicture(text.data);
  if (own !== null) return { picture: own, owner: text.id, level: 'text' };
  for (const place of places) { const found = pictureOfPlace(place, look); if (found !== null) return found; }
  return null;
}

/** CSS `object-position` for the focal point. */
export const objectPosition = (p: Picture): string => `${Math.round(p.focus.x * 100)}% ${Math.round(p.focus.y * 100)}%`;

/* -- Colour ---------------------------------------------------------------------------------------------------------------- */

type Rgb = readonly [number, number, number];

export const hexOf = ([r, g, b]: Rgb): string => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
export const rgbOf = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

const lin = (v: number): number => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: Rgb): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The hardest ground the accent stands on in each mode (styles/base.css): light = `--wk-soft` #efebe3 (darker than ground
 *  and surface), dark = `--wk-soft` #272319 (lighter than surface and ground). Readable there = readable on all of them. */
export const LIGHT_BG: Rgb = [239, 235, 227];
export const DARK_BG: Rgb = [39, 35, 25];

/** Mix towards black (`t` < 0) or white (`t` > 0). */
const mix = ([r, g, b]: Rgb, t: number): Rgb => (t < 0 ? [r * (1 + t), g * (1 + t), b * (1 + t)] : [r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t]);

/** The accent moved just far enough towards black / white that it reads on `bg` (≥ `ratio`). */
export function readableOn(hex: string, bg: Rgb, ratio = 4.5): string {
  const base = rgbOf(hex);
  if (contrast(base, bg) >= ratio) return hexOf(base);
  const towards = luminance(bg) > 0.5 ? -1 : 1;
  for (let step = 1; step <= 20; step += 1) {
    const c = mix(base, towards * step * 0.05);
    if (contrast(c, bg) >= ratio) return hexOf(c);
  }
  return towards < 0 ? '#000000' : '#ffffff';
}

/** The accent for both modes: `--accent-light` and `--accent-dark` of a structure. */
export const accentPair = (hex: string): { readonly light: string; readonly dark: string } => ({ light: readableOn(hex, LIGHT_BG), dark: readableOn(hex, DARK_BG) });

/**
 * THE DOMINANT COLOUR of a picture from its pixels (RGBA, e.g. a 64×64 canvas): the most frequent colour bucket, weighted by
 * saturation so that a grey sky does not win over the red cloak; near-white and near-black are ignored. `''` when nothing counts.
 */
export function dominantColor(rgba: ArrayLike<number>): string {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const [r, g, b, a] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!];
    if (a < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 28 || min > 232) continue;
    const sat = max === 0 ? 0 : (max - min) / max;
    const w = 0.25 + sat;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const one = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    one.n += w; one.r += r * w; one.g += g * w; one.b += b * w;
    buckets.set(key, one);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const one of buckets.values()) if (best === null || one.n > best.n) best = one;
  return best === null ? '' : hexOf([best.r / best.n, best.g / best.n, best.b / best.n]);
}
