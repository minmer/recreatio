/**
 * 2026-12-19 (map round 3, part B) — THE HUB model and its SATELLITES (lazy chunk). Interface:
 * <code>
 *   createHubs(parent, U, tier) → { update(hubs, labs, buildings, foot, pal, roles, station), dispose() }
 *   hub         a plaza (round; hexagonal in the station), the outer ring the satellites stand on (structure), the progress ring
 *               (conquered knowledge-bright · met dim · never touched structure, from the top clockwise), a core that brightens with
 *               conquest; three sizes: the world's (Start) and a group's larger and taller than a region of towers'
 *   satellites  what stands on a hub's ring (labs and buildings with `hub`; in the station every lab and gate): lab = hexagon module
 *               (closed: obstacle red · open: surface with a knowledge rim · mastered: knowledge), its sentinels (one small red
 *               hexagon per tested tower not conquered, outside the ring), story = a portal in the story's colour, question path = a
 *               pale diamond, lesson = a violet square board, the intro = a small knowledge ring
 * </code>
 * All instanced: about 12 draw calls whatever the number of hubs (an empty part draws nothing). Triangles per hub ~250, per satellite
 * 12–120 (desktop; the phone uses fewer sides for round parts).
 */

import { BoxGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, OctahedronGeometry, RingGeometry, ShaderMaterial, TorusGeometry, type BufferGeometry, type Object3D } from 'three';
import type { M3Building, M3Hub, M3Lab, M3Palette, M3Roles, M3Tier, Rgb } from '../../m3Types';
import { LAB, SATELLITE, hubCoreH, hubPlaza } from '../../m3Model';
import { Inst, at, kitMaterial, merged, mixRgb, place, rgb01, type LightUniforms } from '../m3Kit';
import { HUB_RING_FS, RING_VS } from '../m3Shaders';

export interface HubDraw { readonly h: M3Hub; readonly foot: number }
export interface SatLabDraw { readonly l: M3Lab; readonly foot: number }
export interface SatDraw { readonly b: M3Building; readonly foot: number }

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

/** The satellite kinds in the fixed slot order of a hub's ring (labs, stories, paths, lessons; the intro last). */
export const SAT_ORDER = ['lab', 'story', 'path', 'lesson', 'intro'] as const;

export function createHubs(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const round = tier === 'phone' ? 20 : 32;
  const kit = () => kitMaterial(U);
  const plazaR = new Inst(group, merged([{ geo: new CylinderGeometry(1, 1.03, 1, round, 1), at: T(0, 0.5, 0), part: 0 }]), kit(), { aCol: 4 }, 8);
  const plazaH = new Inst(group, merged([{ geo: new CylinderGeometry(1, 1.03, 1, 6, 1), at: T(0, 0.5, 0), part: 0 }]), kit(), { aCol: 4 }, 8);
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
  const all = [plazaR, plazaH, outer, outerH, prog, coreR, coreH, labMod, sentinel, gate, diamond, board, introRing];
  const m = new Matrix4();

  return {
    group,
    /**
     * The hubs shown and their satellites (positions are the contract's: on the ring), `foot` the ground height under a point, the
     * station's shapes (hexagonal plaza, ring and core) when `station`.
     */
    update(hubs: readonly HubDraw[], labs: readonly SatLabDraw[], sats: readonly SatDraw[], foot: (x: number, y: number) => number, pal: M3Palette, R: M3Roles, station: boolean): void {
      ringU.uKnow.value = rgb01(R.knowledge); ringU.uStruct.value = rgb01(R.structure); ringU.uGround.value = rgb01(R.ground);
      const fade = (c: Rgb, dim: boolean): Rgb => (dim ? mixRgb(c, pal.floor, 0.6) : c);
      const plaza = station ? plazaH : plazaR, ring = station ? outerH : outer, core = station ? coreH : coreR;
      for (const p of all) p.ensure(Math.max(1, hubs.length + labs.length * 7 + sats.length));
      let np = 0, nr = 0, ng = 0, nc = 0, nl = 0, ns = 0, nt = 0, nd = 0, nb = 0, ni = 0;
      for (const { h, foot: f } of hubs) {
        const P = hubPlaza(h), top = f + 0.7;
        plaza.setMatrix(np, place(m, h.x, h.y, f - 0.4, P, 1.1, P));
        plaza.set('aCol', np, ...rgb01(fade(mixRgb(pal.land, R.structure, station ? 0.32 : 0.28), h.dim)), 0); np += 1;
        ring.setMatrix(nr, place(m, h.x, h.y, top + 0.05, h.ring, 1, h.ring));
        ring.set('aCol', nr, ...rgb01(fade(R.structure, h.dim)), station ? 0.5 : 0.2); nr += 1;
        prog.setMatrix(ng, place(m, h.x, h.y, top + 0.08, h.r * 0.95, 1, h.r * 0.95));
        const c1 = h.total === 0 ? 0 : h.shares[0] / 100, c2 = h.total === 0 ? 0 : (h.shares[0] + h.shares[1]) / 100;
        prog.set('aRing', ng, c1, c2, h.dim ? 1 : 0, 0); prog.set('aBand', ng, 0, 0, 0); ng += 1;
        /* The core: brighter with conquest (structure → knowledge, its glow rising). */
        const k = h.total === 0 ? 0 : h.done / h.total;
        const cr = h.r * 0.42, ch = hubCoreH(h);
        core.setMatrix(nc, place(m, h.x, h.y, top - 0.2, cr, ch, cr));
        core.set('aCol', nc, ...rgb01(fade(mixRgb(mixRgb(pal.land, R.structure, 0.9), R.knowledge, 0.15 + 0.85 * k), h.dim)), 0.15 + 0.7 * k); nc += 1;
        if (h.intro !== null) {
          introRing.setMatrix(ni, place(m, h.intro.x, h.intro.y, foot(h.intro.x, h.intro.y) + 0.85, 4.2, 1, 4.2));
          introRing.set('aCol', ni, ...rgb01(fade(R.knowledge, h.dim)), 0.7); ni += 1;
        }
      }
      for (const { l, foot: f } of labs) {
        const s = LAB.hub;
        const col: Rgb = l.state === 'closed' ? R.obstacle : l.state === 'mastered' ? R.knowledge : mixRgb(pal.surface, R.knowledge, 0.25);
        labMod.setMatrix(nl, place(m, l.x, l.y, f, s.half, s.wall, s.half));
        labMod.set('aCol', nl, ...rgb01(fade(col, l.dim)), l.state === 'closed' ? 0.3 : l.state === 'mastered' ? 0.55 : 0.2); nl += 1;
        /* Sentinels: outside the lab (away from its hub, else south), side by side. */
        const n = l.state === 'mastered' ? 0 : Math.min(6, l.defenders.length);
        if (n === 0) continue;
        const hub = hubs.find((x) => x.h.key === l.hub)?.h;
        let ox = 0, oy = -1;
        if (hub !== undefined) { const dx = l.x - hub.x, dy = l.y - hub.y, L = Math.hypot(dx, dy) || 1; ox = dx / L; oy = dy / L; }
        for (let i = 0; i < n; i += 1) {
          const along = (i - (n - 1) / 2) * 4.4, sx = l.x + ox * (s.half + 5) - oy * along, sy = l.y + oy * (s.half + 5) + ox * along;
          sentinel.setMatrix(ns, place(m, sx, sy, foot(sx, sy), 1.7, 3.4, 1.7));
          sentinel.set('aCol', ns, ...rgb01(fade(R.obstacle, l.dim)), 0.65); ns += 1;
        }
      }
      for (const { b, foot: f } of sats) {
        const hub = b.hub === undefined ? undefined : hubs.find((x) => x.h.key === b.hub)?.h;
        const yaw = hub === undefined ? 0 : Math.atan2(b.x - hub.x, b.y - hub.y) + Math.PI;
        const s = SATELLITE;
        const c = fade(b.kind === 'path' ? R.path : b.kind === 'lesson' ? R.klass : b.colour, b.dim);
        if (b.kind === 'path') { diamond.setMatrix(nd, place(m, b.x, b.y, f, s.half * 0.75, s.h * 0.9, s.half * 0.75, yaw)); diamond.set('aCol', nd, ...rgb01(c), 0.45); nd += 1; }
        else if (b.kind === 'lesson') { board.setMatrix(nb, place(m, b.x, b.y, f, s.half * 0.9, s.h * 0.7, s.half * 0.9, yaw)); board.set('aCol', nb, ...rgb01(c), 0.3); nb += 1; }
        else { gate.setMatrix(nt, place(m, b.x, b.y, f, s.half, s.h * 1.05, s.half, yaw)); gate.set('aCol', nt, ...rgb01(c), 0.6); nt += 1; }
      }
      for (const [p, n] of [[plazaR, station ? 0 : np], [plazaH, station ? np : 0], [outer, station ? 0 : nr], [outerH, station ? nr : 0], [prog, ng], [coreR, station ? 0 : nc], [coreH, station ? nc : 0],
        [labMod, nl], [sentinel, ns], [gate, nt], [diamond, nd], [board, nb], [introRing, ni]] as const) p.commit(n);
    },
    dispose(): void { for (const p of all) p.dispose(); parent.remove(group); }
  };
}

export type HubKit = ReturnType<typeof createHubs>;
