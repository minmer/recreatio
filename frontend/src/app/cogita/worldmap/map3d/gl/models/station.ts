/**
 * 2026-12-19 (map round 3, part B, §3) — THE STATION'S ABSTRACT MARKERS (lazy chunk); no human, animal or soldier figure anywhere:
 * <code>
 *   learner    a small gold diamond over the chosen tower and gold signal pulses travelling along the way to it (the choice role)
 *   helpers    small orbs on an orbit at the chosen tower's foot (one per helper): full = solid knowledge · half = dim · empty = a hollow
 *              structure-grey orb; the orbit a thin ring
 *   shield     an attack's shield (`m3Anim.shieldAt`): N ring segments round the tower; a right answer breaks one with a short burst of
 *              cyan shards, a wrong answer flickers one red and it re-forms, a hint amber (the tower kit turns the top ring solid)
 * </code>
 * All instanced: at most 6 draw calls plus one per distinct segment count of the shields shown.
 */

import { Group, IcosahedronGeometry, Matrix4, OctahedronGeometry, RingGeometry, TetrahedronGeometry, TorusGeometry, type Object3D } from 'three';
import type { HelperState, M3Roles, Rgb } from '../../m3Types';
import type { ShieldNow } from '../../m3Anim';
import { Inst, at, kitMaterial, merged, mixRgb, place, rgb01, type LightUniforms } from '../m3Kit';

export interface OrbDraw { readonly x: number; readonly y: number; readonly foot: number; readonly state: HelperState; readonly here: number }
export interface PulseDraw { readonly x: number; readonly y: number; readonly foot: number }
export interface ShieldDraw { readonly s: ShieldNow; readonly x: number; readonly y: number; readonly r: number; readonly foot: number; readonly h: number }

/** The shield ring's height on the tower (share of its height) and radius (tower radii). */
export const SHIELD_AT = 0.55;
export const SHIELD_R = 1.65;

export function createStation(parent: Object3D, U: LightUniforms) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const kit = () => kitMaterial(U);
  const marker = new Inst(group, merged([{ geo: new OctahedronGeometry(1, 0), at: at().makeScale(0.8, 1.3, 0.8), part: 2 }]), kit(), { aCol: 4 }, 4);
  const pulse = new Inst(group, merged([{ geo: new OctahedronGeometry(1, 0), part: 2 }]), kit(), { aCol: 4 }, 16);
  const orb = new Inst(group, merged([{ geo: new IcosahedronGeometry(1, 1), part: 0 }], true), kit(), { aCol: 4 }, 16);
  const orbitG = new RingGeometry(0.96, 1, 48, 1);
  orbitG.rotateX(-Math.PI / 2);
  const orbit = new Inst(group, merged([{ geo: orbitG, part: 0 }], true), kit(), { aCol: 4 }, 4);
  const shard = new Inst(group, merged([{ geo: new TetrahedronGeometry(1, 0), part: 2 }]), kit(), { aCol: 4 }, 32);
  /* One segment geometry per segment count (an arc of 0.8 × its share of the circle, lying flat). */
  const segs = new Map<number, Inst>();
  const segOf = (n: number): Inst => {
    let s = segs.get(n);
    if (s === undefined) {
      const g = new TorusGeometry(1, 0.055, 4, Math.max(6, Math.round(48 / n)), ((2 * Math.PI) / n) * 0.8);
      g.rotateX(Math.PI / 2);
      s = new Inst(group, merged([{ geo: g, part: 0 }], true), kit(), { aCol: 4 }, 8);
      segs.set(n, s);
    }
    return s;
  };
  const m = new Matrix4();

  return {
    group,
    /**
     * `chosen`: the chosen tower's top (the learner's diamond), `pulses` along the way, `orbs` round the chosen tower's foot (its centre
     * and orbit radius in `orbit`), the shields now; `t` seconds (the diamond bobs and the orbs turn only with full motion).
     */
    update(o: {
      readonly chosen: { readonly x: number; readonly y: number; readonly top: number } | null; readonly pulses: readonly PulseDraw[];
      readonly orbit: { readonly x: number; readonly y: number; readonly foot: number; readonly r: number } | null; readonly orbs: readonly OrbDraw[];
      readonly shields: readonly ShieldDraw[]; readonly R: M3Roles; readonly t: number; readonly moving: boolean;
    }): void {
      const { R } = o;
      marker.ensure(1); pulse.ensure(o.pulses.length); orb.ensure(o.orbs.length); orbit.ensure(1);
      let nm = 0, np = 0, no = 0, nr = 0, nsh = 0;
      if (o.chosen !== null) {
        const bob = o.moving ? Math.sin(o.t * 2.2) * 1.2 : 0;
        marker.setMatrix(0, place(m, o.chosen.x, o.chosen.y, o.chosen.top + 11 + bob, 3, 3, 3, o.moving ? o.t * 0.8 : Math.PI / 4));
        marker.set('aCol', 0, ...rgb01(R.choice), 1); nm = 1;
      }
      o.pulses.forEach((p, i) => { pulse.setMatrix(i, place(m, p.x, p.y, p.foot + 2.2, 1.7, 1.7, 1.7, Math.PI / 4)); pulse.set('aCol', i, ...rgb01(R.choice), 1); np = i + 1; });
      if (o.orbit !== null && o.orbs.length > 0) {
        orbit.setMatrix(0, place(m, o.orbit.x, o.orbit.y, o.orbit.foot + 0.5, o.orbit.r, 1, o.orbit.r));
        orbit.set('aCol', 0, ...rgb01(R.structure), 0.4); nr = 1;
      }
      o.orbs.forEach((b, i) => {
        const c: Rgb = b.state === 'full' ? R.knowledge : b.state === 'half' ? mixRgb(R.knowledge, R.ground, 0.5) : mixRgb(R.structure, R.ground, 0.2);
        const s = 2.1 * Math.max(0.05, b.here);
        orb.setMatrix(i, place(m, b.x, b.y, b.foot + 3, s, s, s));
        orb.set('aCol', i, ...rgb01(c), b.state === 'full' ? 0.85 : b.state === 'half' ? 0.4 : 0.05); no = i + 1;
      });
      /* Shields: the standing segments (flickering red / amber), and a short burst of shards from each fresh break. */
      const byN = new Map<number, ShieldDraw[]>();
      for (const d of o.shields) { const l = byN.get(d.s.segments) ?? []; l.push(d); byN.set(d.s.segments, l); }
      for (const [n, inst] of segs) if (!byN.has(n)) inst.commit(0);
      const bursts = o.shields.reduce((k, d) => k + d.s.bursts.length, 0);
      shard.ensure(bursts * 6);
      for (const [n, list] of byN) {
        const inst = segOf(n);
        inst.ensure(n * list.length);
        let k = 0;
        for (const d of list) {
          const Rr = d.r * SHIELD_R, y = d.foot + d.h * SHIELD_AT;
          d.s.seg.forEach((sg, i) => {
            const yaw = (i * 2 * Math.PI) / n;
            if (!sg.up) return;
            const c = sg.flick === 'wrong' ? mixRgb(R.knowledge, R.obstacle, Math.min(1, sg.k * 1.6)) : sg.flick === 'hint' ? mixRgb(R.knowledge, R.attention, Math.min(1, sg.k * 1.6)) : R.knowledge;
            inst.setMatrix(k, place(m, d.x, d.y, y, Rr, Rr, Rr, yaw));
            inst.set('aCol', k, ...rgb01(c), 0.75); k += 1;
          });
          for (const b of d.s.bursts) {
            const mid = ((b.i + 0.4) * 2 * Math.PI) / n;
            for (let j = 0; j < 6; j += 1) {
              const a = mid + (j - 2.5) * 0.12, out = Rr + b.u * 12, up = b.u * 5 * (j % 2 === 0 ? 1 : -0.4);
              const sx = d.x + Math.cos(a) * out, sy = d.y - Math.sin(a) * out, sc = 1.3 * (1 - b.u);
              shard.setMatrix(nsh, place(m, sx, sy, y + up, sc, sc, sc, a + j));
              shard.set('aCol', nsh, ...rgb01(R.knowledge), 1); nsh += 1;
            }
          }
        }
        inst.commit(k);
      }
      marker.commit(nm); pulse.commit(np); orb.commit(no); orbit.commit(nr); shard.commit(nsh);
    },
    dispose(): void { for (const p of [marker, pulse, orb, orbit, shard, ...segs.values()]) p.dispose(); parent.remove(group); }
  };
}

export type StationKit = ReturnType<typeof createStation>;
