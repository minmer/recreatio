/**
 * ORBIS TOWN — THE PICTURE OF THE WHOLE WORLD (three.js, loaded only with the view). From afar a flat map: the lands in their colours, a city as the plan of
 * its houses. Where a city fills the picture all of it rises: land in pieces (`ground3`), woods and plain houses (`many3`), and close by the real houses, a few dozen at a time. What lies where comes from `cities`, `country`, `plan` and `houses`; here it is only drawn. Everything that takes
 * time is done piece by piece between two pictures, what is nearest first, so that the hand never waits. Shadows are painted into the ground.
 */

import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, Frustum, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh as Body, PerspectiveCamera, PlaneGeometry,
  RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Sphere, Vector3, WebGLRenderer, type InstancedBufferGeometry, type IUniform
} from 'three';

import { mix, type Rgb } from '../../../../cogita/worldmap/wmColors';
import { mapPalette, type MapLight } from '../../../../cogita/worldmap/wmDaylight';
import { chance } from '../../../place/shapes';
import { FOV, type Eye } from '../camera';
import type { City } from '../cities';
import type { Country, Stem } from '../country';
import { gateway, treesOf, type Ground, type Shade } from '../cover';
import { grassColour, grassTile } from '../grass';
import type { HouseState, Look } from '../houses';
import type { Stand } from '../life';
import { plotCorners, type Plot, type TownPlan } from '../plan';
import { bridge, hall, house, Mesh, plainOf, scaffold, Spot, stall, well, type Plain } from './build';
import { Ground3, type Job, type Realm } from './ground3';
import { blockOf, Forest, roofsOf, type Block, type Roof } from './many3';
import { People } from './people3';
import { BROOK_FS, BROOK_VS, HOUSE_FS, HOUSE_VS, MANY_FS, MANY_VS, POOL_FS, POOL_VS, ROOF_FS, ROOF_VS, SEA_FS, SEA_VS } from './shaders';

export interface Standing { readonly plot: number; readonly id: string; readonly look: Look; readonly state: HouseState }
export interface Counts { readonly calls: number; readonly triangles: number; readonly pieces: number; readonly trees: number; readonly houses: number }
export interface WorldPicture {
  world(country: Country): void;
  /** How much is known in a city (0 to 1): the map colours its land by it. */
  know(n: number, share: number): void;
  town(n: number, plan: TownPlan): void;
  /** What stands now in a city. Houses in `done` have just been won: their scaffold comes down. */
  stand(n: number, houses: readonly Standing[], done: ReadonlySet<string>): void;
  /** `dark`: the colours of the flat map, which knows no evening. */
  light(light: MapLight, hour: number, dark: boolean): void;
  size(w: number, h: number, dpr: number): void;
  /** `clock`: seconds for water and wind. `moving`: something still moves by itself; `waits`: something is still to be made for this picture. */
  draw(eye: Eye, clock: number, people: readonly Stand[], now: number): { readonly moving: boolean; readonly waits: boolean };
  /** How high a house reaches, for the hand. */
  high(id: string): number;
  /** The scaffold is down at once. */
  skip(): void;
  counts(): Counts;
  dispose(): void;
}

const rgb = (c: Rgb): number[] => [c[0] / 255, c[1] / 255, c[2] / 255];
/* The families of colour the regions of the earlier world have, held back. */
const TINTS: readonly Rgb[] = [[92, 160, 80], [206, 172, 96], [96, 156, 150], [180, 184, 80], [196, 158, 120], [84, 160, 128], [212, 164, 104], [132, 166, 84]];
/* From so many pixels for a unit on a city is the plan of its houses (5 to 7 pixels wide then); further away only the ground built on is shown. */
export const PLAN = [0.34, 0.48] as const;
const SINK = 900, CHUNK = 24, STAGES: readonly HouseState['stage'][] = ['won', 'quiet', 'shut', 'begun', 'land', 'meadow'];
/* The lands of the flat map: eight colours one can tell apart beside each other, all of the same strength. */
const LANDS: readonly Rgb[] = [[126, 176, 112], [232, 178, 96], [110, 170, 190], [214, 140, 132], [176, 150, 200], [196, 190, 96], [112, 186, 164], [222, 158, 176]];
/** Which land a city belongs to, and its colour: as far away as possible from the next land of the same colour. */
function realmsOf(cities: readonly City[]): Realm[] {
  const lands = [...new Set(cities.map((c) => c.parent ?? c.id))].sort(), at = lands.map((id) => { const l = cities.filter((c) => (c.parent ?? c.id) === id); return [l.reduce((a, c) => a + c.x, 0) / l.length, l.reduce((a, c) => a + c.y, 0) / l.length] as const; }), hue: number[] = [];
  at.forEach(([x, y], i) => { let best = 0, most = -1; LANDS.forEach((_, h) => { const k = (h + i) % LANDS.length; let d = 1e9; hue.forEach((o, j) => { if (o === k) d = Math.min(d, Math.hypot(at[j]![0] - x, at[j]![1] - y)); }); if (d > most) { most = d; best = k; } }); hue.push(best); });
  return cities.map((c) => { const n = lands.indexOf(c.parent ?? c.id); return { land: n, colour: rgb(LANDS[hue[n]!]!), share: 0 }; });
}

/** Some houses that lie together (or a market), made into one thing when one comes near. */
interface Chunk { readonly city: number; readonly plots: readonly number[]; readonly market: number; readonly x: number; readonly y: number; readonly r: number; sign: string; body: Body | null; lights: (readonly [number, number, number])[]; far: number; corners: number }
interface Town {
  plan: TownPlan; list: readonly Standing[]; byPlot: Map<number, Standing>; chunks: Chunk[]; trees: readonly Stem[] | null; block: Block | null; plains: Map<number, Plain>;
  /** What is laid on the ground has to be made again. */ dirty: boolean; slot: Map<number, number>; tall: Float32Array; hall: Spot | null; gates: { line: readonly (readonly [number, number])[]; half: number }[] | null; markets: (readonly (readonly [number, number, number, number])[])[];
}

/** Places for stalls: along the rim, looking at the middle, leaving gaps where the lanes come in. */
function stallPlaces(plan: TownPlan, n: number, town: Spot | null): (readonly [number, number, number, number])[] {
  const q = plan.quarters[n]!, k = q.market, places: (readonly [number, number, number, number])[] = [], ends = plan.lanes.flatMap((r) => [r.line[0]!, r.line[r.line.length - 1]!]).filter(([x, y]) => Math.hypot(x - k.x, y - k.y) < k.r * 1.6);
  for (const inner of [0.72, 0.42]) for (let i = 0; i < k.ring.length; i += 1) {
    const a = k.ring[i]!, b = k.ring[(i + 1) % k.ring.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) * inner, c = Math.floor(l / 9.5);
    for (let j = 0; j < c; j += 1) {
      const t = (j + 0.5) / c, x = k.x + (a[0] + (b[0] - a[0]) * t - k.x) * inner, y = k.y + (a[1] + (b[1] - a[1]) * t - k.y) * inner, d = Math.max(0.1, Math.hypot(x - k.x, y - k.y));
      if (d < 11 || (town !== null && Math.hypot(town.x - x, town.y - y) < 24) || ends.some(([ex, ey]) => Math.hypot(ex - x, ey - y) < 9 + (inner > 0.5 ? 2 : 0)) || places.some((o) => Math.hypot(o[0] - x, o[1] - y) < 9)) continue;
      const w = (chance(`${q.id}${i},${j},${inner}`) - 0.5) * 0.7, dx = (k.x - x) / d, dy = (k.y - y) / d, e = Math.hypot(dx - dy * w, dy + dx * w);
      places.push([x, y, (dx - dy * w) / e, (dy + dx * w) / e]);
    }
  }
  return places;
}
/** The hall stands at that side of its market where no lane comes in, and looks at the well. */
function hallSpot(plan: TownPlan, n: number, height: (x: number, y: number) => number): Spot {
  const k = plan.quarters[n]!.market, ends = plan.lanes.flatMap((r) => [r.line[0]!, r.line[r.line.length - 1]!]); let best: readonly [number, number] = [k.x, k.y + 1], most = -1;
  k.ring.forEach((a, i) => { const b = k.ring[(i + 1) % k.ring.length]!, x = k.x + ((a[0] + b[0]) / 2 - k.x) * 0.66, y = k.y + ((a[1] + b[1]) / 2 - k.y) * 0.66, v = Math.min(40, ...ends.map(([ex, ey]) => Math.hypot(ex - x, ey - y))) + Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.4; if (v > most) { most = v; best = [x, y]; } });
  const d = Math.max(0.1, Math.hypot(k.x - best[0], k.y - best[1]));
  return new Spot(best[0], best[1], height(best[0], best[1]), (k.x - best[0]) / d, (k.y - best[1]) / d);
}

export function makeWorldPicture(canvas: HTMLCanvasElement, lost: () => void, phone: boolean): WorldPicture | null {
  let gl: WebGLRenderer;
  try { gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default', stencil: false }); } catch { return null; }
  const gone = (e: Event): void => { e.preventDefault(); lost(); };
  canvas.addEventListener('webglcontextlost', gone);
  const stage = new Scene(), camera = new PerspectiveCamera((FOV * 180) / Math.PI, 1, 2, 9000), wide = new PerspectiveCamera((FOV * 180) / Math.PI + 14, 1, 2, 9000), sight = new Frustum(), wider = new Frustum();
  const NEARBY = phone ? 620 : 950, HOUSES = phone ? 230 : 520, TIME = phone ? 6 : 7;
  const U: Record<string, IUniform> = {
    uSun: { value: [0, 1, 0] }, uSunCol: { value: [0.6, 0.6, 0.6] }, uSkyCol: { value: [0.6, 0.6, 0.6] }, uBounce: { value: [0.4, 0.4, 0.4] }, uFogCol: { value: [1, 1, 1] }, uFog: { value: [1e6, 2e6] }, uAir: { value: [1e6, 2e6, 0] },
    uNight: { value: 0 }, uTime: { value: 0 }, uSand: { value: [0.9, 0.85, 0.7] }, uWater: { value: [0.4, 0.6, 0.8] }, uTrunk: { value: [0.35, 0.26, 0.18] }, uTree: { value: 800 }, uRise: { value: 1 }, uLift: { value: 1 }, uPx: { value: 1 }, uPlan: { value: 1 }, uPaper: { value: [0.96, 0.94, 0.89] }, uInk: { value: [0.3, 0.27, 0.25] }, uAtSea: { value: [0.75, 0.86, 0.92] }, uTownC: { value: [0.84, 0.66, 0.54] }
  };
  const grass = new DataTexture(grassTile(phone ? 256 : 512), phone ? 256 : 512, phone ? 256 : 512, RGBAFormat);
  grass.wrapS = RepeatWrapping; grass.wrapT = RepeatWrapping; grass.magFilter = LinearFilter; grass.minFilter = LinearMipmapLinearFilter; grass.generateMipmaps = true; grass.anisotropy = phone ? 1 : 4; grass.needsUpdate = true;
  const G: Record<string, IUniform> = { ...U, uGrass: { value: grass }, uGrassC: { value: [0.4, 0.6, 0.3] }, uRock: { value: [0.5, 0.45, 0.4] }, uEarth: { value: [0.66, 0.55, 0.4] }, uPave: { value: [0.72, 0.68, 0.6] }, uHill: { value: 0.6 }, uTintK: { value: 0.34 } };
  const sinkU: Record<string, IUniform> = { ...U, uSink: { value: [0, 0] } };
  const mats = {
    sea: new ShaderMaterial({ vertexShader: SEA_VS, fragmentShader: SEA_FS, uniforms: U }),
    brook: new ShaderMaterial({ vertexShader: BROOK_VS, fragmentShader: BROOK_FS, uniforms: U, side: DoubleSide, transparent: true }),
    house: new ShaderMaterial({ vertexShader: HOUSE_VS, fragmentShader: HOUSE_FS, uniforms: { ...U, uSink: { value: [0, 0] } }, side: DoubleSide }),
    sink: new ShaderMaterial({ vertexShader: HOUSE_VS, fragmentShader: HOUSE_FS, uniforms: sinkU, side: DoubleSide }),
    roof: new ShaderMaterial({ vertexShader: ROOF_VS, fragmentShader: ROOF_FS, uniforms: U, side: DoubleSide }),
    tree: new ShaderMaterial({ vertexShader: MANY_VS, fragmentShader: MANY_FS, uniforms: U, side: DoubleSide, defines: { SWAY: '1' } }),
    people: new ShaderMaterial({ vertexShader: MANY_VS, fragmentShader: MANY_FS, uniforms: U }),
    pool: new ShaderMaterial({ vertexShader: POOL_VS, fragmentShader: POOL_FS, uniforms: U, transparent: true, blending: AdditiveBlending, depthWrite: false })
  };
  const land = new Ground3(stage, G, mats.sea, phone), forest = new Forest(stage, mats.tree, phone), people = new People(stage, mats.people, mats.house, phone ? 26 : 72, phone);
  const WOODS = 256 * land.fine; U.uTree!.value = WOODS;

  let country: Country | null = null, fresh = true, frame = 0;
  let towns = new Map<number, Town>(), roofs: (Body | null)[] = [], halls: { n: number; body: Body; spot: Spot; great: boolean }[] = [], lines: Body[] = [], pools: InstancedMesh | null = null, poolsFor = '';
  let falling: Body | null = null, fellAt = -1, shadow = { dx: 0.707, dy: 0.707, per: 0.9 };
  let haze = new Color(), paper = new Color();
  const highs = new Map<string, number>(), blocks = new Map<string, Block>();
  const drop = (b: Body | InstancedMesh | null): void => { if (b === null) return; stage.remove(b); b.geometry.dispose(); if (b instanceof InstancedMesh) b.dispose(); };
  const heightAt = (x: number, y: number): number => country!.at(x, y);
  const cityOf = (n: number): City => country!.ground.cities[n]!;

  /* -- Plain houses -------------------------------------------------------------------------------------------------------------- */
  const setRoofs = (n: number, list: readonly Roof[]): InstancedBufferGeometry => {
    drop(roofs[n] ?? null); const c = cityOf(n), g = roofsOf(list), b = new Body(g, mats.roof); g.boundingSphere = new Sphere(new Vector3(c.x, 60, -c.y), c.r * 1.25 + 120); b.matrixAutoUpdate = false; stage.add(b); roofs[n] = b; return g;
  };
  const roofOf = (p: Plot, h: Standing, z: number): { roof: Roof; plain: Plain | null } => {
    const real = plainOf(p, h.look, h.state), as = STAGES.indexOf(h.state.stage), q = real ?? plainOf(p, { ...h.look, storeys: 1 }, { stage: 'quiet', built: 1, panes: [] })!, angle = q.turned ? Math.atan2(-p.dy, -p.dx) : Math.atan2(p.dx, -p.dy);
    return { plain: real, roof: { at: [q.x, z, -q.y, angle], size: real === null ? [q.w * 0.84, 1, q.d * 0.84, 1] : [q.w, q.h, q.d, q.up], wall: q.wall, roof: q.roof, lit: real === null ? 0 : q.lit, as } };
  };

  /* -- A city whose plan is there ---------------------------------------------------------------------------------------------- */
  const level = (p: Plot): { z: number; low: number } => { const hs = [...plotCorners(p), [p.x + p.dx * p.d * 0.5, p.y + p.dy * p.d * 0.5] as const].map(([x, y]) => heightAt(x, y)); return { z: (Math.max(...hs) + heightAt(p.x, p.y)) / 2, low: Math.min(...hs) }; };
  const signOf = (h: Standing): string => `${h.plot}${h.state.stage}${h.state.panes.join('')}`;
  const chunksOf = (n: number, plan: TownPlan, list: readonly Standing[]): Chunk[] => {
    const out: Chunk[] = [], make = (plots: readonly number[], market: number): void => {
      let x = 0, y = 0; for (const i of plots) { x += plan.plots[i]!.x; y += plan.plots[i]!.y; } if (market >= 0) { x = plan.quarters[market]!.market.x; y = plan.quarters[market]!.market.y; } else { x /= plots.length; y /= plots.length; }
      const r = market >= 0 ? plan.quarters[market]!.market.r : Math.max(...plots.map((i) => Math.hypot(plan.plots[i]!.x - x, plan.plots[i]!.y - y))) + 18;
      out.push({ city: n, plots, market, x, y, r, sign: '', body: null, lights: [], far: 1e9, corners: 0 });
    };
    const split = (plots: readonly number[]): void => {
      if (plots.length === 0) return; if (plots.length <= CHUNK) { make(plots, -1); return; }
      const xs = plots.map((i) => plan.plots[i]!.x), ys = plots.map((i) => plan.plots[i]!.y), byX = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys), sorted = [...plots].sort((a, b) => (byX ? plan.plots[a]!.x - plan.plots[b]!.x : plan.plots[a]!.y - plan.plots[b]!.y)), half = sorted.length >> 1;
      split(sorted.slice(0, half)); split(sorted.slice(half));
    };
    plan.quarters.forEach((_, q) => { split(list.filter((h) => plan.plots[h.plot]!.quarter === q).map((h) => h.plot)); make([], q); });
    return out;
  };
  const undo = (c: Chunk): void => { if (c.body === null) return; drop(c.body); c.body = null; c.lights = []; c.corners = 0; hide(c, false); };
  /** A house that is there as itself does not stand there as a plain one too. */
  const hide = (c: Chunk, hidden: boolean): void => {
    const t = towns.get(c.city), b = roofs[c.city]; if (t === undefined || b === null || b === undefined) return; const a = b.geometry.getAttribute('iSize') as InstancedBufferAttribute;
    for (const p of c.plots) { const i = t.slot.get(p); if (i !== undefined) a.setY(i, hidden ? 0 : t.tall[i]!); } a.needsUpdate = true;
  };
  const buildChunk = (c: Chunk): void => {
    const t = towns.get(c.city)!, m = new Mesh(); undo(c);
    if (c.market < 0) for (const i of c.plots) {
      const h = t.byPlot.get(i); if (h === undefined) continue; const p = t.plan.plots[i]!, { z, low } = level(p), b = house(m, p, z, low, h.look, h.state, !phone);
      highs.set(h.id, b.high === 0 ? (h.state.stage === 'land' ? 20 : 5) : b.high); if (h.state.stage === 'won') c.lights.push([b.door[0] + p.dx * 2, b.door[1] + p.dy * 2, heightAt(b.door[0], b.door[1])]);
    } else {
      const k = t.plan.quarters[c.market]!.market, won = standsAt(t, c.market), places = t.markets[c.market]!;
      well(m, new Spot(k.x, k.y, heightAt(k.x, k.y), 0.6, 0.8));
      won.slice(0, places.length).forEach((h, i) => { const [x, y, dx, dy] = places[i]!; stall(m, new Spot(x, y, heightAt(x, y), dx, dy), h.look.cloth, h.state.stage !== 'won', !phone); });
      if (won.some((h) => h.state.stage === 'won')) c.lights.push([k.x, k.y, heightAt(k.x, k.y)]);
    }
    const g = m.geometry(); g.boundingSphere = new Sphere(new Vector3(c.x, heightAt(c.x, c.y) + 20, -c.y), c.r + 45); c.body = new Body(g, mats.house); c.body.matrixAutoUpdate = false; stage.add(c.body); c.corners = m.count; hide(c, true);
  };
  const standsAt = (t: Town, q: number): Standing[] => t.list.filter((h) => t.plan.plots[h.plot]!.quarter === q && (h.state.stage === 'won' || h.state.stage === 'quiet'));
  /** Roofs, yards, shadows, trees: once when the plan is there, and whenever something else stands. */
  const settle = (n: number, t: Town): void => {
    if (t.trees === null) {
      t.trees = treesOf(t.plan, heightAt, (x, y) => heightAt(x, y) > 2, phone); t.block = blockOf(t.trees); blocks.set(`c${n}`, t.block);
      const c = cityOf(n); t.gates = country!.ways.filter((w) => w.a === n || w.b === n).map((w) => { const [x, y] = w.a === n ? w.line[0]! : w.line[w.line.length - 1]!; return { line: gateway(t.plan, x, y), half: w.half }; }).filter((g) => g.line.length > 1);
      t.hall = c.rank > 0 ? hallSpot(t.plan, c.main, heightAt) : null; t.markets = t.plan.quarters.map((_, q) => stallPlaces(t.plan, q, q === c.main ? t.hall : null)); if (t.hall !== null) setHall(n, t.hall);
      return;
    }
    t.dirty = false;
    const { plan } = t, grounds: Ground[] = [], shades: Shade[] = [], list: { roof: Roof; plot: number }[] = [], fall = (corners: readonly (readonly [number, number])[], high: number): void => { shades.push({ corners, dx: shadow.dx * shadow.per * high, dy: shadow.dy * shadow.per * high }); };
    plan.plots.forEach((p, i) => {
      const h = t.byPlot.get(i); if (h === undefined) { grounds.push({ plot: i, kind: 'garden' }); return; }
      grounds.push({ plot: i, kind: h.state.stage === 'meadow' ? 'meadow' : h.state.stage === 'land' ? 'land' : 'yard' });
      const { roof, plain } = roofOf(p, h, heightAt(p.x, p.y)); list.push({ roof, plot: i });
      if (!highs.has(h.id) || plain === null) highs.set(h.id, plain === null ? (h.state.stage === 'land' ? 20 : 5) : plain.h + plain.up * 0.55);
      if (plain !== null) { const a = (plain.turned ? plain.d : plain.w) / 2, b = (plain.turned ? plain.w : plain.d) / 2; fall([[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [plain.x - p.dy * u! + p.dx * v!, plain.y + p.dx * u! + p.dy * v!] as const), plain.h + plain.up * 0.55); }
    });
    plan.quarters.forEach((_, q) => standsAt(t, q).slice(0, t.markets[q]!.length).forEach((_h, i) => { const [x, y] = t.markets[q]![i]!; fall([[x - 3, y - 3], [x + 3, y - 3], [x + 3, y + 3], [x - 3, y + 3]], 6); }));
    if (t.hall !== null) { const s = t.hall, g = cityOf(n).rank > 1; fall([s.ground(g ? -15 : -11, g ? -10 : -8), s.ground(g ? 15 : 11, g ? -10 : -8), s.ground(g ? 15 : 11, g ? 10 : 8), s.ground(g ? -15 : -11, g ? 10 : 8)], g ? 36 : 25); }
    for (const o of t.trees) { const r = o.size * 0.27; shades.push({ corners: [[o.x - r, o.y - r * 0.5], [o.x + r * 0.5, o.y - r], [o.x + r, o.y + r * 0.5], [o.x - r * 0.5, o.y + r]], dx: shadow.dx * shadow.per * o.size * 0.75, dy: shadow.dy * shadow.per * o.size * 0.75, rank: o.rank }); }
    land.lay(n, { plan, grounds, shades, gates: t.gates ?? [] });
    t.slot = new Map(list.map((o, i) => [o.plot, i])); t.tall = new Float32Array(list.map((o) => o.roof.size[1])); setRoofs(n, list.map((o) => o.roof));
    for (const c of t.chunks) if (c.body !== null) hide(c, true);
  };
  const setHall = (n: number, spot: Spot): void => { const h = halls.find((o) => o.n === n); if (h !== undefined) h.spot = spot; };

  const town: WorldPicture['town'] = (n, plan) => { if (country !== null) towns.set(n, { plan, list: [], byPlot: new Map(), chunks: [], trees: null, block: null, plains: new Map(), dirty: true, slot: new Map(), tall: new Float32Array(0), hall: null, gates: null, markets: [] }); };
  const stand: WorldPicture['stand'] = (n, list, done) => {
    const t = towns.get(n); if (t === undefined) return;
    const was = new Map(t.list.map((h) => [h.plot, signOf(h)])), changed = new Set(list.filter((h) => was.get(h.plot) !== signOf(h)).map((h) => h.plot)); if (t.list.length > 0 && changed.size === 0) return;
    t.list = list; t.byPlot = new Map(list.map((h) => [h.plot, h])); t.dirty = true;
    if (t.chunks.length === 0) t.chunks = chunksOf(n, t.plan, list);
    for (const c of t.chunks) if (c.market >= 0 ? [...changed].some((p) => t.plan.plots[p]!.quarter === c.market) : c.plots.some((p) => changed.has(p))) c.sign = '';
    const down = new Mesh(); for (const h of list) if (done.has(h.id)) { const p = t.plan.plots[h.plot]!; scaffold(down, new Spot(p.x + p.dx * p.d * 0.15, p.y + p.dy * p.d * 0.15, level(p).z, p.dx, p.dy), p.w / 2 - 1, p.d * 0.34, h.look.storeys * 9, !phone, h.look.lot); }
    if (down.count > 0) { drop(falling); falling = new Body(down.geometry(), mats.sink); falling.frustumCulled = false; stage.add(falling); fellAt = 0; }
  };

  /* -- Brooks, bridges, halls: there from the beginning -------------------------------------------------------------------------- */
  const brookOf = (c: Country): BufferGeometry | null => {
    const pos: number[] = [], flow: number[] = [], idx: number[] = [];
    for (const b of c.brooks) {
      let t = 0; const from = pos.length / 3;
      b.line.forEach(([x, y, z], i) => {
        const p = b.line[Math.max(0, i - 1)]!, q = b.line[Math.min(b.line.length - 1, i + 1)]!, d = Math.max(0.01, Math.hypot(q[0] - p[0], q[1] - p[1])), nx = -(q[1] - p[1]) / d, ny = (q[0] - p[0]) / d, w = b.half * Math.min(1, 0.3 + i / 34); t += d / 2;
        for (const s of [-1, 1]) { pos.push(x + nx * s * w, z, -(y + ny * s * w)); flow.push(s * 0.5 + 0.5, t, Math.max(0, Math.min(1, (z - 0.2) / 3))); }
        if (i > 0) { const k = from + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      });
    }
    if (idx.length === 0) return null;
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 3)); g.setIndex(idx); return g;
  };
  const clear = (): void => {
    for (const t of towns.values()) for (const c of t.chunks) { drop(c.body); c.body = null; } towns = new Map(); roofs.forEach((b) => drop(b ?? null)); roofs = []; halls.forEach((h) => drop(h.body)); halls = []; lines.forEach(drop); lines = []; drop(pools); pools = null; poolsFor = ''; drop(falling); falling = null; highs.clear(); blocks.clear(); land.clear();
  };
  const world: WorldPicture['world'] = (c) => {
    clear(); country = c; fresh = true;
    land.set(c, c.ground.cities.map((o) => rgb(TINTS[Math.floor(chance(`${o.id}#`) * TINTS.length)]!)), realmsOf(c.ground.cities));
    const b = brookOf(c); if (b !== null) lines.push(new Body(b, mats.brook));
    if (c.bridges.length > 0) { const m = new Mesh(); for (const o of c.bridges) bridge(m, new Spot(o.x, o.y, o.z, o.dx, o.dy), o.long, o.half); lines.push(new Body(m.geometry(), mats.house)); }
    for (const l of lines) { l.matrixAutoUpdate = false; l.frustumCulled = false; stage.add(l); }
    for (const o of c.ground.cities) if (o.rank > 0) { const m = new Mesh(); hall(m, new Spot(0, 0, 0, 0, -1), -5, o.rank > 1); const body = new Body(m.geometry(), mats.house); body.matrixAutoUpdate = false; stage.add(body); halls.push({ n: o.n, body, spot: new Spot(o.x, o.y, heightAt(o.x, o.y), 0, -1), great: o.rank > 1 }); }
  };

  /* -- One picture ---------------------------------------------------------------------------------------------------------------- */
  const P = new Matrix4(), at = new Vector3();
  const look = (c: PerspectiveCamera, eye: Eye, f: Frustum): void => {
    c.position.set(eye.ex, eye.ez, -eye.ey); c.up.set(eye.u[0], eye.u[2], -eye.u[1]); c.lookAt(at.set(eye.ex + eye.f[0] * 100, eye.ez + eye.f[2] * 100, -(eye.ey + eye.f[1] * 100)));
    c.near = Math.max(2, eye.cam.dist * 0.04); c.far = eye.cam.dist * 3.4 + 7000; c.updateProjectionMatrix(); c.updateMatrixWorld(); f.setFromProjectionMatrix(P.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
  };
  /** The houses near the eye, as themselves; the rest of the work on cities. */
  const cityJobs = (eye: Eye): Job[] => {
    const jobs: Job[] = [], near: Chunk[] = [];
    for (const [n, t] of towns) {
      const c = cityOf(n), off = Math.hypot(c.x - eye.ex, c.y - eye.ey, eye.ez) - c.r;
      if (t.dirty && t.list.length > 0) jobs.push({ rank: 1 + Math.max(0, off) / 900, run: () => settle(n, t) });
      for (const k of t.chunks) { k.far = off > NEARBY * 1.3 ? 1e9 : Math.hypot(k.x - eye.ex, k.y - eye.ey, eye.ez - 20) - k.r * 0.5; if (k.far < NEARBY * (k.body === null ? 1 : 1.14)) near.push(k); else undo(k); }
    }
    near.sort((a, b) => a.far - b.far); let sum = 0;
    for (const k of near) {
      sum += Math.max(6, k.plots.length); if (sum > HOUSES * (k.body === null ? 1 : 1.2)) { undo(k); continue; }
      const t = towns.get(k.city)!; if (k.sign !== '' && k.body !== null) continue; if (t.trees === null) continue;
      jobs.push({ rank: 0.6 + k.far / 500, run: () => { k.sign = '+'; buildChunk(k); } });
    }
    return jobs;
  };
  const draw: WorldPicture['draw'] = (eye, clock, list, now) => {
    if (country === null) return { moving: false, waits: false };
    frame += 1; U.uTime!.value = clock; look(camera, eye, sight); wide.aspect = camera.aspect * 1.12; look(wide, eye, wider);
    const d = eye.cam.dist; U.uFog!.value = [d * 1.6 + 900, d * 2.2 + 3600]; U.uAir!.value = [d * 1.05 + 120, d * 1.5 + 1300, 0.34];
    const { rise } = eye, px = d / eye.k, flat = rise <= 0; U.uRise!.value = rise; U.uLift!.value = d * 0.0016; U.uPx!.value = px; U.uPlan!.value = Math.max(0, Math.min(1, (1 / px - PLAN[0]) / (PLAN[1] - PLAN[0]))); stage.background = flat ? paper : haze;
    /* Work, nearest first. The first picture may take longer: an empty land helps nobody. */
    const until = performance.now() + (fresh ? 260 : TIME); let waits = 0;
    for (let turn = 0; turn < (fresh ? 14 : 1); turn += 1) {
      const jobs = [...land.pick(camera.position, sight, wider, eye.rise < 1), ...cityJobs(eye)].sort((a, b) => a.rank - b.rank); waits = jobs.length; if (waits === 0) break;
      for (const j of jobs) { j.run(); waits -= 1; if (performance.now() > until) break; }
      if (performance.now() > until) break;
    }
    fresh = false;
    let moving = false;
    /* On the flat map no scaffold comes down. */
    if (falling !== null && rise < 0.5) { drop(falling); falling = null; }
    if (falling !== null) { if (fellAt === 0) fellAt = now; const t = Math.min(1, (now - fellAt) / SINK); sinkU.uSink!.value = [t * t * 52, 0]; if (t >= 1) { drop(falling); falling = null; } else moving = true; }

    const woods: { key: string; block: Block; near: boolean; less: 0 | 1 | 2 }[] = [], less = (far: number): 0 | 1 | 2 => (far < WOODS ? 0 : far < WOODS * 2 ? 1 : 2);
    if (!flat) for (const n of land.shown) { if (n.stems === null || n.stems.length === 0 || n.far > WOODS * 3.9) continue; let b = blocks.get(n.key); if (b === undefined) { if (blocks.size > 900) for (const k of [...blocks.keys()].slice(0, 300)) if (!k.startsWith('c')) blocks.delete(k); blocks.set(n.key, b = blockOf(n.stems)); } woods.push({ key: n.key, block: b, near: n.far < 420, less: less(n.far) }); }
    const ball = new Sphere();
    if (!flat) for (const [n, t] of towns) { const c = cityOf(n), off = Math.hypot(c.x - eye.ex, c.y - eye.ey, eye.ez) - c.r; if (t.block !== null && off < WOODS * 3.9 && sight.intersectsSphere(ball.set(at.set(c.x, 30, -c.y), c.r + 60))) woods.push({ key: `c${n}`, block: t.block, near: off < 200, less: less(off) }); }
    forest.show(woods);

    for (const h of halls) { const s = h.spot; h.body.visible = 1 / px > PLAN[1]; h.body.matrix.set(-s.dy, 0, s.dx, s.x, 0, 1, 0, s.z, -s.dx, 0, -s.dy, -s.y, 0, 0, 0, 1); h.body.matrixWorldNeedsUpdate = true; }
    people.draw(list, heightAt);
    const night = !flat && (U.uNight!.value as number) > 0.02;
    if (night) {
      const lit = [...towns.values()].flatMap((t) => t.chunks.filter((c) => c.body !== null && c.lights.length > 0)), key = lit.map((c) => `${c.city}:${Math.round(c.x)}:${Math.round(c.y)}:${c.lights.length}`).join('|');
      if (key !== poolsFor) { poolsFor = key; drop(pools); pools = null; const all = lit.flatMap((c) => c.lights); if (all.length > 0) { const mt = new Matrix4(); pools = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mats.pool, all.length); all.forEach(([x, y, z], i) => pools!.setMatrixAt(i, mt.makeScale(30, 1, 30).setPosition(x, z + 1.1, -y))); pools.frustumCulled = false; pools.renderOrder = 2; stage.add(pools); } }
    }
    if (pools !== null) pools.visible = night;
    gl.render(stage, camera);
    return { moving, waits: waits > 0 };
  };

  return {
    world, town, stand, draw, know: (n, share) => land.know(n, share),
    light(light, hour, night) {
      U.uPaper!.value = night ? [0.2, 0.21, 0.24] : [0.97, 0.955, 0.915]; U.uInk!.value = night ? [0.78, 0.79, 0.84] : [0.31, 0.27, 0.25]; U.uAtSea!.value = night ? [0.11, 0.14, 0.2] : [0.77, 0.87, 0.92]; U.uTownC!.value = night ? [0.6, 0.44, 0.36] : [0.85, 0.64, 0.51]; paper = new Color().setRGB(...(U.uAtSea!.value as [number, number, number]), 'srgb');
      const h = light === 'day' ? hour : light === 'dark' ? 0 : 16, pal = mapPalette(light === 'day' ? 'day' : light, h), dark = light === 'dark' || h < 5 || h > 21;
      const up = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const dusk = light === 'day' ? Math.max(up(17, 19.5, h), 1 - up(5.2, 7.6, h)) : light === 'dark' ? 1 : 0, glow = light === 'dark' ? 0 : dusk * (1 - (h < 12 ? 1 - up(4.5, 5.8, h) : up(19.8, 21.3, h)));
      /* The earlier world's low warm sun from the south-west; in the evening it sinks and turns to copper. */
      const elev = dark ? 0.5 : 0.6 - 0.3 * glow, az = (-135 * Math.PI) / 180, c = Math.cos(elev), sky = rgb(pal.sky), ground_ = rgb(pal.land);
      const warm = dark ? [0.72, 0.82, 1.06] : [1, 0.9 - 0.2 * glow, 0.76 - 0.36 * glow], sunK = dark ? 0.3 : 0.62 + 0.2 * glow - 0.28 * Math.max(0, dusk - glow), skyK = dark ? 0.4 : 0.63 - 0.17 * glow - 0.2 * Math.max(0, dusk - glow), cool = dark ? [0.84, 0.94, 1.3] : [0.97 + 0.02 * glow, 0.99 - 0.06 * glow, 1.03 + 0.12 * glow];
      U.uSun!.value = [Math.sin(az) * c, Math.sin(elev), -Math.cos(az) * c]; U.uSunCol!.value = warm.map((v) => v * sunK); U.uSkyCol!.value = cool.map((v, i) => skyK * v * (0.8 + 0.2 * sky[i]!)); U.uBounce!.value = [0, 1, 2].map((i) => skyK * 0.62 * (0.75 + 0.25 * ground_[i]!));
      const day = mapPalette('light', 13), land_: Rgb = dark ? pal.land : day.land, g = grassColour(land_, dark), air = mix(pal.sky, dark ? [22, 32, 60] : [214, 226, 236], dark ? 0.4 : 0.35 * (1 - glow));
      U.uNight!.value = dusk; U.uFogCol!.value = rgb(air); U.uSand!.value = rgb(dark ? pal.sand : day.sand); U.uWater!.value = rgb(mix(dark ? pal.water : day.water, pal.sky, 0.12)); U.uTrunk!.value = rgb(pal.trunk);
      G.uGrassC!.value = rgb(g); G.uRock!.value = rgb(mix(mix(land_, day.floor, dark ? 0.1 : 0.5), pal.trunk, 0.35)); G.uHill!.value = dark ? 0.5 : 0.6; G.uTintK!.value = dark ? 0.16 : 0.34;
      G.uEarth!.value = dark ? [0.36, 0.34, 0.33] : [0.74, 0.62, 0.45]; G.uPave!.value = dark ? [0.42, 0.42, 0.46] : [0.79, 0.74, 0.65];
      haze = new Color().setRGB(...(rgb(air) as [number, number, number]), 'srgb');
      const next = { dx: 0.7071, dy: 0.7071, per: Math.min(1.5, 0.62 / Math.tan(elev)) };
      if (Math.abs(next.per - shadow.per) > 0.08) { shadow = next; for (const t of towns.values()) t.dirty = true; }
    },
    size(w, h, dpr) { gl.setPixelRatio(dpr); gl.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); },
    high: (id) => highs.get(id) ?? 5,
    skip() { if (falling !== null) { drop(falling); falling = null; } },
    counts: () => { let houses = 0; for (const t of towns.values()) for (const c of t.chunks) if (c.body !== null) houses += c.plots.length; return { calls: gl.info.render.calls, triangles: gl.info.render.triangles, pieces: land.shown.length, trees: forest.count, houses }; },
    dispose() {
      canvas.removeEventListener('webglcontextlost', gone); clear(); forest.dispose(); people.dispose(); Object.values(mats).forEach((m) => m.dispose()); grass.dispose(); gl.dispose(); gl.forceContextLoss();
    }
  };
}
