/**
 * THE SHELF, COUNTED (2026-12-25, common goal package 6) — what the Library shows of my own finished things, from every
 * Scriptorium I read (my own and the groups' I write for), without a browser:
 *
 * <code>
 *   part        one Scriptorium as the shelf sees it: its sermons, texts, structures, places of service, indexes — and which
 *               of its items are finished (`library/finished.ts`); an edition stands at its original, never twice
 *   Temat       the index with entrance `theme` (my questions): a question → its chapters (child nodes with their text, ▶ where
 *               a delivery has a recording), then sermons, booklets and articles that share a topic with it
 *   Dla kogo    the index with entrance `occasion`; without one, the audiences the finished texts carry
 *   Dzień       today and the coming Sunday first, each with everything of that day of the church year from all years; then the
 *               whole year in its order (`litOrder`); a day's page shows the years beside each other
 *   Droga       the places of service (`homeModel.drogaOf`), with filters for series, booklets, articles and films
 *   Songbooks   the finished selections of songs, texts and hours (2026-12-27)
 *   search      one search: finished things first, then what lies in the workshop (`searchArchive`), then books and sources
 * </code>
 *
 * An entrance without content has no line, and does not appear. Pure — `scripts/app-shelf-check.mjs`.
 */

import { fold } from '../../scriptorium/sermons/transcript';
import { topicWords, type TopicIssue } from '../../cogita/boards/issueTopics';
import { isFinished, isRevisionDraft } from '../finished';
import { ids, str, tagsOf, type LibEntry, type Lookup } from '../libraryKinds';
import { isBlock } from '../../scriptorium/sermons/blocks';
import { archiveItems, drogaOf, searchArchive, WRITTEN_KINDS, type ArchiveItem, type SearchHit, type StationPart } from '../../scriptorium/sermons/home/homeModel';
import { issuesOfText } from '../../scriptorium/sermons/passages/passages';
import { litOrder } from '../../scriptorium/sermons/litDay';
import { hasRecording, sermonsIn, structuresOf, type DayOf, type Sermon, type SermonLook } from '../../scriptorium/sermons/sermonModel';
import { stationsIn, type Station } from '../../scriptorium/sermons/stations';
import { isSongbook } from '../../scriptorium/songbook/kind';
import { readWork, type WorkModel, type WorkNode } from '../../scriptorium/work/workModel';

export const ENTRANCES = ['temat', 'dzien', 'dla-kogo', 'droga', 'spiewniki'] as const;
export type Entrance = (typeof ENTRANCES)[number];
export const isEntrance = (word: string | undefined): word is Entrance => (ENTRANCES as readonly string[]).includes(word ?? '');

/** One Scriptorium as the shelf sees it. */
export interface ShelfPart {
  readonly libraryId: string;
  readonly name: string;
  readonly look: SermonLook;
  readonly sermons: readonly Sermon[];
  readonly byId: ReadonlyMap<string, Sermon>;
  readonly structures: readonly WorkModel[];
  readonly stations: readonly Station[];
  /** Every item of the archive (sermons and other texts), newest first. */
  readonly items: readonly ArchiveItem[];
  /** The finished ones — what the shelf shows. */
  readonly finished: readonly ArchiveItem[];
  /** The liturgical day of an item (its own for a sermon, else by its date). */
  readonly dayOf: (item: ArchiveItem) => string;
  readonly indexes: readonly WorkModel[];
  /** The finished explanations (`use: block`): never sermons or loose texts, but they open a theme and the search finds them. */
  readonly explanations: readonly ArchiveItem[];
  /** 2026-12-27 — the finished songbooks (selections of songs, texts and hours). */
  readonly songbooks: readonly LibEntry[];
}

export function shelfPart(look: SermonLook, library: { readonly libraryId: string; readonly name: string }, dayOf: DayOf): ShelfPart {
  const sermons = sermonsIn(look, dayOf);
  const texts = look.all().filter((e) => e.kind === 'text' && !isBlock(e) && !isRevisionDraft(e));
  const items = archiveItems(sermons, texts, look);
  const delivered = new Set<string>();
  for (const e of look.all()) if (e.kind === 'delivery') for (const id of ids(e.data, 'texts')) delivered.add(id);
  const finished = items.filter((i) => isFinished(i.entry, look, delivered));
  const explanations: ArchiveItem[] = look.all().filter((e) => isBlock(e) && !isRevisionDraft(e) && isFinished(e, look, delivered)).map((e) => ({
    id: e.id, entry: e, sermon: null, title: str(e.data, 'title').trim(), date: '', kinds: [], topics: tagsOf(e.data, 'topics'), audience: tagsOf(e.data, 'audience'), structures: [], preached: false
  }));
  const days = new Map<string, string>();
  const itemDay = (i: ArchiveItem): string => {
    const hit = days.get(i.id);
    if (hit !== undefined) return hit;
    const day = i.sermon !== null ? i.sermon.litDay : (str(i.entry.data, 'litDay').trim() || (i.date === '' ? '' : dayOf(i.date)?.key ?? ''));
    days.set(i.id, day);
    return day;
  };
  const indexes = look.all().filter((e) => e.kind === 'project' && str(e.data, 'projectType') === 'index' && !isRevisionDraft(e)).map((p) => readWork(p, look));
  return {
    libraryId: library.libraryId, name: library.name, look, sermons, byId: new Map(sermons.map((s) => [s.id, s])), structures: structuresOf(look),
    stations: stationsIn(look), items, finished, dayOf: itemDay, indexes, explanations,
    songbooks: look.all().filter((e) => isSongbook(e) && !isRevisionDraft(e) && isFinished(e, look, delivered))
  };
}

/* -- Temat and Dla kogo: an index ---------------------------------------------------------------------------------------------- */

/** The index of an entrance (`theme` for Temat, `occasion` for Dla kogo) — one per entrance (`archiveChecks.ts` warns otherwise). */
export const indexOf = (part: ShelfPart, entrance: 'theme' | 'occasion'): WorkModel | undefined =>
  part.indexes.find((m) => (str(m.project.data, 'entrance') || 'theme') === entrance);

export interface Chapter {
  readonly node: WorkNode;
  /** The explanation: the chapter's text, when it is finished. */
  readonly item: ArchiveItem | null;
  /** The delivery to play (▶), when it has a recording. */
  readonly play: LibEntry | null;
}

export interface QuestionPage {
  readonly model: WorkModel;
  readonly node: WorkNode;
  readonly intro: string;
  readonly chapters: readonly Chapter[];
  readonly sermons: readonly ArchiveItem[];
  readonly booklets: readonly ArchiveItem[];
  readonly articles: readonly ArchiveItem[];
  /** What this question points at in a knowledge base (`about`): „Ucz się" (joint 9). */
  readonly about: readonly string[];
}

const sameWords = (a: readonly string[], b: readonly string[]): boolean => {
  const set = new Set(a.map((w) => fold(w).trim()).filter((w) => w !== ''));
  return b.some((w) => set.has(fold(w).trim()));
};

const isBooklet = (i: ArchiveItem, part: ShelfPart): boolean =>
  i.kinds.includes('booklet') || i.structures.some((id) => str(part.look.get(id)?.data ?? {}, 'projectType') === 'booklet');

/** The finished item behind a node's text. */
const itemOf = (part: ShelfPart, id: string | null): ArchiveItem | null =>
  (id === null ? null : part.finished.find((i) => i.id === id) ?? part.explanations.find((i) => i.id === id) ?? null);

/** The newest delivery of a text that has a recording. */
export function playable(item: ArchiveItem | null): LibEntry | null {
  if (item === null || item.sermon === null) return null;
  return item.sermon.deliveries.find(hasRecording) ?? null;
}

/** One question (or occasion) of an index: its chapters, then the sermons, booklets and articles that share a topic with it. */
export function questionPage(part: ShelfPart, model: WorkModel, nodeId: string): QuestionPage | null {
  const node = model.nodes.get(nodeId);
  if (node === undefined) return null;
  const data = part.look.get(node.id)?.data ?? {};
  const chapters: Chapter[] = [...node.children].sort((a, b) => a.order - b.order).map((child) => {
    const item = itemOf(part, child.text);
    return { node: child, item, play: playable(item) };
  });
  const inChapters = new Set(chapters.map((c) => c.item?.id).filter((x): x is string => x !== undefined));
  const words = [...tagsOf(data, 'topics'), node.title];
  const about = ids(data, 'about');
  const related = part.finished.filter((i) => !inChapters.has(i.id) && i.id !== node.text
    && (sameWords(words, i.topics) || (about.length > 0 && ids(i.entry.data, 'about').some((a) => about.includes(a)))));
  return {
    model, node, intro: str(data, 'intro'), chapters, about,
    sermons: related.filter((i) => i.preached),
    booklets: related.filter((i) => !i.preached && isBooklet(i, part)),
    articles: related.filter((i) => !i.preached && !isBooklet(i, part))
  };
}

/** The questions of an index, in order, each with how much is behind it. */
export function questionsOf(part: ShelfPart, model: WorkModel): { readonly node: WorkNode; readonly count: number }[] {
  return [...model.roots].sort((a, b) => a.order - b.order).map((node) => {
    const page = questionPage(part, model, node.id);
    return { node, count: page === null ? 0 : page.chapters.filter((c) => c.item !== null).length + page.sermons.length + page.booklets.length + page.articles.length };
  });
}

export interface Theme {
  /** The folded word (the address `t:<key>`). */
  readonly key: string;
  readonly title: string;
  readonly explanations: readonly ArchiveItem[];
  readonly sermons: readonly ArchiveItem[];
  readonly booklets: readonly ArchiveItem[];
  readonly articles: readonly ArchiveItem[];
  readonly count: number;
  /** 2026-12-28 — it is a question of a base with boards: there all answers to it stand beside each other. */
  readonly issue?: { readonly id: string; readonly library: string };
}

/**
 * 2026-12-25 — Temat without a list made by hand: the topics my finished texts carry (explanations included), the most used
 * first, then A–Z. A new sermon brings its topics along; an index (`projectType: index`) still wins when there is one, but
 * nothing needs it. 2026-12-28 — one list with the questions my texts answer: they come first, and a topic word that is one of
 * their names is not listed beside them (key `@<id>`).
 */
export function themesOf(part: ShelfPart, issues: readonly TopicIssue[] = []): Theme[] {
  const wordsOf = topicWords(issues);
  const by = new Map<string, { title: string; issue?: TopicIssue; explanations: ArchiveItem[]; sermons: ArchiveItem[]; booklets: ArchiveItem[]; articles: ArchiveItem[] }>();
  const put = (i: ArchiveItem, list: 'explanations' | 'sermons' | 'booklets' | 'articles'): void => {
    for (const { key, ...word } of wordsOf(i.topics, i.entry.data)) {
      const theme = by.get(key) ?? { ...word, explanations: [], sermons: [], booklets: [], articles: [] };
      theme[list].push(i);
      by.set(key, theme);
    }
  };
  for (const i of part.explanations) put(i, 'explanations');
  for (const i of part.finished) put(i, i.preached ? 'sermons' : isBooklet(i, part) ? 'booklets' : 'articles');
  return [...by.entries()].map(([key, x]) => ({ key, ...x, count: x.explanations.length + x.sermons.length + x.booklets.length + x.articles.length }))
    .sort((a, b) => Number(b.issue !== undefined) - Number(a.issue !== undefined) || b.count - a.count || a.title.localeCompare(b.title));
}

/** Dla kogo without an occasion index: the audiences the finished texts carry, the most used first. */
export function audiencesOf(part: ShelfPart): { readonly value: string; readonly items: readonly ArchiveItem[] }[] {
  const by = new Map<string, ArchiveItem[]>();
  for (const i of part.finished) for (const a of i.audience) by.set(a, [...(by.get(a) ?? []), i]);
  return [...by.entries()].map(([value, items]) => ({ value, items })).sort((a, b) => b.items.length - a.items.length || a.value.localeCompare(b.value));
}

/* -- Dzień ---------------------------------------------------------------------------------------------------------------------- */

export interface DayGroup {
  readonly day: string;
  readonly order: number;
  /** Newest year first, each with its items. */
  readonly years: readonly { readonly year: string; readonly items: readonly ArchiveItem[] }[];
  readonly count: number;
}

/** Every day of the church year that has something, in the order of the year, the years of each beside each other. */
export function dayGroups(parts: readonly ShelfPart[]): DayGroup[] {
  const by = new Map<string, ArchiveItem[]>();
  for (const part of parts) for (const i of part.finished) {
    const day = part.dayOf(i);
    if (day !== '') by.set(day, [...(by.get(day) ?? []), i]);
  }
  return [...by.entries()].map(([day, items]) => {
    const years = new Map<string, ArchiveItem[]>();
    for (const i of items) years.set(i.date.slice(0, 4), [...(years.get(i.date.slice(0, 4)) ?? []), i]);
    return {
      day, order: litOrder(day), count: items.length,
      years: [...years.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) => ({ year, items: list }))
    };
  }).sort((a, b) => a.order - b.order || a.day.localeCompare(b.day));
}

const pad = (n: number): string => String(n).padStart(2, '0');
const isoOf = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Today and the coming Sunday (today, when today is a Sunday), as dates. */
export function todayAndSunday(today: string): { readonly today: string; readonly sunday: string } {
  const d = new Date(`${today}T12:00:00`);
  const next = new Date(d);
  next.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return { today, sunday: isoOf(next) };
}

/** The days that open Dzień: today's and the coming Sunday's day of the church year (once, when they are the same). */
export function firstDays(today: string, dayOf: DayOf): { readonly date: string; readonly day: string }[] {
  const { sunday } = todayAndSunday(today);
  const out: { date: string; day: string }[] = [];
  for (const date of [today, sunday]) {
    const day = dayOf(date)?.key ?? '';
    if (day !== '' && !out.some((x) => x.day === day)) out.push({ date, day });
  }
  return out;
}

/* -- Droga ---------------------------------------------------------------------------------------------------------------------- */

export const DROGA_FILTERS = ['all', 'series', 'booklets', 'articles', 'films'] as const;
export type DrogaFilter = (typeof DROGA_FILTERS)[number];
export const isDrogaFilter = (w: string | undefined): w is DrogaFilter => (DROGA_FILTERS as readonly string[]).includes(w ?? '');

const isVideo = (d: LibEntry): boolean => str(d.data, 'video') !== ''
  || (Array.isArray(d.data.recordings) && d.data.recordings.some((r) => typeof r === 'object' && r !== null && /^video\//.test(String((r as { file?: { mime?: unknown } }).file?.mime ?? ''))));

/** The finished items a filter of Droga keeps. */
export function drogaItems(part: ShelfPart, filter: DrogaFilter): ArchiveItem[] {
  switch (filter) {
    case 'series': return part.finished.filter((i) => i.structures.length > 0);
    case 'booklets': return part.finished.filter((i) => isBooklet(i, part));
    case 'articles': return part.finished.filter((i) => !i.preached && !isBooklet(i, part) && i.kinds.some((k) => WRITTEN_KINDS.has(k) || k === 'article'));
    case 'films': return part.finished.filter((i) => (i.sermon?.deliveries ?? []).some(isVideo));
    default: return [...part.finished];
  }
}

export const drogaParts = (part: ShelfPart, filter: DrogaFilter): StationPart[] => drogaOf(part.stations, drogaItems(part, filter), filter === 'all' || filter === 'series' ? part.structures : []);

/* -- The lines of the entrances ------------------------------------------------------------------------------------------------- */

export interface EntranceLine {
  readonly entrance: Entrance;
  /** What is behind it, for the line: counts by kind. */
  readonly count: number;
  readonly words: Readonly<Record<string, number | string>>;
}

/** One line per entrance that has content; an entrance without content is left out. */
export function entranceLines(parts: readonly ShelfPart[], today: string, dayOf: DayOf): EntranceLine[] {
  const out: EntranceLine[] = [];
  const themes = parts.flatMap((p) => { const m = indexOf(p, 'theme'); return m === undefined ? [] : questionsOf(p, m); });
  if (themes.length > 0) out.push({ entrance: 'temat', count: themes.length, words: { questions: themes.length, filled: themes.filter((q) => q.count > 0).length } });
  else {
    const words = new Set(parts.flatMap((p) => themesOf(p).map((x) => x.key))).size;
    /* texts without a topic word, but with a question of a base: the entrance is there all the same */
    const topics = words > 0 ? words : new Set(parts.flatMap((p) => p.finished.flatMap((i) => issuesOfText(i.entry.data).filter((x) => !x.proposed).map((x) => x.issue)))).size;
    if (topics > 0) out.push({ entrance: 'temat', count: topics, words: { topics } });
  }
  const groups = dayGroups(parts);
  if (groups.length > 0) {
    const first = firstDays(today, dayOf)[0];
    const now = first === undefined ? undefined : groups.find((g) => g.day === first.day);
    out.push({ entrance: 'dzien', count: groups.length, words: { days: groups.length, today: now?.count ?? 0 } });
  }
  const occasions = parts.flatMap((p) => { const m = indexOf(p, 'occasion'); return m === undefined ? [] : questionsOf(p, m); });
  const audiences = occasions.length > 0 ? 0 : new Set(parts.flatMap((p) => audiencesOf(p).map((a) => a.value))).size;
  if (occasions.length > 0) out.push({ entrance: 'dla-kogo', count: occasions.length, words: { occasions: occasions.length } });
  else if (audiences > 0) out.push({ entrance: 'dla-kogo', count: audiences, words: { audiences } });
  const stations = parts.reduce((n, p) => n + p.stations.length, 0);
  const finished = parts.reduce((n, p) => n + p.finished.length, 0);
  if (stations > 0 || finished > 0) out.push({ entrance: 'droga', count: stations, words: { stations, texts: finished } });
  const songbooks = parts.reduce((n, p) => n + p.songbooks.length, 0);
  if (songbooks > 0) out.push({ entrance: 'spiewniki', count: songbooks, words: { songbooks } });
  return out;
}

/* -- One search ----------------------------------------------------------------------------------------------------------------- */

export interface ShelfHit { readonly part: ShelfPart; readonly hit: SearchHit }

/** Finished things first, then what lies in the workshop; each in the order `searchArchive` gives. */
export function shelfSearch(query: string, parts: readonly ShelfPart[], limit = 80): { readonly finished: readonly ShelfHit[]; readonly workshop: readonly ShelfHit[] } {
  const finished: ShelfHit[] = [];
  const workshop: ShelfHit[] = [];
  for (const part of parts) {
    const done = new Set(part.finished.map((i) => i.id));
    for (const i of part.explanations) done.add(i.id);
    for (const hit of searchArchive(query, [...part.explanations, ...part.items], limit)) (done.has(hit.item.id) ? finished : workshop).push({ part, hit });
  }
  return { finished: finished.slice(0, limit), workshop: workshop.slice(0, limit) };
}

/** Books and sources, quotations, music, people: what the Library's own search finds there. */
export function bookHits<S extends Lookup & { readonly libraryId: string; search(query: string): LibEntry[] }>(query: string, stores: readonly S[], limit = 30): { readonly entry: LibEntry; readonly store: S }[] {
  if (fold(query).trim().length < 2) return [];
  return stores.flatMap((store) => store.search(query).map((entry) => ({ entry, store }))).slice(0, limit);
}
