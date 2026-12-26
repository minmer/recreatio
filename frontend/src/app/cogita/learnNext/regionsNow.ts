/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D4, §D5) — THE REGIONS OF A WORLD AS A LIST: which fade, and what is known in each. Read from the
 * same model as the map (`nextOfBase.ts`); the limits are the model's (100 % firm, 10 % known: `model/evidence.ts`), none of its own. Pure.
 */

import { fadingIn, type Held } from '../worldmap/model';
import type { BaseNext } from './nextOfBase';

/** The regions made of towers, in the order of the world (a world without regions: the world itself). */
export function leafRegions({ model }: BaseNext): readonly string[] {
  const out: string[] = [];
  const walk = (key: string): void => {
    const r = model.regions.get(key);
    if (r === undefined) return;
    if (r.children.length === 0) { if (r.towers.length > 0) out.push(key); return; }
    for (const k of r.children) walk(k);
  };
  walk(model.root);
  return out;
}

export interface FadingRegion { readonly key: string; readonly towers: readonly string[] }

/** Where a short round is due: most towers first, then the deeper region, then the order of the world — the first is the one the next step offers. */
export function fadingRegions(next: BaseNext): readonly FadingRegion[] {
  const { model, state } = next;
  const level = (key: string): number => model.regions.get(key)?.level ?? 0;
  return leafRegions(next).map((key) => ({ key, towers: fadingIn(model, state, key) })).filter((r) => r.towers.length > 0)
    .sort((a, b) => b.towers.length - a.towers.length || level(b.key) - level(a.key));
}

export interface KnownRegion { readonly key: string; readonly firm: number; readonly due: number; readonly unknown: number }

/** What is known in each region: its question groups, each counted once (the same three numbers as the circle at a tower). */
export function knownRegions(next: BaseNext): readonly KnownRegion[] {
  const { model, state } = next;
  return leafRegions(next).flatMap((key) => {
    const groups = new Map<string, Held | null>();
    for (const id of model.regions.get(key)!.towers) {
      const held = state.towers.get(id)?.held;
      model.towers.get(id)?.groups.forEach((g, i) => { if (!groups.has(g)) groups.set(g, held?.[i] ?? null); });
    }
    if (groups.size === 0) return [];
    let firm = 0, known = 0;
    for (const h of groups.values()) {
      if (h === null) continue;
      if (h.firmUntil > state.now) firm += 1;
      if (h.knownUntil > state.now) known += 1;
    }
    return [{ key, firm, due: known - firm, unknown: groups.size - known }];
  });
}
