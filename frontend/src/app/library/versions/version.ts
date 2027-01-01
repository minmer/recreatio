/**
 * VERSIONS — EVERYTHING THAT CARRIES WORDS, READ AS ONE THING. A quotation, a text of Liturgia, my own text, a delivery, the words of a song, a
 * passage of a book, a building block, a published edition and a stored version (`wording`) all answer the same questions here: which words, whose, where they stand, how they are
 * divided. Nothing stored is changed by it and nothing has to be moved: the old things stay what they are and look like a version from outside.
 *
 * Pure. `words` is `null` where the version only points at its words; `load.ts` reads them.
 */
import { timedWords, readCues } from '../../scriptorium/sermons/passages/cues';
import { transcriptTimes } from '../../scriptorium/sermons/passages/misheard';
import { plainText } from '../libraryMarkup';
import { ids, itemsOf, str, type EntryData, type LibEntry, type Lookup } from '../libraryKinds';
import { songOf } from '../liturgy/songs/songModel';
import { layoutFaults, placeUnits } from '../liturgy/text';
import { placeText } from '../liturgy/resources';
import { wordSpans } from '../words';
import { takeWords, type Piece } from './carrier';
import { readUnits } from './divide';
import { keyOf, revOf, tidy } from './revision';
import { readCarrier, type Carrier, type Division, type OwnField, type WordRange } from './types';

export const WORDING_KIND = 'wording';
export const TEXTWORK_KIND = 'textwork';

export const PLACE_ROLES = ['original', 'quoted', 'printed'] as const;
export type PlaceRole = (typeof PLACE_ROLES)[number];
/** Where a version stands: the original, somebody quoting it, an edition that prints it. */
export interface VPlace {
  readonly id: string; readonly work: string; readonly locator: string; readonly role: PlaceRole;
  readonly part?: string; readonly words?: WordRange;
  /** The wording that stood there when a person looked; `asPrinted`: it differs there, and it is really printed so. */
  readonly rev?: string; readonly asPrinted?: true;
  /** Only signs or line breaks are different there. */
  readonly breaks?: string;
  readonly note?: string;
  /** Known only through this other place ("quoted after …"), as long as nobody has seen the original. */
  readonly after?: string;
}
export type VersionOrigin = 'wording' | 'quote' | 'liturgy' | 'text' | 'transcript' | 'lyrics' | 'passage';
export interface Version {
  /** The entry, or the address of the passage. */
  readonly id: string;
  readonly origin: VersionOrigin;
  readonly entry?: LibEntry;
  /** How somebody else points at these words. `null` as long as the words are not read. */
  readonly carrier: Carrier | null;
  readonly title: string; readonly lang: string;
  /** The texts it is a version of (entries of the kind `textwork`, or a text of Liturgia). */
  readonly of: readonly string[];
  /** A translation: what it was made from, by whom; `own`: by the owner of this library, not printed anywhere. */
  readonly translates?: string; readonly translator?: string; readonly own?: true; readonly ai?: true; readonly readBy?: string;
  readonly text: string | null; readonly from?: Carrier; readonly rev: string; readonly key: string;
  readonly places: readonly VPlace[]; readonly divisions: readonly Division[];
}

const yes = (v: unknown): boolean => v === true || v === 'yes';
const opt = <K extends string>(key: K, value: string): { readonly [P in K]?: string } => (value === '' ? {} : { [key]: value } as { readonly [P in K]?: string });

/* -- Divisions and places as they are stored ----------------------------------------------------------------------------------------- */

export const readDivisions = (data: EntryData): Division[] => itemsOf(data, 'divisions').flatMap((d, i) => {
  const units = readUnits(d.units);
  return units.length === 0 || str(d, 'on') === '' ? [] : [{ id: str(d, 'id') || `d${i + 1}`, ...opt('title', str(d, 'title')), ...opt('source', str(d, 'source')), on: str(d, 'on'), units }];
});
export const readPlaces = (data: EntryData): VPlace[] => itemsOf(data, 'places').flatMap((p, i) => {
  const work = ids(p, 'work')[0], words = p.words as WordRange | undefined;
  if (work === undefined) return [];
  return [{ id: str(p, 'id') || `p${i + 1}`, work, locator: str(p, 'locator').trim(), role: PLACE_ROLES.find((r) => r === p.role) ?? 'printed',
    ...opt('part', str(p, 'part')), ...(Array.isArray(words) && words.length === 2 ? { words } : {}), ...opt('rev', str(p, 'rev')), ...(yes(p.asPrinted) ? { asPrinted: true as const } : {}),
    ...opt('breaks', str(p, 'breaks')), ...opt('note', str(p, 'note')), ...opt('after', str(p, 'after')) }];
});

/* -- My own texts, in pieces ---------------------------------------------------------------------------------------------------------- */

const CLOCK = /\[(?:\d+:)?\d+:\d{2}\]/g;
const OPEN = '\uE010', SHUT = '\uE011', MARK = new RegExp(`${OPEN}(\\d+)${SHUT}`), MARKS = new RegExp(`${OPEN}\\d+${SHUT}`, 'g');
const secondsOf = (mark: string): number => mark.slice(1, -1).split(':').reduce((n, x) => n * 60 + Number(x), 0);
const piecesByData = new WeakMap<object, Partial<Record<OwnField, readonly Piece[]>>>();
/** What I wrote or said, as it is read (without marks), a piece for every paragraph; what was said carries its seconds. */
export function ownPieces(data: EntryData, field: OwnField): readonly Piece[] {
  const kept = piecesByData.get(data) ?? {};
  if (kept[field] !== undefined) return kept[field]!;
  const made = readOwn(data, field);
  piecesByData.set(data, { ...kept, [field]: made });
  return made;
}
/** A published edition holds the text one step deeper, under the same fields: it is read like the text itself. */
export function publishedText(data: EntryData): EntryData | null {
  const content = data.content as { readonly text?: { readonly data?: unknown } } | undefined, text = content?.text?.data;
  return typeof text === 'object' && text !== null && !Array.isArray(text) ? text as EntryData : null;
}
/** The points of a plan as they are said: what a point takes from elsewhere (a block, a quotation) is not its own words. */
const planWords = (data: EntryData): string => itemsOf(data, 'plan').filter((p) => p.include === undefined && !/^\s*!\[@[^\]]*\]\s*$/.test(str(p, 'text'))).map((p) => str(p, 'text').trim()).filter((p) => p !== '').join('\n\n');
function readOwn(held: EntryData, field: OwnField): readonly Piece[] {
  const data = publishedText(held) ?? held;
  if (field === 'lyrics') {
    const song = songOf(str(data, 'lyrics')), placed = placeUnits(song.text, song.layout);
    return 'error' in placed ? [] : placed.units.map(({ at, to, id: _, ...unit }, i, all): Piece => {
      const raw = song.text.slice(at, to);
      return { raw, spans: wordSpans(raw), marked: false, before: i > 0 && all[i - 1]!.end === 'line' ? '\n' : '\n\n', unit };
    });
  }
  /* the time marks go through the reading as signs of their own: without cues they still say when a paragraph begins */
  const marked = plainText((field === 'plan' ? planWords(data) : str(data, field)).replace(CLOCK, (m) => ` ${OPEN}${secondsOf(m)}${SHUT} `), true, 'plain', true).split(/\n\n+/).map((p) => ({ raw: tidy(p.replace(MARKS, ' ')), at: MARK.exec(p)?.[1] })).filter((p) => p.raw !== '');
  const paragraphs = marked.map((p) => p.raw), cues = field === 'transcript' ? timedWords(readCues(str(data, 'cues'))) : [];
  if (field === 'transcript' && cues.length === 0) {
    const from = marked.map((p) => (p.at === undefined ? undefined : Number(p.at)));
    return marked.map(({ raw }, i): Piece => {
      const next = from.slice(i + 1).find((x) => x !== undefined), a = from[i];
      return { raw, spans: wordSpans(raw), marked: false, before: '\n\n', ...(a === undefined ? {} : { unit: { sec: [a, next !== undefined && next > a ? next : a] as const } }) };
    });
  }
  const { times } = cues.length === 0 ? { times: [] } : transcriptTimes(paragraphs.join('\n\n'), cues);
  let n = 0;
  return paragraphs.map((raw): Piece => {
    const count = raw.split(/\s+/).filter((w) => w !== '').length, first = times[n], last = times[n + count - 1];
    n += count;
    return { raw, spans: wordSpans(raw), marked: false, before: '\n\n', ...(first === undefined || last === undefined ? {} : { unit: { sec: [first.at / 1000, last.end / 1000] as const } }) };
  });
}
/** The words said between two seconds of a recording, as numbers. */
export function wordsBetween(data: EntryData, from: number, to: number): WordRange | null {
  const pieces = ownPieces(data, 'transcript');
  if (readCues(str(data, 'cues')).length === 0) {
    /* only the time marks: whole paragraphs, those that are said in that time */
    let n = 0, a = 0, b = 0;
    for (const p of pieces) { const s = p.unit?.sec, size = p.spans.length; if (s !== undefined && size > 0 && s[0] < to && (s[1] > from || (s[1] === s[0] && s[0] >= from))) { if (a === 0) a = n + 1; b = n + size; } n += size; }
    return a === 0 ? null : [a, b];
  }
  const { words, times } = transcriptTimes(pieces.map((p) => p.raw).join('\n\n'), timedWords(readCues(str(data, 'cues'))));
  let count = 0, first = 0, last = 0;
  words.forEach((w, i) => {
    const here = wordSpans(w.word).length, t = times[i];
    if (here === 0) return;
    if (t !== undefined && t.at / 1000 >= from - 0.05 && t.at / 1000 < to) { if (first === 0) first = count + 1; last = count + here; }
    count += here;
  });
  return first === 0 ? null : [first, last];
}

/* -- One entry ------------------------------------------------------------------------------------------------------------------------ */

/** The divisions of a text of Liturgia: the first one is its main one. */
export function liturgyText(data: EntryData): { readonly text: string; readonly rev: string; readonly divisions: readonly Division[] } | null {
  const { raw } = placeText(Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_'))));
  if (raw.entity_type !== 'text_resource' || typeof raw.text !== 'string' || raw.text === '') return null;
  const text = raw.text, rev = revOf(text);
  const one = (id: string, l: unknown): Division[] => {
    const d = l as { on?: unknown; units?: unknown; title?: unknown; source?: unknown; id?: unknown } | undefined;
    const units = readUnits(d?.units), on = typeof d?.on === 'string' ? d.on : '';
    if (units.length === 0 || on === '' || (on === rev && units[units.length - 1]!.to > text.length)) return [];
    return [{ id: typeof d?.id === 'string' ? d.id : id, ...opt('title', typeof d?.title === 'string' ? d.title : ''), ...opt('source', typeof d?.source === 'string' ? d.source : ''), on, units }];
  };
  return { text, rev, divisions: [...one('layout', raw.layout), ...(Array.isArray(raw.layouts) ? raw.layouts : []).flatMap((l, i) => one(`layout${i + 2}`, l))] };
}

const fields: Readonly<Record<string, readonly OwnField[]>> = { text: ['body', 'plan'], publication: ['body', 'plan'], delivery: ['transcript'], work: ['lyrics'] };
/** The fields of an entry that hold words of its own; the points of a plan speak where nothing is written out. */
export function wordFieldsOf(entry: LibEntry): readonly OwnField[] {
  const data = entry.kind === 'publication' ? publishedText(entry.data) : entry.data;
  if (data === null) return [];
  const has = (fields[entry.kind] ?? []).filter((f) => (f === 'plan' ? planWords(data) : str(data, f).trim()) !== '');
  return has[0] === 'body' ? ['body'] : has;
}

/** An old or a new thing as a version; `null`: it carries no words. `field`: which of its texts. */
export function asWording(entry: LibEntry, look?: Lookup, field?: OwnField): Version | null {
  const { data } = entry, title = () => (look?.title?.(entry) ?? str(data, 'title')) || str(data, 'name');
  /* a text of Liturgia names its edition and its work by their own ids; the entries they are stand in `_refs` */
  const refs = ids(data, '_refs').flatMap((id) => look?.get(id) ?? []);
  const of = (kind: string): LibEntry | undefined => refs.find((e) => e.kind === kind);
  const made = (origin: VersionOrigin, text: string, carrier: (mark: { rev: string; key: string }) => Carrier, more: Partial<Version>): Version | null => {
    if (text.trim() === '') return null;
    const mark = { rev: revOf(text), key: keyOf(text) };
    return { id: entry.id, origin, entry, title: title(), lang: str(data, 'language'), of: [], places: [], divisions: [], text, ...mark, carrier: carrier(mark), ...more };
  };
  switch (entry.kind) {
    case WORDING_KIND: {
      const own = str(data, 'text'), from = own === '' ? readCarrier(data.from) : null;
      const base = {
        of: ids(data, 'of'), lang: str(data, 'lang'), ...opt('translates', ids(data, 'translates')[0] ?? ''), ...opt('translator', str(data, 'translator')), ...opt('readBy', str(data, 'readBy')),
        ...(yes(data.own) ? { own: true as const } : {}), ...(yes(data.ai) ? { ai: true as const } : {}), places: placesWith(readPlaces(data), from), divisions: readDivisions(data)
      };
      if (own !== '') return made('wording', own, (m) => ({ in: 'wording', entry: entry.id, ...m }), base);
      if (from === null) return null;
      return { id: entry.id, origin: 'wording', entry, title: title(), text: null, from, rev: from.rev, key: from.key ?? str(data, 'key'), carrier: { in: 'wording', entry: entry.id, rev: from.rev, ...opt('key', from.key ?? '') }, ...base };
    }
    case 'quote': {
      const work = ids(data, 'work')[0], text = tidy(str(data, 'text'));
      return made('quote', text, (m) => ({ in: 'quote', entry: entry.id, ...m }), {
        title: '', places: work === undefined ? [] : [{ id: 'p1', work, locator: str(data, 'locator').trim(), role: 'printed', rev: revOf(text) }]
      });
    }
    case 'lit_text': {
      const lit = liturgyText(data);
      if (lit === null) return null;
      const edition = of('lit_edition'), work = of('lit_work');
      /* the edition of Liturgia may say which book of the Library it is: then the place is in that book */
      const book = edition === undefined ? '' : str(edition.data, 'library_entry_id') || edition.id;
      return made('liturgy', lit.text, (m) => ({ in: 'liturgy', entry: entry.id, ...m }), {
        divisions: lit.divisions, of: work === undefined ? [] : [work.id], title: str(data, 'title') || title(),
        places: book === '' ? [] : [{ id: 'p1', work: book, locator: str(data, 'source_reference') || str(data, 'biblical_reference') || str(data, 'reference'), role: 'printed', rev: lit.rev }]
      });
    }
    default: {
      const which = field ?? wordFieldsOf(entry)[0];
      if (which === undefined) return null;
      const got = takeWords(ownPieces(data, which));
      if (got === null) return null;
      const rev = revOf(got.text), origin = which === 'body' || which === 'plan' ? 'text' : which;
      return made(origin, got.text, (m) => ({ in: 'text', entry: entry.id, field: which, ...m }), { divisions: [{ id: which, on: rev, units: got.units }], of: which === 'lyrics' ? ids(data, 'words') : [] });
    }
  }
}
/** The place the words are read from is one of its places, also when nobody wrote it down a second time. */
function placesWith(places: readonly VPlace[], from: Carrier | null): readonly VPlace[] {
  if (from === null || from.in !== 'source') return places;
  const same = (p: VPlace) => p.work === from.work && p.locator === from.locator && (p.part ?? '') === (from.part ?? '') && (p.words === undefined || String(p.words) === String(from.words));
  return places.some(same) ? places : [{ id: 'from', work: from.work, locator: from.locator, role: 'printed', rev: from.rev, ...opt('part', from.part ?? ''), ...(from.words === undefined ? {} : { words: from.words }) }, ...places];
}

/** A passage of a book as a version, once its words are read. */
export const passageVersion = (carrier: Extract<Carrier, { in: 'source' }>, text: string, divisions: readonly Division[], lang = '', title = ''): Version => ({
  id: `${carrier.work}/${carrier.part ?? ''}/${carrier.locator}/${(carrier.words ?? []).join('-')}`, origin: 'passage', carrier, title, lang, of: [], text, rev: revOf(text), key: keyOf(text), divisions,
  places: [{ id: 'from', work: carrier.work, locator: carrier.locator, role: 'printed', rev: carrier.rev, ...opt('part', carrier.part ?? ''), ...(carrier.words === undefined ? {} : { words: carrier.words }) }]
});

/** A division fits its words: inside, in order, nothing with a letter left out. */
export const divisionFaults = (text: string, division: Division): string[] => (division.on !== revOf(text) ? ['division_stale'] : layoutFaults(text, division.units).map((f) => f.code));
