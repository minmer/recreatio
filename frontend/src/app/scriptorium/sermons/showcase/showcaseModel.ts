/**
 * THE GALLERY OF SERMONS, COMPUTED (2026-12-28; documentation/SCRIPTORIUM.md „The gallery of sermons") — pure: which sermon stands large, how the
 * others are grouped, how many at first. Drawn in `Showcase.tsx`; checked by `scripts/app-sermon-showcase-check.mjs`.
 *
 * <code>
 *   large     the chosen one (its id, the id of its published copy, its key or its title), else the newest that has already been held
 *   nowe      by date; neighbours of one series are one tile: its picture stands once, their titles below it
 *   cykle     one tile for each series, its sermons in the order of the series; then the single ones
 *   tematy    the questions the sermons answer first, then the words for topics; a sermon may stand under several
 *   rok       the seasons of the church year, in each its days in order
 * </code>
 */

import { isRevisionDraft } from '../../../library/finished';
import { str } from '../../../library/libraryKinds';
import { plainText } from '../../../library/libraryMarkup';
import { mediaOf } from '../../../library/music';
import type { TopicIssue } from '../../../cogita/boards/issueTopics';
import type { WorkModel } from '../../work/workModel';
import { secondsOf } from '../../sermon';
import { litOrder, litSeasonOf } from '../litDay';
import { groupSermons } from '../room';
import { positionOf, recordingsOf, WRITTEN_TEXT_KINDS, type Sermon, type SermonLook } from '../sermonModel';
import { COUNT, type ShowGroup } from './showcaseSettings';

/* -- Which sermons ----------------------------------------------------------------------------------------------------------------------- */

const lower = (s: string): string => s.trim().toLowerCase();

/** Sermons only: what is written and not preached (articles, devotions …) stands here when the module asks for its kind; never a draft of a new version. */
export const shownIn = (list: readonly Sermon[], kind: string): Sermon[] => list.filter((s) => !isRevisionDraft(s.text)
  && (kind.trim() !== '' || s.deliveries.length > 0 || s.kinds.length === 0 || s.kinds.some((k) => !WRITTEN_TEXT_KINDS.has(k))));

/** The large one. `list`: the newest first; `today`: `2026-12-28`; `all`: everything published here (a chosen sermon may lie outside the filters). */
export function leadOf(list: readonly Sermon[], all: readonly Sermon[], chosen: string, today: string, sourceOf: ReadonlyMap<string, string> = new Map()): Sermon | null {
  const word = lower(chosen);
  if (word !== '') {
    const id = lower(sourceOf.get(chosen.trim()) ?? word).replace(/^@/, '');
    const found = all.find((s) => lower(s.id) === id) ?? all.find((s) => lower(s.text.key ?? '') === id) ?? all.find((s) => lower(s.title) === word);
    if (found !== undefined) return found;
  }
  return list.find((s) => s.date !== '' && s.date.slice(0, 10) <= today) ?? list[0] ?? null;
}

/* -- Groups --------------------------------------------------------------------------------------------------------------------------------- */

/** A tile of the gallery: one sermon, or several of one series. */
export interface Tile {
  readonly key: string;
  readonly model: WorkModel | null;
  readonly sermons: readonly Sermon[];
}

/** By date, neighbours of one series together. A series that comes back after another sermon begins a new tile. */
export function runsOf(list: readonly Sermon[]): Tile[] {
  const out: { key: string; model: WorkModel | null; sermons: Sermon[] }[] = [];
  for (const s of list) {
    const last = out[out.length - 1];
    const model = s.places[0]?.model ?? null;
    if (model !== null && last !== undefined && last.model?.project.id === model.project.id) { last.sermons.push(s); continue; }
    out.push({ key: s.id, model, sermons: [s] });
  }
  return out;
}

export interface Section {
  readonly key: string;
  /** Empty: `season` names it, or it holds what belongs nowhere. */
  readonly title: string;
  readonly sermons: readonly Sermon[];
  readonly model?: WorkModel;
  readonly issue?: string;
  readonly season?: string;
}

export const SEASONS: readonly string[] = ['advent', 'christmas', 'ordinary', 'lent', 'holy_week', 'triduum', 'easter', 'feast'];

/** The sections of every order but „newest". What has no place in it comes last, under an empty key. */
export function sectionsOf(list: readonly Sermon[], group: Exclude<ShowGroup, 'new'>, structures: readonly WorkModel[], issues: readonly TopicIssue[] = []): Section[] {
  if (group !== 'year') {
    return groupSermons(list, group, structures, issues).map((g) => ({
      key: g.key, title: g.title, sermons: g.sermons, ...(g.model === undefined ? {} : { model: g.model }), ...(g.issue === undefined ? {} : { issue: g.issue })
    }));
  }
  const by = new Map<string, Sermon[]>();
  for (const s of list) { const at = litSeasonOf(s.litDay); by.set(at, [...(by.get(at) ?? []), s]); }
  const rank = (key: string): number => { const at = SEASONS.indexOf(key); return at < 0 ? SEASONS.length : at; };
  return [...by].sort(([a], [b]) => rank(a) - rank(b)).map(([key, sermons]) => ({
    key, title: '', sermons: key === '' ? sermons : sermons.map((s) => ({ s, at: litOrder(s.litDay) })).sort((a, b) => a.at - b.at || b.s.date.localeCompare(a.s.date)).map((x) => x.s), ...(key === '' ? {} : { season: key })
  }));
}

/* -- How many ----------------------------------------------------------------------------------------------------------------------------------- */

/** So many of a tile or a section stand there at once; the others after one tap. One more than that is shown at once: „1 more" is no help. */
export const IN_TILE = 3;
export const IN_SECTION = 4;
export const firstOf = <A>(list: readonly A[], most: number): readonly A[] => (list.length <= most + 1 ? list : list.slice(0, most));
/** The next portion of a long gallery. */
export const moreOf = (shown: number, count: number): number => shown + Math.max(COUNT, count);

/* -- Words of one sermon ------------------------------------------------------------------------------------------------------------------------ */

/** One sentence about it: from its summary, else from its outline. Never cut in the middle of a word. */
export function sentenceOf(s: Sermon, most = 220): string {
  for (const source of [str(s.text.data, 'summary'), str(s.main?.data ?? {}, 'summary'), str(s.text.data, 'konspekt')]) {
    const line = source.split('\n').map((l) => l.trim().replace(/^(\d+[.)]|[-*#]+)\s+/, '')).find((l) => l !== '') ?? '';
    const text = plainText(line).replace(/\s+/g, ' ').trim();
    if (text === '') continue;
    /* the end of a sentence: a word, a mark, a space, a capital; „św. Jan" and „w 1. Liście" are none */
    const end = /(?<=\p{L}{3}|["”»’)])[.!?…]["”»’)]?(?=\s+["„«‚(]?\p{Lu})/gu;
    let cut = text;
    for (const m of text.matchAll(end)) if (m.index >= 40) { cut = text.slice(0, m.index + m[0].length); break; }
    return cut.length <= most ? cut : `${cut.slice(0, Math.max(cut.lastIndexOf(' ', most), most - 30)).trimEnd()}…`;
  }
  return '';
}

/** The length of its recording, when it is known before it is loaded. */
export function lengthOf(s: Sermon): number | null {
  const d = s.main?.data;
  if (d === undefined) return null;
  for (const r of recordingsOf(d)) { const n = mediaOf(r.file)?.seconds; if (typeof n === 'number' && n > 0) return n; }
  return secondsOf(str(d, 'duration'));
}

export interface PlaceWords { readonly series: string; readonly level: string; readonly index: number; readonly count: number }
/** The series it belongs to, and which of how many. */
export function placeOf(s: Sermon, look: SermonLook): PlaceWords | null {
  const place = s.places[0];
  if (place === undefined) return null;
  const at = positionOf(place, look);
  return { series: str(place.model.project.data, 'title').trim(), level: at?.level ?? '', index: at?.index ?? 0, count: at?.count ?? 0 };
}
