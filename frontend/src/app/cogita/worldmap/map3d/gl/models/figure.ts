/**
 * 2026-12-18 (r7, Part F) — FIGURES (helpers walking to the chosen tower, defenders at a fortress; placeholder geometry). Interface:
 * <code>
 *   createFigures(parent, U) → { update(list, pal, pxH), dispose() }
 *   one FigureDraw per figure: ground point, foot height, facing (yaw, radians clockwise from north), state (full / half / hollow),
 *   `here` (1 … 0 while leaving: it shrinks away), whether it carries a lantern, and whether it is a defender (warning colour)
 *   draws      a low-poly body (a cone cloak and a head) in the state's shade, and a lantern: an additive point sprite of the light
 *              colour (sized in px by distance)
 * </code>
 * Draw calls: 2.
 */

import { BufferGeometry, ConeGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Matrix4, Points, ShaderMaterial, AdditiveBlending, type Object3D } from 'three';
import type { HelperState, M3Palette } from '../../m3Types';
import { figureShade } from '../../m3Anim';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms } from '../m3Kit';
import { LANTERN_FS, LANTERN_VS } from '../m3Shaders';

export interface FigureDraw { readonly x: number; readonly y: number; readonly foot: number; readonly yaw: number; readonly state: HelperState; readonly here: number; readonly lantern: boolean; readonly defender: boolean }

/** A figure's height (world units). */
export const FIGURE_H = 7;
const WARN = [196, 62, 48] as const;

export function createFigures(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const geo = merged([
    { geo: new ConeGeometry(0.32, 0.72, 6), at: at().makeTranslation(0, 0.36, 0), part: 0 },
    { geo: new IcosahedronGeometry(0.17, 0), at: at().makeTranslation(0, 0.84, 0), part: 1, role: ROLE.cloth }
  ]);
  const body = new Inst(group, geo, kitMaterial(U), { aCol: 4 }, 32);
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
      if (pal.key !== palKey) { palKey = pal.key; recolour(geo, rolesOf(pal)); lU.uGlow.value = rgb01(mixRgb(pal.lit, [255, 236, 170], 0.4)); }
      body.ensure(list.length);
      if (list.length > cap) {
        while (cap < list.length) cap *= 2;
        lGeo.setAttribute('position', new Float32BufferAttribute(new Float32Array(cap * 3), 3));
        lGeo.setAttribute('aOn', new Float32BufferAttribute(new Float32Array(cap), 1));
      }
      const P = lGeo.getAttribute('position') as Float32BufferAttribute, O = lGeo.getAttribute('aOn') as Float32BufferAttribute;
      let n = 0, nl = 0;
      for (const f of list) {
        if (f.here <= 0.01) continue;
        const s = FIGURE_H * (0.4 + 0.6 * f.here);
        body.setMatrix(n, place(m, f.x, f.y, f.foot, s, s, s, f.yaw));
        const k = figureShade(f.state);
        const c = f.defender ? mixRgb(pal.floor, WARN, k) : mixRgb(pal.floor, pal.lit, k);
        body.set('aCol', n, ...rgb01(c), 0);
        n += 1;
        if (f.lantern) {
          /* The lantern hangs in front at hand height. */
          P.setXYZ(nl, f.x + Math.sin(f.yaw) * 2.2, f.foot + s * 0.55, -(f.y + Math.cos(f.yaw) * 2.2));
          O.setX(nl, f.here * (f.state === 'hollow' ? 0.4 : 1));
          nl += 1;
        }
      }
      body.commit(n);
      lGeo.setDrawRange(0, nl);
      P.needsUpdate = true; O.needsUpdate = true;
      lU.uPxH.value = pxH;
      lanterns.visible = nl > 0;
    },
    dispose(): void { body.dispose(); lGeo.dispose(); lMat.dispose(); parent.remove(group); }
  };
}

export type FigureKit = ReturnType<typeof createFigures>;
