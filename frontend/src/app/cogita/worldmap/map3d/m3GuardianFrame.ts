/**
 * 2026-12-24 (GUARDIANS-ORDER) — THE GUARDIANS IN ONE FRAME, three-free (both pictures): from what is drawn (`GuardiansDrawn`) and the
 * moment, every guardian's pose, his lives now (a dot turning green), the small light on the paths (with a short trail),
 * the flowers coming up and how far a tower has sunk. Pooled: a frame allocates nothing once the pools have grown.
 * <code>
 *   input(g, now, motion)   a new input: the lights' and growth's changes start here (GuardianTrack)
 *   skip(now)               a tap: every moment that began before stands at its end (gathering, light, giving way, lights, growth)
 *   frame(g, now, motion, top, ground, look?)   `top(id)`: a tower's middle and its top's height now; `ground(x, y)`: the ground's height;
 *                           `look(pose, r)`: how much of him shows there (`m3Guardians.guardLod`; 0 also for what is off the picture: he
 *                           costs nothing then) — absent: every one a figure
 *   bannerAt(id, h, out)    2026-12-26: the pole of a won tower's banner in its guardian's hand (`h` his height); null: he is no figure now,
 *                           the tower keeps its own
 *   until(g, motion)        until when frames are needed (0: nothing moves)
 *   onward, home            2026-12-26: who is away when the choice changes walks on from where he is (`slotFrom`) or goes back to his tower
 *                           (`homeWay`); nobody is in two places: while he is away nobody stands on his tower
 *   walls                   2026-12-27: the parts of the wall round what is chosen, each laid once its guardian is there (BUILD_MS); when the
 *                           choice changes it comes down first (FALL_MS), then he goes
 * </code>
 */

import {
  builtOf, FLOWER_TONES, gatherDelay, gatherEnd, GO_MS, GuardianTrack, homeMs, homeWay, IN_HAND, RUN_MS, flowerAt, guardiansUntil, momentT, newPose, placeOnHome, placeOnWay,
  poseHeight, poseOf, runAt, sinkAt, slotFrom, type GatherSlot, type GuardianMark, type GuardianPose, type GuardiansDrawn, type GuardLod, type GuardPlace, type HomeWay
} from './m3Guardians';
import type { M3Motion, Rgb } from './m3Types';
import { BUILD_MS, FALL_MS, type WallSection } from './m3Wall';

export interface RunDot { x: number; y: number; a: number; s: number }
export interface FlowerDot { x: number; y: number; k: number; size: number; tone: Rgb }

/** A tower as the frame needs it: its middle, its top's height now and its radius (world units). */
/** `small`: it does not stand at its full height (now) — nobody stands on it (who walks to what is chosen is seen all the same). */
export interface GuardTop { readonly id: string; readonly x: number; readonly y: number; readonly top: number; readonly r?: number; readonly small?: boolean }
/** The banner in his hand: the pole's foot (world units) and its length. */
export interface HandPole { x: number; y: number; base: number; P: number }

/** The light's short trail: this many dots behind it, this far apart (ms). */
export const TRAIL_N = 3, TRAIL_MS = 55;

/** A part of the wall now: how much of it is laid, and how high it stands (coming down: 1 … 0). */
export interface WallNow { readonly wall: WallSection; readonly built: number; readonly height: number }

/** How far from the gathering's centre a place still belongs to it (map units; the circles stay within). */
const STAND_ROUND = 260;

/** The start of one who stands at his place already, his part of the wall whole (ms before the gathering's). */
const STANDS = -1e7;
const sameWall = (a: WallSection | undefined, b: WallSection | undefined): boolean => a !== undefined && b !== undefined && a.x === b.x && a.y === b.y && a.R === b.R && a.courses === b.courses && Math.abs(a.a0 - b.a0) < 1e-6 && Math.abs(a.a1 - b.a1) < 1e-6;

export class GuardianFrame {
  readonly track = new GuardianTrack();
  /** performance.now() of the last tap (moments that began before stand at their end). */
  skipped = -Infinity;
  private key: string | null = null;
  private readonly slots = new Map<string, GatherSlot>();
  /** The gathering drawn now: its key, the host's start, the start its walks count from; who walks home, and since when. */
  private gatherKey = '';
  private gatherSince = 0;
  private gatherAt = 0;
  private gatherLast = 0;
  private readonly homes = new Map<string, HomeWay>();
  private falls: { readonly wall: WallSection; readonly built: number; readonly at: number }[] = [];
  readonly walls: WallNow[] = [];
  private homeSince = 0;
  private homeLast = 0;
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
  /** 2026-12-26 — how much of each shows now: 2 the figure, 1 a dot of his colour (nobody of 0 is in the pools). */
  readonly lods: GuardLod[] = [];
  /** How many of them are figures now; who holds a banner (tower → index). */
  nFigures = 0;
  private readonly holds = new Map<string, number>();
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
    this.gave.clear();
    for (const w of g?.gaveWay ?? []) this.gave.set(w.tower, w.since);
    this.byTower.clear();
    for (const m of g?.marks ?? []) this.byTower.set(m.tower, m);
    this.gathered(g?.gather ?? null, now, motion);
  }

  /** The gathering of this input: everybody walks from where he is now — on his tower, on his way, at another place — or goes home. */
  private gathered(ga: GuardiansDrawn['gather'], now: number, motion: M3Motion): void {
    const key = ga === null ? '' : `${ga.since}|${ga.slots.map((s) => `${s.tower}@${Math.round(s.x)},${Math.round(s.y)}`).join(' ')}`;
    if (key === this.gatherKey) return;
    const away = new Map<string, GuardPlace>(), built = new Map<string, { readonly slot: GatherSlot; readonly k: number }>();
    this.falls = this.falls.filter((f) => now < f.at + FALL_MS);
    if (motion === 'full') {
      const tg = momentT(this.gatherAt, now, motion, this.skipped), th = momentT(this.homeSince, now, motion, this.skipped);
      for (const s of this.slots.values()) { const p = placeOnWay(s, tg), k = builtOf(s, tg); if (p !== null) away.set(s.tower, p); if (k > 0) built.set(s.tower, { slot: s, k }); }
      for (const h of this.homes.values()) { const p = placeOnHome(h, th); if (p !== null) away.set(h.tower, p); }
    }
    /* The same choice with other places (one of them has won his tower meanwhile): the rest move up from now on. */
    const again = this.gatherKey !== '' && ga !== null && ga.since === this.gatherSince;
    this.gatherKey = key; this.gatherSince = ga?.since ?? 0; this.gatherAt = ga === null ? 0 : again ? now : ga.since;
    this.slots.clear(); this.homes.clear();
    /* 2026-12-27 — who has begun his part of the wall leaves it: it comes down, then he goes. The same part again: it stands. */
    const leaves = (s: GatherSlot | null, tower: string): number => {
      const b = built.get(tower);
      if (b === undefined || (s !== null && b.k >= 1 && sameWall(s.wall, b.slot.wall))) return 0;
      this.falls.push({ wall: b.slot.wall!, built: b.k, at: now });
      return FALL_MS;
    };
    for (const s of ga?.slots ?? []) {
      const p = away.get(s.tower), b = built.get(s.tower), wait = leaves(s, s.tower);
      const next = p === undefined ? s : slotFrom(s, p);
      this.slots.set(s.tower, b !== undefined && wait === 0 ? { ...next, delay: STANDS } : wait === 0 ? next : { ...next, delay: next.delay + wait });
      away.delete(s.tower);
    }
    this.gatherLast = gatherEnd(this.slots.values());
    if (ga?.slots.some((s) => s.wall !== undefined) === true) this.gatherLast += BUILD_MS;
    this.homeSince = now; this.homeLast = 0;
    let i = 0;
    for (const [tower, p] of away) {
      if (!this.byTower.has(tower) || this.gave.has(tower)) continue;
      const h = homeWay(tower, p, gatherDelay(i, away.size) + leaves(null, tower));
      this.homes.set(tower, h); this.homeLast = Math.max(this.homeLast, homeMs(h)); i += 1;
    }
  }

  skip(now: number): void { this.skipped = now; this.track.skip(); }

  until(g: GuardiansDrawn | undefined, motion: M3Motion): number {
    if (motion !== 'full') return 0;
    return Math.max(guardiansUntil(g, this.skipped), this.track.until(),
      this.slots.size > 0 && this.gatherAt > this.skipped ? this.gatherAt + this.gatherLast + 50 : 0, this.homes.size > 0 && this.homeSince > this.skipped ? this.homeSince + this.homeLast + 50 : 0,
      ...this.falls.map((f) => (f.at > this.skipped ? f.at + FALL_MS + 50 : 0)));
  }

  frame(g: GuardiansDrawn | undefined, now: number, motion: M3Motion,
    top: (id: string) => GuardTop | null, ground: (x: number, y: number) => number, look?: (p: GuardianPose, r: number) => GuardLod): void {
    this.walls.length = 0;
    this.n = 0; this.nFigures = 0; this.nRuns = 0; this.nFlowers = 0; this.sink.clear(); this.holds.clear();
    if (g === undefined) return;
    const tg = g.gather === null ? 0 : momentT(this.gatherAt, now, motion, this.skipped), th = this.homes.size === 0 ? 0 : momentT(this.homeSince, now, motion, this.skipped);
    for (const f of this.falls) { const t = momentT(f.at, now, motion, this.skipped); if (t < FALL_MS) this.walls.push({ wall: f.wall, built: f.built, height: 1 - t / FALL_MS }); }
    if (g.gather !== null) for (const s of this.slots.values()) { const k = builtOf(s, tg); if (k > 0) this.walls.push({ wall: s.wall!, built: k, height: 1 }); }
    for (const m of g.marks) {
      if (this.gave.has(m.tower) || m.state === 'gaveWay') continue;
      const lights = this.track.lightsAt(m.tower, now);
      /* Nothing left to hold and no banner: he is about to go (the host's next word). A won tower's guardian stays. */
      if (m.banner !== true && m.lights <= 0 && lights <= 0.02) continue;
      const t = top(m.tower);
      if (t === null) continue;
      const slot = g.gather === null ? null : this.slots.get(m.tower) ?? null;
      let back = slot === null && th < Infinity ? this.homes.get(m.tower) ?? null : null;
      if (back !== null && th >= homeMs(back)) { this.homes.delete(m.tower); back = null; }
      this.push(t, slot, back === null ? tg : th, null, m, lights, ground, now, look, back);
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
      this.push(t, slot, tg, age, this.byTower.get(tower) ?? null, this.track.lightsAt(tower, now), ground, now, look);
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

  /** Where the gathered stand (or walk to) round this place: the box of a chosen centre hangs above them all, from the first frame. */
  standRound(x: number, y: number): GatherSlot[] { return [...this.slots.values()].filter((s) => Math.hypot(s.x - x, s.y - y) < STAND_ROUND); }

  /** Whether this tower's guardian is a figure now and holds its banner. */
  carries(id: string): boolean { return this.holds.has(id); }
  bannerAt(id: string, height: number, out: HandPole): HandPole | null {
    const i = this.holds.get(id);
    if (i === undefined) return null;
    const p = this.poses[i]!, h = poseHeight(height, p);
    out.x = p.x + IN_HAND.side * h; out.y = p.y; out.base = p.foot; out.P = IN_HAND.pole * h;
    return out;
  }

  private push(t: GuardTop, slot: GatherSlot | null, tg: number, gave: number | null,
    m: GuardianMark | null, lights: number, ground: (x: number, y: number) => number, now: number, look?: (p: GuardianPose, r: number) => GuardLod, back: HomeWay | null = null): void {
    const i = this.n;
    const p = this.poses[i] ?? (this.poses[i] = newPose());
    poseOf(p, t, slot, tg, gave, this.track.grownAt(t.id, now), ground, back);
    if (t.small === true && gave === null && p.onTop) return;
    const lod = look === undefined ? 2 : look(p, t.r ?? 0);
    if (lod === 0) return;
    this.lods[i] = lod;
    if (lod === 2) { this.nFigures += 1; if (m?.banner === true) this.holds.set(t.id, i); }
    this.marks[i] = m;
    this.lights[i] = lights;
    this.totals[i] = Math.max(0, (m?.lights ?? 0) + (m?.taken ?? 0));
    this.towers[i] = t.id;
    this.n = i + 1;
  }
}
