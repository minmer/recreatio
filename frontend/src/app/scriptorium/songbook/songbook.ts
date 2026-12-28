/**
 * 2026-12-27 — A SONGBOOK IS A SELECTION (documentation/LITURGY.md, „Songbooks"): a project (`projectType: songbook`) whose nodes point at texts of
 * Liturgia, at an hour of a certain day or at a text of my own. It copies no words, so a corrected word appears in it by itself. An evening is the
 * same thing.
 *
 * <code>
 *   node  number                      its own number here ("27", "12a")
 *         order                       its place
 *         title                       only when it is called something else here; a node without a target is a heading
 *         materials[0] kind source    ref: the text in Liturgia (an edition = a version) · locator: the stanzas ("1, 3-4"; without it all)
 *                      kind hour      url: the address of an hour (`…/screen/hour/<date>/<hour>/<profile>/<observance>`)
 *         text                        a text of this Scriptorium
 * </code>
 *
 * Pure — `scripts/app-songbook-check.mjs`.
 */
import { isDate } from '../../calendar/flow/liturgy';
import { ids, itemsOf, str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { plainText } from '../../library/libraryMarkup';
import type { SaveInput } from '../../library/libraryStore';
import { composeOffice } from '../../library/liturgy/compose';
import { contextOf } from '../../library/liturgy/calendar';
import { HOURS, type Hour, type LitEntity, type TextResource } from '../../library/liturgy/schema';
import { hourTitle, partOf, partsOf, type From, type MusicAt, type ShowSource } from '../../library/liturgy/show/source';
import { firstWordsOf, partOfText, stanzaNames, type ShowPart } from '../../library/liturgy/show/steps';
import { layoutOf, sliceOf } from '../../library/liturgy/text';
import { t } from '../../core/i18n';
import { fold } from '../../shell/search';
import { orderBetween, readWork, type WorkLook, type WorkNode } from '../work/workModel';

export * from './kind';

/** A collection of Liturgia as it is read here: its entities (own and built in) by their identifier. */
export interface Room { readonly libraryId: string; readonly name: string; readonly entities: readonly LitEntity[]; readonly index: ReadonlyMap<string, LitEntity> }
export type Rooms = (libraryId: string) => Room | undefined;

/* -- An hour of a day ------------------------------------------------------------------------------- */

export interface HourAt { readonly libraryId: string; readonly date: string; readonly hour: Hour; readonly profile: string; readonly optional: string; readonly complementary: boolean }
export function hourOf(url: string): HourAt | null {
  const at = /library\/([^/]+)\/screen\/hour\/(.+)$/.exec(url.trim());
  if (at === null) return null;
  const [date = '', hour = '', profile = '-', optional = '-', psalmody] = at[2].split('/').map(decodeURIComponent);
  return isDate(date) && (HOURS as readonly string[]).includes(hour) ? { libraryId: at[1], date, hour: hour as Hour, profile, optional, complementary: psalmody === 'complementary' } : null;
}
export const hourUrl = (h: HourAt): string => `#/workspace/library/${h.libraryId}/screen/hour/${[h.date, h.hour, h.profile || '-', h.optional || '-', ...(h.complementary ? ['complementary'] : [])].map(encodeURIComponent).join('/')}`;

/* -- The stanzas ------------------------------------------------------------------------------------- */

/** "1, 3-4" → the names of the stanzas; what the song does not have is left out. Empty: all. */
export function readStanzas(locator: string, names: readonly string[]): string[] {
  const out = new Set<string>();
  const at = (word: string): number => names.indexOf(word.trim().replace(/\.$/, ''));
  for (const piece of locator.split(/[,;]/)) {
    const [from, to] = piece.split(/[-–—]/);
    const a = at(from ?? ''), b = to === undefined ? a : at(to);
    if (a >= 0 && b >= a) for (let i = a; i <= b; i++) out.add(names[i]);
  }
  return names.filter((n) => out.has(n));
}
/** … and back, with ranges; all of them: nothing to say. */
export function writeStanzas(chosen: readonly string[], names: readonly string[]): string {
  const on = names.map((n) => chosen.includes(n));
  if (on.every((x) => x)) return '';
  const out: string[] = [];
  for (let i = 0; i < names.length; i++) {
    if (!on[i]) continue;
    let end = i;
    while (on[end + 1]) end += 1;
    out.push(end === i ? names[i] : end === i + 1 ? `${names[i]}, ${names[end]}` : `${names[i]}-${names[end]}`);
    i = end;
  }
  return out.join(', ');
}

/* -- Reading ----------------------------------------------------------------------------------------- */

interface Common { readonly node: WorkNode; readonly number: string; /** Its own heading here. */ readonly heading: string }
export type Item = Common & (
  | { readonly kind: 'song'; readonly entry: string; readonly libraryId: string; readonly resource: TextResource; readonly locator: string }
  | { readonly kind: 'passage'; readonly entry: string; readonly libraryId: string; readonly entity: string; readonly name: string }
  | { readonly kind: 'hour'; readonly at: HourAt }
  | { readonly kind: 'own'; readonly entry: LibEntry }
  | { readonly kind: 'heading' }
  /** What it points at cannot be read here (another person's collection, a removed text). */
  | { readonly kind: 'missing'; readonly target: string }
);
export interface Look extends WorkLook { byKey?(key: string): LibEntry | undefined }

const place = (list: readonly WorkNode[]): WorkNode[] => [...list].sort((a, b) => a.order - b.order).flatMap((n) => [n, ...place(n.children)]);

/** The first material that says what the node holds. */
export const targetOf = (data: EntryData): EntryData | undefined => itemsOf(data, 'materials').find((m) => str(m, 'kind') === 'hour' || ids(m, 'ref').length > 0);

export function itemsOfBook(project: LibEntry, look: Look, rooms: Rooms): Item[] {
  return place(readWork(project, look).roots).map((node): Item => {
    const data = look.get(node.id)?.data ?? {}, target = targetOf(data);
    const common: Common = { node, number: str(data, 'number').trim(), heading: str(data, 'title').trim() };
    if (target !== undefined && str(target, 'kind') === 'hour') {
      const at = hourOf(str(target, 'url'));
      return at === null ? { ...common, kind: 'missing', target: str(target, 'url') } : { ...common, kind: 'hour', at };
    }
    const ref = target === undefined ? node.text : ids(target, 'ref')[0];
    if (ref === null) return { ...common, kind: 'heading' };
    const entry = look.get(ref);
    if (entry === undefined) return { ...common, kind: 'missing', target: ref };
    if (entry.kind === 'text') return { ...common, kind: 'own', entry };
    const libraryId = (entry as { readonly libraryId?: string }).libraryId ?? '', found = rooms(libraryId)?.index.get(str(entry.data, 'id'));
    if (found?.entity_type === 'text_resource') return { ...common, kind: 'song', entry: entry.id, libraryId, resource: found, locator: str(target ?? {}, 'locator') };
    if (found?.entity_type === 'passage_definition') return { ...common, kind: 'passage', entry: entry.id, libraryId, entity: found.id, name: found.title };
    return { ...common, kind: 'missing', target: ref };
  });
}

/** What it is called: its own heading, else what it points at is called. */
export function titleOf(item: Item): string {
  if (item.heading !== '') return item.heading;
  switch (item.kind) {
    case 'song': return item.resource.title;
    case 'passage': return item.name;
    case 'own': return str(item.entry.data, 'title').trim();
    case 'hour': return `${t(`liturgy.hours.${item.at.hour}`)} · ${item.at.date}`;
    default: return '';
  }
}
/** The line a song begins with (its first stanza, not its refrain). */
export const firstLineOf = (r: TextResource): string => {
  const unit = layoutOf(r).find((u) => u.kind !== 'response' && u.kind !== 'title') ?? layoutOf(r)[0];
  return unit === undefined ? '' : sliceOf(r.text, unit).replace(/\s+/g, ' ').trim().replace(/[,;:]$/, '');
};

/** A text of my own, paragraph by paragraph, as a part. */
function ownPart(entry: LibEntry, more: { title: string; number?: string }): ShowPart | null {
  const text = str(entry.data, 'body').split(/\n\s*\n/).map((p) => plainText(p, true, 'plain', true).trim()).filter((p) => p !== '').join('\n\n');
  if (text === '') return null;
  return partOfText({ entity_type: 'text_resource', resource_type: 'other', schema_version: '2.0', id: 'own', title: more.title, revision: 1, status: 'draft', edition_id: 'own', language: '', text, text_version: 'v0000000000000000', complete: true }, more);
}

export interface BookShow {
  readonly source: ShowSource | null;
  /** The first part of a node in the document. */
  readonly partAt: ReadonlyMap<string, number>;
  /** What could not be shown. */
  readonly missing: readonly Item[];
}
/** The whole selection (or some of it) as one document, one after the other; `choices`: which of several texts I take in an hour. */
export function showOf(title: string, items: readonly Item[], rooms: Rooms, choices: Readonly<Record<string, string>> = {}): BookShow {
  const parts: ShowPart[] = [], from = new Map<string, From>(), music: MusicAt[] = [], partAt = new Map<string, number>(), missing: Item[] = [];
  let language = '';
  /** `texts`: which texts each part is made of — their sheet music is found from there. */
  const add = (item: Item, made: readonly ShowPart[], sources: readonly From[], libraryId = '', texts: readonly (readonly string[])[] = []) => {
    if (made.length === 0) { missing.push(item); return; }
    partAt.set(item.node.id, parts.length);
    texts.forEach((ids, i) => ids.forEach((text) => music.push({ part: parts.length + i, libraryId, text })));
    parts.push(...made);
    for (const f of sources) from.set(`${f.libraryId}/${f.edition ?? ''}/${f.entry ?? ''}`, f);
  };
  for (const item of items) {
    const named = { ...(item.number === '' ? {} : { number: item.number }), ...(item.heading === '' ? {} : { title: item.heading }) };
    if (item.kind === 'song' || item.kind === 'passage') {
      const room = rooms(item.libraryId)!;
      const stanzas = item.kind === 'song' && item.locator !== '' ? readStanzas(item.locator, stanzaNames(item.resource)) : [];
      const one = partOf(item.kind === 'song' ? item.resource.id : item.entity, room.index, { ...named, ...(stanzas.length === 0 ? {} : { stanzas }) });
      if (one === null || one.part.steps.length === 0) { missing.push(item); continue; }
      if (language === '') language = one.resource.language.split('-')[0];
      add(item, [one.part], one.editions.map((edition) => ({ libraryId: item.libraryId, edition })), item.libraryId, [[one.resource.id]]);
    } else if (item.kind === 'hour') {
      const room = rooms(item.at.libraryId);
      if (room === undefined) { missing.push(item); continue; }
      const c = composeOffice(item.at.date, item.at.hour, contextOf(room.entities, item.at.profile, item.at.optional), room.entities, { psalmody: item.at.complementary ? 'complementary' : 'current', choices });
      const made = partsOf(c, room.entities);
      /* What the hour is called stands before its first part. */
      const [first, ...rest] = made.parts;
      add(item, first === undefined ? [] : [{ ...first, ...(item.number === '' ? {} : { number: item.number }), steps: [{ ...first.steps[0], notes: [item.heading === '' ? hourTitle(c) : item.heading, ...(first.steps[0].notes ?? [])] }, ...first.steps.slice(1)] }, ...rest], made.editions.map((edition) => ({ libraryId: item.at.libraryId, edition })), item.at.libraryId, made.texts);
    } else if (item.kind === 'own') {
      const part = ownPart(item.entry, { title: titleOf(item), ...(item.number === '' ? {} : { number: item.number }) });
      add(item, part === null ? [] : [part], [{ libraryId: (item.entry as { readonly libraryId?: string }).libraryId ?? '', entry: item.entry.id }]);
    } else if (item.kind === 'missing') missing.push(item);
  }
  return { source: parts.length === 0 ? null : { doc: { v: 1, title, language, parts }, from: [...from.values()], music }, partAt, missing };
}

/* -- Finding ----------------------------------------------------------------------------------------- */

export interface Findable { readonly number: string; readonly title: string; readonly lines: readonly string[] }
export interface Hit<T> { readonly of: T; /** The line it was found in, when it is not the first one. */ readonly line: string | null }
/** By number, by title or first line, by any line — in this order; all words of the question in one line. */
export function findSongs<T>(query: string, list: readonly T[], as: (one: T) => Findable): Hit<T>[] {
  const words = fold(query).split(/\s+/).filter(Boolean), all = words.join(' ');
  if (all === '') return list.map((of) => ({ of, line: null }));
  const has = (line: string) => { const l = fold(line); return words.every((w) => l.includes(w)); };
  const hits: { hit: Hit<T>; rank: number; at: number }[] = [];
  list.forEach((of, at) => {
    const f = as(of), number = fold(f.number), first = f.lines[0] ?? '';
    const heads = [f.title, first];
    const rank = number !== '' && number === all ? 0 : number !== '' && number.startsWith(all) && /^\d/.test(all) ? 1 : heads.some((h) => fold(h).startsWith(all)) ? 2 : heads.some(has) ? 3 : null;
    if (rank !== null) { hits.push({ hit: { of, line: null }, rank, at }); return; }
    const line = f.lines.find(has);
    if (line !== undefined) hits.push({ hit: { of, line }, rank: 4, at });
  });
  return hits.sort((a, b) => a.rank - b.rank || a.at - b.at).map((x) => x.hit);
}
const lineCache = new WeakMap<TextResource, readonly string[]>();
/** The lines one can search, the first line first. */
export function linesOf(r: TextResource): readonly string[] {
  const had = lineCache.get(r);
  if (had !== undefined) return had;
  const all = r.text.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== ''), first = firstLineOf(r);
  const made = [first, ...all.filter((l) => l.replace(/[,;:]$/, '') !== first)];
  lineCache.set(r, made);
  return made;
}
export const findableItem = (item: Item): Findable => ({
  number: item.number, title: titleOf(item),
  lines: item.kind === 'song' ? linesOf(item.resource) : item.kind === 'own' ? str(item.entry.data, 'body').split(/\n+/).map((l) => plainText(l).trim()).filter((l) => l !== '') : []
});

/** A song of a collection: the text, the number its work has there (its first system of numbers), its edition. */
export interface Song { readonly room: Room; readonly resource: TextResource; readonly number: string; readonly edition: string }
export function songsIn(room: Room, own: readonly LitEntity[], every = false): Song[] {
  return own.flatMap((e): Song[] => {
    if (e.entity_type !== 'text_resource' || (!every && e.resource_type !== 'hymn')) return [];
    const work = e.work_id === undefined ? undefined : room.index.get(e.work_id);
    const n = work?.entity_type === 'canonical_work' ? Object.values(work.numbering_systems ?? {})[0] : undefined;
    return [{ room, resource: e, number: n === undefined ? '' : String(Array.isArray(n) ? n[0] ?? '' : n), edition: room.index.get(e.edition_id)?.title ?? '' }];
  }).sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || a.resource.title.localeCompare(b.resource.title, undefined, { numeric: true }));
}
export const findableSong = (s: Song): Findable => ({ number: s.number, title: s.resource.title, lines: linesOf(s.resource) });
/** The other versions of a song: texts of the same work, here or in another collection. */
export const versionsOf = (r: TextResource, songs: readonly Song[]): Song[] => (r.work_id === undefined ? [] : songs.filter((s) => s.resource.work_id === r.work_id));

/* -- Writing ----------------------------------------------------------------------------------------- */

export const hourMaterial = (at: HourAt): EntryData => ({ kind: 'hour', url: hourUrl(at) });

/** One node with something changed; what the material says besides (a note, a role) stays. */
export function patched(entry: LibEntry, patch: EntryData): SaveInput {
  return { id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: { ...entry.data, ...patch } };
}
export function withTarget(entry: LibEntry, change: EntryData): SaveInput {
  const list = itemsOf(entry.data, 'materials'), now = targetOf(entry.data);
  return patched(entry, { materials: now === undefined ? [...list, change] : list.map((m) => (m === now ? Object.fromEntries(Object.entries({ ...m, ...change }).filter(([, v]) => v !== '')) : m)) });
}

/** The place from which one was dragged and the place it now takes. A flat list changes one node; one with levels becomes flat. */
export function moved(items: readonly Item[], from: number, to: number, look: Look): SaveInput[] {
  if (from === to || items[from] === undefined || to < 0 || to >= items.length) return [];
  const next = [...items];
  const [one] = next.splice(from, 1);
  next.splice(to, 0, one);
  const before = next[to - 1]?.node.order ?? null, after = next[to + 1]?.node.order ?? null;
  const flat = items.every((i) => i.node.parent === null), between = orderBetween(before, after);
  const entry = look.get(one.node.id);
  if (entry === undefined) return [];
  if (flat && (before === null || between > before) && (after === null || between < after)) return [patched(entry, { order: between })];
  return next.flatMap((i, k) => { const e = look.get(i.node.id); return e === undefined ? [] : [patched(e, { order: k + 1, parent: '' })]; });
}
/** Numbers in the order of the list: 1, 2, 3 … (headings have none). */
export function numbered(items: readonly Item[], look: Look): SaveInput[] {
  let n = 0;
  return items.flatMap((i) => {
    const want = i.kind === 'heading' ? '' : String(n += 1), e = look.get(i.node.id);
    return e === undefined || i.number === want ? [] : [patched(e, { number: want })];
  });
}
export const nextNumber = (items: readonly Item[]): string => String(items.reduce((max, i) => Math.max(max, /^\d+/.test(i.number) ? Number.parseInt(i.number, 10) : 0), 0) + 1);
export const lastOrder = (items: readonly Item[]): number => items.reduce((max, i) => Math.max(max, i.node.order), 0);

/** For the list: what stands under the title. */
export const aboutPart = (p: ShowPart): string => (p.steps[0] === undefined ? '' : firstWordsOf(p.steps[0], 9));
