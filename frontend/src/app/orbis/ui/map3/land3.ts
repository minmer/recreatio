/**
 * ORBIS 3D — THE LAND OF A REGION as one mesh: every circle with the same gently uneven coast as on the flat map (`map/draw.ts`), its top, a rim a few
 * pixels wide, the cliff under it and, for a continent, the shallow water. The depth buffer unites the circles. What depends on the zoom (the width of
 * the rim, how high it has risen, its colours) are numbers given to the shader, so a mesh is made once and never while one zooms within a step.
 */

import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';

import type { Rgb } from '../../../cogita/worldmap/wmColors';
import { coastOf, seedOf, type MapRegion } from '../map/model';
import { groundOf, reachOf } from '../map/ground';
import type { LandView } from './levels';

const VERTEX = /* glsl */ `
attribute vec2 dir; attribute float part;
uniform float uTop, uBase, uPx, uRim, uPad;
varying float vPart; varying vec2 vDir; varying float vFar;
void main() {
  float wide = part < 0.5 ? 0.0 : part < 3.5 ? uRim : part < 4.5 ? 8.0 : -1.5;
  vec2 at = position.xy + dir * (uPad + wide * uPx);
  float h = part < 0.5 ? uTop : part < 2.5 ? uTop - 0.4 * uPx : part < 3.5 ? uBase : part > 4.5 && part < 5.5 ? uTop - 0.4 * uPx : uBase + 0.2 * uPx;
  vec4 eye = viewMatrix * modelMatrix * vec4(at.x, h, at.y, 1.0);
  vPart = part > 5.5 ? 4.0 : part > 4.5 ? 1.0 : part; vDir = dir; vFar = -eye.z;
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

/** Is this point well inside another circle? Then no coast is to be seen there. */
function coverOf(region: MapRegion, zoom: number): (x: number, y: number, own: number) => boolean {
  const cell = Math.max(60, ...region.land.map((c) => c.r)) * 1.2;
  const grid = new Map<string, number[]>();
  const less = 3 + 3 / zoom;
  region.land.forEach((c, k) => {
    const r = c.r;
    for (let x = Math.floor((c.x - r) / cell); x <= Math.floor((c.x + r) / cell); x += 1) for (let y = Math.floor((c.y - r) / cell); y <= Math.floor((c.y + r) / cell); y += 1) {
      const key = `${x}:${y}`;
      const list = grid.get(key);
      if (list === undefined) grid.set(key, [k]); else list.push(k);
    }
  });
  const reach = reachOf(region) - less;
  return (x, y, own) => (grid.get(`${Math.floor(x / cell)}:${Math.floor(y / cell)}`) ?? []).some((k) => {
    const c = region.land[k]!;
    const r = c.r + reach;
    return k !== own && r > 0 && (c.x - x) ** 2 + (c.y - y) ** 2 < r * r;
  });
}

/** `zoom`: a power of two; the corners are as many as one can see at it. */
export function landGeometry(region: MapRegion, zoom: number): BufferGeometry {
  const at: number[] = [], dir: number[] = [], part: number[] = [], index: number[] = [];
  const put = (x: number, y: number, dx: number, dy: number, which: number): number => {
    at.push(x, y, 0); dir.push(dx, dy); part.push(which);
    return part.length - 1;
  };
  const shallow = region.depth === 0;
  const covered = coverOf(region, zoom);
  region.land.forEach((c, k) => {
    const n = Math.max(12, Math.min(220, Math.ceil(4.6 * Math.sqrt(c.r * zoom))));
    const seed = seedOf(`${Math.round(c.x)}:${Math.round(c.y)}:${Math.round(c.r)}`);
    /* What the coast is widened by from afar is given to the shader (`uPad`), so that it grows without steps. */
    const { wave, pad } = coastOf(region, c.r, 1e9);
    const corners = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const r = c.r + pad + wave * waveAt(seed, a);
      const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
      return { x: x - region.x, y: y - region.y, dx: Math.cos(a), dy: Math.sin(a), hidden: covered(x, y, k) };
    });
    const middle = put(c.x - region.x, c.y - region.y, 0, 0, 0);
    const first = part.length;
    for (const o of corners) put(o.x, o.y, o.dx, o.dy, 0);
    for (let i = 0; i < n; i += 1) index.push(middle, first + i, first + ((i + 1) % n));
    /* Rim, cliff and shallow water only where there is a coast: a land of many circles is nearly all inside. */
    for (let i = 0; i < n; i += 1) {
      const p = corners[i]!, q = corners[(i + 1) % n]!;
      if (p.hidden && q.hidden) continue;
      const strip = (upper: number, lower: number): void => {
        const a = put(p.x, p.y, p.dx, p.dy, upper), b = put(q.x, q.y, q.dx, q.dy, upper), c2 = put(p.x, p.y, p.dx, p.dy, lower), d = put(q.x, q.y, q.dx, q.dy, lower);
        index.push(a, b, c2, b, d, c2);
      };
      /* 5 and 6: the inner edge of a rim, a little under the land. */
      strip(5, 1);
      strip(2, 3);
      if (shallow) strip(6, 4);
    }
  });
  const { holes, half } = groundOf(region);
  for (const [x, y] of holes) {
    const a = put(x - region.x - half, y - region.y - half, 0, 0, 0);
    put(x - region.x + half, y - region.y - half, 0, 0, 0); put(x - region.x - half, y - region.y + half, 0, 0, 0); put(x - region.x + half, y - region.y + half, 0, 0, 0);
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('dir', new BufferAttribute(new Float32Array(dir), 2));
  g.setAttribute('part', new BufferAttribute(new Float32Array(part), 1));
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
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
  private until = 0;
  /** Something waits for the next picture: making many lands at once would make a picture late. */
  late = false;
  constructor(private readonly add: (m: Mesh) => void, private readonly drop: (m: Mesh) => void, private readonly most = 700) {}

  begin(): void { this.now += 1; this.until = performance.now() + 5; this.late = false; for (const k of this.kept.values()) k.mesh.visible = false; }

  show(l: LandView, paint: LandPaint, around: Around): void {
    const step = Math.ceil(Math.log2(Math.max(1e-6, l.s)) / 2);
    let had = this.kept.get(l.region.id);
    const busy = performance.now() > this.until;
    /* One that has hardly risen from its parent can come one picture later, and finer corners too. */
    if (busy && had === undefined && l.risen < 0.35) { this.late = true; return; }
    if (busy && had !== undefined && had.zoom < step) this.late = true;
    if (had === undefined) {
      const mesh = new Mesh(landGeometry(l.region, 4 ** step), landMaterial());
      mesh.position.set(l.region.x, 0, l.region.y);
      mesh.frustumCulled = false;
      this.add(mesh);
      had = { mesh, zoom: step, seen: this.now };
      this.kept.set(l.region.id, had);
    } else if (!busy && (had.zoom < step || had.zoom > step + 1)) {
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
