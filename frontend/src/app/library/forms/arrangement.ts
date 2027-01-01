/**
 * FORMS — AN ARRANGEMENT AS IT IS READ: its places in order. A place holds a passage of an exact version, a heading, an instruction or a few own words;
 * no word of a text is copied, so nothing in here can become different from its source by itself.
 *
 * A songbook (`scriptorium/songbook/`) is an arrangement too. It is read through the same rows and stays as it is stored. One thing is different: it was
 * made to follow its songs, so its rows mean the words as they stand now (`follows`).
 *
 * Pure. Check: `scripts/app-forms-check.mjs`.
 */
import { itemsOfBook, readStanzas, type HourAt, type Item, type Look, type Rooms } from '../../scriptorium/songbook/songbook';
import { resolveText } from '../liturgy/resources';
import { chosenStanzas, stanzaNames } from '../liturgy/show/steps';
import { layoutOf } from '../liturgy/text';
import { str, type EntryData, type LibEntry } from '../libraryKinds';
import { markOf } from '../versions/revision';
import { asWording } from '../versions/version';
import { readCarrier, targetOf, type Carrier } from '../versions/types';
import { unitsOf, versesOf } from './hour';

interface Common {
  readonly id: string; readonly number: string; /** Its own heading here. */ readonly title: string;
  /** For an arrangement by date; '' on every day. */
  readonly day: string;
  /** The same place as the songbook reads it: moving and numbering are the same for both. */
  readonly item: Item;
}
export type Row = Common & (
  | { readonly block: 'passage'; readonly from: Carrier; readonly division?: string; /** Not yet said which wording is meant (an import cannot know). */ readonly loose?: true; /** Always the words of now. */ readonly follows?: true; readonly name?: string }
  | { readonly block: 'heading' }
  | { readonly block: 'rubric' | 'words'; readonly line: string }
  | { readonly block: 'hour'; readonly at: HourAt }
  /** What it points at is not here, and nothing says what it was. */
  | { readonly block: 'gone'; readonly target: string }
);

/** No wording has this mark: read with it, the words of now come back as "changed" and never as the ones that were meant. */
export const NO_REV = 'v0000000000000000';
export function readFrom(raw: unknown): { readonly from: Carrier; readonly loose: boolean } | null {
  const from = readCarrier(raw);
  if (from !== null) return { from, loose: false };
  const free = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? readCarrier({ ...raw, rev: NO_REV }) : null;
  return free === null ? null : { from: free, loose: true };
}
/** The day of a place, or ''. */
const dayOf = (data: EntryData): string => { const d = str(data, 'day').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };

/** The entry in which a text of Liturgia lies, by its name in its collection. */
export type EntryNamed = (libraryId: string, id: string) => string | undefined;

export function rowsOf(project: LibEntry, look: Look, rooms: Rooms, entryNamed: EntryNamed): Row[] {
  return itemsOfBook(project, look, rooms).map((item): Row => {
    const data = look.get(item.node.id)?.data ?? {}, common: Common = { id: item.node.id, number: item.number, title: item.heading, day: dayOf(data), item };
    const read = data.from === undefined ? null : readFrom(data.from), block = str(data, 'block');
    if (read !== null) return { ...common, block: 'passage', from: read.from, ...(read.loose ? { loose: true } : {}), ...(str(data, 'division') === '' ? {} : { division: str(data, 'division') }) };
    if (block === 'passage') return { ...common, block: 'gone', target: '' };
    if (block === 'rubric' || block === 'words') return { ...common, block, line: str(data, 'line') };
    return bookRow(common, item, rooms, entryNamed);
  });
}

/** A place of a songbook. */
function bookRow(common: Common, item: Item, rooms: Rooms, entryNamed: EntryNamed): Row {
  switch (item.kind) {
    case 'heading': return { ...common, block: 'heading' };
    case 'hour': return { ...common, block: 'hour', at: item.at };
    case 'missing': return { ...common, block: 'gone', target: item.target };
    case 'own': {
      const from = asWording(item.entry)?.carrier ?? null;
      return from === null ? { ...common, block: 'gone', target: item.entry.id } : { ...common, block: 'passage', from, follows: true };
    }
    case 'song': {
      const r = item.resource, chosen = item.locator === '' ? [] : readStanzas(item.locator, stanzaNames(r));
      const starts = new Set(chosenStanzas(r, chosen).map((u) => u.at)), at = layoutOf(r).flatMap((u, i) => (starts.has(u.at) ? [i] : []));
      const from: Carrier = (chosen.length === 0 ? null : unitsOf(r, item.entry, at)) ?? { in: 'liturgy', entry: item.entry, ...markOf(r.text) };
      return { ...common, block: 'passage', from, follows: true, name: r.title };
    }
    case 'passage': {
      const index = rooms(item.libraryId)?.index, found = index === undefined ? null : resolveText(item.entity, index);
      const entry = found === null ? undefined : entryNamed(item.libraryId, found.resource.id), from = found?.passage === undefined || entry === undefined ? null : versesOf(found.passage, found.resource, entry);
      return from === null ? { ...common, block: 'gone', target: item.entry } : { ...common, block: 'passage', from, follows: true, name: item.name };
    }
  }
}

/* -- By date ------------------------------------------------------------------------------------------------------------------------- */

export const daysOf = (rows: readonly Row[]): string[] => [...new Set(rows.flatMap((r) => (r.day === '' ? [] : [r.day])))].sort();
/** What stands on a day: its own places, and those that stand on every day. */
export const rowsOn = (rows: readonly Row[], day: string): Row[] => rows.filter((r) => r.day === '' || r.day === day);
/** The day before and after that have something of their own. */
export const besideDay = (days: readonly string[], day: string): { readonly before?: string; readonly after?: string } => {
  const before = days.filter((d) => d < day).pop(), after = days.find((d) => d > day);
  return { ...(before === undefined ? {} : { before }), ...(after === undefined ? {} : { after }) };
};

/* -- Answers after a correction ------------------------------------------------------------------------------------------------------- */

/** The mark of these words, put into what points at them. */
export const fixed = (from: Carrier, text: string): Carrier => { const { key: _, ...rest } = from; return { ...rest, ...markOf(text) } as Carrier; };
/** Do two pointers mean at least some of the same words? Without a range it is everything that stands there. */
export function overlapping(a: Carrier, b: Carrier): boolean {
  if (a.in !== b.in || targetOf(a) !== targetOf(b)) return false;
  if (a.in === 'source' && b.in === 'source' && (a.locator !== b.locator || (a.part !== undefined && b.part !== undefined && a.part !== b.part))) return false;
  const x = a.words, y = b.words;
  return x === undefined || y === undefined || (x[0] <= y[1] && y[0] <= x[1]);
}
