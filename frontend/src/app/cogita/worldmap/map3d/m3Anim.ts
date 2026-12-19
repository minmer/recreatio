/**
 * 2026-12-18 (r7, Part F) — WHAT MOVES ON THE 3D MAP, pure and time-based (the frame loop asks; nothing is stored). Every change is
 * eased; reduced motion (and off) shows the final state at once.
 * <code>
 *   towers    height from where it stands to the new target, disc by disc through the discs, then the own part (300–600 ms),
 *             towers changing together staggered (the order given: nearest the focus first)
 *   flags     a newly conquered tower's flag rises (700 ms)
 *   labs      a seal that breaks lights up and fades (1200 ms); all broken: the walls tilt and fall (900 ms); mastered: the flag rises
 *   relief    the terrain of effort eases to its new height (500 ms)
 *   figures   helpers walk their ways to the chosen tower's foot (1100 ms each, 28 ms apart, at most 700 ms of waiting), stand in
 *             rings round it; when the tower is left they walk back and vanish (700 ms)
 *   reveal    r9: a newly focused region is projected — a scan sweeps from its centre over it (1100 ms)
 * </code>
 */

import type { HelperState, M3Figure, M3Lab, M3Motion, M3Shield } from './m3Types';

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

export const FLAG_MS = 700;
export const SEAL_MS = 1200;
export const WALL_MS = 900;
export const AMP_MS = 500;
/** Feedback 2026-12-19 (phone, point 8): slower — a walk, not a dash (was 1 100). */
export const WALK_MS = 3200;
export const WALK_STEP = 28;
export const WAIT_MAX = 700;
export const LEAVE_MS = 700;
/** r9: how long the scan of a newly focused region runs. */
export const REVEAL_MS = 1100;
/** 2026-12-19 (owner: "not radically but in a fluent transition") — region tints move from the old focus to the new one over this time. */
export const TINT_MS = 700;

/** The height at progress u (eased) from → to: disc by disc through the discs, smoothly above them (`rgEffort.stackHeight`). */
export function stackHeight(u: number, from: number, to: number, disc: number, discs: number): number {
  const lin = from + (to - from) * clamp01(u);
  const D = disc * discs;
  if (disc <= 0 || discs <= 0 || lin >= D) return lin;
  const k = Math.floor(lin / disc);
  const lo = Math.min(from, to), hi = Math.max(from, to);
  if (k * disc < lo - 1e-6 || (k + 1) * disc > hi + 1e-6) return lin;
  const f = lin / disc - k;
  return (k + ease(f)) * disc;
}
export const growMs = (delta: number, ref: number): number => Math.round(300 + 300 * Math.min(1, Math.abs(delta) / Math.max(1, ref)));
export const staggerMs = (n: number): number => (n <= 1 ? 0 : Math.max(2, Math.min(24, 480 / n)));

interface Grow { readonly from: number; readonly to: number; readonly t0: number; readonly ms: number; readonly disc: number; readonly discs: number }
interface LabAnim { broken: number; seals: number[]; state: M3Lab['state']; wallT0: number; flagT0: number }
interface Walker { readonly fig: M3Figure; readonly t0: number; readonly leaving: number }

export class M3Anim {
  private first = true;
  private readonly h = new Map<string, Grow>();
  private readonly flags = new Map<string, number>();
  private readonly conquered = new Map<string, boolean>();
  private readonly labs = new Map<string, LabAnim>();
  private amp = { from: 0, to: 0, t0: 0 };
  private walkers: Walker[] = [];
  private gatherKey = '';
  private revealKey: string | null = null;
  private revealAnim = { x: 0, y: 0, r: 1, t0: 0 };
  private tintT0 = 0;
  private ownKey: string | null = null;
  until = 0;

  /** New tower targets (in stagger order); returns how many started to move. */
  setHeights(targets: readonly { readonly id: string; readonly to: number; readonly disc: number; readonly discs: number; readonly conquered: boolean }[], now: number, motion: M3Motion, ref = 120): number {
    const moving: { id: string; from: number; t: (typeof targets)[number] }[] = [];
    for (const t of targets) {
      const was = this.conquered.get(t.id);
      this.conquered.set(t.id, t.conquered);
      if (!this.first && was === false && t.conquered && motion === 'full') { this.flags.set(t.id, now); this.until = Math.max(this.until, now + FLAG_MS); }
      const e = this.h.get(t.id);
      if (e !== undefined && Math.abs(e.to - t.to) < 0.01) continue;
      const cur = e === undefined ? t.to : this.heightAt(t.id, now);
      if (this.first || e === undefined || motion !== 'full' || Math.abs(cur - t.to) < 0.01) this.h.set(t.id, { from: t.to, to: t.to, t0: 0, ms: 0, disc: t.disc, discs: t.discs });
      else moving.push({ id: t.id, from: cur, t });
    }
    this.first = false;
    const gap = staggerMs(moving.length);
    moving.forEach((m, k) => {
      const ms = growMs(m.t.to - m.from, ref);
      const t0 = now + k * gap;
      this.h.set(m.id, { from: m.from, to: m.t.to, t0, ms, disc: m.t.disc, discs: m.t.discs });
      this.until = Math.max(this.until, t0 + ms);
    });
    return moving.length;
  }

  heightAt(id: string, now: number): number {
    const e = this.h.get(id);
    if (e === undefined) return 0;
    if (now <= e.t0) return e.from;
    if (now >= e.t0 + e.ms) return e.to;
    return stackHeight(ease((now - e.t0) / e.ms), e.from, e.to, e.disc, e.discs);
  }

  /** A conquered tower's flag: 0 (down) … 1 (up). */
  flagAt(id: string, now: number): number {
    const t0 = this.flags.get(id);
    return t0 === undefined ? 1 : ease((now - t0) / FLAG_MS);
  }

  setLabs(labs: readonly M3Lab[], now: number, motion: M3Motion): void {
    for (const l of labs) {
      const a = this.labs.get(l.id);
      if (a === undefined || this.first) { this.labs.set(l.id, { broken: l.broken, seals: [], state: l.state, wallT0: 0, flagT0: 0 }); continue; }
      if (motion === 'full') {
        for (let i = a.broken; i < l.broken; i += 1) a.seals[i] = now;
        if (a.state === 'closed' && l.state !== 'closed') { a.wallT0 = now; this.until = Math.max(this.until, now + WALL_MS); }
        if (a.state !== 'mastered' && l.state === 'mastered') { a.flagT0 = now; this.until = Math.max(this.until, now + FLAG_MS); }
        if (l.broken > a.broken) this.until = Math.max(this.until, now + SEAL_MS);
      }
      a.broken = l.broken; a.state = l.state;
    }
  }
  /** A seal's light: 1 just broken, fading to 0. */
  sealGlow(id: string, i: number, now: number): number { const t0 = this.labs.get(id)?.seals[i]; return t0 === undefined ? 0 : 1 - clamp01((now - t0) / SEAL_MS); }
  /** How far the walls have fallen: 0 standing … 1 down (open and mastered labs end at 1). */
  wallsAt(id: string, now: number): number {
    const a = this.labs.get(id);
    if (a === undefined || a.state === 'closed') return 0;
    return a.wallT0 === 0 ? 1 : ease((now - a.wallT0) / WALL_MS);
  }
  /** A mastered lab's flag: 0 … 1. */
  labFlagAt(id: string, now: number): number {
    const a = this.labs.get(id);
    if (a === undefined || a.state !== 'mastered') return 0;
    return a.flagT0 === 0 ? 1 : ease((now - a.flagT0) / FLAG_MS);
  }

  setAmp(to: number, now: number, motion: M3Motion): void {
    if (Math.abs(this.amp.to - to) < 1e-6) return;
    const cur = this.ampAt(now);
    this.amp = motion === 'full' && !this.first ? { from: cur, to, t0: now } : { from: to, to, t0: 0 };
    if (this.amp.t0 > 0) this.until = Math.max(this.until, now + AMP_MS);
  }
  ampAt(now: number): number { const a = this.amp; return a.t0 === 0 ? a.to : a.from + (a.to - a.from) * ease((now - a.t0) / AMP_MS); }

  /** The figures gathering at `gather` (a new tower: they walk; reduced motion: they stand there at once). */
  setFigures(gather: string | null, figs: readonly M3Figure[], now: number, motion: M3Motion): void {
    const key = gather === null ? '' : `${gather}|${figs.map((f) => f.key).join(',')}`;
    if (key === this.gatherKey) return;
    this.gatherKey = key;
    const leaving = motion === 'full' ? this.walkers.filter((w) => w.leaving === 0).map((w) => ({ ...w, leaving: now })) : [];
    const t0 = motion === 'full' ? now : -1e9;
    this.walkers = [...leaving, ...figs.map((f) => ({ fig: f, t0, leaving: 0 }))];
    if (motion === 'full') this.until = Math.max(this.until, now + WAIT_MAX + WALK_MS, now + LEAVE_MS);
  }
  /** The figures now: each with its progress on its way (0 start … 1 at the foot) and how much it is still there (1 … 0 leaving). */
  figuresAt(now: number): { readonly fig: M3Figure; readonly u: number; readonly here: number; readonly index: number }[] {
    this.walkers = this.walkers.filter((w) => w.leaving === 0 || now - w.leaving < LEAVE_MS);
    let i = 0;
    return this.walkers.map((w) => {
      if (w.leaving > 0) { const k = clamp01((now - w.leaving) / LEAVE_MS); return { fig: w.fig, u: 1 - ease(k), here: 1 - k, index: -1 }; }
      const u = ease(clamp01((now - w.t0 - Math.min(WAIT_MAX, w.fig.delay)) / WALK_MS));
      const out = { fig: w.fig, u, here: 1, index: i };
      i += 1;
      return out;
    });
  }

  /**
   * r9 — a newly focused region is projected (`REVEAL_MS`): a scan from its centre to its reach, behind it its parts in their own
   * colours. No focus, the same focus, the first input or reduced motion: nothing runs (shown at once).
   */
  setReveal(focus: string | null, box: readonly [number, number, number, number] | null, now: number, motion: M3Motion,
    origin: { readonly x: number; readonly y: number } | null = null): void {
    if (focus === this.revealKey) return;
    const first = this.first;
    this.revealKey = focus;
    this.tintT0 = first || motion !== 'full' ? 0 : now;
    if (this.tintT0 > 0) this.until = Math.max(this.until, now + TINT_MS);
    if (focus === null || box === null) return;
    /* From the tapped point when it lies in the region's box (a click), else from the middle (keyboard, list, back). */
    const inBox = origin !== null && origin.x >= box[0] && origin.x <= box[2] && origin.y >= box[1] && origin.y <= box[3];
    const x = inBox ? origin.x : (box[0] + box[2]) / 2, y = inBox ? origin.y : (box[1] + box[3]) / 2;
    const r = Math.max(Math.hypot(box[0] - x, box[1] - y), Math.hypot(box[2] - x, box[1] - y), Math.hypot(box[0] - x, box[3] - y), Math.hypot(box[2] - x, box[3] - y));
    this.revealAnim = { x, y, r, t0: first || motion !== 'full' ? 0 : now };
    if (this.revealAnim.t0 > 0) this.until = Math.max(this.until, now + REVEAL_MS);
  }
  /**
   * 2026-12-19 (map round 4) — the learner's ownership changed (`Map3DInput.own.key`): the ground fades to it over TINT_MS like a
   * change of focus (the same palette fade). The first input, or reduced motion: at once.
   */
  setOwn(key: string, now: number, motion: M3Motion): void {
    if (key === this.ownKey) return;
    const had = this.ownKey;
    this.ownKey = key;
    if (had === null || this.first || motion !== 'full') return;
    this.tintT0 = now;
    this.until = Math.max(this.until, now + TINT_MS);
  }
  /** How far the region tints are from the previous focus to this one (0 … 1, eased; 1 = done or nothing moving). */
  tintAt(now: number): number {
    if (this.tintT0 === 0) return 1;
    const k = clamp01((now - this.tintT0) / TINT_MS);
    return k * k * (3 - 2 * k);
  }
  /** The reveal now: centre, reach and progress (0 … 1; 1 done). */
  revealAt(now: number): { readonly x: number; readonly y: number; readonly r: number; readonly k: number } {
    const a = this.revealAnim;
    return { x: a.x, y: a.y, r: a.r, k: a.t0 === 0 ? 1 : clamp01((now - a.t0) / REVEAL_MS) };
  }

  /**
   * Round 3 part B — AN ATTACK'S SHIELDS (`M3Shield`): a new key plays its answers once, SHIELD_STEP ms apart, after SHIELD_LEAD ms
   * (reduced motion or off: the end at once). `shieldAt` says per segment whether it still stands and how it flickers now.
   */
  setShields(list: readonly M3Shield[], now: number, motion: M3Motion): void {
    const key = list.map((x) => x.key).join('|');
    if (key === this.shieldKey) return;
    this.shieldKey = key;
    /* An attack under way: the answers already shown stay shown (the clock starts where the newest answer plays). */
    const prev = new Map(this.shields.map((x) => [x.tower, x.events.length] as const));
    const seen = list.length === 0 ? 0 : Math.min(...list.map((x) => Math.min(prev.get(x.tower) ?? 0, x.events.length)));
    this.shields = list;
    this.shieldT0 = motion === 'full' ? now - seen * SHIELD_STEP : 0;
    if (this.shieldT0 > 0) this.until = Math.max(this.until, now + shieldMs(list));
  }
  /** The shields now: per tower its segments (standing, flicker colour and strength), fresh breaks (the shard bursts) and whether its top ring is solid. */
  shieldAt(now: number): readonly ShieldNow[] {
    return this.shields.map((sh) => shieldState(sh, this.shieldT0 === 0 ? Infinity : now - this.shieldT0));
  }
  private shields: readonly M3Shield[] = [];
  private shieldKey = '';
  private shieldT0 = 0;

  /** Done with the first targets (later changes animate). */
  settle(): void { this.first = false; }
  busy(now: number): boolean { return now < this.until; }
}

/* -- Round 3 part B: the shield of an attack ---------------------------------------------------------------------------------- */

export const SHIELD_LEAD = 500;
export const SHIELD_STEP = 650;
export const SHARD_MS = 520;
export const FLICKER_MS = 420;

export interface ShieldNow {
  readonly tower: string;
  readonly segments: number;
  /** Per segment: standing, its flicker (none · red: a wrong answer · amber: a hint) and how strong (0 … 1). */
  readonly seg: readonly { readonly up: boolean; readonly flick: 'wrong' | 'hint' | null; readonly k: number }[];
  /** Segments broken in the last SHARD_MS: the index and the burst's progress (0 … 1). */
  readonly bursts: readonly { readonly i: number; readonly u: number }[];
  /** Every segment gone and the tower won: its top ring is solid now (and how fresh the flash is, 1 … 0). */
  readonly solid: boolean;
  readonly flash: number;
  readonly done: boolean;
}

/** How long a set of shields plays (ms). */
export const shieldMs = (list: readonly M3Shield[]): number => SHIELD_LEAD + Math.max(0, ...list.map((s) => s.events.length + (s.won ? 1 : 0))) * SHIELD_STEP + SHARD_MS;

/**
 * One shield `t` ms after its start (Infinity: the end). Right answers break the segments one by one (the last one only when the tower
 * was won — then the ring turns solid); a wrong answer flickers the next standing segment red, a hint amber; both re-form.
 */
export function shieldState(sh: M3Shield, t: number): ShieldNow {
  const n = Math.max(1, sh.segments);
  const up = Array.from({ length: n }, () => true);
  const flick: ('wrong' | 'hint' | null)[] = Array.from({ length: n }, () => null);
  const fk = Array.from({ length: n }, () => 0);
  const bursts: { i: number; u: number }[] = [];
  let broken = 0, endAt = Infinity;
  const steps: ('right' | 'wrong' | 'hint' | 'last')[] = [...sh.events];
  if (sh.won) steps.push('last');
  steps.forEach((ev, k) => {
    const at = SHIELD_LEAD + k * SHIELD_STEP;
    if (t < at) return;
    const age = t - at;
    if (ev === 'right' || ev === 'last') {
      /* Keep the last segment for the win (a right answer never breaks it unless the tower was won). */
      const room = sh.won ? n : n - 1;
      if (ev === 'last') { for (let i = broken; i < n; i += 1) { up[i] = false; if (age < SHARD_MS) bursts.push({ i, u: age / SHARD_MS }); } broken = n; endAt = at; return; }
      if (broken >= room) return;
      up[broken] = false;
      if (age < SHARD_MS) bursts.push({ i: broken, u: age / SHARD_MS });
      broken += 1;
      return;
    }
    const i = Math.min(n - 1, broken);
    if (age < FLICKER_MS && up[i]) { flick[i] = ev; fk[i] = Math.sin((age / FLICKER_MS) * Math.PI * 3) ** 2 * (1 - age / FLICKER_MS); }
  });
  const solid = sh.won && t >= endAt;
  return {
    tower: sh.tower, segments: n, seg: up.map((u, i) => ({ up: u, flick: flick[i]!, k: fk[i]! })), bursts, solid,
    flash: solid ? Math.max(0, 1 - (t - endAt) / 900) : 0, done: t >= SHIELD_LEAD + steps.length * SHIELD_STEP + SHARD_MS
  };
}

/* -- Ways on the ground -------------------------------------------------------------------------------------------------------- */

/** A polyline smoothed (Chaikin, twice) — the spline the figures walk. */
export function smoothPath(pts: readonly number[]): number[] {
  let p = [...pts];
  for (let round = 0; round < 2 && p.length >= 6; round += 1) {
    const q: number[] = [p[0]!, p[1]!];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i]!, ay = p[i + 1]!, bx = p[i + 2]!, by = p[i + 3]!;
      q.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25, ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75);
    }
    q.push(p[p.length - 2]!, p[p.length - 1]!);
    p = q;
  }
  return p;
}

/** The point at share u (0–1) of a polyline's length. */
export function alongPath(pts: readonly number[], u: number): readonly [number, number] {
  if (pts.length < 4) return [pts[0] ?? 0, pts[1] ?? 0];
  let L = 0;
  for (let i = 2; i < pts.length; i += 2) L += Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!);
  let go = clamp01(u) * L;
  for (let i = 2; i < pts.length; i += 2) {
    const d = Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!);
    if (go <= d) { const k = d === 0 ? 1 : go / d; return [pts[i - 2]! + (pts[i]! - pts[i - 2]!) * k, pts[i - 1]! + (pts[i + 1]! - pts[i - 1]!) * k]; }
    go -= d;
  }
  return [pts[pts.length - 2]!, pts[pts.length - 1]!];
}

/** Where figure `i` stands at the foot of a tower of radius r (rings, the front first; world units). */
export function footSlot(i: number, x: number, y: number, r: number, yaw = 0): readonly [number, number] {
  let first = 0, R = r + 9;
  for (let ring = 0; ring < 7; ring += 1) {
    const cap = Math.max(6, Math.floor((2 * Math.PI * R) / 10));
    if (i < first + cap) {
      const k = i - first;
      /* The front (towards the camera: south at yaw 0) first, alternating sides. */
      const a = -Math.PI / 2 - yaw + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * ((2 * Math.PI) / cap);
      return [x + Math.cos(a) * R, y + Math.sin(a) * R];
    }
    first += cap; R += 9;
  }
  return [x, y];
}

/** A figure's fill by its state (helpers bright, defenders in the warning colour): full, half (mixed), hollow (pale). */
export const figureShade = (s: HelperState): number => (s === 'full' ? 1 : s === 'half' ? 0.55 : 0.15);
