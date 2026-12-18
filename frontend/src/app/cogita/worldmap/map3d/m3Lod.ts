/**
 * 2026-12-18 (r7, Part F) — LEVEL OF DETAIL AND TIERS of the 3D map, pure.
 * <code>
 *   by level   island: tinted regions with names and badges, only attackable towers stand (the builder sets the heights); in a region
 *              all its towers; trees, figures, sub-borders and disc bands grow with the zoom (camera distance / island distance)
 *   tiers      phone: no shadow maps (baked AO + blob contact shadows), a smaller region raster; desktop: one shadow map for towers
 *              and fortresses (when the world is not huge). r8 Part 4: MSAA on both; moving frames at DPR ≤ 1.25 (phone) / 1.5
 *              (desktop), the frame at rest at the device DPR (≤ 2 phone, ≤ 3 desktop); why a tier was chosen: `tierWhy`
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

/** Why a device got its tier (the `?wmdebug=1` readout): small touch screen, little memory, few cores with touch, or none of these. */
export type TierWhy = 'touch' | 'memory' | 'cores' | 'default' | 'forced';
export function tierWhy(d: DeviceInfo): TierWhy {
  if (d.coarse && d.minSide < 820) return 'touch';
  if (d.memory !== undefined && d.memory <= 4) return 'memory';
  if (d.cores !== undefined && d.cores <= 4 && d.coarse) return 'cores';
  return 'default';
}

/** Phone tier: a coarse pointer on a small screen, or little memory / few cores. */
export function tierOf(d: DeviceInfo): M3Tier {
  return tierWhy(d) === 'default' ? 'desktop' : 'phone';
}

/** r8 Part 4 — the pixel ratio of the frame at rest: the device's (phone ≤ 2, desktop ≤ 3). */
export const dprOf = (tier: M3Tier, device: number): number => Math.max(1, Math.min(tier === 'phone' ? 2 : 3, device || 1));
/** The pixel ratio while the camera or anything moves (phone ≤ 1.25, desktop ≤ 1.5; never above the one at rest). */
export const dprMoving = (tier: M3Tier, rest: number): number => Math.max(1, Math.min(rest, tier === 'phone' ? 1.25 : 1.5));
/** One shadow map on desktop, when the world is not huge. */
export const shadowsOf = (tier: M3Tier, towers: number): boolean => tier === 'desktop' && towers <= 1500;
/** Terrain vertices and the region raster's size per tier. */
export const terrainTarget = (tier: M3Tier): number => (tier === 'phone' ? 32000 : 64000);
export const rasterSize = (tier: M3Tier): number => (tier === 'phone' ? 768 : 1024);

/** The frame budget (checks and the debug readout). */
export const BUDGET = { calls: 150, triangles: 300000 } as const;
