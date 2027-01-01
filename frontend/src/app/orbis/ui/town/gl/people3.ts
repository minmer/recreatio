/**
 * ORBIS TOWN — WHO IS ON THE WAY, DRAWN (three.js): a few round forms for each resident, as in the earlier world, and carts with a horse. Where they are
 * comes from `life`.
 */

import { BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh as Body, type Scene, type ShaderMaterial } from 'three';

import type { Stand } from '../life';
import { beam, box, CLOTH, MAT, Mesh, Spot } from './build';

const FORMS = 5;

export class People {
  private readonly many: InstancedMesh; private readonly tint: InstancedBufferAttribute; private readonly carts: Body[] = []; private readonly m = new Matrix4();
  constructor(private readonly stage: Scene, mat: ShaderMaterial, private readonly wood: ShaderMaterial, private readonly most: number, phone: boolean) {
    const ball = new IcosahedronGeometry(1, phone ? 1 : 2); ball.setAttribute('aPart', new BufferAttribute(new Float32Array(ball.getAttribute('position').count), 1));
    this.many = new InstancedMesh(ball, mat, most * FORMS); this.tint = new InstancedBufferAttribute(new Float32Array(most * FORMS * 4), 4);
    ball.setAttribute('aTint', this.tint); this.many.frustumCulled = false; this.many.count = 0; stage.add(this.many);
  }
  private cart(n: number): Body {
    let c = this.carts[n];
    if (c === undefined) { const m = new Mesh(); cartOf(m, n); c = new Body(m.geometry(), this.wood); c.matrixAutoUpdate = false; c.frustumCulled = false; this.carts.push(c); this.stage.add(c); }
    return c;
  }
  draw(list: readonly Stand[], height: (x: number, y: number) => number): void {
    const { many: people, tint: peopleTint, m: M } = this; let n = 0, c = 0;
    for (const s of list) {
      const z = height(s.x, s.y);
      if (s.walk.tower === null) { const b = this.cart(c); c += 1; b.visible = true; b.matrix.set(-s.dy, 0, s.dx, s.x, 0, 1, 0, z, -s.dx, 0, -s.dy, -s.y, 0, 0, 0, 1); b.matrixWorldNeedsUpdate = true; continue; }
      if (n + FORMS > this.most * FORMS) break;
      const a = s.gone < 0 ? 0 : Math.sin(s.gone * 7), H = 6.4 + 1.4 * s.walk.lot, bob = s.gone < 0 ? 0 : Math.abs(Math.cos(s.gone * 7)) * 0.02, coat = CLOTH[Math.floor(s.walk.lot * 8)]!.map((v) => Math.min(1, v * 1.15 + 0.06));
      const put = (h: number, rx: number, ry: number, rz: number, side: number, ahead: number, col: readonly number[]): void => {
        const x = s.x + (s.dy * side + s.dx * ahead) * H, y = s.y + (-s.dx * side + s.dy * ahead) * H;
        people.setMatrixAt(n, M.set(s.dy * rx * H, 0, s.dx * rz * H, x, 0, ry * H, 0, z + h * H, s.dx * rx * H, 0, -s.dy * rz * H, -y, 0, 0, 0, 1)); peopleTint.setXYZW(n, col[0]!, col[1]!, col[2]!, 0); n += 1;
      };
      put(0.1 + Math.max(0, a) * 0.06, 0.11, 0.09, 0.15, -0.11, a * 0.14, [0.27, 0.2, 0.16]); put(0.1 + Math.max(0, -a) * 0.06, 0.11, 0.09, 0.15, 0.11, -a * 0.14, [0.27, 0.2, 0.16]);
      put(0.43 + bob, 0.19, 0.3, 0.16, 0, 0, coat); put(0.82 + bob, 0.14, 0.15, 0.14, 0, 0.02, [0.96, 0.8, 0.66]); put(0.92 + bob, s.walk.lot > 0.6 ? 0.2 : 0.135, 0.06, s.walk.lot > 0.6 ? 0.2 : 0.135, 0, -0.02, s.walk.lot > 0.6 ? [0.86, 0.72, 0.42] : [0.5, 0.32, 0.18]);
    }
    for (let i = c; i < this.carts.length; i += 1) this.carts[i]!.visible = false;
    people.count = n; people.visible = n > 0; people.instanceMatrix.needsUpdate = true; peopleTint.needsUpdate = true;
  }
  dispose(): void { for (const b of [this.many, ...this.carts]) { this.stage.remove(b); b.geometry.dispose(); } this.many.dispose(); }
}

/** A cart with a horse, along z. */
function cartOf(m: Mesh, n: number): void {
  const s = new Spot(0, 0, 0, 0, -1), wood = [0.5, 0.36, 0.22] as const, coat = ([[0.42, 0.28, 0.18], [0.6, 0.48, 0.34], [0.3, 0.24, 0.22]] as const)[n % 3]!;
  box(m, s, -2, 2, -5, 2.5, 1.9, 3.1, wood, MAT.boards); for (const a of [-2.3, 2.3]) for (const b of [-3.6, 1.2]) { const w = s.at(a, b, 1.5).side(); for (let i = 0; i < 8; i += 1) { const C = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7], S = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7], j = (i + 1) % 8; m.tri(w.p(0, 0, 0), w.p(C[i]! * 1.5, 0, S[i]! * 1.5), w.p(C[j]! * 1.5, 0, S[j]! * 1.5), [0.34, 0.25, 0.17]); } }
  const c = CLOTH[(n * 3 + 1) % 8]!; for (const [b0, b1] of [[-4.6, -2.2], [-2, 0]] as const) box(m, s, -1.5, 1.5, b0, b1, 3.1, 4.6, n % 2 === 0 ? [0.82, 0.72, 0.5] : c);
  box(m, s, -0.95, 0.95, 4.4, 8.4, 2.6, 4.7, coat); for (const a of [-0.6, 0.6]) for (const b of [4.8, 8]) beam(m, s, [a, b, 0], [a, b, 2.8], 0.28, coat);
  beam(m, s, [0, 8.2, 4.4], [0, 9.6, 6.4], 0.5, coat); beam(m, s, [0, 9.4, 6.4], [0, 11, 5.8], 0.42, coat); for (const a of [-1.3, 1.3]) beam(m, s, [a, 2.4, 2.6], [a, 7, 3.2], 0.15, wood);
}
