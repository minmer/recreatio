/**
 * 2026-12-18 (r7, Part F) — FIGURES (helpers walking to the chosen tower, knights defending a fortress). Interface:
 * <code>
 *   createFigures(parent, U) → { update(list, pal, pxH), dispose() }
 *   one FigureDraw per figure: ground point, foot height, facing (yaw, radians clockwise from north), state (full / half / hollow),
 *   `here` (1 … 0 while leaving: it shrinks away), whether it carries a lantern, and whether it is a defender (warning colour)
 *   draws      helper: a tunic (cone), a hood over the head, a walking staff, in the state's shade
 *              knight (a defender): legs, a tunic, a helmet with a plume, a round shield in front (the warning colour, by state), a spear
 *              lantern: an additive point sprite of the light colour in the hand (sized in px by distance), never a real light
 * </code>
 * Triangles: helper 60, knight 120 per instance. Draw calls: 3.
 */

import { BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Matrix4, Points, ShaderMaterial, AdditiveBlending, type Object3D } from 'three';
import type { HelperState, M3Palette } from '../../m3Types';
import { figureShade } from '../../m3Anim';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms } from '../m3Kit';
import { LANTERN_FS, LANTERN_VS } from '../m3Shaders';

export interface FigureDraw { readonly x: number; readonly y: number; readonly foot: number; readonly yaw: number; readonly state: HelperState; readonly here: number; readonly lantern: boolean; readonly defender: boolean }

/** A figure's height (world units). */
export const FIGURE_H = 7;
const WARN = [196, 62, 48] as const;
const T = (x: number, y: number, z: number) => at().makeTranslation(x, y, z);

export function createFigures(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  /* Unit figures, 1 high, facing −z (yaw 0 = north on the map). */
  const helperGeo = merged([
    { geo: new ConeGeometry(0.3, 0.66, 7), at: T(0, 0.33, 0), part: 0 },
    { geo: new IcosahedronGeometry(0.16, 0), at: T(0, 0.78, 0), part: 1, role: ROLE.sand },
    { geo: new ConeGeometry(0.17, 0.2, 6), at: at().makeRotationX(-0.25).premultiply(T(0, 0.9, 0.03)), part: 0 },
    { geo: new CylinderGeometry(0.018, 0.018, 0.95, 4), at: T(-0.3, 0.47, -0.14), part: 1, role: ROLE.wood }
  ]);
  const knightGeo = merged([
    { geo: new CylinderGeometry(0.1, 0.1, 0.28, 5), at: T(-0.1, 0.14, 0), part: 1, role: ROLE.dark },
    { geo: new CylinderGeometry(0.1, 0.1, 0.28, 5), at: T(0.1, 0.14, 0), part: 1, role: ROLE.dark },
    { geo: new CylinderGeometry(0.2, 0.26, 0.42, 7), at: T(0, 0.48, 0), part: 0 },
    { geo: new IcosahedronGeometry(0.17, 0), at: T(0, 0.82, 0), part: 1, role: ROLE.stone },
    { geo: new ConeGeometry(0.05, 0.2, 4), at: T(0, 1.02, 0.02), part: 0 },
    { geo: new CylinderGeometry(0.22, 0.22, 0.05, 8), at: at().makeRotationX(Math.PI / 2).premultiply(T(0, 0.5, -0.27)), part: 0 },
    { geo: new CylinderGeometry(0.1, 0.1, 0.06, 6), at: at().makeRotationX(Math.PI / 2).premultiply(T(0, 0.5, -0.3)), part: 1, role: ROLE.stone },
    { geo: new CylinderGeometry(0.018, 0.018, 1.2, 4), at: T(0.3, 0.6, -0.05), part: 1, role: ROLE.wood },
    { geo: new ConeGeometry(0.05, 0.14, 4), at: T(0.3, 1.27, -0.05), part: 1, role: ROLE.stone }
  ]);
  const helpers = new Inst(group, helperGeo, kitMaterial(U), { aCol: 4 }, 32);
  const knights = new Inst(group, knightGeo, kitMaterial(U), { aCol: 4 }, 16);
  let cap = 32;
  const lPos = new Float32BufferAttribute(new Float32Array(cap * 3), 3);
  const lOn = new Float32BufferAttribute(new Float32Array(cap), 1);
  const lGeo = new BufferGeometry();
  lGeo.setAttribute('position', lPos);
  lGeo.setAttribute('aOn', lOn);
  const lU = { uSize: { value: 9 }, uPxH: { value: 800 }, uGlow: { value: [1, 0.8, 0.4] } };
  const lMat = new ShaderMaterial({ vertexShader: LANTERN_VS, fragmentShader: LANTERN_FS, uniforms: lU, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const lanterns = new Points(lGeo, lMat);
  lanterns.frustumCulled = false;
  lanterns.matrixAutoUpdate = false;
  group.add(lanterns);
  const m = new Matrix4();
  let palKey = '';

  return {
    group,
    update(list: readonly FigureDraw[], pal: M3Palette, pxH: number): void {
      if (pal.key !== palKey) { palKey = pal.key; const roles = rolesOf(pal); recolour(helperGeo, roles); recolour(knightGeo, roles); lU.uGlow.value = rgb01(mixRgb(pal.lit, [255, 236, 170], 0.4)); }
      helpers.ensure(list.length); knights.ensure(list.length);
      if (list.length > cap) {
        while (cap < list.length) cap *= 2;
        lGeo.setAttribute('position', new Float32BufferAttribute(new Float32Array(cap * 3), 3));
        lGeo.setAttribute('aOn', new Float32BufferAttribute(new Float32Array(cap), 1));
      }
      const P = lGeo.getAttribute('position') as Float32BufferAttribute, O = lGeo.getAttribute('aOn') as Float32BufferAttribute;
      let nh = 0, nk = 0, nl = 0;
      for (const f of list) {
        if (f.here <= 0.01) continue;
        const s = FIGURE_H * (0.4 + 0.6 * f.here);
        const k = figureShade(f.state);
        if (f.defender) {
          knights.setMatrix(nk, place(m, f.x, f.y, f.foot, s, s, s, f.yaw));
          knights.set('aCol', nk, ...rgb01(mixRgb(pal.floor, WARN, k)), 0);
          nk += 1;
        } else {
          helpers.setMatrix(nh, place(m, f.x, f.y, f.foot, s, s, s, f.yaw));
          helpers.set('aCol', nh, ...rgb01(mixRgb(pal.floor, pal.lit, k)), 0);
          nh += 1;
        }
        if (f.lantern) {
          /* The lantern hangs in front at hand height. */
          P.setXYZ(nl, f.x + Math.sin(f.yaw) * 2.2, f.foot + s * 0.55, -(f.y + Math.cos(f.yaw) * 2.2));
          O.setX(nl, f.here * (f.state === 'hollow' ? 0.4 : 1));
          nl += 1;
        }
      }
      helpers.commit(nh); knights.commit(nk);
      lGeo.setDrawRange(0, nl);
      P.needsUpdate = true; O.needsUpdate = true;
      lU.uPxH.value = pxH;
      lanterns.visible = nl > 0;
    },
    dispose(): void { helpers.dispose(); knights.dispose(); lGeo.dispose(); lMat.dispose(); parent.remove(group); }
  };
}

export type FigureKit = ReturnType<typeof createFigures>;
