/**
 * THE BOARD AND THE NOTES TO IMPROVE, AS DATA (2026-12-23) — what the author (or an import) says about the scene of a sermon;
 * the scene itself is always generated from the plan (`board/boardScene.ts`) and never stored.
 *
 * <code>
 *   board     { core, groups [{ id, title, points }], links [{ id, from, to, kind }], pins { id: {x,y} }, ways [{ id, name, points }] }
 *   improve   [{ id, kind, point, after, text, sentence, delivery, at, state, public, proposed }]
 * </code>
 * Lists replace by id (an import never deletes); a point in no group lands in „Inne". Pure.
 */

import { BOARD_LINK_KINDS, IMPROVE_KINDS, itemsOf, str, type EntryData } from '../../library/libraryKinds';

export interface BoardGroup { readonly id: string; readonly title: string; readonly points: readonly string[] }
export interface BoardLink { readonly id: string; readonly from: string; readonly to: string; readonly kind: string }
export interface BoardWay { readonly id: string; readonly name: string; readonly points: readonly string[] }
export interface Board {
  readonly core: string;
  readonly groups: readonly BoardGroup[];
  readonly links: readonly BoardLink[];
  readonly pins: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  readonly ways: readonly BoardWay[];
}

export const LINK_KINDS: readonly string[] = BOARD_LINK_KINDS.map((k) => k.value);
export const NOTE_KINDS: readonly string[] = IMPROVE_KINDS.map((k) => k.value);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const words = (x: unknown): string[] => (Array.isArray(x) ? x.filter((w): w is string => typeof w === 'string').map((w) => w.trim()).filter((w) => w !== '') : []);

export function readBoard(data: EntryData | undefined): Board {
  const raw = isObj(data?.board) ? (data!.board as Record<string, unknown>) : {};
  const pins: Record<string, { x: number; y: number }> = {};
  if (isObj(raw.pins)) {
    for (const [id, p] of Object.entries(raw.pins)) if (isObj(p) && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) pins[id] = { x: Number(p.x), y: Number(p.y) };
  }
  return {
    core: str(raw, 'core').trim(),
    groups: itemsOf(raw, 'groups').map((g, i) => ({ id: str(g, 'id') || `g${i + 1}`, title: str(g, 'title').trim(), points: words(g.points) })),
    links: itemsOf(raw, 'links').map((l, i) => ({ id: str(l, 'id') || `l${i + 1}`, from: str(l, 'from').trim(), to: str(l, 'to').trim(), kind: str(l, 'kind') })).filter((l) => l.from !== '' && l.to !== ''),
    pins,
    ways: itemsOf(raw, 'ways').map((w, i) => ({ id: str(w, 'id') || `w${i + 1}`, name: str(w, 'name').trim(), points: words(w.points) }))
  };
}

export const hasBoard = (data: EntryData | undefined): boolean => isObj(data?.board);

export interface ImproveNote {
  readonly id: string;
  readonly kind: string;
  readonly point: string;
  readonly after: string;
  readonly text: string;
  readonly sentence: string;
  readonly delivery: string;
  readonly at: string;
  readonly state: 'open' | 'done' | 'dropped';
  readonly public: boolean;
  /** Proposed by an import (an AI) and not checked yet. */
  readonly proposed: boolean;
}

export const notesOf = (data: EntryData | undefined): ImproveNote[] => itemsOf(data ?? {}, 'improve').map((n, i) => {
  const state = str(n, 'state');
  return {
    id: str(n, 'id') || `i${i + 1}`, kind: str(n, 'kind'), point: str(n, 'point').trim(), after: str(n, 'after').trim(), text: str(n, 'text'), sentence: str(n, 'sentence'),
    delivery: str(n, 'delivery').trim(), at: str(n, 'at').trim(), state: state === 'done' || state === 'dropped' ? state : 'open',
    public: str(n, 'public') === 'yes', proposed: str(n, 'proposed') === 'yes'
  };
});

/** What names an item that came without an id (the same rule as the import's `mergeObjectField`). */
const PLAIN: Readonly<Record<string, readonly string[]>> = { groups: ['title'], links: ['from', 'to', 'kind'], ways: ['name'] };

const byId = (key: string, before: readonly Record<string, unknown>[], incoming: readonly Record<string, unknown>[]): Record<string, unknown>[] => {
  const plain = PLAIN[key] ?? [];
  const named = incoming.map((x) => {
    if (str(x, 'id') !== '') return x;
    const twin = before.find((b) => plain.length > 0 && plain.every((k) => str(b, k) === str(x, k)));
    return twin === undefined ? x : { ...x, id: str(twin, 'id') };
  });
  const ids = new Set(named.map((x) => str(x, 'id')).filter((id) => id !== ''));
  return [...before.filter((x) => !ids.has(str(x, 'id'))), ...named];
};

/**
 * AN IMPORT CHANGES A BOARD KEY BY KEY: what it names replaces, what it leaves out stays; groups, links and ways by id, pins by
 * thing. `null` keys in the import remove that key.
 */
export function mergeBoard(before: unknown, incoming: unknown): Record<string, unknown> | undefined {
  if (!isObj(incoming)) return isObj(before) ? before : undefined;
  if (!isObj(before)) return incoming;
  const out: Record<string, unknown> = { ...before };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === null) { delete out[key]; continue; }
    if (key.endsWith('$')) { delete out[key]; continue; }
    /* 2026-12-23 — `"groups$": "replace"`: the given list is the whole list (`importFix.ts`) */
    if ((key === 'groups' || key === 'links' || key === 'ways') && Array.isArray(value)) out[key] = byId(key, incoming[`${key}$`] === 'replace' ? [] : itemsOf(before, key), itemsOf(incoming, key));
    else if (key === 'pins' && isObj(value)) out[key] = { ...(isObj(before.pins) ? before.pins : {}), ...value };
    else out[key] = value;
  }
  return out;
}
