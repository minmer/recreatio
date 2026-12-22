/**
 * THE AUTHOR'S TOOLS FOR THE PICTURE OF A SERIES, PURE (2026-12-23) — where a click on a cut picture lands in the picture, and
 * how the `picture` record changes. Drawing in `SeriesPicture.tsx`; measuring the colour of a file in `measure.ts`.
 */

import type { MediaRef } from '../../../cogita/schema';
import type { Picture } from '../picture';

export interface Size { readonly w: number; readonly h: number }
export interface Point { readonly x: number; readonly y: number }

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5);
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * THE FOCAL POINT FROM ONE CLICK on a picture drawn with `object-fit: cover` and `object-position: focus` in a box: the point of
 * the picture under the click, 0–1 each way. `click` is relative to the box (px). Without the picture's own size (not loaded yet)
 * the box stands for the picture.
 */
export function focusFromClick(click: Point, box: Size, natural: Size | null, focus: Point): Point {
  if (box.w <= 0 || box.h <= 0) return { x: 0.5, y: 0.5 };
  if (natural === null || natural.w <= 0 || natural.h <= 0) return { x: round3(clamp01(click.x / box.w)), y: round3(clamp01(click.y / box.h)) };
  const scale = Math.max(box.w / natural.w, box.h / natural.h);
  const shown = { w: natural.w * scale, h: natural.h * scale };
  /* object-position p%: the picture is moved by (box − picture) × p. */
  const off = { x: (box.w - shown.w) * clamp01(focus.x), y: (box.h - shown.h) * clamp01(focus.y) };
  return { x: round3(clamp01((click.x - off.x) / shown.w)), y: round3(clamp01((click.y - off.y) / shown.h)) };
}

/*
 * The marker needs no geometry: with `object-position: x% y%` the picture's point (x, y) shows at exactly x% / y% of the box
 * (offset (box − shown)·p plus shown·p is box·p).
 */

type Raw = Record<string, unknown>;

/** The record of the `picture` field with a change; empty values fall away. `null`: nothing left that shows a picture. */
export function pictureWith(raw: Raw | null | undefined, patch: Raw): Raw {
  const out: Raw = { ...(raw ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === '') delete out[k];
    else out[k] = v;
  }
  return out;
}

/**
 * A new file for the picture; the focal point starts in the middle; a new picture brings its own colour (measured), the author may
 * pick another afterwards (nothing measured: the old accent stays). A package path stays: a later import of the same package
 * then keeps the author's file instead of bringing the old one back (`package.ts`, same path = taken over).
 */
export function pictureWithFile(raw: Raw | null | undefined, file: MediaRef, measured: string): Raw {
  return pictureWith(raw, { file: { ...file }, focus: undefined, ...(measured === '' ? {} : { accent: measured }) });
}

/** The stored record of a read picture (`readPicture`), for a change; the focal point only when it is not the middle. */
export function rawOf(p: Picture): Raw {
  return pictureWith(null, {
    file: p.file === null ? undefined : { ...p.file }, package: p.package, alt: p.alt, caption: p.caption, credit: p.credit,
    focus: p.focus.x === 0.5 && p.focus.y === 0.5 ? undefined : { x: p.focus.x, y: p.focus.y }, accent: p.accent
  });
}

/** The focal point moved by a key (arrows: 5 %, with Shift 1 %). `null`: not a key that moves it. */
export function focusByKey(key: string, fine: boolean, focus: Point): Point | null {
  const step = fine ? 0.01 : 0.05;
  const d = key === 'ArrowLeft' ? [-step, 0] : key === 'ArrowRight' ? [step, 0] : key === 'ArrowUp' ? [0, -step] : key === 'ArrowDown' ? [0, step] : null;
  return d === null ? null : { x: round3(clamp01(focus.x + d[0]!)), y: round3(clamp01(focus.y + d[1]!)) };
}

/** `#rrggbb` from what an `<input type="color">` or a person gives; `''` when it is none. */
export const hexColor = (value: string): string => (/^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : '');
