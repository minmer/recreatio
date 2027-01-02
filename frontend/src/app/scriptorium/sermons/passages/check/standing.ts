/**
 * THE AUTHOR SAYS WHAT STANDS BACK OR GOES (pure, 2027-01-02) — in the check of a sermon, at a thing of its board. What is written is `hide` or
 * `back` of one passage; the other passages, and whether this one still waits for an answer, stay as they are.
 */

import { itemsOf, str, type EntryData } from '../../../../library/libraryKinds';
import type { Board } from '../../../../cogita/boards/boardModel';
import { growthOf } from '../growth';
import type { PassageMoves, PassageOn, SaidPassage } from '../passages';
import type { Written, WriteStore } from './checkAnswers';
import { additionsOf, type Sheet } from './checkModel';

export interface StandMark { readonly passage: string; readonly how: 'back' | 'gone' }
const KEY = { back: 'back', gone: 'hide' } as const;
const is = (a: PassageOn, b: PassageOn): boolean => a.board === b.board && a.item === b.item;

/** The last passage that says something about this thing; what the thing is from there on. `null`: it stays. */
export function markOf(passages: readonly SaidPassage[], at: PassageOn): StandMark | null {
  for (const p of [...passages].reverse()) {
    if (p.hide?.some((o) => is(o, at)) === true) return { passage: p.id, how: 'gone' };
    if (p.back?.some((o) => is(o, at)) === true) return { passage: p.id, how: 'back' };
  }
  return null;
}
/** From where on it would go: the first passage after it was last spoken of. */
export function afterIt(passages: readonly SaidPassage[], at: PassageOn, look: (id: string) => Board | undefined): string | null {
  const steps = growthOf(at.board, passages, look);
  const last = steps.reduce((n, s, i) => (s.show?.some((x) => x === at.item || x.startsWith(`${at.item}/`)) === true ? i : n), -1);
  return (passages[last + 1] ?? passages[passages.length - 1])?.id ?? null;
}

/** The mark is moved from one passage to another (`was` or `to` may be missing), wherever those passages lie. */
export function markWrites<S extends WriteStore>(sheet: Sheet, stores: readonly S[], at: PassageOn, was: StandMark | null, to: StandMark | null, moves: PassageMoves | null): Written<S>[] {
  const home = stores.find((s) => s.own(sheet.entry.id) !== undefined);
  const live = home?.own(sheet.entry.id);
  if (home === undefined || live === undefined) return [];
  const boardOf = (v: unknown): string => String(Array.isArray(v) ? v[0] : v ?? '');
  const here = (x: EntryData): boolean => { const o = { board: boardOf(x.board), item: str(x, 'item') }; return is(moves?.item(o.board, o.item) ?? o, at); };
  const change = (rows: readonly Record<string, unknown>[]): Record<string, unknown>[] | null => {
    let hit = false;
    const next = rows.map((raw) => {
      const id = str(raw, 'id');
      if (id === '' || (id !== was?.passage && id !== to?.passage)) return raw;
      hit = true;
      const out: Record<string, unknown> = { ...raw };
      for (const [how, key] of Object.entries(KEY)) {
        const left = itemsOf(raw, key).filter((x) => !here(x));
        const list = id === to?.passage && how === to.how ? [...left, { board: at.board, item: at.item }] : left;
        if (list.length === 0) delete out[key]; else out[key] = list;
      }
      return out;
    });
    return hit ? next : null;
  };
  const out: Written<S>[] = [];
  const own = change(itemsOf(live.data, 'passages'));
  const row = (e: { readonly id: string; readonly kind: string; readonly key?: string | undefined }, data: EntryData) => ({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data });
  if (own !== null) out.push({ store: home, save: [row(live, { ...live.data, passages: own })], remove: [] });
  for (const more of additionsOf(live.id, stores)) {
    const items = (more.entry.data.items ?? {}) as EntryData;
    const next = change(itemsOf(items, 'passages'));
    if (next !== null) out.push({ store: more.store, save: [row(more.entry, { ...more.entry.data, items: { ...items, passages: next } })], remove: [] });
  }
  return out;
}
