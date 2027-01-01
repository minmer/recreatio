/**
 * FOOTNOTES — ONE FUNCTION FOR EVERY STYLE. `cite('notes', …)` is the practice of the Polish humanities, for everything that existed before letter
 * for letter what `citeSegs` gives (pinned in `scripts/app-cite-check.mjs`); `cite('authorYear', …)` says "Lis 1998, s. 5" from the same data.
 * What is new comes only from new data, or where the caller asks for it (`own`):
 *
 * <code>
 *   a copy without pages    A. Lis, Rzeka i most [e-book], Zalesie 1998, rozdz. 3, ak. 12.
 *   quoted after another    A. Lis, Rzeka i most, Zalesie 1998, cyt. za: B. Wilk, Mgła, Brzeg 2001, s. 7.
 *   own translation         A. Lis, Rzeka i most, Zalesie 1998, s. 5, przekład własny.
 *   a text inside a book    Pieśń o rzece, w: A. Lis, Rzeka i most, Zalesie 1998, s. 5.
 *   my sermon, as written   Kazanie nad rzeką (tekst, 12 maja 2024).
 *   the same, as spoken     Kazanie nad rzeką (wygłoszono 12 maja 2024, Zalesie), 14:32.
 * </code>
 *
 * NEVER an estimated page, a percentage or the position of a reading device: the first the app never writes into a place, the others are left out
 * of the place of a copy that has none (`passage/place.ts`).
 */
import { t } from '../../core/i18n';
import { dateWords, timeText } from '../../scriptorium/sermon';
import { segmentsOf } from '../../scriptorium/sermons/transcript';
import { isFinished } from '../finished';
import { bibliography, bibSort, citeSegs, joinSegs, shortened, workSegs, type CiteState, type Seg } from '../libraryCite';
import { ids, isSource, itemsOf, personName, str, type EntryData, type LibEntry, type Lookup } from '../libraryKinds';
import { plainText } from '../libraryMarkup';
import { readCarrier, type Carrier } from '../versions/types';
import { wordSpans } from '../words';
import { placeFor } from './copy';

export type CiteStyle = 'notes' | 'authorYear';
export const citeStyle = (v: unknown): CiteStyle => (v === 'authorYear' ? 'authorYear' : 'notes');
export interface CiteOptions {
  /** My own finished texts, what was said on a day, and versions are cited as well (without it they are links, as before). */
  readonly own?: boolean;
  /** Two works of the same author and year: "2007a", "2007b" (`yearLetters`). */
  readonly letters?: ReadonlyMap<string, string>;
}

/* -- What stands behind a target --------------------------------------------------------------------------------------------------------- */

const seg = (text: string): Seg[] => (text.trim() === '' ? [] : [{ text: text.trim() }]);
const italic = (text: string): Seg[] => [{ text: text.trim(), italic: true }];
const OWN = new Set(['text', 'delivery', 'wording', 'lit_text']);
/** Is this put into a footnote? Sources always; one's own things only where asked for, and only when they are finished. */
export const cited = (entry: LibEntry | undefined, look: Lookup, options: CiteOptions = {}): boolean =>
  isSource(entry) || (options.own === true && entry !== undefined && OWN.has(entry.kind) && isFinished(entry, look));

/** One's own translation: said by the version, or beside the quotation. */
const ownWords = (e: LibEntry): boolean => str(e.data, 'ownTranslation') === 'yes' || (e.kind === 'wording' && str(e.data, 'own') === 'yes');

/** What a target means: a work at a place (`after`: taken from there, the original was not seen), or something of my own. */
type Behind =
  | { readonly in: 'work'; readonly work: LibEntry; readonly place: string; readonly after?: { readonly work: LibEntry; readonly place: string }; readonly name?: string; readonly own: boolean }
  | { readonly in: 'own'; readonly entry: LibEntry; readonly place: string; readonly own: boolean }
  | { readonly in: 'liturgy'; readonly entry: LibEntry; readonly own: boolean };

const at = (work: LibEntry | undefined, place: string) => (work === undefined || work.kind !== 'work' ? undefined : { work, place });
/** A reference to a work or to a quotation of it. */
const reached = (id: string | undefined, place: string, look: Lookup) => {
  const e = id === undefined ? undefined : look.get(id);
  return e?.kind === 'quote' ? at(look.get(ids(e.data, 'work')[0] ?? ''), place || str(e.data, 'locator')) : at(e, place);
};

/** The minute at which word `n` (from 1) of what was said stands: the time of its paragraph. */
export function minuteOf(transcript: string, n: number): string {
  let count = 0, last: number | null = null;
  for (const s of segmentsOf(transcript)) {
    if (s.at !== null) last = s.at;
    count += wordSpans(plainText(s.text)).length;
    if (count >= n) break;
  }
  return last === null ? '' : timeText(last);
}

interface Stands { readonly id: string; readonly work: string; readonly locator: string; readonly role: string; readonly after: string }
/** Where a version stands (`versions/version.ts` reads the same with everything around it). */
const standsAt = (data: EntryData): Stands[] => itemsOf(data, 'places').flatMap((p, i) => { const work = ids(p, 'work')[0]; return work === undefined ? [] : [{ id: str(p, 'id') || `p${i + 1}`, work, locator: str(p, 'locator').trim(), role: str(p, 'role'), after: str(p, 'after') }]; });

function ofWording(entry: LibEntry, locator: string, look: Lookup, depth: number): Behind | null {
  const from: Carrier | null = readCarrier(entry.data.from), own = ownWords(entry);
  const name = look.get(ids(entry.data, 'of')[0] ?? ''), title = name === undefined ? '' : str(name.data, 'title').trim();
  if (from !== null && from.in !== 'source') {
    const target = look.get(from.entry);
    if (target === undefined || depth > 3) return null;
    if (from.in === 'text') {
      const spoken = from.field === 'transcript' ? (from.from !== undefined ? timeText(Math.floor(from.from)) : from.words === undefined ? '' : minuteOf(str(target.data, 'transcript'), from.words[0])) : '';
      return target.kind === 'text' || target.kind === 'delivery' ? { in: 'own', entry: target, place: locator || spoken, own } : null;
    }
    const got = behind(target, locator, look, depth + 1);
    return got === null ? null : { ...got, own: got.own || own };
  }
  const places = standsAt(entry.data);
  const pointed: Stands | undefined = from === null ? undefined : places.find((p) => p.work === from.work && p.locator === from.locator) ?? { id: 'from', work: from.work, locator: from.locator, role: 'printed', after: '' };
  /* where it stands: the place its words are read from, else the first that is said */
  const place = pointed ?? places.find((p) => p.role !== 'quoted') ?? places[0];
  const main = place === undefined ? undefined : at(look.get(place.work), locator || place.locator);
  if (place === undefined || main === undefined) return null;
  const seen = place.after === '' ? undefined : places.find((p) => p.id === place.after);
  const after = seen === undefined ? undefined : at(look.get(seen.work), seen.locator);
  return { in: 'work', ...main, ...(after === undefined ? {} : { after }), ...(title === '' || title === str(main.work.data, 'title').trim() || str(main.work.data, 'workType') === 'bible' ? {} : { name: title }), own };
}

function behind(target: LibEntry, locator: string, look: Lookup, depth = 0): Behind | null {
  switch (target.kind) {
    case 'work': return { in: 'work', work: target, place: locator, own: false };
    case 'quote': {
      const main = at(look.get(ids(target.data, 'work')[0] ?? ''), locator || str(target.data, 'locator'));
      if (main === undefined) return null;
      const after = reached(ids(target.data, 'after')[0], str(target.data, 'afterLocator'), look);
      return { in: 'work', ...main, ...(after === undefined ? {} : { after }), own: ownWords(target) };
    }
    case 'text': case 'delivery': return { in: 'own', entry: target, place: locator, own: false };
    case 'lit_text': return { in: 'liturgy', entry: target, own: false };
    case 'wording': return ofWording(target, locator, look, depth);
    default: return null;
  }
}
const read = (target: LibEntry | undefined, locator: string, look: Lookup, options: CiteOptions): Behind | null =>
  target === undefined || (OWN.has(target.kind) && options.own !== true) ? null : behind(target, locator, look);

/** The work somebody really had in hand: that of the quotation, or the one it was taken from. For the bibliography and for the way into the text. */
export function seenWork(target: LibEntry | undefined, locator: string, look: Lookup, options: CiteOptions = {}): { readonly work: LibEntry; readonly place: string } | undefined {
  const b = read(target, locator, look, options);
  return b?.in === 'work' ? b.after ?? { work: b.work, place: b.place } : undefined;
}
/** What of a footnote stands in the bibliography: the work that was seen, or my own finished text. */
export const listed = (target: LibEntry | undefined, look: Lookup, options: CiteOptions = {}): LibEntry | undefined => {
  const b = read(target, '', look, options);
  return b === null ? undefined : b.in === 'work' ? (b.after ?? b).work : b.in === 'own' ? b.entry : undefined;
};

/* -- My own things ----------------------------------------------------------------------------------------------------------------------- */

const textOf = (e: LibEntry, look: Lookup): LibEntry | undefined => (e.kind === 'delivery' ? look.get(ids(e.data, 'texts')[0] ?? '') : e);
function ownSegs(entry: LibEntry, look: Lookup, mode: 'full' | 'short' | 'bib', place: string): Seg[] {
  const d = entry.data, said = entry.kind === 'delivery', words = textOf(entry, look), title = str(words?.data ?? d, 'title').trim() || str(d, 'occasion').trim() || t('libraryCite.text');
  const day = str(d, 'date') === '' ? '' : dateWords(str(d, 'date'));
  if (mode === 'short') return joinSegs([[{ text: shortened(title), italic: true }, ...(said && day !== '' ? [{ text: ` (${t('cite.spokenOn', { date: day })})` }] : [])], seg(t('libraryCite.opCit')), seg(place)]);
  const inside = said ? [day === '' ? t('cite.spoken') : t('cite.spokenOn', { date: day }), str(d, 'place').trim()] : [t('cite.written'), day];
  return joinSegs([[...italic(title), { text: ` (${inside.filter((x) => x !== '').join(', ')})` }], mode === 'bib' ? [] : seg(place)]);
}
/** A text of the breviary or the missal: its name, the edition, and the page printed there (never the page of a file). */
function liturgySegs(entry: LibEntry, look: Lookup): Seg[] {
  const d = entry.data, edition = look.get(str(d, 'edition_id')) ?? look.byKey(str(d, 'edition_id')), printed = str(d, 'source_citation').trim();
  return joinSegs([italic(str(d, 'title') || t('libraryCite.text')), edition === undefined ? [] : [{ text: t('libraryCite.in') }, ...italic(str(edition.data, 'title') || personName(edition.data))], seg(printed)]);
}

/* -- Style 1: notes ---------------------------------------------------------------------------------------------------------------------- */

/** "Tamże" inside a sentence is written small. */
const inside = (segs: readonly Seg[]): Seg[] => { const [first, ...rest] = segs, ibid = t('libraryCite.ibid'); return first !== undefined && first.text === ibid ? [{ ...first, text: ibid.toLowerCase() }, ...rest] : [...segs]; };

function note(target: LibEntry | undefined, locator: string, look: Lookup, state: CiteState, options: CiteOptions): Seg[] {
  const b = read(target, locator, look, options);
  if (b === null) return citeSegs(target, locator, look, state);
  const own = b.own ? seg(t('cite.ownTranslation')) : [];
  if (b.in === 'liturgy') { state.last = null; return joinSegs([liturgySegs(b.entry, look), own]); }
  if (b.in === 'own') {
    if (state.last === b.entry.id) return joinSegs([seg(t('libraryCite.ibid')), seg(b.place), own]);
    const mode = state.seen.has(b.entry.id) ? 'short' : 'full';
    state.seen.add(b.entry.id); state.last = b.entry.id;
    return joinSegs([ownSegs(b.entry, look, mode, b.place), own]);
  }
  const name = b.name === undefined ? [] : [...italic(b.name), { text: `, ${t('libraryCite.in')}` }];
  if (b.after !== undefined) {
    /* the original was not seen: it is named, but it does not count as cited, and "tamże" after it would mean the wrong book */
    const original = workSegs(b.work, look, state.seen.has(b.work.id) ? 'short' : 'full', placeFor(b.work, b.place, look));
    const taken = citeSegs(b.after.work, placeFor(b.after.work, b.after.place, look), look, state);
    state.last = null;
    return joinSegs([[...name, ...original], [{ text: t('cite.after') }, ...inside(taken)], own]);
  }
  const main = citeSegs(b.work, placeFor(b.work, b.place, look), look, state);
  return joinSegs([name.length === 0 ? main : [...name, ...inside(main)], own]);
}

/* -- Style 2: author and year ------------------------------------------------------------------------------------------------------------ */

const yearOf = (work: LibEntry, look: Lookup): string => str(work.data, 'year').trim() || str(look.get(ids(work.data, 'container')[0] ?? '')?.data ?? {}, 'year').trim() || str(work.data, 'date').slice(0, 4);
const surname = (p: LibEntry): string => str(p.data, 'surname').trim() || str(p.data, 'name').trim() || personName(p.data);
/** Whose work it is, in short: the author, two of them, "Lis i in."; without one the editors, else the title. */
function whose(work: LibEntry, look: Lookup): string {
  const people = (['authors', 'composers', 'performers', 'editors'] as const).map((k) => ids(work.data, k).flatMap((id) => look.get(id) ?? [])).find((l) => l.length > 0) ?? [];
  if (people.length === 0) return shortened(str(textOf(work, look)?.data ?? work.data, 'title') || t('libraryCite.text'));
  return people.length > 2 ? t('libraryCite.etAl', { name: surname(people[0]!) }) : people.map(surname).join(t('cite.and'));
}
/** "2007a", "2007b" for works of the same author and year, in the order of the bibliography. */
export function yearLetters(works: readonly LibEntry[], look: Lookup): ReadonlyMap<string, string> {
  const groups = new Map<string, string[]>();
  for (const { work } of bibliography(works, look)) { const y = yearOf(work, look), k = `${whose(work, look)}|${y}`; if (y !== '') groups.set(k, [...(groups.get(k) ?? []), work.id]); }
  return new Map([...groups.values()].filter((g) => g.length > 1).flatMap((g) => g.map((id, i) => [id, String.fromCharCode(97 + (i % 26))] as const)));
}
const named = (work: LibEntry, look: Lookup, letters: CiteOptions['letters']): string => `${whose(work, look)} ${yearOf(work, look) || t('cite.noYear')}${letters?.get(work.id) ?? ''}`;

function inBrackets(target: LibEntry | undefined, locator: string, look: Lookup, options: CiteOptions): Seg[] {
  const b = read(target, locator, look, options);
  if (b === null) return citeSegs(target, locator, look, { seen: new Set(), last: null });
  const own = b.own ? seg(t('cite.ownTranslation')) : [];
  if (b.in === 'liturgy') return joinSegs([liturgySegs(b.entry, look), own]);
  if (b.in === 'own') return joinSegs([seg(named(b.entry, look, options.letters)), seg(b.place), own]);
  /* Scripture is cited by its place in every style */
  if (str(b.work.data, 'workType') === 'bible') return joinSegs([workSegs(b.work, look, 'full', b.place), own]);
  const one = (w: LibEntry, place: string) => joinSegs([seg(named(w, look, options.letters)), seg(placeFor(w, place, look))]);
  return joinSegs([one(b.work, b.place), b.after === undefined ? [] : [{ text: t('cite.after') }, ...one(b.after.work, b.after.place)], own]);
}

/* -- The two doors ----------------------------------------------------------------------------------------------------------------------- */

/** ONE CITATION: a footnote without its full stop (`notes`), or what stands between the brackets (`authorYear`). */
export const cite = (style: CiteStyle, target: LibEntry | undefined, locator: string, look: Lookup, state: CiteState, options: CiteOptions = {}): Seg[] =>
  (style === 'authorYear' ? inBrackets(target, locator, look, options) : note(target, locator, look, state, options));

/** The bibliography in the same style. My own finished texts stand in it like any other. */
export function references(style: CiteStyle, works: readonly LibEntry[], look: Lookup, options: CiteOptions = {}): { readonly work: LibEntry; readonly segs: Seg[] }[] {
  const unique = [...new Map(works.map((w) => [w.id, w])).values()];
  if (style === 'notes') {
    if (unique.every((w) => w.kind === 'work')) return bibliography(unique, look);
    return bibSort(unique.map((work) => ({ work, segs: work.kind === 'work' ? workSegs(work, look, 'bib') : ownSegs(work, look, 'bib', '') })));
  }
  const without = (e: LibEntry | undefined): LibEntry | undefined => (e === undefined || e.kind !== 'work' ? e : { ...e, data: { ...e.data, year: '' } });
  const bare: Lookup = { get: (id) => without(look.get(id)), byKey: (k) => look.byKey(k), texts: look.texts?.bind(look) };
  return bibSort(unique.map((work) => {
    const year = `${yearOf(work, look) || t('cite.noYear')}${options.letters?.get(work.id) ?? ''}`;
    if (work.kind !== 'work') return { work, segs: joinSegs([seg(`${whose(work, look)} ${year}`), ownSegs(work, look, 'bib', '')]) };
    const segs = workSegs(without(work)!, bare, 'bib');
    /* the year stands behind the authors; a work without one begins with its year's title instead */
    const authors = segs[0] !== undefined && segs[0].italic !== true && segs[1]?.text === ', ' ? segs[0] : undefined;
    return { work, segs: authors === undefined ? [...segs, { text: `, ${year}` }] : [{ text: `${authors.text} ${year}` }, ...segs.slice(1)] }; // i18n-ignore
  }));
}
