/**
 * ORBIS 3D — THE PICTURE ITSELF with three.js: lands (`land3.ts`) and round towers, all towers of one part in one call to the graphics card. It is given
 * what stands in sight (`levels.ts`) and keeps nothing of the world. Drawn only when asked; nothing moves by itself.
 */

import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, Fog, HemisphereLight,
  InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Points, RingGeometry, Scene as Stage, ShaderMaterial, SRGBColorSpace, WebGLRenderer,
  type Material
} from 'three';

import { mix, type Rgb } from '../../../cogita/worldmap/wmColors';
import type { MapPalette } from '../../../cogita/worldmap/wmDaylight';
import type { TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { TowerLook } from '../../run/session';
import type { Size } from '../map/camera';
import { sign, type MapColours } from '../map/draw';
import { GAP } from '../map/frame';
import type { MapIndex } from '../map/model';
import { HALF, soft, standAt, type Eye } from './camera3';
import { colour, Lands } from './land3';
import { CLOSE_FROM, CLOSE_TO, DETAIL_FROM, DETAIL_TO, RADIUS, tallOf, type Scene, type TowerView } from './levels';

/** Body colours of `coloursOf().bodies`. */
const DISC = 0, DONE1 = 1, DONE2 = 2, STAR = 3, FALLEN = 4, DUE = 5, WARN = 6;

/** Many of one thing. */
class Many {
  readonly mesh: InstancedMesh;
  private n = 0;
  private readonly m = new Matrix4();
  constructor(geometry: BufferGeometry, material: Material, private readonly most: number, order = 10) {
    this.mesh = new InstancedMesh(geometry, material, most);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, new Color(1, 1, 1));
    this.mesh.instanceColor!.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  begin(): void { this.n = 0; }
  /** At (x, h, y), stretched and turned about the upright. */
  put(x: number, h: number, y: number, sx: number, sh: number, sy: number, c: Color, turn = 0): void {
    if (this.n >= this.most) return;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    this.m.set(cos * sx, 0, sin * sy, x, 0, sh, 0, h, -sin * sx, 0, cos * sy, y, 0, 0, 0, 1);
    this.mesh.setMatrixAt(this.n, this.m);
    this.mesh.setColorAt(this.n, c);
    this.n += 1;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as Material).dispose(); this.mesh.dispose(); }
}

/* The signs of care stand in the world, so that a tower in front hides them. */
const SIGN_VERTEX = /* glsl */ `
attribute float kind; attribute float size; attribute float seen; uniform float uDpr; varying float vKind; varying float vSeen;
void main() { vKind = kind; vSeen = seen; vec4 eye = modelViewMatrix * vec4(position, 1.0); eye.xyz *= 0.985; gl_Position = projectionMatrix * eye; gl_PointSize = size * uDpr; }`;
const SIGN_FRAGMENT = /* glsl */ `
uniform sampler2D uSigns; varying float vKind; varying float vSeen;
void main() { vec4 c = texture2D(uSigns, vec2((gl_PointCoord.x + vKind) / 3.0, 1.0 - gl_PointCoord.y)); if (c.a * vSeen < 0.05) discard; gl_FragColor = vec4(c.rgb, c.a * vSeen); }`;

function signTexture(c: MapColours): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  (['due', 'warn', 'fallen'] as const).forEach((kind, k) => sign(ctx, kind, 32 + 64 * k, 33, 23, c));
  const t = new CanvasTexture(canvas);
  t.premultiplyAlpha = false;
  return t;
}

export interface Marks3 {
  readonly selected: { readonly kind: 'region' | 'tower'; readonly id: string } | null;
  readonly focus: { readonly kind: 'region' | 'tower'; readonly id: string } | null;
  readonly needs: readonly TowerId[];
  readonly others: readonly TowerId[];
  readonly above: readonly TowerId[];
  readonly begin: readonly TowerId[];
}
export interface Ask {
  readonly index: MapIndex;
  readonly look: (id: TowerId) => TowerLook;
  readonly group: (id: string) => number | null;
  readonly part: PartView | null;
  readonly marks: Marks3;
}

/** Where the figures of the question groups stand round a tower: in front of it, as seen from the south. */
export function groupSpots(count: number): readonly { readonly x: number; readonly y: number }[] {
  /* Up to seven in a row; more stand in further rows behind them. */
  return Array.from({ length: count }, (_, k) => {
    const row = Math.floor(k / 7), many = Math.min(7, count - row * 7), at = k % 7;
    const spread = Math.min(2.5, 0.52 * Math.max(0, many - 1));
    const a = Math.PI / 2 + (many === 1 ? 0 : spread / 2 - (spread * at) / (many - 1));
    return { x: Math.cos(a) * (52 + 17 * row), y: Math.sin(a) * (52 + 17 * row) };
  });
}
/** How tall the body of a tower stands now (world units). */
export const standing = (t: TowerView, height: number, look: TowerLook): number => tallOf(height) * (look.level === -1 ? 0.45 : 1) * t.grow * (1 + (t.wide - 1) * 1.3);

export interface Picture {
  size(size: Size, dpr: number): void;
  draw(eye: Eye, scene: Scene, ask: Ask): void;
  paint(p: MapPalette, c: MapColours): void;
  /** Something was left for the next picture. */
  late(): boolean;
  /** For measuring: calls and triangles of the last picture, lands kept. */
  counts(): { readonly calls: number; readonly triangles: number; readonly lands: number };
  dispose(): void;
}

/** `null`: this device gives no 3D. `lost`: it took it away again. */
export function makePicture(canvas: HTMLCanvasElement, lost: () => void): Picture | null {
  let gl: WebGLRenderer;
  try { gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default', stencil: false }); } catch { return null; }
  const gone = (e: Event): void => { e.preventDefault(); lost(); };
  canvas.addEventListener('webglcontextlost', gone);
  gl.outputColorSpace = SRGBColorSpace;

  const stage = new Stage();
  const camera = new PerspectiveCamera((HALF * 360) / Math.PI, 1, 1, 10);
  const sky = new HemisphereLight(0xffffff, 0x8f8a80, 2.2);
  const sun = new DirectionalLight(0xffffff, 1.9);
  sun.position.set(-0.6, 1, 0.55);
  stage.add(sky, sun);
  stage.fog = new Fog(0xffffff, 1, 2);

  const lands = new Lands((m) => stage.add(m), (m) => stage.remove(m));
  const stone = (): MeshLambertMaterial => new MeshLambertMaterial();
  const flat = (opacity = 1): MeshBasicMaterial => new MeshBasicMaterial({ side: DoubleSide, transparent: opacity < 1, opacity, depthWrite: false });
  /* Drawn after the land and before the towers, over everything that is ground. */
  const painted = (): MeshBasicMaterial => new MeshBasicMaterial({ side: DoubleSide, depthWrite: false, depthTest: false });
  /* One unit high, its foot at 0. */
  const pillar = (sides: number, upper: number, lower: number): CylinderGeometry => { const g = new CylinderGeometry(upper, lower, 1, sides); g.translate(0, 0.5, 0); return g; };
  const lying = <G extends BufferGeometry>(g: G): G => { g.rotateX(-Math.PI / 2); return g; };
  const starShape = (): BufferGeometry => { const g = new CylinderGeometry(0, 1, 1, 5); g.translate(0, 0.5, 0); return g; };
  const doorShape = (): BufferGeometry => { const g = new CylinderGeometry(0.5, 0.5, 1, 16, 1, false, -Math.PI / 2, Math.PI); g.translate(0, 0.5, 0); return g; };
  const headShape = (): BufferGeometry => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    return g;
  };
  const shadowMaterial = flat(0.2);
  const roadMaterial = painted();
  const roads = new Many(lying(new PlaneGeometry(1, 1)), roadMaterial, 9000, 11);
  const heads = new Many(headShape(), roadMaterial, 9000, 12);
  const shadows = new Many(lying(new CircleGeometry(1, 20)), shadowMaterial, 7000, 13);
  const rings = new Many(lying(new RingGeometry(0.8, 1, 40)), painted(), 64, 14);
  const plain = new Many(pillar(9, 0.9, 1), stone(), 7000, 20);
  const round = new Many(pillar(28, 0.9, 1), stone(), 1600, 20);
  const feet = new Many(pillar(28, 1.12, 1.22), stone(), 1600, 20);
  const crowns = new Many(pillar(28, 1.1, 1), stone(), 1600, 20);
  const roofs = new Many(pillar(28, 0, 1), stone(), 1600, 20);
  const collars = new Many(pillar(28, 1.03, 1.03), stone(), 4800, 20);
  const lids = new Many(lying(new CircleGeometry(1, 28)), new MeshLambertMaterial(), 1600, 21);
  const doors = new Many(doorShape(), stone(), 1600, 21);
  const stars = new Many(starShape(), stone(), 1600, 20);
  const stubs = new Many(pillar(18, 0.92, 1), stone(), 1200, 20);
  const many = [roads, heads, shadows, rings, plain, round, feet, crowns, roofs, collars, lids, doors, stars, stubs];
  for (const m of many) stage.add(m.mesh);

  const MOST_SIGNS = 3000;
  const signAt = new Float32Array(MOST_SIGNS * 3), signKind = new Float32Array(MOST_SIGNS), signSize = new Float32Array(MOST_SIGNS), signSeen = new Float32Array(MOST_SIGNS);
  const signGeometry = new BufferGeometry();
  signGeometry.setAttribute('position', new BufferAttribute(signAt, 3)); signGeometry.setAttribute('kind', new BufferAttribute(signKind, 1));
  signGeometry.setAttribute('size', new BufferAttribute(signSize, 1)); signGeometry.setAttribute('seen', new BufferAttribute(signSeen, 1));
  const signMaterial = new ShaderMaterial({ vertexShader: SIGN_VERTEX, fragmentShader: SIGN_FRAGMENT, transparent: true, depthWrite: false, uniforms: { uSigns: { value: null }, uDpr: { value: 1 } } });
  const signs = new Points(signGeometry, signMaterial);
  signs.frustumCulled = false; signs.renderOrder = 30;
  stage.add(signs);

  let colours: MapColours | null = null;
  let palette: MapPalette | null = null;
  let bodies: readonly Color[] = [];
  let water: Rgb = [0, 0, 0];
  const c3 = { pale: new Color(), stone: new Color(), accent: new Color(), goal: new Color(), begin: new Color(), ink: new Color(), road: new Color(), soft: new Color(), dark: new Color(), crown: new Color(), low: new Color(), door: new Color(), hollow: new Color() };
  const tone = new Color();

  const paint = (p: MapPalette, c: MapColours): void => {
    colours = c; palette = p;
    bodies = c.bodies.map(colour);
    water = mix(p.water, p.sky, 0.25);
    gl.setClearColor(colour(water));
    (stage.fog as Fog).color = colour(water);
    c3.pale = colour(mix(p.land, p.dark ? [0, 0, 0] : [255, 255, 255], 0.35));
    c3.stone = colour(p.dark ? [150, 146, 138] : [226, 224, 216]);
    c3.accent = new Color(c.accent); c3.goal = new Color(c.above); c3.begin = new Color(c.begin); c3.ink = new Color(c.ink); c3.soft = new Color(c.soft);
    c3.road = colour(mix(p.land, p.ink, p.dark ? 0.5 : 0.42));
    c3.crown = colour(p.dark ? [226, 222, 212] : [232, 228, 216]);
    c3.hollow = colour(mix(c.bodies[DISC]!, p.dark ? [30, 30, 36] : [12, 14, 26], 0.45));
    c3.low = colour(p.dark ? [96, 96, 92] : [168, 166, 158]);
    c3.door = colour(p.dark ? [40, 40, 48] : [252, 236, 190]);
    sky.intensity = p.dark ? 1.7 : 2; sun.intensity = p.dark ? 1.3 : 1.35;
    shadowMaterial.color.set(0x000000); shadowMaterial.opacity = p.dark ? 0.34 : 0.17;
    (signMaterial.uniforms.uSigns!.value as CanvasTexture | null)?.dispose();
    signMaterial.uniforms.uSigns!.value = signTexture(c);
  };

  const GREY: Rgb = [150, 150, 150];
  const drawLands = (scene: Scene, ask: Ask, eye: Eye): void => {
    const c = colours!, p = palette!;
    const own = new Map<string, Rgb>();
    lands.begin();
    const around = { shallow: mix(p.water, [255, 255, 255], p.dark ? 0.12 : 0.4), haze: water, from: eye.far * 1.5, to: eye.far * 4.5 };
    for (const l of scene.lands) {
      let land = c.landRgb(l.region);
      if (ask.part?.empty(l.region.id) === true) land = mix(land, p.dark ? [70, 72, 74] : GREY, 0.6);
      const under = l.region.parent === null ? undefined : own.get(l.region.parent);
      const now = under === undefined ? land : mix(under, land, l.risen);
      own.set(l.region.id, now);
      const chosen = ask.marks.selected?.kind === 'region' && ask.marks.selected.id === l.region.id, focused = ask.marks.focus?.kind === 'region' && ask.marks.focus.id === l.region.id;
      const coast = l.region.depth === 0 ? p.sand : mix(land, p.ink, p.dark ? 0.4 : 0.26);
      lands.show(l, {
        land: now, edge: chosen || focused ? (p.dark ? [255, 214, 120] : [112, 72, 18]) : under === undefined ? coast : mix(under, coast, l.risen),
        side: mix(now, p.dark ? [0, 0, 0] : p.ink, l.region.depth === 0 ? 0.34 : 0.24), rim: chosen ? 4 : focused ? 3 : l.region.depth === 0 ? 3 : 1.4 * l.risen
      }, around);
    }
    lands.end();
  };

  /** A road on the ground from what is needed to what builds on it. */
  const road = (from: TowerView | readonly [number, number, number], to: TowerView, width: number, c: Color): void => {
    const [ax, ay, ah] = 'i' in from ? [from.x, from.y, from.ground] : from;
    const dx = to.x - ax, dy = to.y - ay;
    const long = Math.hypot(dx, dy);
    if (long < RADIUS * 2.4 || width * to.s < 0.7) return;
    const ux = dx / long, uy = dy / long;
    const gap = RADIUS * 1.35, tip = width * 2.6;
    const body = long - gap * 2 - tip;
    if (body <= 0) return;
    const turn = Math.atan2(-ux, -uy);
    const h = Math.max(ah, to.ground) + Math.max(1.2, 0.8 / to.s);
    const mx = ax + ux * (gap + body / 2), my = ay + uy * (gap + body / 2);
    roads.put(mx, h, my, width, 1, body, c, turn);
    heads.put(to.x - ux * (gap + tip / 2), h, to.y - uy * (gap + tip / 2), width * 2.7, 1, tip, c, turn);
  };

  let signCount = 0;
  const putSign = (x: number, h: number, y: number, kind: number, size: number, seen: number): void => {
    if (signCount >= MOST_SIGNS || seen < 0.05) return;
    signAt.set([x, h, y], signCount * 3); signKind[signCount] = kind; signSize[signCount] = size; signSeen[signCount] = seen;
    signCount += 1;
  };

  const drawTowers = (scene: Scene, ask: Ask): void => {
    const { index, marks } = ask;
    const at = new Map<TowerId, TowerView>();
    const world = index.world.towers;
    for (const t of scene.towers) {
      const id = index.ids[t.i]!;
      at.set(id, t);
      const tower = world.get(id)!;
      const look = ask.look(id);
      const waits = ask.part?.mark(id)?.waits === true;
      const px = GAP * t.s;
      const detail = soft(DETAIL_FROM, DETAIL_TO, px);
      const r = RADIUS * t.wide * (0.45 + 0.55 * t.grow);
      const tall = standing(t, tower.height, look);
      const own = look.level === 3 ? STAR : look.level === 2 ? DONE2 : look.level === 1 ? DONE1 : look.level === -1 ? FALLEN : DISC;
      tone.copy(bodies[own]!);
      /* From further away the whole body says that it is due or at risk; nearer a sign does. */
      if (look.care > 0) tone.lerp(bodies[look.care === 1 ? DUE : WARN]!, 1 - soft(30, 46, px));
      if (waits) tone.lerp(c3.pale, 0.7);
      (px > 46 ? round : plain).put(t.x, t.ground, t.y, r, tall, r, tone);
      shadows.put(t.x + r * 0.35, t.ground + 0.5 / t.s, t.y - r * 0.2, r * 1.55, 1, r * 1.35, c3.ink);
      if (detail > 0.01) {
        /* Everything fine lies inside the body first and grows out of it. */
        const out = 0.86 + 0.14 * detail;
        feet.put(t.x, t.ground, t.y, r * out, 5 * detail, r * out, c3.low);
        if (look.level !== -1) {
          crowns.put(t.x, t.ground + tall - 1, t.y, r * out, 5 * detail, r * out, waits ? c3.pale : c3.crown);
          /* Not won yet: open above, one looks into it. Won: a roof. */
          if (look.level === 0) lids.put(t.x, t.ground + tall - 1 + 5.3 * detail, t.y, r * 0.84, 1, r * 0.84, waits ? c3.pale : c3.hollow);
          else roofs.put(t.x, t.ground + tall - 1 + 5 * detail, t.y, r * 1.02, 15 * detail, r * 1.02, tone);
        }
        for (let k = 0; k < look.level; k += 1) collars.put(t.x, t.ground + tall * (0.84 - 0.14 * k), t.y, r * out, 3, r * out, look.level === 3 ? c3.begin : c3.crown);
        if (look.level === 3) stars.put(t.x, t.ground + tall + 12 * detail, t.y, r * 0.4 * detail, 20 * detail, r * 0.4 * detail, c3.begin);
        if (look.level === 0 && !waits) doors.put(t.x, t.ground + 1, t.y + r * 0.8, r * 0.85 * detail, Math.min(24, tall * 0.55), r * 0.5 * detail, c3.door);
      }
      const size = Math.min(26, 15 + px * 0.05);
      const clear = soft(28, 42, px);
      if (look.care > 0) putSign(t.x, t.ground + tall + 30 + (look.level === 3 ? 14 : 0), t.y, look.care === 1 ? 0 : 1, size, clear);
      else if (look.level === -1) putSign(t.x, t.ground + tall + 12, t.y, 2, size, clear);

      const close = soft(CLOSE_FROM, CLOSE_TO, px);
      if (close > 0.01) {
        const spots = groupSpots(tower.groups.length);
        tower.groups.forEach((g, k) => {
          const known = ask.group(g);
          tone.copy(c3.stone);
          if (known !== null && known > 0) tone.lerp(bodies[DONE1]!, 0.25 + 0.75 * Math.min(1, known));
          stubs.put(t.x + spots[k]!.x, t.ground, t.y + spots[k]!.y, 7 * close, (4 + 15 * (known ?? 0)) * close, 7 * close, tone);
        });
      }
    }

    /* Roads: of all towers nearby quietly, of the chosen one clearly, wherever they lead. */
    const nearRoads = soft(34, 60, scene.spacing);
    const drawn = new Set<string>();
    const view = (id: TowerId): TowerView | readonly [number, number, number] | null => {
      const seen = at.get(id);
      if (seen !== undefined) return seen;
      const i = index.at.get(id);
      return i === undefined ? null : [index.xs[i]!, index.ys[i]!, 0];
    };
    const picked = marks.selected?.kind === 'tower' ? marks.selected.id : null;
    const mine = picked === null ? undefined : at.get(picked);
    if (mine !== undefined) {
      const width = Math.max(5, 3.5 / mine.s);
      for (const [list, c] of [[marks.needs, c3.accent], [marks.others, c3.soft]] as const) for (const id of list) {
        const from = view(id);
        if (from !== null) { road(from, mine, width, c); drawn.add(`${id}>${picked}`); }
      }
      for (const id of marks.above) { const to = at.get(id); if (to !== undefined) { road(mine, to, width, c3.goal); drawn.add(`${picked}>${id}`); } }
    }
    if (nearRoads > 0.02) {
      for (const t of scene.towers) {
        const id = index.ids[t.i]!;
        for (const entrance of world.get(id)!.entrances) for (const need of entrance.needs) {
          const key = `${need}>${id}`;
          if (drawn.has(key)) continue;
          drawn.add(key);
          const from = at.get(need);
          /* A road from far outside would only be a line through everything. */
          if (from === undefined || Math.hypot(from.x - t.x, from.y - t.y) > 900) continue;
          road(from, t, 4.2 * nearRoads * soft(30, 52, GAP * t.s), c3.road);
        }
      }
    }
    for (const id of marks.begin) { const t = at.get(id); if (t !== undefined && id !== picked) ringAt(t, 1.5, c3.begin); }
    if (mine !== undefined) ringAt(mine, 1.62, c3.accent);
    const focused = marks.focus?.kind === 'tower' ? at.get(marks.focus.id) : undefined;
    if (focused !== undefined) ringAt(focused, 1.95, c3.ink);
  };
  const ringAt = (t: TowerView, wide: number, c: Color): void => {
    const r = Math.max(RADIUS * t.wide * wide, 9 / t.s);
    rings.put(t.x, t.ground + Math.max(1.6, 1.2 / t.s), t.y, r, 1, r, c);
  };

  return {
    paint,
    size: (size, dpr) => { gl.setPixelRatio(dpr); gl.setSize(size.w, size.h, false); camera.aspect = size.w / Math.max(1, size.h); signMaterial.uniforms.uDpr!.value = dpr; },
    draw: (eye, scene, ask) => {
      if (colours === null) return;
      const at = standAt(eye);
      camera.position.set(at.x, at.h, at.y);
      camera.up.set(eye.sinA, 0, -eye.cosA);
      camera.lookAt(eye.cam.x, 0, eye.cam.y);
      camera.near = eye.far * 0.04; camera.far = eye.far * 9;
      camera.updateProjectionMatrix();
      const fog = stage.fog as Fog;
      fog.near = eye.far * 2; fog.far = eye.far * 9;
      for (const m of many) m.begin();
      signCount = 0;
      drawLands(scene, ask, eye);
      drawTowers(scene, ask);
      for (const m of many) m.end();
      signGeometry.setDrawRange(0, signCount);
      signs.visible = signCount > 0;
      if (signCount > 0) for (const name of ['position', 'kind', 'size', 'seen']) signGeometry.getAttribute(name).needsUpdate = true;
      gl.render(stage, camera);
    },
    late: () => lands.late,
    counts: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, lands: lands.size }),
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', gone);
      lands.dispose();
      for (const m of many) m.dispose();
      signGeometry.dispose(); (signMaterial.uniforms.uSigns!.value as CanvasTexture | null)?.dispose(); signMaterial.dispose();
      gl.dispose();
      /* A browser keeps only some of these at a time. Not at once: React may put the same canvas to use again (StrictMode). */
      window.setTimeout(() => { if (!canvas.isConnected) gl.forceContextLoss(); }, 0);
    }
  };
}
