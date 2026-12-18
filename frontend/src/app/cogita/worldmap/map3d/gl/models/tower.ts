/**
 * 2026-12-18 (r7, Part F) — THE TOWER model (placeholder geometry, final meaning). Interface for whoever refines it:
 * <code>
 *   createTowers(parent, U, tier) → { update(list, pal, level), dispose() }
 *   one TowerDraw per tower: the tower (contract), its foot height on the terrain, its drawn height now (animated, world units),
 *   how far its flag has risen (0–1)
 *   draws      body: an instanced cylinder (unit radius, 0…1 high) — disc bands below `discs × discH`, the own part above, a lighter
 *              cap, saturation lowered by `wash` (shader `TOWER_*`)
 *              ring: the level ring on the top (`levels` parts, `level` lit; conquered: the `share` arc in `band`)
 *              flag: a conquered tower's flag (colour: due few/some/many, else its band; perfect: the star colour), rising
 *              marker: a small glowing diamond over an attackable tower (levels ≥ 1, and the standing ones at the island)
 * </code>
 * Draw calls: 4 whatever the number of towers.
 */

import { CylinderGeometry, Group, Matrix4, OctahedronGeometry, BoxGeometry, RingGeometry, ShaderMaterial, type Object3D } from 'three';
import type { M3Level, M3Palette, M3Tier, M3Tower, Rgb } from '../../m3Types';
import { TOWER_CAP } from '../../m3Model';
import { Inst, ROLE, at, kitMaterial, merged, place, recolour, rgb01, rolesOf, mixRgb, type LightUniforms } from '../m3Kit';
import { RING_FS, RING_VS, TOWER_FS, TOWER_VS } from '../m3Shaders';

export interface TowerDraw { readonly t: M3Tower; readonly foot: number; readonly h: number; readonly flag: number }

const DUE: Readonly<Record<'few' | 'some' | 'many', Rgb>> = { few: [47, 158, 87], some: [226, 112, 27], many: [211, 58, 44] };

export function createTowers(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const seg = tier === 'phone' ? 14 : 20;
  const bodyGeo = new CylinderGeometry(1, 1, 1, seg, 1, false);
  bodyGeo.translate(0, 0.5, 0);
  const own = { uFloor: { value: [0.9, 0.9, 0.9] }, uBands: { value: 1 } };
  const bodyMat = new ShaderMaterial({ vertexShader: TOWER_VS, fragmentShader: TOWER_FS, uniforms: { ...U, ...own } });
  const body = new Inst(group, bodyGeo, bodyMat, { aBody: 4, aTCol: 3 }, 128);

  const ringGeo = new RingGeometry(1.06, 1.46, tier === 'phone' ? 32 : 48, 1);
  ringGeo.rotateX(-Math.PI / 2);
  const ringU = { uLit: { value: [1, 0.8, 0] }, uFaint: { value: [0.5, 0.5, 0.5] } };
  const ringMat = new ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { ...U, ...ringU }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const ring = new Inst(group, ringGeo, ringMat, { aRing: 4, aBand: 3 }, 128);

  /* The flag: a pole (ink) and a cloth (the instance's colour) — unit height 1 (scaled to 12 world units). */
  const flagGeo = merged([
    { geo: new CylinderGeometry(0.035, 0.035, 1, 5), at: at().makeTranslation(0, 0.5, 0), part: 1, role: ROLE.ink },
    { geo: new BoxGeometry(0.62, 0.36, 0.04), at: at().makeTranslation(0.33, 0.8, 0), part: 0 }
  ]);
  const flag = new Inst(group, flagGeo, kitMaterial(U), { aCol: 4 }, 32);

  const markGeo = merged([{ geo: new OctahedronGeometry(1, 0), at: at().makeScale(0.8, 1.25, 0.8), part: 2 }]);
  const mark = new Inst(group, markGeo, kitMaterial(U), { aCol: 4 }, 32);

  const m = new Matrix4();
  let palKey = '';

  return {
    group,
    update(list: readonly TowerDraw[], pal: M3Palette, level: M3Level): void {
      if (pal.key !== palKey) {
        palKey = pal.key;
        recolour(flagGeo, rolesOf(pal));
        own.uFloor.value = rgb01(pal.floor);
        ringU.uLit.value = rgb01(pal.lit);
        ringU.uFaint.value = rgb01(mixRgb(pal.floor, pal.ink, pal.dark ? 0.35 : 0.22));
      }
      body.ensure(list.length); ring.ensure(list.length); flag.ensure(list.length); mark.ensure(list.length);
      let nb = 0, nr = 0, nf = 0, nm = 0;
      for (const d of list) {
        const t = d.t;
        const h = Math.max(0.3, d.h);
        body.setMatrix(nb, place(m, t.x, t.y, d.foot, t.r, h + TOWER_CAP, t.r));
        body.set('aBody', nb, h + TOWER_CAP, t.discs, t.discH, t.wash);
        body.set('aTCol', nb, ...rgb01(t.colour));
        nb += 1;
        const top = d.foot + h + TOWER_CAP;
        /* The ring: on standing towers (and at the island only on attackable or conquered ones). */
        const ringOn = t.levels > 0 && (level > 0 || t.attackable || t.conquered) && !t.dim;
        if (ringOn) {
          ring.setMatrix(nr, place(m, t.x, t.y, top + 0.06, t.r, 1, t.r));
          ring.set('aRing', nr, t.levels, t.level, t.conquered ? t.share : 0, t.conquered ? 1 : 0);
          ring.set('aBand', nr, ...rgb01(t.perfect ? pal.star : t.band));
          nr += 1;
        }
        if (t.conquered && d.flag > 0.01) {
          const c: Rgb = t.due !== null ? DUE[t.due] : t.perfect ? pal.star : t.band;
          const s = 12 * d.flag;
          flag.setMatrix(nf, place(m, t.x, t.y, top, 12, Math.max(0.01, s), 12, 0.6));
          flag.set('aCol', nf, ...rgb01(c), 0.15);
          nf += 1;
        }
        if (t.attackable && !t.conquered && !t.dim) {
          mark.setMatrix(nm, place(m, t.x, t.y, top + 7, 2.6, 2.6, 2.6, Math.PI / 4));
          mark.set('aCol', nm, ...rgb01(pal.lit), 1);
          nm += 1;
        }
      }
      body.commit(nb); ring.commit(nr); flag.commit(nf); mark.commit(nm);
    },
    /** Disc grooves on (1) or off (0) — they fade in with the zoom. */
    bands(k: number): void { own.uBands.value = k; },
    dispose(): void { body.dispose(); ring.dispose(); flag.dispose(); mark.dispose(); parent.remove(group); }
  };
}

export type TowerKit = ReturnType<typeof createTowers>;
