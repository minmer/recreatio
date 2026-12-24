/**
 * 2026-12-18 (r7, Part F) — TREES (placeholder geometry). Interface for whoever refines it:
 * <code>
 *   createTrees(parent, U, tier) → { update(list, share, pal), dispose() }
 *   one TreeDraw per tree: ground point, foot height, size (the island's tree size, ~9–15)
 *   three instanced variants (a fir, a round broadleaf, a poplar), chosen per tree by a hash of its place; crowns jitter in brightness;
 *   they sway in the vertex shader with uTime (only while frames render: idle = no frames)
 *   `share` (0–1) shows every k-th tree first (the LOD: fewer trees far away)
 * </code>
 * Triangles (phone/desktop): fir 28, broadleaf 30/50, poplar 30. Draw calls: 3. Never where a tower, fortress or building stands (`m3Model.treesOf`).
 *
 * 2026-12-24 (guardians order §6, the mood): a grove keeps to one kind (a coarse hash of its place picks it; one tree in four is
 * another kind), its trees differ a little in size and crown; every tree casts a long soft shadow away from the low sun (one more
 * instanced draw call, 2 triangles a tree — the 600-tower budget holds, the same blobs as the towers' — `m3Ground.createBlobs`). All from the place: never random.
 */

import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Matrix4, type Object3D } from 'three';
import { createBlobs, type BlobDraw, type HeightUniforms } from '../m3Ground';
import type { M3Palette, M3Tier } from '../../m3Types';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, shadowOf, shadowTone, type LightUniforms } from '../m3Kit';

export interface TreeDraw { readonly x: number; readonly y: number; readonly foot: number; readonly size: number }

const hash = (x: number, y: number): number => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

/** The size of a grove's cell (ground units): trees closer than this mostly share their kind. */
const GROVE = 64;

export function createTrees(parent: Object3D, U: LightUniforms, tier: M3Tier, hU?: HeightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const seg = tier === 'phone' ? 6 : 7;
  /* Unit trees: about 1 high (sizes scale them), the crown is the instance's colour, the trunk the trunk role. */
  const trunk = (r0: number, r1: number, h: number) => ({ geo: new CylinderGeometry(r0, r1, h, 5, 1, true), at: at().makeTranslation(0, h / 2, 0), part: 1 as const, role: ROLE.trunk });
  const tier2 = (r: number, h: number, y: number) => ({ geo: new ConeGeometry(r, h, seg, 1, true), at: at().makeTranslation(0, y, 0), part: 0 as const });
  const fir = merged([trunk(0.05, 0.07, 0.25), tier2(0.36, 0.42, 0.4), tier2(0.28, 0.38, 0.65), tier2(0.19, 0.34, 0.88)]);
  const round = merged([
    trunk(0.05, 0.07, 0.35),
    { geo: new IcosahedronGeometry(0.36, 0), at: at().makeScale(1, 0.85, 1).premultiply(at().makeTranslation(0, 0.6, 0)), part: 0 },
    ...(tier === 'phone' ? [] : [{ geo: new IcosahedronGeometry(0.22, 0), at: at().makeTranslation(0.14, 0.92, -0.05), part: 0 as const }])
  ]);
  const poplar = merged([
    trunk(0.04, 0.06, 0.25),
    { geo: new IcosahedronGeometry(0.3, 0), at: at().makeScale(0.75, 2.0, 0.75).premultiply(at().makeTranslation(0, 0.72, 0)), part: 0 }
  ]);
  const kinds = [fir, round, poplar].map((g) => new Inst(group, g, kitMaterial(U, { sway: true, jitter: true }), { aCol: 4 }, 256));
  const shades = hU !== undefined ? createBlobs(group, U, hU, 1) : null;
  const shadeList: BlobDraw[] = [];
  const m = new Matrix4();
  let palKey = '';
  let listKey: readonly TreeDraw[] | null = null;
  let lastShare = -1;

  return {
    group,
    update(list: readonly TreeDraw[], share: number, pal: M3Palette, force = false): void {
      const recol = pal.key !== palKey;
      if (recol) { palKey = pal.key; const roles = rolesOf(pal); for (const g of [fir, round, poplar]) recolour(g, roles); }
      if (!force && !recol && list === listKey && Math.abs(share - lastShare) < 0.02) return;
      listKey = list; lastShare = share;
      const crowns = [mixRgb(pal.tree, pal.treeShade, 0.35), pal.tree, mixRgb(pal.tree, pal.treeLight, 0.3)];
      const n = [0, 0, 0];
      const sun = shadowOf(pal), tone = shadowTone(pal);
      shadeList.length = 0;
      for (const k of kinds) k.ensure(list.length);
      for (const t of list) {
        const r = hash(t.x, t.y);
        /* Every k-th first: a stable order by a second hash. */
        if (hash(t.y + 3.1, t.x - 7.7) > share) continue;
        /* The grove's kind (a hash of its cell); one tree in four another kind. */
        const g = hash(Math.floor(t.x / GROVE) + 0.37, Math.floor(t.y / GROVE) - 0.61);
        const pick = r < 0.75 ? g : hash(t.x - 1.3, t.y + 2.9);
        const v = pick < 0.42 ? 0 : pick < 0.8 ? 1 : 2;
        /* Small differences: size ±10 %, height ±12 %, the crown a little lighter or darker. */
        const s = t.size * (v === 2 ? 2.1 : 1.85) * (0.9 + 0.2 * hash(t.x + 5.3, t.y - 1.7));
        const tall = s * (0.88 + 0.24 * hash(t.y - 4.1, t.x + 8.3));
        kinds[v]!.setMatrix(n[v]!, place(m, t.x, t.y, t.foot - 0.3, s, tall, s, r * 6.28));
        const lift = hash(t.x * 0.7 + 9.1, t.y * 0.7 - 2.3) - 0.5;
        kinds[v]!.set('aCol', n[v]!, ...rgb01(mixRgb(crowns[v]!, lift > 0 ? pal.treeLight : pal.treeShade, Math.abs(lift) * 0.3)), 0);
        n[v]! += 1;
        if (shades !== null) {
          const h = tall * (v === 2 ? 1.25 : 0.95);
          shadeList.push({ x: t.x, y: t.y, foot: t.foot, r: s * (v === 2 ? 0.24 : 0.34), colour: tone, a: 0.34, halo: false, long: h * sun.perH * 0.9 });
        }
      }
      kinds.forEach((k, i) => k.commit(n[i]!));
      shades?.update(shadeList, sun);
    },
    count(): number { return kinds.reduce((s, k) => s + k.mesh.count, 0); },
    dispose(): void { for (const k of kinds) k.dispose(); shades?.dispose(); parent.remove(group); }
  };
}

export type TreeKit = ReturnType<typeof createTrees>;
