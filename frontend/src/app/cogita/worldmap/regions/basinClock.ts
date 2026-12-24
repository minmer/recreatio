/**
 * 2026-12-24 (MOTION-ORDER W9) — THE CENTRE FILLS UP: in the middle of every region's centre (its core) lies a small basin; its water
 * stands at the share of the region's towers that are won (area ∝ share: the radius goes with √share). When that share changes because a
 * tower was just won in a challenge, the water rises to it in BASIN_MS = 800 ms, once, after the tower sank (W6) — never before, never
 * with waves. Any other change (loading, another learner) stands at once.
 * <code>
 *   basinStart(since)   the host: when the next rise may begin (performance.now(); MapView, after W6)
 *   BasinTrack          per picture: water(key, share, now, motion) → the share drawn now; busy(now) → frames needed
 * </code>
 */

export const BASIN_MS = 800;

let startAt = 0;
/** When the water of the regions whose share changes next may begin to rise (performance.now()). */
export function basinStart(since: number): void { startAt = since; }
export const basinSince = (): number => startAt;

const easeOut = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3);

export class BasinTrack {
  private readonly m = new Map<string, { from: number; to: number; t0: number }>();
  private until = 0;
  /** The share of the basin `key` drawn at `now` for its share now (0 … 1). */
  water(key: string, share: number, now: number, motion: 'full' | 'reduced' | 'off'): number {
    const s = Number.isFinite(share) ? Math.max(0, Math.min(1, share)) : 0;
    const e = this.m.get(key);
    if (e === undefined) { this.m.set(key, { from: s, to: s, t0: 0 }); return s; }
    if (Math.abs(e.to - s) > 1e-6) {
      const cur = this.at(e, now);
      /* Only a rise the host announced (a start within the last moments or still to come) moves; anything else stands at once. */
      const announced = startAt > 0 && startAt > now - 4000;
      if (motion !== 'full' || !announced) { e.from = s; e.to = s; e.t0 = 0; return s; }
      e.from = cur; e.to = s; e.t0 = Math.max(now, startAt);
      this.until = Math.max(this.until, e.t0 + BASIN_MS);
    }
    return this.at(e, now);
  }
  /** For the simple map (MOTION-ORDER: it shows the same with fading): how far the new water has faded in (0 … 1) and the old share. */
  fade(key: string, now: number): { readonly k: number; readonly from: number; readonly to: number } {
    const e = this.m.get(key);
    if (e === undefined || e.t0 === 0) return { k: 1, from: e?.to ?? 0, to: e?.to ?? 0 };
    return { k: easeOut((now - e.t0) / BASIN_MS), from: e.from, to: e.to };
  }
  busy(now: number): boolean { return now < this.until; }
  private at(e: { from: number; to: number; t0: number }, now: number): number {
    if (e.t0 === 0) return e.to;
    return e.from + (e.to - e.from) * easeOut((now - e.t0) / BASIN_MS);
  }
}

/** The 3D picture's basins and the simple map's (one per picture kind: both read the host's one start). */
export const basins3D = new BasinTrack();
export const basins2D = new BasinTrack();
