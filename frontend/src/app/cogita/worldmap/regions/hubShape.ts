/**
 * 2026-12-19 — THE SHAPE OF A HUB BY ITS RANK (owner: "a different shape per hierarchy level, generated, not a fixed list"). Pure.
 *
 * The rank counts from the BOTTOM: the height of the region's subtree (a region of towers = 0, its parent = 1, …), so the smallest
 * units look the same in every world, whatever its depth; the world's hub (Start) has its own shape on top ('world').
 *
 *   rank   outline        tiers (concentric rings)   sizeK   plinthK
 *   0      triangle       1                          0.94    1
 *   1      square         2                          0.97    1.5
 *   2      pentagon       3                          1       2
 *   3      hexagon        4                          1       2.5
 *   4      heptagon       4                          1       3
 *   5      octagon        4                          1       3.5
 *   6…9    circle         5…8 (rank − 1)             1       4
 *   world  8-point star   3                          1       4.5
 *
 * Neighbouring ranks always differ in the outline or in the number of tiers (up to rank 9; deeper ranks look like rank 9).
 *
 * The plinth: `tiers` stacked prisms of the outline (2D: concentric outlines), the first as wide as the hub's plaza (`hubPlaza` ×
 * sizeK), each next one smaller and higher, so the innermost still holds the progress ring; the satellites stand on the hub's round
 * ring outside (outermost). The same numbers drive the 2D symbol (`drawHubs`), the 3D model (`models/hub.ts`) and the legend icon.
 */

export type HubRank = number | 'world';

export interface HubShape {
  readonly rank: HubRank;
  /** Corners of the outline; 0 = a circle. */
  readonly sides: number;
  /** The world's star (points = sides, every other corner drawn in). */
  readonly star: boolean;
  /** Concentric tiers (rings) of the plinth, the outer one included. */
  readonly rings: number;
  /** The drawn plaza's radius against the hub's plaza (never more than 1: clearings and placement stay as they are). */
  readonly sizeK: number;
  /** The plinth's height against a region of towers' (1). */
  readonly plinthK: number;
  /** The first corner's angle (world radians, y down): a corner at the top for odd sides and the star, a flat top for even sides. */
  readonly rotation: number;
  /** Stable name of the outline (one instanced mesh per outline in 3D). */
  readonly key: string;
}

/** The most corners before the outline turns into a circle. */
export const HUB_SIDES_MAX = 8;
/** Points of the world's star and the depth of its notches (inner radius / outer). */
export const HUB_STAR_POINTS = 8;
export const HUB_STAR_INNER = 0.72;
/** Corners of a circle's outline. */
export const HUB_ROUND = 48;
/** Ranks above this look like it (rings stop growing). */
export const HUB_RANK_MAX = 9;

/** The rank's shape: deterministic, pure, every rank ≥ 0 (non-integers floored, negatives as 0). */
export function hubShape(rank: HubRank): HubShape {
  if (rank === 'world') {
    return { rank, sides: HUB_STAR_POINTS, star: true, rings: 3, sizeK: 1, plinthK: 4.5, rotation: -Math.PI / 2, key: `star${HUB_STAR_POINTS}` };
  }
  const k = Math.min(HUB_RANK_MAX, Math.max(0, Math.floor(Number.isFinite(rank) ? rank : 0)));
  const sides = 3 + k <= HUB_SIDES_MAX ? 3 + k : 0;
  const rings = sides > 0 ? 1 + Math.min(k, 3) : k - 1;
  const rotation = sides === 0 ? -Math.PI / 2 : -Math.PI / 2 + (sides % 2 === 0 ? Math.PI / sides : 0);
  return { rank: k, sides, star: false, rings, sizeK: Math.min(1, 0.94 + 0.03 * k), plinthK: 1 + 0.5 * Math.min(k, 6), rotation, key: sides === 0 ? 'round' : `s${sides}` };
}

/** The outline of a shape with outer radius 1 around 0,0: flat [x, y, …] (world orientation, y down), first corner first; a circle in `round` corners. */
export function hubOutline(s: HubShape, round = HUB_ROUND): number[] {
  const out: number[] = [];
  if (s.star) {
    for (let k = 0; k < 2 * s.sides; k += 1) {
      const a = s.rotation + (Math.PI * k) / s.sides, r = k % 2 === 0 ? 1 : HUB_STAR_INNER;
      out.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    return out;
  }
  const n = s.sides === 0 ? Math.max(12, round) : s.sides;
  for (let k = 0; k < n; k += 1) { const a = s.rotation + (2 * Math.PI * k) / n; out.push(Math.cos(a), Math.sin(a)); }
  return out;
}

/** The nearest distance from the centre to the outline's edges (outer radius 1). */
export function hubInradius(s: HubShape): number {
  const p = hubOutline(s);
  let d = Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const ax = p[i]!, ay = p[i + 1]!, bx = p[(i + 2) % p.length]!, by = p[(i + 3) % p.length]!;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l2));
    d = Math.min(d, Math.hypot(ax + (bx - ax) * t, ay + (by - ay) * t));
  }
  return d;
}

/**
 * The tiers' outer radii against the plaza (outer first, 1 … the innermost), evenly stepped; the innermost keeps an inner circle of
 * at least half the plaza for the progress ring and the core.
 */
export function hubTiers(s: HubShape): number[] {
  if (s.rings <= 1) return [1];
  const inner = hubInradius(s);
  const last = Math.min(0.86, Math.max(1 - 0.14 * (s.rings - 1), 0.5 / Math.max(0.3, inner) + 0.02));
  return Array.from({ length: s.rings }, (_, k) => 1 - ((1 - last) * k) / (s.rings - 1));
}

/** The progress ring's outer radius and the core's radius against the plaza (inside the innermost tier). */
export function hubInner(s: HubShape): { readonly progress: number; readonly core: number } {
  const t = hubTiers(s);
  const progress = 0.9 * t[t.length - 1]! * hubInradius(s);
  return { progress, core: progress * 0.45 };
}

/**
 * The rank of every region: the height of its subtree (no parts = 0). `children` of every key; unknown keys count as leaves.
 */
export function hubRanks(keys: Iterable<string>, children: (key: string) => readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  const of = (k: string, depth: number): number => {
    const got = out.get(k);
    if (got !== undefined) return got;
    const kids = depth > 64 ? [] : children(k);
    const r = kids.length === 0 ? 0 : 1 + Math.max(...kids.map((c) => of(c, depth + 1)));
    out.set(k, r);
    return r;
  };
  for (const k of keys) of(k, 0);
  return out;
}

/** An SVG path (outline of one tier) centred at cx, cy with outer radius r (screen units, y down). */
export function hubOutlinePath(s: HubShape, cx: number, cy: number, r: number): string {
  const p = hubOutline(s);
  let d = '';
  for (let i = 0; i < p.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${(cx + p[i]! * r).toFixed(2)} ${(cy + p[i + 1]! * r).toFixed(2)}`;
  return `${d}Z`;
}
