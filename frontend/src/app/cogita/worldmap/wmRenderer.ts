/**
 * 2026-12-18 — WHAT THE SIMPLE MAP (`WorldPillars`, Canvas 2D) KEEPS BETWEEN FRAMES: the height animation of the towers and the
 * pillars as drawn (picking, label boxes). r7 (Part F): the full graphics are the 3D model (`map3d/`), which animates its own
 * heights (`m3Anim.ts`); the old GPU mirror of this painter and its frame interface are gone (r7).
 */

import { pickAt, pickGrid, type DrawnPillar, type PickGrid } from './wmPick';

/* -- Height animation ---------------------------------------------------------------------------------------------------------- */

export type MotionKind = 'full' | 'reduced' | 'off';
/** A tower's drawn height now: from → to after t0, over ms; through its discs disc by disc (`stack`). */
export interface Grow { readonly from: number; readonly to: number; readonly t0: number; readonly ms: number; readonly disc: number; readonly discs: number }
export interface GrowTarget { readonly to: number; readonly disc: number; readonly discs: number }

/**
 * The height targets and their animation (round 5 rules): a new target starts from the height drawn now; changes together are
 * staggered; reduced motion: at once and faded in (`fade`); off: at once.
 */
export class HeightAnimator {
  first = true;
  readonly h = new Map<string, Grow>();
  readonly fade = new Map<string, number>();
  until = 0;
  constructor(
    private readonly stack: (u: number, from: number, to: number, disc: number, discs: number) => number,
    private readonly ease: (k: number) => number,
    private readonly growMs: (delta: number) => number,
    private readonly stagger: (n: number) => number,
    private readonly fadeMs: number
  ) {}
  at(id: string, now: number): number {
    const e = this.h.get(id);
    return e === undefined ? 0 : now <= e.t0 ? e.from : now >= e.t0 + e.ms ? e.to : this.stack(this.ease((now - e.t0) / e.ms), e.from, e.to, e.disc, e.discs);
  }
  /** 2026-12-27 — it has reached the height it is to have. */
  settled(id: string, now: number): boolean { const e = this.h.get(id); return e === undefined || now >= e.t0 + e.ms; }
  /** New targets (in stagger order); returns how many started to move. */
  set(targets: Iterable<readonly [string, GrowTarget]>, now: number, motion: MotionKind): number {
    const changed: { id: string; from: number; t: GrowTarget }[] = [];
    for (const [id, t] of targets) {
      const e = this.h.get(id);
      if (e !== undefined && Math.abs(e.to - t.to) < 0.01) continue;
      const cur = this.first || e === undefined ? t.to : this.at(id, now);
      if (this.first || e === undefined || motion !== 'full' || Math.abs(cur - t.to) < 0.01) {
        this.h.set(id, { from: t.to, to: t.to, t0: 0, ms: 0, disc: t.disc, discs: t.discs });
        if (!this.first && e !== undefined && motion === 'reduced' && Math.abs(cur - t.to) >= 0.01) { this.fade.set(id, now); this.until = Math.max(this.until, now + this.fadeMs); }
      } else changed.push({ id, from: cur, t });
    }
    this.first = false;
    const gap = this.stagger(changed.length);
    changed.forEach((c, k) => {
      const ms = this.growMs(c.t.to - c.from);
      const t0 = now + k * gap;
      this.h.set(c.id, { from: c.from, to: c.t.to, t0, ms, disc: c.t.disc, discs: c.t.discs });
      this.until = Math.max(this.until, t0 + ms);
    });
    for (const [id, t1] of this.fade) if (now - t1 > this.fadeMs) this.fade.delete(id);
    return changed.length;
  }
  busy(now: number): boolean { return now < this.until; }
}

/* -- Picking -------------------------------------------------------------------------------------------------------------------- */

/** Picking and label boxes from the pillars as drawn this frame (`wmPick.ts`). */
export class PickedPillars {
  private drawn: readonly DrawnPillar[] = [];
  private grid: PickGrid | null = null;
  keep(drawn: readonly DrawnPillar[]): PickGrid { this.drawn = drawn; this.grid = pickGrid(drawn); return this.grid; }
  pick(x: number, y: number): string | null { return this.grid === null ? null : pickAt(this.grid, x, y); }
  labelBoxes(): readonly DrawnPillar[] { return this.drawn; }
}
