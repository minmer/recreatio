/**
 * ORBIS STORE — THE PLACES OF THE HOUSES in the town view: read from the layer that keeps them, kept in the opened one. What stands in the files is
 * understood by `ui/town/kept.ts`; here they are text. Saved like a new name (`keepTown`): no import, and nothing anybody has learned is concerned.
 */

import type { TownHead } from '../content/content';
import { readFile } from './files';
import type { Layer } from './layer';
import { keepTown } from './save';
import type { Stack } from './openStack';

export interface TownPlaces {
  /** What holds here (the highest layer that keeps places); `null`: none. */
  readonly head: TownHead | null;
  /** The opened layer keeps them itself; else they come from a world beneath it. */
  readonly mine: boolean;
  /** There was another arrangement before. */
  readonly back: boolean;
  /** The files with them; `null`: not to be read now. */
  read(head: TownHead): Promise<readonly unknown[] | null>;
  /** Only for whoever may change the opened layer. The answer: `null`, or why not. */
  readonly keep?: (next: TownNext) => Promise<string | null>;
}
export type TownNext = Parameters<typeof keepTown>[1];

export class TownStore implements TownPlaces {
  private top: Layer;
  /** The opened layer as it is after keeping. */
  get layer(): Layer { return this.top; }
  constructor(private readonly stack: Stack) { this.top = stack.top; }
  private from(): Layer | null { return this.top.world.data.town !== undefined ? this.top : [...this.stack.layers].reverse().find((l) => l !== this.stack.top && l.world.data.town !== undefined) ?? null; }
  get head(): TownHead | null { return this.from()?.world.data.town ?? null; }
  get mine(): boolean { return this.top.world.data.town !== undefined; }
  get back(): boolean { return this.top.world.data.town?.was !== undefined; }
  async read(head: TownHead): Promise<readonly unknown[] | null> {
    const layer = this.from(); if (layer === null) return null;
    const got = await Promise.all(head.parts.map((ref) => readFile(layer.access, ref, layer.world.epoch)));
    try { return got.map((one) => { if ('fault' in one) throw new Error(one.fault.code); return JSON.parse(one.text) as unknown; }); } catch { return null; }
  }
  readonly keep = async (next: TownNext): Promise<string | null> => {
    const saved = await keepTown(this.top, next);
    if (!saved.ok) return saved.message;
    this.top = saved.layer; return null;
  };
}
