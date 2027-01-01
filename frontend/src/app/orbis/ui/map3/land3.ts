/**
 * ORBIS 3D — THE LAND OF A REGION as one mesh: every circle with the same gently uneven coast as on the flat map (`map/draw.ts`), its top, a rim a few
 * pixels wide, the cliff under it and, for a continent, the shallow water. The depth buffer unites the circles. What depends on the zoom (the width of
 * the rim, how high it has risen, its colours) are numbers given to the shader, so a mesh is made once and never while one zooms within a step.
 */

import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';

import type { Rgb } from '../../../cogita/worldmap/wmColors';
import { coastOf, seedOf, type MapRegion } from '../map/model';
import type { LandView } from './levels';

const VERTEX = /* glsl */ `
attribute vec2 dir; attribute float part;
uniform float uTop, uBase, uPx, uRim, uPad;
varying float vPart; varying vec2 vDir; varying float vFar;
void main() {
  float wide = part < 0.5 ? 0.0 : part < 3.5 ? uRim : 8.0;
  vec2 at = position.xy + dir * (uPad + wide * uPx);
  float h = part < 0.5 ? uTop : part < 2.5 ? uTop - 0.4 * uPx : part < 3.5 ? uBase : uBase + 0.2 * uPx;
  vec4 eye = viewMatrix * modelMatrix * vec4(at.x, h, at.y, 1.0);
  vPart = part; vDir = dir; vFar = -eye.z;
  gl_Position = projectionMatrix * eye;
}`;
const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uLand, uEdge, uSide, uShallow, uFog; uniform vec2 uHaze;
varying float vPart; varying vec2 vDir; varying float vFar;
void main() {
  vec3 c = vPart < 0.5 ? uLand : vPart < 1.5 ? uEdge : vPart < 3.5 ? uSide * (0.82 + 0.2 * dot(normalize(vDir + vec2(1e-5)), vec2(-0.6, 0.55))) : uShallow;
  c = mix(c, uFog, 0.55 * smoothstep(uHaze.x, uHaze.y, vFar));
  gl_FragColor = vec4(c, 1.0);
}`;

/** The uneven coast of a circle, as on the flat map. */
const waveAt = (seed: number, a: number): number =>
  0.55 * Math.sin((3 + Math.floor(seed * 3)) * a + seed * 6.28) + 0.3 * Math.sin((7 + Math.floor((seed * 13) % 4)) * a + seed * 37.7) + 0.15 * Math.sin(17 * a + seed * 91.1);

/** `zoom`: a power of two; the corners are as many as one can see at it. */
export function landGeometry(region: MapRegion, zoom: number): BufferGeometry {
  const sides = region.land.map((c) => Math.max(12, Math.min(168, Math.ceil(3.4 * Math.sqrt(c.r * zoom)))));
  const shallow = region.depth === 0;
  /* Per corner: top, rim, cliff above and below, shallow; and a middle for each fan. */
  const fans = shallow ? 3 : 2;
  const per = fans + 2;
  const points = sides.reduce((a, n) => a + n * per + fans, 0);
  const faces = sides.reduce((a, n) => a + n * (fans + 2), 0);
  const at = new Float32Array(points * 3), dir = new Float32Array(points * 2), part = new Float32Array(points);
  const index = new Uint32Array(faces * 3);
  let p = 0; let f = 0;
  const put = (x: number, y: number, dx: number, dy: number, which: number): number => {
    at[p * 3] = x; at[p * 3 + 1] = y; dir[p * 2] = dx; dir[p * 2 + 1] = dy; part[p] = which; p += 1;
    return p - 1;
  };
  const face = (a: number, b: number, c: number): void => { index[f] = a; index[f + 1] = b; index[f + 2] = c; f += 3; };
  region.land.forEach((c, k) => {
    const n = sides[k]!;
    const seed = seedOf(`${Math.round(c.x)}:${Math.round(c.y)}:${Math.round(c.r)}`);
    /* What the coast is widened by from afar is given to the shader (`uPad`), so that it grows without steps. */
    const { wave, pad } = coastOf(region, c.r, 1e9);
    const x = c.x - region.x, y = c.y - region.y;
    const round = (which: number): number => {
      const first = p;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const r = c.r + pad + wave * waveAt(seed, a);
        put(x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a), Math.sin(a), which);
      }
      return first;
    };
    for (const which of shallow ? [0, 1, 4] : [0, 1]) {
      const first = round(which);
      const middle = put(x, y, 0, 0, which);
      for (let i = 0; i < n; i += 1) face(middle, first + i, first + ((i + 1) % n));
    }
    const upper = round(2), lower = round(3);
    for (let i = 0; i < n; i += 1) { const j = (i + 1) % n; face(upper + i, upper + j, lower + i); face(upper + j, lower + j, lower + i); }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3));
  g.setAttribute('dir', new BufferAttribute(dir, 2));
  g.setAttribute('part', new BufferAttribute(part, 1));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

export function landMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide,
    uniforms: {
      uTop: { value: 0 }, uBase: { value: 0 }, uPx: { value: 1 }, uRim: { value: 1.5 }, uPad: { value: 0 }, uHaze: { value: [1, 2] },
      uLand: { value: new Vector3() }, uEdge: { value: new Vector3() }, uSide: { value: new Vector3() }, uShallow: { value: new Vector3() }, uFog: { value: new Vector3() }
    }
  });
}

/** Colours go to the screen as they are written: no light falls on the land, its cliffs are shaded by the shader. */
const put = (to: Vector3, c: Rgb): void => { to.set(c[0] / 255, c[1] / 255, c[2] / 255); };

export interface LandPaint { readonly land: Rgb; readonly edge: Rgb; readonly side: Rgb; readonly rim: number }
export interface Around { readonly shallow: Rgb; readonly haze: Rgb; readonly from: number; readonly to: number }

/** The meshes of the lands in sight; the ones not seen for longest go first. */
export class Lands {
  private readonly kept = new Map<string, { mesh: Mesh<BufferGeometry, ShaderMaterial>; zoom: number; seen: number }>();
  private now = 0;
  constructor(private readonly add: (m: Mesh) => void, private readonly drop: (m: Mesh) => void, private readonly most = 700) {}

  begin(): void { this.now += 1; for (const k of this.kept.values()) k.mesh.visible = false; }

  show(l: LandView, paint: LandPaint, around: Around): void {
    const step = Math.ceil(Math.log2(Math.max(1e-6, l.s)) / 2);
    let had = this.kept.get(l.region.id);
    if (had === undefined) {
      const mesh = new Mesh(landGeometry(l.region, 4 ** step), landMaterial());
      mesh.position.set(l.region.x, 0, l.region.y);
      mesh.frustumCulled = false;
      this.add(mesh);
      had = { mesh, zoom: step, seen: this.now };
      this.kept.set(l.region.id, had);
    } else if (had.zoom !== step) {
      had.mesh.geometry.dispose();
      had.mesh.geometry = landGeometry(l.region, 4 ** step);
      had.zoom = step;
    }
    had.seen = this.now;
    had.mesh.visible = true;
    had.mesh.renderOrder = l.region.depth;
    const u = had.mesh.material.uniforms;
    u.uTop!.value = l.top; u.uBase!.value = l.base; u.uPx!.value = 1 / l.s; u.uRim!.value = paint.rim;
    u.uPad!.value = l.region.depth === 0 ? Math.max(0, 6 / l.s - 34) : 0;
    u.uHaze!.value = [around.from, around.to];
    put(u.uLand!.value as Vector3, paint.land); put(u.uEdge!.value as Vector3, paint.edge); put(u.uSide!.value as Vector3, paint.side);
    put(u.uShallow!.value as Vector3, around.shallow); put(u.uFog!.value as Vector3, around.haze);
  }

  end(): void {
    if (this.kept.size <= this.most) return;
    const old = [...this.kept].filter(([, k]) => k.seen !== this.now).sort((a, b) => a[1].seen - b[1].seen);
    for (const [id, k] of old.slice(0, this.kept.size - this.most)) this.forget(id, k.mesh);
  }
  get size(): number { return this.kept.size; }
  dispose(): void { for (const [id, k] of [...this.kept]) this.forget(id, k.mesh); }
  private forget(id: string, mesh: Mesh<BufferGeometry, ShaderMaterial>): void { this.drop(mesh); mesh.geometry.dispose(); mesh.material.dispose(); this.kept.delete(id); }
}

export const colour = (c: Rgb): Color => new Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, 'srgb');
