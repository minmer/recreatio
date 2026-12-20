/**
 * Owner 2026-12-20 — THE HELPERS' WALL (`m3Wall.ts` says what it means): stone bricks, one instanced box.
 * <code>
 *   createWall(parent, U) → { update(sections, foot, pal), dispose() }      foot: the ground's height under a point
 * </code>
 */

import { BoxGeometry, Group, Matrix4, type Object3D } from 'three';
import type { M3Palette, Rgb } from '../../m3Types';
import { bricksOf, COURSE_H, type WallSection } from '../../m3Wall';
import { Inst, at, kitMaterial, merged, mixRgb, place, rgb01, type LightUniforms } from '../m3Kit';

const STONE: Rgb = [214, 198, 168], STONE_DARK: Rgb = [132, 122, 106];

export function createWall(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const brick = new Inst(group, merged([{ geo: new BoxGeometry(1, 1, 1), at: at().makeTranslation(0, 0.5, 0), part: 0 }]), kitMaterial(U), { aCol: 4 }, 64);
  const m = new Matrix4();
  return {
    group,
    update(list: readonly { readonly wall: WallSection; readonly built: number; readonly height: number }[], foot: (x: number, y: number) => number, pal: M3Palette): void {
      const rows = list.map((l) => ({ l, b: bricksOf(l.wall, l.built) }));
      brick.ensure(rows.reduce((s, r) => s + r.b.length, 0));
      const stone = pal.dark ? STONE_DARK : STONE;
      let n = 0;
      for (const { l, b } of rows) b.forEach((q, i) => {
        const h = COURSE_H * l.height, sink = q.course === 0 ? 2.5 : 0;
        brick.setMatrix(n, place(m, q.x, q.y, foot(q.x, q.y) - sink + q.course * h, q.len, (h - 0.5) * q.up + sink, l.wall.thick, q.yaw));
        /* Every brick a slightly different stone; the upper course lighter. */
        brick.set('aCol', n, ...rgb01(mixRgb(stone, pal.floor, 0.06 + 0.07 * ((i * 7) % 4) - 0.05 * q.course)), 0);
        n += 1;
      });
      brick.commit(n);
    },
    dispose(): void { brick.dispose(); parent.remove(group); }
  };
}
