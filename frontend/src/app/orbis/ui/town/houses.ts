/**
 * ORBIS TOWN — WHICH HOUSE A TOWER IS AND HOW IT STANDS (pure). The kind is chance by its id, always the same, and only
 * leans a little to what the world knows of the tower (documentation/orbis/TOWN.md). The state comes only from what the session says of it.
 */

import { GONE, WARN } from '../../core/types';
import type { TowerLook } from '../../run/session';
import { chance, more } from '../../place/shapes';

/* -- Kinds ------------------------------------------------------------------------------------------------------------- */

export const KINDS = ['inn', 'guild', 'trade', 'store', 'scriptorium', 'round', 'observatory', 'workshop', 'bakery', 'shop', 'dwelling', 'mill', 'garden'] as const;
export type Kind = (typeof KINDS)[number];
export type Skin = 'timber' | 'brick' | 'plaster' | 'boards';
export type Roof = 'street' | 'along' | 'hip' | 'steps' | 'cone' | 'dome';

export interface HouseFacts {
  readonly id: string;
  /** What its entrances need, and from how many other regions. */
  readonly needs: number; readonly abroad: number;
  /** How many towers build on it. */
  readonly above: number;
  readonly groups: number; readonly height: number; readonly minutes: number;
  /** How far from the market, 0 to 1. */
  readonly out: number;
}

/** How common each kind is where nothing speaks for another. */
const COMMON: Readonly<Record<Kind, number>> = { inn: 1.5, guild: 0.8, trade: 1.2, store: 1.5, scriptorium: 0.8, round: 0.5, observatory: 0.4, workshop: 3, bakery: 2, shop: 4, dwelling: 5, mill: 0.8, garden: 1.2 };
/**
 * Chance by the id, and what is known of the tower only makes a kind more or less likely (owner, 2027-01-01: no house may tell at once what its questions are
 * like; whoever has walked here for a long time may begin to feel it). Once the place is kept, the kind is kept with it.
 */
export function kindOf(f: HouseFacts): Kind {
  const w = { ...COMMON }, free = f.above === 0;
  if (f.needs === 0) w.inn *= 4;
  if (f.above >= 5) w.guild *= 5;
  if (f.abroad >= 1) w.trade *= 3;
  if (f.groups >= 7) w.scriptorium *= 4;
  if (f.needs >= 4) w.store *= 3;
  if (f.minutes >= 8) w.workshop *= 2;
  if (free && f.height >= 4) { w.observatory *= 4; w.round *= 3; } else if (f.height < 3) w.observatory *= 0.3;
  /* What needs room stands further out. */
  if (free && f.out > 0.6) { w.mill *= 4; w.garden *= 2.5; } else if (f.out < 0.3) { w.mill = 0; w.garden *= 0.15; }
  let at = more(chance(f.id), 0) * KINDS.reduce((a, k) => a + w[k], 0);
  for (const k of KINDS) { at -= w[k]; if (at < 0) return k; }
  return 'dwelling';
}

/** Storeys: more for a higher tower, gently, so that nobody's house stands in the dark of another. */
export const storeysOf = (height: number, kind: Kind): number =>
  Math.max(kind === 'guild' || kind === 'trade' || kind === 'store' || kind === 'scriptorium' ? 2 : 1, Math.min(4, 1 + Math.floor(Math.sqrt(Math.max(0, height) * 1.15)))) - (kind === 'garden' || kind === 'mill' ? 1 : 0);

export interface Look {
  readonly kind: Kind; readonly skin: Skin; readonly roof: Roof; readonly storeys: number;
  /** Numbers of colours in the tables of `gl/build.ts`. */
  readonly wall: number; readonly tiles: number; readonly cloth: number;
  /** Small differences, each 0 to 1. */
  readonly lot: readonly number[];
}

const SKINS: Readonly<Record<Kind, readonly Skin[]>> = {
  inn: ['timber', 'timber', 'plaster'], guild: ['brick'], trade: ['brick', 'brick', 'plaster'], store: ['brick', 'boards', 'brick'], scriptorium: ['plaster', 'brick'], round: ['brick', 'plaster'],
  observatory: ['plaster', 'brick'], workshop: ['boards', 'timber'], bakery: ['plaster', 'timber'], shop: ['timber', 'plaster', 'brick'], dwelling: ['timber', 'plaster', 'timber', 'brick'], mill: ['boards', 'plaster'], garden: ['boards', 'plaster']
};
const ROOFS: Readonly<Record<Kind, readonly Roof[]>> = {
  inn: ['along', 'hip'], guild: ['steps'], trade: ['steps', 'street'], store: ['street'], scriptorium: ['along'], round: ['cone'], observatory: ['dome'], workshop: ['along', 'street'],
  bakery: ['street', 'along'], shop: ['street', 'street', 'along'], dwelling: ['street', 'along', 'hip'], mill: ['cone'], garden: ['along', 'hip']
};

/** `kept`: the kind it has had since its place is kept. */
export function lookOf(f: HouseFacts, kept?: Kind): Look {
  const kind = kept ?? kindOf(f), c = chance(f.id), pick = <X,>(l: readonly X[], k: number): X => l[Math.floor(more(c, k) * l.length)]!;
  return { kind, skin: pick(SKINS[kind], 1), roof: pick(ROOFS[kind], 2), storeys: Math.max(1, storeysOf(f.height, kind)), wall: Math.floor(more(c, 3) * 6), tiles: Math.floor(more(c, 4) * 6), cloth: Math.floor(more(c, 5) * 8), lot: [6, 7, 8, 9, 10, 11].map((k) => more(c, k)) };
}

/* -- States -------------------------------------------------------------------------------------------------------------- */

/** meadow: something is missing · land: one can build · begun: a scaffold · won · quiet: to be repeated · shut: fallen. */
export type Stage = 'meadow' | 'land' | 'begun' | 'won' | 'quiet' | 'shut';
/** dark: unknown or forgotten · matt: fading · bright: sure. */
export type Pane = 0 | 1 | 2;
export interface HouseState { readonly stage: Stage; /** 0 to 1: how far up the walls stand. */ readonly built: number; readonly panes: readonly Pane[] }

export const paneOf = (known: number | null): Pane => (known === null || known < GONE ? 0 : known < WARN ? 1 : 2);

export function stateOf(look: TowerLook, free: boolean, groups: readonly (number | null)[]): HouseState {
  const panes = groups.map(paneOf), lit = panes.filter((p) => p > 0).length, built = panes.length === 0 ? 0 : lit / panes.length;
  if (look.level >= 1) return { stage: look.care === 0 ? 'won' : 'quiet', built: 1, panes };
  if (look.level === -1) return { stage: 'shut', built: 1, panes };
  if (lit > 0) return { stage: 'begun', built, panes };
  return { stage: free ? 'land' : 'meadow', built: 0, panes };
}

export interface Pretended { readonly id: string; readonly needs: readonly string[]; readonly groups: number; readonly far: number; /** Its region: each gets its share. */ readonly of?: string }

/** What the town would look like with so much known: for trying the view, never kept. Won in the order of needs, near the market first. */
export function pretend(towers: readonly Pretended[], share: number): Map<string, HouseState> {
  const out = new Map<string, HouseState>(), had = new Set<string>(), here = new Set(towers.map((t) => t.id));
  const want = Math.round(towers.length * share);
  const open = (t: Pretended): boolean => t.needs.every((n) => !here.has(n) || had.has(n));
  const rest = [...towers].sort((a, b) => a.far + chance(a.id) * 60 - b.far - chance(b.id) * 60 || (a.id < b.id ? -1 : 1));
  /* Every quarter grows by itself, as villages do: next is the one that has the least. */
  const size = new Map<string, number>(), won = new Map<string, number>();
  for (const t of towers) size.set(t.of ?? '', (size.get(t.of ?? '') ?? 0) + 1);
  const part = (t: Pretended): number => (won.get(t.of ?? '') ?? 0) / size.get(t.of ?? '')!;
  while (had.size < want) {
    let k = -1;
    rest.forEach((t, i) => { if (open(t) && (k < 0 || part(t) < part(rest[k]!))) k = i; });
    const [t] = rest.splice(Math.max(0, k), 1); had.add(t!.id); won.set(t!.of ?? '', (won.get(t!.of ?? '') ?? 0) + 1);
  }
  for (const t of towers) {
    const c = chance(`${t.id}!`), count = Math.max(1, t.groups);
    const panes = (f: (k: number) => Pane): Pane[] => Array.from({ length: count }, (_, k) => f(more(c, k)));
    if (had.has(t.id)) {
      const stage: Stage = share >= 1 || c > 0.22 ? 'won' : c > 0.07 ? 'quiet' : 'shut';
      out.set(t.id, { stage, built: 1, panes: panes((v) => (stage === 'won' ? (v < 0.86 || share >= 1 ? 2 : 1) : stage === 'quiet' ? (v < 0.35 ? 2 : v < 0.8 ? 1 : 0) : 0)) });
    } else if (share > 0 && open(t) && c < 0.45) {
      const up = Math.max(1, Math.round(count * (0.25 + 0.6 * more(c, 99))));
      out.set(t.id, { stage: 'begun', built: up / count, panes: Array.from({ length: count }, (_, k) => (k < up ? 2 : 0) as Pane) });
    } else out.set(t.id, { stage: open(t) ? 'land' : 'meadow', built: 0, panes: panes(() => 0) });
  }
  return out;
}
