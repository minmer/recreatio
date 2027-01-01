/**
 * FETCHING — THE SAME PASSAGE IN THE OPEN LIBRARIES: every edition of Scripture whose text this reader has here, and the psalm of the breviary. These are
 * the first step of the ladder and stand before anything from a website. Only what already arrived is looked at.
 */
import { formatSpan, type BibleSpan } from '../bible';
import { hebrewToGreekPsalm } from '../locations';
import { finderOf } from '../sourceFind';
import { textPlace, textsOfWork, type TextLink } from '../sourceText';
import { ids, str, workTitle, type LibEntry, type Lookup } from '../libraryKinds';
import { placeText } from '../liturgy/resources';
import { divisionLines } from '../versions/divide';
import { liturgyText } from '../versions/version';
import type { LibraryStore } from '../libraryStore';
import type { Had } from './shelf';

export interface OwnText extends Had { readonly look: Lookup; /** One for each chapter of the place. */ readonly links: readonly TextLink[] }
export interface OwnPsalm { readonly id: string; readonly title: string; readonly name: string; /** The whole psalm, although only some verses were asked for. */ readonly more: boolean; readonly lines: readonly string[] }

/** One span for each chapter: a chapter is what a text keeps together. */
export const byChapter = (spans: readonly BibleSpan[]): BibleSpan[] => spans.flatMap((s) => {
  const last = Math.min(s.to.c, s.from.c + 9);
  return Array.from({ length: Math.max(1, last - s.from.c + 1) }, (_, i): BibleSpan => {
    const c = s.from.c + i;
    return { book: s.book, from: { c, v: c === s.from.c ? s.from.v : null }, to: { c, v: c === s.to.c ? s.to.v : null } };
  });
});

const isScripture = (e: LibEntry): boolean => e.kind === 'work' && str(e.data, 'workType') === 'bible';

/** The place as an edition with the Greek counting of the psalms prints it; `null`: it has no single place there. */
function greekSpan(s: BibleSpan): BibleSpan | null {
  if (s.book !== 'Ps') return s;
  const from = hebrewToGreekPsalm(s.from.c, s.from.v), to = hebrewToGreekPsalm(s.to.c, s.to.v);
  return from === null || to === null || from.c !== to.c ? null : { book: s.book, from: { ...s.from, ...from }, to: { ...s.to, ...to } };
}

/** Editions that have all of the place. A place is asked for in the counting of the edition, because it is read in that counting. */
export function ownTexts(stores: readonly LibraryStore[], spans: readonly BibleSpan[]): OwnText[] {
  const seen = new Set<string>(), chapters = byChapter(spans);
  if (chapters.length === 0) return [];
  const say = (all: readonly (BibleSpan | null)[]): string[] | null => (all.every((s): s is BibleSpan => s !== null) ? all.map((s) => formatSpan(s, 'pl', true)) : null);
  const hebrew = say(chapters)!, greek = say(chapters.map(greekSpan));
  return stores.flatMap((store) => store.all().flatMap((work): OwnText[] => {
    if (!isScripture(work) || seen.has(work.id)) return [];
    seen.add(work.id);
    const countings = new Set(textsOfWork(finderOf(store), work.id).map((x) => x.manifest.edition.psalms ?? 'hebrew'));
    /* two texts of one work that count differently: no place would be certain */
    const places = countings.size > 1 ? null : countings.has('greek') ? greek : hebrew;
    if (places === null) return [];
    const links = places.map((p) => textPlace(store, finderOf(store), work.id, p));
    /* a text of another edition is found under its own name */
    if (!links.every((l): l is TextLink => l !== null && l.status === 'found' && l.edition === undefined)) return [];
    return [{ id: work.id, title: workTitle(work.data), isbn: str(work.data, 'isbn'), look: store, links }];
  }));
}

/** The psalm as the breviary has it: whole, in its lines. Its numbers count strophes, so none is shown. */
export function ownPsalms(stores: readonly LibraryStore[], spans: readonly BibleSpan[]): OwnPsalm[] {
  const asked = new Map(byChapter(spans).filter((s) => s.book === 'Ps').map((s) => [s.from.c, s]));
  if (asked.size === 0) return [];
  const works = new Map<string, number>();
  for (const store of stores) for (const e of store.all()) {
    if (e.kind !== 'lit_work') continue;
    const raw = placeText(Object.fromEntries(Object.entries(e.data).filter(([k]) => !k.startsWith('_')))).raw as { work_type?: unknown; numbering_systems?: { hebrew?: unknown } }, n = Number(raw.numbering_systems?.hebrew);
    if (raw.work_type === 'psalm' && asked.has(n)) works.set(e.id, n);
  }
  if (works.size === 0) return [];
  const seen = new Set<string>();
  return stores.flatMap((store) => store.all().flatMap((e): (OwnPsalm & { whole: boolean })[] => {
    if (e.kind !== 'lit_text' || seen.has(e.id)) return [];
    const n = ids(e.data, '_refs').map((id) => works.get(id)).find((x) => x !== undefined);
    if (n === undefined || str(e.data, 'resource_type') !== 'psalm') return [];
    const got = liturgyText(e.data);
    if (got === null) return [];
    seen.add(e.id);
    const drawn = got.divisions[0] === undefined ? null : divisionLines(got.text, got.rev, got.divisions[0], { counted: true });
    const lines = (drawn ?? []).filter((l) => l.kind === 'text').map((l) => l.segs.map((s) => s.text).join('').trim()).filter((x) => x !== '');
    const edition = ids(e.data, '_refs').map((id) => store.get(id)).find((x) => x?.kind === 'lit_edition');
    return [{ id: e.id, title: str(e.data, 'title') || `Ps ${n}`, name: edition === undefined ? '' : str(edition.data, 'title'), more: asked.get(n)!.from.v !== null, lines: lines.length > 0 ? lines : got.text.split(/\n+/), whole: e.data.complete !== false }];
  })).sort((a, b) => Number(b.whole) - Number(a.whole)).slice(0, 3);
}
