/**
 * WHAT AN IMPORT SAYS ABOUT BOARDS (2026-12-27) — pure, in the app and in `check_import`. `blocking`: a board that points at nothing, that
 * would be drawn wrongly without a word. `warnings`: what the guide `guide-boards` advises against; the import works.
 *
 * Every text names the board and the id of the item, so that whoever wrote the file finds the place; the errors name the guide.
 */

import { fold } from '../../shell/search';
import { t } from '../../core/i18n';
import { isObject, trimmed as str } from '../../core/jsonKit';
import { labelOf } from '../schema';
import type { Entity, KindDef, Lookup } from '../schema';
import type { CogitaLibrary } from '../store';
import type { ImportPlan } from '../json';
import { AXIS_KEYS, BOARD_KEYS, INNER_KEYS, INSIDE_KEYS, ITEM_KEYS, LINK_KEYS, readBoard, type Board, type BoardItem } from './boardModel';
import { ASIDE, FALLBACK, isBuiltIn, isTemplateRow, readTemplate, splitPlace, templateBook, templateOf, type BoardTemplate, type TemplateBook } from '../../pages/motion/scene/scheme/templates';
import { checkScheme } from '../../pages/motion/scene/scheme/scheme';

const NAMES_MAX = 8;
const INSIDE_MAX = 5;
/** A block is a part of the board: it may hold as much as a small board. */
const FLAT_MAX = 7;

export interface BoardChecks { readonly blocking: string[]; readonly warnings: string[] }

const some = (names: readonly string[]): string => `${names.slice(0, NAMES_MAX).join(', ')}${names.length > NAMES_MAX ? ` … (+${names.length - NAMES_MAX})` : ''}`;
const what = (name: string): string => t('cogitaBoards.what', { name });
const say = (key: string, v: Record<string, string | number> = {}): string => t(`cogitaBoards.check.${key}`, v);

/** The boards as they would be after the import: the stored ones and the planned ones over them. */
export function boardsAfter(lib: CogitaLibrary, docs: ImportPlan['docs'], gone: ReadonlySet<string> = new Set()): { readonly boards: Map<string, Board>; readonly raw: Map<string, Readonly<Record<string, unknown>>>; readonly book: TemplateBook } {
  const raw = new Map<string, Readonly<Record<string, unknown>>>();
  for (const d of lib.docs('board')) if (!gone.has(d.id)) raw.set(d.id, d.data);
  for (const d of docs) if (d.kind === 'board' && !gone.has(d.id)) raw.set(d.id, d.data);
  const own: BoardTemplate[] = [];
  const boards = new Map<string, Board>();
  for (const [id, data] of raw) {
    if (isTemplateRow(data)) { const one = readTemplate(data); if (one !== null) own.push(one); } else boards.set(id, readBoard(id, data));
  }
  return { boards, raw, book: templateBook(own) };
}

export function checkBoards(lib: CogitaLibrary, plan: Pick<ImportPlan, 'kinds' | 'entities' | 'docs' | 'removals'>): BoardChecks {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const planned = plan.docs.filter((d) => d.kind === 'board');
  const kinds = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const kindOf = (id: string): KindDef | undefined => kinds.get(id) ?? lib.kind(id);
  const ents = new Map(plan.entities.map((e): [string, Entity] => [e.id, { id: e.id, kinds: e.kinds, data: e.data }]));
  const look: Lookup = { kind: kindOf, entity: (id) => ents.get(id) ?? lib.entity(id) };
  const roleOf = (e: Pick<Entity, 'kinds'>): 'card' | 'issue' | null => { for (const k of e.kinds) { const b = kindOf(k)?.boards; if (b !== undefined) return b.as; } return null; };
  const mine = plan.entities.filter((e) => roleOf(e) !== null);
  if (planned.length === 0 && mine.length === 0) return { blocking, warnings };

  const gone = new Set((plan.removals ?? []).map((r) => r.id));
  const { boards, book } = boardsAfter(lib, plan.docs, gone);
  const known = (id: string): boolean => look.entity(id) !== undefined || lib.entry(id) !== undefined;
  const thoughts: { board: string; form: string; cards: string }[] = [];

  for (const d of planned) {
    if (isTemplateRow(d.data)) {
      const name = str(d.data.template);
      if (readTemplate(d.data) === null) blocking.push(say('badTemplate', { name: name || '—' }));
      else if (isBuiltIn(name)) warnings.push(say('templateBuiltIn', { name }));
      continue;
    }
    const b = boards.get(d.id);
    if (b === undefined) continue;
    const name = b.name || str(d.data._ref) || d.id;
    const no = (key: string, v: Record<string, string | number> = {}) => { blocking.push(say(key, { board: name, ...v })); };
    const hint = (key: string, v: Record<string, string | number> = {}) => { warnings.push(say(key, { board: name, ...v })); };
    const template = templateOf(book, b.form);
    if (b.name === '') hint('noName');
    if (b.short === '') hint('noShort');
    unknownKeys(d.data, hint);
    for (const a of b.about) if (!known(a)) no('aboutUnknown', { name: a });

    /* the rules every scheme keeps (places, lengths, connections) */
    const words = new Map(b.items.map((x) => [x.id, x.label ?? (x.card === undefined ? '' : labelOf(look.entity(x.card) ?? { id: '', kinds: [], data: {} }, look))]));
    const child = new Map(b.items.map((x) => [x.id, x.inside?.items.map((i) => i.id) ?? []]));
    for (const p of checkScheme(b, book, (id) => words.get(id) ?? '', (id) => child.get(id) ?? [])) (p.stop === true ? blocking : warnings).push(t(`scheme.check.${p.key}`, { where: what(name), ...p.values }));
    /* what an item points at */
    for (const x of b.items) {
      const targets = [x.card, x.board, x.part].filter((v) => v !== undefined).length;
      if (targets === 0) no('itemEmpty', { item: x.id });
      if (targets > 1) no('itemTwoTargets', { item: x.id });
      if (x.card !== undefined && !known(x.card)) no(boards.has(x.card) ? 'cardIsBoard' : 'cardUnknown', { item: x.id, name: x.card });
      if (x.board !== undefined && !boards.has(x.board)) no('boardUnknown', { item: x.id, name: x.board });
      if (x.board === d.id) hint('itself', { item: x.id });
      if (x.part !== undefined && template.layout !== 'text' && template.template !== 'root') hint('partElsewhere', { item: x.id, form: b.form });
      if (x.inside !== undefined) insideOf(x, boards, book, no, hint);
    }
    const ids = new Set(b.items.map((x) => x.id));
    for (const v of b.variants) for (const key of Object.keys(v.labels)) if (!ids.has(splitPlace(key).name)) hint('variantItem', { variant: v.name || v.id, item: key });
    const cards = b.items.flatMap((x) => (x.card === undefined ? [] : [x.card])).sort().join('|');
    if (cards !== '' && b.items.length > 1) thoughts.push({ board: name, form: b.form, cards });
  }
  /* The same thought in two pictures: exactly the same cards, another form. */
  for (const [i, a] of thoughts.entries()) for (const c of thoughts.slice(i + 1)) if (a.cards === c.cards && a.form !== c.form) warnings.push(say('sameThought', { a: a.board, b: c.board, formA: a.form, formB: c.form }));

  /* cards on no board */
  const used = new Set([...boards.values()].flatMap((b) => b.items.flatMap((x) => (x.card === undefined ? [] : [x.card]))));
  const lonely = mine.filter((e) => e.isNew && roleOf(e) === 'card' && !used.has(e.id));
  if (lonely.length > 0) warnings.push(say('lonely', { count: lonely.length, list: some(lonely.map((e) => `„${labelOf(ents.get(e.id)!, look)}”`)) }));
  warnings.push(...twins(lib, mine, roleOf, look, ents));
  /* what stops the import names the guide, so that whoever wrote the file finds the rule */
  return { blocking: blocking.map((m) => (m.includes('guide-boards') ? m : `${m} ${t('cogitaBoards.check.guide')}`)), warnings };
}

function unknownKeys(data: Readonly<Record<string, unknown>>, hint: (key: string, v?: Record<string, string | number>) => void): void {
  const strange = Object.keys(data).filter((k) => !k.startsWith('_') && !BOARD_KEYS.has(k));
  const rows = (key: string, allowed: ReadonlySet<string>) => (Array.isArray(data[key]) ? (data[key] as unknown[]) : []).filter(isObject).flatMap((x) => Object.keys(x).filter((k) => !allowed.has(k)).map((k) => `${key}.${k}`));
  const inside = (Array.isArray(data.items) ? data.items as unknown[] : []).filter(isObject).map((x) => x.inside).filter(isObject);
  const within = inside.flatMap((x) => [...Object.keys(x).filter((k) => !INSIDE_KEYS.has(k)).map((k) => `inside.${k}`), ...(Array.isArray(x.items) ? x.items as unknown[] : []).filter(isObject).flatMap((i) => Object.keys(i).filter((k) => !INNER_KEYS.has(k)).map((k) => `inside.items.${k}`))]);
  const all = [...new Set([...strange, ...rows('items', ITEM_KEYS), ...rows('links', LINK_KEYS), ...rows('columns', AXIS_KEYS), ...rows('rows', AXIS_KEYS), ...within])];
  if (all.length > 0) hint('unknownKeys', { list: some(all.map((k) => `"${k}"`)) });
}

function insideOf(x: BoardItem, boards: ReadonlyMap<string, Board>, book: TemplateBook, no: (key: string, v?: Record<string, string | number>) => void, hint: (key: string, v?: Record<string, string | number>) => void): void {
  const inside = x.inside!;
  if (x.board === undefined) { no('insideCard', { item: x.id }); return; }
  const child = boards.get(x.board);
  if (child === undefined) return;
  const has = new Set(child.items.map((i) => i.id));
  const seen = new Set<string>();
  for (const i of inside.items) {
    if (!has.has(i.of)) no('insideUnknown', { item: `${x.id}/${i.id}`, of: i.of, child: child.name || child.id, has: some([...has]) || '—' });
    if (seen.has(i.id)) no('insideTwice', { item: `${x.id}/${i.id}` });
    seen.add(i.id);
  }
  if (inside.items.length === 0) hint('insideEmpty', { item: x.id });
  const most = inside.flat === true ? FLAT_MAX : INSIDE_MAX;
  if (inside.items.length > most) hint('insideMany', { item: x.id, count: inside.items.length, max: most });
  if (x.place === ASIDE && inside.flat !== true) hint('asideInside', { item: x.id });
  if (book(inside.form) === undefined) hint('insideForm', { item: x.id, form: inside.form, fallback: FALLBACK });
  for (const l of inside.links) for (const end of [l.from, l.to]) if (!seen.has(end)) no('insideLink', { link: `${x.id}/${l.id}`, end });
}

/* -- near-twins ------------------------------------------------------------------------------------------------------------------ */

/** The word stems of a short text: words of four letters and more, cut to five. */
const stems = (text: string): Set<string> => new Set(fold(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3).map((w) => w.slice(0, 5)));
const near = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => {
  if (a.size === 0 || b.size === 0) return false;
  let both = 0;
  for (const w of a) if (b.has(w)) both += 1;
  const all = a.size + b.size - both;
  return both / all >= 0.6 && (both > 1 || all === 1);
};

function twins(lib: CogitaLibrary, mine: ImportPlan['entities'], roleOf: (e: Pick<Entity, 'kinds'>) => 'card' | 'issue' | null, look: Lookup, ents: ReadonlyMap<string, Entity>): string[] {
  const fresh = mine.filter((e) => e.isNew);
  if (fresh.length === 0) return [];
  const words = (e: Entity): string => labelOf(e, look);
  const there = [...lib.entities().filter((e) => !ents.has(e.id) && roleOf(e) !== null), ...mine.map((e) => ents.get(e.id)!)].map((e) => ({ id: e.id, as: roleOf(e), text: words(e), stems: stems(words(e)) }));
  const out: string[] = [];
  const told = new Set<string>();
  for (const f of fresh) {
    const me = there.find((x) => x.id === f.id)!;
    for (const o of there) {
      if (o.id === me.id || o.as !== me.as || told.has(`${o.id}|${me.id}`)) continue;
      if (fold(o.text) !== fold(me.text) && !near(me.stems, o.stems)) continue;
      told.add(`${me.id}|${o.id}`);
      out.push(say(me.as === 'issue' ? 'twinIssue' : 'twinCard', { a: me.text, b: o.text }));
      if (out.length >= 40) return out;
    }
  }
  return out;
}

/**
 * A board without what goes (removed, merged or not accepted entries): the items that stood on it, their words in the variants and the
 * connections to them. `inner`: the items of a child that go too — their words in `inside` go with them. `null`: nothing to change.
 */
export function boardWithout(data: Readonly<Record<string, unknown>>, gone: ReadonlySet<string>, inner?: (board: string) => ReadonlySet<string>): Record<string, unknown> | null {
  const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
  const out = new Set(rows(data.items).filter((x) => gone.has(str(x.card)) || gone.has(str(x.board))).map((x) => str(x.id)));
  const about = Array.isArray(data.about) ? data.about.filter((x) => !(typeof x === 'string' && gone.has(x))) : data.about;
  const sameAbout = !Array.isArray(data.about) || (about as unknown[]).length === data.about.length;
  const cut = new Set<string>();
  const within = (x: Record<string, unknown>): Record<string, unknown> => {
    const lost = inner === undefined || !isObject(x.inside) || str(x.board) === '' ? undefined : inner(str(x.board));
    if (lost === undefined || lost.size === 0) return x;
    const inside = x.inside as Record<string, unknown>;
    const kept = rows(inside.items).filter((i) => { const goes = lost.has(str(i.of) || str(i.id)); if (goes) cut.add(`${str(x.id)}/${str(i.id) || str(i.of)}`); return !goes; });
    if (kept.length === rows(inside.items).length) return x;
    const has = new Set(kept.map((i) => str(i.id) || str(i.of)));
    return { ...x, inside: { ...inside, items: kept, ...(Array.isArray(inside.links) ? { links: rows(inside.links).filter((l) => has.has(str(l.from)) && has.has(str(l.to))) } : {}) } };
  };
  const items = rows(data.items).filter((x) => !out.has(str(x.id)) && !out.has(splitPlace(str(x.place)).of)).map(within);
  if (out.size === 0 && sameAbout && cut.size === 0) return null;
  const left = new Set(items.map((x) => str(x.id)));
  const stays = (end: unknown): boolean => left.has(str(end).split('/')[0]!) && !cut.has(str(end));
  return { ...data, ...(Array.isArray(data.about) ? { about } : {}), items, ...(Array.isArray(data.links) ? { links: rows(data.links).filter((l) => stays(l.from) && stays(l.to)) } : {}),
    ...(Array.isArray(data.variants) ? { variants: rows(data.variants).map((v) => (isObject(v.labels) ? { ...v, labels: Object.fromEntries(Object.entries(v.labels).filter(([k]) => left.has(k.split('/')[0]!) && !cut.has(k))) } : v)) } : {}) };
}
