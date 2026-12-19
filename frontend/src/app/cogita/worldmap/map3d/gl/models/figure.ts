/**
 * 2026-12-18 (r7, Part F) — FIGURES (helpers walking to the chosen tower, defenders of a fortress, story walkers). Interface:
 * <code>
 *   createFigures(parent, U) → { update(list, pal, pxH), dispose() }
 *   one FigureDraw per figure: ground point, foot height, facing (yaw, radians clockwise from north), state (full / half / hollow),
 *   `here` (1 … 0 while leaving: it shrinks away), whether it carries a lantern, whether it is a defender (warning colour), and
 *   (feedback 2026-12-19, points 8 + 9) the feet's step phase (absent / −1: standing), a size factor and an own colour (story walkers)
 *   draws      feedback 2026-12-19 (phone, point 8): a small PERSON OF FOUR SPHERES — two feet stepping (each lifts and swings
 *              forward in turn while walking), a body, a head — in the state's shade (helpers), the warning colour (defenders) or
 *              the story's colour with a light head (story walkers). Replaces the cone-and-hood helper and the knight.
 *              lantern: an additive point sprite of the light colour in the hand (sized in px by distance), never a real light
 * </code>
 * Triangles: 4 × 80 per figure (one instanced sphere). Draw calls: 2.
 */

import { BufferGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Matrix4, Points, ShaderMaterial, AdditiveBlending, type Object3D } from 'three';
import type { HelperState, M3Palette, Rgb } from '../../m3Types';
import { figureShade } from '../../m3Anim';
import { Inst, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms } from '../m3Kit';
import { LANTERN_FS, LANTERN_VS } from '../m3Shaders';

export interface FigureDraw {
  readonly x: number; readonly y: number; readonly foot: number; readonly yaw: number; readonly state: HelperState; readonly here: number; readonly lantern: boolean; readonly defender: boolean;
  /** The feet's step phase 0 … 1 while walking; absent or −1: standing. */
  readonly step?: number;
  /** Size factor (story walkers: taller). */
  readonly scale?: number;
  /** An own body colour (story walkers: the story's). */
  readonly colour?: Rgb;
}

/** A figure's height (world units). */
export const FIGURE_H = 7;
const WARN = [196, 62, 48] as const;

/**
 * The four spheres of a person 1 high (centre height, radii x/y/z, sideways offset, forward offset) for a step phase (−1: standing):
 * pure, so the check can see the feet move.
 */
export function personSpheres(step: number): readonly (readonly [number, number, number, number, number, number])[] {
  const walking = step >= 0;
  const a = walking ? Math.sin(step * 2 * Math.PI) : 0;
  const footR = 0.1, swing = 0.13, lift = 0.06;
  const left: [number, number, number, number, number, number] = [footR + (walking ? Math.max(0, a) * lift : 0), footR * 1.1, footR * 0.8, footR * 1.3, -0.11, a * swing];
  const right: [number, number, number, number, number, number] = [footR + (walking ? Math.max(0, -a) * lift : 0), footR * 1.1, footR * 0.8, footR * 1.3, 0.11, -a * swing];
  const bob = walking ? Math.abs(Math.cos(step * 2 * Math.PI)) * 0.02 : 0;
  return [left, right, [0.45 + bob, 0.22, 0.27, 0.2, 0, 0], [0.84 + bob, 0.15, 0.15, 0.15, 0, 0.01]];
}

export function createFigures(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  /* One unit sphere, four instances per figure. */
  const sphereGeo = merged([{ geo: new IcosahedronGeometry(1, 1), part: 0 }]);
  const spheres = new Inst(group, sphereGeo, kitMaterial(U), { aCol: 4 }, 64);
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
      if (pal.key !== palKey) { palKey = pal.key; recolour(sphereGeo, rolesOf(pal)); lU.uGlow.value = rgb01(mixRgb(pal.lit, [255, 236, 170], 0.4)); }
      spheres.ensure(list.length * 4);
      if (list.length > cap) {
        while (cap < list.length) cap *= 2;
        lGeo.setAttribute('position', new Float32BufferAttribute(new Float32Array(cap * 3), 3));
        lGeo.setAttribute('aOn', new Float32BufferAttribute(new Float32Array(cap), 1));
      }
      const P = lGeo.getAttribute('position') as Float32BufferAttribute, O = lGeo.getAttribute('aOn') as Float32BufferAttribute;
      let ns = 0, nl = 0;
      for (const f of list) {
        if (f.here <= 0.01) continue;
        const s = FIGURE_H * (f.scale ?? 1) * (0.4 + 0.6 * f.here);
        const k = figureShade(f.state);
        const body: Rgb = f.colour ?? (f.defender ? mixRgb(pal.floor, WARN, k) : mixRgb(pal.floor, pal.lit, k));
        const head: Rgb = f.colour !== undefined ? mixRgb(f.colour, [255, 250, 240], 0.55) : body;
        const feet: Rgb = mixRgb(body, pal.floor, 0.35);
        const fx = Math.sin(f.yaw), fy = Math.cos(f.yaw), rx = Math.cos(f.yaw), ry = -Math.sin(f.yaw);
        personSpheres(f.step ?? -1).forEach(([h, ra, rb, rc, side, fwd], i) => {
          const x = f.x + (rx * side + fx * fwd) * s, y = f.y + (ry * side + fy * fwd) * s;
          spheres.setMatrix(ns, place(m, x, y, f.foot + h * s, ra * s, rb * s, rc * s, f.yaw));
          spheres.set('aCol', ns, ...rgb01(i < 2 ? feet : i === 2 ? body : head), f.colour !== undefined ? 0.25 : 0);
          ns += 1;
        });
        if (f.lantern) {
          /* The lantern hangs in front at hand height. */
          P.setXYZ(nl, f.x + fx * 2.2, f.foot + s * 0.55, -(f.y + fy * 2.2));
          O.setX(nl, f.here * (f.state === 'hollow' ? 0.4 : 1));
          nl += 1;
        }
      }
      spheres.commit(ns);
      lGeo.setDrawRange(0, nl);
      P.needsUpdate = true; O.needsUpdate = true;
      lU.uPxH.value = pxH;
      lanterns.visible = nl > 0;
    },
    dispose(): void { spheres.dispose(); lGeo.dispose(); lMat.dispose(); parent.remove(group); }
  };
}

export type FigureKit = ReturnType<typeof createFigures>;
