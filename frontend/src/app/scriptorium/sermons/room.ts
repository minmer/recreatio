/**
 * DER RAUM ZUM LESEN UND HÖREN, GERECHNET (2026-12-20) — aus den Veröffentlichungen eines Skryptorium: ein 'Lookup', in dem die
 * veröffentlichten Kazania und Strukturen wie gewöhnliche Einträge stehen (dieselbe Rechnung wie im Arbeitsbereich), dazu Filter,
 * Gruppen und die Adresse. Die Vorschau „mit den Augen des Besuchers" ist derselbe Raum über noch nicht gespeicherten Fassungen.
 *
 * <code>
 *   ?lo=<kazanie>  offen        ?lm=372  Sekunde im Nagranie      ?lw=<wygłoszenie>  welches Mal
 *   ?lv=rok        Gruppen: nowe · rok (Kirchenjahr) · czytania · cykle · tematy
 *   ?lk=  ?la=  ?lt=   Rodzaj, Hörer, Thema      ?ld=  ?lc=   Tag, Lesejahr      ?lb=J 6,24-35  Stelle der Schrift
 *   ?ls=<struktura>    ?lq=  Suche
 *   ?lv=zdanie  „a sentence" (`sentence/`): does it stand here?     ?lz=<words>&lzd=<day>  only in a link somebody copied   — 2026-12-26
 *               2026-12-28 — tematy: the questions of a base that the sermons answer come first (`cogita/boards/issueTopics.ts`)
 *   ?lzg=<id>   the page of a question of a knowledge base, over the sermons here (`cogita/boards/ui/RoomIssue.tsx`)   — 2026-12-28
 *   ?lg=pl  language    ?lr=<strand>  one strand (with ?ls= read through all days)   — 2026-12-23
 * </code>
 */

import { anyOverlap, bibleKey, formatSpan, parseBible } from '../../library/bible';
import { ids, itemsOf, str, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { mediaOf } from '../../library/music';
import { topicWords, type TopicIssue } from '../../cogita/boards/issueTopics';
import { plainText } from '../../library/libraryMarkup';
import { appLang } from '../../core/i18n';
import { litDayName, litOrder, litSeasonOf } from './litDay';
import type { Publication } from './publish';
import { fold } from './transcript';
import { audienceLabel, kindLabel, sermonOf, structuresOf, type Sermon, type SermonLook } from './sermonModel';
import type { WorkModel } from '../work/workModel';
import { isBlock } from './blocks';
import { strandKeysIn, strandsOf } from './strands';
import { langOf, mayPublish } from './textFacts';

type MediaRef = NonNullable<ReturnType<typeof mediaOf>>;
const ORIGINAL_KINDS: ReadonlySet<string> = new Set(['text', 'delivery', 'project', 'node']);

export interface Room {
  readonly look: SermonLook;
  readonly sermons: readonly Sermon[];
  readonly structures: readonly WorkModel[];
  /** Ist dieser Text hier zu öffnen? */
  readonly has: (id: string) => boolean;
  /** Die öffentliche Kopie einer Datei (in einer Vorschau: das Original). */
  readonly fileOf: (ref: MediaRef) => MediaRef;
}

/**
 * 'outside': was dieser Leser sonst noch lesen kann (öffentliche Quellen, Wissen) — es geht vor der blossen Angabe.
 * 2026-12-25 (order „Circles”, package 4) — 'originals': texts, deliveries and structures that lie in this Scriptorium themselves
 * (moved here instead of published by copy); they stand in the room like the published ones, under the same address.
 */
export function roomOf(publications: readonly Publication[], outside: Lookup | null, originals: readonly LibEntry[] = []): Room {
  const entries = new Map<string, LibEntry>();
  const cites = new Map<string, LibEntry>();
  const files = new Map<string, MediaRef>();
  const held = new Map<string, LibEntry[]>();
  for (const p of publications) {
    const c = p.content;
    for (const x of 'text' in c ? [c.text, ...c.deliveries] : [c.project, ...c.nodes]) entries.set(x.id, x as LibEntry);
    if ('text' in c) held.set(c.text.id, [...c.deliveries] as LibEntry[]);
    for (const x of c.cites) cites.set(x.id, x as LibEntry);
    for (const f of p.files) files.set(f.from, { ...f.file, library: f.file.library ?? p.libraryId });
  }
  for (const x of originals) {
    if (!ORIGINAL_KINDS.has(x.kind) || entries.has(x.id)) continue;
    entries.set(x.id, x);
    if (x.kind === 'delivery') for (const text of ids(x.data, 'texts')) held.set(text, [...(held.get(text) ?? []), x]);
  }
  /* 2026-12-23 — the building blocks a sermon takes travel with it (`SermonContent.blocks`): readable, never listed or opened. */
  for (const p of publications) if ('text' in p.content) for (const x of p.content.blocks ?? []) if (!entries.has(x.id)) entries.set(x.id, x as LibEntry);
  const all = [...entries.values()];
  const look: SermonLook = {
    get: (id) => entries.get(id) ?? outside?.get(id) ?? cites.get(id),
    byKey: (key) => outside?.byKey(key),
    all: () => all,
    backlinks: (id) => held.get(id) ?? [],
    title: (entry) => (entries.has(entry.id) ? str(entry.data, 'title') : outside?.title?.(entry) ?? ''),
    texts: (id) => outside?.texts?.(id) ?? [],
    ...(outside?.heavy === undefined ? {} : { heavy: (id: string) => outside.heavy!(id) })
  };
  /* 2026-12-23 — every kind of text (articles, devotions, booklet days …), never a block, never someone else's quoted text. */
  const readable = (e: LibEntry | undefined): boolean => e !== undefined && e.kind === 'text' && !isBlock(e) && mayPublish(e.data);
  const sermons = all.filter(readable).map((e) => sermonOf(e, look)).sort((a, b) => (b.date || '0').localeCompare(a.date || '0') || a.title.localeCompare(b.title));
  /* Every published structure — also a booklet whose days are not sermons. */
  const structures = new Map(structuresOf(look).map((m) => [m.project.id, m]));
  for (const s of sermons) for (const place of s.places) if (!structures.has(place.model.project.id)) structures.set(place.model.project.id, place.model);
  return { look, sermons, structures: [...structures.values()], has: (id) => readable(entries.get(id)), fileOf: (ref) => files.get(ref.file) ?? ref };
}

/* -- 2026-12-23: the whole archive — language, strands, origin, fiction ------------------------------------------------------- */

/** The kinds of the rest of an author's archive (not sermons): their label stands on the row. */
export const ARCHIVE_KINDS: readonly string[] = ['article', 'devotion', 'meditation', 'catechesis', 'interview', 'booklet'];

/** The language of a text: its own, else that of its structure. */
export function langOfSermon(s: Sermon): string {
  return langOf(s.text.data, s.places.map((p) => str(p.model.project.data, 'lang')).find((l) => l.trim() !== '') ?? '');
}

/** The strands its text is written in (`## … {strand=key}`). */
const strandWords = new WeakMap<LibEntry, readonly string[]>();
export function strandsOfSermon(s: Sermon): readonly string[] {
  let found = strandWords.get(s.text);
  if (found === undefined) { found = strandKeysIn(str(s.text.data, 'body')); strandWords.set(s.text, found); }
  return found;
}

/** The name of a strand as a structure of this room names it — else its key. */
export function strandName(key: string, structures: readonly WorkModel[]): string {
  for (const m of structures) { const one = strandsOf(m.project.data).find((x) => x.key === key); if (one !== undefined && one.name !== '') return one.name; }
  return key;
}

/** A language code in words of the app („polski", „Deutsch" → in the app's language). */
export function langName(code: string): string {
  if (code === '') return '';
  try { return new Intl.DisplayNames([appLang()], { type: 'language' }).of(code) ?? code; } catch { return code; }
}

/** The structures of the room that have days written in this strand. */
export function structuresWithStrand(room: Room, key: string): WorkModel[] {
  return room.structures.filter((m) => [...m.nodes.values()].some((n) => n.text !== null && room.has(n.text) && strandKeysIn(str(room.look.get(n.text)?.data ?? {}, 'body')).includes(key)));
}

/* -- Filter und Adresse ---------------------------------------------------------------------------------------- */

export const ROOM_VIEWS = ['new', 'year', 'readings', 'series', 'topics'] as const;
export type RoomView = (typeof ROOM_VIEWS)[number];
/** 2026-12-26 — an order of the list, or the page „does this sentence stand here?". */
export type RoomMode = RoomView | 'sentence';
/** Im JSON der Seite und in der Adresse polnisch, wie bei den anderen Bausteinen. */
const VIEW_WORDS: Readonly<Record<RoomMode, string>> = { new: 'nowe', year: 'rok', readings: 'czytania', series: 'cykle', topics: 'tematy', sentence: 'zdanie' };
export const viewWord = (view: RoomMode): string => VIEW_WORDS[view];
export const viewOf = (word: string | null | undefined): RoomMode | null => ([...ROOM_VIEWS, 'sentence'] as const).find((v) => VIEW_WORDS[v] === word?.trim().toLowerCase() || v === word) ?? null;

export interface RoomFilter {
  readonly kind: string;
  readonly audience: string;
  readonly topic: string;
  readonly day: string;
  readonly cycle: string;
  readonly bible: string;
  readonly series: string;
  readonly query: string;
  /** 2026-12-23 — the language (`?lg=de`) and a strand of the booklets (`?lr=slowa-mszy`). */
  readonly lang: string;
  readonly strand: string;
}
export const NO_FILTER: RoomFilter = { kind: '', audience: '', topic: '', day: '', cycle: '', bible: '', series: '', query: '', lang: '', strand: '' };
export const FILTER_PARAMS: Readonly<Record<keyof RoomFilter, string>> = { kind: 'lk', audience: 'la', topic: 'lt', day: 'ld', cycle: 'lc', bible: 'lb', series: 'ls', query: 'lq', lang: 'lg', strand: 'lr' };

/** Die Worte eines Kazanie zum Suchen — einmal gefaltet. */
const words = new WeakMap<LibEntry, string>();
export function searchText(s: Sermon): string {
  let found = words.get(s.text);
  if (found === undefined) {
    const d = s.text.data;
    found = ` ${fold([
      s.title, str(d, 'subtitle'), str(d, 'summary'), s.occasion, s.where, s.readings, s.litDay === '' ? '' : litDayName(s.litDay, s.litTitle), ...s.kinds.map(kindLabel), ...s.audience.map(audienceLabel), ...s.topics,
      plainText(str(d, 'konspekt')), plainText(str(d, 'body')), ...itemsOf(d, 'plan').map((p) => plainText(str(p, 'text'))), ...s.deliveries.map((x) => plainText(str(x.data, 'transcript'))),
      ...s.places.map((p) => str(p.model.project.data, 'title'))
    ].join(' '))} `;
    words.set(s.text, found);
  }
  return found;
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** 'skip': ohne diesen einen Filter — so zählt die Auswahl, was jede andere Wahl brächte. */
export function filterSermons(list: readonly Sermon[], f: RoomFilter, skip?: keyof RoomFilter): Sermon[] {
  const on = (key: keyof RoomFilter): string => (key === skip ? '' : f[key].trim());
  const spans = parseBible(on('bible'));
  const query = fold(on('query')).split(' ').filter((w) => w !== '');
  return list.filter((s) => (on('kind') === '' || s.kinds.some((x) => same(x, f.kind))) && (on('audience') === '' || s.audience.some((x) => same(x, f.audience)))
    && (on('topic') === '' || s.topics.some((x) => same(x, f.topic))) && (on('day') === '' || s.litDay === f.day) && (on('cycle') === '' || s.litCycle === f.cycle)
    && (on('series') === '' || s.places.some((p) => p.model.project.id === f.series))
    && (on('bible') === '' || (spans.length > 0 ? anyOverlap(s.spans, spans) : searchText(s).includes(fold(f.bible))))
    && (on('lang') === '' || same(langOfSermon(s), f.lang)) && (on('strand') === '' || strandsOfSermon(s).includes(f.strand))
    && query.every((w) => searchText(s).includes(w)));
}

export interface Choice { readonly value: string; readonly label: string; readonly count: number }

/** Was man in einem Filter wählen kann, mit der Zahl, die übrig bliebe. */
export function choicesFor(list: readonly Sermon[], f: RoomFilter, key: 'kind' | 'audience' | 'topic' | 'day' | 'cycle' | 'series' | 'lang' | 'strand', structures: readonly WorkModel[] = []): Choice[] {
  const rows = filterSermons(list, f, key);
  const out = new Map<string, { label: string; count: number; sort: string }>();
  const add = (value: string, label: string, sort = label) => {
    if (value === '') return;
    const at = key === 'topic' ? value.toLowerCase() : value;
    const was = out.get(at);
    out.set(at, { label: was?.label ?? label, count: (was?.count ?? 0) + 1, sort: was?.sort ?? sort });
  };
  for (const s of rows) {
    if (key === 'kind') s.kinds.forEach((k) => add(k, kindLabel(k)));
    else if (key === 'audience') s.audience.forEach((k) => add(k, audienceLabel(k)));
    else if (key === 'topic') s.topics.forEach((k) => add(k, k));
    else if (key === 'day') add(s.litDay, litDayName(s.litDay, s.litTitle), String(Math.round(litOrder(s.litDay) * 10)).padStart(7, '0'));
    else if (key === 'cycle') add(s.litCycle, s.litCycle);
    else if (key === 'lang') add(langOfSermon(s), langName(langOfSermon(s)));
    else if (key === 'strand') strandsOfSermon(s).forEach((k) => add(k, strandName(k, structures.length > 0 ? structures : s.places.map((p) => p.model))));
    else new Set(s.places.map((p) => p.model)).forEach((m) => add(m.project.id, str(m.project.data, 'title')));
  }
  return [...out].map(([value, v]) => ({ value, label: v.label, count: v.count, sort: v.sort })).sort((a, b) => a.sort.localeCompare(b.sort)).map(({ value, label, count }) => ({ value, label, count }));
}

/* -- Gruppen -------------------------------------------------------------------------------------------------------- */

export interface Group { readonly key: string; readonly title: string; readonly sermons: readonly Sermon[]; readonly model?: WorkModel; /** 2026-12-28 — in the view of topics: the group is this question of a base. */ readonly issue?: string }

/** Die Liste in der gewählten Ordnung. Was keine Stelle hat (kein Tag, keine Czytania, kein Thema), steht zuletzt unter ''. */
export function groupSermons(list: readonly Sermon[], view: RoomView, structures: readonly WorkModel[], issues: readonly TopicIssue[] = []): Group[] {
  const wordsOf = topicWords(issues);
  const groups = new Map<string, { title: string; sort: string; sermons: Sermon[]; model?: WorkModel }>();
  const add = (key: string, title: string, sort: string, s: Sermon, model?: WorkModel) => {
    let g = groups.get(key);
    if (g === undefined) { g = { title, sort, sermons: [], ...(model === undefined ? {} : { model }) }; groups.set(key, g); }
    if (!g.sermons.includes(s)) g.sermons.push(s);
  };
  for (const s of list) {
    if (view === 'new') add(s.date.slice(0, 4), s.date.slice(0, 4), String(9999 - Number(s.date.slice(0, 4) || 0)), s);
    else if (view === 'year') add(s.litDay, s.litDay === '' ? '' : litDayName(s.litDay, s.litTitle), s.litDay === '' ? '~' : String(Math.round(litOrder(s.litDay) * 10)).padStart(7, '0'), s);
    else if (view === 'readings') {
      if (s.spans.length === 0) add('', '', '~', s);
      for (const span of s.spans) { const at = formatSpan(span, 'pl', true); add(at, at, bibleKey(at), s); }
    } else if (view === 'topics') {
      /* 2026-12-28 — one list: the questions first (a space sorts before every letter), then the remaining words */
      const words = wordsOf(s.topics, s.text.data);
      if (words.length === 0) add('', '', '~', s);
      for (const w of words) add(w.key, w.title, w.issue === undefined ? w.key : ` ${fold(w.title)}`, s);
    } else {
      if (s.places.length === 0) add('', '', '~', s);
      for (const p of s.places) add(p.model.project.id, str(p.model.project.data, 'title'), fold(str(p.model.project.data, 'title')), s, p.model);
    }
  }
  if (view === 'series') {
    /* In einer Struktur zählt ihre Reihenfolge, nicht das Datum; die zuletzt gehaltene zuerst. */
    const newest = (g: { sermons: Sermon[] }) => g.sermons.reduce((m, s) => (s.date > m ? s.date : m), '');
    for (const g of groups.values()) {
      if (g.model === undefined) continue;
      const walk: string[] = [];
      const go = (nodes: WorkModel['roots']): void => nodes.forEach((n) => { if (n.text !== null) walk.push(n.text); go(n.children); });
      go(g.model.roots);
      g.sermons.sort((a, b) => walk.indexOf(a.id) - walk.indexOf(b.id));
    }
    return [...groups].sort(([, a], [, b]) => (a.sort === '~' ? 1 : b.sort === '~' ? -1 : newest(b).localeCompare(newest(a)))).map(([key, g]) => ({ key, title: g.title, sermons: g.sermons, model: structures.find((m) => m.project.id === key) }));
  }
  /* Was keinen Platz hat („~"), steht am Ende: `localeCompare` allein setzt das Zeichen VOR die Ziffern. */
  const first = (g: { sort: string }): number => (g.sort.startsWith(' ') ? 0 : g.sort === '~' ? 2 : 1);
  return [...groups].sort(([, a], [, b]) => first(a) - first(b) || a.sort.localeCompare(b.sort)).map(([key, g]) => ({ key, title: g.title, sermons: g.sermons, ...(view === 'topics' && key.startsWith('@') ? { issue: key.slice(1) } : {}) }));
}

/** Unter welchem Abschnitt des Kirchenjahrs eine Gruppe steht. */
export const seasonOfGroup = (g: Group): string => litSeasonOf(g.key);

/** Die eigenen Texte, auf die ein Kazanie zeigt und die hier niemand öffnen kann — für den, der veröffentlicht. */
export function closedRefs(s: Sermon, room: Room): string[] {
  return [...itemsOf(s.text.data, 'parallels'), ...itemsOf(s.text.data, 'materials')].flatMap((i) => ids(i, 'ref')).filter((id) => room.look.get(id) === undefined);
}
