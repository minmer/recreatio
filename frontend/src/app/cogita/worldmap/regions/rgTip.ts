/**
 * 2026-12-19 (owner) — THE ONE LABEL OF THE MAP: a small tooltip next to the pointer. Pure: no DOM, no React, no texts.
 *
 * No name stands on the map (2D or 3D); the thing under the mouse (or under the first tap) is named in one tooltip, offset
 * TIP_OFFSET px right of and below the cursor, flipped to stay inside the stage; on touch centred ABOVE the finger. It follows the
 * pointer while over the same thing and keeps its text; a different thing takes over only after it has been under the pointer for
 * TIP_HOLD_MS (hysteresis: a pointer running along a border never flips it back and forth). The hovered thing's border lights up
 * with the same switch (`TipSwitch`), so outline and tooltip always agree.
 * Rejected: labels placed at the region on the map (owner: doubled with the 2D map under the 3D stage, jumping between levels).
 */

import { isFading, type TowerState } from '../model/towers';

export const TIP_OFFSET = 14;
/** Above the finger on touch (px between the finger and the tooltip's bottom). */
export const TIP_FINGER = 18;
export const TIP_HOLD_MS = 80;
export const TIP_FADE_MS = 150;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(Math.max(lo, hi), v));

/** Where the tooltip of size `w`×`h` stands (left, top) for the pointer at `px`,`py` in a stage of `W`×`H` (all CSS px). */
export function tipPlace(px: number, py: number, w: number, h: number, W: number, H: number, touch: boolean): readonly [number, number] {
  let x: number, y: number;
  if (touch) {
    x = px - w / 2; y = py - TIP_FINGER - h;
    if (y < 4) y = py + TIP_FINGER;
  } else {
    x = px + TIP_OFFSET; y = py + TIP_OFFSET;
    if (x + w > W - 4) x = px - TIP_OFFSET - w;
    if (y + h > H - 4) y = py - TIP_OFFSET - h;
  }
  return [Math.round(clamp(x, 4, W - w - 4)), Math.round(clamp(y, 4, H - h - 4))];
}

/** Where the tooltip points from: the mouse's place, or the place of the thing a finger tapped. */
export interface TipPointer { readonly x: number; readonly y: number; readonly touch: boolean }
/**
 * Feedback 2026-12-19 (phone, point 5) — what moves the tooltip's anchor: a mouse moving (it follows the mouse); a finger going DOWN
 * (where the tap will be); the tapped thing's place on the screen as the map moves ('pin', only while the anchor is a finger's).
 * A finger MOVING (a pan, a pinch) never moves it — before, every touch move set the anchor and the tooltip slid with the finger.
 */
export function tipPointer(cur: TipPointer | null, ev: { readonly kind: 'down' | 'move' | 'pin'; readonly x: number; readonly y: number; readonly touch: boolean }): TipPointer | null {
  if (ev.kind === 'pin') return cur !== null && cur.touch ? { x: ev.x, y: ev.y, touch: true } : cur;
  if (ev.kind === 'move' && ev.touch) return cur;
  return { x: ev.x, y: ev.y, touch: ev.touch };
}

/**
 * Which thing the tooltip (and the outline) names: `offer(key, now)` with the thing under the pointer ('' nothing). The first
 * thing shows at once; a change waits until the new key has been offered for TIP_HOLD_MS without interruption (`wait` ms left:
 * offer again then). `force` (a tap) switches at once.
 */
export class TipSwitch {
  shown = '';
  private cand = '';
  private since = 0;

  offer(key: string, now: number): { readonly shown: string; readonly wait: number } {
    if (key === this.shown) { this.cand = key; return { shown: this.shown, wait: 0 }; }
    if (this.shown === '') { this.shown = key; this.cand = key; return { shown: key, wait: 0 }; }
    if (key !== this.cand) { this.cand = key; this.since = now; }
    const left = TIP_HOLD_MS - (now - this.since);
    if (left <= 0) { this.shown = key; return { shown: key, wait: 0 }; }
    return { shown: this.shown, wait: left };
  }

  force(key: string): string { this.shown = key; this.cand = key; return key; }
}

/** The key of a target (`kind:id`); '' none. */
export const tipKey = (tg: { readonly kind: string; readonly key?: string; readonly id?: string } | null): string => (tg === null ? '' : `${tg.kind}:${tg.key ?? tg.id ?? ''}`);

/*
  2026-12-19 (owner, evening) — WHAT I AM LOSING, in the tooltip. Over a losing (contested) tower or area the one tooltip gets a
  second line: how long it still holds (the tower's `validUntil` from the world model — the first moment its level drops) and what
  keeps it (the questions not fresh: `groups - fresh`). One tower: "3 days left · Repeat 4 questions to keep it"; an area: "3 towers
  fading · nearest in 2 days · Repeat 9 questions". Under 24 h: "today". No deadline (already dropped): only the action.
*/
export interface LoseItem { readonly until: number | null; readonly due: number }
/** The losing towers among `ids` (conquered and fading by the world model at `now`): their deadline and the questions not fresh. */
export function loseItems(ids: readonly string[], get: (id: string) => TowerState | undefined, now: number): LoseItem[] {
  const out: LoseItem[] = [];
  for (const id of ids) { const mt = get(id); if (mt !== undefined && mt.conquered && isFading(mt, now)) out.push({ until: mt.validUntil, due: mt.groups - mt.fresh }); }
  return out;
}
const DAY_MS = 86_400_000;
export function loseText(items: readonly LoseItem[], now: number, t: (key: string, vars?: Record<string, string | number>) => string, one: boolean): string | null {
  if (items.length === 0) return null;
  const due = items.reduce((s, x) => s + Math.max(1, x.due), 0);
  const untils = items.map((x) => x.until).filter((u): u is number => u !== null && u > now);
  const near = untils.length === 0 ? null : Math.min(...untils);
  const days = near === null ? null : Math.floor((near - now) / DAY_MS);
  if (one) {
    const when = days === null ? null : days < 1 ? t('cogitaRegions.hint.lose.today') : t('cogitaRegions.hint.lose.left', { count: days });
    const act = t('cogitaRegions.hint.lose.keep', { count: due });
    return when === null ? act : `${when} · ${act}`;
  }
  const parts = [t('cogitaRegions.hint.lose.towers', { count: items.length })];
  if (days !== null) parts.push(days < 1 ? t('cogitaRegions.hint.lose.nearestToday') : t('cogitaRegions.hint.lose.nearest', { count: days }));
  parts.push(t('cogitaRegions.hint.lose.repeat', { count: due }));
  return parts.join(' · ');
}
