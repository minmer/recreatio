/**
 * 2026-12-24 (GUARDIANS-ORDER) — THE GUARDIANS IN ONE FRAME, three-free (both pictures): from what is drawn (`GuardiansDrawn`) and the
 * moment, every guardian's pose, his lives now (a dot turning green), the small light on the paths (with a short trail),
 * the flowers coming up and how far a tower has sunk. Pooled: a frame allocates nothing once the pools have grown.
 * <code>
 *   input(g, now, motion)   a new input: the lights' and growth's changes start here (GuardianTrack)
 *   skip(now)               a tap: every moment that began before stands at its end (gathering, light, giving way, lights, growth)
 *   frame(g, now, motion, top, ground)   `top(id)`: a tower's middle and its top's height now; `ground(x, y)`: the ground's height
 *   until(g, motion)        until when frames are needed (0: nothing moves)
 * </code>
 */

import {
  FLOWER_TONES, GO_MS, GuardianTrack, RUN_MS, flowerAt, guardiansUntil, momentT, newPose, poseOf, runAt, sinkAt,
  type GatherSlot, type GuardianMark, type GuardianPose, type GuardiansDrawn
} from './m3Guardians';
import type { M3Motion, Rgb } from './m3Types';

export interface RunDot { x: number; y: number; a: number; s: number }
export interface FlowerDot { x: number; y: number; k: number; size: number; tone: Rgb }

/** The light's short trail: this many dots behind it, this far apart (ms). */
export const TRAIL_N = 3, TRAIL_MS = 55;

export class GuardianFrame {
  readonly track = new GuardianTrack();
  /** performance.now() of the last tap (moments that began before stand at their end). */
  skipped = -Infinity;
  private key: string | null = null;
  private readonly slots = new Map<string, GatherSlot>();
  private readonly gave = new Map<string, number>();
  private readonly byTower = new Map<string, GuardianMark>();
  private readonly arrive = new Map<string, number>();
  /* Pools, valid up to `n`, `nRuns`, `nFlowers`. */
  readonly poses: GuardianPose[] = [];
  readonly marks: (GuardianMark | null)[] = [];
  readonly lights: number[] = [];
  /** 2026-12-25 — his dots: the taken (light green) and the held (light red) together; `lights` eases the held ones. */
  readonly totals: number[] = [];
  readonly towers: string[] = [];
  n = 0;
  readonly runs: RunDot[] = [];
  nRuns = 0;
  readonly flowers: FlowerDot[] = [];
  nFlowers = 0;
  readonly sink = new Map<string, number>();
  private readonly xy: [number, number] = [0, 0];

  input(g: GuardiansDrawn | undefined, now: number, motion: M3Motion): void {
    const key = g?.key ?? '';
    if (key === this.key) return;
    this.key = key;
    /* The guardians the light runs to lose their lights when it arrives (all ways arrive together, RUN_MS after its start). */
    this.arrive.clear();
    if (g?.run != null && motion === 'full' && g.run.since > this.skipped) for (const p of g.run.paths) this.arrive.set(p.to, g.run.since + RUN_MS);
    this.track.update(g?.marks ?? [], now, motion, this.arrive);
    this.slots.clear();
    for (const s of g?.gather?.slots ?? []) this.slots.set(s.tower, s);
    this.gave.clear();
    for (const w of g?.gaveWay ?? []) this.gave.set(w.tower, w.since);
    this.byTower.clear();
    for (const m of g?.marks ?? []) this.byTower.set(m.tower, m);
  }

  skip(now: number): void { this.skipped = now; this.track.skip(); }

  until(g: GuardiansDrawn | undefined, motion: M3Motion): number {
    if (motion !== 'full') return 0;
    return Math.max(guardiansUntil(g, this.skipped), this.track.until());
  }

  frame(g: GuardiansDrawn | undefined, now: number, motion: M3Motion,
    top: (id: string) => { readonly id: string; readonly x: number; readonly y: number; readonly top: number } | null, ground: (x: number, y: number) => number): void {
    this.n = 0; this.nRuns = 0; this.nFlowers = 0; this.sink.clear();
    if (g === undefined) return;
    const tg = g.gather === null ? 0 : momentT(g.gather.since, now, motion, this.skipped);
    for (const m of g.marks) {
      if (this.gave.has(m.tower) || m.state === 'gaveWay') continue;
      const lights = this.track.lightsAt(m.tower, now);
      if (m.lights <= 0 && lights <= 0.02) continue;
      const t = top(m.tower);
      if (t === null) continue;
      const slot = g.gather === null ? null : this.slots.get(m.tower) ?? null;
      this.push(t, slot, tg, null, m, lights, ground, now);
    }
    for (const [tower, since] of this.gave) {
      /* The sink first: `top` reads it (he stands on the tower as it is now). */
      const tw = momentT(since, now, motion, this.skipped), age = tw === Infinity ? 1e9 : tw;
      this.sink.set(tower, sinkAt(age));
      const t = top(tower);
      if (t === null) continue;
      for (const f of g.flowers.get(tower) ?? []) {
        const k = flowerAt(f, age);
        if (k <= 0.01) continue;
        const d = this.flowers[this.nFlowers] ?? (this.flowers[this.nFlowers] = { x: 0, y: 0, k: 0, size: 1, tone: FLOWER_TONES[0]! });
        d.x = f.x; d.y = f.y; d.k = k; d.size = f.size; d.tone = FLOWER_TONES[f.tone] ?? FLOWER_TONES[0]!;
        this.nFlowers += 1;
      }
      if (age >= GO_MS) continue;
      const slot = g.gather === null ? null : this.slots.get(tower) ?? null;
      this.push(t, slot, tg, age, this.byTower.get(tower) ?? null, this.track.lightsAt(tower, now), ground, now);
    }
    if (g.run !== null) {
      const t = momentT(g.run.since, now, motion, this.skipped);
      if (t < RUN_MS) for (const p of g.run.paths) for (let i = 0; i <= TRAIL_N; i += 1) {
        const a = runAt(p, t - i * TRAIL_MS, this.xy);
        if (a === null) continue;
        const d = this.runs[this.nRuns] ?? (this.runs[this.nRuns] = { x: 0, y: 0, a: 0, s: 1 });
        d.x = this.xy[0]; d.y = this.xy[1]; d.a = a * (1 - i / (TRAIL_N + 1)); d.s = 1 - i * 0.18;
        this.nRuns += 1;
      }
    }
  }

  private push(t: { readonly id: string; readonly x: number; readonly y: number; readonly top: number }, slot: GatherSlot | null, tg: number, gave: number | null,
    m: GuardianMark | null, lights: number, ground: (x: number, y: number) => number, now: number): void {
    const i = this.n;
    const p = this.poses[i] ?? (this.poses[i] = newPose());
    poseOf(p, t, slot, tg, gave, this.track.grownAt(t.id, now), m?.faded === true, ground);
    this.marks[i] = m;
    this.lights[i] = lights;
    this.totals[i] = Math.max(0, (m?.lights ?? 0) + (m?.taken ?? 0));
    this.towers[i] = t.id;
    this.n = i + 1;
  }
}
