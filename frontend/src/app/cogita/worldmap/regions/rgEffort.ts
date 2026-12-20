/**
 * 2026-12-18 (round 5) — WHERE THE WORK IS, as pure functions (the view and the renderer only call them; the check runs them):
 * <code>
 *   reliefOf      the terrain of effort: per tower a hill as high as its classic height (own cards + discs), summed on a grid
 *   contoursOf    the hiking-map contour lines of that terrain (marching squares)
 *   chainOf       a chosen tower's whole foundation (every tower it rests on, nearest first, with the next step towards it) and the
 *                 towers that directly need it
 *   helperOf      what a tower of the foundation sends: a full figure (conquered), a half one (begun), a hollow one (untouched)
 *   battleOf      the size of the battle for a tower: questions still missing, minutes by the questions' "time", the smaller start
 *   fitLine       a one-line hint of at most HINT_MAX characters (the name shortened, never the numbers)
 *   stackHeight   the height drawn while a tower grows: disc by disc through its discs, then its own part
 * </code>
 * Nothing here is stored or moves anything: heights come from the classic state, places from the island.
 */

/** A hint line: at most this many characters. */
export const HINT_MAX = 60;

/** Seconds one question of "time" 1 takes on average (a question's `"time"` multiplies it; absent: 1). */
export const SECONDS_PER_QUESTION = 30;

/* -- Terrain of effort ------------------------------------------------------------------------------------------------------------ */

export interface ReliefGrid {
  /** World place of cell (0, 0) and the cell size (world units). */
  readonly x0: number;
  readonly y0: number;
  readonly cell: number;
  readonly nx: number;
  readonly ny: number;
  /** Height per cell, 0–1 of `ref` (clamped): row-major, ny rows of nx. */
  readonly h: Float32Array;
  /** The spread of one tower's hill (world units). */
  readonly sigma: number;
  /** A short key: the same key, the same terrain (the renderer re-rasters its ground only on a new one). */
  readonly key: string;
}

/** The middle distance from a tower to its nearest neighbour (how far apart towers stand on this island). */
export function spacingOf(pts: readonly { readonly x: number; readonly y: number }[]): number {
  if (pts.length < 2) return 40;
  const near: number[] = [];
  for (let i = 0; i < pts.length; i += 1) {
    let best = Infinity;
    for (let j = 0; j < pts.length; j += 1) { if (i === j) continue; const d = Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y); if (d < best && d > 1e-6) best = d; }
    if (best < Infinity) near.push(best);
  }
  near.sort((a, b) => a - b);
  return near[Math.floor(near.length / 2)] ?? 40;
}

/**
 * The terrain: every tower a round hill (Gaussian, spread `sigma` = 0.45 × the tower spacing, so neighbours stay apart) as high as
 * its classic height `h` (world units), summed and divided by `ref` (a fixed height — a world where little is missing stays flat).
 * At most MAX_CELLS cells a side.
 */
export function reliefOf(towers: readonly { readonly x: number; readonly y: number; readonly h: number }[], box: readonly [number, number, number, number], ref: number, spacing?: number): ReliefGrid {
  const MAX_CELLS = 320;
  const sigma = 0.45 * (spacing ?? spacingOf(towers));
  let cell = sigma / 2.5;
  const w = Math.max(1, box[2] - box[0]), hh = Math.max(1, box[3] - box[1]);
  cell = Math.max(cell, w / MAX_CELLS, hh / MAX_CELLS);
  const nx = Math.max(2, Math.ceil(w / cell) + 1), ny = Math.max(2, Math.ceil(hh / cell) + 1);
  const h = new Float32Array(nx * ny);
  const reach = 3 * sigma, inv = 1 / (2 * sigma * sigma);
  let sum = 0;
  for (const t of towers) {
    if (!(t.h > 0.01)) continue;
    sum += Math.round(t.h * 10) * (1 + Math.round(t.x) * 7 + Math.round(t.y) * 13);
    const i0 = Math.max(0, Math.floor((t.x - reach - box[0]) / cell)), i1 = Math.min(nx - 1, Math.ceil((t.x + reach - box[0]) / cell));
    const j0 = Math.max(0, Math.floor((t.y - reach - box[1]) / cell)), j1 = Math.min(ny - 1, Math.ceil((t.y + reach - box[1]) / cell));
    for (let j = j0; j <= j1; j += 1) {
      const dy = box[1] + j * cell - t.y;
      for (let i = i0; i <= i1; i += 1) {
        const dx = box[0] + i * cell - t.x;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        h[j * nx + i] += t.h * Math.exp(-d2 * inv);
      }
    }
  }
  for (let k = 0; k < h.length; k += 1) h[k] = Math.min(1, h[k]! / ref);
  return { x0: box[0], y0: box[1], cell, nx, ny, h, sigma, key: `${nx}x${ny}:${sum.toString(36)}:${ref.toFixed(1)}` };
}

/** The terrain's height at a world point (0–1; outside: 0). */
export function reliefAt(g: ReliefGrid, x: number, y: number): number {
  const i = Math.round((x - g.x0) / g.cell), j = Math.round((y - g.y0) / g.cell);
  return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? 0 : g.h[j * g.nx + i]!;
}

/**
 * Hill shading per cell, -1 (in the shade) … +1 (in the light): the slope seen from a light in the north-west, high above —
 * flat land is 0. `z`: how steep the hills look.
 */
export function shadeAt(g: ReliefGrid, i: number, j: number, z = 2.4): number {
  const at = (a: number, b: number) => g.h[Math.max(0, Math.min(g.ny - 1, b)) * g.nx + Math.max(0, Math.min(g.nx - 1, a))]!;
  const k = g.sigma / (2 * g.cell);
  const dx = (at(i + 1, j) - at(i - 1, j)) * k * z, dy = (at(i, j + 1) - at(i, j - 1)) * k * z;
  const n = Math.hypot(dx, dy, 1);
  const L = [-0.55, -0.55, 0.63];
  const lz = L[2]!;
  return ((-dx * L[0]! - dy * L[1]! + lz) / n - lz) / (1 - lz);
}

/** Contour lines at the given levels (0–1): segments [x1, y1, x2, y2] in world units, per level. */
export function contoursOf(g: ReliefGrid, levels: readonly number[]): number[][] {
  const out: number[][] = levels.map(() => []);
  const X = (i: number) => g.x0 + i * g.cell, Y = (j: number) => g.y0 + j * g.cell;
  for (let j = 0; j + 1 < g.ny; j += 1) {
    for (let i = 0; i + 1 < g.nx; i += 1) {
      const a = g.h[j * g.nx + i]!, b = g.h[j * g.nx + i + 1]!, c = g.h[(j + 1) * g.nx + i + 1]!, d = g.h[(j + 1) * g.nx + i]!;
      const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
      levels.forEach((lv, k) => {
        if (lv <= lo || lv > hi) return;
        const pts: number[] = [];
        const edge = (p: number, q: number, x1: number, y1: number, x2: number, y2: number) => {
          if ((p < lv) === (q < lv)) return;
          const u = (lv - p) / (q - p);
          pts.push(x1 + (x2 - x1) * u, y1 + (y2 - y1) * u);
        };
        edge(a, b, X(i), Y(j), X(i + 1), Y(j));
        edge(b, c, X(i + 1), Y(j), X(i + 1), Y(j + 1));
        edge(c, d, X(i + 1), Y(j + 1), X(i), Y(j + 1));
        edge(d, a, X(i), Y(j + 1), X(i), Y(j));
        if (pts.length >= 4) out[k]!.push(pts[0]!, pts[1]!, pts[2]!, pts[3]!);
        if (pts.length >= 8) out[k]!.push(pts[4]!, pts[5]!, pts[6]!, pts[7]!);
      });
    }
  }
  return out;
}

/* -- A chosen tower: its foundation and who needs it ---------------------------------------------------------------------------- */

export interface Chain {
  readonly tower: string;
  /** Every tower it rests on (directly or not), nearest first (then by id) — never the tower itself. */
  readonly below: readonly string[];
  /** Per tower below: the next tower towards the chosen one (the way its helpers walk). */
  readonly next: ReadonlyMap<string, string>;
  /** The towers that directly need it. */
  readonly above: readonly string[];
  /** The prerequisite links within the foundation and to the chosen tower ([needed, tower]). */
  readonly links: readonly (readonly [string, string])[];
}

/** A chosen tower's whole foundation, by breadth from the tower down (`needs`), and its direct dependants (`builds`). */
export function chainOf(tower: string, needs: (id: string) => readonly string[], builds: (id: string) => readonly string[]): Chain {
  const dist = new Map<string, number>([[tower, 0]]);
  const next = new Map<string, string>();
  const links: [string, string][] = [];
  let ring = [tower];
  for (let d = 1; ring.length > 0 && d < 400; d += 1) {
    const out: string[] = [];
    for (const at of ring) {
      for (const n of [...needs(at)].sort()) {
        links.push([n, at]);
        if (dist.has(n)) continue;
        dist.set(n, d);
        next.set(n, at);
        out.push(n);
      }
    }
    ring = out.sort();
  }
  const below = [...dist.keys()].filter((id) => id !== tower).sort((a, b) => dist.get(a)! - dist.get(b)! || (a < b ? -1 : 1));
  const seen = new Set<string>();
  const uniq = links.filter(([a, b]) => { const k = `${a}>${b}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { tower, below, next, above: [...new Set(builds(tower))].filter((id) => id !== tower).sort(), links: uniq };
}

/** The way a helper walks: from a tower below, step by step, to the chosen tower (the towers in order). */
export function walkOf(chain: Chain, from: string): string[] {
  const out = [from];
  let at = from;
  for (let guard = 0; guard < 400 && at !== chain.tower; guard += 1) { const n = chain.next.get(at); if (n === undefined) break; out.push(n); at = n; }
  return out;
}

/**
 * The whole way to `tower` as ONE line (like the classic yellow route): from the tower down through the unconquered need with the
 * longest unconquered foundation, until a tower that stands on nothing unconquered. `ids` runs tower → first step; when that first
 * step has a conquered need, the way begins there (it is appended, `fromStart` false), otherwise it begins at Start.
 */
export function wayOf(tower: string, needs: (id: string) => readonly string[], conquered: (id: string) => boolean): { readonly ids: string[]; readonly fromStart: boolean } {
  const depth = new Map<string, number>();
  const depthOf = (id: string, stack: Set<string>): number => {
    const got = depth.get(id);
    if (got !== undefined) return got;
    if (stack.has(id)) return 0;
    stack.add(id);
    let d = 0;
    for (const n of needs(id)) if (n !== id && !conquered(n)) d = Math.max(d, 1 + depthOf(n, stack));
    stack.delete(id);
    depth.set(id, d);
    return d;
  };
  const ids = [tower];
  const seen = new Set(ids);
  let at = tower;
  for (let guard = 0; guard < 400; guard += 1) {
    const open = [...new Set(needs(at))].filter((n) => n !== at && !conquered(n) && !seen.has(n)).sort();
    if (open.length === 0) break;
    let best = open[0]!, bd = -1;
    for (const n of open) { const d = depthOf(n, new Set()); if (d > bd) { bd = d; best = n; } }
    ids.push(best); seen.add(best); at = best;
  }
  const known = needs(at).filter((n) => n !== at && conquered(n)).sort()[0];
  if (known !== undefined && !conquered(at)) { ids.push(known); return { ids, fromStart: false }; }
  return { ids, fromStart: true };
}

export type HelperState = 'full' | 'half' | 'hollow';

/** What a tower sends: conquered → a full figure, begun (seen, not conquered) → a half one, untouched → a hollow one. */
export const helperOf = (conquered: boolean, begun: boolean): HelperState => (conquered ? 'full' : begun ? 'half' : 'hollow');

/** At most this many figures gather at a tower (three rings of the wall: 6 + 8 + 10, m3Wall.RING_MEN); more stand for several each. */
export const HELPERS_MAX = 24;

/** Figures to draw for `states` (in order full, half, hollow), each standing for `per` towers; at most HELPERS_MAX. */
export function helperFigures(states: readonly HelperState[]): { readonly figures: HelperState[]; readonly per: number } {
  const order: HelperState[] = ['full', 'half', 'hollow'];
  const sorted = order.flatMap((s) => states.filter((x) => x === s));
  if (sorted.length <= HELPERS_MAX) return { figures: sorted, per: 1 };
  let per = Math.ceil(sorted.length / HELPERS_MAX);
  while (order.reduce((n, s) => n + Math.ceil(states.filter((x) => x === s).length / per), 0) > HELPERS_MAX) per += 1;
  const figures: HelperState[] = [];
  for (const s of order) { const n = states.filter((x) => x === s).length; for (let i = 0; i < Math.ceil(n / per); i += 1) figures.push(s); }
  return { figures, per };
}

/* -- The battle for a tower ----------------------------------------------------------------------------------------------------- */

export interface Battle {
  /** Questions still missing for the tower and its whole foundation (the classic height in cards). */
  readonly questions: number;
  /** About how many minutes (by the questions' "time"), rounded. */
  readonly minutes: number;
  /** Not yet conquered towers right under it (the smaller battles first); 0: none. */
  readonly smaller: number;
  readonly size: 'none' | 'small' | 'medium' | 'large';
}

/** Minutes rounded the way one says them: to 1 under 10, to 5 under 60, then to 10. */
export const roundMinutes = (m: number): number => (m <= 0 ? 0 : m < 10 ? Math.max(1, Math.round(m)) : m < 60 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10);

/**
 * The battle: `missing(id)` the cards a tower itself still lacks, `discs` the not-conquered towers it rests on (the classic discs),
 * `time(id)` the mean "time" of a tower's questions (1 by default), `smaller` the not-conquered direct prerequisites.
 */
export function battleOf(id: string, o: { readonly missing: (id: string) => number; readonly discs: readonly string[]; readonly time: (id: string) => number; readonly smaller: number }): Battle {
  let questions = 0, seconds = 0;
  for (const t of [id, ...o.discs]) { const m = Math.max(0, o.missing(t)); questions += m; seconds += m * Math.max(0.1, o.time(t)) * SECONDS_PER_QUESTION; }
  const size = questions === 0 ? 'none' : questions < 15 ? 'small' : questions < 40 ? 'medium' : 'large';
  return { questions, minutes: roundMinutes(seconds / 60), smaller: o.smaller, size };
}

/** Feedback 2026-12-19 (point 6): a tower's direct prerequisites — conquered (done) of all (total). */
export interface Prereq { readonly done: number; readonly total: number }
export function prereqOf(needs: readonly string[], conquered: (id: string) => boolean): Prereq {
  const uniq = [...new Set(needs)];
  return { done: uniq.filter((n) => conquered(n)).length, total: uniq.length };
}

/* -- One line ---------------------------------------------------------------------------------------------------------------------- */

/** A hint of at most `max` characters: `make(name)`, the name shortened with "…" (whole words where it can) until it fits. */
export function fitLine(make: (name: string) => string, name: string, max = HINT_MAX): string {
  let line = make(name);
  if (line.length <= max) return line;
  const rest = line.length - name.length;
  const room = Math.max(4, max - rest - 1);
  let cut = name.slice(0, room);
  const sp = cut.lastIndexOf(' ');
  if (sp >= Math.floor(room * 0.5)) cut = cut.slice(0, sp);
  cut = cut.replace(/[\s,;:.–-]+$/, '');
  line = make(`${cut}…`);
  return line.length <= max ? line : `${line.slice(0, max - 1)}…`;
}

/* -- Growth ------------------------------------------------------------------------------------------------------------------------ */

/**
 * The height drawn at progress `u` (0–1, already eased) of a change from `from` to `to` (world units): through the discs (each
 * `disc` high, `discs` of them) it steps disc by disc — each disc eases in on its own — and above them it rises smoothly.
 */
export function stackHeight(u: number, from: number, to: number, disc: number, discs: number): number {
  const lin = from + (to - from) * Math.max(0, Math.min(1, u));
  const D = disc * discs;
  if (disc <= 0 || discs <= 0 || lin >= D) return lin;
  const k = Math.floor(lin / disc);
  /* Only a whole disc passed on the way steps; the part of a disc where the change starts or ends stays smooth (no jump at the end). */
  const lo = Math.min(from, to), hi = Math.max(from, to);
  if (k * disc < lo - 1e-6 || (k + 1) * disc > hi + 1e-6) return lin;
  const f = lin / disc - k;
  const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
  return (k + e) * disc;
}

/** How long a height change takes (ms): 300–600, longer for a bigger change (`ref`: a tall tower's height). */
export const growMs = (delta: number, ref: number): number => Math.round(300 + 300 * Math.min(1, Math.abs(delta) / Math.max(1, ref)));
/** The stagger between towers changing together (ms): 24 each for a few towers, less for many — the whole wave at most STAGGER_SPAN. */
export const STAGGER_SPAN = 480;
export const staggerMs = (n: number): number => (n <= 1 ? 0 : Math.max(2, Math.min(24, STAGGER_SPAN / n)));
