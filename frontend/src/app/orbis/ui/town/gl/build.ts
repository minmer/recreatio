/**
 * ORBIS TOWN — HOUSES FROM A KIT: a body, a roof and one thing that tells the kind, put together from plain surfaces and written into one long list of
 * corners for the whole town (one thing to draw). Every surface says what it is made of (`MAT`); tiles, bricks and planks are drawn by the shader.
 *
 * Measures as in the ground plan: a storey is 9 high, a person 7. `b` points to the lane, `a` along it, `h` up.
 */

import { BufferAttribute, BufferGeometry } from 'three';

import type { HouseState, Look, Pane, Skin } from '../houses';
import type { Plot } from '../plan';

export const MAT = { plain: 0, tiles: 1, brick: 2, plaster: 3, boards: 4, window: 5, stone: 6, thatch: 7 } as const;
type Rgb = readonly [number, number, number];
const hex = (v: number): Rgb => [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
const shift = (c: Rgb, k: number): Rgb => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

const PLASTER = [0xe9dcc0, 0xe3cfa8, 0xdcc9ae, 0xefe6d2, 0xd9bf95, 0xe4d3bd].map(hex), BRICK = [0xa4553b, 0xb0634a, 0x94493a, 0xa9694a, 0x9c5040, 0xb5735a].map(hex), BOARDS = [0x8a6a48, 0x9a7a52, 0x7a5b40, 0xa48a66, 0x6f5a48, 0x8f5a40].map(hex);
const TILES = [0xa5503a, 0xb4623f, 0x8d4636, 0x6d5148, 0xbb7049, 0x7c4a3c].map(hex), THATCH = hex(0xb0955e), SLATE = hex(0x5d6672), COPPER = hex(0x6f9a86);
export const CLOTH = [0xc4453a, 0x2f6f9f, 0xd9a032, 0x3f8457, 0x8a4f86, 0xd9763a, 0x2f8f8f, 0xb8a040].map(hex);
const BEAM = hex(0x4d3626), WOOD = hex(0x8b6a45), FRESH = hex(0xd2ab6d), STONE = hex(0xa39a8c), FRAME = hex(0xf1ead9), DARK = hex(0x2c2a2e);
const SHUTTER = hex(0x5c4a3c), BLOSSOM = [0xd8453f, 0xe58fb0, 0xf3ecd8, 0xb064a8].map(hex);

/** Everything that stands, as one list of corners. */
export class Mesh {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly mat: number[] = [];
  /** `uv`: along and up in ground units, for the pattern. `glow`: how much it shines by itself at night. */
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], colour: Rgb, mat = 0, uv: readonly number[] = [0, 0, 1, 0, 1, 1, 0, 1], glow = 0): void {
    this.tri(a, b, c, colour, mat, [uv[0]!, uv[1]!, uv[2]!, uv[3]!, uv[4]!, uv[5]!], glow);
    this.tri(a, c, d, colour, mat, [uv[0]!, uv[1]!, uv[4]!, uv[5]!, uv[6]!, uv[7]!], glow);
  }
  tri(a: readonly number[], b: readonly number[], c: readonly number[], colour: Rgb, mat = 0, uv: readonly number[] = [0, 0, 1, 0, 1, 1], glow = 0): void {
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-6) return;
    x /= l; y /= l; z /= l;
    [a, b, c].forEach((p, i) => { this.pos.push(p[0]!, p[1]!, p[2]!); this.nor.push(x, y, z); this.col.push(colour[0], colour[1], colour[2]); this.mat.push(mat, uv[i * 2]!, uv[i * 2 + 1]!, glow); });
  }
  get count(): number { return this.pos.length / 9; }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('aCol', new BufferAttribute(new Float32Array(this.col), 3)); g.setAttribute('aMat', new BufferAttribute(new Float32Array(this.mat), 4));
    return g;
  }
}

/** A place with a front. */
export class Spot {
  readonly ux: number; readonly uy: number;
  constructor(readonly x: number, readonly y: number, readonly z: number, readonly dx: number, readonly dy: number) { this.ux = -dy; this.uy = dx; }
  p(a: number, b: number, h: number): readonly number[] { return [this.x + this.ux * a + this.dx * b, this.z + h, -(this.y + this.uy * a + this.dy * b)]; }
  ground(a: number, b: number): readonly [number, number] { return [this.x + this.ux * a + this.dx * b, this.y + this.uy * a + this.dy * b]; }
  at(a: number, b: number, h: number): Spot { const [x, y] = this.ground(a, b); return new Spot(x, y, this.z + h, this.dx, this.dy); }
  /** Looking along the lane instead of towards it. */
  side(): Spot { return new Spot(this.x, this.y, this.z, this.ux, this.uy); }
}

const wall = (m: Mesh, s: Spot, a0: number, b0: number, a1: number, b1: number, h0: number, h1: number, c: Rgb, mat: number): void => {
  const l = Math.hypot(a1 - a0, b1 - b0);
  m.quad(s.p(a0, b0, h0), s.p(a1, b1, h0), s.p(a1, b1, h1), s.p(a0, b0, h1), c, mat, [0, h0, l, h0, l, h1, 0, h1]);
};
export const box = (m: Mesh, s: Spot, a0: number, a1: number, b0: number, b1: number, h0: number, h1: number, c: Rgb, mat = 0, top: Rgb = c): void => {
  wall(m, s, a0, b1, a1, b1, h0, h1, c, mat); wall(m, s, a1, b1, a1, b0, h0, h1, c, mat); wall(m, s, a1, b0, a0, b0, h0, h1, c, mat); wall(m, s, a0, b0, a0, b1, h0, h1, c, mat);
  m.quad(s.p(a0, b0, h1), s.p(a1, b0, h1), s.p(a1, b1, h1), s.p(a0, b1, h1), top, mat === MAT.boards ? mat : 0, [a0, b0, a1, b0, a1, b1, a0, b1]);
};
/** A beam between two points, `r` thick. */
export const beam = (m: Mesh, s: Spot, a: readonly [number, number, number], b: readonly [number, number, number], r: number, c: Rgb): void => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.abs(dx) + Math.abs(dy) > Math.abs(dz);
  const o: readonly (readonly [number, number, number])[] = flat ? (Math.abs(dx) > Math.abs(dy) ? [[0, -r, -r], [0, r, -r], [0, r, r], [0, -r, r]] : [[-r, 0, -r], [r, 0, -r], [r, 0, r], [-r, 0, r]]) : [[-r, -r, 0], [r, -r, 0], [r, r, 0], [-r, r, 0]];
  for (let i = 0; i < 4; i += 1) { const p = o[i]!, q = o[(i + 1) % 4]!; m.quad(s.p(a[0] + p[0], a[1] + p[1], a[2] + p[2]), s.p(a[0] + q[0], a[1] + q[1], a[2] + q[2]), s.p(b[0] + q[0], b[1] + q[1], b[2] + q[2]), s.p(b[0] + p[0], b[1] + p[1], b[2] + p[2]), c); }
};
const C8 = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071], S8 = [0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071];
/** A body with eight sides; `r1` 0: a point. */
export const round = (m: Mesh, s: Spot, a: number, b: number, r0: number, r1: number, h0: number, h1: number, c: Rgb, mat = 0): void => {
  for (let i = 0; i < 8; i += 1) {
    const j = (i + 1) % 8, w = r0 * 0.765;
    m.quad(s.p(a + C8[i]! * r0, b + S8[i]! * r0, h0), s.p(a + C8[j]! * r0, b + S8[j]! * r0, h0), s.p(a + C8[j]! * r1, b + S8[j]! * r1, h1), s.p(a + C8[i]! * r1, b + S8[i]! * r1, h1), c, mat, [i * w, h0, (i + 1) * w, h0, (i + 1) * w, h1, i * w, h1]);
  }
};

/** A roof with two slopes; the ridge runs along `b` (the gable looks at the lane) or along `a`. */
function gable(m: Mesh, s: Spot, a0: number, a1: number, b0: number, b1: number, h: number, up: number, street: boolean, c: Rgb, mat: number, skin: Rgb, skinMat: number, over = 1.5): void {
  const t = 0.7;
  if (!street) { gable(m, s.side(), b0, b1, -a1, -a0, h, up, true, c, mat, skin, skinMat, over); return; }
  const mid = (a0 + a1) / 2, k = up / (mid - a0), drop = over * k;
  for (const [a, e] of [[a0 - over, mid], [a1 + over, mid]] as const) {
    const l = Math.hypot(mid - a0 + over, up + drop), y0 = h - drop + t, y1 = h + up + t;
    m.quad(s.p(a, b0 - over, y0), s.p(a, b1 + over, y0), s.p(e, b1 + over, y1), s.p(e, b0 - over, y1), c, mat, [b0 - over, 0, b1 + over, 0, b1 + over, l, b0 - over, l]);
    m.quad(s.p(a, b0 - over, y0 - t), s.p(a, b1 + over, y0 - t), s.p(a, b1 + over, y0), s.p(a, b0 - over, y0), shift(c, 0.72));
    for (const b of [b0 - over, b1 + over]) m.quad(s.p(a, b, y0 - t * 1.4), s.p(e, b, y1 - t * 1.4), s.p(e, b, y1), s.p(a, b, y0), shift(WOOD, 0.85));
  }
  for (const b of [b0, b1]) m.tri(s.p(a0, b, h), s.p(a1, b, h), s.p(mid, b, h + up), skin, skinMat, [0, h, a1 - a0, h, (a1 - a0) / 2, h + up]);
}
function hip(m: Mesh, s: Spot, a0: number, a1: number, b0: number, b1: number, h: number, up: number, c: Rgb, mat: number): void {
  const o = 1.5, w = a1 - a0, d = b1 - b0, along = w >= d, in_ = Math.min(w, d) / 2;
  const r0: readonly [number, number] = along ? [a0 + in_, (b0 + b1) / 2] : [(a0 + a1) / 2, b0 + in_], r1: readonly [number, number] = along ? [a1 - in_, (b0 + b1) / 2] : [(a0 + a1) / 2, b1 - in_];
  const e = h - 0.6, y = h + up, l = Math.hypot(in_ + o, up);
  const P = [s.p(a0 - o, b0 - o, e), s.p(a1 + o, b0 - o, e), s.p(a1 + o, b1 + o, e), s.p(a0 - o, b1 + o, e)], R0 = s.p(r0[0], r0[1], y), R1 = s.p(r1[0], r1[1], y);
  if (along) {
    m.quad(P[0]!, P[1]!, R1, R0, c, mat, [0, 0, w, 0, w - in_, l, in_, l]); m.quad(P[3]!, P[2]!, R1, R0, c, mat, [0, 0, w, 0, w - in_, l, in_, l]);
    m.tri(P[0]!, P[3]!, R0, c, mat, [0, 0, d, 0, d / 2, l]); m.tri(P[1]!, P[2]!, R1, c, mat, [0, 0, d, 0, d / 2, l]);
  } else {
    m.quad(P[0]!, P[3]!, R1, R0, c, mat, [0, 0, d, 0, d - in_, l, in_, l]); m.quad(P[1]!, P[2]!, R1, R0, c, mat, [0, 0, d, 0, d - in_, l, in_, l]);
    m.tri(P[0]!, P[1]!, R0, c, mat, [0, 0, w, 0, w / 2, l]); m.tri(P[3]!, P[2]!, R1, c, mat, [0, 0, w, 0, w / 2, l]);
  }
}

/** One side of a house: where its surface runs. */
interface Face { readonly s: Spot; /** Half the length, and how far in front of the spot's middle. */ readonly half: number; readonly off: number }

function timber(m: Mesh, f: Face, h0: number, h1: number, storey: number, lot: number): void {
  const b = f.off + 0.16, put = (a0: number, y0: number, a1: number, y1: number, w: number): void => {
    const dx = a1 - a0, dy = y1 - y0, l = Math.max(0.01, Math.hypot(dx, dy)), nx = (-dy / l) * w, ny = (dx / l) * w;
    m.quad(f.s.p(a0 - nx, b, y0 - ny), f.s.p(a1 - nx, b, y1 - ny), f.s.p(a1 + nx, b, y1 + ny), f.s.p(a0 + nx, b, y0 + ny), BEAM);
  };
  const n = Math.max(2, Math.round((f.half * 2) / 7)), w = (f.half * 2) / n;
  for (let y = h0; y < h1 - 1; y += storey) {
    const t = Math.min(h1, y + storey);
    put(-f.half, y + 0.5, f.half, y + 0.5, 0.55); put(-f.half, t - 0.45, f.half, t - 0.45, 0.45);
    for (let i = 0; i <= n; i += 1) { const a = -f.half + i * w + (i === 0 ? 0.45 : i === n ? -0.45 : 0); put(a, y, a, t, 0.45); }
    put(-f.half + 0.5, y + 1, -f.half + w - 0.5, t - 1, 0.36); put(f.half - 0.5, y + 1, f.half - w + 0.5, t - 1, 0.36);
    if (lot > 0.5 && n > 3) put(-f.half + w * 2 + 0.4, t - 1, -f.half + w + 0.4, y + 1, 0.3);
  }
}

/**
 * A window says by its shutters how well one knows it, by day as by night: wide open with flowers before it, half closed, closed. Only when it gets dark does
 * light fall out of the open ones. `shutters`: null for a window that stands for nothing.
 */
function pane(m: Mesh, f: Face, a: number, y: number, w: number, h: number, state: Pane, shut: boolean, shutters: Rgb | null, flowers: Rgb | null = null): void {
  const b = f.off + 0.3, s = f.s;
  m.quad(s.p(a - w / 2 - 0.45, b, y - 0.45), s.p(a + w / 2 + 0.45, b, y - 0.45), s.p(a + w / 2 + 0.45, b, y + h + 0.45), s.p(a - w / 2 - 0.45, b, y + h + 0.45), shut ? shift(FRAME, 0.7) : FRAME);
  if (shut) { m.quad(s.p(a - w / 2, b + 0.25, y), s.p(a + w / 2, b + 0.25, y), s.p(a + w / 2, b + 0.25, y + h), s.p(a - w / 2, b + 0.25, y + h), SHUTTER, MAT.boards, [0, 0, 0, w, h, w, h, 0]); return; }
  m.quad(s.p(a - w / 2, b + 0.12, y), s.p(a + w / 2, b + 0.12, y), s.p(a + w / 2, b + 0.12, y + h), s.p(a - w / 2, b + 0.12, y + h), FRAME, MAT.window, [0, 0, 1, 0, 1, 1, 0, 1], state === 2 ? 1 : state === 1 ? 0.12 : 0);
  if (shutters === null) return;
  const wood = state === 2 ? shutters : state === 1 ? shift(shutters, 0.86) : shift(shutters, 0.7), wing = (x0: number, x1: number, out: number): void => { const l = x1 - x0; m.quad(s.p(x0, b + out, y - 0.2), s.p(x1, b + out, y - 0.2), s.p(x1, b + out, y + h + 0.2), s.p(x0, b + out, y + h + 0.2), wood, MAT.boards, [0, 0, l, 0, l, h, 0, h]); };
  if (state === 0) { wing(a - w / 2 - 0.1, a - 0.1, 0.4); wing(a + 0.1, a + w / 2 + 0.1, 0.4); return; }
  if (state === 1) wing(a - w / 2 - 0.1, a + w * 0.12, 0.4); else wing(a - w * 0.95 - 0.5, a - w / 2 - 0.5, 0.25);
  wing(a + w / 2 + 0.5, a + w * 0.95 + 0.5, 0.25);
  if (state !== 2 || flowers === null) return;
  box(m, s, a - w / 2, a + w / 2, b, b + 1, y - 1.3, y - 0.5, [0.45, 0.32, 0.2]);
  for (let i = 0; i < 4; i += 1) { const x = a - w / 2 + (w * i) / 4; box(m, s, x, x + w / 4, b + 0.1, b + 1.15, y - 0.5, y + (i % 2 === 0 ? 0.5 : 0.15), i % 2 === 0 ? flowers : [0.36, 0.5, 0.25]); }
}

/** Every question group has its window; many of them are smaller, never fewer. A room goes through the house: the back shows the same windows. */
function windows(m: Mesh, faces: readonly Face[], panes: readonly Pane[], storeys: number, storey: number, base: number, shut: boolean, shutters: Rgb, flowers: Rgb | null, door: number, top: number): void {
  const list = panes.length === 0 ? [0 as Pane] : panes;
  faces.forEach((f, side) => {
    let k = 0;
    const count = list.length, rows = Math.max(storeys, Math.min(storeys * 2, Math.ceil(count / Math.max(1, Math.floor(f.half / 1.9)))));
    const high = (storeys * storey) / rows, w = Math.min(3.6, (f.half * 2) / (Math.ceil(count / rows) + 0.6) * 0.5), h = Math.min(4.6, high * 0.54);
    /* From the top down: the lowest row makes room for the door. */
    let left = count;
    for (let r = rows - 1; r >= 0 && left > 0; r -= 1) {
      const n = Math.ceil(left / (r + 1)), y = base + r * high + high * 0.3;
      for (let i = 0; i < n; i += 1) {
        const room = r === 0 && side === 0 ? door : 0, span = f.half * 2 - room - 1, a = -f.half + room + 0.5 + ((i + 0.5) / n) * span;
        if (y + h < top) pane(m, f, a, y, w, h, list[k]!, shut, shutters, side === 0 && w > 2.2 ? flowers : null);
        k += 1; left -= 1;
      }
    }
  });
}

/* -- One house --------------------------------------------------------------------------------------------------------------- */

export interface Built {
  /** The corners of what stands, and its height: for the shadow. */
  readonly corners: readonly (readonly [number, number])[]; readonly high: number;
  /** In front of its door, on the ground. */
  readonly door: readonly [number, number];
}

const skinOf = (skin: Skin, n: number): [Rgb, number] => (skin === 'brick' ? [BRICK[n % 6]!, MAT.brick] : skin === 'boards' ? [BOARDS[n % 6]!, MAT.boards] : [PLASTER[n % 6]!, MAT.plaster]);

export function house(m: Mesh, plot: Plot, z: number, low: number, look: Look, state: HouseState, fine: boolean): Built {
  const s0 = new Spot(plot.x, plot.y, z, plot.dx, plot.dy), lot = look.lot, storey = 9;
  const loose = Math.min(1, plot.far / 260), W = plot.w - 1 - loose * 5 * lot[0]!, D = Math.min(plot.d * 0.68, 21) * (0.88 + 0.12 * lot[1]!);
  const front = plot.d / 2 - 1 - loose * 3.5 * lot[2]!, a0 = -W / 2, a1 = W / 2, b1 = front, b0 = front - D;
  const s = new Spot(...s0.ground(0, (b0 + b1) / 2), z, plot.dx, plot.dy), hw = W / 2, hd = D / 2;
  const door = s0.ground(hw > 9 ? -hw + 4.5 : 0, front + 2.5);
  if (state.stage === 'meadow') return { corners: [], high: 0, door };
  if (state.stage === 'land') { site(m, s0, a0, a1, b0, b1, lot, fine); return { corners: [], high: 0, door }; }

  const full = state.stage !== 'begun', shut = state.stage === 'shut', quiet = state.stage === 'quiet';
  const dull = shut ? 0.86 : quiet ? 0.95 : 1;
  const [skin0, mat] = skinOf(look.skin, look.wall), skin = shift(skin0, dull);
  const roofC = shift(look.kind === 'garden' ? THATCH : look.kind === 'scriptorium' ? SLATE : TILES[look.tiles]!, dull), roofM = look.kind === 'garden' ? MAT.thatch : MAT.tiles;
  const base = 1.6, tall = look.storeys * storey, top = full ? base + tall : base + Math.max(3.5, tall * state.built * 0.96);
  const roundBody = look.kind === 'round' || look.kind === 'observatory' || look.kind === 'mill';
  const cloth = CLOTH[look.cloth]!, shutters = shift(CLOTH[(look.cloth + 3) % 8]!, 0.78), flowers = fine ? BLOSSOM[Math.floor(lot[3]! * 4) % 4]! : null;
  const corners = [s.ground(-hw, -hd), s.ground(hw, -hd), s.ground(hw, hd), s.ground(-hw, hd)];

  if (roundBody && full) {
    const r = Math.min(hw, hd + 2, 10.5), h = top + (look.kind === 'mill' ? 8 : 5), slim = look.kind === 'mill' ? 0.72 : 0.94;
    round(m, s, 0, 0, r + 0.9, r + 0.9, low - z - 2, base, STONE, MAT.stone); round(m, s, 0, 0, r, r * slim, base, h, skin, mat);
    /* Its windows look to the lane and to both sides. */
    const faces: Face[] = [{ s, half: r * 0.42, off: r * 0.94 }, { s: s.side(), half: r * 0.42, off: r * 0.94 }, { s: new Spot(s.x, s.y, s.z, -s.ux, -s.uy), half: r * 0.42, off: r * 0.94 }];
    const rows = Math.max(1, Math.ceil(state.panes.length / 3)), high = (h - base - 7) / rows;
    state.panes.forEach((p, i) => pane(m, faces[i % 3]!, 0, base + 6.5 + Math.floor(i / 3) * high, Math.min(3, r * 0.34), Math.min(4.4, high * 0.6), p, shut, shutters));
    doorOf(m, { s, half: r * 0.4, off: r + 0.1 }, 0, base, shut);
    if (look.kind === 'observatory') {
      round(m, s, 0, 0, r + 1.1, r + 1.1, h, h + 1.2, FRAME); let y = h + 1.2, q = r;
      for (const [k, v] of [[0.9, 0.42], [0.62, 0.36], [0, 0.2]] as const) { round(m, s, 0, 0, q, r * k, y, y + r * v, shift(COPPER, dull)); q = r * k; y += r * v; }
      beam(m, s, [0, 0, y - 4], [3.2, 7, y + 3.5], 0.9, hex(0xb08a4a));
    } else {
      round(m, s, 0, 0, r * slim + 1.4, 0, h, h + r * (look.kind === 'mill' ? 0.9 : 1.75), roofC, MAT.tiles);
      if (look.kind === 'mill') sails(m, s, r * slim + 2, h - 1, 17, dull); else flag(m, s, h + r * 1.7, cloth, shut || quiet);
    }
    return { corners: [s.ground(-r, -r * 0.5), s.ground(-r * 0.5, -r), s.ground(r * 0.5, -r), s.ground(r, -r * 0.5), s.ground(r, r * 0.5), s.ground(r * 0.5, r), s.ground(-r * 0.5, r), s.ground(-r, r * 0.5)], high: h + r * 0.8, door };
  }

  box(m, s, -hw - 0.35, hw + 0.35, -hd - 0.35, hd + 0.35, low - z - 2, base, shift(STONE, dull), MAT.stone);
  /* Above the ground floor the old houses lean out a little. */
  const jut = full && look.skin === 'timber' && look.storeys > 1 && top > base + storey + 1 ? 0.9 : 0;
  if (!full) shell(m, s, hw, hd, base, top, skin, mat);
  else if (jut > 0) { box(m, s, -hw, hw, -hd, hd, base, base + storey, skin, mat); box(m, s, -hw, hw, -hd, hd + jut, base + storey, top, skin, mat); } else box(m, s, -hw, hw, -hd, hd, base, top, skin, mat);
  const sideR: Spot = s.side(), sideL = new Spot(s.x, s.y, s.z, -s.ux, -s.uy), back = new Spot(s.x, s.y, s.z, -s.dx, -s.dy);
  if (look.skin === 'timber' && fine) {
    timber(m, { s, half: hw, off: hd }, base, Math.min(top, base + storey), storey, lot[4]!);
    if (top > base + storey) timber(m, { s, half: hw, off: hd + jut }, base + storey, top, storey, lot[5]!);
    timber(m, { s: sideR, half: hd, off: hw }, base, top, storey, lot[5]!); timber(m, { s: sideL, half: hd, off: hw }, base, top, storey, lot[4]!);
    timber(m, { s: back, half: hw, off: hd }, base, top, storey, lot[3]!);
  }
  const wide = hw > 9;
  doorOf(m, { s, half: hw, off: hd }, wide ? -hw + 4.5 : 0, base, shut);
  /* The lower row lies behind the jutting storey by its depth: nobody sees it. */
  windows(m, [{ s, half: hw - 0.6, off: hd + jut }, { s: back, half: hw - 0.6, off: hd }], state.panes, look.storeys, storey, base, shut, shutters, full ? flowers : null, wide ? 7 : 0, top);
  if (!full) { scaffold(m, s, hw, hd, top, fine, lot); return { corners, high: top, door }; }

  const roof = look.roof, pitch = 0.92 + 0.35 * lot[2]!, streetRoof = roof === 'street' || roof === 'steps', half = streetRoof ? hw : hd + jut / 2;
  const up = half * pitch * (look.kind === 'workshop' ? 0.72 : 1);
  if (roof === 'hip') hip(m, s, -hw, hw, -hd, hd + jut, top, Math.min(hw, hd) * pitch, roofC, roofM);
  else gable(m, s, -hw, hw, -hd, hd + jut, top, up, streetRoof, roofC, roofM, skin, mat, look.kind === 'guild' || roof === 'steps' ? 0.5 : 1.6);
  const ridge = top + (roof === 'hip' ? Math.min(hw, hd) * pitch : up);
  if (roof === 'steps') steps(m, s, hw, hd + jut, top, up, skin, mat, dull);
  if (streetRoof && up > 7) pane(m, { s, half: hw, off: hd + jut + (roof === 'steps' ? 0.75 : 0) }, 0, top + up * 0.18, 2.2, 3.2, 0, true, null);

  /* A chimney, a dormer, the one thing of its kind. */
  if (look.kind !== 'store' && look.kind !== 'garden') { const a = (lot[4]! > 0.5 ? 1 : -1) * hw * 0.45, b = -hd * 0.4; box(m, s, a - 1.2, a + 1.2, b - 1.2, b + 1.2, top, ridge + 2.4 + (look.kind === 'bakery' ? 3 : 0), BRICK[2]!, MAT.brick, DARK); }
  if (!streetRoof && roof !== 'hip' && hw > 9 && fine) for (const a of lot[5]! > 0.5 ? [-hw * 0.45, hw * 0.45] : [0]) { const y = top + up * 0.12, b = hd + jut - up * 0.12 / pitch - 0.6; box(m, s, a - 2.3, a + 2.3, b - 5, b, y, y + 3.6, skin, mat); gable(m, s, a - 2.3, a + 2.3, b - 6, b, y + 3.6, 2.2, true, roofC, roofM, skin, mat, 0.5); pane(m, { s, half: 2, off: b }, a, y + 0.9, 2, 2.2, 0, true, null); }
  extras(m, s, hw, hd, jut, top, up, ridge, look, skin, mat, cloth, shut, quiet, fine, dull);
  return { corners, high: top + up * 0.55, door };
}

/** The same house as one body with a roof, for seeing it from further off: where its middle is, how large, which colours. `null`: nothing one could see. */
export interface Plain { readonly x: number; readonly y: number; readonly w: number; readonly d: number; readonly h: number; readonly up: number; readonly turned: boolean; readonly wall: Rgb; readonly roof: Rgb; /** 0 dark, 1 dull, 2 light. */ readonly lit: number }
export function plainOf(plot: Plot, look: Look, state: HouseState): Plain | null {
  if (state.stage === 'meadow' || state.stage === 'land') return null;
  const lot = look.lot, loose = Math.min(1, plot.far / 260), W = plot.w - 1 - loose * 5 * lot[0]!, D = Math.min(plot.d * 0.68, 21) * (0.88 + 0.12 * lot[1]!), front = plot.d / 2 - 1 - loose * 3.5 * lot[2]!, b = front - D / 2;
  const full = state.stage !== 'begun', street = look.roof === 'street' || look.roof === 'steps' || look.roof === 'cone' || look.roof === 'dome', [skin] = skinOf(look.skin, look.wall), h = 1.6 + (full ? look.storeys * 9 : Math.max(3.5, look.storeys * 9 * state.built));
  return { x: plot.x + plot.dx * b, y: plot.y + plot.dy * b, w: street ? W : D, d: street ? D : W, h, up: full ? ((street ? W : D) / 2) * (0.92 + 0.35 * lot[2]!) * (look.kind === 'workshop' ? 0.72 : 1) : 0.4, turned: !street, wall: full ? skin : shift(skin, 1.05), roof: full ? (look.kind === 'garden' ? THATCH : look.kind === 'scriptorium' ? SLATE : look.kind === 'observatory' ? COPPER : TILES[look.tiles]!) : FRESH, lit: state.stage === 'won' ? 2 : state.stage === 'quiet' ? 1 : 0 };
}

function doorOf(m: Mesh, f: Face, a: number, base: number, shut: boolean): void {
  const b = f.off + 0.32, s = f.s, c = shut ? SHUTTER : shift(WOOD, 0.78);
  m.quad(s.p(a - 2.3, b - 0.08, base), s.p(a + 2.3, b - 0.08, base), s.p(a + 2.3, b - 0.08, base + 7), s.p(a - 2.3, b - 0.08, base + 7), shift(STONE, 1.1));
  m.quad(s.p(a - 1.7, b, base), s.p(a + 1.7, b, base), s.p(a + 1.7, b, base + 6.3), s.p(a - 1.7, b, base + 6.3), c, MAT.boards, [0, 0, 0, 3.4, 6.3, 3.4, 6.3, 0]);
  box(m, s, a - 2.4, a + 2.4, f.off, f.off + 2, -2, base - 0.5, STONE, MAT.stone);
}
/** The stepped gable of a guild house, in front of its roof. */
function steps(m: Mesh, s: Spot, hw: number, front: number, top: number, up: number, c: Rgb, mat: number, dull: number): void {
  const n = 5, b0 = front - 0.6, b1 = front + 0.7;
  for (let i = 0; i < n; i += 1) {
    const w = hw * (1 - i / n) + 0.5, y0 = top + (up * i) / n - (i === 0 ? 1 : 0), y1 = top + (up * (i + 1)) / n + 1.4;
    box(m, s, -w, w, b0, b1, y0, y1, c, mat); box(m, s, -w - 0.3, w + 0.3, b0 - 0.3, b1 + 0.3, y1, y1 + 0.6, shift(STONE, 1.12 * dull));
  }
}
function flag(m: Mesh, s: Spot, y: number, c: Rgb, down: boolean): void {
  beam(m, s, [0, 0, y - 1], [0, 0, y + 7], 0.28, DARK);
  if (!down) m.tri(s.p(0.2, 0, y + 6.8), s.p(0.2, 0, y + 3.6), s.p(5.4, 0.6, y + 5.1), c);
}
function sails(m: Mesh, s: Spot, b: number, y: number, r: number, dull: number): void {
  const c = shift(FRAME, dull);
  for (let i = 0; i < 4; i += 1) {
    const x = [0.94, -0.34, -0.94, 0.34][i]!, z = [0.34, 0.94, -0.34, -0.94][i]!, nx = -z, nz = x;
    m.quad(s.p(0, b, y), s.p(x * r, b, y + z * r), s.p(x * r + nx * 0.6, b, y + z * r + nz * 0.6), s.p(nx * 0.6, b, y + nz * 0.6), BEAM);
    m.quad(s.p(x * 3, b + 0.1, y + z * 3), s.p(x * r, b + 0.1, y + z * r), s.p(x * r + nx * 4, b + 0.1, y + z * r + nz * 4), s.p(x * 3 + nx * 4, b + 0.1, y + z * 3 + nz * 4), c, MAT.boards, [0, 0, 14, 0, 14, 4, 0, 4]);
  }
  beam(m, s, [0, b - 4, y], [0, b + 0.8, y], 0.8, BEAM);
}

function extras(m: Mesh, s: Spot, hw: number, hd: number, jut: number, top: number, up: number, ridge: number, look: Look, skin: Rgb, mat: number, cloth: Rgb, shut: boolean, quiet: boolean, fine: boolean, dull: number): void {
  const f = hd + jut, still = shut || quiet;
  const sign = (a: number): void => { beam(m, s, [a, f, 9.4], [a, f + 4.4, 9.4], 0.25, DARK); m.quad(s.p(a, f + 1.4, 5.8), s.p(a, f + 4.2, 5.8), s.p(a, f + 4.2, 9), s.p(a, f + 1.4, 9), shift(cloth, still ? 0.7 : 1)); };
  switch (look.kind) {
    case 'inn': {
      sign(hw - 2);
      if (fine) { for (const a of [1, hw - 5]) { box(m, s, a - 2, a + 2, f + 2, f + 3, 2, 2.6, WOOD); beam(m, s, [a - 1.6, f + 2.5, 0], [a - 1.6, f + 2.5, 2], 0.3, WOOD); beam(m, s, [a + 1.6, f + 2.5, 0], [a + 1.6, f + 2.5, 2], 0.3, WOOD); } round(m, s, hw - 1.2, f + 2, 1.2, 1.2, 0, 3, shift(WOOD, 0.8)); }
      break;
    }
    case 'guild': {
      box(m, s, -1.9, 1.9, -hd * 0.2 - 1.9, -hd * 0.2 + 1.9, ridge - 3, ridge + 6, shift(FRAME, 0.94 * dull)); round(m, s, 0, -hd * 0.2, 3, 0, ridge + 6, ridge + 13, shift(COPPER, dull)); if (!still) m.tri(s.p(0, -hd * 0.2, ridge + 17), s.p(0, -hd * 0.2, ridge + 14), s.p(5, -hd * 0.2, ridge + 15.4), cloth); beam(m, s, [0, -hd * 0.2, ridge + 12], [0, -hd * 0.2, ridge + 17], 0.25, DARK);
      break;
    }
    case 'trade': {
      /* An arcade: a roof on posts before the ground floor, goods below. */
      const n = 3, d = 4.2;
      m.quad(s.p(-hw, f, 9.2), s.p(hw, f, 9.2), s.p(hw, f + d, 7.4), s.p(-hw, f + d, 7.4), shift(cloth, still ? 0.72 : 0.95), MAT.boards, [0, 0, 0, hw * 2, d, hw * 2, d, 0]);
      for (let i = 0; i <= n; i += 1) beam(m, s, [-hw + 0.6 + ((hw * 2 - 1.2) * i) / n, f + d - 0.5, -1], [-hw + 0.6 + ((hw * 2 - 1.2) * i) / n, f + d - 0.5, 7.5], 0.5, WOOD);
      if (fine && !still) { box(m, s, hw - 5, hw - 2.4, f + 0.5, f + 2.8, 0, 2.4, FRESH, MAT.boards); round(m, s, hw - 7, f + 1.8, 1.2, 1.2, 0, 3, WOOD); }
      break;
    }
    case 'store': {
      /* Loading doors one above the other and a beam with a rope. */
      beam(m, s, [0, f - 1, ridge - 2.2], [0, f + 5, ridge - 2.2], 0.55, BEAM); beam(m, s, [0, f + 4.4, top - 2], [0, f + 4.4, ridge - 2.2], 0.16, DARK); if (!still) box(m, s, -1.4, 1.4, f + 3, f + 5.8, top - 5, top - 2.2, FRESH, MAT.boards);
      break;
    }
    case 'scriptorium': {
      const a = hw - 3; box(m, s, a - 3.4, a + 3.4, f - 1, f + 3.2, -1, top + 5, skin, mat); for (const y of [10, top - 3]) pane(m, { s, half: 3, off: f + 3.2 }, a, y, 1.8, 5, 0, shut, null); gableTop(m, s, a, f + 1.1, 4.6, top + 5, 9, shift(SLATE, dull));
      break;
    }
    case 'workshop': {
      /* An open lean-to and a stack of wood. */
      if (fine) { for (let i = 0; i < 3; i += 1) beam(m, s, [hw - 7.5, f + 1.1 + i * 0.1, 0.7 + i * 1.2], [hw - 1.2, f + 1.1 + i * 0.1, 0.7 + i * 1.2], 0.6, FRESH); } sign(0);
      break;
    }
    case 'bakery': { sign(hw - 2.4); box(m, s, hw - 0.4, hw + 1.8, -3.4, 3.4, -1, 9, BRICK[1]!, MAT.brick); break; }
    case 'shop': {
      /* A striped cloth over the window where one buys. */
      const a = 2.4, w = Math.max(3, hw - 3.4);
      for (let i = 0; i < 6; i += 1) { const x0 = a - w + (w * 2 * i) / 6, x1 = a - w + (w * 2 * (i + 1)) / 6; if (!shut) m.quad(s.p(x0, f, 9.2), s.p(x1, f, 9.2), s.p(x1, f + 3.4, 7.2), s.p(x0, f + 3.4, 7.2), i % 2 === 0 ? shift(cloth, quiet ? 0.75 : 1) : shift(FRAME, quiet ? 0.8 : 1)); }
      if (fine && !still) box(m, s, a - w + 0.6, a + w - 0.6, f + 0.4, f + 2.2, 0, 2.6, WOOD, MAT.boards, hex(0xb98a4e));
      break;
    }
    case 'garden': { if (fine) { for (let a = -hw - 2; a <= hw + 2; a += 3) beam(m, s, [a, f + 2.6, -0.5], [a, f + 2.6, 2.6], 0.22, WOOD); beam(m, s, [-hw - 2, f + 2.6, 1.8], [-3.2, f + 2.6, 1.8], 0.2, WOOD); beam(m, s, [3.2, f + 2.6, 1.8], [hw + 2, f + 2.6, 1.8], 0.2, WOOD); } break; }
    default: if (look.lot[1]! > 0.6) sign(hw - 2);
  }
  void up;
}
function gableTop(m: Mesh, s: Spot, a: number, b: number, r: number, y: number, h: number, c: Rgb): void { round(m, s, a, b, r, 0, y, y + h, c, MAT.tiles); }

/** Building land: stakes with a string, stacked bricks and planks, and a pole one sees from far. */
function site(m: Mesh, s: Spot, a0: number, a1: number, b0: number, b1: number, lot: readonly number[], fine: boolean): void {
  const c: readonly (readonly [number, number])[] = [[a0 + 1, b0], [a1 - 1, b0], [a1 - 1, b1], [a0 + 1, b1]];
  c.forEach(([a, b], i) => { beam(m, s, [a, b, -2], [a, b, 4.6], 0.38, FRESH); const [x, y] = c[(i + 1) % 4]!; if (fine) beam(m, s, [a, b, 3.6], [x, y, 3.6], 0.13, hex(0xf4efe2)); });
  const k = lot[0]! > 0.5 ? 1 : -1, a = k * (a1 - 7);
  for (let i = 0; i < 3; i += 1) box(m, s, a - 3 + i * 0.7, a + 3 - i * 0.7, b0 + 4, b0 + 7.5, i * 1.3 - (i === 0 ? 2 : 0), (i + 1) * 1.3, BRICK[(i + 1) % 6]!, MAT.brick);
  for (let i = 0; i < 3; i += 1) box(m, s, -a - 4.5, -a + 4.5, b0 + 4 + i * 0.2, b0 + 6.6, i * 0.8 - (i === 0 ? 2 : 0), (i + 1) * 0.8, FRESH, MAT.boards);
  const p = -k * (a1 - 3), q = b1 - 2;
  beam(m, s, [p, q, -2], [p, q, 21], 0.42, FRESH);
  m.quad(s.p(p + 0.4, q, 20.6), s.p(p + 0.4, q, 14.8), s.p(p + 8.4, q + 0.8, 15.6), s.p(p + 8.4, q + 0.8, 19.8), hex(0xffc23a)); m.quad(s.p(p + 0.4, q, 18.5), s.p(p + 0.4, q, 16.9), s.p(p + 8.4, q + 0.9, 17), s.p(p + 8.4, q + 0.9, 18.4), hex(0x1c7c86));
}

/** Walls without a roof: one looks in from above, on beams laid across. */
function shell(m: Mesh, s: Spot, hw: number, hd: number, h0: number, h1: number, c: Rgb, mat: number): void {
  const t = 1.1, rim = shift(c, 1.08), deep = Math.max(h0, h1 - 5);
  for (const [a0, a1, b0, b1] of [[-hw, hw, hd - t, hd], [-hw, hw, -hd, -hd + t], [-hw, -hw + t, -hd + t, hd - t], [hw - t, hw, -hd + t, hd - t]] as const) box(m, s, a0, a1, b0, b1, h0, h1, c, mat, rim);
  m.quad(s.p(-hw, -hd, deep), s.p(hw, -hd, deep), s.p(hw, hd, deep), s.p(-hw, hd, deep), shift(WOOD, 0.5), MAT.boards, [-hw, -hd, hw, -hd, hw, hd, -hw, hd]);
  const n = Math.max(2, Math.round(hw / 2.6));
  for (let i = 1; i < n; i += 1) { const a = -hw + (hw * 2 * i) / n; beam(m, s, [a, -hd + 0.3, h1 - 0.7], [a, hd - 0.3, h1 - 0.7], 0.45, FRESH); }
}

/** Poles, planks and a ladder round walls that are not finished. */
export function scaffold(m: Mesh, s: Spot, hw: number, hd: number, top: number, fine: boolean, lot: readonly number[]): void {
  const o = 2.6, A = hw + o, B = hd + o, high = top + 6;
  for (const [x0, y0, x1, y1] of [[-A, B, A, B], [A, B, A, -B], [-A, -B, -A, B]] as const) {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 8.5));
    for (let i = 0; i <= n; i += 1) { const a = x0 + ((x1 - x0) * i) / n, b = y0 + ((y1 - y0) * i) / n; beam(m, s, [a, b, -2], [a, b, high - (i % 2) * 2], 0.34, FRESH); }
    for (let y = 8; y < high - 2; y += 8) {
      beam(m, s, [x0, y0, y], [x1, y1, y], 0.26, FRESH);
      const ix = x0 === x1 ? -Math.sign(x0) * 2.1 : 0, iy = y0 === y1 ? -Math.sign(y0) * 2.1 : 0;
      m.quad(s.p(x0, y0, y + 0.3), s.p(x1, y1, y + 0.3), s.p(x1 + ix, y1 + iy, y + 0.3), s.p(x0 + ix, y0 + iy, y + 0.3), shift(FRESH, 0.9), MAT.boards, [0, 0, Math.hypot(x1 - x0, y1 - y0), 0, Math.hypot(x1 - x0, y1 - y0), 2, 0, 2]);
      if (fine) beam(m, s, [x0, y0, y + 3], [x1, y1, y + 3], 0.18, FRESH);
    }
  }
  if (fine) { const a = lot[0]! > 0.5 ? hw * 0.5 : -hw * 0.5; for (const d of [-1, 1]) beam(m, s, [a + d, B + 2.6, -1], [a + d, B + 0.3, 9.5], 0.22, WOOD); for (let y = 1; y < 9; y += 1.6) beam(m, s, [a - 1, B + 2.5 - (y / 9.5) * 2.2, y], [a + 1, B + 2.5 - (y / 9.5) * 2.2, y], 0.16, WOOD); }
  box(m, s, -hw - 0.5, -hw + 3.5, B + 1.4, B + 4, -1, 2, BRICK[1]!, MAT.brick);
}

/* -- The market ------------------------------------------------------------------------------------------------------------- */

/** A stall looking at the middle: posts, a striped cloth, a table with goods. */
export function stall(m: Mesh, s: Spot, c: number, still: boolean, fine: boolean): void {
  const cloth = CLOTH[c % 8]!, w = 3.6, d = 2.5;
  for (const a of [-w, w]) { beam(m, s, [a, d, -1], [a, d, 6.2], 0.24, WOOD); beam(m, s, [a, -d, -1], [a, -d, 7.6], 0.24, WOOD); }
  for (let i = 0; i < 5; i += 1) { const x0 = -w - 0.5 + ((w * 2 + 1) * i) / 5, x1 = x0 + (w * 2 + 1) / 5; m.quad(s.p(x0, -d - 0.5, 7.8), s.p(x1, -d - 0.5, 7.8), s.p(x1, d + 1, 6), s.p(x0, d + 1, 6), i % 2 === 0 ? shift(cloth, still ? 0.7 : 1) : shift(FRAME, still ? 0.8 : 1)); }
  box(m, s, -w + 0.2, w - 0.2, 0.2, d - 0.2, -1, 2.9, WOOD, MAT.boards, shift(WOOD, 1.15));
  if (!still && fine) for (let i = 0; i < 4; i += 1) round(m, s, -2.6 + i * 1.7, 1.2, 0.6, 0.4, 2.9, 3.7, CLOTH[(c + i * 3) % 8]!);
}

/** The well in the middle of a market. */
export function well(m: Mesh, s: Spot): void {
  round(m, s, 0, 0, 5.4, 5.4, -2, 0.7, shift(STONE, 1.05), MAT.stone); m.quad(s.p(-4.2, -3.2, 0.75), s.p(4.2, -3.2, 0.75), s.p(4.2, 3.2, 0.75), s.p(-4.2, 3.2, 0.75), shift(STONE, 1.1));
  round(m, s, 0, 0, 3, 3, 0.7, 3.4, STONE, MAT.stone); round(m, s, 0, 0, 3, 2.3, 3.4, 3.5, shift(STONE, 1.15)); round(m, s, 0, 0, 2.3, 0, 3.1, 3.05, hex(0x3b5f78));
  for (const a of [-2.7, 2.7]) beam(m, s, [a, 0, 3], [a, 0, 9], 0.35, BEAM);
  gable(m, s, -3.1, 3.1, -2.4, 2.4, 9, 2.6, false, TILES[0]!, MAT.tiles, WOOD, MAT.boards, 0.6);
}

/** The hall on the market of a city that is the seat of the lands around: brick, a stepped gable on both sides, a tower with a clock. `great`: the town hall of the whole world. */
export function hall(m: Mesh, s: Spot, low: number, great: boolean): number {
  const w = great ? 15 : 11, d = great ? 10 : 8, h = great ? 27 : 19, up = w * 1.05, c = BRICK[1]!;
  box(m, s, -w - 1, w + 1, -d - 1, d + 1, low - 3, 1.8, STONE, MAT.stone); box(m, s, -w, w, -d, d, 1.8, h, c, MAT.brick); gable(m, s, -w, w, -d, d, h, up, true, TILES[1]!, MAT.tiles, c, MAT.brick, 0.5);
  steps(m, s, w, d, h, up, c, MAT.brick, 1); steps(m, new Spot(s.x, s.y, s.z, -s.dx, -s.dy), w, d, h, up, c, MAT.brick, 1);
  const back = new Spot(s.x, s.y, s.z, -s.dx, -s.dy);
  for (const side of [s, back]) { const f = { s: side, half: w, off: d }; for (let y = 10; y < h - 5; y += 8) for (let a = -w + 3.4; a < w - 2; a += 4.4) pane(m, f, a, y, 2.4, 5, 2, false, null); doorOf(m, f, 0, 1.8, false); }
  const r = great ? 4.4 : 3.2, t = h + up + (great ? 20 : 9), b = -d * 0.1;
  box(m, s, -r, r, b - r, b + r, h, t, shift(c, 1.06), MAT.brick); box(m, s, -r - 0.7, r + 0.7, b - r - 0.7, b + r + 0.7, t, t + 1.2, FRAME);
  for (const k of [1, -1]) { const y = t - r * 1.5, q = b + k * (r + 0.15); for (let i = 0; i < 8; i += 1) { const j = (i + 1) % 8; m.tri(s.p(0, q, y), s.p(C8[i]! * r * 0.72, q, y + S8[i]! * r * 0.72), s.p(C8[j]! * r * 0.72, q, y + S8[j]! * r * 0.72), FRAME, 0, undefined, 0.5); } beam(m, s, [0, q + k * 0.2, y], [0, q + k * 0.2, y + r * 0.55], 0.22, DARK); beam(m, s, [0, q + k * 0.2, y], [r * 0.4, q + k * 0.2, y], 0.22, DARK); }
  round(m, s, 0, b, r * 1.25, r * 0.5, t + 1.2, t + 1.2 + r * 1.5, COPPER); round(m, s, 0, b, r * 0.5, 0, t + 1.2 + r * 1.5, t + r * 4.2, COPPER);
  const y = t + r * 4; beam(m, s, [0, b, y - 1], [0, b, y + 6], 0.25, DARK); m.tri(s.p(0.2, b, y + 5.8), s.p(0.2, b, y + 2.6), s.p(6, b + 0.4, y + 4.1), CLOTH[great ? 0 : 1]!);
  return y;
}
/** A bridge of beams over a brook: a deck, rails and posts. */
export function bridge(m: Mesh, s: Spot, long: number, half: number): void {
  const n = 5; for (let i = 0; i < n; i += 1) { const b0 = -long + (long * 2 * i) / n, b1 = b0 + (long * 2) / n, a = (v: number): number => 2.6 * (1 - (v / long) ** 2); m.quad(s.p(-half, b0, a(b0)), s.p(half, b0, a(b0)), s.p(half, b1, a(b1)), s.p(-half, b1, a(b1)), WOOD, MAT.boards, [b0, 0, b0, half * 2, b1, half * 2, b1, 0]); for (const k of [-half, half]) { beam(m, s, [k, b0, a(b0) + 3], [k, b1, a(b1) + 3], 0.3, BEAM); beam(m, s, [k, b0, -9], [k, b0, a(b0) + 3.2], 0.34, BEAM); m.quad(s.p(k, b0, a(b0) - 1.2), s.p(k, b1, a(b1) - 1.2), s.p(k, b1, a(b1)), s.p(k, b0, a(b0)), shift(WOOD, 0.75)); } }
}
