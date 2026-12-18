/**
 * 2026-12-18 (r7, Part F) — SMALL BUILDINGS (placeholder geometry). Interface for whoever refines it:
 * <code>
 *   createBuildings(parent, U) → { update(list, pal), dispose() }
 *   one BuildingDraw per building: the building (contract) and its foot on the terrain
 *   kinds      start: an arch with a banner · story: a gate (the start of a story route) · path: a signpost · lesson: a board on legs ·
 *              station: a small hut · campfire: logs and a glowing flame
 *   colour     the building's colour on its accent part (banner, roof, sign, board, flame); dimmed buildings fade to the floor colour
 * </code>
 * Sizes from `m3Model.BUILDING` (picking proxies use the same). Draw calls: one per kind present.
 */

import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Matrix4, type BufferGeometry, type Object3D } from 'three';
import type { M3Building, M3Palette } from '../../m3Types';
import { BUILDING } from '../../m3Model';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms, type Piece } from '../m3Kit';

export interface BuildingDraw { readonly b: M3Building; readonly foot: number }

const T = (x: number, y: number, z: number) => at().makeTranslation(x, y, z);

/** Unit models: footprint about ±1, height 1 (scaled by BUILDING[kind]). */
function pieces(kind: M3Building['kind']): Piece[] {
  switch (kind) {
    case 'start': return [
      { geo: new BoxGeometry(0.22, 1, 0.22), at: T(-0.75, 0.5, 0), part: 1, role: ROLE.stone },
      { geo: new BoxGeometry(0.22, 1, 0.22), at: T(0.75, 0.5, 0), part: 1, role: ROLE.stone },
      { geo: new BoxGeometry(1.8, 0.18, 0.3), at: T(0, 0.98, 0), part: 1, role: ROLE.stone },
      { geo: new BoxGeometry(1.1, 0.34, 0.06), at: T(0, 0.72, 0.02), part: 0 },
      /* A paved forecourt, two torches: a place, not a gate on grass. */
      { geo: new CylinderGeometry(1.55, 1.7, 0.05, 10), at: T(0, 0.025, 0.55), part: 1, role: ROLE.sand },
      { geo: new CylinderGeometry(1.0, 1.1, 0.07, 10), at: T(0, 0.06, 0.55), part: 1, role: ROLE.stone },
      { geo: new BoxGeometry(0.07, 0.34, 0.07), at: T(-1.25, 0.17, 0.9), part: 1, role: ROLE.wood },
      { geo: new BoxGeometry(0.07, 0.34, 0.07), at: T(1.25, 0.17, 0.9), part: 1, role: ROLE.wood },
      { geo: new ConeGeometry(0.1, 0.22, 4), at: T(-1.25, 0.45, 0.9), part: 2 },
      { geo: new ConeGeometry(0.1, 0.22, 4), at: T(1.25, 0.45, 0.9), part: 2 }
    ];
    case 'story': return [
      { geo: new BoxGeometry(1.8, 0.62, 0.9), at: T(0, 0.31, 0), part: 1, role: ROLE.wood },
      { geo: new BoxGeometry(0.6, 0.42, 0.05), at: T(0, 0.21, 0.46), part: 1, role: ROLE.dark },
      { geo: new ConeGeometry(1.35, 0.42, 4), at: at().makeRotationY(Math.PI / 4).premultiply(T(0, 0.83, 0)), part: 0 }
    ];
    case 'path': return [
      { geo: new CylinderGeometry(0.09, 0.11, 1, 5), at: T(0, 0.5, 0), part: 1, role: ROLE.wood },
      { geo: new BoxGeometry(1.5, 0.22, 0.06), at: at().makeRotationZ(0.08).premultiply(T(0.35, 0.8, 0)), part: 0 },
      { geo: new BoxGeometry(1.2, 0.2, 0.06), at: at().makeRotationZ(-0.1).premultiply(T(-0.3, 0.55, 0.02)), part: 0 }
    ];
    case 'lesson': return [
      { geo: new BoxGeometry(0.1, 0.6, 0.1), at: T(-0.65, 0.3, 0), part: 1, role: ROLE.wood },
      { geo: new BoxGeometry(0.1, 0.6, 0.1), at: T(0.65, 0.3, 0), part: 1, role: ROLE.wood },
      { geo: new BoxGeometry(1.7, 0.55, 0.08), at: T(0, 0.72, 0), part: 0 },
      { geo: new BoxGeometry(1.45, 0.36, 0.02), at: T(0, 0.72, 0.05), part: 1, role: ROLE.dark }
    ];
    case 'station': return [
      { geo: new BoxGeometry(1.5, 0.55, 1.3), at: T(0, 0.275, 0), part: 1, role: ROLE.wood },
      { geo: new ConeGeometry(1.2, 0.45, 4), at: at().makeRotationY(Math.PI / 4).premultiply(T(0, 0.77, 0)), part: 0 },
      { geo: new BoxGeometry(0.34, 0.36, 0.05), at: T(0, 0.18, 0.66), part: 1, role: ROLE.dark },
      { geo: new BoxGeometry(0.2, 0.5, 0.2), at: T(0.45, 0.85, -0.25), part: 1, role: ROLE.stone }
    ];
    case 'campfire': return [
      { geo: new BoxGeometry(1.6, 0.16, 0.2), at: at().makeRotationY(0.5).premultiply(T(0, 0.08, 0)), part: 1, role: ROLE.trunk },
      { geo: new BoxGeometry(1.6, 0.16, 0.2), at: at().makeRotationY(-0.6).premultiply(T(0, 0.12, 0)), part: 1, role: ROLE.trunk },
      { geo: new ConeGeometry(0.45, 1, 5), at: T(0, 0.6, 0), part: 2 },
      { geo: new ConeGeometry(0.26, 0.7, 4), at: T(0.1, 0.5, 0.05), part: 2 },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ geo: new IcosahedronGeometry(0.17, 0), at: T(Math.sin(i * 1.047) * 1.05, 0.1, Math.cos(i * 1.047) * 1.05), part: 1 as const, role: ROLE.stone }))
    ];
  }
}

const KINDS: readonly M3Building['kind'][] = ['start', 'story', 'path', 'lesson', 'station', 'campfire'];

export function createBuildings(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const geos = new Map<M3Building['kind'], BufferGeometry>();
  const insts = new Map<M3Building['kind'], Inst>();
  for (const k of KINDS) { const g = merged(pieces(k)); geos.set(k, g); insts.set(k, new Inst(group, g, kitMaterial(U), { aCol: 4 }, 8)); }
  const m = new Matrix4();
  let palKey = '';

  return {
    group,
    update(list: readonly BuildingDraw[], pal: M3Palette): void {
      if (pal.key !== palKey) { palKey = pal.key; const roles = rolesOf(pal); for (const g of geos.values()) recolour(g, roles); }
      const n = new Map<M3Building['kind'], number>(KINDS.map((k) => [k, 0]));
      for (const k of KINDS) insts.get(k)!.ensure(list.filter((d) => d.b.kind === k).length);
      for (const d of list) {
        const b = d.b, s = BUILDING[b.kind], inst = insts.get(b.kind)!, i = n.get(b.kind)!;
        inst.setMatrix(i, place(m, b.x, b.y, d.foot - 0.2, s.half, s.h, s.half * (b.kind === 'path' || b.kind === 'lesson' ? 0.6 : 1)));
        /* The start's banner is the gold of the light (the contract's colour is the surface: white on a light map). */
        const own = b.kind === 'start' ? pal.lit : b.colour;
        const c = b.dim ? mixRgb(own, pal.floor, 0.6) : own;
        inst.set('aCol', i, ...rgb01(c), b.kind === 'campfire' ? 1 : 0);
        n.set(b.kind, i + 1);
      }
      for (const k of KINDS) insts.get(k)!.commit(n.get(k)!);
    },
    dispose(): void { for (const i of insts.values()) i.dispose(); parent.remove(group); }
  };
}

export type BuildingKit = ReturnType<typeof createBuildings>;
