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
 *   createGuardians(parent, U, tier)   2026-12-24 (GUARDIANS-ORDER §3) — THE GUARDIANS OF KNOWLEDGE: the same four round forms, empty
 *              hands, quiet blue … violet per tower (`m3Guardians.guardianColour`), their own opacity (one who goes), a bow leaning body
 *              and head; poses from `m3GuardianFrame` (their lights are the overlay's, fixed px); 2026-12-26: only those near enough to
 *              be figures (`frame.lods`), and who holds his tower's banner has a hand on its pole (the banner itself: `tower.ts`)
 *   createFlowers(parent, U)   small flattened flowers coming up on the land of a guardian who gave way
 * </code>
 * Triangles: 4 × 320 per figure (one instanced sphere). Draw calls: 1 (+1 guardians, +1 flowers).
 */

import { FrontSide, Group, IcosahedronGeometry, Matrix4, ShaderMaterial, type Object3D } from 'three';
import type { HelperState, M3Palette, Rgb } from '../../m3Types';
import { figureShade } from '../../m3Anim';
import { SITS } from '../../m3Walkers';
import type { GuardianFrame } from '../../m3GuardianFrame';
import { IN_HAND } from '../../m3Guardians';
import { LIGHT } from '../m3Shaders';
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

/* -- 2026-12-24 (GUARDIANS-ORDER §3) — the guardians of knowledge ------------------------------------------------------------------- */

/** The four spheres of a standing or walking person, written into `out` (24 numbers; no allocation per frame). */
export function personSpheresInto(step: number, out: number[]): number[] {
  const walking = step >= 0;
  const a = walking ? Math.sin(step * 2 * Math.PI) : 0;
  const footR = 0.1, swing = 0.13, lift = 0.06;
  const bob = walking ? Math.abs(Math.cos(step * 2 * Math.PI)) * 0.02 : 0;
  putSphere(out, 0, footR + (walking ? Math.max(0, a) * lift : 0), footR * 1.1, footR * 0.8, footR * 1.3, -0.11, a * swing);
  putSphere(out, 6, footR + (walking ? Math.max(0, -a) * lift : 0), footR * 1.1, footR * 0.8, footR * 1.3, 0.11, -a * swing);
  putSphere(out, 12, 0.45 + bob, 0.22, 0.27, 0.2, 0, 0);
  putSphere(out, 18, 0.84 + bob, 0.15, 0.15, 0.15, 0, 0.01);
  return out;
}
function putSphere(out: number[], k: number, h: number, ra: number, rb: number, rc: number, side: number, fwd: number): void {
  out[k] = h; out[k + 1] = ra; out[k + 2] = rb; out[k + 3] = rc; out[k + 4] = side; out[k + 5] = fwd;
}

/** A guardian's figure with its own opacity (one who goes) — the kit's light, alpha per instance. */
const GUARD_VS = /* glsl */ `
attribute vec4 aCol;
attribute float aFade;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vA;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = aCol.rgb;
  vGlow = aCol.a;
  vA = aFade;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const GUARD_FS = /* glsl */ `
${LIGHT}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vA;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = rimmed(shade(vC, n, 1.0), n, vW);
  c = mix(c, vC * 1.15 + 0.08, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c, vW), vA);
}
`;

export interface GuardColours { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb }

/**
 * The guardians (one instanced sphere, four per person — five with a banner in the hand —, one draw call): `frame` holds their poses now, `height` one person's height
 * (world units, before growth), `colours(i)` the i-th's colours. A bow leans the body and the head forward and down a little.
 * Triangles: 4 × 320 per guardian (phone: 4 × 80).
 */
export function createGuardians(parent: Object3D, U: LightUniforms, tier: 'phone' | 'desktop') {
  const group = new Group();
  group.name = 'guardians';
  group.matrixAutoUpdate = false;
  parent.add(group);
  const sphereGeo = merged([{ geo: new IcosahedronGeometry(1, tier === 'phone' ? 1 : 2), part: 0 }]);
  const mat = new ShaderMaterial({ vertexShader: GUARD_VS, fragmentShader: GUARD_FS, uniforms: { ...U }, transparent: true, depthWrite: true, side: FrontSide });
  const spheres = new Inst(group, sphereGeo, mat, { aCol: 4, aFade: 1 }, 64);
  spheres.mesh.renderOrder = 6;
  const m = new Matrix4();
  const sp: number[] = new Array(24).fill(0);
  return {
    group,
    update(frame: GuardianFrame, height: number, colours: (i: number) => GuardColours): void {
      spheres.ensure(frame.nFigures * 5);
      if (spheres.mesh.renderOrder !== 6) spheres.mesh.renderOrder = 6;
      let ns = 0;
      for (let i = 0; i < frame.n; i += 1) {
        const f = frame.poses[i]!;
        if (frame.lods[i] !== 2 || f.here <= 0.01 || f.alpha <= 0.01) continue;
        const s = height * f.scale * (0.55 + 0.45 * f.here);
        const c = colours(i);
        const fx = Math.sin(f.yaw), fy = Math.cos(f.yaw), rx = Math.cos(f.yaw), ry = -Math.sin(f.yaw);
        personSpheresInto(f.step, sp);
        for (let k = 0; k < 4; k += 1) {
          let h = sp[k * 6]!, fwd = sp[k * 6 + 5]!;
          if (k === 2) { h -= 0.03 * f.bow; fwd += 0.06 * f.bow; }
          if (k === 3) { h -= 0.1 * f.bow; fwd += 0.17 * f.bow; }
          const side = sp[k * 6 + 4]!;
          const x = f.x + (rx * side + fx * fwd) * s, y = f.y + (ry * side + fy * fwd) * s;
          spheres.setMatrix(ns, place(m, x, y, f.foot + h * s, sp[k * 6 + 1]! * s, sp[k * 6 + 2]! * s, sp[k * 6 + 3]! * s, f.yaw));
          const col = k < 2 ? c.feet : k === 2 ? c.body : c.head;
          spheres.set('aCol', ns, col[0] / 255, col[1] / 255, col[2] / 255, k === 3 ? 0.12 : 0.04);
          spheres.set('aFade', ns, f.alpha);
          ns += 1;
        }
        if (frame.marks[i]?.banner === true) {
          const r = IN_HAND.handR * s;
          spheres.setMatrix(ns, place(m, f.x + IN_HAND.side * s, f.y, f.foot + IN_HAND.hand * s, r, r, r, 0));
          spheres.set('aCol', ns, c.head[0] / 255, c.head[1] / 255, c.head[2] / 255, 0.12);
          spheres.set('aFade', ns, f.alpha);
          ns += 1;
        }
      }
      spheres.commit(ns);
    },
    clear(): void { spheres.commit(0); },
    dispose(): void { spheres.dispose(); parent.remove(group); }
  };
}

/** The small flowers on the land of a guardian who gave way (one flattened sphere each, one draw call). */
export function createFlowers(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.name = 'flowers';
  group.matrixAutoUpdate = false;
  parent.add(group);
  const geo = merged([{ geo: new IcosahedronGeometry(1, 0), part: 0 }]);
  const blobs = new Inst(group, geo, kitMaterial(U), { aCol: 4 }, 32);
  const m = new Matrix4();
  return {
    group,
    update(frame: GuardianFrame, ground: (x: number, y: number) => number): void {
      blobs.ensure(frame.nFlowers);
      for (let i = 0; i < frame.nFlowers; i += 1) {
        const f = frame.flowers[i]!, r = 1.9 * f.size * f.k;
        blobs.setMatrix(i, place(m, f.x, f.y, ground(f.x, f.y) + 0.6 * f.k, r, r * 0.42, r, i * 0.7));
        blobs.set('aCol', i, f.tone[0] / 255, f.tone[1] / 255, f.tone[2] / 255, 0.18);
      }
      blobs.commit(frame.nFlowers);
    },
    clear(): void { blobs.commit(0); },
    dispose(): void { blobs.dispose(); parent.remove(group); }
  };
}
