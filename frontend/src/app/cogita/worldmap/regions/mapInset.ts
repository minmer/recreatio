/**
 * 2026-12-18 (r8, Part 1) — WHAT COVERS THE MAP'S STAGE. The controls float on the stage; each one that sits at an edge says so
 * (`data-rg-edge="top|bottom|right|left"`). From their rectangles this works out how far each edge is covered (the camera fits the free
 * part — `map3d/m3Inset.ts`, `wmCamera.fitViewIn` — and the tower's buttons stay clear of it) and where the top bar starts.
 *
 * The host's own floating controls (☰ and the class bars, `.cg-wm-controls`, only in the full page / full screen) are not ours: the
 * top bar makes room for them — beside them when the stage is wide and they are one row, under them otherwise.
 */

import type { Inset } from '../map3d/m3Inset';

/** A stage this wide or wider holds a card at the right edge; a narrower one a bottom sheet. */
export const WIDE_PX = 820;
/** Room kept between a control and what the camera shows. */
const MARGIN = 8;


/** The host's floating controls inside the stage, as a rectangle relative to it, or null. */
function hostControls(stage: HTMLElement, sr: DOMRect): { readonly r: DOMRect; readonly h: number } | null {
  const main = stage.closest('.cg-wm-main');
  const el = main?.querySelector<HTMLElement>(':scope > .cg-wm-controls') ?? null;
  if (el === null) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  /* Above the stage in the flow (embedded): not over it. */
  if (r.bottom <= sr.top + 1 || r.top >= sr.bottom || r.right <= sr.left || r.left >= sr.right) return null;
  return { r, h: r.height };
}

/** Where the top bar starts and how big the stage is (CSS px). */
export function placeOf(stage: HTMLElement): { readonly left: number; readonly top: number; readonly w: number; readonly h: number } {
  const sr = stage.getBoundingClientRect();
  const w = Math.round(sr.width), h = Math.round(sr.height);
  const ctl = hostControls(stage, sr);
  let left = MARGIN, top = MARGIN;
  if (ctl !== null) {
    const beside = w >= WIDE_PX && ctl.h <= 56;
    if (beside) left = Math.round(ctl.r.right - sr.left) + MARGIN; else top = Math.round(ctl.r.bottom - sr.top) + MARGIN;
  }
  return { left, top, w, h };
}

/** How far the sheet (or card) alone covers the bottom and right edges: the way card stands above / beside it. */
export function dockOf(stage: HTMLElement): { readonly bottom: number; readonly right: number } {
  const sr = stage.getBoundingClientRect();
  let bottom = 0, right = 0;
  for (const el of stage.querySelectorAll<HTMLElement>('.rg-sheet[data-rg-edge]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (el.dataset.rgEdge === 'bottom') bottom = Math.max(bottom, sr.bottom - r.top);
    else right = Math.max(right, sr.right - r.left);
  }
  return { bottom: Math.round(bottom), right: Math.round(right) };
}

/** The covered edges (the run view and hidden elements do not count; the host's controls count as the top). */
export function insetOf(stage: HTMLElement, sr: DOMRect = stage.getBoundingClientRect(), ctl: { readonly r: DOMRect } | null = hostControls(stage, sr)): Inset {
  let top = 0, right = 0, bottom = 0, left = 0;
  for (const el of stage.querySelectorAll<HTMLElement>('[data-rg-edge]')) {
    if (el.closest('.is-run') !== null) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    switch (el.dataset.rgEdge) {
      case 'top': top = Math.max(top, r.bottom - sr.top); break;
      case 'bottom': bottom = Math.max(bottom, sr.bottom - r.top); break;
      case 'right': right = Math.max(right, sr.right - r.left); break;
      case 'left': left = Math.max(left, r.right - sr.left); break;
      default:
    }
  }
  if (ctl !== null) top = Math.max(top, ctl.r.bottom - sr.top);
  const pad = (v: number) => (v > 0 ? Math.round(v) + MARGIN : 0);
  return { top: pad(top), right: pad(right), bottom: pad(bottom), left: pad(left) };
}

/** Did a covered edge grow by at least `by` px (the sheet came up: the camera must make room)? */
export const grew = (was: Inset, now: Inset, by = 24): boolean => now.top - was.top >= by || now.right - was.right >= by || now.bottom - was.bottom >= by || now.left - was.left >= by;
