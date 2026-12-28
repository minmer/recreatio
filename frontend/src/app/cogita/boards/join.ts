/**
 * TWO THAT ARE ONE, ONE THAT IS TWO (2026-12-28) — cards, issues, elements of a board and boards are joined or split. Pure: which entries are
 * written and which go, in one save; the accepted entries and what waits (`proposal.ts`) alike.
 *
 * <code>
 *   what stays behind   a document `merge` { from, to, items?, links? }: a passage that names the old board or element finds the new one
 *                       (`movesOf`). If the one that goes was never accepted, its proposal remembers it instead (`to`): no visitor learns
 *                       a word of it. Elements joined on one board: `_moved` on the board
 *   its names           go with it, so the next file that names it points at the one that stayed; its own row of the file is left out
 *   passages            are not touched here. Those that pointed there are asked again (`askAgain` in `settlePieces.ts`), and only those
 * </code>
 */

import type { Entry, SaveInput } from '../../library/libraryStore';
import type { EntryData } from '../../library/libraryKinds';
import { isObject, trimmed as str } from '../../core/jsonKit';
import { newId } from '../../core/ids';
import { splitPlace } from '../../pages/motion/scene/scheme/templates';
import { overlay, PROPOSAL, readProposal, type ProposalData } from './proposal';

type Data = Readonly<Record<string, unknown>>;
type Row = Record<string, unknown>;
export interface Changes { readonly save: SaveInput[]; readonly remove: string[] }

const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isObject) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Books of what happened are not rewritten. */
const HISTORY: ReadonlySet<string> = new Set(['merge', 'importlog', 'trash', 'kind']);

/** The entries while they are being changed: an accepted one and the proposal over it are two sheets under one id. */
class Sheets {
  private readonly own = new Map<string, { readonly entry: Entry; data: Data }>();
  private readonly waiting = new Map<string, { readonly entry: Entry; p: ProposalData }>();
  private readonly gone = new Set<string>();
  readonly more: SaveInput[] = [];
  constructor(all: readonly Entry[]) {
    for (const e of all) if (e.kind !== PROPOSAL) this.own.set(e.id, { entry: e, data: e.data });
    for (const [id, e] of overlay(all).pending) { const p = readProposal(e.data); if (p !== null) this.waiting.set(id, { entry: e, p }); }
  }
  accepted(id: string): Data | undefined { return this.own.get(id)?.data; }
  /** As the author sees it. */
  seen(id: string): Data | undefined { return this.waiting.get(id)?.p.data ?? this.accepted(id); }
  proposal(id: string): ProposalData | undefined { return this.waiting.get(id)?.p; }
  boards(): string[] { return [...new Set([...[...this.own].filter(([, x]) => x.entry.kind === 'board').map(([id]) => id), ...[...this.waiting].filter(([, x]) => x.p.as === 'board').map(([id]) => id)])]; }
  edit(id: string, change: (data: Data) => Data): void {
    const o = this.own.get(id);
    if (o !== undefined) o.data = change(o.data);
    const w = this.waiting.get(id);
    if (w !== undefined) w.p = { ...w.p, data: change(w.p.data) };
  }
  everywhere(change: (data: Data, id: string) => Data): void {
    for (const [id, x] of this.own) if (!HISTORY.has(x.entry.kind)) x.data = change(x.data, id);
    for (const [id, x] of this.waiting) x.p = { ...x.p, data: change(x.p.data, id) };
  }
  drop(id: string): void {
    const o = this.own.get(id);
    if (o !== undefined) { this.gone.add(id); this.own.delete(id); }
    const w = this.waiting.get(id);
    if (w !== undefined) { this.gone.add(w.entry.id); this.waiting.delete(id); }
  }
  /** A proposal that is no more, but remembered with where it went. */
  remember(id: string, to: string, moved: Moved): void {
    const w = this.waiting.get(id)!;
    this.waiting.delete(id);
    this.more.push({ id: w.entry.id, kind: PROPOSAL, data: { ...w.entry.data, no: true, to, ...moved } });
  }
  changes(): Changes {
    const save: SaveInput[] = [...this.more];
    for (const [id, x] of this.own) if (x.data !== x.entry.data && !same(x.data, x.entry.data)) save.push({ id, kind: x.entry.kind, ...(x.entry.key === undefined ? {} : { key: x.entry.key }), data: x.data });
    for (const x of this.waiting.values()) if (!same(x.p.data, readProposal(x.entry.data)?.data)) save.push({ id: x.entry.id, kind: PROPOSAL, data: { ...x.entry.data, data: x.p.data } });
    return { save, remove: [...this.gone] };
  }
}

/** Every mention of an entry inside another one, wherever it stands; a list that then says the same twice says it once. */
function renamed(value: unknown, from: string, to: string): unknown {
  if (typeof value === 'string') return value.includes(from) ? value.split(from).join(to) : value;
  if (Array.isArray(value)) {
    const next = value.map((x) => renamed(x, from, to));
    if (next.every((x, i) => x === value[i])) return value;
    return next.filter((x, i) => typeof x !== 'string' || next.indexOf(x) === i);
  }
  if (!isObject(value)) return value;
  let changed = false;
  const next = Object.fromEntries(Object.entries(value).map(([k, v]) => { const n = renamed(v, from, to); if (n !== v) changed = true; return [k, n]; }));
  return changed ? next : value;
}

/* -- Where something went ------------------------------------------------------------------------------------------------------ */

/** Old element (also "item/inner") or connection → the one that stands for it. */
interface Moved { readonly items?: Readonly<Record<string, string>>; readonly links?: Readonly<Record<string, string>> }
const strings = (v: unknown): Record<string, string> => (isObject(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {});
const readMoved = (v: unknown): Moved => (isObject(v) ? { items: strings(v.items), links: strings(v.links) } : {});
const withMoved = (data: Data, more: Moved): Data => {
  const had = readMoved(data._moved);
  const join = (a: Readonly<Record<string, string>> = {}, b: Readonly<Record<string, string>> = {}): Record<string, string> => ({ ...Object.fromEntries(Object.entries(a).map(([k, v]) => [k, b[v] ?? v])), ...b });
  return { ...data, _moved: { items: join(had.items, more.items), links: join(had.links, more.links) } };
};

export interface Moves {
  /** Nothing was ever joined: every name is still its own. */
  readonly none: boolean;
  readonly id: (id: string) => string;
  readonly item: (board: string, item: string) => { readonly board: string; readonly item: string };
  readonly link: (board: string, link: string) => { readonly board: string; readonly link: string };
}

export function movesOf(all: readonly Entry[]): Moves {
  const gone = new Map<string, { readonly to: string; readonly moved: Moved }>();
  const boards = new Map<string, Moved>();
  for (const e of all) {
    const from = str(e.kind === 'merge' ? e.data.from : e.kind === PROPOSAL && e.data.no === true ? e.data.of : '');
    if (from !== '' && str(e.data.to) !== '') gone.set(from, { to: str(e.data.to), moved: readMoved(e.data) });
    if (e.kind === 'board' && isObject(e.data._moved)) boards.set(e.id, readMoved(e.data._moved));
    if (e.kind === PROPOSAL && e.data.no !== true && isObject(e.data.data) && isObject(e.data.data._moved)) boards.set(str(e.data.of), readMoved(e.data.data._moved));
  }
  const through = (item: string, map: Readonly<Record<string, string>> | undefined): string => {
    if (map === undefined || item === '') return item;
    if (map[item] !== undefined) return map[item]!;
    const [first = '', ...rest] = item.split('/');
    return map[first] === undefined ? item : [map[first]!, ...rest].join('/');
  };
  const follow = (board: string, name: string, list: 'items' | 'links'): { readonly board: string; readonly name: string } => {
    let at = { board, name: through(name, boards.get(board)?.[list]) };
    for (let n = 0; n < 20; n += 1) {
      const next = gone.get(at.board);
      if (next === undefined) break;
      at = { board: next.to, name: through(through(at.name, next.moved[list]), boards.get(next.to)?.[list]) };
    }
    return at;
  };
  return {
    none: gone.size === 0 && boards.size === 0,
    id: (id) => { let at = id; for (let n = 0; n < 20 && gone.has(at); n += 1) at = gone.get(at)!.to; return at; },
    item: (board, item) => { const at = follow(board, item, 'items'); return { board: at.board, item: at.name }; },
    link: (board, link) => { const at = follow(board, link, 'links'); return { board: at.board, link: at.name }; }
  };
}

/* -- Joining --------------------------------------------------------------------------------------------------------------------- */

const namesOf = (d: Data | undefined): string[] => [str(d?._ref), ...texts(d?._refs)].filter((x) => x !== '');
/** The names of the one that goes stand with the one that stays. */
const carrying = (data: Data, names: readonly string[]): Data => {
  const has = new Set(namesOf(data).map((x) => x.toLowerCase()));
  const more = names.filter((n) => !has.has(n.toLowerCase()));
  return more.length === 0 ? data : { ...data, _refs: [...texts(data._refs), ...more] };
};
const empty = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** Elements of one board that became one: connections, places that hang on them, parents that show them. */
function itemsAsOne(s: Sheets, board: string, dropItem: string, keepItem: string): void {
  s.edit(board, (d) => {
    if (!rows(d.items).some((x) => str(x.id) === keepItem) || !rows(d.items).some((x) => str(x.id) === dropItem)) return d;
    const end = (e: unknown): string => { const [first = '', ...rest] = str(e).split('/'); return first === dropItem ? [keepItem, ...rest].join('/') : str(e); };
    const items = rows(d.items).filter((x) => str(x.id) !== dropItem).map((x) => {
      const p = splitPlace(str(x.place));
      return p.of !== dropItem ? x : { ...x, place: `${p.name}/${keepItem}` };
    });
    const { links, moved } = linksOnce(rows(d.links).map((l) => ({ ...l, from: end(l.from), to: end(l.to) })));
    const variants = rows(d.variants).map((v) => (isObject(v.labels) ? { ...v, labels: Object.fromEntries(Object.entries(v.labels).filter(([k]) => k.split('/')[0] !== dropItem)) } : v));
    return withMoved({ ...d, items, ...(d.links === undefined ? {} : { links }), ...(d.variants === undefined ? {} : { variants }) }, { items: { [dropItem]: keepItem }, links: moved });
  });
  insideOf(s, board, (of) => (of === dropItem ? keepItem : of));
}
/** No connection to itself, none twice. */
function linksOnce(list: readonly Row[]): { readonly links: Row[]; readonly moved: Record<string, string> } {
  const links: Row[] = [];
  const moved: Record<string, string> = {};
  for (const l of list) {
    if (str(l.from) === str(l.to)) continue;
    const twin = links.find((x) => str(x.from) === str(l.from) && str(x.to) === str(l.to) && str(x.kind) === str(l.kind));
    if (twin === undefined) links.push(l); else if (str(l.id) !== '') moved[str(l.id)] = str(twin.id);
  }
  return { links, moved };
}
/** What the parents of a board show of it, under the names its elements have now. */
function insideOf(s: Sheets, board: string, now: (of: string) => string): void {
  for (const id of s.boards()) s.edit(id, (d) => {
    if (!rows(d.items).some((x) => str(x.board) === board && isObject(x.inside))) return d;
    const moved: Record<string, string> = {};
    const items = rows(d.items).map((x) => {
      if (str(x.board) !== board || !isObject(x.inside)) return x;
      const first = new Map<string, string>();
      const inner = rows(x.inside.items).flatMap((i) => {
        const of = now(str(i.of) || str(i.id));
        const name = str(i.id) || str(i.of);
        const had = first.get(of);
        if (had !== undefined) { moved[`${str(x.id)}/${name}`] = `${str(x.id)}/${had}`; return []; }
        first.set(of, name);
        return [{ ...i, id: name, of }];
      });
      const at = (e: unknown): string => { const to = moved[`${str(x.id)}/${str(e)}`]; return to === undefined ? str(e) : to.split('/')[1]!; };
      const { links } = linksOnce(rows(x.inside.links).map((l) => ({ ...l, from: at(l.from), to: at(l.to) })));
      return { ...x, inside: { ...x.inside, items: inner, ...(x.inside.links === undefined ? {} : { links }) } };
    });
    const next = same(items, d.items) ? d : { ...d, items };
    if (Object.keys(moved).length === 0) return next;
    const end = (e: unknown): string => moved[str(e)] ?? str(e);
    return withMoved({ ...next, ...(d.links === undefined ? {} : { links: linksOnce(rows(d.links).map((l) => ({ ...l, from: end(l.from), to: end(l.to) }))).links }) }, { items: moved });
  });
}

export function joinItems(all: readonly Entry[], board: string, keepItem: string, dropItem: string): Changes {
  const s = new Sheets(all);
  if (keepItem !== dropItem) itemsAsOne(s, board, dropItem, keepItem);
  return s.changes();
}

/** The one that goes: with a document that says where to, or remembered in its proposal. */
function leave(s: Sheets, keep: string, drop: string, moved: Moved, label: string): void {
  const names = namesOf(s.seen(drop));
  if (s.accepted(drop) === undefined) { if (s.proposal(drop) !== undefined) s.remember(drop, keep, moved); return; }
  s.edit(keep, (d) => carrying(d, names));
  s.more.push({ id: newId(), kind: 'merge', data: { from: drop, to: keep, at: new Date().toISOString(), label, names, ...moved } });
  s.drop(drop);
}

/** Which of the two stays: an accepted one never makes room for one that is not (accepted boards would point at it). */
export const stays = (all: readonly Entry[], keep: string, drop: string): string => (all.some((e) => e.id === keep) || !all.some((e) => e.id === drop) ? keep : drop);

export interface JoinHow {
  readonly label: string;
  /** What goes over from the one that leaves, beyond filling what is empty (an issue: its words become other words of the one that stays). */
  readonly onto?: (keep: EntryData, drop: EntryData) => EntryData;
}

/** Two cards, or two issues. */
export function joinEntries(all: readonly Entry[], keep: string, drop: string, how: JoinHow): Changes {
  const s = new Sheets(all);
  if (keep === drop || s.seen(keep) === undefined || s.seen(drop) === undefined) return { save: [], remove: [] };
  if (stays(all, keep, drop) !== keep) return joinEntries(all, drop, keep, how);
  /* An accepted entry takes nothing from one that is not: it would be accepted unseen. */
  const from = s.accepted(drop);
  if (from !== undefined || s.accepted(keep) === undefined) {
    const old = from ?? s.seen(drop)!;
    s.edit(keep, (d) => { const next: Row = { ...d }; for (const [k, v] of Object.entries(old)) if (!k.startsWith('_') && empty(next[k]) && !empty(v)) next[k] = v; return how.onto?.(next, old) ?? next; });
  }
  leave(s, keep, drop, {}, how.label);
  s.everywhere((d) => renamed(d, drop, keep) as Data);
  /* both stood on one board: one element is left */
  for (const board of s.boards()) {
    for (;;) {
      const twin = rows(s.seen(board)?.items).filter((x) => str(x.card) === keep).map((x) => str(x.id));
      if (twin.length < 2) break;
      const before = JSON.stringify(s.seen(board));
      itemsAsOne(s, board, twin[1]!, twin[0]!);
      if (JSON.stringify(s.seen(board)) === before) break;
    }
  }
  return s.changes();
}

/** Two boards: the elements of the one that goes stand on the other, unless their card stands there already. `place`: where, when the forms differ. */
export function joinBoards(all: readonly Entry[], keep: string, drop: string, how: { readonly label: string; readonly place: (form: string) => string }): Changes {
  const s = new Sheets(all);
  const goes = s.seen(drop);
  if (keep === drop || s.seen(keep) === undefined || goes === undefined) return { save: [], remove: [] };
  if (stays(all, keep, drop) !== keep) return joinBoards(all, drop, keep, how);
  /* Something of the one that goes is not accepted — it comes into the proposal only. */
  const onlyWaiting = s.accepted(drop) === undefined || s.proposal(drop) !== undefined;
  if (s.accepted(keep) !== undefined && onlyWaiting) {
    /* What comes from a board nobody accepted waits over the accepted one. */
    if (s.proposal(keep) === undefined) return joinBoards([...all, { ...all.find((e) => e.id === keep)!, id: newId(), kind: PROPOSAL, data: { of: keep, as: 'board', data: s.accepted(keep)!, at: new Date().toISOString() } }], keep, drop, how);
  }
  const target = (x: Row): string => (str(x.card) !== '' ? `c:${str(x.card)}` : str(x.board) !== '' ? `b:${str(x.board)}` : `p:${str(x.part)}`);
  const seen = s.seen(keep)!;
  const taken = new Set(rows(seen.items).map((x) => str(x.id)));
  const by = new Map(rows(seen.items).map((x) => [target(x), str(x.id)]));
  const items: Record<string, string> = {};
  const fresh: Row[] = [];
  for (const x of rows(goes.items)) {
    const old = str(x.id);
    const there = by.get(target(x));
    if (there !== undefined || str(x.board) === keep) {
      items[old] = there ?? rows(seen.items).map((i) => str(i.id))[0] ?? old;
      /* its own child stays in its place: what stood on it within is now an element itself */
      if (str(x.board) === keep && isObject(x.inside)) for (const i of rows(x.inside.items)) items[`${old}/${str(i.id) || str(i.of)}`] = str(i.of) || str(i.id);
      continue;
    }
    let id = old;
    for (let n = 2; taken.has(id); n += 1) id = `${old}-${n}`;
    taken.add(id);
    items[old] = id;
    fresh.push({ ...x, id });
  }
  const alike = str(seen.form) === str(goes.form) && fresh.every((x) => str(x.place) !== '');
  const placed = fresh.map((x): Row => { const p = splitPlace(str(x.place)); return { ...x, place: !alike ? how.place(str(seen.form)) : p.of === '' ? p.name : `${p.name}/${items[p.of] ?? p.of}` }; });
  const linkNames = new Set(rows(seen.links).map((l) => str(l.id)));
  const links: Record<string, string> = {};
  const end = (e: unknown): string => { if (items[str(e)] !== undefined) return items[str(e)]!; const [first = '', ...rest] = str(e).split('/'); return [items[first] ?? first, ...rest].join('/'); };
  const newLinks = rows(goes.links).map((l, i) => { const old = str(l.id) || `l${i + 1}`; let id = old; for (let n = 2; linkNames.has(id); n += 1) id = `${old}-${n}`; linkNames.add(id); links[old] = id; return { ...l, id, from: end(l.from), to: end(l.to) }; });
  const put = (d: Data): Data => {
    const one = linksOnce([...rows(d.links), ...newLinks]);
    for (const [old, id] of Object.entries(links)) if (one.moved[id] !== undefined) links[old] = one.moved[id]!;
    return { ...d, items: [...rows(d.items), ...placed.filter((x) => !rows(d.items).some((y) => str(y.id) === str(x.id)))], ...(one.links.length === 0 ? {} : { links: one.links }), about: [...new Set([...texts(d.about), ...texts(goes.about)])] };
  };
  if (onlyWaiting && s.accepted(keep) !== undefined) { const accepted = s.accepted(keep)!; s.edit(keep, (d) => (d === accepted ? d : put(d))); } else s.edit(keep, put);
  leave(s, keep, drop, { items, links }, how.label);
  s.everywhere((d) => renamed(d, drop, keep) as Data);
  insideOf(s, keep, (of) => of);
  return s.changes();
}

/* -- Splitting, and small changes in place ---------------------------------------------------------------------------------------- */

export interface Place { readonly board: string; readonly item: string }
/** One card becomes two. `places`: where the new one stands instead of the old, or beside it (`both`). The new one is the author's own word. */
export function splitCard(all: readonly Entry[], card: string, fresh: SaveInput & { readonly id: string }, places: readonly (Place & { readonly both?: boolean })[]): Changes {
  const s = new Sheets(all);
  s.more.push(fresh);
  for (const p of places) s.edit(p.board, (d) => {
    const items = rows(d.items);
    const at = items.find((x) => str(x.id) === p.item && str(x.card) === card);
    if (at === undefined) return d;
    const { label: _label, inside: _inside, ...rest } = at;
    if (p.both !== true) return { ...d, items: items.map((x) => (x === at ? { ...rest, card: fresh.id } : x)) };
    const taken = new Set(items.map((x) => str(x.id)));
    let id = `${p.item}-2`;
    for (let n = 3; taken.has(id); n += 1) id = `${p.item}-${n}`;
    return { ...d, items: items.flatMap((x) => (x === at ? [x, { ...rest, id, card: fresh.id }] : [x])) };
  });
  return s.changes();
}

/** Another label for an element, or another card in its place. */
export function changeItem(all: readonly Entry[], board: string, item: string, to: { readonly label?: string; readonly card?: string }): Changes {
  const s = new Sheets(all);
  const [first = '', inner] = item.split('/');
  s.edit(board, (d) => ({
    ...d, items: rows(d.items).map((x) => {
      if (str(x.id) !== first) return x;
      if (inner !== undefined) return !isObject(x.inside) || to.label === undefined ? x : { ...x, inside: { ...x.inside, items: rows(x.inside.items).map((i) => ((str(i.id) || str(i.of)) === inner ? relabelled(i, to.label!) : i)) } };
      const next = to.card === undefined ? x : (({ board: _b, part: _p, inside: _i, label: _l, ...rest }) => ({ ...rest, card: to.card }))(x as Row & { board?: unknown; part?: unknown; inside?: unknown; label?: unknown });
      return to.label === undefined ? next : relabelled(next, to.label);
    })
  }));
  return s.changes();
}
const relabelled = (x: Row, label: string): Row => { const { label: _l, ...rest } = x; return label.trim() === '' ? rest : { ...rest, label: label.trim() }; };
