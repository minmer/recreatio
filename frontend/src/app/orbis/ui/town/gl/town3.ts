/**
 * ORBIS TOWN — THE PICTURE (three.js, loaded only with the view): land, sea and brook, one long list of houses, trees, people. What stands where comes from
 * `plan`, `land` and `houses`; here it is only drawn. About fifteen things to draw, whatever the size of the town. Shadows are painted into the ground.
 */

import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh as Body, PerspectiveCamera, PlaneGeometry, RedFormat, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Vector3, WebGLRenderer, type IUniform
} from 'three';

import { mix, type Rgb } from '../../../../cogita/worldmap/wmColors';
import { mapPalette, type MapLight } from '../../../../cogita/worldmap/wmDaylight';
import { chance } from '../../../place/shapes';
import { FOV, type Eye } from '../camera';
import { grassColour, grassTile } from '../grass';
import type { HouseState, Look } from '../houses';
import { heightAt, landOf, paint, type Ground, type Land, type Shade } from '../land';
import type { Stand } from '../life';
import { plotCorners, type Plot, type TownPlan } from '../plan';
import { beam, box, CLOTH, house, MAT, Mesh, scaffold, Spot, stall, well } from './build';
import { BROOK_FS, BROOK_VS, HOUSE_FS, HOUSE_VS, MANY_FS, MANY_VS, POOL_FS, POOL_VS, SEA_FS, SEA_VS, TERRAIN_FS, TERRAIN_VS } from './shaders';

export interface Standing { readonly plot: number; readonly id: string; readonly look: Look; readonly state: HouseState }
export interface Counts { readonly calls: number; readonly triangles: number }
export interface TownPicture {
  readonly land: () => Land | null;
  /** Another town: its land, trees, markets. */
  town(plan: TownPlan, heights: ReadonlyMap<string, number>): void;
  /** What stands now. Houses in `done` have just been won: their scaffold comes down. */
  stand(houses: readonly Standing[], done: ReadonlySet<string>): void;
  light(light: MapLight, hour: number): void;
  size(w: number, h: number, dpr: number): void;
  /** `clock`: seconds for water and wind. `true`: something is still moving by itself. */
  draw(eye: Eye, clock: number, people: readonly Stand[], now: number): boolean;
  /** How high a house reaches, for the hand. */
  high(id: string): number;
  /** The scaffold is down at once. */
  skip(): void;
  counts(): Counts;
  dispose(): void;
}

const rgb = (c: Rgb): number[] => [c[0] / 255, c[1] / 255, c[2] / 255];
/* The families of colour the regions of the earlier world have, held back. */
const QUARTERS: readonly Rgb[] = [[92, 160, 80], [206, 172, 96], [96, 156, 150], [180, 184, 80], [196, 158, 120], [84, 160, 128], [212, 164, 104], [132, 166, 84]];
const SINK = 900;

export function makeTown(canvas: HTMLCanvasElement, lost: () => void, phone: boolean): TownPicture | null {
  let gl: WebGLRenderer;
  try { gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default', stencil: false }); } catch { return null; }
  const gone = (e: Event): void => { e.preventDefault(); lost(); };
  canvas.addEventListener('webglcontextlost', gone);
  const stage = new Scene(), camera = new PerspectiveCamera((FOV * 180) / Math.PI, 1, 2, 9000);
  const U: Record<string, IUniform> = {
    uSun: { value: [0, 1, 0] }, uSunCol: { value: [0.6, 0.6, 0.6] }, uSkyCol: { value: [0.6, 0.6, 0.6] }, uBounce: { value: [0.4, 0.4, 0.4] }, uFogCol: { value: [1, 1, 1] }, uFog: { value: [1e6, 2e6] }, uAir: { value: [1e6, 2e6, 0] },
    uNight: { value: 0 }, uTime: { value: 0 }, uSand: { value: [0.9, 0.85, 0.7] }, uWater: { value: [0.4, 0.6, 0.8] }, uTrunk: { value: [0.35, 0.26, 0.18] }
  };
  const grass = new DataTexture(grassTile(phone ? 256 : 512), phone ? 256 : 512, phone ? 256 : 512, RGBAFormat);
  grass.wrapS = RepeatWrapping; grass.wrapT = RepeatWrapping; grass.magFilter = LinearFilter; grass.minFilter = LinearMipmapLinearFilter; grass.generateMipmaps = true; grass.anisotropy = phone ? 1 : 4; grass.needsUpdate = true;
  const G: Record<string, IUniform> = { ...U, uGrass: { value: grass }, uCover: { value: null }, uTint: { value: null }, uBox: { value: [0, 0, 1, 1] }, uGrassC: { value: [0.4, 0.6, 0.3] }, uRock: { value: [0.5, 0.45, 0.4] }, uEarth: { value: [0.66, 0.55, 0.4] }, uPave: { value: [0.72, 0.68, 0.6] }, uHill: { value: 0.6 }, uTintK: { value: 0.34 } };
  const W: Record<string, IUniform> = { ...U, uShore: { value: null }, uShoreBox: { value: [0, 0, 1, 1] } };
  const sinkU: Record<string, IUniform> = { ...U, uSink: { value: [0, 0] } };
  const lean = phone ? { LEAN: '1' } : undefined;
  const mats = {
    ground: new ShaderMaterial({ vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS, uniforms: G, ...(lean === undefined ? {} : { defines: lean }) }),
    sea: new ShaderMaterial({ vertexShader: SEA_VS, fragmentShader: SEA_FS, uniforms: W }),
    brook: new ShaderMaterial({ vertexShader: BROOK_VS, fragmentShader: BROOK_FS, uniforms: U, side: DoubleSide, transparent: true }),
    house: new ShaderMaterial({ vertexShader: HOUSE_VS, fragmentShader: HOUSE_FS, uniforms: { ...U, uSink: { value: [0, 0] } }, side: DoubleSide }),
    sink: new ShaderMaterial({ vertexShader: HOUSE_VS, fragmentShader: HOUSE_FS, uniforms: sinkU, side: DoubleSide }),
    tree: new ShaderMaterial({ vertexShader: MANY_VS, fragmentShader: MANY_FS, uniforms: U, side: DoubleSide, defines: { SWAY: '1' } }),
    people: new ShaderMaterial({ vertexShader: MANY_VS, fragmentShader: MANY_FS, uniforms: U }),
    pool: new ShaderMaterial({ vertexShader: POOL_VS, fragmentShader: POOL_FS, uniforms: U, transparent: true, blending: AdditiveBlending, depthWrite: false })
  };
  const sea = new Body(new PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), mats.sea);
  sea.frustumCulled = false; stage.add(sea);

  let plan: TownPlan | null = null, land: Land | null = null;
  let ground: Body | null = null, brook: Body | null = null, houses: Body | null = null, falling: Body | null = null, fellAt = -1;
  let trees: InstancedMesh[] = [], pools: InstancedMesh | null = null;
  const drop = (b: Body | InstancedMesh | null): void => { if (b === null) return; stage.remove(b); b.geometry.dispose(); if (b instanceof InstancedMesh) b.dispose(); };
  const highs = new Map<string, number>();
  let last: { readonly list: readonly Standing[] } | null = null;
  let shadow = { dx: 0.707, dy: 0.707, per: 0.9 };

  /* People: a few round forms each, as in the earlier world. */
  const MOST = phone ? 26 : 72, FORMS = 5;
  const ball = new IcosahedronGeometry(1, phone ? 1 : 2); ball.setAttribute('aPart', new BufferAttribute(new Float32Array(ball.getAttribute('position').count), 1));
  const people = new InstancedMesh(ball, mats.people, MOST * FORMS);
  const peopleTint = new InstancedBufferAttribute(new Float32Array(MOST * FORMS * 4), 4);
  ball.setAttribute('aTint', peopleTint); people.frustumCulled = false; people.count = 0; stage.add(people);
  const carts: Body[] = [];
  const cart = (n: number): Body => {
    let c = carts[n];
    if (c === undefined) { const m = new Mesh(); cartOf(m, n); c = new Body(m.geometry(), mats.house); c.matrixAutoUpdate = false; c.frustumCulled = false; carts.push(c); stage.add(c); }
    return c;
  };

  /* -- The land --------------------------------------------------------------------------------------------------------- */
  const groundOf = (l: Land): BufferGeometry => {
    const { n, step, h } = l, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), own = new Float32Array(n * n * 3);
    const at = (i: number, j: number): number => h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))]!;
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const k = j * n + i, gx = (at(i + 1, j) - at(i - 1, j)) / (2 * step), gy = (at(i, j + 1) - at(i, j - 1)) / (2 * step), d = Math.hypot(gx, gy, 1);
      pos.set([l.x0 + i * step, h[k]!, -(l.y0 + j * step)], k * 3); nor.set([-gx / d, 1 / d, gy / d], k * 3);
      const r = 4, mean = (at(i - r, j) + at(i + r, j) + at(i, j - r) + at(i, j + r) + at(i - 2 * r, j) + at(i + 2 * r, j) + at(i, j - 2 * r) + at(i, j + 2 * r)) / 8, v = (h[k]! - mean) / (r * step * 1.5);
      own.set([l.shore[k]!, l.wood[k]!, Math.min(1.25, Math.max(0.62, 1 + v * (v < 0 ? 0.55 : 0.4)))], k * 3);
    }
    const idx = new Uint32Array((n - 1) * (n - 1) * 6); let q = 0;
    for (let j = 0; j < n - 1; j += 1) for (let i = 0; i < n - 1; i += 1) { const k = j * n + i; if (h[k]! < -20 && h[k + n + 1]! < -20 && h[k + 1]! < -20 && h[k + n]! < -20) continue; idx.set([k, k + 1, k + n, k + 1, k + n + 1, k + n], q); q += 6; }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aLand', new BufferAttribute(own, 3)); g.setIndex(new BufferAttribute(idx.slice(0, q), 1));
    return g;
  };
  const texture = (data: Uint8Array, w: number, h: number, red = false): DataTexture => {
    const t = new DataTexture(data, w, h, red ? RedFormat : RGBAFormat); t.magFilter = LinearFilter; t.minFilter = red ? LinearFilter : LinearMipmapLinearFilter; t.generateMipmaps = !red; t.anisotropy = phone ? 2 : 8; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  };
  const swap = (u: IUniform, t: DataTexture): void => { (u.value as DataTexture | null)?.dispose(); u.value = t; };

  const tint = (p: TownPlan, x0: number, y0: number, wide: number): DataTexture => {
    const n = 96, data = new Uint8Array(n * n * 4), s = wide / n, colours = p.quarters.map((q) => rgb(QUARTERS[Math.floor(chance(`${q.id}#`) * QUARTERS.length)]!));
    /* Two neighbours never in the same colour. */
    p.quarters.forEach((q, i) => { let k = Math.floor(chance(`${q.id}#`) * QUARTERS.length); while (i > 0 && i < QUARTERS.length && colours.slice(0, i).some((c) => c[0] === QUARTERS[k]![0] / 255)) k = (k + 1) % QUARTERS.length; colours[i] = rgb(QUARTERS[k]!); });
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const x = x0 + (i + 0.5) * s, y = y0 + (j + 0.5) * s, c = [0, 0, 0]; let sum = 1e-9, least = 1e9;
      for (const o of p.plots) { const d = (o.x - x) ** 2 + (o.y - y) ** 2, w = 1 / (1 + d / 260) ** 3; least = Math.min(least, d); sum += w; const q = colours[o.quarter]!; c[0]! += q[0]! * w; c[1]! += q[1]! * w; c[2]! += q[2]! * w; }
      const a = Math.max(0, Math.min(1, 1.5 - Math.sqrt(least) / 62));
      data.set([(c[0]! / sum) * 255, (c[1]! / sum) * 255, (c[2]! / sum) * 255, a * 255], (j * n + i) * 4);
    }
    return texture(data, n, n);
  };

  const treeShapes = (): BufferGeometry[] => {
    const seg = phone ? 5 : 7;
    const join = (parts: readonly (readonly [BufferGeometry, number])[]): BufferGeometry => {
      const pos: number[] = [], nor: number[] = [], part: number[] = [];
      for (const [g0, p] of parts) { const g = g0.index === null ? g0 : g0.toNonIndexed(); g.deleteAttribute('normal'); g.computeVertexNormals(); pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); for (let i = 0; i < g.getAttribute('position').count; i += 1) part.push(p); g.dispose(); g0.dispose(); }
      const out = new BufferGeometry(); out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); out.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1)); return out;
    };
    const trunk = (a: number, b: number, h: number) => [new CylinderGeometry(a, b, h, 5, 1, true).translate(0, h / 2, 0), 1] as const;
    const cone = (r: number, h: number, y: number) => [new ConeGeometry(r, h, seg, 1, true).translate(0, y, 0), 0] as const;
    const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1) => [new IcosahedronGeometry(r, phone ? 0 : 1).scale(sx, sy, sx).translate(x, y, z), 0] as const;
    return [
      join([trunk(0.04, 0.06, 0.25), cone(0.33, 0.44, 0.4), cone(0.26, 0.4, 0.66), cone(0.17, 0.36, 0.9)]),
      join([trunk(0.05, 0.07, 0.4), blob(0.34, 0, 0.62, 0, 1, 0.85), ...(phone ? [] : [blob(0.22, 0.17, 0.82, -0.05), blob(0.2, -0.16, 0.76, 0.12)])]),
      join([trunk(0.04, 0.05, 0.25), blob(0.28, 0, 0.72, 0, 0.72, 1.9)]),
      join([trunk(0.05, 0.07, 0.42), blob(0.33, 0, 0.66, 0, 1.05, 0.78)]),
      join([blob(0.42, 0, 0.24, 0, 1.15, 0.75)])
    ];
  };
  const shapes = treeShapes();

  const makeTrees = (l: Land): void => {
    trees.forEach((t) => { stage.remove(t); t.dispose(); }); trees = [];
    const m = new Matrix4();
    shapes.forEach((shape, kind) => {
      const list = l.trees.filter((t) => t.kind === kind && (!phone || kind >= 3 || t.lot * 997 % 1 < 0.55));
      if (list.length === 0) return;
      const tints = new InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
      const g = shape.clone(); g.setAttribute('aTint', tints);
      const mesh = new InstancedMesh(g, mats.tree, list.length);
      const base: Rgb = ([[58, 92, 62], [92, 128, 62], [104, 136, 70], [124, 152, 78], [98, 130, 66]] as const)[kind]!;
      list.forEach((t, i) => {
        const a = t.lot * 6.283, c = Math.cos(a), s = Math.sin(a), w = t.size * (kind === 2 ? 0.95 : 1), h = t.size * (kind === 0 ? 1.15 : kind === 2 ? 1.25 : 1) * (0.88 + 0.24 * ((t.lot * 37) % 1)), z = heightAt(l, t.x, t.y) - 0.4;
        mesh.setMatrixAt(i, m.set(c * w, 0, s * w, t.x, 0, h, 0, z, -s * w, 0, c * w, -t.y, 0, 0, 0, 1));
        const v = (t.lot * 53) % 1, blossom = kind === 3 && v > 0.92, col = blossom ? mix([206, 170, 168], [214, 190, 172], (t.lot * 17) % 1) : mix(mix(base, [46, 78, 52], v * 0.45), [176, 170, 78], ((t.lot * 91) % 1) * 0.28);
        tints.setXYZW(i, col[0] / 255, col[1] / 255, col[2] / 255, 0);
      });
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; stage.add(mesh); trees.push(mesh);
    });
  };

  const brookOf = (l: Land): BufferGeometry | null => {
    const b = l.brook; if (b.line.length < 3) return null;
    const pos: number[] = [], flow: number[] = [], idx: number[] = []; let t = 0;
    b.line.forEach(([x, y, z], i) => {
      const p = b.line[Math.max(0, i - 1)]!, q = b.line[Math.min(b.line.length - 1, i + 1)]!, d = Math.max(0.01, Math.hypot(q[0] - p[0], q[1] - p[1])), nx = -(q[1] - p[1]) / d, ny = (q[0] - p[0]) / d;
      t += d / 2;
      const wide = b.half * Math.min(1, 0.3 + i / 34);
      for (const s of [-1, 1]) { pos.push(x + nx * s * wide, z, -(y + ny * s * wide)); flow.push(s * 0.5 + 0.5, t, Math.max(0, Math.min(1, (z - 0.2) / 3))); }
      if (i > 0) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 3)); g.setIndex(idx); return g;
  };

  /* -- What stands ------------------------------------------------------------------------------------------------------- */
  const level = (p: Plot): { z: number; low: number } => { const hs = [...plotCorners(p), [p.x + p.dx * p.d * 0.5, p.y + p.dy * p.d * 0.5] as const].map(([x, y]) => heightAt(land!, x, y)); return { z: (Math.max(...hs) + heightAt(land!, p.x, p.y)) / 2, low: Math.min(...hs) }; };
  const stand = (list: readonly Standing[], done: ReadonlySet<string>): void => {
    if (plan === null || land === null) return;
    last = { list };
    const m = new Mesh(), down = new Mesh(), shades: Shade[] = [], grounds: Ground[] = [], lights: (readonly [number, number, number])[] = [];
    highs.clear();
    const at = new Map(list.map((h) => [h.plot, h]));
    plan.plots.forEach((p, i) => {
      const h = at.get(i);
      if (h === undefined) { grounds.push({ plot: i, kind: 'garden' }); return; }
      const { z, low } = level(p), b = house(m, p, z, low, h.look, h.state, !phone);
      grounds.push({ plot: i, kind: h.state.stage === 'meadow' ? 'meadow' : h.state.stage === 'land' ? 'land' : 'yard' });
      highs.set(h.id, b.high === 0 ? (h.state.stage === 'land' ? 20 : 5) : b.high);
      if (b.corners.length > 0) shades.push({ corners: b.corners, dx: shadow.dx * shadow.per * b.high, dy: shadow.dy * shadow.per * b.high });
      if (h.state.stage === 'won') lights.push([b.door[0] + p.dx * 2, b.door[1] + p.dy * 2, heightAt(land!, b.door[0], b.door[1])]);
      if (done.has(h.id)) { const s = new Spot(p.x + p.dx * p.d * 0.15, p.y + p.dy * p.d * 0.15, z, p.dx, p.dy); scaffold(down, s, p.w / 2 - 1, p.d * 0.34, h.look.storeys * 9, !phone, h.look.lot); }
    });
    plan.quarters.forEach((q, n) => {
      const k = q.market, won = list.filter((h) => plan!.plots[h.plot]!.quarter === n && (h.state.stage === 'won' || h.state.stage === 'quiet'));
      well(m, new Spot(k.x, k.y, heightAt(land!, k.x, k.y), 0.6, 0.8));
      /* Places for stalls: along the rim, looking at the middle, leaving gaps where the lanes come in. */
      const places: (readonly [number, number, number, number])[] = [];
      for (const inner of [0.72, 0.42]) for (let i = 0; i < k.ring.length; i += 1) {
        const a = k.ring[i]!, b = k.ring[(i + 1) % k.ring.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) * inner, c = Math.floor(l / 9.5);
        for (let j = 0; j < c; j += 1) {
          const t = (j + 0.5) / c, x = k.x + (a[0] + (b[0] - a[0]) * t - k.x) * inner, y = k.y + (a[1] + (b[1] - a[1]) * t - k.y) * inner, d = Math.max(0.1, Math.hypot(x - k.x, y - k.y));
          if (d < 11 || plan!.lanes.some((r) => [r.line[0]!, r.line[r.line.length - 1]!].some(([ex, ey]) => Math.hypot(ex - x, ey - y) < 9 + (inner > 0.5 ? 2 : 0))) || places.some((o) => Math.hypot(o[0] - x, o[1] - y) < 9)) continue;
          const w = (chance(`${q.id}${i},${j},${inner}`) - 0.5) * 0.7, dx = (k.x - x) / d, dy = (k.y - y) / d, e = Math.hypot(dx - dy * w, dy + dx * w);
          places.push([x, y, (dx - dy * w) / e, (dy + dx * w) / e]);
        }
      }
      won.slice(0, places.length).forEach((h, i) => { const [x, y, dx, dy] = places[i]!; stall(m, new Spot(x, y, heightAt(land!, x, y), dx, dy), h.look.cloth, h.state.stage !== 'won', !phone); shades.push({ corners: [[x - 3, y - 3], [x + 3, y - 3], [x + 3, y + 3], [x - 3, y + 3]], dx: shadow.dx * shadow.per * 6, dy: shadow.dy * shadow.per * 6 }); });
      if (won.some((h) => h.state.stage === 'won')) lights.push([k.x, k.y, heightAt(land!, k.x, k.y)]);
    });
    for (const t of land.trees) { if (Math.hypot(t.x - plan.x, t.y - plan.y) > plan.r + 60) continue; const r = t.size * 0.27; shades.push({ corners: [[t.x - r, t.y - r * 0.5], [t.x + r * 0.5, t.y - r], [t.x + r, t.y + r * 0.5], [t.x - r * 0.5, t.y + r]], dx: shadow.dx * shadow.per * t.size * 0.75, dy: shadow.dy * shadow.per * t.size * 0.75 }); }
    drop(houses); houses = new Body(m.geometry(), mats.house); houses.frustumCulled = false; stage.add(houses);
    drop(falling); falling = null; fellAt = -1;
    if (down.count > 0) { falling = new Body(down.geometry(), mats.sink); falling.frustumCulled = false; stage.add(falling); fellAt = 0; }
    const cover = paint(plan, grounds, shades, Math.max(phone ? 2 : 1.3, plan.r / (phone ? 420 : 760)));
    swap(G.uCover!, texture(cover.data, cover.w, cover.h)); G.uBox!.value = [cover.x0, cover.y0, cover.w * cover.step, cover.h * cover.step];
    drop(pools); pools = null;
    if (lights.length > 0) {
      pools = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mats.pool, lights.length); const mt = new Matrix4();
      lights.forEach(([x, y, z], i) => pools!.setMatrixAt(i, mt.makeScale(30, 1, 30).setPosition(x, z + 1.1, -y))); pools.frustumCulled = false; pools.renderOrder = 2; stage.add(pools);
    }
  };

  const M = new Matrix4();
  const draw: TownPicture['draw'] = (eye, clock, list, now) => {
    U.uTime!.value = clock;
    camera.position.set(eye.ex, eye.ez, -eye.ey); camera.up.set(0, 1, 0); camera.lookAt(new Vector3(eye.ex + eye.f[0] * 100, eye.ez + eye.f[2] * 100, -(eye.ey + eye.f[1] * 100)));
    camera.near = Math.max(2, eye.cam.dist * 0.04); camera.far = eye.cam.dist * 3 + 7000; camera.updateProjectionMatrix();
    U.uFog!.value = [eye.cam.dist * 1.6 + 900, eye.cam.dist * 2.2 + 3600]; U.uAir!.value = [eye.cam.dist * 1.05 + 120, eye.cam.dist * 1.5 + 1300, 0.34];
    let moving = false;
    if (falling !== null) {
      if (fellAt === 0) fellAt = now;
      const t = Math.min(1, (now - fellAt) / SINK); sinkU.uSink!.value = [t * t * 52, 0];
      if (t >= 1) { drop(falling); falling = null; } else moving = true;
    }
    let n = 0, c = 0;
    for (const s of list) {
      const z = land === null ? 0 : heightAt(land, s.x, s.y);
      if (s.walk.tower === null) { const b = cart(c); c += 1; b.visible = true; b.matrix.set(-s.dy, 0, s.dx, s.x, 0, 1, 0, z, -s.dx, 0, -s.dy, -s.y, 0, 0, 0, 1); b.matrixWorldNeedsUpdate = true; continue; }
      if (n + FORMS > MOST * FORMS) break;
      const a = s.gone < 0 ? 0 : Math.sin(s.gone * 7), H = 6.4 + 1.4 * s.walk.lot, bob = s.gone < 0 ? 0 : Math.abs(Math.cos(s.gone * 7)) * 0.02, coat = CLOTH[Math.floor(s.walk.lot * 8)]!.map((v) => Math.min(1, v * 1.15 + 0.06));
      const put = (h: number, rx: number, ry: number, rz: number, side: number, ahead: number, col: readonly number[]): void => {
        const x = s.x + (s.dy * side + s.dx * ahead) * H, y = s.y + (-s.dx * side + s.dy * ahead) * H;
        people.setMatrixAt(n, M.set(s.dy * rx * H, 0, s.dx * rz * H, x, 0, ry * H, 0, z + h * H, s.dx * rx * H, 0, -s.dy * rz * H, -y, 0, 0, 0, 1)); peopleTint.setXYZW(n, col[0]!, col[1]!, col[2]!, 0); n += 1;
      };
      put(0.1 + Math.max(0, a) * 0.06, 0.11, 0.09, 0.15, -0.11, a * 0.14, [0.27, 0.2, 0.16]); put(0.1 + Math.max(0, -a) * 0.06, 0.11, 0.09, 0.15, 0.11, -a * 0.14, [0.27, 0.2, 0.16]);
      put(0.43 + bob, 0.19, 0.3, 0.16, 0, 0, coat); put(0.82 + bob, 0.14, 0.15, 0.14, 0, 0.02, [0.96, 0.8, 0.66]); put(0.92 + bob, s.walk.lot > 0.6 ? 0.2 : 0.135, 0.06, s.walk.lot > 0.6 ? 0.2 : 0.135, 0, -0.02, s.walk.lot > 0.6 ? [0.86, 0.72, 0.42] : [0.5, 0.32, 0.18]);
    }
    for (let i = c; i < carts.length; i += 1) carts[i]!.visible = false;
    people.count = n; people.visible = n > 0; people.instanceMatrix.needsUpdate = true; peopleTint.needsUpdate = true;
    if (pools !== null) pools.visible = (U.uNight!.value as number) > 0.02;
    gl.render(stage, camera);
    return moving;
  };

  return {
    land: () => land, stand, draw,
    town(p, heights) {
      plan = p; land = landOf(p, heights); last = null;
      drop(ground); ground = new Body(groundOf(land), mats.ground); ground.frustumCulled = false; stage.add(ground);
      drop(brook); const b = brookOf(land); brook = b === null ? null : new Body(b, mats.brook); if (brook !== null) { brook.frustumCulled = false; stage.add(brook); }
      makeTrees(land);
      const shore = new Uint8Array(land.n * land.n); land.shore.forEach((v, i) => { shore[i] = Math.min(255, Math.max(0, v + 128)); });
      swap(W.uShore!, texture(shore, land.n, land.n, true)); W.uShoreBox!.value = [land.x0 - land.step / 2, land.y0 - land.step / 2, land.n * land.step, land.n * land.step];
      swap(G.uTint!, tint(p, p.x - p.r - 70, p.y - p.r - 70, 2 * p.r + 140));
    },
    light(light, hour) {
      const h = light === 'day' ? hour : light === 'dark' ? 0 : 16, pal = mapPalette(light === 'day' ? 'day' : light, h), dark = light === 'dark' || h < 5 || h > 21;
      const up = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const dusk = light === 'day' ? Math.max(up(17, 19.5, h), 1 - up(5.2, 7.6, h)) : light === 'dark' ? 1 : 0, glow = light === 'dark' ? 0 : dusk * (1 - (h < 12 ? 1 - up(4.5, 5.8, h) : up(19.8, 21.3, h)));
      /* The earlier world's low warm sun from the south-west; in the evening it sinks and turns to copper. */
      const elev = dark ? 0.5 : 0.6 - 0.3 * glow, az = (-135 * Math.PI) / 180, c = Math.cos(elev), sky = rgb(pal.sky), ground_ = rgb(pal.land);
      const warm = dark ? [0.72, 0.82, 1.06] : [1, 0.9 - 0.2 * glow, 0.76 - 0.36 * glow], sunK = dark ? 0.3 : 0.62 + 0.2 * glow - 0.28 * Math.max(0, dusk - glow), skyK = dark ? 0.4 : 0.63 - 0.17 * glow - 0.2 * Math.max(0, dusk - glow), cool = dark ? [0.84, 0.94, 1.3] : [0.97 + 0.02 * glow, 0.99 - 0.06 * glow, 1.03 + 0.12 * glow];
      U.uSun!.value = [Math.sin(az) * c, Math.sin(elev), -Math.cos(az) * c]; U.uSunCol!.value = warm.map((v) => v * sunK); U.uSkyCol!.value = cool.map((v, i) => skyK * v * (0.8 + 0.2 * sky[i]!)); U.uBounce!.value = [0, 1, 2].map((i) => skyK * 0.62 * (0.75 + 0.25 * ground_[i]!));
      const day = mapPalette('light', 13), land_: Rgb = dark ? pal.land : day.land, g = grassColour(land_, dark), haze = mix(pal.sky, dark ? [22, 32, 60] : [214, 226, 236], dark ? 0.4 : 0.35 * (1 - glow));
      U.uNight!.value = dusk; U.uFogCol!.value = rgb(haze); U.uSand!.value = rgb(dark ? pal.sand : day.sand); U.uWater!.value = rgb(mix(dark ? pal.water : day.water, pal.sky, 0.12)); U.uTrunk!.value = rgb(pal.trunk);
      G.uGrassC!.value = rgb(g); G.uRock!.value = rgb(mix(mix(land_, day.floor, dark ? 0.1 : 0.5), pal.trunk, 0.35)); G.uHill!.value = dark ? 0.5 : 0.6; G.uTintK!.value = dark ? 0.16 : 0.34;
      G.uEarth!.value = dark ? [0.36, 0.34, 0.33] : [0.74, 0.62, 0.45]; G.uPave!.value = dark ? [0.42, 0.42, 0.46] : [0.79, 0.74, 0.65];
      stage.background = new Color().setRGB(...(rgb(haze) as [number, number, number]), 'srgb');
      const next = { dx: 0.7071, dy: 0.7071, per: Math.min(1.5, 0.62 / Math.tan(elev)) };
      if (Math.abs(next.per - shadow.per) > 0.08) { shadow = next; if (last !== null) stand(last.list, new Set()); }
    },
    size(w, h, dpr) { gl.setPixelRatio(dpr); gl.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); },
    high: (id) => highs.get(id) ?? 5,
    skip() { if (falling !== null) { drop(falling); falling = null; } },
    counts: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
    dispose() {
      canvas.removeEventListener('webglcontextlost', gone);
      for (const b of [ground, brook, houses, falling, pools, sea, people, ...trees, ...carts]) drop(b);
      shapes.forEach((s) => s.dispose()); Object.values(mats).forEach((m) => m.dispose());
      for (const u of [G.uGrass!, G.uCover!, G.uTint!, W.uShore!]) (u.value as DataTexture | null)?.dispose();
      gl.dispose(); gl.forceContextLoss();
    }
  };
}

/** A cart with a horse, along z. */
function cartOf(m: Mesh, n: number): void {
  const s = new Spot(0, 0, 0, 0, -1), wood = [0.5, 0.36, 0.22] as const, coat = ([[0.42, 0.28, 0.18], [0.6, 0.48, 0.34], [0.3, 0.24, 0.22]] as const)[n % 3]!;
  box(m, s, -2, 2, -5, 2.5, 1.9, 3.1, wood, MAT.boards); for (const a of [-2.3, 2.3]) for (const b of [-3.6, 1.2]) { const w = s.at(a, b, 1.5).side(); for (let i = 0; i < 8; i += 1) { const C = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7], S = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7], j = (i + 1) % 8; m.tri(w.p(0, 0, 0), w.p(C[i]! * 1.5, 0, S[i]! * 1.5), w.p(C[j]! * 1.5, 0, S[j]! * 1.5), [0.34, 0.25, 0.17]); } }
  const c = CLOTH[(n * 3 + 1) % 8]!; for (const [b0, b1] of [[-4.6, -2.2], [-2, 0]] as const) box(m, s, -1.5, 1.5, b0, b1, 3.1, 4.6, n % 2 === 0 ? [0.82, 0.72, 0.5] : c);
  box(m, s, -0.95, 0.95, 4.4, 8.4, 2.6, 4.7, coat); for (const a of [-0.6, 0.6]) for (const b of [4.8, 8]) beam(m, s, [a, b, 0], [a, b, 2.8], 0.28, coat);
  beam(m, s, [0, 8.2, 4.4], [0, 9.6, 6.4], 0.5, coat); beam(m, s, [0, 9.4, 6.4], [0, 11, 5.8], 0.42, coat); for (const a of [-1.3, 1.3]) beam(m, s, [a, 2.4, 2.6], [a, 7, 3.2], 0.15, wood);
}
