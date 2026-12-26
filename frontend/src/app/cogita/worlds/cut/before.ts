/**
 * 2026-12-26 — WHERE THE THINGS OF A WORLD CAME FROM, as its settings say it (`from`, `before`): the forms stand in `from.ts`. A file of
 * its own because the world model reads `before` (`worldmap/wmInput.ts`), and it must not bring the learner along. Pure.
 */

import { isObject } from '../../../core/jsonKit';
import type { CameFrom } from '../near';

const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const words = (v: unknown): string[] => rows(v).filter((x): x is string => typeof x === 'string' && x !== '');

/** `whole`: that world was joined into this one, all of it: who names it means this one (`join.ts`). */
export interface From extends CameFrom { readonly whole?: true }
/** `settings.from` as `near.ts` reads it. */
export function readFrom(settings: Readonly<Record<string, unknown>> | undefined): From[] {
  return rows(settings?.from).filter(isObject).flatMap((f): From[] => (typeof f.id !== 'string' || f.id.trim() === '' ? [] : [{
    id: f.id.trim(), at: typeof f.at === 'string' ? f.at : '',
    was: isObject(f.was) ? Object.fromEntries(Object.entries(f.was).filter((x): x is [string, string] => typeof x[1] === 'string')) : {},
    ...(f.whole === true ? { whole: true as const } : {}), ...(typeof f.apart === 'string' && f.apart !== '' ? { apart: f.apart } : {}),
    ...(f.side === 'a' || f.side === 'b' ? { side: f.side } : {})
  }]));
}

export interface BeforeCut {
  /** Class sessions that live in another world now. */
  readonly votes: ReadonlySet<string>;
  /** Path (`via`) → the question groups here it was the own path of. */
  readonly own: ReadonlyMap<string, ReadonlySet<string>>;
  /**
   * What the old rules won before the day of the change came also from the towers that built on one (`worldmap/model/legacy.ts` derived).
   * Those that live in another world now: their groups, and what built on them where they share a group with a tower here.
   */
  readonly towers: ReadonlyMap<string, FarTower>;
  /** Tower here → the towers of `towers` that built on it. */
  readonly builds: ReadonlyMap<string, readonly string[]>;
  /** Card → its group, for groups that are not here any more and still say something: of `towers`, and those of `covers`. */
  readonly cards: ReadonlyMap<string, string>;
  /**
   * "covers", step by step as it was, wherever a chain that ends here leads through a group that is not here any more: what was answered before
   * the cut is read as it was read then, not as a proof of another world.
   */
  readonly covers: ReadonlyMap<string, readonly string[]>;
}
/**
 * After joining: `cards` and `covers` whose names begin with this say what a right answer proved ACROSS THE BORDER while the two were two — also on
 * the other side of a question that was in both. `from.ts` shows such an answer a second time under this name: it goes on proving what it proved.
 */
export const ECHO = '~echo.';
export interface FarTower { readonly groups: readonly string[]; readonly builds: readonly string[] }

const lists = (v: unknown): Map<string, string[]> => new Map(isObject(v) ? Object.entries(v).map(([k, l]) => [k, words(l)] as const).filter(([, l]) => l.length > 0) : []);
const byKey = <T>(m: ReadonlyMap<string, T>): (readonly [string, T])[] => [...m].sort((x, y) => (x[0] < y[0] ? -1 : 1));

export function readBefore(settings: Readonly<Record<string, unknown>> | undefined): BeforeCut | null {
  const b = settings?.before;
  if (!isObject(b)) return null;
  const own = new Map([...lists(b.own)].map(([via, groups]) => [via, new Set(groups)] as const));
  const votes = new Set(words(b.votes));
  const towers = new Map<string, FarTower>(isObject(b.towers) ? Object.entries(b.towers).filter((x): x is [string, Record<string, unknown>] => isObject(x[1])).map(([id, t]) => [id, { groups: words(t.groups), builds: words(t.builds) }] as const) : []);
  const cards = new Map([...lists(b.cards)].flatMap(([group, keys]) => keys.map((k) => [k, group] as const)));
  return votes.size === 0 && own.size === 0 && towers.size === 0 && cards.size === 0 ? null : { votes, own, towers, builds: lists(b.builds), cards, covers: lists(b.covers) };
}
/** … as it is stored; `undefined`: nothing to say. */
export function beforeData(b: BeforeCut | null): Record<string, unknown> | undefined {
  if (b === null || (b.votes.size === 0 && b.own.size === 0 && b.towers.size === 0 && b.cards.size === 0)) return undefined;
  const own = byKey(b.own).filter(([, g]) => g.size > 0).map(([via, g]) => [via, [...g].sort()] as const);
  const cards = new Map<string, string[]>();
  for (const [key, group] of byKey(b.cards)) { const l = cards.get(group); if (l === undefined) cards.set(group, [key]); else l.push(key); }
  return {
    ...(b.votes.size === 0 ? {} : { votes: [...b.votes].sort() }), ...(own.length === 0 ? {} : { own: Object.fromEntries(own) }),
    ...(b.towers.size === 0 ? {} : { towers: Object.fromEntries(byKey(b.towers).map(([id, t]) => [id, t.builds.length === 0 ? { groups: t.groups } : t])) }),
    ...(b.builds.size === 0 ? {} : { builds: Object.fromEntries(byKey(b.builds)) }), ...(cards.size === 0 ? {} : { cards: Object.fromEntries(cards) }),
    ...(b.covers.size === 0 ? {} : { covers: Object.fromEntries(byKey(b.covers)) })
  };
}

/** Without suspended cards (a group with none left is no group: `worldmap/model/fromWorld.ts`). */
export function withoutSuspended(b: BeforeCut, suspended: (card: string) => boolean): BeforeCut {
  if (![...b.cards.keys()].some(suspended)) return b;
  const cards = new Map([...b.cards].filter(([key]) => !suspended(key)));
  const left = new Set(cards.values()), gone = new Set([...b.cards.values()].filter((g) => !left.has(g)));
  return { ...b, cards, towers: new Map([...b.towers].map(([id, t]) => [id, { ...t, groups: t.groups.filter((g) => !gone.has(g)) }] as const)) };
}

/** Is an id of these far things? Their answers and credits come along (`from.ts` withFrom `has`). */
export function farIds(b: BeforeCut | null): (id: string) => boolean {
  if (b === null || (b.towers.size === 0 && b.cards.size === 0)) return () => false;
  const ids = new Set(b.towers.keys());
  for (const key of b.cards.keys()) for (const x of key.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)) ids.add(x[0]);
  return (id) => ids.has(id);
}
