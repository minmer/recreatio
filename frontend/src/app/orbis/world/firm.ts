/**
 * ORBIS — WHICH FINISHED VALUES HOLD. Heights and finished covers are stored with the layer that computed them, and they hold for exactly one
 * state of EVERY layer beneath it: a base two layers down that changed makes them just as old. So a layer notes all those states
 * (`WorldEntry.base.on`), and here they are compared. The layers beneath may be old themselves; who computed over them as they are is right.
 */

import type { WorldEntry } from '../content/content';
import type { LayerId } from '../core/types';
import type { OpenLayer } from './world';

/** What a layer over these ones notes when it has computed. */
export const statesOf = (lower: readonly OpenLayer[]): Readonly<Record<LayerId, number>> => Object.fromEntries(lower.map((l) => [l.id.toLowerCase(), l.world.state]));

/** The highest layer beneath that is another one than the one it computed with; `null`: none. */
export function changedBelow(world: WorldEntry, lower: readonly OpenLayer[]): LayerId | null {
  const on = world.base?.on ?? {};
  for (let i = lower.length - 1; i >= 0; i -= 1) if (on[lower[i]!.id.toLowerCase()] !== lower[i]!.world.state) return lower[i]!.id;
  return null;
}

/**
 * So many layers, from the base up, have values that hold together: up to the highest one that computed over the present state of all beneath
 * it. A layer without anything in it has no values of its own. 0: not even the lowest one, because its base is missing.
 */
export function firmOf(layers: readonly OpenLayer[]): number {
  let firm = 0;
  layers.forEach((layer, i) => {
    const { base } = layer.world;
    const holds = i === 0 ? base === undefined : (base !== undefined && changedBelow(layer.world, layers.slice(0, i)) === null) || (layer.regions.length === 0 && firm === i);
    if (holds) firm = i + 1;
  });
  return firm;
}
