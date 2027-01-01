/**
 * VERSIONS — WHAT STANDS ON THE PAGE OF A TEXT, put together from what this person may see: nothing of it is stored.
 *   the same words    entries with the same words; their places together are "where it stands"
 *   others            other versions of the same text: the same `textwork` or work of Liturgia, its original, its translations
 *   order of places   the original, then who quotes it, then who prints it; "quoted after …" as long as nobody has the original
 * Pure; what is open is handed over (`World`).
 */
import { ids, str, type LibEntry, type Lookup } from '../libraryKinds';
import { formatPlace, overlap, pagesOverlap, parsePlace, workOptions, workScheme } from '../locations';
import { findEqual, type EqualIndex } from './equal';
import { asWording, type Version, type VPlace } from './version';

export interface World {
  readonly look: Lookup;
  /** Who names this entry, in what is open. */
  pointing(id: string): readonly LibEntry[];
  readonly equal: EqualIndex | null;
}

export interface PlaceRow extends VPlace {
  /** The entry that says so. */
  readonly from: string;
  /** "Quoted after": the row through which this one is known, as long as the original is not here. */
  readonly via?: PlaceRow;
  /** Where the original of this translation stands: other words, another language. */
  readonly original?: Version;
  /** The words of this version stand there with other signs or other words. */
  readonly differs?: true;
}
export interface TextPage {
  readonly main: Version;
  readonly same: readonly Version[];
  readonly places: readonly PlaceRow[];
  readonly original: Version | null;
  readonly translations: readonly Version[];
  readonly others: readonly Version[];
  /** The texts it is a version of. */
  readonly texts: readonly LibEntry[];
}

const ORDER = { original: 0, quoted: 1, printed: 2 } as const;
const placeKey = (p: VPlace): string => `${p.work}|${p.locator}|${p.part ?? ''}|${String(p.words ?? '')}`;

/** "ks. I, rozdz. 1" and "ks. 1, rozdz. 1" are one place, only written differently. */
const written = (p: VPlace, look: Lookup | undefined): string => {
  const work = look?.get(p.work);
  if (work === undefined || p.locator.trim() === '') return p.locator;
  const read = parsePlace(p.locator, workScheme(work.data), workOptions(work.data));
  return read.rest !== '' || (read.spans.length === 0 && read.pages.length === 0) ? p.locator : formatPlace(read);
};

/** The places of several versions with the same words, each once; what says more about a place wins. */
export function joinPlaces(versions: readonly Version[], look?: Lookup): PlaceRow[] {
  const out = new Map<string, PlaceRow>();
  for (const v of versions) {
    const mine = new Map(v.places.map((p) => [p.id, p]));
    for (const p of v.places) {
      const via = p.after === undefined ? undefined : mine.get(p.after);
      const row: PlaceRow = { ...p, from: v.id, ...(via === undefined ? {} : { via: { ...via, from: v.id } }), ...(p.rev !== undefined && p.rev !== v.rev ? { differs: true as const } : {}) };
      /* a place that names no words is the same place as one that does */
      const had = [...out.values()].find((o) => o.work === p.work && written(o, look) === written(p, look) && (placeKey({ ...o, locator: p.locator }) === placeKey(p) || o.words === undefined || p.words === undefined));
      if (had === undefined) { out.set(placeKey(p), row); continue; }
      const richer = (had.role === 'printed' ? 0 : 1) >= (p.role === 'printed' ? 0 : 1);
      out.set(placeKey(had), richer ? { ...row, ...had } : { ...had, ...row });
    }
  }
  const rows = [...out.values()], original = rows.some((r) => r.role === 'original');
  return rows.map((r) => { if (!original) return r; const { via: _, ...rest } = r; return rest; }).sort((a, b) => ORDER[a.role] - ORDER[b.role]);
}

/** Written by the app about texts, never a place where one stands. */
export const NO_PLACE: ReadonlySet<string> = new Set(['importlog', 'lit_import', 'trash', 'publication']);
const VERSIONED = new Set(['wording', 'quote', 'lit_text']);
export function textPage(main: Version, world: World): TextPage {
  const look = world.look, seen = new Set<string>([main.id]);
  const version = (e: LibEntry | undefined): Version | null => { if (e === undefined || seen.has(e.id)) return null; const v = asWording(e, look); if (v !== null) seen.add(e.id); return v; };
  const all = (entries: readonly LibEntry[]): Version[] => entries.flatMap((e) => version(e) ?? []);

  const equal = world.equal === null || main.text === null ? null : findEqual(world.equal, main.text, new Set([main.id]));
  /* pointers at this one, and the one it points at, have its words also when the index is not ready */
  const near = [...world.pointing(main.id).filter((e) => (e.data.from as { entry?: unknown } | undefined)?.entry === main.id), ...(main.from === undefined || main.from.in === 'source' ? [] : [look.get(main.from.entry)])];
  const bound = near.filter((e): e is LibEntry => e !== undefined && e.kind !== 'text' && e.kind !== 'delivery').filter((e) => asWording(e, look)?.key === main.key);
  const same = all([...(equal?.same ?? (world.equal?.keys.get(main.key) ?? [])), ...bound].filter((e) => e.id !== main.id));
  const group = [main, ...same];

  const originalOf = group.map((v) => v.translates).find((x) => x !== undefined);
  const original = originalOf === undefined ? null : version(look.get(originalOf));
  const translations = all(group.flatMap((v) => (v.entry === undefined ? [] : world.pointing(v.id).filter((e) => ids(e.data, 'translates')[0] === v.id))));
  const of = [...new Set([...group, ...(original === null ? [] : [original])].flatMap((v) => v.of))];
  const others = all(of.flatMap((id) => world.pointing(id).filter((e) => VERSIONED.has(e.kind))));
  /* the original is here: its own place is shown, and nobody has to say through whom one knows it */
  const own = joinPlaces(group, look), first = original === null ? [] : original.places.map((p): PlaceRow => ({ ...p, role: 'original', from: original.id, original }));
  const places = first.length === 0 ? own : [...first, ...own.filter((p) => !first.some((f) => f.work === p.work)).map(({ via: _, ...p }) => p)];
  return { main, same, places, original, translations, others, texts: of.flatMap((id) => look.get(id) ?? []) };
}

/** Do two places of one book meet? Places nobody can read meet only if they are written alike. */
export function placesMeet(a: string, b: string, work: LibEntry | undefined): boolean {
  if (a.trim() === '' || b.trim() === '') return false;
  if (a.trim() === b.trim()) return true;
  const scheme = workScheme(work?.data ?? {}), opts = workOptions(work?.data), x = parsePlace(a, scheme, opts), y = parsePlace(b, scheme, opts);
  return x.spans.some((s) => y.spans.some((o) => overlap(s, o))) || (x.spans.length === 0 && y.spans.length === 0 && x.pages.some((s) => y.pages.some((o) => pagesOverlap(s, o))));
}

/** What was found everywhere belongs here if it names one of these entries, or the same place of a book in which the words stand. */
export const belongsHere = (found: { readonly target: string; readonly place: string }, mine: readonly string[], places: readonly VPlace[], look: Pick<Lookup, 'get'>): boolean =>
  mine.some((id) => id.toLowerCase() === found.target.toLowerCase()) || places.some((p) => p.work.toLowerCase() === found.target.toLowerCase() && placesMeet(found.place, p.locator, look.get(p.work)));

/** One line for a version: whose it is, what language. */
export const versionLabel = (v: Version, look: Lookup): string => {
  const place = v.places[0], work = place === undefined ? undefined : look.get(place.work);
  return [v.title, v.translator, v.title === '' && work !== undefined ? str(work.data, 'title') : ''].filter((x): x is string => x !== undefined && x !== '').join(', ');
};
