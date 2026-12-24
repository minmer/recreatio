/**
 * 2026-12-18 (r7, Part F) — THE KIT of the 3D map's models (lazy chunk): shared uniforms (the light), low-poly pieces merged into one
 * geometry with a part and a colour role per vertex, and growing instanced meshes.
 * <code>
 *   Piece      a three.js primitive, a placement, a part (0 the instance's colour · 1 a fixed colour by role · 2 the instance's colour,
 *              glowing) and a role (which palette colour a part-1 piece takes: `ROLE`)
 *   merged     flat-shaded (faceted) low-poly geometry with `aPart`, `aRole`, `aVCol` — recoloured in place when the light changes
 *   Inst       an InstancedMesh that grows (doubling), with named per-instance attributes
 * </code>
 */

import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial,
  type IUniform, type Object3D
} from 'three';
import type { M3Palette, Rgb } from '../m3Types';
import { KIT_FS, KIT_VS } from './m3Shaders';

/** The light's uniforms (one object, shared by every material: set once per frame). */
export interface LightUniforms {
  readonly uSun: IUniform<number[]>; readonly uSunCol: IUniform<number[]>; readonly uSkyCol: IUniform<number[]>; readonly uBounce: IUniform<number[]>;
  readonly uFogCol: IUniform<number[]>; readonly uFog: IUniform<number[]>;
  /** r8 Part 3 — aerial perspective: from, to (world units from the eye), strength (a slight fade towards the sky colour). */
  readonly uAir: IUniform<number[]>; readonly uTime: IUniform<number>; readonly uAmp: IUniform<number>;
  /** r8 Part 3: the relief's two channels — `uAmp` the hills, `uAmpM` the massif (`m3Relief.massifAmp`). */
  readonly uAmpM: IUniform<number>;
  /** r8 Part 4: the edge accent of models (0–1) and the device pixel ratio now (lines keep their CSS width). */
  readonly uRim: IUniform<number>; readonly uDpr: IUniform<number>;
  readonly uSway: IUniform<number>;
}

export const rgb01 = (c: Rgb): number[] => [c[0] / 255, c[1] / 255, c[2] / 255];
export const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function lightUniforms(): LightUniforms {
  return {
    uSun: { value: [0, 1, 0] }, uSunCol: { value: [0.5, 0.5, 0.5] }, uSkyCol: { value: [0.5, 0.5, 0.5] }, uBounce: { value: [0.3, 0.3, 0.3] },
    uFogCol: { value: [1, 1, 1] }, uFog: { value: [1e6, 2e6] }, uAir: { value: [1e6, 2e6, 0] }, uTime: { value: 0 }, uAmp: { value: 0 }, uAmpM: { value: 0 }, uRim: { value: 0.32 }, uDpr: { value: 1 }, uSway: { value: 1 }
  };
}

/*
  2026-12-24 (guardians order §6, "the mood of the world") — A WARM, LOW SUN. The sun stands lower than before (SUN_ELEV: about 34°
  by day, 29° in the dark look; was 47° / 36°) and is warm (SUN_WARM multiplies its colour; the dark look a little less), the sky's
  fill a touch cooler and stronger, so a flat field keeps about its brightness (−3 %) while walls towards the sun gain light and
  walls away from it stay in the sky's soft light — the modelling of a late afternoon. The long soft shadows are ground blobs that
  fall away from the sun (`shadowOf`: direction and length per unit of height). No shadow maps: the same cost on every tier.
*/
export const SUN_ELEV = { day: 0.6, dark: 0.5 } as const;
export const SUN_WARM = { day: [1, 0.9, 0.76], dark: [1, 0.95, 0.86] } as const;
/** The sky's fill: a hair cooler than neutral (the shadows read blue-grey, never brown). */
const SKY_COOL = [0.97, 0.99, 1.03] as const;
const SUN_AZ = (-135 * Math.PI) / 180;

/** Where shadows fall (ground x, y: away from the sun) and how long a shadow is per unit of height (soft: 0.62 × the true length). */
export function shadowOf(pal: Pick<M3Palette, 'dark'>): { readonly dx: number; readonly dy: number; readonly perH: number } {
  const elev = pal.dark ? SUN_ELEV.dark : SUN_ELEV.day;
  return { dx: -Math.sin(SUN_AZ), dy: -Math.cos(SUN_AZ), perH: 0.62 / Math.tan(elev) };
}

/**
 * The colour of those shadows: the ink half way to black, a little blue (shadows under a warm sun read cool); in the dark look (light
 * ink) a deep blue-black, so a shadow darkens the ground there too (before: the light ink's grey, hardly darker than the ground).
 */
export function shadowTone(pal: Pick<M3Palette, 'ink' | 'dark'>): Rgb {
  return pal.dark ? [10, 14, 28] : mixRgb(mixRgb(pal.ink, [0, 0, 0], 0.5), [24, 34, 64], 0.3);
}

/**
 * The light of a palette: the sun from the south-west (behind the camera's left at north up: the faces the camera sees are lit), low
 * and warm (above); the sky from above, the land's bounce from below.
 */
export function lightingOf(pal: M3Palette): { sun: number[]; sunCol: number[]; skyCol: number[]; bounce: number[]; fogCol: number[] } {
  const elev = pal.dark ? SUN_ELEV.dark : SUN_ELEV.day, az = SUN_AZ;
  /* Ground direction towards the sun (SW: x −, y −) → three (x, h, −y). */
  const gx = Math.sin(az), gy = Math.cos(az);
  const c = Math.cos(elev);
  const sky = rgb01(pal.sky);
  const sunK = pal.dark ? 0.4 : 0.62, skyK = pal.dark ? 0.57 : 0.63;
  const warm = pal.dark ? SUN_WARM.dark : SUN_WARM.day;
  const glow = rgb01(pal.glow.colour);
  const land = rgb01(pal.land);
  return {
    sun: [gx * c, Math.sin(elev), -gy * c],
    sunCol: [0, 1, 2].map((i) => sunK * warm[i]! * (0.75 + 0.25 * (glow[i]! * pal.glow.a + (1 - pal.glow.a)))),
    skyCol: [0, 1, 2].map((i) => skyK * SKY_COOL[i]! * (0.8 + 0.2 * sky[i]!)),
    bounce: [0, 1, 2].map((i) => skyK * 0.62 * (0.75 + 0.25 * land[i]!)),
    fogCol: sky
  };
}

export function setLight(U: LightUniforms, pal: M3Palette): void {
  const L = lightingOf(pal);
  U.uSun.value = L.sun; U.uSunCol.value = L.sunCol; U.uSkyCol.value = L.skyCol; U.uBounce.value = L.bounce; U.uFogCol.value = L.fogCol;
}

/* -- Pieces ----------------------------------------------------------------------------------------------------------------------- */

/** Colour roles of part-1 pieces (fixed colours, from the palette). */
export const ROLE = { trunk: 0, stone: 1, roof: 2, dark: 3, ink: 4, cloth: 5, wood: 6, sand: 7 } as const;
export type Role = (typeof ROLE)[keyof typeof ROLE];

export function rolesOf(pal: M3Palette): Rgb[] {
  const stone = mixRgb(pal.land, pal.floor, 0.55);
  return [
    pal.trunk, mixRgb(stone, pal.ink, 0.08), mixRgb([168, 84, 58], pal.tint, pal.tintK), mixRgb(pal.ink, pal.land, 0.25), pal.ink,
    mixRgb(pal.surface, pal.floor, 0.2), mixRgb(pal.trunk, pal.sand, 0.35), pal.sand
  ];
}

export interface Piece { readonly geo: BufferGeometry; readonly at?: Matrix4; readonly part: 0 | 1 | 2; readonly role?: Role }

/** Pieces merged into one flat-shaded geometry (aPart, aRole; aVCol filled by `recolour`). */
export function merged(pieces: readonly Piece[], smooth = false): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], role: number[] = [];
  for (const p of pieces) {
    const g = p.geo.index !== null ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.at !== undefined) g.applyMatrix4(p.at);
    if (!smooth) { g.deleteAttribute('normal'); g.computeVertexNormals(); }
    const P = g.getAttribute('position'), N = g.getAttribute('normal');
    for (let i = 0; i < P.count; i += 1) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      part.push(p.part); role.push(p.role ?? 0);
    }
    g.dispose();
    p.geo.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  out.setAttribute('aPart', new Float32BufferAttribute(part, 1));
  out.setAttribute('aRole', new Float32BufferAttribute(role, 1));
  out.setAttribute('aVCol', new Float32BufferAttribute(new Float32Array(pos.length), 3));
  return out;
}

/** Fill `aVCol` from the roles. */
export function recolour(geo: BufferGeometry, roles: readonly Rgb[]): void {
  const R = geo.getAttribute('aRole'), C = geo.getAttribute('aVCol') as Float32BufferAttribute;
  for (let i = 0; i < R.count; i += 1) { const c = roles[R.getX(i)] ?? roles[0]!; C.setXYZ(i, c[0] / 255, c[1] / 255, c[2] / 255); }
  C.needsUpdate = true;
}

export const at = (): Matrix4 => new Matrix4();

/* -- Materials ---------------------------------------------------------------------------------------------------------------------- */

export function kitMaterial(U: LightUniforms, o: { readonly sway?: boolean; readonly jitter?: boolean } = {}): ShaderMaterial {
  const defines: Record<string, string> = {};
  if (o.sway === true) defines.SWAY = '1';
  if (o.jitter === true) defines.JITTER = '1';
  return new ShaderMaterial({ vertexShader: KIT_VS, fragmentShader: KIT_FS, uniforms: { ...U }, defines, side: DoubleSide });
}

/* -- Growing instanced meshes ------------------------------------------------------------------------------------------------------- */

export class Inst {
  mesh: InstancedMesh;
  private cap: number;
  readonly attrs: Record<string, InstancedBufferAttribute> = {};
  private readonly sizes: Readonly<Record<string, number>>;

  constructor(readonly parent: Object3D, readonly geo: BufferGeometry, readonly mat: ShaderMaterial, sizes: Readonly<Record<string, number>>, cap = 16) {
    this.sizes = sizes;
    this.cap = cap;
    this.mesh = this.make(cap);
  }

  private make(cap: number): InstancedMesh {
    for (const [name, size] of Object.entries(this.sizes)) {
      const a = new InstancedBufferAttribute(new Float32Array(cap * size), size);
      this.attrs[name] = a;
      this.geo.setAttribute(name, a);
    }
    const m = new InstancedMesh(this.geo, this.mat, cap);
    m.frustumCulled = false;
    m.count = 0;
    m.matrixAutoUpdate = false;
    this.parent.add(m);
    return m;
  }

  /** Room for n instances (a new mesh when it grows; the old one is removed, the geometry kept). */
  ensure(n: number): void {
    if (n <= this.cap) return;
    let cap = this.cap;
    while (cap < n) cap *= 2;
    this.parent.remove(this.mesh);
    this.mesh.dispose();
    this.cap = cap;
    this.mesh = this.make(cap);
  }

  setMatrix(i: number, m: Matrix4): void { this.mesh.setMatrixAt(i, m); }
  set(name: string, i: number, ...v: number[]): void { const a = this.attrs[name]!; (a.array as Float32Array).set(v, i * a.itemSize); }

  commit(n: number): void {
    this.mesh.count = n;
    /* Nothing to draw: no draw call at all. */
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const a of Object.values(this.attrs)) a.needsUpdate = true;
  }

  dispose(): void { this.parent.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); this.mat.dispose(); }
}

/** A placement: at (x, foot, −y), turned by `yaw` (radians, clockwise from north), scaled. */
export function place(m: Matrix4, x: number, y: number, h: number, sx: number, sy: number, sz: number, yaw = 0): Matrix4 {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  /* Rotation about three's y axis by −yaw (clockwise seen from above). */
  return m.set(
    c * sx, 0, -s * sz, x,
    0, sy, 0, h,
    s * sx, 0, c * sz, -y,
    0, 0, 0, 1
  );
}

export const colourOf = (c: Rgb): Color => new Color(c[0] / 255, c[1] / 255, c[2] / 255);
