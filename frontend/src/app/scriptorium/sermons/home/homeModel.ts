/**
 * THE HOME OF THE ARCHIVE, COUNTED (2026-12-23) — what the home shows, without a browser: one status mark per sermon, the tree of
 * a structure (series → day → audience → sermon, free places free, the extra sermon in its place), the single sermons by year
 * and month, the counts that say what they count, the calendar by day, topics, the way by places of service, the search.
 *
 * <code>
 *   status       to check (an import proposed something not yet checked) · checked · public (a public edition exists)
 *   tree         structure → node → … → the slot holding a text; `free`: a slot without a text; `extra`: a node with its own
 *                audience outside the counted days (the sermon for the sick)
 *   counts       sermons · deliveries · structures · without recording · to check · public · other texts — each a filter
 * </code>
 *
 * Every text of the archive takes part (articles, meditations, devotions …), not only sermons: `ArchiveItem` is a sermon or
 * another text, and every view lists both.
 */

import { AUDIENCES, ids, itemsOf, str, tagsOf, type EntryData, type LibEntry, type Lookup } from '../../../library/libraryKinds';
import { coverageOf, planOf, secondsOf } from '../../sermon';
import type { WorkLook, WorkModel, WorkNode } from '../../work/workModel';
import { usedIn, type UsageLook } from '../blockUsage';
import { isBlock } from '../blocks';
import { notesOf } from '../boardData';
import { issuesOfText } from '../passages/passages';
import { uncheckedCount } from '../proposals';
import { uncheckedIn, type PublishState } from '../publish';
import { audienceDimension, hasRecording, placesOf, structuresOf, type Sermon, type SermonLook } from '../sermonModel';
import { stationAt, whereOf, type Station } from '../stations';
import { slotsOf } from '../structure';
import { fold, segmentsOf } from '../transcript';
import { deliveryTime } from './folderMatch';

/* -- Status ------------------------------------------------------------------------------------------------------------------ */

export type Status = 'check' | 'checked' | 'public';
export type States = ReadonlyMap<string, PublishState> | null;

/** One compact mark: something still to check wins; else public when a public edition exists; else checked. */
export function statusOf(s: Sermon, states: States): Status {
  if (uncheckedIn(s) > 0) return 'check';
  const st = states?.get(s.id);
  return st === 'public' || st === 'changed' ? 'public' : 'checked';
}

/* -- Items of the archive ---------------------------------------------------------------------------------------------------- */

/** A sermon, or any other text of the archive (article, meditation, booklet day …). */
export interface ArchiveItem {
  readonly id: string;
  readonly entry: LibEntry;
  readonly sermon: Sermon | null;
  readonly title: string;
  readonly date: string;
  readonly kinds: readonly string[];
  readonly topics: readonly string[];
  readonly audience: readonly string[];
  /** The structures it stands in. */
  readonly structures: readonly string[];
  /** Preached (a sermon, a conference …) — not an article, meditation, devotion, catechesis, interview or booklet day. */
  readonly preached: boolean;
}

/** The kinds of the rest of an archive: a text with only these kinds is not counted as a sermon. */
export const WRITTEN_KINDS: ReadonlySet<string> = new Set(['article', 'devotion', 'meditation', 'catechesis', 'interview', 'booklet']);
const preachedKinds = (kinds: readonly string[]): boolean => kinds.length === 0 || kinds.some((k) => !WRITTEN_KINDS.has(k));

export function archiveItems(sermons: readonly Sermon[], texts: readonly LibEntry[], look: SermonLook): ArchiveItem[] {
  const seen = new Set(sermons.map((s) => s.id));
  const out: ArchiveItem[] = sermons.map((s) => ({
    id: s.id, entry: s.text, sermon: s, title: s.title, date: s.date, kinds: s.kinds, topics: s.topics, audience: s.audience, structures: s.places.map((p) => p.model.project.id),
    preached: preachedKinds(s.kinds)
  }));
  for (const e of texts) {
    if (seen.has(e.id) || isBlock(e)) continue;
    out.push({
      id: e.id, entry: e, sermon: null, title: str(e.data, 'title').trim(), date: str(e.data, 'date').slice(0, 10), kinds: tagsOf(e.data, 'kinds'),
      topics: tagsOf(e.data, 'topics'), audience: tagsOf(e.data, 'audience'), structures: placesOf(e.id, look).map((p) => p.model.project.id), preached: false
    });
  }
  return out.sort((a, b) => (b.date || '0').localeCompare(a.date || '0') || a.title.localeCompare(b.title));
}

/* -- Counts ------------------------------------------------------------------------------------------------------------------ */

export const COUNT_FILTERS = ['kazania', 'wygloszenia', 'bez-nagrania', 'do-sprawdzenia', 'publiczne', 'teksty'] as const;
export type CountFilter = (typeof COUNT_FILTERS)[number];
export const isCountFilter = (word: string | undefined): word is CountFilter => (COUNT_FILTERS as readonly string[]).includes(word ?? '');

export interface HomeCounts {
  readonly sermons: number;
  readonly deliveries: number;
  readonly structures: number;
  readonly unrecorded: number;
  readonly toCheck: number;
  readonly public: number;
  /** Texts that are not sermons (articles, meditations …). */
  readonly others: number;
  readonly blocks: number;
}

const recorded = (s: Sermon): boolean => s.deliveries.some(hasRecording);

export function homeCounts(items: readonly ArchiveItem[], structures: readonly WorkModel[], states: States, blocks: number): HomeCounts {
  const sermons = items.flatMap((i) => (i.sermon === null || !i.preached ? [] : [i.sermon]));
  return {
    sermons: sermons.length, deliveries: sermons.reduce((n, s) => n + s.deliveries.length, 0), structures: structures.length,
    unrecorded: sermons.filter((s) => !recorded(s)).length, toCheck: sermons.filter((s) => statusOf(s, states) === 'check').length,
    public: sermons.filter((s) => statusOf(s, states) === 'public').length, others: items.length - sermons.length, blocks
  };
}

/** The items a count stands for. */
export function itemsFor(filter: CountFilter, items: readonly ArchiveItem[], states: States): ArchiveItem[] {
  switch (filter) {
    case 'kazania': return items.filter((i) => i.sermon !== null && i.preached);
    case 'wygloszenia': return items.filter((i) => i.preached && (i.sermon?.deliveries.length ?? 0) > 0);
    case 'bez-nagrania': return items.filter((i) => i.sermon !== null && i.preached && !recorded(i.sermon));
    case 'do-sprawdzenia': return items.filter((i) => i.sermon !== null && i.preached && statusOf(i.sermon, states) === 'check');
    case 'publiczne': return items.filter((i) => i.sermon !== null && i.preached && statusOf(i.sermon, states) === 'public');
    case 'teksty': return items.filter((i) => !i.preached);
  }
}

/* -- The tree of a structure ------------------------------------------------------------------------------------------------- */

export interface TreeRow {
  readonly node: WorkNode;
  /** The node's own title ('' — the view names it by level and number, or by its audience). */
  readonly title: string;
  /** The audience of a variant ("children"), or ''. */
  readonly variant: string;
  /** Its number among the counted parts of its row (day 2), or `null`. */
  readonly index: number | null;
  readonly level: string;
  readonly textId: string | null;
  readonly sermon: Sermon | null;
  /** A place for a sermon that is still empty. */
  readonly free: boolean;
  /** A node with its own audience beside the counted days (the sermon for the sick). */
  readonly extra: boolean;
  readonly audience: readonly string[];
  readonly children: readonly TreeRow[];
}

const nodeData = (n: WorkNode, look: WorkLook): EntryData => look.get(n.id)?.data ?? {};
const variantKey = (model: WorkModel, n: WorkNode): string => {
  const up = n.parent === null ? undefined : model.nodes.get(n.parent);
  const dim = model.dimensions.find((d) => d.key === up?.split);
  const v = dim?.values.find((x) => x.key === n.variant);
  return v === undefined ? n.variant : v.key;
};

/** The tree of a structure in reading order. `byId`: the sermons of the desk. */
export function structureTree(model: WorkModel, look: WorkLook, byId: ReadonlyMap<string, Sermon>): TreeRow[] {
  const leaves = new Set(slotsOf(model).map((s) => s.node.id));
  const rowOf = (n: WorkNode, siblings: readonly WorkNode[]): TreeRow => {
    const tags = tagsOf(nodeData(n, look), 'tags');
    const extra = n.variant === '' && tags.length > 0;
    const counted = siblings.filter((x) => x.variant === '' && tagsOf(nodeData(x, look), 'tags').length === 0);
    const at = counted.indexOf(n);
    return {
      node: n, title: n.title, variant: n.variant === '' ? '' : variantKey(model, n), index: n.variant !== '' || extra || at < 0 ? null : at + 1,
      level: model.levels[n.depth]?.name ?? '', textId: n.text, sermon: n.text === null ? null : byId.get(n.text) ?? null,
      free: leaves.has(n.id) && n.text === null, extra, audience: tags, children: n.children.map((c) => rowOf(c, n.children))
    };
  };
  return model.roots.map((n) => rowOf(n, model.roots));
}

/** Every row of a tree, depth first. */
export const treeRows = (rows: readonly TreeRow[]): TreeRow[] => rows.flatMap((r) => [r, ...treeRows(r.children)]);

/* -- What a structure holds (not a book: places, recordings, checks, public) ------------------------------------------------- */

export interface StructureFacts {
  readonly places: number;
  readonly filled: number;
  readonly free: number;
  readonly recorded: number;
  readonly notRecorded: number;
  readonly toCheck: number;
  readonly checked: number;
  readonly public: number;
  /** Proposals not yet checked, in the sermons and on the structure itself. */
  readonly proposals: number;
  readonly first: string;
  readonly last: string;
}

export function structureFacts(model: WorkModel, look: WorkLook & Lookup, byId: ReadonlyMap<string, Sermon>, states: States): StructureFacts {
  const slots = slotsOf(model);
  const sermons = [...new Set(slots.flatMap((s) => (s.node.text === null ? [] : [s.node.text])))].flatMap((id) => { const s = byId.get(id); return s === undefined ? [] : [s]; });
  const marks = sermons.map((s) => statusOf(s, states));
  const own = uncheckedCount('project', (look.get(model.project.id) ?? model.project).data) + [...model.nodes.values()].reduce((n, x) => n + uncheckedCount('node', nodeData(x, look)), 0);
  const dates = sermons.map((s) => s.date).filter((d) => d !== '').sort();
  return {
    places: slots.length, filled: slots.filter((s) => s.node.text !== null).length, free: slots.filter((s) => s.node.text === null).length,
    recorded: sermons.filter(recorded).length, notRecorded: sermons.filter((s) => !recorded(s)).length,
    toCheck: marks.filter((m) => m === 'check').length, checked: marks.filter((m) => m === 'checked').length, public: marks.filter((m) => m === 'public').length,
    proposals: own + sermons.reduce((n, s) => n + uncheckedIn(s), 0), first: dates[0] ?? '', last: dates[dates.length - 1] ?? ''
  };
}

/**
 * SERIES ARE NOT BOOKS: a sermon structure (projectType retreat | roraty | series, sermon kinds, or holding sermons — the same
 * test as the sermon desk, `structuresOf`) never shows the book workflow (accepted x of y, the description waiting for a
 * decision, "create a knowledge base", written x of y units).
 */
export const isSermonStructure = (projectId: string, look: SermonLook): boolean => structuresOf(look).some((m) => m.project.id === projectId);

/* -- Along and across ---------------------------------------------------------------------------------------------------------- */

export interface GridCell { readonly row: TreeRow | null; readonly audience: string }
export interface GridRow { readonly day: TreeRow; readonly cells: readonly GridCell[]; /** Sermons of the day outside the columns (an extra). */ readonly beside: readonly TreeRow[] }
export interface StructureGrid {
  /** `across`: days × audiences (a retreat); `along`: parts in order (a series, Roraty). */
  readonly shape: 'across' | 'along';
  /** The audiences across (keys of the audience dimension). */
  readonly columns: readonly { readonly key: string; readonly name: string }[];
  readonly rows: readonly GridRow[];
  /** Nodes beside the counted days (the sermon for the sick). */
  readonly extras: readonly TreeRow[];
}

/** The grid of a structure: days along, audiences across; an empty cell is a free place. */
export function structureGrid(model: WorkModel, tree: readonly TreeRow[]): StructureGrid {
  const dim = audienceDimension(model);
  const split = dim !== undefined && model.roots.some((n) => n.split === dim.key);
  const columns = split ? dim.values.map((v) => ({ key: v.key, name: AUDIENCES.find((a) => a.value === v.key)?.label ?? v.name })) : [];
  const days = tree.filter((r) => !r.extra);
  const extras = tree.filter((r) => r.extra);
  const rows: GridRow[] = days.map((day) => {
    if (!split) return { day, cells: [{ row: day.children.length === 0 ? day : day.children.find((c) => c.textId !== null) ?? day, audience: '' }], beside: [] };
    /* A day without its audiences yet (a free day): one free place beside the columns. */
    if (day.children.length === 0) return { day, cells: [], beside: [day] };
    const cells = columns.map((c) => ({ row: day.children.find((x) => x.variant === c.key) ?? null, audience: c.key }));
    return { day, cells, beside: day.children.filter((x) => x.variant === '' || !columns.some((c) => c.key === x.variant)) };
  });
  return { shape: split ? 'across' : 'along', columns, rows, extras };
}

/* -- Single sermons ------------------------------------------------------------------------------------------------------------ */

export interface MonthGroup { readonly month: string; readonly items: readonly ArchiveItem[] }
export interface YearGroup { readonly year: string; readonly months: readonly MonthGroup[]; readonly count: number }

/** Items by year and month, the newest first; without a date: year ''. */
export function byYearMonth(items: readonly ArchiveItem[]): YearGroup[] {
  const years = new Map<string, Map<string, ArchiveItem[]>>();
  for (const i of items) {
    const y = i.date.slice(0, 4);
    const m = i.date.length >= 7 ? i.date.slice(0, 7) : '';
    const ms = years.get(y) ?? new Map<string, ArchiveItem[]>();
    ms.set(m, [...(ms.get(m) ?? []), i]);
    years.set(y, ms);
  }
  return [...years.entries()].sort(([a], [b]) => (b || '0').localeCompare(a || '0'))
    .map(([year, ms]) => ({ year, count: [...ms.values()].reduce((n, l) => n + l.length, 0), months: [...ms.entries()].sort(([a], [b]) => (b || '0').localeCompare(a || '0')).map(([month, list]) => ({ month, items: list })) }));
}

/** Sermons in no structure. */
export const singles = (items: readonly ArchiveItem[]): ArchiveItem[] => items.filter((i) => i.preached && i.structures.length === 0);

/* -- Calendar ----------------------------------------------------------------------------------------------------------------- */

export interface DayEntry {
  readonly item: ArchiveItem;
  /** The deliveries of this item held that day, by time. */
  readonly deliveries: readonly { readonly entry: LibEntry; readonly minute: number | null }[];
  readonly minute: number | null;
}
export interface CalendarDay { readonly date: string; readonly entries: readonly DayEntry[] }
export interface CalendarMonth { readonly month: string; readonly days: readonly CalendarDay[]; readonly count: number }

/** Each day with what was held or written on it: a sermon once, its deliveries of that day under it, by time. */
export function calendarOf(items: readonly ArchiveItem[]): CalendarMonth[] {
  const days = new Map<string, Map<string, { item: ArchiveItem; deliveries: { entry: LibEntry; minute: number | null }[] }>>();
  const put = (date: string, item: ArchiveItem, delivery: LibEntry | null) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const day = days.get(date) ?? new Map();
    const at = day.get(item.id) ?? { item, deliveries: [] };
    if (delivery !== null) at.deliveries.push({ entry: delivery, minute: deliveryTime(delivery.data).minute });
    day.set(item.id, at);
    days.set(date, day);
  };
  for (const item of items) {
    const held = item.sermon?.deliveries ?? [];
    for (const d of held) put(str(d.data, 'date').slice(0, 10) || item.date, item, d);
    if (held.length === 0) put(item.date, item, null);
  }
  const months = new Map<string, CalendarDay[]>();
  for (const [date, map] of [...days.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const entries = [...map.values()].map((e) => {
      const deliveries = [...e.deliveries].sort((a, b) => (a.minute ?? 9999) - (b.minute ?? 9999));
      return { item: e.item, deliveries, minute: deliveries[0]?.minute ?? null };
    }).sort((a, b) => (a.minute ?? 9999) - (b.minute ?? 9999) || a.item.title.localeCompare(b.item.title));
    const m = date.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), { date, entries }]);
  }
  return [...months.entries()].map(([month, list]) => ({ month, days: list, count: list.reduce((n, d) => n + d.entries.length, 0) }));
}

/** The years that have anything, the newest first. */
export const calendarYears = (months: readonly CalendarMonth[]): string[] => [...new Set(months.map((m) => m.month.slice(0, 4)))].sort((a, b) => b.localeCompare(a));

export interface CalendarFilter { readonly kind: string; readonly audience: string; readonly structure: string; readonly topic: string }
export const NO_CALENDAR_FILTER: CalendarFilter = { kind: '', audience: '', structure: '', topic: '' };
const sameWord = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const passes = (i: ArchiveItem, f: CalendarFilter): boolean => (f.kind === '' || i.kinds.some((k) => sameWord(k, f.kind)))
  && (f.audience === '' || i.audience.some((k) => sameWord(k, f.audience))) && (f.structure === '' || i.structures.includes(f.structure))
  && (f.topic === '' || i.topics.some((k) => sameWord(k, f.topic)));

/* -- Topics ---------------------------------------------------------------------------------------------------------------------- */

export interface Topic {
  /** The word, or "@<entry id>" for a Cogita entry (`about`). */
  readonly key: string;
  readonly items: readonly ArchiveItem[];
  readonly blocks: readonly LibEntry[];
}

/** 2026-12-28 — a question of a base with boards: its name, and the topic words that mean the same. */
export interface TopicIssue { readonly id: string; readonly name: string; readonly aliases: readonly string[] }

/**
 * Topics (tags) and Cogita entries the archive points at, the most used first. 2026-12-28 — one list with the questions the texts answer:
 * they come first, and a topic word that is one of their names is not listed beside them.
 */
export function topicsOf(items: readonly ArchiveItem[], blocks: readonly LibEntry[], issues: readonly TopicIssue[] = []): Topic[] {
  const isIssue = new Set(issues.map((i) => `@${i.id}`));
  const called = new Map(issues.flatMap((i) => [i.name, ...i.aliases].map((w): [string, string] => [w.trim().toLowerCase(), `@${i.id}`])));
  const map = new Map<string, { key: string; items: ArchiveItem[]; blocks: LibEntry[] }>();
  const add = (word: string, to: 'items' | 'blocks', what: ArchiveItem | LibEntry) => {
    const key = called.get(word.trim().toLowerCase()) ?? word;
    const k = key.startsWith('@') ? key : key.toLowerCase();
    const at = map.get(k) ?? { key, items: [], blocks: [] };
    if (to === 'items') { if (!at.items.includes(what as ArchiveItem)) at.items.push(what as ArchiveItem); } else if (!at.blocks.includes(what as LibEntry)) at.blocks.push(what as LibEntry);
    map.set(k, at);
  };
  for (const i of items) {
    for (const w of i.topics) add(w, 'items', i);
    for (const id of ids(i.entry.data, 'about')) add(`@${id}`, 'items', i);
    if (isIssue.size > 0) for (const x of issuesOfText(i.entry.data)) if (!x.proposed && isIssue.has(`@${x.issue}`)) add(`@${x.issue}`, 'items', i);
  }
  for (const b of blocks) {
    for (const w of tagsOf(b.data, 'topics')) add(w, 'blocks', b);
    for (const id of ids(b.data, 'about')) add(`@${id}`, 'blocks', b);
  }
  return [...map.values()].sort((a, b) => Number(isIssue.has(b.key)) - Number(isIssue.has(a.key)) || (b.items.length + b.blocks.length) - (a.items.length + a.blocks.length) || a.key.localeCompare(b.key));
}

export const topicOf = (topics: readonly Topic[], key: string): Topic | undefined => topics.find((x) => (key.startsWith('@') ? x.key === key : sameWord(x.key, key)));

/* -- Blocks ----------------------------------------------------------------------------------------------------------------------- */

export interface BlockUse { readonly block: LibEntry; /** How many texts include it (`usedIn`, blockUsage.ts). */ readonly count: number }

/** The building blocks with the texts that include them, the most used first. */
export function blockUses(blocks: readonly LibEntry[], look: UsageLook): BlockUse[] {
  const used = usedIn(look);
  return blocks.map((block) => ({ block, count: used.get(block.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || str(a.block.data, 'title').localeCompare(str(b.block.data, 'title')));
}

/* -- The way (Droga) ------------------------------------------------------------------------------------------------------------- */

export interface StationPart {
  /** `null`: before the first station, or without a date. */
  readonly station: Station | null;
  readonly structures: readonly WorkModel[];
  /** Sermons in no structure, by year. */
  readonly sermons: readonly YearGroup[];
  /** Other texts (articles, devotions …). */
  readonly texts: readonly ArchiveItem[];
  /** Said elsewhere (an explicit place, guest preaching). */
  readonly guest: readonly ArchiveItem[];
}

/** Where an item was said or written: its own place, its first delivery's, else the station of its date. */
export function placeOfItem(i: ArchiveItem, stations: readonly Station[]) {
  return whereOf(i.sermon?.main?.data ?? i.entry.data, stations, { place: i.sermon?.where ?? str(i.entry.data, 'place'), date: i.date });
}

/** The author's way: each station with the structures held there, the free sermons by year and the other texts. */
export function drogaOf(stations: readonly Station[], items: readonly ArchiveItem[], structures: readonly WorkModel[]): StationPart[] {
  const at = (date: string): Station | null => (date === '' ? null : stationAt(date, stations));
  const structuresAt = new Map<Station | null, WorkModel[]>();
  const firstOf = (m: WorkModel): string => items.filter((i) => i.structures.includes(m.project.id)).map((i) => i.date).filter((d) => d !== '').sort()[0] ?? str(m.project.data, 'date');
  for (const m of structures) { const s = at(firstOf(m)); structuresAt.set(s, [...(structuresAt.get(s) ?? []), m]); }
  const parts = [...stations, null].map((station) => {
    const mine = items.filter((i) => at(i.date) === station);
    const own = (i: ArchiveItem): boolean => { const w = placeOfItem(i, stations); return w.derived || w.place === '' || station === null || sameWord(w.place, station.place); };
    return {
      station, structures: (structuresAt.get(station) ?? []).sort((a, b) => firstOf(a).localeCompare(firstOf(b))),
      sermons: byYearMonth(mine.filter((i) => i.preached && i.structures.length === 0 && own(i))),
      texts: mine.filter((i) => !i.preached && i.structures.length === 0),
      guest: mine.filter((i) => i.preached && i.structures.length === 0 && !own(i))
    };
  });
  return parts.filter((p) => p.station !== null || p.structures.length + p.sermons.length + p.texts.length + p.guest.length > 0);
}

/* -- Search ---------------------------------------------------------------------------------------------------------------------- */

export type HitWhere = 'title' | 'summary' | 'plan' | 'body' | 'transcript';
export interface SearchHit {
  readonly item: ArchiveItem;
  readonly where: HitWhere;
  /** The words around the hit. */
  readonly snippet: string;
  readonly delivery: string | null;
  /** Seconds in that recording. */
  readonly at: number | null;
  /** The plan point spoken there (from the coverage), or ''. */
  readonly point: string;
}

const plain = (s: string): string => s.replace(/[#*_>`[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
const snippetOf = (text: string, word: string): string => {
  const f = fold(text);
  const at = Math.max(0, f.indexOf(word));
  const from = Math.max(0, at - 40);
  return `${from > 0 ? '…' : ''}${text.slice(from, at + word.length + 60).trim()}${at + word.length + 60 < text.length ? '…' : ''}`;
};

/** The point being spoken at `at` seconds of a delivery (latest start not after it). */
function pointAtTime(data: EntryData, at: number): string {
  let best = '';
  let from = -1;
  for (const c of coverageOf(data)) {
    const s = c.state === 'skipped' ? null : secondsOf(c.at);
    if (s !== null && s <= at && s > from) { from = s; best = c.point; }
  }
  return best;
}

/**
 * ONE SEARCH across titles, summaries and core sentences, plan points, bodies and transcripts. All words must be in the item;
 * a hit says where the first word stands. A transcript hit names the delivery, the second and the point spoken there.
 * 2026-12-26 — its mode „a sentence" is `findSentence` (`sentence/sentence.ts`) over the same items (`sentence/sources.ts`): words in their order,
 * across paragraphs, with what is missing between them.
 */
export function searchArchive(query: string, items: readonly ArchiveItem[], limit = 80): SearchHit[] {
  const words = fold(query).split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0) return [];
  const out: SearchHit[] = [];
  for (const item of items) {
    const d = item.entry.data;
    const plan = planOf(d).map((p) => p.text).join(' ');
    const fields: [HitWhere, string][] = [
      ['title', `${item.title} ${str(d, 'subtitle')}`], ['summary', `${str(d, 'summary')} ${str(d, 'konspekt')} ${str(asObj(d.board), 'core')}`], ['plan', plain(plan)], ['body', plain(str(d, 'body'))]
    ];
    const transcripts = (item.sermon?.deliveries ?? []).map((x) => ({ x, segs: segmentsOf(str(x.data, 'transcript')) }));
    const all = fold([...fields.map(([, v]) => v), ...transcripts.flatMap((t) => t.segs.map((s) => s.text))].join(' '));
    if (!words.every((w) => all.includes(w))) continue;
    const first = words[0]!;
    const field = fields.find(([, v]) => fold(v).includes(first));
    if (field !== undefined) { out.push({ item, where: field[0], snippet: snippetOf(field[1], first), delivery: null, at: null, point: '' }); }
    for (const { x, segs } of transcripts) {
      const seg = segs.find((s) => fold(s.text).includes(first));
      if (seg === undefined) continue;
      out.push({ item, where: 'transcript', snippet: snippetOf(seg.text, first), delivery: x.id, at: seg.at, point: seg.at === null ? '' : pointAtTime(x.data, seg.at) });
    }
    if (field === undefined && !transcripts.some(({ segs }) => segs.some((s) => fold(s.text).includes(first)))) out.push({ item, where: 'title', snippet: item.title, delivery: null, at: null, point: '' });
    if (out.length >= limit) break;
  }
  return out;
}

const asObj = (v: unknown): EntryData => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as EntryData : {});

/* -- Small facts for rows ---------------------------------------------------------------------------------------------------------- */

/** Open notes "to improve" of a text. */
export const openNotes = (data: EntryData): number => notesOf(data).filter((n) => n.state === 'open').length;

/** A delivery that has something said (recording or transcript) but no coverage, while the text has a plan. */
export const lacksCoverage = (text: LibEntry, delivery: LibEntry): boolean =>
  itemsOf(text.data, 'plan').length > 0 && coverageOf(delivery.data).length === 0 && (hasRecording(delivery) || str(delivery.data, 'transcript').trim() !== '');
