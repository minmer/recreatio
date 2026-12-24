/**
 * 2026-12-19 (map round 3, part B, §3) — THE STATION'S ABSTRACT MARKERS (lazy chunk); no human, animal or soldier figure anywhere:
 * <code>
 *   learner    a small gold diamond over the chosen tower and gold signal pulses travelling along the way to it (the choice role)
 *   helpers    small orbs on an orbit at the chosen tower's foot (one per helper): full = solid knowledge · half = dim · empty = a hollow
 *              structure-grey orb; the orbit a thin ring
 * </code>
 * All instanced: at most 4 draw calls. 2026-12-24 (GUARDIANS-ORDER §1): the attack's shields and their shard bursts are gone.
 */

import { Group, IcosahedronGeometry, Matrix4, OctahedronGeometry, RingGeometry, type Object3D } from 'three';
import type { HelperState, M3Roles, Rgb } from '../../m3Types';
import { Inst, at, kitMaterial, merged, mixRgb, place, rgb01, type LightUniforms } from '../m3Kit';

export interface OrbDraw { readonly x: number; readonly y: number; readonly foot: number; readonly state: HelperState; readonly here: number }
export interface PulseDraw { readonly x: number; readonly y: number; readonly foot: number }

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
  const m = new Matrix4();

  return {
    group,
    /**
     * `chosen`: the chosen tower's top (the learner's diamond), `pulses` along the way, `orbs` round the chosen tower's foot (its centre
     * and orbit radius in `orbit`); `t` seconds (the diamond bobs and the orbs turn only with full motion).
     */
    update(o: {
      readonly chosen: { readonly x: number; readonly y: number; readonly top: number } | null; readonly pulses: readonly PulseDraw[];
      readonly orbit: { readonly x: number; readonly y: number; readonly foot: number; readonly r: number } | null; readonly orbs: readonly OrbDraw[];
      readonly R: M3Roles; readonly t: number; readonly moving: boolean;
    }): void {
      const { R } = o;
      marker.ensure(1); pulse.ensure(o.pulses.length); orb.ensure(o.orbs.length); orbit.ensure(1);
      let nm = 0, np = 0, no = 0, nr = 0;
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
      marker.commit(nm); pulse.commit(np); orb.commit(no); orbit.commit(nr);
    },
    dispose(): void { for (const p of [marker, pulse, orb, orbit]) p.dispose(); parent.remove(group); }
  };
}

export type StationKit = ReturnType<typeof createStation>;
