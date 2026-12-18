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
 */

import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Matrix4, type Object3D } from 'three';
import type { M3Palette, M3Tier } from '../../m3Types';
import { Inst, ROLE, at, kitMaterial, merged, mixRgb, place, recolour, rgb01, rolesOf, type LightUniforms } from '../m3Kit';

export interface TreeDraw { readonly x: number; readonly y: number; readonly foot: number; readonly size: number }

const hash = (x: number, y: number): number => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

export function createTrees(parent: Object3D, U: LightUniforms, tier: M3Tier) {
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
      for (const k of kinds) k.ensure(list.length);
      list.forEach((t, i) => {
        const r = hash(t.x, t.y);
        /* Every k-th first: a stable order by a second hash. */
        if (hash(t.y + 3.1, t.x - 7.7) > share) return;
        const v = r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
        const s = t.size * (v === 2 ? 2.1 : 1.85);
        kinds[v]!.setMatrix(n[v]!, place(m, t.x, t.y, t.foot - 0.3, s, s * (0.9 + 0.25 * hash(i, r)), s, r * 6.28));
        kinds[v]!.set('aCol', n[v]!, ...rgb01(crowns[v]!), 0);
        n[v]! += 1;
      });
      kinds.forEach((k, i) => k.commit(n[i]!));
    },
    count(): number { return kinds.reduce((s, k) => s + k.mesh.count, 0); },
    dispose(): void { for (const k of kinds) k.dispose(); parent.remove(group); }
  };
}

export type TreeKit = ReturnType<typeof createTrees>;
