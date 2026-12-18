/**
 * 2026-12-18 (r7, Part F) — LEVEL OF DETAIL AND TIERS of the 3D map, pure.
 * <code>
 *   by level   island: tinted regions with names and badges, only attackable towers stand (the builder sets the heights); in a region
 *              all its towers; trees, figures, sub-borders and disc bands grow with the zoom (camera distance / island distance)
 *   tiers      phone: no shadow maps (baked AO + blob contact shadows), DPR ≤ 1.5, no MSAA, a smaller region raster; desktop: one
 *              shadow map for towers and fortresses (when the world is not huge), DPR ≤ 2, still no MSAA
 * </code>
 */

import type { M3Tier } from './m3Types';

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export interface Detail {
  /** Share of the trees shown (every k-th first), 0–1. */
  readonly trees: number;
  /** Figures walk and stand. */
  readonly figures: boolean;
  /** How visible deeper region borders are (0–1). */
  readonly subBorders: number;
  /** How visible contour lines are (0–1). */
  readonly contours: number;
}

/** What the zoom shows: `ratio` = camera distance / the island's fit distance. */
export function detailOf(ratio: number, level: number): Detail {
  return {
    trees: clamp01(0.3 + (0.95 - ratio) * 1.4),
    figures: level >= 2 || ratio < 0.3,
    subBorders: level >= 1 ? 1 : clamp01((0.75 - ratio) / 0.35),
    contours: clamp01((1.1 - ratio) / 0.4)
  };
}

export interface DeviceInfo { readonly coarse: boolean; readonly minSide: number; readonly memory?: number; readonly cores?: number }

/** Phone tier: a coarse pointer on a small screen, or little memory / few cores. */
export function tierOf(d: DeviceInfo): M3Tier {
  if (d.coarse && d.minSide < 820) return 'phone';
  if (d.memory !== undefined && d.memory <= 4) return 'phone';
  if (d.cores !== undefined && d.cores <= 4 && d.coarse) return 'phone';
  return 'desktop';
}

/** The pixel ratio the GL canvas uses (cap per tier). */
export const dprOf = (tier: M3Tier, device: number): number => Math.max(1, Math.min(tier === 'phone' ? 1.5 : 2, device || 1));
/** One shadow map on desktop, when the world is not huge. */
export const shadowsOf = (tier: M3Tier, towers: number): boolean => tier === 'desktop' && towers <= 1500;
/** Terrain vertices and the region raster's size per tier. */
export const terrainTarget = (tier: M3Tier): number => (tier === 'phone' ? 26000 : 52000);
export const rasterSize = (tier: M3Tier): number => (tier === 'phone' ? 768 : 1024);

/** The frame budget (checks and the debug readout). */
export const BUDGET = { calls: 150, triangles: 300000 } as const;
