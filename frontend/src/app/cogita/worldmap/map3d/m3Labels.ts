/**
 * 2026-12-18 (r7, Part F) — LABELS OF THE 3D MAP, pure: every label is anchored to a 3D point, projected each frame and laid out in
 * screen px with a fixed size. Never overlapping: greedy in the existing priority order — the chosen tower, the hovered thing,
 * region names (with their badges; a forced name may step aside, then drops its badge to the compact one, then to the name alone),
 * attackable towers, the rest — then nearest the middle of the screen. A label whose anchor is hidden behind the terrain or a tower is
 * dimmed (region names) or left out (tower names).
 */

import type { ScreenBox } from './m3Types';

/** Priority classes (lower first). */
export const PRIO = { chosen: 0, hovered: 1, region: 2, attackable: 3, rest: 4 } as const;

export interface LabelVariant { readonly w: number; readonly h: number }
export interface LabelCand {
  readonly key: string;
  readonly prio: number;
  /** Anchor on the screen (px) and where the label sits relative to it: centred on it, or above it (`lift` px). */
  readonly x: number;
  readonly y: number;
  readonly lift: number;
  /** Sizes to try in order (e.g. name + badge, name + compact badge, name alone). */
  readonly variants: readonly LabelVariant[];
  /** May step aside from its anchor (forced region names). */
  readonly roam: boolean;
  /** Its anchor is hidden: dimmed when `dimHidden`, otherwise left out. */
  readonly hidden: boolean;
  readonly dimHidden: boolean;
  /** Counts against the tower-name budget. */
  readonly budgeted: boolean;
}
export interface PlacedLabel { readonly key: string; readonly x: number; readonly y: number; readonly box: ScreenBox; readonly variant: number; readonly dim: boolean }

export const meets = (a: ScreenBox, b: ScreenBox): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Where a roaming label may stand, nearest its anchor first (steps of about half its width and height). */
const TRIES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let kx = -2; kx <= 2; kx += 1) for (let ky = -3; ky <= 3; ky += 1) out.push([kx, ky]);
  return out.sort((a, b) => Math.hypot(a[0] * 1.4, a[1]) - Math.hypot(b[0] * 1.4, b[1]) || a[1] - b[1] || a[0] - b[0]);
})();

/**
 * The layout: candidates by priority, then distance to the middle, then key; each takes the first variant and spot that stays on the
 * screen and meets no kept box (nor an obstacle). At most `budget` budgeted labels.
 */
export function layoutLabels(cands: readonly LabelCand[], w: number, h: number, budget: number, obstacles: readonly ScreenBox[] = []): PlacedLabel[] {
  const mid = (c: LabelCand) => Math.hypot(c.x - w / 2, c.y - h / 2);
  const order = [...cands].sort((a, b) => a.prio - b.prio || mid(a) - mid(b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const kept: ScreenBox[] = [...obstacles];
  const out: PlacedLabel[] = [];
  let used = 0;
  for (const c of order) {
    if (c.hidden && !c.dimHidden) continue;
    if (c.budgeted && used >= budget) continue;
    if (c.x < -200 || c.y < -100 || c.x > w + 200 || c.y > h + 100) continue;
    let placed: PlacedLabel | null = null;
    c.variants.some((v, vi) => {
      const tries = c.roam ? TRIES : [[0, 0] as const];
      for (const [kx, ky] of tries) {
        const cx = c.x + kx * (v.w * 0.55 + 4), cy = c.y - c.lift - (c.lift > 0 ? v.h / 2 : 0) + ky * (v.h * 0.6 + 4);
        const x = c.roam ? Math.max(v.w / 2 + 4, Math.min(w - v.w / 2 - 4, cx)) : cx, y = c.roam ? Math.max(v.h / 2 + 4, Math.min(h - v.h / 2 - 4, cy)) : cy;
        const box: ScreenBox = [x - v.w / 2, y - v.h / 2, x + v.w / 2, y + v.h / 2];
        if (box[0] < 0 || box[1] < 0 || box[2] > w || box[3] > h) continue;
        if (kept.some((b) => meets(b, box))) continue;
        placed = { key: c.key, x, y, box, variant: vi, dim: c.hidden };
        return true;
      }
      return false;
    });
    if (placed === null) continue;
    kept.push((placed as PlacedLabel).box);
    out.push(placed);
    if (c.budgeted) used += 1;
  }
  return out;
}

/** No two placed boxes overlap (the check's rule). */
export const overlapFree = (ls: readonly PlacedLabel[]): boolean => ls.every((a, i) => ls.every((b, j) => j <= i || !meets(a.box, b.box)));
