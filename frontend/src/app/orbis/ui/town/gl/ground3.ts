/**
 * ORBIS TOWN — THE LAND IN PIECES (three.js): squares of 33 × 33 points, small ones near the eye and ever larger ones further away. Only what is in sight is
 * made, nearest first, a few milliseconds per picture; until the small pieces are there, the large one stays. Towards its outer edge a piece takes on the
 * shape of the next larger one, so nothing jumps. On a piece with lanes or roads lies a painted picture of them. For the flat map a piece knows the cities
 * near it, so that the border between two lands is a clean line from any distance.
 */

import { Box3, BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh as Body, RGBAFormat, ShaderMaterial, Sphere, Vector3, type Frustum, type IUniform, type Scene } from 'three';

import { paint, type Laid } from '../cover';
import { pieceOf, SIDE, stemsOf, wetNear, type Country, type Piece, type Stem, type Way } from '../country';
import { TERRAIN_FS, TERRAIN_VS } from './shaders';

const LEAST = 256, SIGHT = 3000, DEEP = -1000;
/** What the map has to know about a city: the land it belongs to, the colour of that land, and how much is known there (0 to 1). */
export interface Realm { readonly land: number; readonly colour: readonly number[]; share: number }

export interface Node3 {
  readonly key: string; readonly x0: number; readonly y0: number; readonly size: number; readonly box: Box3;
  kids: Node3[] | null;
  /** Made: its land, its sea; what grows on it. */
  ready: boolean; land: Body | null; sea: Body | null; mat: ShaderMaterial | null; piece: Piece | null; stems: readonly Stem[] | null;
  readonly cities: readonly number[]; readonly ways: readonly Way[];
  /** What is painted on it now, and when it was seen last. */
  cover: number; used: number; far: number;
  /** The cities whose land may reach into it, and when their colours were set last. */
  realms: readonly number[]; told: number; /** More cities than one piece can show on the map. */ crowded: boolean;
}
export interface Job { readonly rank: number; readonly run: () => void }

/** All triangles of a piece, and a seam that hangs down on each side. */
function indices(): BufferAttribute {
  const n = SIDE, out: number[] = [];
  for (let j = 0; j < n - 1; j += 1) for (let i = 0; i < n - 1; i += 1) { const k = j * n + i; out.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
  const edge = (f: (i: number) => number, from: number): void => { for (let i = 0; i < n - 1; i += 1) out.push(f(i), f(i + 1), from + i, f(i + 1), from + i + 1, from + i); };
  edge((i) => i, n * n); edge((i) => (n - 1) * n + i, n * n + n); edge((i) => i * n, n * n + 2 * n); edge((i) => i * n + n - 1, n * n + 3 * n);
  return new BufferAttribute(new Uint16Array(out), 1);
}
const EDGES: readonly ((i: number) => number)[] = [(i) => i, (i) => (SIDE - 1) * SIDE + i, (i) => i * SIDE, (i) => i * SIDE + SIDE - 1];

export class Ground3 {
  private root: Node3 | null = null;
  private readonly all = new Map<string, Node3>();
  private readonly index = indices(); private readonly grid = new BufferAttribute(this.index.array.slice(0, (SIDE - 1) * (SIDE - 1) * 6), 1);
  private country: Country | null = null; private colours: readonly (readonly number[])[] = []; private water: (x: number, y: number) => boolean = () => false;
  private frame = 0;
  readonly fine: number; private readonly most: number; private readonly points: number;
  /** What of each city lies on the ground, and how often that changed. */
  readonly laid = new Map<number, Laid>(); private readonly turns = new Map<number, number>();
  shown: Node3[] = [];
  made = 0;
  private realms: readonly Realm[] = []; private news = 1; private readonly many: number;
  constructor(private readonly stage: Scene, private readonly G: Record<string, IUniform>, private readonly sea: ShaderMaterial, private readonly phone: boolean) {
    this.fine = phone ? 3 : 5; this.most = phone ? 420 : 900; this.points = phone ? 128 : 256; this.many = phone ? 24 : 32;
  }

  set(country: Country, colours: readonly (readonly number[])[], realms: readonly Realm[]): void {
    this.clear(); this.country = country; this.colours = colours; this.realms = realms; this.water = wetNear(country);
    const g = country.ground, half = Math.max(6000, g.r * 5); let size = LEAST; while (size < half * 2) size *= 2;
    this.root = this.node(Math.round((g.x - size / 2) / LEAST) * LEAST, Math.round((g.y - size / 2) / LEAST) * LEAST, size, null);
    this.make(this.root);
  }
  /** So much is known in a city. */
  know(n: number, share: number): void { const r = this.realms[n]; if (r !== undefined && Math.abs(r.share - share) > 0.004) { r.share = share; this.news += 1; } }
  lay(n: number, laid: Laid): void { this.laid.set(n, laid); this.turns.set(n, (this.turns.get(n) ?? 0) + 1); }

  private node(x0: number, y0: number, size: number, from: Node3 | null): Node3 {
    const c = this.country!, x1 = x0 + size, y1 = y0 + size, near = (x: number, y: number): number => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
    const cities = (from === null ? c.ground.cities.map((o) => o.n) : from.cities).filter((n) => { const o = c.ground.cities[n]!; return near(o.x, o.y) < o.r + 110; });
    const ways = (from === null ? c.ways : from.ways).filter((w) => w.line.some(([x, y]) => near(x, y) < 40));
    const made: Node3 = { key: `${size}:${x0}:${y0}`, x0, y0, size, box: new Box3(new Vector3(x0, -20, -y1), new Vector3(x1, 420, -y0)), kids: null, ready: false, land: null, sea: null, mat: null, piece: null, stems: null, cities, ways, cover: -1, used: 0, far: 0, realms: [], told: 0, crowded: false };
    this.all.set(made.key, made); return made;
  }

  /** What is to be seen from here. What is missing for that comes back as work. */
  pick(eye: Vector3, sight: Frustum, wider: Frustum, map: boolean): Job[] {
    this.frame += 1; const jobs: Job[] = [], shown: Node3[] = []; if (this.root === null) return jobs;
    const look = (n: Node3, strict: boolean): void => {
      n.used = this.frame; n.far = Math.max(1, n.box.distanceToPoint(eye));
      if (n.size > LEAST && (n.far < n.size * this.fine || (map && n.crowded))) {
        if (n.kids === null) { const h = n.size / 2; n.kids = [[0, 0], [h, 0], [0, h], [h, h]].map(([a, b]) => this.node(n.x0 + a!, n.y0 + b!, h, n)); }
        const seen = n.kids.map((k) => (strict && sight.intersectsBox(k.box) ? 2 : wider.intersectsBox(k.box) ? 1 : 0));
        n.kids.forEach((k, i) => { if (seen[i]! > 0) { k.used = this.frame; if (!k.ready) { const far = k.box.distanceToPoint(eye); jobs.push({ rank: (far + 60) / k.size + (seen[i] === 1 ? 40 : 0), run: () => this.make(k) }); } } });
        if (n.kids.every((k, i) => seen[i]! < 2 || k.ready)) { n.kids.forEach((k, i) => { if (seen[i]! > 0 && k.ready) look(k, seen[i] === 2); }); return; }
      }
      if (strict) shown.push(n);
    };
    look(this.root, true);
    for (const n of this.shown) { if (n.land !== null) n.land.visible = false; if (n.sea !== null) n.sea.visible = false; }
    for (const n of shown) {
      if (n.land !== null) n.land.visible = true; if (n.sea !== null) n.sea.visible = true;
      if (n.mat !== null && n.told !== this.news) { n.told = this.news; const to = n.mat.uniforms.uRealm!.value as Float32Array; n.realms.forEach((c, i) => { const r = this.realms[c]!; to.set([r.colour[0]!, r.colour[1]!, r.colour[2]!, r.share], i * 4); }); }
      if (n.land === null || (n.ways.length === 0 && n.cities.length === 0)) continue;
      let want = 0; for (const c of n.cities) want += this.turns.get(c) ?? 0; if (want === 0 && n.ways.length === 0) continue;
      if (n.cover !== want) jobs.push({ rank: 2.5 + n.far / n.size + (n.cover < 0 ? 0 : 3), run: () => this.lie(n, want) });
    }
    this.shown = shown;
    if (this.all.size > this.most) this.forget();
    return jobs;
  }

  private make(n: Node3): void {
    if (n.ready) return;
    n.ready = true; this.made += 1;
    const c = this.country!, near = (o: { x: number; y: number; r: number }): number => Math.hypot(Math.max(n.x0 - o.x, 0, o.x - n.x0 - n.size), Math.max(n.y0 - o.y, 0, o.y - n.y0 - n.size)) - o.r;
    const deep = c.ground.cities.every((o) => near(o) > SIGHT), p = deep ? null : pieceOf(c, n.x0, n.y0, n.size, this.colours), count = SIDE * SIDE, step = n.size / (SIDE - 1);
    const ball = (low: number, high: number): Sphere => new Sphere(new Vector3(n.x0 + n.size / 2, (low + high) / 2, -(n.y0 + n.size / 2)), Math.hypot(n.size * 0.7072, (high - low) / 2 + 30));
    if (p !== null && p.dry) {
      const total = count + 4 * SIDE, pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), land = new Float32Array(total * 3), tint = new Float32Array(total * 4), coarse = new Float32Array(total * 2), bent = new Float32Array(total * 2);
      const put = (to: number, k: number, drop: number): void => {
        pos[to * 3] = n.x0 + (k % SIDE) * step; pos[to * 3 + 1] = p.h[k]!; pos[to * 3 + 2] = -(n.y0 + Math.floor(k / SIDE) * step); coarse[to * 2] = p.coarse[k]!; coarse[to * 2 + 1] = drop; bent[to * 2] = p.bent[k * 2]!; bent[to * 2 + 1] = p.bent[k * 2 + 1]!;
        for (let i = 0; i < 3; i += 1) { nor[to * 3 + i] = p.normal[k * 3 + i]!; land[to * 3 + i] = p.land[k * 3 + i]!; } for (let i = 0; i < 4; i += 1) tint[to * 4 + i] = p.tint[k * 4 + i]!;
      };
      for (let k = 0; k < count; k += 1) put(k, k, 0);
      EDGES.forEach((f, e) => { for (let i = 0; i < SIDE; i += 1) put(count + e * SIDE + i, f(i), 4 + n.size * 0.03); });
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('aLand', new BufferAttribute(land, 3)); g.setAttribute('aTint', new BufferAttribute(tint, 4)); g.setAttribute('aCoarse', new BufferAttribute(coarse, 2)); g.setAttribute('aBent', new BufferAttribute(bent, 2)); g.setIndex(this.index); g.boundingSphere = ball(p.low, p.high);
      const mx = n.x0 + n.size / 2, my = n.y0 + n.size / 2, by = c.ground.cities.map((o) => ({ n: o.n, d: Math.hypot(o.x - mx, o.y - my) - o.r })).sort((a, b) => a.d - b.d), last = (by[0]?.d ?? 0) + n.size * 1.5 + 500, cities = new Float32Array(this.many * 4);
      n.realms = by.filter((o) => o.d < last).slice(0, this.many).map((o) => o.n); n.realms.forEach((k, i) => { const o = c.ground.cities[k]!; cities.set([o.x, o.y, o.body, this.realms[k]!.land], i * 4); }); n.told = 0; n.crowded = by.length > this.many && by[this.many]!.d < n.size * 0.7072 + 80;
      const to = 2 * n.size * this.fine; n.mat = new ShaderMaterial({ vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS, side: DoubleSide, uniforms: { ...this.G, uMorph: { value: n.size === this.root?.size ? [1e8, 2e8] : [to * 0.74, to] }, uCover: { value: null }, uHas: { value: 0 }, uBox: { value: [n.x0, n.y0, n.size, n.size] }, uCities: { value: cities }, uRealm: { value: new Float32Array(this.many * 4) }, uMany: { value: n.realms.length } }, defines: { REALMS: String(this.many), ...(this.phone ? { LEAN: '1' } : {}) } });
      n.land = new Body(g, n.mat); n.land.visible = false; n.land.matrixAutoUpdate = false; this.stage.add(n.land); n.box.min.y = p.low - 10; n.box.max.y = p.high + 10;
    }
    if (p === null || p.wet || !p.dry) {
      const g = new BufferGeometry();
      if (p === null) { const { x0, y0, size: s } = n; g.setAttribute('position', new BufferAttribute(new Float32Array([x0, 0, -y0, x0 + s, 0, -y0, x0, 0, -y0 - s, x0 + s, 0, -y0 - s]), 3)); g.setAttribute('aShore', new BufferAttribute(new Float32Array(4).fill(DEEP), 1)); g.setIndex([0, 1, 2, 1, 3, 2]); }
      else { const pos = new Float32Array(count * 3), shore = new Float32Array(count); for (let k = 0; k < count; k += 1) { pos[k * 3] = n.x0 + (k % SIDE) * step; pos[k * 3 + 2] = -(n.y0 + Math.floor(k / SIDE) * step); shore[k] = p.land[k * 3]!; } g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('aShore', new BufferAttribute(shore, 1)); g.setIndex(this.grid); }
      g.boundingSphere = ball(0, 0); n.sea = new Body(g, this.sea); n.sea.visible = false; n.sea.matrixAutoUpdate = false; this.stage.add(n.sea);
    }
    if (p !== null && p.dry && n.size <= 1024) { n.stems = stemsOf(p, this.water); if (this.phone) n.stems = n.stems.filter((s) => s.kind >= 3 || (s.lot * 997) % 1 < 0.55); }
    n.piece = null;
  }

  /** Lanes, roads, yards and shadows on one piece. */
  private lie(n: Node3, want: number): void {
    n.cover = want; if (n.mat === null) return;
    const list = n.cities.flatMap((c) => this.laid.get(c) ?? []), size = n.size > 2048 && !this.phone ? 512 : this.points, data = paint(n.x0, n.y0, n.size, size, list, n.ways, []), u = n.mat.uniforms;
    (u.uCover!.value as DataTexture | null)?.dispose(); u.uHas!.value = data === null ? 0 : 1; if (data === null) { u.uCover!.value = null; return; }
    const t = new DataTexture(data, size, size, RGBAFormat); t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = this.phone ? 2 : 8; t.needsUpdate = true; u.uCover!.value = t;
  }

  private drop(n: Node3): void {
    for (const b of [n.land, n.sea]) if (b !== null) { this.stage.remove(b); b.geometry.dispose(); }
    (n.mat?.uniforms.uCover!.value as DataTexture | null | undefined)?.dispose(); n.mat?.dispose();
    Object.assign(n, { land: null, sea: null, mat: null, stems: null, ready: false, cover: -1 });
  }
  /** What nobody looked at for the longest time goes: whole groups of four, never the ground under them. */
  private forget(): void {
    const old = [...this.all.values()].filter((n) => n.kids !== null && n.kids.every((k) => k.kids === null && k.used < this.frame - 40)).sort((a, b) => Math.max(...a.kids!.map((k) => k.used)) - Math.max(...b.kids!.map((k) => k.used)));
    for (const n of old.slice(0, Math.ceil((this.all.size - this.most * 0.85) / 4))) { for (const k of n.kids!) { this.drop(k); this.all.delete(k.key); } n.kids = null; }
  }
  clear(): void { for (const n of this.all.values()) this.drop(n); this.all.clear(); this.root = null; this.shown = []; this.laid.clear(); this.turns.clear(); }
}
