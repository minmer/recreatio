/**
 * WHAT IS WRONG WITH A PICTURE (pure, no DOM) — measured on a finished layout: words that lie on each other, words too small to read on
 * that screen, lines that go through words. The import check asks it for three screens; `app-scheme-drawing-check` asks it for every form.
 */

import type { Rect } from '../wordLayout';
import type { Laid } from './layout';
import type { P } from './route';

/** The least size of own words, and of the words inside a child (under it they are drawn as quiet lines). */
export const OWN_PX = 11; export const CHILD_PX = 6;

export interface Faults {
  readonly overlaps: [string, string][];
  /** By size, the smallest first. */
  readonly small: { ids: string[]; px: number }[];
  readonly crossed: { link: string; over: string }[];
}

interface Line extends Rect { readonly id: string; readonly text: string }
/** Every line of words as a box; `id`: the item, "item/inner", or "#title", "#short", a heading. */
export function linesOf(laid: Laid): Line[] {
  return laid.texts.flatMap((q) => q.ink.lines.map((line, i): Line => ({
    id: q.of === '' ? q.id : q.of, text: line.runs.map((r) => r.t).join(''), w: line.w, h: q.ink.size * q.ink.lead,
    x: q.align === 'l' ? q.x : q.align === 'c' ? q.x + (q.w - line.w) / 2 : q.x + q.w - line.w, y: q.y + i * q.ink.size * q.ink.lead
  })));
}
export const onEachOther = (a: Rect, b: Rect, ease: number): boolean => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > ease && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > ease;
/** Whether a piece of a line goes through a box; `ease`: how far it may touch its edge. */
export function goesThrough(p: P, q: P, r: Rect, ease: number): boolean {
  let from = 0; let to = 1;
  for (const [d, at, lo, hi] of [[q[0] - p[0], p[0], r.x + ease, r.x + r.w - ease], [q[1] - p[1], p[1], r.y + ease, r.y + r.h - ease]] as const) {
    if (hi <= lo) return false;
    if (Math.abs(d) < 1e-9) { if (at < lo || at > hi) return false; continue; }
    const [u, v] = [(lo - at) / d, (hi - at) / d];
    from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v));
  }
  return to - from > 1e-6;
}

export function faultsOf(laid: Laid, screen: { readonly width: number; readonly height?: number }): Faults {
  const lines = linesOf(laid);
  const overlaps = new Map<string, [string, string]>();
  lines.forEach((a, i) => { for (const b of lines.slice(i + 1)) if (a.id !== b.id && onEachOther(a, b, 1.5)) overlaps.set(`${a.id}|${b.id}`, [a.id, b.id]); });
  const scale = Math.min(screen.width / laid.w, screen.height === undefined ? Infinity : screen.height / laid.h);
  const sizes = new Map<number, Set<string>>();
  for (const q of laid.texts) {
    if (q.main !== true || q.of === '') continue;
    const px = Math.round(q.ink.size * scale * 10) / 10;
    if (px < (q.of.includes('/') ? CHILD_PX : OWN_PX)) sizes.set(px, (sizes.get(px) ?? new Set()).add(q.of));
  }
  const crossed = new Map<string, { link: string; over: string }>();
  for (const l of laid.links) for (let i = 1; i < l.pts.length; i += 1) for (const w of lines) if (goesThrough(l.pts[i - 1]!, l.pts[i]!, w, 2)) crossed.set(`${l.id}|${w.id}`, { link: l.id, over: w.id });
  return { overlaps: [...overlaps.values()], small: [...sizes].sort((a, b) => a[0] - b[0]).map(([px, ids]) => ({ ids: [...ids], px })), crossed: [...crossed.values()] };
}
