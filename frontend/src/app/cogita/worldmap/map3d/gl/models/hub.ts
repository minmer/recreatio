/**
 * 2026-12-19 (map round 3, part B) — THE HUB model and its SATELLITES (lazy chunk). Interface:
 * <code>
 *   createHubs(parent, U, tier) → { update(hubs, labs, buildings, foot, pal, roles, station), dispose() }
 *   hub         a plinth in its rank's shape (2026-12-19, `regions/hubShape.ts`: triangle for a region of towers, then square,
 *               pentagon … octagon, then a circle with more tiers; the world's an eight-point star) — the outline in `rings` stacked
 *               tiers, each smaller and higher; the satellites' ring (round; hexagonal in the station) outermost, the progress ring
 *               (conquered knowledge-bright · met dim · never touched structure, from the top clockwise) and a core that brightens
 *               with conquest on the innermost tier; core taller for groups and the world
 *   satellites  what stands on a hub's ring (labs and buildings with `hub`; in the station every lab and gate): lab = hexagon module
 *               (closed: obstacle red · open: surface with a knowledge rim · mastered: knowledge), its sentinels (one small red
 *               hexagon per tested tower not conquered, outside the ring), story = a portal in the story's colour, question path = a
 *               pale diamond, lesson = a violet square board, the intro = a small knowledge ring
 * </code>
 * All instanced: about 12 draw calls whatever the number of hubs (an empty part draws nothing). Triangles per hub ~250, per satellite
 * 12–120 (desktop; the phone uses fewer sides for round parts).
 */

import { BoxGeometry, BufferGeometry as Geo, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, OctahedronGeometry, RingGeometry, ShaderMaterial, TorusGeometry, type BufferGeometry, type Object3D } from 'three';
import type { M3Building, M3Hub, M3Lab, M3Palette, M3Roles, M3Tier, Rgb } from '../../m3Types';
import { GEM_LIFT, LAB, SATELLITE, HUB_GEM, hubCoreH, hubGemBase, hubPlaza } from '../../m3Model';
import { Inst, at, kitMaterial, merged, mixRgb, place, rgb01, type LightUniforms } from '../m3Kit';
import { HUB_RING_FS, RING_VS } from '../m3Shaders';
import { hubInner, hubOutline, hubShape, hubTiers, type HubShape } from '../../../regions/hubShape';

/** How a hub looks between two selections (0 … 1 each): quiet, selected, its gem lifted; the gem's size factor, its extra height, its colour. */
export interface HubLook { readonly quiet: number; readonly sel: number; readonly up: number; readonly size: number; readonly rise: number; readonly gem: Rgb }
export interface HubDraw { readonly h: M3Hub; readonly foot: number; readonly look?: HubLook }
/** `dimK`: how much it is faded now (absent: by `dim`). */
export interface SatLabDraw { readonly l: M3Lab; readonly foot: number; readonly dimK?: number }
export interface SatDraw { readonly b: M3Building; readonly foot: number; readonly dimK?: number }
/** A hub's settled look (what a selection glides to). */
export const hubLook = (h: M3Hub, choice: Rgb): HubLook => ({ quiet: h.emph === 0 ? 1 : 0, sel: h.emph === 2 ? 1 : 0, up: (h.lift ?? 0) > 0 ? 1 : 0, size: GEM_LIFT[h.lift ?? 0]![0], rise: GEM_LIFT[h.lift ?? 0]![1], gem: h.gem ?? choice });

const T = (x: number, y: number, z: number): Matrix4 => at().makeTranslation(x, y, z);
/** A flat ring geometry lying on the ground (unit outer radius). */
function flatRing(inner: number, seg: number, start = 0): BufferGeometry { const g = new RingGeometry(inner, 1, seg, 1, start); g.rotateX(-Math.PI / 2); return g; }
/** Kit attributes on a plain geometry (one instance colour, part 0). */
function kitGeo(g: BufferGeometry): BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aRole', new Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aVCol', new Float32BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}

/**
 * 2026-12-19 — one tier of a hub's plinth: the shape's outline (outer radius 1) as a prism from 0 to 1 (top and walls; world y → −z),
 * and its outline as a thin flat band (the structure line on the tier's top edge).
 */
function tierGeo(s: HubShape, round: number): BufferGeometry {
  const p = hubOutline(s, round), n = p.length / 2, pos: number[] = [];
  const v = (i: number, y: number): number[] => [p[(2 * i) % p.length]!, y, -p[(2 * i + 1) % p.length]!];
  for (let i = 0; i < n; i += 1) {
    pos.push(0, 1, 0, ...v(i, 1), ...v(i + 1, 1));
    pos.push(...v(i, 0), ...v(i + 1, 0), ...v(i + 1, 1), ...v(i, 0), ...v(i + 1, 1), ...v(i, 1));
  }
  const g = new Geo(); g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return merged([{ geo: g, part: 0 }]);
}
function bandGeo(s: HubShape, round: number, inner: number): BufferGeometry {
  const p = hubOutline(s, round), n = p.length / 2, pos: number[] = [], nor: number[] = [];
  const v = (i: number, k: number): number[] => [p[(2 * i) % p.length]! * k, 0, -p[(2 * i + 1) % p.length]! * k];
  for (let i = 0; i < n; i += 1) pos.push(...v(i, inner), ...v(i + 1, inner), ...v(i + 1, 1), ...v(i, inner), ...v(i + 1, 1), ...v(i, 1));
  for (let i = 0; i < pos.length / 3; i += 1) nor.push(0, 1, 0);
  const g = new Geo(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  return kitGeo(g);
}
/** The total rise of a plinth's top above the ground (a region of towers: 0.7, as the plaza before ranks). */
export const plinthTop = (s: HubShape): number => 0.7 + 1.6 * (s.plinthK - 1);

/** The satellite kinds in the fixed slot order of a hub's ring (labs, stories, paths, lessons; the intro last). */
export const SAT_ORDER = ['lab', 'story', 'path', 'lesson', 'intro'] as const;

export function createHubs(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const round = tier === 'phone' ? 20 : 32;
  const kit = () => kitMaterial(U);
  /* 2026-12-19: the plinth's tiers and their outline bands, one instanced mesh per outline (made when first needed). */
  const tiers = new Map<string, { readonly tier: Inst; readonly band: Inst }>();
  const tiersOf = (s: HubShape) => {
    let t = tiers.get(s.key);
    if (t === undefined) { t = { tier: new Inst(group, tierGeo(s, round), kit(), { aCol: 4 }, 8), band: new Inst(group, bandGeo(s, round, 0.94), kit(), { aCol: 4 }, 8) }; tiers.set(s.key, t); }
    return t;
  };
  const outer = new Inst(group, kitGeo(flatRing(0.9, round * 2)), kit(), { aCol: 4 }, 8);
  const outerH = new Inst(group, kitGeo(flatRing(0.92, 6, Math.PI / 6)), kit(), { aCol: 4 }, 8);
  const ringU = { uKnow: { value: [0.18, 0.84, 0.92] }, uStruct: { value: [0.16, 0.21, 0.28] }, uGround: { value: [0.04, 0.06, 0.09] } };
  const progGeo = flatRing(0.66, round * 2);
  const prog = new Inst(group, progGeo, new ShaderMaterial({ vertexShader: RING_VS, fragmentShader: HUB_RING_FS, uniforms: { ...U, ...ringU }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { aRing: 4, aBand: 3 }, 8);
  const coreR = new Inst(group, merged([{ geo: new CylinderGeometry(0.86, 1, 1, round / 2, 1), at: T(0, 0.5, 0), part: 0 }]), kit(), { aCol: 4 }, 8);
  const coreH = new Inst(group, merged([{ geo: new CylinderGeometry(0.86, 1, 1, 6, 1), at: T(0, 0.5, 0), part: 0 }]), kit(), { aCol: 4 }, 8);
  /* Satellites (unit models, scaled by SATELLITE / LAB.hub). */
  const labMod = new Inst(group, merged([
    { geo: new CylinderGeometry(1, 1, 1, 6, 1), at: T(0, 0.5, 0), part: 0 },
    { geo: new CylinderGeometry(0.55, 0.55, 0.12, 6, 1), at: T(0, 1.04, 0), part: 2 }
  ]), kit(), { aCol: 4 }, 16);
  const sentinel = new Inst(group, merged([{ geo: new CylinderGeometry(1, 1, 1, 6, 1), at: T(0, 0.5, 0), part: 0 }]), kit(), { aCol: 4 }, 32);
  const arch = new TorusGeometry(0.78, 0.13, 6, 14, Math.PI);
  const gate = new Inst(group, merged([
    { geo: arch, at: T(0, 0.55, 0), part: 0 },
    { geo: new BoxGeometry(0.26, 0.58, 0.26), at: T(-0.78, 0.29, 0), part: 0 },
    { geo: new BoxGeometry(0.26, 0.58, 0.26), at: T(0.78, 0.29, 0), part: 0 }
  ]), kit(), { aCol: 4 }, 16);
  const diamond = new Inst(group, merged([{ geo: new OctahedronGeometry(1, 0), at: at().makeScale(0.62, 1, 0.62).premultiply(T(0, 0.62, 0)), part: 0 }]), kit(), { aCol: 4 }, 16);
  const board = new Inst(group, merged([
    { geo: new BoxGeometry(0.16, 0.5, 0.16), at: T(0, 0.25, 0), part: 0 },
    { geo: new BoxGeometry(1.6, 1.05, 0.14), at: T(0, 0.98, 0), part: 0 }
  ]), kit(), { aCol: 4 }, 16);
  const introRing = new Inst(group, kitGeo(flatRing(0.62, 24)), kit(), { aCol: 4 }, 8);
  /* Point 7: the gem over every core — an octahedron, 0 … 1 high (scaled to HUB_GEM.h), turning about its axis. */
  const gem = new Inst(group, merged([{ geo: new OctahedronGeometry(1, 0), at: at().makeScale(0.62, 0.5, 0.62).premultiply(T(0, 0.5, 0)), part: 0 }]), kit(), { aCol: 4 }, 8);
  const all = [outer, outerH, prog, coreR, coreH, labMod, sentinel, gate, diamond, board, introRing, gem];
  const m = new Matrix4();

  return {
    group,
    /**
     * The hubs shown and their satellites (positions are the contract's: on the ring), `foot` the ground height under a point, the
     * station's shapes (hexagonal plaza, ring and core) when `station`.
     */
    update(hubs: readonly HubDraw[], labs: readonly SatLabDraw[], sats: readonly SatDraw[], foot: (x: number, y: number) => number, pal: M3Palette, R: M3Roles, station: boolean, spin = 0): void {
      ringU.uKnow.value = rgb01(R.knowledge); ringU.uStruct.value = rgb01(R.structure); ringU.uGround.value = rgb01(R.ground);
      const fade = (c: Rgb, dim: number): Rgb => (dim > 0 ? mixRgb(c, pal.floor, 0.6 * dim) : c);
      const ring = station ? outerH : outer, core = station ? coreH : coreR;
      for (const p of all) p.ensure(Math.max(1, hubs.length + labs.length * 7 + sats.length));
      const shapes = hubs.map(({ h }) => hubShape(h.rank));
      const used = new Map<string, number>();
      for (const s of shapes) used.set(s.key, (used.get(s.key) ?? 0) + s.rings);
      for (const [key, n] of used) { const t = tiersOf(shapes.find((s) => s.key === key)!); t.tier.ensure(n); t.band.ensure(n); }
      const filled = new Map<string, number>();
      let nr = 0, ng = 0, nc = 0, nl = 0, ns = 0, nt = 0, nd = 0, nb = 0, ni = 0, ne = 0;
      hubs.forEach(({ h, foot: f, look }, hi) => {
        const s = shapes[hi]!, P = hubPlaza(h) * s.sizeK, inner = hubInner(s), tk = hubTiers(s), rise = plinthTop(s);
        const t = tiersOf(s);
        /* 2026-12-19 (owner, evening): every hub is drawn; the selected region's in the choice colour, the others by emphasis. */
        const lk = look ?? hubLook(h, R.choice), sel = lk.sel;
        const hf = (c: Rgb): Rgb => (lk.quiet > 0 ? mixRgb(c, pal.floor, 0.5 * lk.quiet) : c);
        const line = mixRgb(R.structure, R.choice, sel), lit = (a: number, b: number): number => a + (b - a) * sel;
        let n = filled.get(s.key) ?? 0;
        tk.forEach((k, i) => {
          const tTop = f + 0.7 + (tk.length === 1 ? 0 : ((rise - 0.7) * i) / (tk.length - 1));
          t.tier.setMatrix(n, place(m, h.x, h.y, f - 0.4, P * k, tTop - f + 0.4, P * k));
          t.tier.set('aCol', n, ...rgb01(hf(mixRgb(pal.land, line, (station ? 0.32 : 0.28) + 0.08 * i))), 0);
          t.band.setMatrix(n, place(m, h.x, h.y, tTop + 0.03, P * k, 1, P * k));
          t.band.set('aCol', n, ...rgb01(hf(line)), lit(station ? 0.5 : 0.25, 0.7));
          n += 1;
        });
        filled.set(s.key, n);
        const top = f + rise;
        ring.setMatrix(nr, place(m, h.x, h.y, f + 0.75, h.ring, 1, h.ring));
        ring.set('aCol', nr, ...rgb01(hf(line)), lit(station ? 0.5 : 0.2, 0.8)); nr += 1;
        prog.setMatrix(ng, place(m, h.x, h.y, top + 0.08, P * inner.progress, 1, P * inner.progress));
        const c1 = h.total === 0 ? 0 : h.shares[0] / 100, c2 = h.total === 0 ? 0 : (h.shares[0] + h.shares[1]) / 100;
        prog.set('aRing', ng, c1, c2, lk.quiet, 0); prog.set('aBand', ng, 0, 0, 0); ng += 1;
        /* The core: brighter with conquest (structure → knowledge, its glow rising). */
        const k = h.total === 0 ? 0 : h.done / h.total;
        const cr = P * inner.core, ch = hubCoreH(h);
        core.setMatrix(nc, place(m, h.x, h.y, top - 0.2, cr, ch, cr));
        core.set('aCol', nc, ...rgb01(hf(mixRgb(mixRgb(pal.land, R.structure, 0.9), R.knowledge, 0.15 + 0.85 * k))), lit(0.15, 0.35) + 0.7 * k); nc += 1;
        /* Point 7: the gem — the choice colour on the chosen hub, else the core's (brighter with conquest); dim with the hub. */
        const gr = Math.max(2.4, cr * 1.2) * (1 + (lk.size - 1) * 0.7);
        gem.setMatrix(ne, place(m, h.x, h.y, f + hubGemBase({ ...h, lift: 0 }) + lk.rise, gr, HUB_GEM.h * lk.size, gr, spin + hi * 0.7));
        gem.set('aCol', ne, ...rgb01(mixRgb(hf(mixRgb(mixRgb(R.structure, R.knowledge, 0.35 + 0.65 * k), R.choice, sel)), lk.gem, lk.up)), (0.35 + 0.4 * k) * (1 - Math.max(sel, lk.up)) + 0.6 * Math.max(sel, lk.up)); ne += 1;
        if (h.intro !== null) {
          introRing.setMatrix(ni, place(m, h.intro.x, h.intro.y, foot(h.intro.x, h.intro.y) + 0.85, 4.2, 1, 4.2));
          introRing.set('aCol', ni, ...rgb01(hf(R.knowledge)), 0.7); ni += 1;
        }
      });
      for (const [key, t] of tiers) { const n = filled.get(key) ?? 0; t.tier.commit(n); t.band.commit(n); }
      for (const { l, foot: f, dimK = l.dim ? 1 : 0 } of labs) {
        const s = LAB.hub;
        const col: Rgb = l.state === 'closed' ? R.obstacle : l.state === 'mastered' ? R.knowledge : mixRgb(pal.surface, R.knowledge, 0.25);
        labMod.setMatrix(nl, place(m, l.x, l.y, f, s.half, s.wall, s.half));
        labMod.set('aCol', nl, ...rgb01(fade(col, dimK)), l.state === 'closed' ? 0.3 : l.state === 'mastered' ? 0.55 : 0.2); nl += 1;
        /* Sentinels: outside the lab (away from its hub, else south), side by side. */
        const n = l.state === 'mastered' ? 0 : Math.min(6, l.defenders.length);
        if (n === 0) continue;
        const hub = hubs.find((x) => x.h.key === l.hub)?.h;
        let ox = 0, oy = -1;
        if (hub !== undefined) { const dx = l.x - hub.x, dy = l.y - hub.y, L = Math.hypot(dx, dy) || 1; ox = dx / L; oy = dy / L; }
        for (let i = 0; i < n; i += 1) {
          const along = (i - (n - 1) / 2) * 4.4, sx = l.x + ox * (s.half + 5) - oy * along, sy = l.y + oy * (s.half + 5) + ox * along;
          sentinel.setMatrix(ns, place(m, sx, sy, foot(sx, sy), 1.7, 3.4, 1.7));
          sentinel.set('aCol', ns, ...rgb01(fade(R.obstacle, dimK)), 0.65); ns += 1;
        }
      }
      for (const { b, foot: f, dimK = b.dim ? 1 : 0 } of sats) {
        const hub = b.hub === undefined ? undefined : hubs.find((x) => x.h.key === b.hub)?.h;
        const yaw = hub === undefined ? 0 : Math.atan2(b.x - hub.x, b.y - hub.y) + Math.PI;
        const s = SATELLITE;
        const c = fade(b.kind === 'path' ? R.path : b.kind === 'lesson' ? R.klass : b.colour, dimK);
        if (b.kind === 'path') { diamond.setMatrix(nd, place(m, b.x, b.y, f, s.half * 0.75, s.h * 0.9, s.half * 0.75, yaw)); diamond.set('aCol', nd, ...rgb01(c), 0.45); nd += 1; }
        else if (b.kind === 'lesson') { board.setMatrix(nb, place(m, b.x, b.y, f, s.half * 0.9, s.h * 0.7, s.half * 0.9, yaw)); board.set('aCol', nb, ...rgb01(c), 0.3); nb += 1; }
        else { gate.setMatrix(nt, place(m, b.x, b.y, f, s.half, s.h * 1.05, s.half, yaw)); gate.set('aCol', nt, ...rgb01(c), 0.6); nt += 1; }
      }
      for (const [p, n] of [[outer, station ? 0 : nr], [outerH, station ? nr : 0], [prog, ng], [coreR, station ? 0 : nc], [coreH, station ? nc : 0],
        [labMod, nl], [sentinel, ns], [gate, nt], [diamond, nd], [board, nb], [introRing, ni], [gem, ne]] as const) p.commit(n);
    },
    dispose(): void { for (const p of all) p.dispose(); for (const t of tiers.values()) { t.tier.dispose(); t.band.dispose(); } parent.remove(group); }
  };
}

export type HubKit = ReturnType<typeof createHubs>;
