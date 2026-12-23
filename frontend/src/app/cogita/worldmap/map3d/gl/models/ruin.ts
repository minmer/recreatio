/**
 * 2026-12-22 (workbench order C.8, ledger L1, L2, L7, L8) — THE LABORATORY ON THE MAP: ONE HOUSE, a ruin that is rebuilt in ten
 * stages. It replaces the fortress (no walls that fall, no seals, no defenders). The SAME house for every laboratory and subject; the
 * logic (`model/labStage.ts`) gives only a number, the look is this file and can be exchanged without touching the logic.
 * <code>
 *   ruinPieces(stage)   pure: the pieces of the house at a stage (0–10, also between two stages while it is being built: the pieces of
 *                       the next stage grow in, those it removes shrink away) in unit coordinates — footprint about ±1, x east,
 *                       y up, z south (the door faces south); the idea of the owner's sketch
 *                       (documentation/world-map/labor-ruine-10-etappen.svg). 2026-12-23 (owner: "make it transparent, so that the
 *                       grass is visible"): NO GROUND OF ITS OWN at any stage — no plate under the site; the map's grass shows round
 *                       and between the stones, and from 2 on the foundation is only the house's footprint under its walls
 *     0  the ruin: broken walls, rubble, stones and grass everywhere     6  openings for the windows and the door
 *     1  cleared, stumps left, plot marked out, stones piled              7  the beams of the roof
 *     2  a clean new foundation course (paler than 1)                     8  the roof is closed (and its chimney)
 *     3  a scaffold stands on one corner (west, south-west)               9  the scaffold is gone, windows and door are in
 *     4  the walls are half up                                           10  finished: light in the windows, smoke, a flag, trees
 *     5  the walls are up
 *   createRuins(parent, U, tier) → { update(list, pal), dispose() }
 *                       one RuinDraw per laboratory: the lab, its foot on the terrain, its stage now (the animation's, a fraction
 *                       while building), how grey (dim)
 * </code>
 * Draw calls: at most 4 for any number of laboratories (blocks · roofs · cones · puffs, each one instanced mesh; the fortress took 6).
 * Colours only from the map's palette (matt stone, wood, roof, grass of the map).
 */

import { BoxGeometry, BufferGeometry, ConeGeometry, Euler, Float32BufferAttribute, Group, IcosahedronGeometry, Matrix4, type Object3D } from 'three';
import type { M3Lab, M3Palette, M3Tier, Rgb } from '../../m3Types';
import { labSize } from '../../m3Model';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, rgb01, rolesOf, type LightUniforms } from '../m3Kit';

/* -- The pieces (pure) -------------------------------------------------------------------------------------------------------------- */

/** The unit shapes: a box (base at 0), a gable roof (ridge along x, apex at 1), a cone (base at 0), a puff (a ball resting on 0). */
export type RuinShape = 'block' | 'roof' | 'cone' | 'puff';
/** What colour a piece takes from the palette. */
export type RuinTone = 'ruin' | 'stone' | 'newStone' | 'base' | 'line' | 'wood' | 'roof' | 'grass' | 'leaf' | 'trunk' | 'dark' | 'glass' | 'light' | 'cloth' | 'smoke';

export interface RuinPiece {
  readonly shape: RuinShape;
  readonly x: number; readonly y: number; readonly z: number;
  readonly sx: number; readonly sy: number; readonly sz: number;
  /** Turns: about the vertical (yaw), then about x (tilt), then about z (roll), radians. */
  readonly yaw: number; readonly tilt: number; readonly roll: number;
  readonly tone: RuinTone;
  /** 0 … 1: how much it shines by itself (the windows' light, the flag). */
  readonly glow: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
/** How far stage `k` has come at `s` (0 before it begins, 1 once it stands). */
const reach = (s: number, k: number): number => ease(clamp01(s - (k - 1)));
/** A fixed sequence of numbers (the same for every laboratory: nothing depends on where it stands). */
const fixed = (i: number): number => { const h = Math.sin(i * 12.9898 + 4.1414) * 43758.5453; return h - Math.floor(h); };

/**
 * The house: half width (x), half depth (z), wall thickness, wall height, foundation height, roof height, eaves. 2026-12-23 (owner: "a
 * similar size like the towers"): walls and roof raised (0.42 → 0.6, 0.3 → 0.46) — with `LAB.half` world units per unit its walls are
 * a tower's width and its ridge (P + H + R = 1.145) an ordinary tower's height; the plot (`PLOT`) hugs it: its corners stay inside the
 * flat pad (`LAB.flat`), never on a neighbour's slope.
 */
export const HOUSE = { A: 0.56, B: 0.4, T: 0.075, H: 0.6, P: 0.085, R: 0.46, O: 0.07 } as const;
/** The plot: half width, half depth, its shift to the south (the door's side) — where the rubble and the grass of the ruin lie. It has
    no ground of its own (2026-12-23): the map's grass is its ground. */
export const PLOT = { X: 0.76, Z: 0.6, S: 0.04 } as const;
/** 2026-12-23 — how far the foundation course reaches beyond the walls (each side): the house's own footprint, never a plate. */
export const FOOT_LIP = 0.012;

interface Opening { readonly at: number; readonly w: number; readonly lo: number; readonly hi: number; readonly door?: boolean }
/** The openings of each wall (along its length; heights from the foundation's top). */
const FACES: readonly { readonly axis: 'x' | 'z'; readonly side: 1 | -1; readonly openings: readonly Opening[] }[] = [
  { axis: 'x', side: 1, openings: [{ at: -0.33, w: 0.16, lo: 0.16, hi: 0.44 }, { at: 0, w: 0.16, lo: 0, hi: 0.4, door: true }, { at: 0.33, w: 0.16, lo: 0.16, hi: 0.44 }] },
  { axis: 'x', side: -1, openings: [{ at: -0.25, w: 0.16, lo: 0.16, hi: 0.44 }, { at: 0.25, w: 0.16, lo: 0.16, hi: 0.44 }] },
  { axis: 'z', side: -1, openings: [{ at: 0, w: 0.15, lo: 0.16, hi: 0.44 }] },
  { axis: 'z', side: 1, openings: [{ at: 0, w: 0.15, lo: 0.16, hi: 0.44 }] }
];

/** The broken walls of the ruin: face, from, to (along it), height. */
const BROKEN: readonly (readonly [number, number, number, number])[] = [
  [0, -0.56, -0.24, 0.3], [0, 0.06, 0.22, 0.12], [0, 0.4, 0.56, 0.2],
  [1, -0.56, 0.08, 0.36], [1, -0.56, -0.22, 0.42], [1, 0.3, 0.56, 0.17],
  [2, -0.33, 0.1, 0.38], [2, 0.1, 0.33, 0.21],
  [3, -0.33, -0.08, 0.15]
];

/** The stone piles: where, how big (blocks per side of the lowest layer), the stage at which they are used up. */
const PILES: readonly { readonly x: number; readonly z: number; readonly n: number; readonly gone: number }[] = [
  { x: 0.8, z: 0.3, n: 3, gone: 9 }, { x: 0.8, z: -0.26, n: 3, gone: 5 }, { x: -0.3, z: -0.6, n: 2, gone: 4 }
];

/**
 * THE HOUSE AT A STAGE: every piece in unit coordinates. `stage` may lie between two stages while they are built (3.4: the walls of
 * stage 4 are rising). The same stage gives exactly the same pieces, for every laboratory.
 */
export function ruinPieces(stage: number): RuinPiece[] {
  const s = Math.max(0, Math.min(10, Number.isFinite(stage) ? stage : 0));
  const { A, B, T, H, P, R, O } = HOUSE;
  const out: RuinPiece[] = [];
  const add = (shape: RuinShape, x: number, y: number, z: number, sx: number, sy: number, sz: number, tone: RuinTone, o: { yaw?: number; tilt?: number; roll?: number; glow?: number } = {}) => {
    if (sx <= 1e-4 || sy <= 1e-4 || sz <= 1e-4) return;
    out.push({ shape, x, y, z, sx, sy, sz, yaw: o.yaw ?? 0, tilt: o.tilt ?? 0, roll: o.roll ?? 0, tone, glow: o.glow ?? 0 });
  };
  /* A wall block between `a` and `b` along a face, from `y0` to `y1` above the foundation. */
  const wallBlock = (face: number, a: number, b: number, y0: number, y1: number, tone: RuinTone) => {
    if (b - a <= 1e-4 || y1 - y0 <= 1e-4) return;
    const f = FACES[face]!, mid = (a + b) / 2, len = b - a;
    if (f.axis === 'x') add('block', mid, P + y0, f.side * (B - T / 2), len, y1 - y0, T, tone);
    else add('block', f.side * (A - T / 2), P + y0, mid, T, y1 - y0, len, tone);
  };
  const faceSpan = (face: number): [number, number] => (FACES[face]!.axis === 'x' ? [-A, A] : [-B + T, B - T]);

  const cleared = reach(s, 1), found = reach(s, 2), scaffold = reach(s, 3) * (1 - reach(s, 9));
  const finished = reach(s, 10);

  /* 2026-12-23 (owner: "make it transparent, so that the grass is visible"): no plot of ground under the house at any stage (it was
     a square slab: overgrown, bare earth, a lawn) — the map's own grass is the ground; only a soft contact shadow lies under it (`m3Gl`). */

  /*
    0 → 1: the loose tops of the broken walls are taken down (the stumps stay, cleaned, about a third as high), the plot is marked out
    with pegs and a line; 2: the stumps are gone and a clean new foundation course lies where the walls will stand — the house's own
    footprint, a solid and paler block where 1 had thin dark stumps, so that 1 and 2 differ from far away too.
  */
  if (found < 1) {
    BROKEN.forEach(([face, a, b, h]) => {
      const [lo, hi] = faceSpan(face);
      const hh = h + (Math.min(h, 0.06 + h * 0.3) - h) * cleared;
      const k = 1 - found;
      wallBlock(face, Math.max(lo, a), Math.min(hi, b), -P, -P + (hh + P) * k, cleared > 0.5 ? 'stone' : 'ruin');
      /* A ragged top: a smaller stone on the higher pieces. */
      if (h > 0.2 && cleared < 1) wallBlock(face, Math.max(lo, a) + (b - a) * 0.15, Math.max(lo, a) + (b - a) * 0.45, hh - P * 0.2, hh + 0.05 * (1 - cleared), 'ruin');
    });
    /* The plot marked out: a peg at each corner, a line between them (stage 1 only). */
    const mark = cleared * (1 - found);
    if (mark > 0) {
      const mx = A + 0.05, mz = B + 0.05;
      for (const [x, z] of [[-mx, -mz], [mx, -mz], [-mx, mz], [mx, mz]] as const) add('block', x, 0, z, 0.03, 0.09 * mark, 0.03, 'wood');
      for (const z of [-mz, mz]) add('block', 0, 0.07 * mark, z, 2 * mx, 0.008, 0.008, 'line');
      for (const x of [-mx, mx]) add('block', x, 0.07 * mark, 0, 0.008, 0.008, 2 * mz, 'line');
    }
  }
  if (found > 0) {
    const F = P, wx = (2 * A + 2 * FOOT_LIP) * (0.8 + 0.2 * found), wz = (2 * B + 2 * FOOT_LIP) * (0.8 + 0.2 * found);
    add('block', 0, -0.02, 0, wx, (F + 0.02) * found, wz, 'newStone');
    /* Its course of stones: a darker joint line round it. */
    add('block', 0, -0.02 + (F + 0.02) * found * 0.45, 0, wx + 0.006, 0.01 * found, wz + 0.006, 'base');
  }

  /* Rubble and grass: everywhere at 0, gone when cleared. */
  const wild = 1 - cleared;
  if (wild > 0) {
    for (let i = 0; i < 14; i += 1) {
      const r = 0.25 + 0.7 * fixed(i), a = fixed(i + 40) * Math.PI * 2, sz = 0.06 + 0.07 * fixed(i + 80);
      add('block', Math.cos(a) * r * PLOT.X, -0.01, PLOT.S + Math.sin(a) * r * (PLOT.Z - 0.08), sz * 1.3 * wild, sz * 0.75 * wild, sz * wild, 'ruin', { yaw: fixed(i + 120) * 3, tilt: (fixed(i + 160) - 0.5) * 0.9, roll: (fixed(i + 200) - 0.5) * 0.7 });
    }
    for (let i = 0; i < 24; i += 1) {
      const x = (fixed(i + 300) * 2 - 1) * (PLOT.X - 0.05), z = PLOT.S + (fixed(i + 340) * 2 - 1) * (PLOT.Z - 0.08), h = (0.07 + 0.09 * fixed(i + 380)) * wild;
      add('cone', x, -0.01, z, 0.07 + 0.05 * fixed(i + 420), h, 0.07 + 0.05 * fixed(i + 460), 'grass', { yaw: fixed(i) * 3 });
    }
  }

  /* 1 … : the stones piled up beside the plot, used up while the walls rise. */
  PILES.forEach((p, i) => {
    const k = reach(s, 1) * (1 - reach(s, p.gone));
    if (k <= 0) return;
    const c = 0.075;
    for (let layer = 0; layer < p.n; layer += 1) {
      const n = p.n - layer;
      for (let u = 0; u < n; u += 1) for (let v = 0; v < Math.max(1, n - 1); v += 1) {
        add('block', p.x + (u - (n - 1) / 2) * c * 1.05, layer * c * 0.85 * k, p.z + (v - (Math.max(1, n - 1) - 1) / 2) * c * 1.1, c * k, c * 0.8 * k, c * k, 'stone', { yaw: (fixed(i * 31 + layer * 7 + u * 3 + v) - 0.5) * 0.4 });
      }
    }
  });

  /* 3 … 9: the scaffold (as in the sketch: on one corner, not round the house) — along the west wall and the west part of the south
     wall, poles, two rows of planks, a brace; the door and the east of the house stay free. */
  if (scaffold > 0) {
    const ox = A + 0.1, oz = B + 0.1, ph = (H + 0.2) * scaffold, pw = 0.03, sx = -0.2;
    const poles: [number, number][] = [[-ox, -oz], [-ox, 0], [-ox, oz], [sx, oz]];
    for (const [x, z] of poles) add('block', x, 0, z, pw, ph, pw, 'wood');
    for (const y of [0.3, 0.62]) {
      if (y > ph) continue;
      add('block', -ox, y, 0, 0.08, 0.022, 2 * oz + 0.04, 'wood');
      add('block', (sx - ox) / 2, y, oz, sx + ox + 0.04, 0.022, 0.08, 'wood');
    }
    add('block', -ox - 0.005, 0.02, -oz, 0.022, Math.hypot(2 * oz, 0.6) * scaffold, 0.022, 'wood', { tilt: Math.atan2(2 * oz, 0.6) });
  }

  /* 4: the walls half up, 5: up; 6: the openings appear in them (they grow from nothing). */
  const wallH = H * (0.5 * reach(s, 4) + 0.5 * reach(s, 5));
  const open = reach(s, 6);
  if (wallH > 1e-3) {
    FACES.forEach((f, face) => {
      const [lo, hi] = faceSpan(face);
      const tone: RuinTone = 'newStone';
      if (open <= 0) { wallBlock(face, lo, hi, 0, wallH, tone); return; }
      let x = lo;
      for (const o of f.openings) {
        const w = o.w * open, mid = (o.lo + o.hi) / 2, half = ((o.hi - o.lo) / 2) * open;
        const y0 = o.door === true ? 0 : mid - half, y1 = o.door === true ? o.hi * open : mid + half;
        const a = o.at - w / 2, b = o.at + w / 2;
        wallBlock(face, x, a, 0, wallH, tone);
        if (y0 > 0) wallBlock(face, a, b, 0, Math.min(y0, wallH), tone);
        if (y1 < wallH) wallBlock(face, a, b, y1, wallH, tone);
        x = b;
      }
      wallBlock(face, x, hi, 0, wallH, tone);
    });
    /* 5: the walls closed by a darker ring course on top (from far away the full walls read as a dark outline, the half ones not). */
    const ring = reach(s, 5);
    if (ring > 0) FACES.forEach((_, face) => { const [lo, hi] = faceSpan(face); wallBlock(face, lo, hi, wallH, wallH + 0.025 * ring, 'base'); });
    /* The openings' depth: dark until 9, then a window (glass, lit at 10) or the door. */
    if (open > 0) {
      const fill = reach(s, 9);
      FACES.forEach((f) => {
        for (const o of f.openings) {
          const w = o.w * open, y0 = o.door === true ? 0 : (o.lo + o.hi) / 2 - ((o.hi - o.lo) / 2) * open, h = o.door === true ? o.hi * open : (o.hi - o.lo) * open;
          const inset = fill > 0.5 ? T * 0.45 : T * 0.85;
          const tone: RuinTone = fill <= 0.5 ? 'dark' : o.door === true ? 'wood' : finished > 0.5 ? 'light' : 'glass';
          const glow = tone === 'light' ? 0.95 * finished : 0;
          if (f.axis === 'x') add('block', o.at, P + y0, f.side * (B - inset), w, h, 0.012, tone, { glow });
          else add('block', f.side * (A - inset), P + y0, o.at, 0.012, h, w, tone, { glow });
          /* The windows' cross bar (9 …). */
          if (fill > 0.5 && o.door !== true) {
            if (f.axis === 'x') add('block', o.at, P + y0 + h / 2 - 0.006, f.side * (B - inset + 0.004 * f.side), w, 0.012, 0.016, 'wood');
            else add('block', f.side * (A - inset + 0.004 * f.side), P + y0 + h / 2 - 0.006, o.at, 0.016, 0.012, w, 'wood');
          }
        }
      });
    }
  }

  /* 7: the beams of the roof — wall plates, a ridge beam, pairs of rafters coming one after another from west to east. */
  const beams = reach(s, 7);
  const top = P + H;
  if (beams > 0) {
    const run = B + O, len = Math.hypot(run, R), pitch = Math.atan2(R, run);
    for (const z of [-1, 1]) add('block', 0, top, z * (B - T / 2), 2 * A, 0.025 * beams, 0.05, 'wood');
    add('block', 0, top + R * beams - 0.03, 0, (2 * A + 2 * O) * beams, 0.035, 0.04, 'wood');
    const n = 7;
    for (let i = 0; i < n; i += 1) {
      const k = clamp01((beams * (n + 2) - i) / 3), x = -A - O * 0.5 + (i * (2 * A + O)) / (n - 1);
      if (k <= 0) continue;
      for (const side of [-1, 1]) {
        /* From the eave (outside the wall) up to the ridge: a thin block turned about x, just under the roof's plane (the roof of 8
           covers it without stripes). */
        add('block', x, top - 0.03 * Math.cos(pitch), side * (run - 0.03 * Math.sin(pitch)), 0.035, len * k, 0.035, 'wood', { tilt: -side * (Math.PI / 2 - pitch) });
      }
    }
  }
  /* 8: the roof closes (it slides up from the eaves), with its chimney. */
  const roof = reach(s, 8);
  if (roof > 0) {
    add('roof', 0, top - 0.01, 0, 2 * A + 2 * O, R * roof + 0.012, 2 * (B + O) * (0.92 + 0.08 * roof), 'roof');
    add('block', 0.3, top + R * 0.35, -0.12, 0.075, (R * 0.5 + 0.06) * roof, 0.075, 'stone');
  }

  /* 10: smoke from the chimney, a flag on the ridge, trees, a path to the door. */
  if (finished > 0) {
    for (let i = 0; i < 3; i += 1) {
      const k = clamp01(finished * 3 - i);
      add('puff', 0.3 + 0.04 * i, top + R * 0.85 + 0.06 + i * 0.1, -0.12 - 0.05 * i, (0.07 + 0.035 * i) * k, (0.06 + 0.03 * i) * k, (0.07 + 0.035 * i) * k, 'smoke', { glow: 0.3 });
    }
    add('block', -A - O * 0.4, top + R - 0.04, 0, 0.02, 0.38 * finished, 0.02, 'trunk');
    add('block', -A - O * 0.4 + 0.1, top + R + 0.22 * finished, 0, 0.18 * finished, 0.1 * finished, 0.012, 'cloth', { glow: 0.25 });
    const trees: [number, number, number][] = [[-0.95, -0.34, 1], [0.97, -0.46, 0.85], [-0.9, 0.5, 0.7]];
    for (const [x, z, k] of trees) {
      const g = finished * k;
      add('block', x, 0, z, 0.035, 0.12 * g, 0.035, 'trunk');
      add('cone', x, 0.08 * g, z, 0.26 * g, 0.3 * g, 0.26 * g, 'leaf');
      add('cone', x, 0.24 * g, z, 0.19 * g, 0.26 * g, 0.19 * g, 'leaf');
    }
    for (let i = 0; i < 3; i += 1) add('block', 0, 0.002, B + 0.1 + i * 0.13, 0.1 * finished, 0.012, 0.08, 'stone', { yaw: (fixed(i + 600) - 0.5) * 0.5 });
  }
  return out;
}

/* -- The GL kit -------------------------------------------------------------------------------------------------------------------- */

export interface RuinDraw { readonly l: M3Lab; readonly foot: number; readonly dimK?: number; readonly stage: number }

/** The roof's unit shape: a gable prism, ridge along x at height 1, eaves at z = ±0.5. */
function roofGeo(): BufferGeometry {
  const v = (x: number, y: number, z: number) => [x, y, z];
  const tri = (...p: number[][]) => p.flat();
  const a = v(-0.5, 0, 0.5), b = v(0.5, 0, 0.5), c = v(0.5, 1, 0), d = v(-0.5, 1, 0), e = v(0.5, 0, -0.5), f = v(-0.5, 0, -0.5);
  const pos = [
    ...tri(a, b, c), ...tri(a, c, d),
    ...tri(e, f, d), ...tri(e, d, c),
    ...tri(f, a, d), ...tri(b, e, c)
  ];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const lum = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** The colour of a tone in this palette. */
export function toneColour(pal: M3Palette, tone: RuinTone): Rgb {
  const roles = rolesOf(pal), stone = roles[ROLE.stone]!;
  switch (tone) {
    case 'ruin': return mixRgb(mixRgb(stone, pal.ink, 0.12), pal.tree, 0.16);
    case 'stone': return stone;
    case 'newStone': return mixRgb(mixRgb(stone, roles[ROLE.sand]!, 0.45), pal.surface, 0.12);
    case 'base': return mixRgb(stone, pal.ink, 0.18);
    case 'line': return mixRgb(pal.surface, [255, 255, 255], 0.4);
    case 'wood': return roles[ROLE.wood]!;
    case 'roof': return roles[ROLE.roof]!;
    case 'grass': return mixRgb(pal.tree, pal.treeLight, 0.45);
    case 'leaf': return pal.tree;
    case 'trunk': return pal.trunk;
    /* The inside of an opening: always darker than the wall (the ink is light on a dark map). */
    case 'dark': return mixRgb(lum(pal.ink) < lum(pal.land) ? pal.ink : pal.land, [0, 0, 0], 0.55);
    case 'glass': return mixRgb(pal.ink, pal.sky, 0.55);
    case 'light': return [255, 208, 122];
    case 'cloth': return pal.lit;
    case 'smoke': return mixRgb(pal.surface, pal.sky, 0.35);
    default: return stone;
  }
}

const SHAPES: readonly RuinShape[] = ['block', 'roof', 'cone', 'puff'];

export function createRuins(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const seg = tier === 'phone' ? 5 : 6;
  const geos: Record<RuinShape, BufferGeometry> = {
    block: merged([{ geo: new BoxGeometry(1, 1, 1), at: at().makeTranslation(0, 0.5, 0), part: 0 }]),
    roof: merged([{ geo: roofGeo(), part: 0 }]),
    cone: merged([{ geo: new ConeGeometry(0.5, 1, seg, 1), at: at().makeTranslation(0, 0.5, 0), part: 0 }]),
    puff: merged([{ geo: new IcosahedronGeometry(0.5, 0), at: at().makeTranslation(0, 0.5, 0), part: 0 }])
  };
  const insts: Record<RuinShape, Inst> = {
    block: new Inst(group, geos.block, kitMaterial(U), { aCol: 4 }, 256),
    roof: new Inst(group, geos.roof, kitMaterial(U), { aCol: 4 }, 16),
    cone: new Inst(group, geos.cone, kitMaterial(U), { aCol: 4 }, 128),
    puff: new Inst(group, geos.puff, kitMaterial(U), { aCol: 4 }, 16)
  };
  const m = new Matrix4(), r = new Matrix4(), e = new Euler(0, 0, 0, 'YXZ');
  /* The pieces of a stage are the same for every laboratory: computed once per (rounded) stage. */
  const cache = new Map<number, RuinPiece[]>();
  const piecesAt = (stage: number): RuinPiece[] => {
    const k = Math.round(stage * 100) / 100;
    let p = cache.get(k);
    if (p === undefined) { p = ruinPieces(k); if (cache.size > 64) cache.clear(); cache.set(k, p); }
    return p;
  };
  let palKey = '';
  let tones = new Map<RuinTone, Rgb>();

  return {
    group,
    update(list: readonly RuinDraw[], pal: M3Palette): void {
      if (pal.key !== palKey) { palKey = pal.key; tones = new Map(); }
      const tone = (t: RuinTone): Rgb => { let c = tones.get(t); if (c === undefined) { c = toneColour(pal, t); tones.set(t, c); } return c; };
      const all = list.map((d) => ({ d, pieces: piecesAt(d.stage) }));
      const need: Record<RuinShape, number> = { block: 0, roof: 0, cone: 0, puff: 0 };
      for (const a of all) for (const p of a.pieces) need[p.shape] += 1;
      for (const k of SHAPES) insts[k].ensure(need[k]);
      const n: Record<RuinShape, number> = { block: 0, roof: 0, cone: 0, puff: 0 };
      for (const { d, pieces } of all) {
        const l = d.l, u = labSize(l).half, dimK = 0.55 * (d.dimK ?? (l.dim ? 1 : 0));
        for (const p of pieces) {
          const inst = insts[p.shape], i = n[p.shape];
          /* World: the lab's place on the terrain (y north → three −z), the house scaled by its footprint, then the piece. */
          m.makeTranslation(l.x + p.x * u, d.foot + p.y * u, -l.y + p.z * u);
          if (p.yaw !== 0 || p.tilt !== 0 || p.roll !== 0) { e.set(p.tilt, -p.yaw, p.roll, 'YXZ'); m.multiply(r.makeRotationFromEuler(e)); }
          m.multiply(r.makeScale(p.sx * u, p.sy * u, p.sz * u));
          inst.setMatrix(i, m);
          inst.set('aCol', i, ...rgb01(mixRgb(tone(p.tone), pal.floor, dimK)), p.glow * (1 - dimK));
          n[p.shape] = i + 1;
        }
      }
      for (const k of SHAPES) insts[k].commit(n[k]);
    },
    /** Instances drawn now, per shape (the checks count them). */
    counts(): Readonly<Record<RuinShape, number>> { return { block: insts.block.mesh.count, roof: insts.roof.mesh.count, cone: insts.cone.mesh.count, puff: insts.puff.mesh.count }; },
    dispose(): void { for (const k of SHAPES) insts[k].dispose(); parent.remove(group); }
  };
}

export type RuinKit = ReturnType<typeof createRuins>;
