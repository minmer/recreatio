/**
 * 2026-12-18 (r7, Part F) — THE TOWER model. Interface:
 * <code>
 *   createTowers(parent, U, tier) → { update(list, pal, level), bands(k), dispose() }
 *   one TowerDraw per tower: the tower (contract), its foot height on the terrain, its drawn height now (animated, world units),
 *   how far its flag has risen (0–1)
 *   draws      plate: the LOCKED discs (missing prerequisites) — a straight stone-grey drum a little wider than the body, with a ledge on top
 *                     and a groove per disc (shader bands); its height is min(h, discs × discH), so growth runs disc by disc
 *              body:  the own part above the plates, a tapering drum in the region's colour, saturation lowered by `wash`
 *              cap:   a stone lip, a low roof in the body's colour, on desktop six merlons (kit shader)
 *              ring:  the level ring on the top (`levels` parts, `level` lit; conquered: the `share` arc in `band`)
 *              flag:  a conquered tower's flag (colour: due few/some/many, else its band; perfect: the star colour), rising
 *              marker: a small glowing diamond over an attackable tower (levels ≥ 1, and the standing ones at the island)
 * </code>
 * r8 Part 4 — GEOMETRY LOD by the tower's size on the screen (radius in px from the eye's distance): far / middle / near with
 * phone 8 / 16 / 32 and desktop 10 / 20 / 44 sides for the plate, body, cap and ring (merlons from the middle step on desktop), so
 * a close tower has a round silhouette and 600 far towers stay cheap. Triangles per tower, desktop: far ~170, middle ~400, near
 * ~860 (+ flag 28, marker 8). Draw calls: 3 × 4 + 2 whatever the number of towers (empty steps draw nothing). Heights: body top = foot + h, the cap lip up to foot + h + TOWER_CAP.
 */

import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, OctahedronGeometry, RingGeometry, ShaderMaterial, type Object3D } from 'three';
import type { M3Level, M3Palette, M3Tier, M3Tower, Rgb } from '../../m3Types';
import { TOWER_CAP } from '../../m3Model';
import { Inst, ROLE, at, kitMaterial, merged, place, recolour, rgb01, rolesOf, mixRgb, type LightUniforms, type Piece } from '../m3Kit';
import { RING_FS, RING_VS, TOWER_FS, TOWER_VS } from '../m3Shaders';

export interface TowerDraw { readonly t: M3Tower; readonly foot: number; readonly h: number; readonly flag: number }

const DUE: Readonly<Record<'few' | 'some' | 'many', Rgb>> = { few: [47, 158, 87], some: [226, 112, 27], many: [211, 58, 44] };

/** The plates (locked discs) are a little wider than the body: the ledge on top of them is what reads as "stacked underneath". */
export const PLATE_R = 1.12;
/** The body narrows towards the top (radius 1 at the foot). */
export const TAPER = 0.86;

/** A surface of revolution from a profile (radius, height — unit), flat per profile segment, smooth around; no hidden caps. */
function lathe(profile: readonly (readonly [number, number])[], seg: number): BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (let j = 0; j + 1 < profile.length; j += 1) {
    const [r0, y0] = profile[j]!, [r1, y1] = profile[j + 1]!;
    let nr = y1 - y0, ny = -(r1 - r0);
    const l = Math.hypot(nr, ny) || 1;
    nr /= l; ny /= l;
    for (let k = 0; k < seg; k += 1) {
      const a = (k * Math.PI * 2) / seg, b = ((k + 1) * Math.PI * 2) / seg;
      const P = [[Math.sin(a) * r0, y0, Math.cos(a) * r0], [Math.sin(a) * r1, y1, Math.cos(a) * r1], [Math.sin(b) * r1, y1, Math.cos(b) * r1], [Math.sin(b) * r0, y0, Math.cos(b) * r0]] as const;
      const ang = [a, a, b, b];
      const push = (i: number): void => { pos.push(...P[i]!); nor.push(Math.sin(ang[i]!) * nr, ny, Math.cos(ang[i]!) * nr); };
      /* Wound to face outwards; a profile end on the axis makes one triangle. */
      const idx = r0 === 0 ? [0, 2, 1] : r1 === 0 ? [0, 3, 2] : [0, 2, 1, 0, 3, 2];
      for (const i of idx) push(i);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  return g;
}

export function createTowers(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const own = { uFloor: { value: [0.9, 0.9, 0.9] }, uBands: { value: 1 } };
  const bodyMat = (): ShaderMaterial => new ShaderMaterial({ vertexShader: TOWER_VS, fragmentShader: TOWER_FS, uniforms: { ...U, ...own } });
  const ringU = { uLit: { value: [1, 0.8, 0] }, uFaint: { value: [0.5, 0.5, 0.5] } };
  const ringMat = new ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { ...U, ...ringU }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const capMat = kitMaterial(U);

  /* The cap (shape unchanged; only its number of sides follows the LOD step): heights in world units, radii in tower radii. */
  const capOf = (seg: number, merlons: boolean): BufferGeometry => {
    const capPieces: Piece[] = [
      { geo: new CylinderGeometry(1.04, 1.0, TOWER_CAP, seg, 1, false), at: at().makeTranslation(0, TOWER_CAP / 2, 0), part: 1 as const, role: ROLE.stone },
      { geo: new ConeGeometry(0.86, 0.6, seg), at: at().makeTranslation(0, TOWER_CAP + 0.3, 0), part: 0 as const, role: ROLE.stone }
    ];
    if (merlons) {
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        capPieces.push({ geo: new BoxGeometry(0.2, 0.9, 0.2), at: at().makeRotationY(a).premultiply(at().makeTranslation(Math.sin(a) * 0.9, TOWER_CAP + 0.1, Math.cos(a) * 0.9)), part: 1 as const, role: ROLE.stone });
      }
    }
    return merged(capPieces);
  };
  const SEGS = tier === 'phone' ? [8, 16, 32] : [10, 20, 44];
  const lods = SEGS.map((seg, step) => {
    const capGeo = capOf(seg, tier !== 'phone' && step > 0);
    const ringGeo = new RingGeometry(1.06, 1.46, Math.max(16, seg * 2), 1);
    ringGeo.rotateX(-Math.PI / 2);
    return {
      body: new Inst(group, lathe([[1, 0], [TAPER, 1], [0, 1]], seg), bodyMat(), { aBody: 4, aTCol: 3 }, step === 0 ? 128 : 32),
      plate: new Inst(group, lathe([[PLATE_R, 0], [PLATE_R, 1], [1 - 0.04, 1]], seg), bodyMat(), { aBody: 4, aTCol: 3 }, step === 0 ? 64 : 16),
      capGeo, cap: new Inst(group, capGeo, capMat, { aCol: 4 }, step === 0 ? 128 : 32),
      ring: new Inst(group, ringGeo, ringMat, { aRing: 4, aBand: 3 }, step === 0 ? 128 : 32),
      nb: 0, np: 0, nc: 0, nr: 0
    };
  });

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
    /** `view`: the eye (three.js space) and world units per px per unit distance — picks each tower's LOD step (none: middle). */
    update(list: readonly TowerDraw[], pal: M3Palette, level: M3Level, view?: { readonly eye: readonly number[]; readonly pxK: number }): void {
      if (pal.key !== palKey) {
        palKey = pal.key;
        const roles = rolesOf(pal);
        recolour(flagGeo, roles);
        for (const L of lods) recolour(L.capGeo, roles);
        own.uFloor.value = rgb01(pal.floor);
        ringU.uLit.value = rgb01(pal.lit);
        ringU.uFaint.value = rgb01(mixRgb(pal.floor, pal.ink, pal.dark ? 0.35 : 0.22));
      }
      const stepOf = (d: TowerDraw): number => {
        if (view === undefined) return 1;
        const e = view.eye, dist = Math.hypot(d.t.x - e[0]!, d.foot + d.h * 0.5 - e[1]!, -d.t.y - e[2]!);
        const rpx = d.t.r / (Math.max(1, dist) * view.pxK);
        return rpx < 5 ? 0 : rpx < 22 ? 1 : 2;
      };
      const steps = list.map(stepOf);
      for (let q = 0; q < lods.length; q += 1) {
        const n = steps.filter((x) => x === q).length, L = lods[q]!;
        L.body.ensure(n); L.plate.ensure(n); L.cap.ensure(n); L.ring.ensure(n);
        L.nb = 0; L.np = 0; L.nc = 0; L.nr = 0;
      }
      flag.ensure(list.length); mark.ensure(list.length);
      let nf = 0, nm = 0;
      list.forEach((d, di) => {
        const t = d.t, L = lods[steps[di]!]!, body = L.body, plate = L.plate, cap = L.cap, ring = L.ring;
        let { nb, np, nc, nr } = L;
        const h = Math.max(0.3, d.h);
        /* The locked discs first (growing disc by disc), the own part on top of them. */
        const ph = Math.min(h, t.discs * t.discH);
        if (ph > 0.05) {
          plate.setMatrix(np, place(m, t.x, t.y, d.foot - 0.2, t.r, ph + 0.2, t.r));
          plate.set('aBody', np, ph, t.discs, t.discH, t.wash);
          plate.set('aTCol', np, ...rgb01(mixRgb(t.colour, pal.floor, 0.3)));
          np += 1;
        }
        const bh = h - ph;
        if (bh > 0.05 || ph <= 0.05) {
          body.setMatrix(nb, place(m, t.x, t.y, d.foot + ph, t.r, Math.max(0.05, bh), t.r));
          body.set('aBody', nb, Math.max(0.05, bh), 0, t.discH, t.wash);
          body.set('aTCol', nb, ...rgb01(t.colour));
          nb += 1;
        }
        /* The cap: the roof takes the body's colour, a little lighter, as washed as the body. */
        cap.setMatrix(nc, place(m, t.x, t.y, d.foot + h, t.r, 1, t.r));
        const rc = mixRgb(t.colour, [255, 255, 255], 0.2);
        const lum = rc[0] * 0.3 + rc[1] * 0.59 + rc[2] * 0.11;
        cap.set('aCol', nc, ...rgb01(mixRgb(rc, [lum, lum, lum], t.wash * 0.5)), 0.6);
        nc += 1;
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
        L.nb = nb; L.np = np; L.nc = nc; L.nr = nr;
      });
      for (const L of lods) { L.body.commit(L.nb); L.plate.commit(L.np); L.cap.commit(L.nc); L.ring.commit(L.nr); }
      flag.commit(nf); mark.commit(nm);
    },
    /** Disc grooves on (1) or off (0) — they fade in with the zoom. */
    bands(k: number): void { own.uBands.value = k; },
    dispose(): void { for (const L of lods) { L.body.dispose(); L.plate.dispose(); L.cap.dispose(); L.ring.dispose(); } flag.dispose(); mark.dispose(); parent.remove(group); }
  };
}

export type TowerKit = ReturnType<typeof createTowers>;
