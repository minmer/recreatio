/**
 * ORBIS TOWN — MANY OF THE SAME (three.js): trees in blocks, one block for each piece of land and each city, put together anew only when other blocks come
 * into sight; near ones with more corners. And the plain houses one sees from further off.
 */

import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, type Scene, type ShaderMaterial } from 'three';

import { mix, type Rgb } from '../../../../cogita/worldmap/wmColors';
import type { Stem } from '../country';

/* -- Trees ------------------------------------------------------------------------------------------------------------------- */

const KINDS = 5, BASE: readonly Rgb[] = [[58, 92, 62], [92, 128, 62], [104, 136, 70], [124, 152, 78], [98, 130, 66]];
/** For each kind: a place (16 numbers) and a colour with its rank (4) for every tree. */
export interface Block { readonly place: readonly Float32Array[]; readonly tint: readonly Float32Array[]; /** How many of each kind stay when one is further away (the first ones). */ readonly stay: readonly (readonly [number, number, number])[] }
export function blockOf(stems: readonly Stem[]): Block {
  const place: Float32Array[] = [], tint: Float32Array[] = [], stay: [number, number, number][] = [];
  for (let kind = 0; kind < KINDS; kind += 1) {
    const list = stems.filter((t) => t.kind === kind).sort((a, b) => a.rank - b.rank), m = new Float32Array(list.length * 16), v4 = new Float32Array(list.length * 4);
    list.forEach((t, i) => {
      const a = t.lot * 6.283, c = Math.cos(a), s = Math.sin(a), w = t.size * (kind === 2 ? 0.95 : 1), h = t.size * (kind === 0 ? 1.15 : kind === 2 ? 1.25 : 1) * (0.88 + 0.24 * ((t.lot * 37) % 1)), k = i * 16;
      m[k] = c * w; m[k + 2] = -s * w; m[k + 5] = h; m[k + 8] = s * w; m[k + 10] = c * w; m[k + 12] = t.x; m[k + 13] = t.z; m[k + 14] = -t.y; m[k + 15] = 1;
      const v = (t.lot * 53) % 1, blossom = kind === 3 && v > 0.92, col = blossom ? mix([206, 170, 168], [214, 190, 172], (t.lot * 17) % 1) : mix(mix(BASE[kind]!, [46, 78, 52], v * 0.45), [176, 170, 78], ((t.lot * 91) % 1) * 0.28);
      v4.set([col[0] / 255, col[1] / 255, col[2] / 255, t.rank], i * 4);
    });
    place.push(m); tint.push(v4); stay.push([list.length, list.filter((t) => t.rank <= 0.42).length, list.filter((t) => t.rank <= 0.13).length]);
  }
  return { place, tint, stay };
}

function shapes(lean: boolean): BufferGeometry[] {
  const seg = lean ? 5 : 7;
  const join = (parts: readonly (readonly [BufferGeometry, number])[]): BufferGeometry => {
    const pos: number[] = [], nor: number[] = [], part: number[] = [];
    for (const [g0, p] of parts) { const g = g0.index === null ? g0 : g0.toNonIndexed(); g.deleteAttribute('normal'); g.computeVertexNormals(); pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); for (let i = 0; i < g.getAttribute('position').count; i += 1) part.push(p); g.dispose(); g0.dispose(); }
    const out = new BufferGeometry(); out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); out.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1)); return out;
  };
  const trunk = (a: number, b: number, h: number) => [new CylinderGeometry(a, b, h, lean ? 3 : 5, 1, true).translate(0, h / 2, 0), 1] as const;
  const cone = (r: number, h: number, y: number) => [new ConeGeometry(r, h, seg, 1, true).translate(0, y, 0), 0] as const;
  const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1) => [new IcosahedronGeometry(r, lean ? 0 : 1).scale(sx, sy, sx).translate(x, y, z), 0] as const;
  return [
    join([trunk(0.04, 0.06, 0.25), cone(0.33, 0.44, 0.4), ...(lean ? [] : [cone(0.26, 0.4, 0.66)]), cone(lean ? 0.24 : 0.17, lean ? 0.6 : 0.36, lean ? 0.78 : 0.9)]),
    join([trunk(0.05, 0.07, 0.4), blob(lean ? 0.38 : 0.34, 0, 0.62, 0, 1, 0.85), ...(lean ? [] : [blob(0.22, 0.17, 0.82, -0.05), blob(0.2, -0.16, 0.76, 0.12)])]),
    join([trunk(0.04, 0.05, 0.25), blob(0.28, 0, 0.72, 0, 0.72, 1.9)]),
    join([trunk(0.05, 0.07, 0.42), blob(0.33, 0, 0.66, 0, 1.05, 0.78)]),
    join([blob(0.42, 0, 0.24, 0, 1.15, 0.75)])
  ];
}

export class Forest {
  private readonly shape: readonly BufferGeometry[][];
  private readonly mesh: (InstancedMesh | null)[] = Array<InstancedMesh | null>(KINDS * 2).fill(null);
  private had = '';
  count = 0;
  constructor(private readonly stage: Scene, private readonly mat: ShaderMaterial, private readonly phone: boolean) { this.shape = [phone ? [] : shapes(false), shapes(true)]; }
  show(blocks: readonly { readonly key: string; readonly block: Block; readonly near: boolean; /** 0: all of them, 1: fewer, 2: the fewest. */ readonly less: 0 | 1 | 2 }[]): void {
    const key = blocks.map((b) => `${b.near && !this.phone ? 3 : b.less}${b.key}`).join('|'); if (key === this.had) return; this.had = key; this.count = 0;
    for (let lod = this.phone ? 1 : 0; lod < 2; lod += 1) for (let kind = 0; kind < KINDS; kind += 1) {
      const list = blocks.filter((b) => this.phone || b.near === (lod === 0)); let n = 0; for (const b of list) n += b.block.stay[kind]![b.less];
      const slot = lod * KINDS + kind; let m = this.mesh[slot]!; this.count += n;
      if (n > 0 && (m === null || m.instanceMatrix.count < n)) {
        this.drop(slot); const room = Math.ceil(n * 1.4) + 40, g = this.shape[lod]![kind]!.clone(), tint = new InstancedBufferAttribute(new Float32Array(room * 4), 4); tint.setUsage(DynamicDrawUsage); g.setAttribute('aTint', tint);
        m = new InstancedMesh(g, this.mat, room); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; this.mesh[slot] = m; this.stage.add(m);
      }
      if (m === null) continue;
      m.count = n; m.visible = n > 0; if (n === 0) continue;
      const tint = m.geometry.getAttribute('aTint') as InstancedBufferAttribute; let at = 0;
      for (const b of list) { const k = b.block.stay[kind]![b.less]; (m.instanceMatrix.array as Float32Array).set(b.block.place[kind]!.subarray(0, k * 16), at * 16); (tint.array as Float32Array).set(b.block.tint[kind]!.subarray(0, k * 4), at * 4); at += k; }
      for (const [a, size] of [[m.instanceMatrix, 16], [tint, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * size); a.needsUpdate = true; }
    }
  }
  private drop(slot: number): void { const m = this.mesh[slot]; if (m === null || m === undefined) return; this.stage.remove(m); m.geometry.dispose(); m.dispose(); this.mesh[slot] = null; }
  dispose(): void { this.mesh.forEach((_, i) => this.drop(i)); this.shape.flat().forEach((g) => g.dispose()); }
}

/* -- Plain houses -------------------------------------------------------------------------------------------------------------- */

/** One body with a roof: walls (part 0) with their gables, two slopes (part 1); the ridge runs along z. */
function body(): { pos: Float32Array; nor: Float32Array; part: Float32Array } {
  const pos: number[] = [], nor: number[] = [], part: number[] = [];
  const tri = (a: readonly number[], b: readonly number[], c: readonly number[], n: readonly number[], p: number): void => { for (const v of [a, b, c]) { pos.push(...v); nor.push(...n); part.push(p); } };
  for (const s of [-0.5, 0.5]) {
    tri([s, 0, -0.5], [s, 0, 0.5], [s, 1, 0.5], [s * 2, 0, 0], 0); tri([s, 0, -0.5], [s, 1, 0.5], [s, 1, -0.5], [s * 2, 0, 0], 0);
    tri([-0.5, 0, s], [0.5, 0, s], [0.5, 1, s], [0, 0, s * 2], 0); tri([-0.5, 0, s], [0.5, 1, s], [-0.5, 1, s], [0, 0, s * 2], 0); tri([-0.5, 1, s], [0.5, 1, s], [0, 2, s], [0, 0, s * 2], 0);
    tri([s, 1, -0.5], [s, 1, 0.5], [0, 2, 0.5], [s * 2, 0, 0], 1); tri([s, 1, -0.5], [0, 2, 0.5], [0, 2, -0.5], [s * 2, 0, 0], 1);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), part: new Float32Array(part) };
}
const BODY = body();
export interface Roof { readonly at: readonly [number, number, number, number]; readonly size: readonly [number, number, number, number]; readonly wall: readonly number[]; readonly roof: readonly number[]; readonly lit: number; /** Nobody has built here yet: a hut of straw, seen only from afar. */ readonly faint: boolean }
/** The most important first: from afar only the first ones stand, larger. */
export function roofsOf(list: readonly Roof[]): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(), n = list.length; g.setAttribute('position', new BufferAttribute(BODY.pos, 3)); g.setAttribute('normal', new BufferAttribute(BODY.nor, 3)); g.setAttribute('aPart', new BufferAttribute(BODY.part, 1));
  const at = new Float32Array(n * 4), size = new Float32Array(n * 4), wall = new Float32Array(n * 4), roof = new Float32Array(n * 4), rank = new Float32Array(n * 2), most = Math.max(1, Math.sqrt(n / 2.6));
  list.forEach((r, i) => { at.set(r.at, i * 4); size.set(r.size, i * 4); wall.set([...r.wall.slice(0, 3), r.lit], i * 4); roof.set([...r.roof.slice(0, 3), r.faint ? 1 : 0], i * 4); rank.set([i / n, most], i * 2); });
  for (const [name, a, k] of [['iAt', at, 4], ['iSize', size, 4], ['iWall', wall, 4], ['iRoof', roof, 4], ['iRank', rank, 2]] as const) g.setAttribute(name, new InstancedBufferAttribute(a, k));
  g.instanceCount = n; return g;
}
