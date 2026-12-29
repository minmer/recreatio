/** ORBIS — THE AUTHOR'S SIDE WITHOUT THE SCREEN: names, what needs attention, the search, what lies on what. */

import { layerOf } from '../../core/ids';
import type { LayerId, RegionId, TowerId } from '../../core/types';
import type { Stack } from '../../store/openStack';
import type { Layer } from '../../store/layer';
import type { Problem, World } from '../../world/world';
import { wordsOf } from '../wordsOf';

export const towerName = (world: World, id: string, language: string): string => {
  const tower = world.towers.get(id as TowerId);
  return tower === undefined ? '' : wordsOf(tower.title, language, world.language) || tower.name;
};
export const regionName = (world: World, id: string, language: string): string => {
  const region = world.regions.get(id as RegionId);
  return region === undefined ? '' : wordsOf(region.title, language, world.language) || region.name;
};

/** What the author of the opened layer has to see; consequences of another problem are left out. */
export const attention = (world: World): Problem[] => world.problems.filter((p) => p.layer === world.id && p.follows !== true);

/** The thing of this layer a problem is about, by name; empty where nothing has one. */
export function problemAt(world: World, p: Problem, language: string): string {
  if (p.of === 'tower') return towerName(world, p.at, language);
  if (p.of === 'region') return regionName(world, p.at, language);
  if (p.of === 'question') return towerName(world, p.at.split('?')[0]!, language);
  return '';
}
/** The tower a problem leads to, if it is still there. */
export function problemTower(world: World, p: Problem): TowerId | null {
  const id = (p.of === 'question' ? p.at.split('?')[0]! : p.of === 'tower' ? p.at : '') as TowerId;
  return world.towers.has(id) ? id : null;
}

export const baseChanged = (world: World): boolean => attention(world).some((p) => p.code === 'base-changed');

/** Towers of a lower layer to which this layer adds something: what to look at after the base changed. */
export function addedTo(stack: Stack, world: World): TowerId[] {
  const out = new Set<TowerId>();
  for (const rows of stack.top.skeleton.values()) for (const row of rows) if (layerOf(row.id) !== world.id && world.towers.has(row.id)) out.add(row.id);
  return [...out];
}

export interface Found { readonly kind: 'region' | 'tower'; readonly id: string; readonly label: string; readonly under: string; readonly own: boolean }

const plain = (text: string): string => text.toLocaleLowerCase('pl').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l'); // i18n-ignore: search folding

/** Regions and towers, every typed word somewhere in title or name; without a query the regions first, then the towers. */
export function search(world: World, query: string, language: string, limit = 100): { readonly found: readonly Found[]; readonly all: number } {
  const wanted = plain(query).split(/\s+/).filter((w) => w !== '');
  const out: Found[] = [];
  let all = 0;
  const put = (one: Found, name: string) => {
    const text = plain(`${one.label} ${name}`);
    if (!wanted.every((w) => text.includes(w))) return;
    all += 1;
    if (out.length < limit) out.push(one);
  };
  for (const r of world.regions.values()) put({ kind: 'region', id: r.id, label: regionName(world, r.id, language), under: r.parent === null ? '' : regionName(world, r.parent, language), own: r.layer === world.id }, r.name);
  for (const t of world.towers.values()) put({ kind: 'tower', id: t.id, label: towerName(world, t.id, language), under: regionName(world, t.region, language), own: t.layer === world.id }, t.name);
  return { found: out, all };
}

/** Which of these layers lie on `id`, directly or further up. */
export function lyingOn(layers: readonly Layer[], id: LayerId): Layer[] {
  const by = new Map(layers.map((l) => [l.library.toLowerCase(), l]));
  const under = (layer: Layer): boolean => {
    const seen = new Set<string>();
    for (let at = layer.world.data.base?.library; at !== undefined && !seen.has(at.toLowerCase()); at = by.get(at.toLowerCase())?.world.data.base?.library) {
      if (at.toLowerCase() === id.toLowerCase()) return true;
      seen.add(at.toLowerCase());
    }
    return false;
  };
  return layers.filter((l) => l.library.toLowerCase() !== id.toLowerCase() && under(l));
}
