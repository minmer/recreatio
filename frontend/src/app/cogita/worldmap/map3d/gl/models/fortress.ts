/**
 * 2026-12-18 (r7, Part F) — THE FORTRESS (a lab) model (placeholder geometry, final meaning). Interface for whoever refines it:
 * <code>
 *   createFortresses(parent, U, tier) → { update(list, pal), dispose() }
 *   one FortressDraw per lab: the lab (contract), its foot on the terrain, how far its walls have fallen (0 standing … 1 down), how far
 *   its flag has risen (0–1, mastered), and each seal's glow (1 just broken, fading to 0)
 *   big        a hill, four walls, four corner towers with roofs, a gate (south), a flag, the seal stones in a row before the gate:
 *              an unbroken seal stands (faint rune glow), a broken one lies low and dark after its flash
 *              all seals broken (open): the walls tilt outwards and sink
 *   small      the hill and one small keep (no walls, no seals)
 * </code>
 * Draw calls: 6 for any number of labs.
 */

import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Matrix4, type Object3D } from 'three';
import type { M3Lab, M3Palette, M3Tier } from '../../m3Types';
import { LAB } from '../../m3Model';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms } from '../m3Kit';

export interface FortressDraw { readonly l: M3Lab; readonly foot: number; readonly dimK?: number; readonly walls: number; readonly flag: number; readonly glow: (i: number) => number }

export function createFortresses(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const seg = tier === 'phone' ? 8 : 12;
  /* Unit hill: radius 1 at the top, 1.45 at the foot, height 1. */
  const hillGeo = merged([{ geo: new CylinderGeometry(1, 1.45, 1, seg * 2, 1), at: at().makeTranslation(0, 0.5, 0), part: 0 }]);
  /* Unit wall: 1 long (x), 1 high, 1 thick — crenels on top. */
  const wallPieces = [{ geo: new BoxGeometry(1, 1, 1), at: at().makeTranslation(0, 0.5, 0), part: 1 as const, role: ROLE.stone }];
  for (let i = 0; i < 5; i += 1) wallPieces.push({ geo: new BoxGeometry(0.1, 0.22, 1), at: at().makeTranslation(-0.4 + i * 0.2, 1.08, 0), part: 1, role: ROLE.stone });
  const wallGeo = merged(wallPieces);
  /* Unit corner tower: radius 1, body 1 high, a roof above. */
  const cornerGeo = merged([
    { geo: new CylinderGeometry(1, 1.08, 1, seg), at: at().makeTranslation(0, 0.5, 0), part: 1, role: ROLE.stone },
    { geo: new ConeGeometry(1.25, 0.9, seg), at: at().makeTranslation(0, 1.45, 0), part: 1, role: ROLE.roof }
  ]);
  /* The gate: a block with a dark opening on its south face (−z is north: the opening faces +z). */
  const gateGeo = merged([
    { geo: new BoxGeometry(1, 1, 0.7), at: at().makeTranslation(0, 0.5, 0), part: 1, role: ROLE.stone },
    { geo: new BoxGeometry(0.45, 0.62, 0.05), at: at().makeTranslation(0, 0.31, 0.36), part: 1, role: ROLE.dark },
    { geo: new ConeGeometry(0.75, 0.5, 4), at: at().makeRotationY(Math.PI / 4).premultiply(at().makeTranslation(0, 1.25, 0)), part: 0 }
  ]);
  const flagGeo = merged([
    { geo: new CylinderGeometry(0.035, 0.035, 1, 5), at: at().makeTranslation(0, 0.5, 0), part: 1, role: ROLE.ink },
    { geo: new BoxGeometry(0.62, 0.36, 0.04), at: at().makeTranslation(0.33, 0.8, 0), part: 0 }
  ]);
  /* A seal stone: an upright slab with a rune (glowing part). */
  const sealGeo = merged([
    { geo: new BoxGeometry(1, 1.6, 0.6), at: at().makeTranslation(0, 0.8, 0), part: 1, role: ROLE.stone },
    { geo: new BoxGeometry(0.42, 0.5, 0.05), at: at().makeTranslation(0, 0.95, 0.31), part: 0 }
  ]);
  const hill = new Inst(group, hillGeo, kitMaterial(U), { aCol: 4 }, 8);
  const wall = new Inst(group, wallGeo, kitMaterial(U), { aCol: 4 }, 32);
  const corner = new Inst(group, cornerGeo, kitMaterial(U), { aCol: 4 }, 32);
  const gate = new Inst(group, gateGeo, kitMaterial(U), { aCol: 4 }, 8);
  const flag = new Inst(group, flagGeo, kitMaterial(U), { aCol: 4 }, 8);
  const seal = new Inst(group, sealGeo, kitMaterial(U), { aCol: 4 }, 32);
  const m = new Matrix4(), r = new Matrix4();
  let palKey = '';

  return {
    group,
    update(list: readonly FortressDraw[], pal: M3Palette): void {
      if (pal.key !== palKey) { palKey = pal.key; const roles = rolesOf(pal); for (const g of [hillGeo, wallGeo, cornerGeo, gateGeo, flagGeo, sealGeo]) recolour(g, roles); }
      const earth = mixRgb(pal.land, pal.ink, 0.12);
      const nSeals = list.reduce((s, d) => s + (d.l.big ? d.l.seals : 0), 0);
      hill.ensure(list.length); wall.ensure(list.length * 4); corner.ensure(list.length * 4); gate.ensure(list.length); flag.ensure(list.length); seal.ensure(nSeals);
      let nh = 0, nw = 0, nc = 0, ng = 0, nf = 0, ns = 0;
      for (const d of list) {
        const l = d.l, s = l.big ? LAB.big : LAB.small;
        const dimK = 0.55 * (d.dimK ?? (l.dim ? 1 : 0));
        const tint = mixRgb(earth, pal.floor, dimK);
        hill.setMatrix(nh, place(m, l.x, l.y, d.foot - 0.5, s.half * 1.02, s.hill + 0.5, s.half * 1.02));
        hill.set('aCol', nh, ...rgb01(tint), 0); nh += 1;
        const base = d.foot + s.hill;
        if (!l.big) {
          corner.setMatrix(nc, place(m, l.x, l.y, base, s.tower * 1.6, s.wall + 2, s.tower * 1.6));
          corner.set('aCol', nc, 0, 0, 0, 0); nc += 1;
          continue;
        }
        const H = s.half * 0.88;
        /* Walls: N, E, S, W — falling outwards about their outer foot, and sinking. */
        const fall = d.walls;
        for (let k = 0; k < 4; k += 1) {
          const yaw = (k * Math.PI) / 2;
          const ox = Math.sin(yaw) * H, oy = Math.cos(yaw) * H;
          place(m, l.x + ox, l.y + oy, base - fall * s.wall * 0.55, 1, 1, 1, yaw);
          /* Tilt outwards: rotate about the wall's local x axis (its length), the top going away from the centre (local −z). */
          if (fall > 0) m.multiply(r.makeRotationX(-fall * 1.05));
          m.multiply(r.makeScale(H * 2 - s.tower, s.wall * (1 - fall * 0.35), 2.4));
          wall.setMatrix(nw, m); wall.set('aCol', nw, 0, 0, 0, 0); nw += 1;
        }
        for (let k = 0; k < 4; k += 1) {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          const cx = l.x + Math.sin(a) * H * Math.SQRT2, cy = l.y + Math.cos(a) * H * Math.SQRT2;
          corner.setMatrix(nc, place(m, cx, cy, base - fall * s.wall * 0.4, s.tower, s.wall * 1.45 * (1 - fall * 0.3), s.tower));
          corner.set('aCol', nc, 0, 0, 0, 0); nc += 1;
        }
        gate.setMatrix(ng, place(m, l.x, l.y - H, base - fall * s.wall * 0.3, 9, s.wall * 1.25, 5, Math.PI));
        gate.set('aCol', ng, ...rgb01(l.state === 'mastered' ? pal.lit : mixRgb(pal.ink, pal.land, 0.4)), l.state === 'mastered' ? 0.4 : 0);
        ng += 1;
        if (l.state === 'mastered' && d.flag > 0.01) {
          flag.setMatrix(nf, place(m, l.x, l.y, base + 1, 16, 16 * d.flag, 16, 0.5));
          flag.set('aCol', nf, ...rgb01(pal.lit), 0.25); nf += 1;
        }
        /* Seal stones in a row before the gate (south), broken ones low. */
        const n = l.seals, gap = 5.2;
        for (let i = 0; i < n; i += 1) {
          const sx = l.x + (i - (n - 1) / 2) * gap, sy = l.y - H - 9.5;
          const broken = i < l.broken;
          const glow = d.glow(i);
          place(m, sx, sy, d.foot - 0.2, 3.2, broken ? 3.2 * (0.35 + 0.65 * glow) : 3.4, 3.2, Math.PI);
          seal.setMatrix(ns, m);
          const rune = broken ? mixRgb(pal.ink, pal.land, 0.5) : pal.lit;
          seal.set('aCol', ns, ...rgb01(glow > 0 ? mixRgb(rune, [255, 240, 190], glow) : rune), broken ? glow : 0.55);
          ns += 1;
        }
      }
      hill.commit(nh); wall.commit(nw); corner.commit(nc); gate.commit(ng); flag.commit(nf); seal.commit(ns);
    },
    dispose(): void { for (const i of [hill, wall, corner, gate, flag, seal]) i.dispose(); parent.remove(group); }
  };
}

export type FortressKit = ReturnType<typeof createFortresses>;
