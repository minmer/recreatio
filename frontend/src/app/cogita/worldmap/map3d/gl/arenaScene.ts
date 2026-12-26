/**
 * 2026-12-24 — THE ARENA IN 3D (three.js, the lazy chunk of `Arena.tsx`). It draws exactly what `arenaModel.arenaFrame` decided, with
 * the map's own light (`m3Kit.setLight`: the warm low sun, the sky's fill, the rim of low-poly forms) and the map's own guardians
 * (`figure.createGuardians`: the four round forms, empty hands, their bow and their opacity). One camera, set directly from the pure
 * view (never three's lookAt), so the check's boxes and the picture use the same numbers.
 * <code>
 *   floor      one slab in the scope's outline (top, side walls, a thin inlay along its edge)
 *   basin      a low round rim, its bottom, and one or two water surfaces (one: it rises; two: it cross-fades, reduced motion)
 *   tiers      2026-12-25 — the amphitheatre (more than ARC_MAX guardians): every tier of every stand one block of the floor's stone, one
 *              instanced draw for all of them (a sector's stand a shade apart from its neighbour's)
 *   plinths    one instanced prism per outline (triangle, square, pentagon …, round, the star): position, radius, sink, opacity;
 *              on its top a band along the edge in the guardian's colour (PLINTH_BAND), so the shape reads at a glance and as his
 *   guardians  `createGuardians` (one draw call); flowers: flattened forms, one draw call; the dots of life: billboards, one draw call
 *              (2026-12-25: light red / light green in a thin ring, `m3Guardians.lifeColour` / `lifeRing`, the same as on the maps)
 * </code>
 * Rests: nothing here runs by itself — `draw` renders one frame when the wrapper asks. One WebGL context per scene; `dispose` frees
 * everything and loses the context on purpose.
 */

import {
  BufferGeometry, CircleGeometry, DoubleSide, Float32BufferAttribute, FrontSide, Group, IcosahedronGeometry, InstancedBufferAttribute,
  InstancedMesh, LatheGeometry, Matrix4, Mesh, NoToneMapping, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace,
  Vector2, WebGLRenderer, type Object3D
} from 'three';
import { FLOWER_TONES, LIFE_RING_DAY, LIFE_RING_NIGHT, lifeColour, newPose } from '../m3Guardians';
import { GuardianFrame } from '../m3GuardianFrame';
import type { M3Palette, Rgb } from '../m3Types';
import { createGuardians, type GuardColours } from './models/figure';
import { lightUniforms, place, setLight, type LightUniforms } from './m3Kit';
import { LIGHT } from './m3Shaders';
import { BASIN_IN, PLINTH_BAND, outlineOf, waterSurface, type ArenaDraw, type ArenaLayout, type ArenaShape } from '../../play/arena/arenaModel';

/* -- Colours (sRGB, as the map's: no tone mapping) ----------------------------------------------------------------------------------- */

interface ArenaTones {
  readonly top: Rgb; readonly side: Rgb; readonly inlay: Rgb; readonly plinth: Rgb; readonly plinthTop: Rgb;
  readonly rim: Rgb; readonly bottom: Rgb; readonly water: Rgb; readonly ring: Rgb;
}
const DAY: ArenaTones = {
  top: [224, 216, 199], side: [178, 168, 150], inlay: [200, 190, 170], plinth: [196, 188, 172], plinthTop: [232, 226, 214],
  rim: [204, 196, 180], bottom: [188, 192, 184], water: [118, 168, 188], ring: LIFE_RING_DAY
};
const NIGHT: ArenaTones = {
  top: [74, 77, 92], side: [44, 46, 58], inlay: [92, 95, 112], plinth: [90, 93, 110], plinthTop: [118, 121, 140],
  rim: [96, 99, 116], bottom: [50, 56, 70], water: [74, 124, 154], ring: LIFE_RING_NIGHT
};
/** The light of the map (`m3Kit.lightingOf`) needs a palette: the arena's calm sky and land (the other colours are not read). */
function paletteOf(dark: boolean): M3Palette {
  const sky: Rgb = dark ? [28, 34, 52] : [214, 224, 232], land: Rgb = dark ? [62, 70, 66] : [198, 204, 178], t = dark ? NIGHT : DAY;
  return {
    water: t.water, sand: t.top, land, floor: t.top, surface: t.plinthTop, ink: dark ? [230, 228, 220] : [40, 38, 34], lit: t.top, sky,
    tree: land, treeShade: land, treeLight: land, trunk: t.side, star: t.plinthTop, tint: land, tintK: 0, dark,
    glow: { x: 0, colour: [255, 255, 255], a: 0 }, key: dark ? 'arena-dark' : 'arena-day'
  };
}
const c01 = (c: Rgb): [number, number, number] => [c[0] / 255, c[1] / 255, c[2] / 255];

/* -- Shaders ---------------------------------------------------------------------------------------------------------------------- */

const SOLID_VS = /* glsl */ `
attribute vec3 aC;
#ifdef USE_INSTANCING
attribute vec4 aI;
#endif
uniform float uAlpha;
uniform vec3 uTint;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vA;
void main() {
#ifdef USE_INSTANCING
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = aC * aI.rgb;
  vA = aI.a;
#else
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vC = aC * uTint;
  vA = uAlpha;
#endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const SOLID_FS = /* glsl */ `
${LIGHT}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vA;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = rimmed(shade(vC, n, 1.0), n, vW);
  gl_FragColor = vec4(fogged(c, vW), vA);
}
`;
/** A dot that always faces the camera (2026-12-25): its fill to 0.4 of its radius, a thin dark ring to 0.5 (readable on the light floor),
 *  a faint glow beyond (stronger at night: `uHalo`). The travelling light (ring 0): fill and glow only. 2026-12-25 — a bar's segment
 *  or frame (`aB` > 0: its height ÷ its width): a flat rectangle facing the camera, filled (the frame in the ring's colour). */
const LIGHT_VS = /* glsl */ `
attribute vec4 aP;
attribute vec4 aL;
attribute float aRing;
attribute float aB;
varying vec2 vUv;
varying vec4 vL;
varying float vRing;
varying float vB;
void main() {
  vec4 mv = viewMatrix * vec4(aP.xyz, 1.0);
  mv.xy += position.xy * vec2(aP.w, aB > 0.0 ? aP.w * aB : aP.w);
  vUv = position.xy * 2.0;
  vL = aL;
  vRing = aRing;
  vB = aB;
  gl_Position = projectionMatrix * mv;
}
`;
const LIGHT_FS = /* glsl */ `
uniform vec3 uRingCol;
uniform float uHalo;
varying vec2 vUv;
varying vec4 vL;
varying float vRing;
varying float vB;
vec4 over(vec4 s, vec4 d) {
  float a = s.a + d.a * (1.0 - s.a);
  return a <= 0.0001 ? vec4(0.0) : vec4((s.rgb * s.a + d.rgb * d.a * (1.0 - s.a)) / a, a);
}
void main() {
  if (vB > 0.0) { gl_FragColor = vL; return; }
  float r = length(vUv);
  if (r > 1.0) discard;
  float core = 1.0 - smoothstep(0.38, 0.42, r);
  float ring = (1.0 - smoothstep(0.48, 0.52, r)) * max(vRing, 0.0) * 0.92;
  float halo = (1.0 - smoothstep(0.5, 1.0, r)) * (vRing > 0.0 ? uHalo : 0.42) * step(0.0, vRing);
  vec4 acc = vec4(vL.rgb, halo);
  acc = over(vec4(uRingCol, ring), acc);
  acc = over(vec4(vL.rgb, core), acc);
  gl_FragColor = vec4(acc.rgb, acc.a * vL.a);
}
`;

/* -- Geometry ----------------------------------------------------------------------------------------------------------------------- */

/** A prism of an outline (outer radius 1, from height 0 to 1; flat-shaded, non-indexed), its top `topK` and sides `sideK` bright. */
function prism(outline: readonly number[], topK: Rgb, sideK: Rgb, bottom = 0): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const tri = (a: readonly number[], b: readonly number[], c: readonly number[], want: readonly number[], k: Rgb): void => {
    /* Flat normal from the winding, turned to face `want` (outwards / up). */
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const flip = nx * want[0]! + ny * want[1]! + nz * want[2]! < 0;
    const order = flip ? [a, c, b] : [a, b, c];
    for (const p of order) { pos.push(p[0]!, p[1]!, p[2]!); nor.push(flip ? -nx : nx, flip ? -ny : ny, flip ? -nz : nz); col.push(k[0] / 255, k[1] / 255, k[2] / 255); }
  };
  const n = outline.length / 2;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const ax = outline[i * 2]!, ay = outline[i * 2 + 1]!, bx = outline[j * 2]!, by = outline[j * 2 + 1]!;
    tri([0, 1, 0], [ax, 1, -ay], [bx, 1, -by], [0, 1, 0], topK);
    const mx = (ax + bx) / 2, my = (ay + by) / 2, out = [mx, 0, -my];
    tri([ax, bottom, -ay], [bx, bottom, -by], [bx, 1, -by], out, sideK);
    tri([ax, bottom, -ay], [bx, 1, -by], [ax, 1, -ay], out, sideK);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('aC', new Float32BufferAttribute(col, 3));
  return g;
}
/** A flat band along an outline between radii k0 and k1 (×R), at height h. */
function band(outline: readonly number[], R: number, k0: number, k1: number, h: number, c: Rgb): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const n = outline.length / 2;
  const push = (x: number, y: number): void => { pos.push(x, h, -y); nor.push(0, 1, 0); col.push(c[0] / 255, c[1] / 255, c[2] / 255); };
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const ax = outline[i * 2]! * R, ay = outline[i * 2 + 1]! * R, bx = outline[j * 2]! * R, by = outline[j * 2 + 1]! * R;
    /* Counter-clockwise seen from above (the outline turns that way): inner a, outer a, outer b — and inner a, outer b, inner b. */
    push(ax * k0, ay * k0); push(ax * k1, ay * k1); push(bx * k1, by * k1);
    push(ax * k0, ay * k0); push(bx * k1, by * k1); push(bx * k0, by * k0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('aC', new Float32BufferAttribute(col, 3));
  return g;
}
const withColour = (g: BufferGeometry, c: Rgb): BufferGeometry => {
  const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) { a[i * 3] = c[0] / 255; a[i * 3 + 1] = c[1] / 255; a[i * 3 + 2] = c[2] / 255; }
  g.setAttribute('aC', new Float32BufferAttribute(a, 3));
  return g;
};

/** A growing instanced mesh with one vec4 per instance (`aI`: colour multiplier, opacity). */
class Many {
  mesh: InstancedMesh;
  private cap = 0;
  private attr: InstancedBufferAttribute;
  constructor(private readonly parent: Object3D, private readonly geo: BufferGeometry, private readonly mat: ShaderMaterial, cap = 8, private readonly order = 2) {
    this.attr = new InstancedBufferAttribute(new Float32Array(4), 4);
    this.mesh = this.make(cap);
  }
  private make(cap: number): InstancedMesh {
    this.cap = cap;
    this.attr = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.geo.setAttribute('aI', this.attr);
    const m = new InstancedMesh(this.geo, this.mat, cap);
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.renderOrder = this.order;
    this.parent.add(m);
    return m;
  }
  /** 2026-12-25 — it keeps what was set before it grew (a new mesh starts with identity matrices and no colour: the instances set
   *  earlier in the same draw stood invisible at the middle, hiding the asker, and their plinths were gone until the next draw). */
  ensure(n: number): void {
    if (n <= this.cap) return;
    let c = Math.max(8, this.cap);
    while (c < n) c *= 2;
    const oldM = this.mesh.instanceMatrix.array as Float32Array, oldA = this.attr.array as Float32Array;
    this.parent.remove(this.mesh);
    this.mesh.dispose();
    this.mesh = this.make(c);
    (this.mesh.instanceMatrix.array as Float32Array).set(oldM);
    (this.attr.array as Float32Array).set(oldA);
  }
  set(i: number, m: Matrix4, r: number, g: number, b: number, a: number): void { this.mesh.setMatrixAt(i, m); (this.attr.array as Float32Array).set([r, g, b, a], i * 4); }
  commit(n: number): void { this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.attr.needsUpdate = true; }
  dispose(): void { this.parent.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); }
}

/* -- The scene ---------------------------------------------------------------------------------------------------------------------- */

export interface ArenaScene {
  /** Render one frame of `d` (the wrapper calls it once per change, and per frame only while something moves). */
  draw(L: ArenaLayout, d: ArenaDraw, dark: boolean): void;
  /** The band's size in CSS px and the pixel ratio (at most 2). */
  resize(w: number, h: number, dpr: number): void;
  lost(): boolean;
  dispose(): void;
}

/** The scene on `canvas`, or null when there is no WebGL (the wrapper shows the flat picture). `onLost`: the context went away. */
export function createArenaScene(canvas: HTMLCanvasElement, onLost: () => void): ArenaScene | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power', preserveDrawingBuffer: (globalThis as { __arenaKeep?: boolean }).__arenaKeep === true });
  } catch { return null; }
  if (renderer.getContext().isContextLost()) { renderer.dispose(); return null; }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  let disposed = false;
  const lostEv = (e: Event): void => { e.preventDefault(); if (!disposed) onLost(); };
  canvas.addEventListener('webglcontextlost', lostEv);

  const scene = new Scene();
  scene.matrixAutoUpdate = false;
  const camera = new PerspectiveCamera(26, 1, 1, 100);
  camera.matrixAutoUpdate = false;
  camera.matrixWorldAutoUpdate = false;
  const U: LightUniforms = lightUniforms();
  /* One lit material for every solid form (instanced or not: three defines USE_INSTANCING per object). */
  const solid = (o: { transparent?: boolean; double?: boolean } = {}): ShaderMaterial => new ShaderMaterial({
    vertexShader: SOLID_VS, fragmentShader: SOLID_FS, uniforms: { ...U, uAlpha: { value: 1 }, uTint: { value: [1, 1, 1] } },
    transparent: o.transparent === true, depthWrite: true, side: o.double === true ? DoubleSide : FrontSide
  });
  const root = new Group();
  root.matrixAutoUpdate = false;
  scene.add(root);

  /* The floor, its inlay and the basin: rebuilt when the layout changes. */
  const floorMat = solid(), basinMat = solid({ double: true });
  const waterMats = [solid({ transparent: true }), solid({ transparent: true })];
  let built: { key: string; dark: boolean; meshes: Mesh[]; water: Mesh[]; tiers: Many | null } | null = null;
  const tierMat = solid();
  const plinthMat = solid({ transparent: true });
  const plinths = new Map<string, { readonly body: Many; readonly band: Many }>();
  const flowerMat = solid({ transparent: true });
  const flowerGeo = withColour(new IcosahedronGeometry(1, 0), [255, 255, 255]);
  const flowers = new Many(root, flowerGeo, flowerMat, 16, 3);
  const guards = createGuardians(root, U, 'desktop');
  const gFrame = new GuardianFrame();
  let gColours: GuardColours[] = [];
  /* The lights: one billboard quad, per instance its middle and diameter (aP), colour and opacity (aL), ring (aRing). */
  const lightGeo = new PlaneGeometry(1, 1);
  const lightMat = new ShaderMaterial({ vertexShader: LIGHT_VS, fragmentShader: LIGHT_FS, uniforms: { uRingCol: { value: c01(DAY.ring) }, uHalo: { value: 0.08 } }, transparent: true, depthWrite: false, depthTest: true });
  let lightCap = 0;
  let lightMesh: InstancedMesh | null = null;
  let aP: InstancedBufferAttribute | null = null, aL: InstancedBufferAttribute | null = null, aR: InstancedBufferAttribute | null = null, aB: InstancedBufferAttribute | null = null;
  const ensureLights = (n: number): void => {
    if (n <= lightCap && lightMesh !== null) return;
    let c = Math.max(32, lightCap);
    while (c < n) c *= 2;
    if (lightMesh !== null) { root.remove(lightMesh); lightMesh.dispose(); }
    lightCap = c;
    aP = new InstancedBufferAttribute(new Float32Array(c * 4), 4); aL = new InstancedBufferAttribute(new Float32Array(c * 4), 4); aR = new InstancedBufferAttribute(new Float32Array(c), 1); aB = new InstancedBufferAttribute(new Float32Array(c), 1);
    lightGeo.setAttribute('aP', aP); lightGeo.setAttribute('aL', aL); lightGeo.setAttribute('aRing', aR); lightGeo.setAttribute('aB', aB);
    lightMesh = new InstancedMesh(lightGeo, lightMat, c);
    lightMesh.frustumCulled = false; lightMesh.matrixAutoUpdate = false; lightMesh.renderOrder = 10; lightMesh.count = 0;
    root.add(lightMesh);
  };
  ensureLights(32);

  const m = new Matrix4();
  let palDark: boolean | null = null;
  const size = new Vector2(0, 0);
  let dprNow = 0;

  const build = (L: ArenaLayout, dark: boolean): void => {
    if (built !== null && built.key === L.key && built.dark === dark) return;
    if (built !== null) { for (const x of [...built.meshes, ...built.water]) { root.remove(x); x.geometry.dispose(); } built.tiers?.dispose(); }
    const t = dark ? NIGHT : DAY, R = L.floor.R, out = L.floor.outline.map((v) => v / R);
    const meshes: Mesh[] = [];
    const slab = new Mesh(prism(out, t.top, t.side), floorMat);
    slab.matrixAutoUpdate = false;
    slab.matrix.copy(place(m, 0, 0, -L.floor.thick, R, L.floor.thick, R));
    slab.matrixWorld.copy(slab.matrix);
    meshes.push(slab);
    /* The inlay keeps the outline readable from above (two thin bands near the edge). */
    for (const [k0, k1] of [[0.9, 0.915], [0.94, 0.95]] as const) meshes.push(new Mesh(band(out, R, k0, k1, 0.006, t.inlay), floorMat));
    /* The basin: a low round rim, its bottom, the water. */
    const b = L.basin, rIn = b.r * BASIN_IN;
    const rimGeo = withColour(new LatheGeometry([new Vector2(rIn, 0), new Vector2(rIn, b.rim * 0.75), new Vector2((rIn + b.r) / 2, b.rim), new Vector2(b.r, b.rim * 0.75), new Vector2(b.r, 0)], 48), t.rim);
    const rim = new Mesh(rimGeo, basinMat);
    const bottomGeo = withColour(new CircleGeometry(rIn, 48).rotateX(-Math.PI / 2), t.bottom);
    const bottom = new Mesh(bottomGeo, floorMat);
    for (const x of [rim, bottom]) { x.matrixAutoUpdate = false; x.matrix.makeTranslation(b.x, x === bottom ? 0.004 : 0, -b.y); }
    meshes.push(rim, bottom);
    const water = waterMats.map((mat) => {
      const w = new Mesh(withColour(new CircleGeometry(rIn * 0.985, 48).rotateX(-Math.PI / 2), t.water), mat);
      w.matrixAutoUpdate = false; w.renderOrder = 4; w.visible = false;
      return w;
    });
    for (const x of [...meshes, ...water]) { x.matrixWorld.copy(x.matrix); root.add(x); }
    /* The tiers: one block per tier of a stand, from under the floor up to its top (a stand's sector a shade apart). */
    let tiers: Many | null = null;
    if (L.tiers.length > 0) {
      tiers = new Many(root, prism([-1, -1, 1, -1, 1, 1, -1, 1], t.top, t.side, 0), tierMat, L.tiers.length, 1);
      L.tiers.forEach((q, i) => {
        const k = q.sector % 2 === 0 ? 1 : 0.94;
        tiers!.set(i, place(m, (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, -L.floor.thick, (q.x1 - q.x0) / 2, q.z + L.floor.thick, (q.y1 - q.y0) / 2), k, k, k, 1);
      });
      tiers.commit(L.tiers.length);
    }
    built = { key: L.key, dark, meshes, water, tiers };
    for (const p of plinths.values()) { p.body.dispose(); p.band.dispose(); }
    plinths.clear();
  };

  const plinthOf = (key: string, shape: ArenaShape, dark: boolean): { readonly body: Many; readonly band: Many } => {
    let p = plinths.get(key);
    if (p === undefined) {
      const t = dark ? NIGHT : DAY;
      /* Colours come per instance; the geometry carries the top's and the sides' brightness. */
      const o = outlineOf(shape);
      p = {
        body: new Many(root, prism(o, [255, 255, 255], [Math.round((255 * t.plinth[0]) / t.plinthTop[0]), Math.round((255 * t.plinth[1]) / t.plinthTop[1]), Math.round((255 * t.plinth[2]) / t.plinthTop[2])]), plinthMat, 8, 2),
        /* A hair over the top (unit height 1; scaled by the plinth's height). */
        band: new Many(root, band(o, 1, PLINTH_BAND[0], PLINTH_BAND[1], 1.04, [255, 255, 255]), plinthMat, 8, 3)
      };
      plinths.set(key, p);
    }
    return p;
  };

  return {
    draw(L, d, dark) {
      if (disposed || renderer.getContext().isContextLost()) return;
      if (palDark !== dark) {
        palDark = dark;
        setLight(U, paletteOf(dark));
        lightMat.uniforms.uRingCol!.value = c01((dark ? NIGHT : DAY).ring);
        lightMat.uniforms.uHalo!.value = dark ? 0.3 : 0.08;
      }
      build(L, dark);
      const t = dark ? NIGHT : DAY;
      const v = L.view;
      camera.matrixWorld.fromArray(v.world as number[]);
      camera.matrixWorldInverse.fromArray(v.view as number[]);
      camera.projectionMatrix.fromArray(v.proj as number[]);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.near = v.near; camera.far = v.far; camera.aspect = v.aspect;
      /* Plinths per outline. */
      const per = new Map<string, number>();
      for (const p of d.plinths) {
        const k = plinthOf(p.shapeKey, p.shape, dark), i = per.get(p.shapeKey) ?? 0;
        k.body.ensure(i + 1); k.band.ensure(i + 1);
        /* It sinks into the floor: its top goes down by its height (and a hair more). */
        const at = place(m, p.x, p.y, p.z - p.sink * (p.h + 0.02), p.r, p.h, p.r), own = p.band;
        k.body.set(i, at, t.plinthTop[0] / 255, t.plinthTop[1] / 255, t.plinthTop[2] / 255, p.alpha);
        k.band.set(i, at, own[0] / 255, own[1] / 255, own[2] / 255, p.alpha);
        per.set(p.shapeKey, i + 1);
      }
      for (const [key, k] of plinths) { k.body.commit(per.get(key) ?? 0); k.band.commit(per.get(key) ?? 0); }
      /* The water. */
      const wm = built!.water;
      wm.forEach((w, i) => {
        const s = d.water[i];
        w.visible = s !== undefined;
        if (s === undefined) return;
        const b = L.basin;
        const ws = waterSurface(b, s.level), k = ws.r / (b.r * BASIN_IN * 0.985);
        w.matrix.makeScale(k, 1, k).setPosition(b.x, ws.h, -b.y);
        w.matrixWorld.copy(w.matrix);
        waterMats[i]!.uniforms.uAlpha!.value = 0.88 * s.a;
      });
      /* The guardians (the map's figures) — their poses into the map's frame. */
      gFrame.n = 0;
      gColours = [];
      for (const f of d.figures) {
        const i = gFrame.n;
        const p = gFrame.poses[i] ?? (gFrame.poses[i] = newPose());
        p.tower = f.id; p.x = f.x; p.y = f.y; p.foot = f.foot; p.yaw = f.yaw; p.step = f.step; p.here = f.here; p.bow = f.bow; p.scale = f.scale; p.alpha = f.alpha; p.onTop = false;
        gColours.push(f.colours);
        gFrame.lods[i] = 2;
        gFrame.n = i + 1;
      }
      gFrame.nFigures = gFrame.n;
      guards.update(gFrame, L.h, (i) => gColours[i]!);
      /* Flowers. */
      flowers.ensure(d.flowers.length);
      d.flowers.forEach((f, i) => {
        const r = f.size * Math.max(0.001, f.k), tone = FLOWER_TONES[f.tone] ?? FLOWER_TONES[0]!;
        flowers.set(i, place(m, f.x, f.y, 0.02 + 0.3 * r, r, r * 0.45, r, i * 0.7), tone[0] / 255, tone[1] / 255, tone[2] / 255, f.a);
      });
      flowers.commit(d.flowers.length);
      /* Lights. */
      ensureLights(d.lights.length);
      const P = aP!.array as Float32Array, C = aL!.array as Float32Array, Rg = aR!.array as Float32Array, Bs = aB!.array as Float32Array;
      const edge = dark ? LIFE_RING_NIGHT : LIFE_RING_DAY;
      d.lights.forEach((l, i) => {
        const c = l.edge === true ? edge : lifeColour(l.g);
        P[i * 4] = l.x; P[i * 4 + 1] = l.z; P[i * 4 + 2] = -l.y; P[i * 4 + 3] = l.d;
        C[i * 4] = c[0] / 255; C[i * 4 + 1] = c[1] / 255; C[i * 4 + 2] = c[2] / 255; C[i * 4 + 3] = l.a;
        Rg[i] = l.ring;
        Bs[i] = l.h === undefined ? 0 : l.h / Math.max(1e-9, l.d);
      });
      lightMesh!.count = d.lights.length;
      lightMesh!.visible = d.lights.length > 0;
      aP!.needsUpdate = true; aL!.needsUpdate = true; aR!.needsUpdate = true; aB!.needsUpdate = true;
      renderer.render(scene, camera);
    },
    resize(w, h, dpr) {
      if (disposed) return;
      const r = Math.min(2, Math.max(1, dpr));
      if (size.x === w && size.y === h && dprNow === r) return;
      size.set(w, h); dprNow = r;
      renderer.setPixelRatio(r);
      renderer.setSize(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), false);
    },
    lost: () => { try { return renderer.getContext().isContextLost(); } catch { return true; } },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lostEv);
      if (built !== null) { for (const x of [...built.meshes, ...built.water]) { root.remove(x); x.geometry.dispose(); } built.tiers?.dispose(); }
      for (const p of plinths.values()) { p.body.dispose(); p.band.dispose(); }
      flowers.dispose();
      guards.dispose();
      if (lightMesh !== null) { root.remove(lightMesh); lightMesh.dispose(); }
      lightGeo.dispose();
      for (const mat of [floorMat, basinMat, tierMat, plinthMat, flowerMat, lightMat, ...waterMats]) mat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
