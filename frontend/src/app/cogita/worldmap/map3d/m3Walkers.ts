/**
 * Feedback 2026-12-19 (phone, point 9) — STORY WALKERS: one small person per story (four spheres like the tower walkers, a little
 * taller, in the story's colour) walks slowly to and fro along the story's way between the towers it refers to. Pure (the renderer
 * draws, Map3D picks, the check tests the same positions):
 * <code>
 *   walkersOf(routes, isTower, box, tier)   the stories' ways from their first tower to their last (the harbour or sign they start
 *                                  from left out; hub to hub between regions as the route runs) at every level and whatever is chosen
 *                                  (owner 2026-12-20), the most towers inside the view's box first, at most WALKER_MAX[tier]
 *   walkerAt(w, now, motion, clock) where it is: ping-pong along its points at WALKER_SPEED units/s (each walker its own phase); with
 *                                  reduced motion it stands at its first tower (step −1: standing)
 *   WalkClock                      2026-12-25 (owner: "in the full view of the whole island … a single person hasn't to be animated …
 *                                  calculated where they are, so that if I'm zooming in and zooming out, nothing changes") — the time
 *                                  the free walk runs on: it stands while the view shows the whole island (or a region of regions) and
 *                                  goes on from the same moment closer up; her spot is a pure function of it (no jump, no frames at rest)
 *   waits                          owner 2026-12-20 — TWO KINDS OF MEN: whoever walks can be followed (every tower his story requires is
 *                                  conquered): he has the arrow and turns orange; whose story still lacks required towers SITS beside
 *                                  his way, without an arrow and never orange — posture and stillness say it, so it can be seen from
 *                                  afar, without a mouse and without colours. A click works on both
 *   keepWalkers(prev, next, now)   a man whose story becomes ready (or is lost again) stands up (sits down) where he is: no jump
 *   talk, here                     2026-12-24 (GUARDIANS-ORDER §7) — her sign over the head instead of the story's initials: a speech
 *                                  bubble (one can talk to her now; every level) or a lock (not yet; shown inside her story's region —
 *                                  `here` — close up or by the mouse: `m3Guardians.talkShown`)
 *   legPath, doorOf                2026-12-23 (STORY) — the ground of one leg of her story: beside her way, and off it to the door of a
 *                                  laboratory that stands beside her way (her way runs through the story's towers only)
 * </code>
 */

import type { Box, M3Motion, M3Tier, Rgb } from './m3Types';
import { TALK_H, TALK_UP, type WalkerTalk } from './m3Guardians';

export interface M3Walker {
  readonly key: string;
  /** The story's id (what a tap opens). */
  readonly id: string;
  readonly colour: Rgb;
  /** World points x, y, … through the story's towers in order. */
  readonly points: readonly number[];
  /** His story still lacks required towers: how many of them are conquered (absent: ready to be followed). */
  readonly waits?: { readonly done: number; readonly total: number };
  /** Where on his to-and-fro he was (units) at this moment, when he last stood up or sat down (absent: his stable phase). */
  readonly from?: { readonly s: number; readonly t: number };
  /** 2026-12-23 (STORY, C.6) — her story runs: she stands at its scene and walks to the next one in one leg (`walkerAt`). */
  readonly lead?: WalkerLead;
  /**
   * 2026-12-24 (GUARDIANS-ORDER §7 — replaces the round badge with the story's initials): her sign over her head — a small speech
   * bubble (one can talk to her now, on every level) or a small lock (not yet: `m3Guardians.talkShown`). Absent: no sign.
   */
  readonly talk?: WalkerTalk;
  /** The view's focus lies inside her story's region: her lock shows at any distance (else only when she stands close). */
  readonly here?: boolean;
}

/**
 * 2026-12-24 — the letters of a story's badge: the first letters of its first two words ("Wrzesień 1939" → "W1"), else its first two.
 * GUARDIANS-ORDER §7: the badge is no longer drawn (the map draws `talk`); kept only while `rgView.ts` still fills `RouteMark.mark`.
 */
export function markOf(name: string): string {
  const words = name.trim().split(/[\s\-–—:,.;!?()"„”]+/u).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (words.length === 0) return '';
  /* an apostrophe stays inside its word ("Mia's circuit" → "MC") */
  const first = (w: string): string => [...w.replace(/^[^\p{L}\p{N}]+/u, '')][0] ?? '';
  const out = words.length >= 2 ? first(words[0]!) + first(words[1]!) : [...words[0]!.replace(/[^\p{L}\p{N}]/gu, '')].slice(0, 2).join('');
  return out.toLocaleUpperCase();
}

/** The sign over a person's head (GUARDIANS-ORDER §7: bubble or lock, `m3Guardians.TALK_*`): its half height (px) and how far its middle stands over the head. */
export const BADGE_R = TALK_H / 2, BADGE_UP = TALK_UP;

/**
 * 2026-12-23 (STORY, WORKBENCH-ORDER.md C.6: "She walks on, I go with her, the road passes under us") — SHE LEADS: while her story
 * runs, she no longer walks to and fro; she stands where its scene is and walks to the next scene in one leg — `from` → `to` (units
 * along her points) from `t0` over `ms`, the camera travelling the same time. Without full motion (or with `ms` 0) she stands at `to`.
 */
export interface WalkerLead {
  readonly from: number;
  readonly to: number;
  readonly t0: number;
  readonly ms: number;
  /**
   * 2026-12-23 — the ground of the leg (`legPath`): from where she stands, beside her way, and off it to a place beside her way (a
   * laboratory's door). Given, she walks this line and stands at its end; absent, `from` → `to` along her points as before.
   */
  readonly path?: readonly number[];
}

/** How finely a leg's ground follows her way (world units between two of its points). */
const LEG_STEP = 12;

/**
 * 2026-12-23 (STORY) — the ground of one leg: from `here` (where she stands now, also beside her way: no jump), beside her way from
 * `from` to `to` (as she walks to and fro), then to `off` when the place lies beside her way (a laboratory: her way runs through the
 * story's towers only) — there she stands at its door.
 */
export function legPath(points: readonly number[], here: { readonly x: number; readonly y: number }, from: number, to: number, off: { readonly x: number; readonly y: number } | null): readonly number[] {
  const L = lengthOf(points), out: number[] = [here.x, here.y];
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / LEG_STEP));
  if (L >= 1) for (let i = 1; i <= n; i += 1) { const [x, y] = wayPoint(points, Math.max(0, Math.min(L, from + ((to - from) * i) / n)), L); out.push(x, y); }
  if (off !== null) out.push(off.x, off.y);
  return out;
}

/** Where she stands beside a laboratory: at the side facing the way point `x`, `y`, `r` from its middle (null: the way already passes there). */
export function doorOf(lab: { readonly x: number; readonly y: number }, x: number, y: number, r: number): { readonly x: number; readonly y: number } | null {
  const dx = x - lab.x, dy = y - lab.y, d = Math.hypot(dx, dy);
  return d <= r ? null : { x: lab.x + (dx / d) * r, y: lab.y + (dy / d) * r };
}

/** How far along a polyline (units) the point nearest to (x, y) lies — where a tower stands on her way. */
export function alongTo(p: readonly number[], x: number, y: number): number {
  let best = Infinity, at = 0, walked = 0;
  for (let i = 2; i + 1 < p.length; i += 2) {
    const ax = p[i - 2]!, ay = p[i - 1]!, bx = p[i]!, by = p[i + 1]!, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, s = Math.sqrt(l2);
    const u = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    const d = Math.hypot(ax + u * dx - x, ay + u * dy - y);
    if (d < best) { best = d; at = walked + u * s; }
    walked += s;
  }
  return p.length >= 2 && p.length < 4 ? 0 : at;
}

/** The walkers with her lead — hers first, so a crowded view never leaves her out (`walkersShown` keeps the first ones). */
export function ledWalkers(all: readonly M3Walker[], story: string | null, lead: WalkerLead | null): readonly M3Walker[] {
  const free = (w: M3Walker): M3Walker => { if (w.lead === undefined) return w; const r: { -readonly [K in keyof M3Walker]?: M3Walker[K] } = { ...w }; delete r.lead; return r as M3Walker; };
  const plain = all.some((w) => w.lead !== undefined) ? all.map(free) : all;
  if (story === null || lead === null) return plain;
  const i = plain.findIndex((w) => w.id === story);
  if (i < 0) return plain;
  return [{ ...plain[i]!, lead }, ...plain.slice(0, i), ...plain.slice(i + 1)];
}

/** How far a leg has come at `now` (0 … 1, eased), and whether she still walks. */
export function legShare(lead: WalkerLead, now: number, motion: M3Motion): { readonly k: number; readonly walking: boolean } {
  if (motion !== 'full' || lead.ms <= 0 || now >= lead.t0 + lead.ms) return { k: 1, walking: false };
  const u = Math.max(0, Math.min(1, (now - lead.t0) / lead.ms));
  return { k: u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2, walking: u < 1 };
}

/** The step phase of a sitting person (`figure.personSpheres`; −1: standing), and his height sitting (share of standing). */
export const SITS = -2, SIT_H = 0.75;

/** World units per second (a tower spacing of ~120 in about 17 s). */
export const WALKER_SPEED = 7;
/*
  Owner 2026-12-20 (second word on the size): a story walker is as high as the trees (drawn 17 … 30 high); zooming out he grows to keep
  WALKER_PX on the screen, at most to twice the trees' height (WALKER_H_MAX). What makes him easy to hit is the reach, not his size. It goes BESIDE its way (WALKER_SIDE > a tower's radius), so it passes the towers instead of walking through them.
*/
export const WALKER_H = 24, WALKER_H_MAX = 48;
export const WALKER_PX: Readonly<Record<M3Tier, number>> = { phone: 24, desktop: 20 };
/** A walker's height (world units) where one screen pixel is `unitsPerPx` world units. */
export const walkerHeight = (unitsPerPx: number, tier: M3Tier): number => Math.max(WALKER_H, Math.min(WALKER_H_MAX, WALKER_PX[tier] * unitsPerPx));
export const WALKER_SIDE = 44;
/** The pointer's reach round the walker's body and arrow (px) — beyond WALKER_CLOSE a tower right under the pointer wins — and how near it must come for the arrow (touch has no hover: always shown). */
export const WALKER_REACH = { touch: 44, mouse: 36 } as const;
export const WALKER_CLOSE = { touch: 20, mouse: 12 } as const;
export const ARROW_NEAR = 130;
/** The distance (px) of a screen point from a walker's body, the line from its feet to its head. */
export function walkerPxDistance(foot: { readonly x: number; readonly y: number }, head: { readonly x: number; readonly y: number }, x: number, y: number): number {
  const dx = head.x - foot.x, dy = head.y - foot.y, l2 = dx * dx + dy * dy;
  const u = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((x - foot.x) * dx + (y - foot.y) * dy) / l2));
  return Math.hypot(x - foot.x - u * dx, y - foot.y - u * dy);
}
/** How strongly the arrow shows (0 … 1) at this distance of the pointer (null: no mouse on the map). */
export const arrowAt = (d: number | null, touch: boolean): number => (touch ? 1 : d === null ? 0 : Math.max(0, Math.min(1, (ARROW_NEAR - d) / 40)));
/** 2026-12-20 (owner): the story man is grey; when the mouse comes near he blinks orange shortly (WALKER_BLINKS times, then grey again);
    with the mouse over him (what a click would open) he is orange all the time. Without motion he does not blink.
    2026-12-24 (GUARDIANS-ORDER §1.6 / §6: light small and warm, nothing that draws attention to itself): one slow soft swell instead of
    two quick blinks, in the warm orange of one's own frontier (#D26C36) instead of a loud signal orange. */
export const WALKER_GREY = [132, 136, 142] as const;
export const WALKER_ORANGE = [210, 108, 54] as const;
export const WALKER_BLINK_MS = 800, WALKER_BLINKS = 1;
/** A waiting man never turns orange (orange: he can be followed); with the mouse over him he is only lighter — a click tells what is missing. */
export const WALKER_LIGHT = [214, 217, 222] as const;
/** `nearMs`: how long the mouse has been near (null: it is not). */
export function walkerColour(over: boolean, nearMs: number | null, motion: M3Motion, waits = false): Rgb {
  if (waits) return over ? WALKER_LIGHT : WALKER_GREY;
  const blink = nearMs !== null && motion === 'full' && nearMs < WALKER_BLINK_MS * WALKER_BLINKS;
  const k = over ? 1 : blink ? 0.5 - 0.5 * Math.cos((nearMs / WALKER_BLINK_MS) * 2 * Math.PI) : 0;
  return [0, 1, 2].map((i) => Math.round(WALKER_GREY[i]! + (WALKER_ORANGE[i]! - WALKER_GREY[i]!) * k)) as unknown as Rgb;
}
/** One step of the feet (world units walked per step cycle). */
export const WALKER_STRIDE = 14;
/** 2026-12-27 — the person is her story's one sign on the map (no gate any more): more of them than before (was 5 and 8). */
export const WALKER_MAX: Readonly<Record<M3Tier, number>> = { phone: 12, desktop: 20 };

const inBox = (b: Box, x: number, y: number): boolean => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

/** The walkers of a view (see above). `routes`: the layer's story routes (first point: where the story starts, then its towers). */
export function walkersOf(routes: readonly { readonly id: string; readonly kind: string; readonly colour: Rgb; readonly points: readonly number[]; readonly waits?: M3Walker['waits']; readonly talk?: WalkerTalk }[], isTower: (x: number, y: number) => boolean, box: Box | null, tier: M3Tier,
  here: (id: string) => boolean = () => false): M3Walker[] {
  const cands: { w: M3Walker; inside: number }[] = [];
  for (const r of routes) {
    if (r.kind !== 'story') continue;
    let first = -1, last = -1;
    for (let i = 0; i + 1 < r.points.length; i += 2) if (isTower(r.points[i]!, r.points[i + 1]!)) { if (first < 0) first = i; last = i; }
    if (r.points.length < 2) continue;
    /* 2026-12-27 — every story has its person: with one tower she stands beside it; with none where her story begins (its place at the
       centre: `walkerAt` puts who does not walk WALKER_SIDE beside her point). */
    const pts = first < 0 ? [r.points[0]! - WALKER_SIDE, r.points[1]!] : r.points.slice(first, last + 2);
    let inside = 0;
    for (let i = 0; i + 1 < pts.length; i += 2) if (isTower(pts[i]!, pts[i + 1]!) && (box === null || inBox(box, pts[i]!, pts[i + 1]!))) inside += 1;
    cands.push({ w: { key: `walker:${r.id}`, id: r.id, colour: r.colour, points: pts, ...(r.waits === undefined ? {} : { waits: r.waits }), ...(r.talk === undefined ? {} : { talk: r.talk, ...(r.talk === 'lock' && here(r.id) ? { here: true } : {}) }) }, inside });
  }
  /* Those with towers in view first, among them the ready ones (the places are few: a story to follow is never crowded out). */
  const rank = (c: { w: M3Walker; inside: number }): number => (c.inside === 0 ? 2 : 0) + (c.w.waits === undefined ? 0 : 1);
  cands.sort((a, b) => rank(a) - rank(b) || b.inside - a.inside || (a.w.id < b.w.id ? -1 : 1));
  return cands.slice(0, WALKER_MAX[tier]).map((c) => c.w);
}

/** The walkers a device draws (the phone fewer). */
export const walkersShown = (all: readonly M3Walker[] | undefined, tier: M3Tier): readonly M3Walker[] => (all ?? []).slice(0, WALKER_MAX[tier]);

/** A stable phase (0 … 1) per key: the walkers do not move in step. */
function phaseOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10007) / 10007;
}

/** The polyline's length. */
export function lengthOf(p: readonly number[]): number {
  let L = 0;
  for (let i = 2; i + 1 < p.length; i += 2) L += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  return L;
}

/** A point `d` units along the polyline, and the direction there. */
function along(p: readonly number[], d: number): { x: number; y: number; dx: number; dy: number } {
  let rest = Math.max(0, d);
  for (let i = 2; i + 1 < p.length; i += 2) {
    const ax = p[i - 2]!, ay = p[i - 1]!, bx = p[i]!, by = p[i + 1]!, s = Math.hypot(bx - ax, by - ay);
    if (rest <= s || i + 2 >= p.length) { const k = s < 1e-9 ? 0 : Math.min(1, rest / s); return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, dx: bx - ax, dy: by - ay }; }
    rest -= s;
  }
  return { x: p[0]!, y: p[1]!, dx: 0, dy: 1 };
}

/** How far before a corner he begins to turn (world units). */
const CORNER = 45;

/** Beside the way: to its right (seen from start to end), the direction averaged a little so it rounds the corners. */
function beside(p: readonly number[], d: number, L: number): readonly [number, number] {
  /* The chord over the next and the last steps: it turns evenly at a corner (no jump from one side to the other). */
  const u = along(p, Math.max(0, d - CORNER)), v = along(p, Math.min(L, d + CORNER)), nx = v.y - u.y, ny = -(v.x - u.x);
  const l = Math.hypot(nx, ny);
  if (l < 1e-6) { const a = along(p, d), k = Math.hypot(a.dx, a.dy) || 1; return [(a.dy / k) * WALKER_SIDE, (-a.dx / k) * WALKER_SIDE]; }
  return [(nx / l) * WALKER_SIDE, (ny / l) * WALKER_SIDE];
}

/** Round every tower and hub of the way: at least WALKER_SIDE from its middle (twice: two may stand close). */
function clearOf(p: readonly number[], x: number, y: number): readonly [number, number] {
  for (let n = 0; n < 3; n += 1) for (let i = 0; i + 1 < p.length; i += 2) {
    const dx = x - p[i]!, dy = y - p[i + 1]!, d = Math.hypot(dx, dy);
    if (d < WALKER_SIDE && d > 1e-6) { x = p[i]! + (dx / d) * WALKER_SIDE; y = p[i + 1]! + (dy / d) * WALKER_SIDE; }
  }
  return [x, y];
}

/** The ground point `d` units along a way of towers: beside it, round every tower (story walkers and the helpers of a chosen tower). */
export function wayPoint(points: readonly number[], d: number, L: number): readonly [number, number] {
  const a = along(points, d), b = beside(points, d, L);
  return clearOf(points, a.x + b[0], a.y + b[1]);
}

/**
 * 2026-12-25 — THE PEOPLE'S CLOCK (see the head): `at(now)` is the time of the free walk — performance.now() minus every while it
 * stood; `hold(still, now)` stops it (the view shows the whole island) or lets it run on from where it stood. A lead (her story's
 * leg) runs on the real clock: a change the learner caused still plays.
 */
export class WalkClock {
  private off = 0;
  private since: number | null = null;
  /** The free walk's time at `now` (stands while held). */
  at(now: number): number { return (this.since ?? now) - this.off; }
  /** Whether the free walk stands now. */
  get still(): boolean { return this.since !== null; }
  /** Stands (`still`) or runs on; true when it changed. */
  hold(still: boolean, now: number): boolean {
    if (still === (this.since !== null)) return false;
    if (still) this.since = now; else { this.off += now - this.since!; this.since = null; }
    return true;
  }
}

/** How far he is on his to-and-fro (units; a sitting man stays where he is). `now`: the free walk's time (`WalkClock.at`). */
const gone = (w: M3Walker, now: number, L: number): number =>
  (w.from?.s ?? phaseOf(w.key) * 2 * L) + (w.waits !== undefined ? 0 : ((now - (w.from?.t ?? 0)) / 1000) * WALKER_SPEED);

/** The next view's walkers: who changes between walking and sitting does so where he is now (`now`: the free walk's time, `WalkClock.at`). */
export function keepWalkers(prev: readonly M3Walker[] | undefined, next: readonly M3Walker[], now: number): readonly M3Walker[] {
  if (prev === undefined || prev.length === 0) return next;
  const was = new Map(prev.map((w) => [w.key, w] as const));
  return next.map((w) => {
    const p = was.get(w.key), L = lengthOf(w.points);
    if (p === undefined || L < 1 || Math.abs(lengthOf(p.points) - L) > 1) return w;
    if ((p.waits === undefined) === (w.waits === undefined)) return p.from === undefined ? w : { ...w, from: p.from };
    return { ...w, from: { s: gone(p, now, L) % (2 * L), t: now } };
  });
}

/** Where a walker is now: ground point, facing (yaw, clockwise from north), the feet's step phase (−1: standing, SITS: sitting). */
export function walkerAt(w: M3Walker, now: number, motion: M3Motion, clock?: WalkClock): { readonly x: number; readonly y: number; readonly yaw: number; readonly step: number } {
  const L = lengthOf(w.points);
  const P = w.lead?.path;
  if (w.lead !== undefined && P !== undefined && P.length >= 4) {
    /* 2026-12-23 (STORY) — the leg's own ground (`legPath`): she walks it and stands at its end, facing where she went. */
    const { k, walking } = legShare(w.lead, now, motion);
    const s = lengthOf(P) * k, a = along(P, s);
    return { x: a.x, y: a.y, yaw: Math.atan2(a.dx, a.dy), step: walking ? (s / WALKER_STRIDE) % 1 : -1 };
  }
  if (w.lead !== undefined && L >= 1) {
    /* 2026-12-23 (STORY) — she leads her story: at its scene, or on the leg to the next one (facing the way she goes). */
    const { k, walking } = legShare(w.lead, now, motion);
    const d = Math.max(0, Math.min(L, w.lead.from + (w.lead.to - w.lead.from) * k));
    const a = along(w.points, d), dir = w.lead.to >= w.lead.from ? 1 : -1;
    const [x, y] = wayPoint(w.points, d, L);
    return { x, y, yaw: Math.atan2(a.dx * dir, a.dy * dir), step: walking ? (d / WALKER_STRIDE) % 1 : -1 };
  }
  if (motion !== 'full' || L < 1) { const b = beside(w.points, 0, L); return { x: w.points[0]! + b[0], y: w.points[1]! + b[1], yaw: 0, step: w.waits !== undefined ? SITS : -1 }; }
  /* 2026-12-25: the free walk on the people's clock — held (the whole island in view) she stands where it stopped, feet together. */
  const s = ((gone(w, clock === undefined ? now : clock.at(now), L) % (2 * L)) + 2 * L) % (2 * L);
  const back = s > L, d = back ? 2 * L - s : s;
  const a = along(w.points, d);
  const dx = back ? -a.dx : a.dx, dy = back ? -a.dy : a.dy;
  const [x, y] = wayPoint(w.points, d, L);
  return { x, y, yaw: Math.atan2(dx, dy), step: w.waits !== undefined ? SITS : clock?.still === true ? -1 : (s / WALKER_STRIDE) % 1 };
}

/** The open card of a story walker: whose it is and the element the map moves. */
export interface WalkerCardAt { readonly id: string; readonly el: { readonly current: HTMLElement | null } }

/** Px between the head and the card: the badge and the arrow over it (24 px high, 3 px of bob) stay visible under it. */
export const WALKER_CARD_GAP = 38 + 2 * BADGE_R;

/** Left and top of the card: centred over the head, under the feet when there is no room above, always inside the free part. */
export function cardOverWalker(foot: { readonly x: number; readonly y: number }, head: { readonly x: number; readonly y: number }, w: number, h: number,
  v: { readonly w: number; readonly h: number }, ins: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }): readonly [number, number] {
  const keep = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
  const top = ins.top + 4, low = v.h - ins.bottom - 4 - h, above = head.y - WALKER_CARD_GAP - h;
  const y = above < top && foot.y + 10 <= low && foot.y >= top ? foot.y + 10 : above;
  return [keep(head.x - w / 2, ins.left + 4, Math.max(ins.left + 4, v.w - ins.right - 4 - w)), keep(y, top, Math.max(top, low))];
}
