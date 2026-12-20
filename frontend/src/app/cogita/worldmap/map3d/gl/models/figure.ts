/**
 * 2026-12-18 (r7, Part F) — FIGURES (helpers walking to the chosen tower, defenders of a fortress, story walkers). Interface:
 * <code>
 *   createFigures(parent, U) → { update(list, pal, pxH), dispose() }
 *   one FigureDraw per figure: ground point, foot height, facing (yaw, radians clockwise from north), state (full / half / hollow),
 *   `here` (1 … 0 while leaving: it shrinks away), whether it is a defender (warning colour), and
 *   (feedback 2026-12-19, points 8 + 9) the feet's step phase (absent / −1: standing), a size factor and an own colour (story walkers)
 *   draws      feedback 2026-12-19 (phone, point 8): a small PERSON OF FOUR SPHERES — two feet stepping (each lifts and swings
 *              forward in turn while walking), a body, a head — in the state's shade (helpers), the warning colour (defenders) or
 *              the story's colour with a light head (story walkers). Replaces the cone-and-hood helper and the knight.
 *              No lantern (owner 2026-12-19: its glow stood as a pale halo in front of every walker).
 * </code>
 * Triangles: 4 × 320 per figure (one instanced sphere). Draw calls: 1.
 */

import { Group, IcosahedronGeometry, Matrix4, type Object3D } from 'three';
import type { HelperState, M3Palette, Rgb } from '../../m3Types';
import { figureShade } from '../../m3Anim';
import { SITS } from '../../m3Walkers';
import { Inst, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms } from '../m3Kit';

export interface FigureDraw {
  readonly x: number; readonly y: number; readonly foot: number; readonly yaw: number; readonly state: HelperState; readonly here: number; readonly defender: boolean;
  /** The feet's step phase 0 … 1 while walking; absent or −1: standing; SITS: sitting (a story that still waits). */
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
 * The four spheres of a person 1 high (centre height, radii x/y/z, sideways offset, forward offset) for a step phase (−1: standing,
 * SITS: on the ground, the feet stretched forward, `SIT_H` high):
 * pure, so the check can see the feet move.
 */
export function personSpheres(step: number): readonly (readonly [number, number, number, number, number, number])[] {
  if (step === SITS) return [[0.09, 0.11, 0.08, 0.2, -0.13, 0.3], [0.09, 0.11, 0.08, 0.2, 0.13, 0.3], [0.23, 0.24, 0.23, 0.22, 0, 0], [0.59, 0.15, 0.15, 0.15, 0, 0.04]];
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
  const sphereGeo = merged([{ geo: new IcosahedronGeometry(1, 2), part: 0 }]);
  const spheres = new Inst(group, sphereGeo, kitMaterial(U), { aCol: 4 }, 64);
  const m = new Matrix4();
  let palKey = '';

  return {
    group,
    update(list: readonly FigureDraw[], pal: M3Palette): void {
      if (pal.key !== palKey) { palKey = pal.key; recolour(sphereGeo, rolesOf(pal)); }
      spheres.ensure(list.length * 4);
      let ns = 0;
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
      }
      spheres.commit(ns);
    },
    dispose(): void { spheres.dispose(); parent.remove(group); }
  };
}

export type FigureKit = ReturnType<typeof createFigures>;
