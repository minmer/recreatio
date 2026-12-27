/**
 * 2026-12-25 (owner: "try to combine them so that there is not a huge mass of them … these three paths are next to each other, then
 * combine them … easier to understand that these paths aren't everywhere") — TRAILS: the island's paths as real footpaths. Pure, no DOM,
 * computed ONCE per island (`rgIsland.buildIsland`, cached with the island by its hash) and drawn by both pictures alike.
 * <code>
 *   input     every routed track of the classic geometry (one per pair of places: the flows' lanes — all lines of one pair on ONE
 *             path —, Start's and the laboratories' roads) and the harbours' roads, each from place a to place b, clear of towers
 *   order     the longest path first (it lays the first trail), ties by index: the same island, the same trails
 *   ride      a later path RIDES a trail laid before it where it runs beside it: within SNAP world units, at most ANGLE° from its
 *             direction; once riding it keeps to it up to LEAVE (no flicker); a ride shorter than MIN_RIDE is no ride (paths that
 *             only cross or touch keep their own lines); a gap shorter than MIN_GAP between two rides of one trail is closed
 *   fan       paths that leave ONE place (a tower, a hub, Start) in nearly the same direction go out as one trunk: near that place
 *             the reach grows with the distance (SNAP + FAN_SLOPE × distance, at most FAN_MAX, for FAN_LEN, never beyond 45 % of
 *             the path) — the branches part one after another, as footpaths do
 *   ends      a path keeps its own line near its ends (PIN) unless the trail leaves the same place; a trail's end at a tower is
 *             never ridden by a path that does not go there (no path seems to touch a tower it passes)
 *   fork      where a path leaves a trunk (or joins it) it bends off smoothly (a Y): its own line drawn towards the trunk, fully at
 *             the fork, not at all BLEND further on (longer where it parts further) — no kink, no step. Every bent stretch is
 *             checked against the towers (full radius + CLEAR); a fork that would touch one is given up (the path keeps its line)
 *   strands   every stretch of ground is laid once: a trail is cut where a path joins or leaves it; each piece ("strand") knows the
 *             paths it carries. The 3D picture draws every strand once (a shared trunk never darkens by overlapping see-through
 *             ribbons); the 2D picture draws each path along `drawn` — on a trunk exactly the strand's points, so strokes coincide
 * </code>
 * Why not pull the paths together (force-directed bundling)? It drags lines across towers. Here a path only ever takes over a trail
 * that already lies beside it — a line the track router laid clear of every tower — and its bends are checked.
 */

/** One path of the input: its points (x, y, …) from place `a` to place `b`. */
export interface TrailIn {
  readonly points: readonly number[];
  readonly a: string;
  readonly b: string;
}

/** A round thing paths keep clear of (a tower, Start): id, centre, full radius. */
export interface TrailObstacle { readonly id: string; readonly x: number; readonly y: number; readonly r: number }

/** A piece of ground laid once: its points and the paths it carries (indices into the input, ascending). */
export interface Strand {
  readonly points: readonly number[];
  readonly members: readonly number[];
}

export interface Trails {
  readonly strands: readonly Strand[];
  /** Per path: its line as drawn, from a to b — on a shared stretch exactly the strand's points. */
  readonly drawn: readonly (readonly number[])[];
  /** Per path: its strands in order from a to b. */
  readonly route: readonly (readonly number[])[];
  /** Per path: the indices of the points of `drawn` where one strand meets the next (a far view simplifies each strand alone, `wmLod`). */
  readonly breaks: readonly (readonly number[])[];
  /** How long the bundling took (ms) and how many forks were given up for a tower. */
  readonly ms: number;
  readonly givenUp: number;
}

/**
 * The numbers of the bundling (world units; a tower's full radius is about 28, the track grid 7). 2026-12-27 (the owner: "a greater margin,
 * how near 2 paths has to be connected into 1 path. So more paths should be joined together") — about twice as far as before (snap 22,
 * leave 28, 32°, fan 46 / 170), with longer rides and softer forks, so that the wider reach makes no zigzag.
 */
export const TRAIL = {
  /** A path starts riding a trail this close beside it … */
  snap: 46,
  /** … and keeps riding it while it stays this close. */
  leave: 64,
  /** At most this many degrees between the path and the trail. */
  angle: 38,
  /** A ride shorter than this (along the trail) is no ride. */
  minRide: 110,
  /** A gap shorter than this between two rides of the same trail is closed. */
  minGap: 140,
  /** Near its ends a path keeps its own line (unless the trail leaves the same place); a trail's end at a tower likewise. */
  pin: 24,
  /** Leaving one place: the reach grows by this much per unit of distance, up to FAN_MAX, for FAN_LEN. */
  fanSlope: 0.4,
  fanMax: 86,
  fanLen: 300,
  /** A fork bends off over at least this length, BLEND_K × how far it parts, at most BLEND_MAX (shorter where the piece is short). */
  blend: 80,
  blendK: 3,
  blendMax: 190,
  /** Over from one trail to another beside it: this many times as long as it is wide (never straight across). */
  ease: 1.8,
  /** A bent stretch keeps this far outside a tower's full radius. */
  clear: 6,
  /** The work allowed (segment tests): a very large world bundles its longest paths, the rest keep their own lines (deterministic). */
  budget: 6e6
} as const;

const COS = Math.cos((TRAIL.angle * Math.PI) / 180);
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** A trail laid on the ground: its points, cumulative length, the path that laid it, the places at its two ends (null: a fork). */
interface Owner { readonly x: Float64Array; readonly y: Float64Array; readonly s: Float64Array; readonly path: number; readonly len: number; readonly head: string | null; readonly tail: string | null }
/** Where a point of a path lies on a trail. */
interface Hit { readonly owner: number; readonly s: number; readonly d: number }
/** A path's run: on trail `owner` from `s0` to `s1` (a ride), or its own points `i0`…`i1` (owner −1). */
interface Run { owner: number; i0: number; i1: number; s0: number; s1: number }
/** A ride recorded on a trail (the stretch [lo, hi] carries path `path`). */
interface Ride { readonly path: number; readonly lo: number; readonly hi: number }
/** A piece of a path: a trail from `s0` to `s1` (s1 < s0: against its direction). */
interface Piece { readonly owner: number; readonly s0: number; readonly s1: number }

function clean(p: readonly number[]): { x: number[]; y: number[] } {
  const x: number[] = [], y: number[] = [];
  for (let i = 0; i + 1 < p.length; i += 2) {
    const px = p[i]!, py = p[i + 1]!;
    if (x.length > 0 && Math.abs(px - x[x.length - 1]!) + Math.abs(py - y[y.length - 1]!) < 1e-6) continue;
    x.push(px); y.push(py);
  }
  return { x, y };
}

function ownerOf(x: readonly number[], y: readonly number[], path: number, head: string | null, tail: string | null): Owner {
  const n = x.length, s = new Float64Array(n);
  for (let i = 1; i < n; i += 1) s[i] = s[i - 1]! + Math.hypot(x[i]! - x[i - 1]!, y[i]! - y[i - 1]!);
  return { x: Float64Array.from(x), y: Float64Array.from(y), s, path, len: n > 0 ? s[n - 1]! : 0, head, tail };
}

/** The point of a trail at length `s` (clamped). */
function at(o: Owner, s: number): [number, number] {
  const n = o.x.length;
  if (n === 1 || s <= 0) return [o.x[0]!, o.y[0]!];
  if (s >= o.len) return [o.x[n - 1]!, o.y[n - 1]!];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (o.s[m]! <= s) lo = m; else hi = m; }
  const seg = o.s[hi]! - o.s[lo]!, k = seg <= 0 ? 0 : (s - o.s[lo]!) / seg;
  return [o.x[lo]! + (o.x[hi]! - o.x[lo]!) * k, o.y[lo]! + (o.y[hi]! - o.y[lo]!) * k];
}

/** The trail's points from length `a` to `b` (a < b), the two ends interpolated. */
function sub(o: Owner, a: number, b: number): number[] {
  const out: number[] = [];
  const [ax, ay] = at(o, a);
  out.push(ax, ay);
  for (let i = 0; i < o.x.length; i += 1) {
    const s = o.s[i]!;
    if (s > a + 1e-6 && s < b - 1e-6) out.push(o.x[i]!, o.y[i]!);
  }
  const [bx, by] = at(o, b);
  if (out.length === 2 || Math.abs(bx - out[out.length - 2]!) + Math.abs(by - out[out.length - 1]!) > 1e-6) out.push(bx, by);
  return out;
}

/** The nearest point of trail `o` on its segments `i0`…`i1 − 1` to (px, py): distance, length along it, the segment's direction. */
function nearest(o: Owner, px: number, py: number, i0: number, i1: number): { d: number; s: number; dx: number; dy: number; end: boolean } | null {
  let best: { d: number; s: number; dx: number; dy: number; end: boolean } | null = null;
  for (let i = Math.max(0, i0); i < Math.min(o.x.length - 1, i1); i += 1) {
    const ax = o.x[i]!, ay = o.y[i]!, bx = o.x[i + 1]!, by = o.y[i + 1]!;
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    if (l2 <= 1e-12) continue;
    const k = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
    const d = Math.hypot(px - (ax + vx * k), py - (ay + vy * k));
    if (best === null || d < best.d) {
      const l = Math.sqrt(l2);
      best = { d, s: o.s[i]! + l * k, dx: vx / l, dy: vy / l, end: (i === 0 && k <= 0) || (i === o.x.length - 2 && k >= 1) };
    }
  }
  return best;
}

/** The segment index that holds length `s`. */
function segAt(o: Owner, s: number): number {
  let lo = 0, hi = o.x.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (o.s[m]! <= s) lo = m; else hi = m; }
  return lo;
}

const ck = (gx: number, gy: number): number => (gx + 32768) * 65536 + (gy + 32768);

/** Strands that end closer than this to each other meet (far less than a way is wide). */
const JOIN = 0.5;

export function trailsOf(paths: readonly TrailIn[], obstacles: readonly TrailObstacle[] = []): Trails {
  const t0 = now();
  const n = paths.length;
  let givenUp = 0, work = 0;
  const pts = paths.map((p) => clean(p.points));
  const lenOf = pts.map(({ x, y }) => { let L = 0; for (let i = 1; i < x.length; i += 1) L += Math.hypot(x[i]! - x[i - 1]!, y[i]! - y[i - 1]!); return L; });
  const order = [...paths.keys()].sort((a, b) => lenOf[b]! - lenOf[a]! || a - b);

  /* The towers' grid (the bent stretches are checked against it). */
  const OC = 96;
  const ogrid = new Map<number, TrailObstacle[]>();
  for (const o of obstacles) {
    const r = o.r + TRAIL.clear;
    for (let gx = Math.floor((o.x - r) / OC); gx <= Math.floor((o.x + r) / OC); gx += 1) for (let gy = Math.floor((o.y - r) / OC); gy <= Math.floor((o.y + r) / OC); gy += 1) {
      const k = ck(gx, gy), l = ogrid.get(k); if (l === undefined) ogrid.set(k, [o]); else l.push(o);
    }
  }
  /** Does a point stand inside a tower other than the path's own two ends? */
  const blocked = (px: number, py: number, a: string, b: string): boolean => {
    for (const o of ogrid.get(ck(Math.floor(px / OC), Math.floor(py / OC))) ?? []) if (o.id !== a && o.id !== b && Math.hypot(px - o.x, py - o.y) < o.r + TRAIL.clear) return true;
    return false;
  };

  const owners: Owner[] = [];
  const rides: Ride[][] = [];
  const pieces: Piece[][] = paths.map(() => []);
  /* The grid of trail segments: cell → (owner, segment), packed as owner × 2^20 + segment. */
  const CELL = TRAIL.fanMax + 6;
  const grid = new Map<number, number[]>();
  const register = (j: number) => {
    const o = owners[j]!;
    for (let i = 0; i + 1 < o.x.length; i += 1) {
      const x0 = Math.floor(Math.min(o.x[i]!, o.x[i + 1]!) / CELL), x1 = Math.floor(Math.max(o.x[i]!, o.x[i + 1]!) / CELL);
      const y0 = Math.floor(Math.min(o.y[i]!, o.y[i + 1]!) / CELL), y1 = Math.floor(Math.max(o.y[i]!, o.y[i + 1]!) / CELL);
      for (let gx = x0; gx <= x1; gx += 1) for (let gy = y0; gy <= y1; gy += 1) {
        const k = ck(gx, gy), l = grid.get(k), v = j * 1048576 + i;
        if (l === undefined) grid.set(k, [v]); else l.push(v);
      }
    }
  };
  const lay = (x: readonly number[], y: readonly number[], path: number, head: string | null, tail: string | null): number => {
    owners.push(ownerOf(x, y, path, head, tail));
    rides.push([]);
    register(owners.length - 1);
    return owners.length - 1;
  };
  /* Which places a trail's path ends at (two paths may leave a place together). */
  const endsAt = (j: number, place: string): boolean => { const p = paths[owners[j]!.path]!; return p.a === place || p.b === place; };

  for (const k of order) {
    const { x, y } = pts[k]!;
    const m = x.length;
    const A = paths[k]!.a, B = paths[k]!.b;
    if (m < 2) { const px = x[0] ?? 0, py = y[0] ?? 0; pieces[k] = [{ owner: lay([px, px], [py, py], k, A, B), s0: 0, s1: 0 }]; continue; }
    /* Along the path: how far from its start. */
    const u = new Float64Array(m);
    for (let i = 1; i < m; i += 1) u[i] = u[i - 1]! + Math.hypot(x[i]! - x[i - 1]!, y[i]! - y[i - 1]!);
    const L = u[m - 1]!;
    const fanLen = Math.min(TRAIL.fanLen, L * 0.45);

    /** The trail a point runs beside: the one it rides already (up to its reach + 5), else the nearest within its reach. */
    const hitAt = (i: number, prev: number): Hit | null => {
      const px = x[i]!, py = y[i]!;
      const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1);
      const tl = Math.hypot(x[b]! - x[a]!, y[b]! - y[a]!) || 1, tx = (x[b]! - x[a]!) / tl, ty = (y[b]! - y[a]!) / tl;
      const ua = u[i]!, ub = L - u[i]!;
      let keep: Hit | null = null, best: Hit | null = null;
      const gx = Math.floor(px / CELL), gy = Math.floor(py / CELL);
      /* A segment met in two cells is measured twice — the same answer, no harm (cheaper than remembering it). */
      for (let ix = gx - 1; ix <= gx + 1; ix += 1) for (let iy = gy - 1; iy <= gy + 1; iy += 1) {
        for (const v of grid.get(ck(ix, iy)) ?? []) {
          const j = Math.floor(v / 1048576), seg = v - j * 1048576, o = owners[j]!;
          work += 1;
          const r = nearest(o, px, py, seg, seg + 1);
          if (r === null || r.end || Math.abs(r.dx * tx + r.dy * ty) < COS) continue;
          /* A trail's end at a place this path does not go to is not ridden. */
          if ((o.head !== null && r.s < TRAIL.pin && o.head !== A && o.head !== B) || (o.tail !== null && o.len - r.s < TRAIL.pin && o.tail !== A && o.tail !== B)) continue;
          /* Near its own ends only a trail that leaves the same place; leaving that place together the reach grows (the fan). */
          let reach: number = TRAIL.snap;
          if (ua < fanLen && (o.head === A || o.tail === A)) reach = Math.max(reach, Math.min(TRAIL.fanMax, TRAIL.snap + TRAIL.fanSlope * ua));
          if (ub < fanLen && (o.head === B || o.tail === B)) reach = Math.max(reach, Math.min(TRAIL.fanMax, TRAIL.snap + TRAIL.fanSlope * ub));
          if ((ua < TRAIL.pin && !endsAt(j, A)) || (ub < TRAIL.pin && !endsAt(j, B))) continue;
          if (j === prev && r.d <= Math.max(TRAIL.leave, reach + 5) && (keep === null || r.d < keep.d)) keep = { owner: j, s: r.s, d: r.d };
          if (r.d <= reach && (best === null || r.d < best.d - 1e-9 || (Math.abs(r.d - best.d) <= 1e-9 && j < best.owner))) best = { owner: j, s: r.s, d: r.d };
        }
      }
      return keep ?? best;
    };

    /* 1. Every point: the trail it runs beside (if any). */
    const hit: (Hit | null)[] = new Array<Hit | null>(m).fill(null);
    /* A path's two ends stay its own (a trail beside its place never takes the place itself: the line still reaches its tower). */
    if (owners.length > 0 && work < TRAIL.budget) { let prev = -1; for (let i = 0; i < m; i += 1) { let h = hitAt(i, prev); if (h !== null && (i === 0 || i === m - 1) && h.d > 0.5) h = null; hit[i] = h; prev = h === null ? -1 : h.owner; } }
    /* 2. Runs: own points, or rides along one trail in one direction. */
    const runsOf = (): Run[] => {
      const out: Run[] = [];
      for (let i = 0; i < m; i += 1) {
        const h = hit[i];
        const last = out[out.length - 1];
        if (h === null) {
          if (last !== undefined && last.owner < 0) last.i1 = i; else out.push({ owner: -1, i0: i, i1: i, s0: 0, s1: 0 });
          continue;
        }
        if (last !== undefined && last.owner === h.owner) {
          const dir = Math.sign(last.s1 - last.s0), step = h.s - last.s1;
          if (dir === 0 || Math.sign(step) === dir || Math.abs(step) < 0.5) { last.i1 = i; last.s1 = h.s; continue; }
        }
        out.push({ owner: h.owner, i0: i, i1: i, s0: h.s, s1: h.s });
      }
      return out;
    };
    /* 3. A ride too short is no ride; a gap too short between two rides of one trail is closed. */
    const tidy = (): Run[] => {
      let runs = runsOf();
      for (let pass = 0; pass < 2; pass += 1) {
        for (const r of runs) if (r.owner >= 0 && Math.abs(r.s1 - r.s0) < TRAIL.minRide) for (let i = r.i0; i <= r.i1; i += 1) hit[i] = null;
        runs = runsOf();
        for (let q = 1; q + 1 < runs.length; q += 1) {
          const a = runs[q - 1]!, g = runs[q]!, b = runs[q + 1]!;
          if (g.owner >= 0 || a.owner < 0 || a.owner !== b.owner) continue;
          const da = Math.sign(a.s1 - a.s0), db = Math.sign(b.s1 - b.s0), dj = Math.sign(b.s0 - a.s1);
          if ((da !== 0 && db !== 0 && da !== db) || (da !== 0 && dj !== 0 && dj !== da)) continue;
          if (u[g.i1]! - u[g.i0]! > TRAIL.minGap || Math.abs(b.s0 - a.s1) > TRAIL.minGap * 1.5) continue;
          /* The gap rides along too: its points spread evenly between the two rides. */
          const span = g.i1 - g.i0 + 2;
          for (let i = g.i0; i <= g.i1; i += 1) hit[i] = { owner: a.owner, s: a.s1 + ((b.s0 - a.s1) * (i - g.i0 + 1)) / span, d: 0 };
        }
        runs = runsOf();
      }
      return runs;
    };
    /* 4. The own runs bent smoothly onto the trails at their forks — checked against the towers; a fork that touches one is given up. */
    type Own = { readonly x: number[]; readonly y: number[]; readonly head: string | null; readonly tail: string | null };
    const bend = (runs: readonly Run[]): { readonly own: (Own | null)[]; readonly bad: number } => {
      const own: (Own | null)[] = [];
      for (let q = 0; q < runs.length; q += 1) {
        const r = runs[q]!;
        if (r.owner >= 0) { own.push(null); continue; }
        const before = q > 0 ? runs[q - 1]! : null, after = q + 1 < runs.length ? runs[q + 1]! : null;
        const jA = before === null ? null : at(owners[before.owner]!, before.s1), jB = after === null ? null : at(owners[after.owner]!, after.s0);
        const i0 = r.i0, i1 = r.i1;
        const offA = jA === null ? 0 : Math.hypot(x[i0]! - jA[0], y[i0]! - jA[1]), offB = jB === null ? 0 : Math.hypot(x[i1]! - jB[0], y[i1]! - jB[1]);
        /* The own piece's length (fork to fork) and the bend at each fork. */
        const ua = jA === null ? u[i0]! : u[i0]! - offA, ub = jB === null ? u[i1]! : u[i1]! + offB;
        const len = Math.max(1e-6, ub - ua), both = jA !== null && jB !== null;
        const want = (off: number) => Math.min(TRAIL.blendMax, Math.max(TRAIL.blend, TRAIL.blendK * off));
        const bA = jA === null ? 0 : Math.min(want(offA), len * (both ? 0.5 : 0.9)), bB = jB === null ? 0 : Math.min(want(offB), len * (both ? 0.5 : 0.9));
        /* Where a point is drawn towards: its nearest point on the trail of that fork (searched near the fork only). */
        const towards = (run: Run, sJ: number, px: number, py: number): [number, number] => {
          const o = owners[run.owner]!, reach = TRAIL.blendMax + 2 * TRAIL.fanMax;
          const r2 = nearest(o, px, py, segAt(o, sJ - reach), segAt(o, sJ + reach) + 1);
          return r2 === null ? at(o, sJ) : at(o, r2.s);
        };
        const ox: number[] = [], oy: number[] = [];
        let bad = 0;
        if (jA !== null) { ox.push(jA[0]); oy.push(jA[1]); }
        /* A short own piece between two forks is a straight step from trail to trail (its own points would make a notch). */
        const step = both && len < TRAIL.minGap;
        for (let i = step ? i1 + 1 : i0; i <= i1; i += 1) {
          let px = x[i]!, py = y[i]!;
          const wa = jA === null || bA <= 0 ? 0 : smooth(1 - (u[i]! - ua) / bA), wb = jB === null || bB <= 0 ? 0 : smooth(1 - (ub - u[i]!) / bB);
          if (wa > 0) { const [tx, ty] = towards(before!, before!.s1, x[i]!, y[i]!); px += (tx - x[i]!) * wa; py += (ty - y[i]!) * wa; }
          if (wb > 0) { const [tx, ty] = towards(after!, after!.s0, x[i]!, y[i]!); px += (tx - x[i]!) * wb; py += (ty - y[i]!) * wb; }
          if ((wa > 1e-3 || wb > 1e-3) && bad === 0 && blocked(px, py, A, B)) bad = wa >= wb ? -1 : 1;
          if (ox.length > 0 && Math.abs(px - ox[ox.length - 1]!) + Math.abs(py - oy[oy.length - 1]!) < 1e-6) continue;
          ox.push(px); oy.push(py);
        }
        if (jB !== null && (ox.length === 0 || Math.abs(jB[0] - ox[ox.length - 1]!) + Math.abs(jB[1] - oy[oy.length - 1]!) > 1e-6)) { ox.push(jB[0]); oy.push(jB[1]); }
        /* The straight joins at the forks are checked too (their middles). */
        if (bad === 0 && jA !== null && ox.length > 1 && blocked((ox[0]! + ox[1]!) / 2, (oy[0]! + oy[1]!) / 2, A, B)) bad = -1;
        if (bad === 0 && jB !== null && ox.length > 1 && blocked((ox[ox.length - 1]! + ox[ox.length - 2]!) / 2, (oy[oy.length - 1]! + oy[oy.length - 2]!) / 2, A, B)) bad = 1;
        if (bad !== 0) return { own, bad: q + bad };
        if (ox.length < 2) { ox.push(ox[0] ?? x[i0]!); oy.push(oy[0] ?? y[i0]!); }
        own.push({ x: ox, y: oy, head: jA === null ? A : null, tail: jB === null ? B : null });
      }
      return { own, bad: -1 };
    };
    /*
      3b. 2026-12-27 — from one trail over to another (at once, or by a short step): not straight across (a rung of a ladder) but slanting,
      EASE × as long as it is wide: both rides end that much earlier. Where a tower stands in the slant they stay as they were.
    */
    const ease = (runs: Run[]): Run[] => {
      for (let q = 0; q + 1 < runs.length; q += 1) {
        const a = runs[q]!;
        if (a.owner < 0) continue;
        const g = runs[q + 1]!.owner < 0 ? runs[q + 1]! : null, b = g === null ? runs[q + 1]! : runs[q + 2];
        if (b === undefined || b.owner < 0 || (g !== null && u[g.i1]! - u[g.i0]! >= TRAIL.minGap)) continue;
        const [ax, ay] = at(owners[a.owner]!, a.s1), [bx, by] = at(owners[b.owner]!, b.s0), off = Math.hypot(bx - ax, by - ay);
        const da = Math.sign(a.s1 - a.s0), db = Math.sign(b.s1 - b.s0), more = (TRAIL.ease * off) / 2;
        const s1 = a.s1 - da * Math.min(more, Math.abs(a.s1 - a.s0) * 0.4), s0 = b.s0 + db * Math.min(more, Math.abs(b.s1 - b.s0) * 0.4);
        const [cx, cy] = at(owners[a.owner]!, s1), [dx, dy] = at(owners[b.owner]!, s0);
        const n2 = Math.max(2, Math.ceil(Math.hypot(dx - cx, dy - cy) / 12));
        let free = off > 1;
        for (let i = 1; free && i < n2; i += 1) free = !blocked(cx + ((dx - cx) * i) / n2, cy + ((dy - cy) * i) / n2, A, B);
        if (free) { a.s1 = s1; b.s0 = s0; }
      }
      return runs;
    };
    let runs = ease(tidy()), built = bend(runs);
    for (let guard = 0; built.bad >= 0 && guard < 12; guard += 1) {
      const r = runs[built.bad]!;
      for (let i = r.i0; i <= r.i1; i += 1) hit[i] = null;
      givenUp += 1;
      runs = ease(tidy());
      built = bend(runs);
    }
    if (built.bad >= 0) { hit.fill(null); runs = tidy(); built = bend(runs); }
    /* 5. The pieces: rides recorded on their trails, own runs laid as new trails. */
    const out: Piece[] = [];
    runs.forEach((r, q) => {
      if (r.owner >= 0) {
        out.push({ owner: r.owner, s0: r.s0, s1: r.s1 });
        rides[r.owner]!.push({ path: k, lo: Math.min(r.s0, r.s1), hi: Math.max(r.s0, r.s1) });
        return;
      }
      const g = built.own[q]!;
      const j = lay(g.x, g.y, k, g.head, g.tail);
      out.push({ owner: j, s0: 0, s1: owners[j]!.len });
    });
    pieces[k] = out;
  }

  /* 6. Strands: every trail cut where a ride begins or ends; each piece knows the paths it carries. */
  const strands: Strand[] = [];
  const cutsOf: { readonly cuts: number[]; readonly ids: number[] }[] = owners.map((o, j) => {
    const raw = [0, o.len, ...rides[j]!.flatMap((r) => [r.lo, r.hi])].sort((a, b) => a - b);
    const cuts: number[] = [];
    for (const c of raw) { const v = Math.max(0, Math.min(o.len, c)); if (cuts.length === 0 || v - cuts[cuts.length - 1]! > 1) cuts.push(v); else if (v === o.len) cuts[cuts.length - 1] = o.len; }
    if (cuts.length === 1) cuts.push(o.len);
    const ids: number[] = [];
    for (let c = 0; c + 1 < cuts.length; c += 1) {
      const a = cuts[c]!, b = cuts[c + 1]!, mid = (a + b) / 2;
      const members = [...new Set([o.path, ...rides[j]!.filter((r) => r.lo <= mid && r.hi >= mid).map((r) => r.path)])].sort((p, q) => p - q);
      const prevId = ids[ids.length - 1];
      /* Two neighbouring pieces with the same paths are one strand. */
      if (prevId !== undefined && strands[prevId]!.members.join(',') === members.join(',')) {
        const s = strands[prevId]!, more = sub(o, a, b);
        strands[prevId] = { points: [...s.points, ...more.slice(2)], members };
        ids.push(prevId);
        continue;
      }
      strands.push({ points: sub(o, a, b), members });
      ids.push(strands.length - 1);
    }
    return { cuts, ids };
  });
  /*
    7. Per path its strands in order and its drawn line (the strands' own points: shared stretches coincide exactly).
    2026-12-26 (the owner's pictures: a way breaks off and goes on a little further) — a path may change from one trail straight to another
    with no stretch of its own between them: its line went on, but no strand lay there. That stretch is a strand too (`joins`, one for all
    paths that step over between the same two points), so the strands of a path always meet.
  */
  const joins = new Map<string, { readonly id: number; readonly members: number[] }>();
  const joinAt = (k: number, ax: number, ay: number, bx: number, by: number): number => {
    const a = `${ax},${ay}`, b = `${bx},${by}`, key = a < b ? `${a}|${b}` : `${b}|${a}`;
    let j = joins.get(key);
    if (j === undefined) { j = { id: strands.length, members: [] }; joins.set(key, j); strands.push({ points: [ax, ay, bx, by], members: j.members }); }
    if (!j.members.includes(k)) j.members.push(k);
    return j.id;
  };
  const route: number[][] = [], drawn: number[][] = [], breaks: number[][] = [];
  for (let k = 0; k < n; k += 1) {
    const list: number[] = [], line: number[] = [], cut: number[] = [];
    const add = (id: number, reverse: boolean) => {
      const p = strands[id]!.points;
      const fx = p[reverse ? p.length - 2 : 0]!, fy = p[reverse ? p.length - 1 : 1]!, lx = line[line.length - 2], ly = line[line.length - 1];
      if (list[list.length - 1] !== id && lx !== undefined && ly !== undefined && Math.hypot(fx - lx, fy - ly) > JOIN) {
        if (line.length >= 4) cut.push(line.length / 2 - 1);
        list.push(joinAt(k, lx, ly, fx, fy));
        line.push(fx, fy);
      }
      if (list[list.length - 1] !== id) { if (line.length >= 4) cut.push(line.length / 2 - 1); list.push(id); }
      const step = (px: number, py: number) => { if (line.length >= 2 && Math.abs(px - line[line.length - 2]!) + Math.abs(py - line[line.length - 1]!) < 1e-6) return; line.push(px, py); };
      if (!reverse) for (let i = 0; i + 1 < p.length; i += 2) step(p[i]!, p[i + 1]!);
      else for (let i = p.length - 2; i >= 0; i -= 2) step(p[i]!, p[i + 1]!);
    };
    for (const pc of pieces[k]!) {
      const { cuts, ids } = cutsOf[pc.owner]!;
      const lo = Math.min(pc.s0, pc.s1), hi = Math.max(pc.s0, pc.s1);
      const span: number[] = [];
      for (let c = 0; c + 1 < cuts.length; c += 1) { const mid = (cuts[c]! + cuts[c + 1]!) / 2; if (mid >= lo - 1e-6 && mid <= hi + 1e-6 && span[span.length - 1] !== ids[c]) span.push(ids[c]!); }
      /* A strand runs along its trail; against the ride's direction it is read backwards. */
      if (pc.s1 < pc.s0) span.reverse();
      for (const id of span) add(id, pc.s1 < pc.s0);
    }
    if (line.length < 4) { const p = paths[k]!.points; drawn.push(p.length >= 4 ? [...p] : [p[0] ?? 0, p[1] ?? 0, p[0] ?? 0, p[1] ?? 0]); breaks.push([]); } else { drawn.push(line); breaks.push(cut); }
    route.push(list);
  }
  return { strands, drawn, route, breaks, ms: now() - t0, givenUp };
}
