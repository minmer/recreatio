/**
 * REFERENCES — WHAT `shelf:entry` IS (2026-12-29): title, short definition, sources and address of an entry a slide, a tower or a text names,
 * in the language asked for. The Lexicon answers with everything its layers say about the entry; the Bibliotheca with where a passage is from
 * and its words. Reading only, over whatever way this browser has into the collection, a visitor's too; opened once per tab.
 */

import { forgetOnLeaving } from '../core/leaving';
import { appLang, type Lang } from '../core/i18n';
import { containerPath } from '../library/library';
import { originOf, refLabel, segText, workSegs } from '../library/libraryCite';
import { entryTitle, ids, str, workTitle, type LibEntry, type Lookup } from '../library/libraryKinds';
import { plainText } from '../library/libraryMarkup';
import type { LibraryStore } from '../library/libraryStore';
import type { CogitaLibrary } from '../cogita/store';
import { NO_LIBRARY } from '../orbis/content/content';
import { nameBook, readShelfRef } from './names';

export interface ShelfPlace { readonly name: string; readonly library: string; readonly part: 'lexicon' | 'bibliotheca' }
/** One layer of a world with its shelves (`World.layers`: the base first). */
export interface ShelfLayer { readonly id: string; readonly world: { readonly shelves: readonly ShelfPlace[] } }
/**
 * The shelves something of the layer `of` may name: its own, then those of the layers beneath it, the nearest first; never those of a layer above,
 * which may call another collection by the same name.
 */
export const shelvesIn = (layers: readonly ShelfLayer[], of: string): ShelfPlace[] =>
  layers.slice(0, layers.findIndex((l) => l.id === of) + 1).reverse().flatMap((l) => l.world.shelves);
export interface ReferenceSource {
  /** `null`: a source without a role (of a definition, a person). */
  readonly role: 'supports' | 'contradicts' | 'explains' | null;
  /** Author, work and place in one line. */
  readonly title: string;
  readonly place: string;
  readonly href: string;
}
export interface OpenedReference {
  readonly ok: true;
  readonly ref: string;
  readonly part: 'lexicon' | 'bibliotheca';
  readonly library: string;
  readonly id: string;
  readonly title: string;
  /** Lexicon: the definition or the statement; empty where it has none. */
  readonly definition: string;
  /** Bibliotheca: where the passage is from, and the words of a quote. */
  readonly origin: string;
  readonly text: string;
  readonly sources: readonly ReferenceSource[];
  readonly href: string;
  /** A passage of Scripture: its place, how that edition counts the psalms, and what it is called. */
  readonly passage?: { readonly place: string; readonly psalms: string; readonly quoted: string };
}
export interface MissingReference {
  readonly ok: false;
  readonly ref: string;
  /** Not of the form `shelf:entry`; no such shelf; the collection cannot be read here; it can, but has no such entry (or more than one). */
  readonly why: 'form' | 'shelf' | 'closed' | 'entry';
}
export type Reference = OpenedReference | MissingReference;

export interface ReferenceReaders {
  lexicon(library: string): Promise<CogitaLibrary | null>;
  books(library: string): Promise<LibraryStore | null>;
}
export interface OpenReferenceOptions {
  /** The shelves of the world and of those beneath it, the nearest first (`WorldEntry.shelves`). */
  readonly shelves: readonly ShelfPlace[];
  readonly language?: string;
  readonly place?: string;
  readonly readers?: ReferenceReaders;
}

/* -- The two parts ------------------------------------------------------------------------------------------------------ */

const say = (v: unknown): string => (typeof v === 'string' ? plainText(v).trim() : '');

async function fromLexicon(lib: CogitaLibrary, id: string, ref: string, language: string): Promise<OpenedReference | null> {
  const [{ layeredOf }, { spokenData }, { fieldOf, labelOf }, { summaryOf }, { cogitaPath }] = await Promise.all([
    import('../cogita/lexicon/layers'), import('../cogita/lexicon/languages'), import('../cogita/schema'), import('../cogita/worlds'), import('../cogita/parts')
  ]);
  const layered = layeredOf(lib, id);
  if (layered === null) return null;
  const { entity } = layered;
  const data = spokenData(entity.data, language as Lang, (key) => fieldOf(entity, lib.look, key));
  const line = (target: string, place: string): string => (lib.markupLook.get(target) === undefined ? '' : refLabel(target, place, lib.markupLook));
  const href = (target: string): string => { const home = lib.origin(target); return containerPath(home === undefined || home.libraryId === '' ? lib.libraryId : home.libraryId, target); };
  const { refIn } = await import('../cogita/lexicon/layers');
  const plain = (Array.isArray(entity.data.sources) ? entity.data.sources : []).flatMap((v: unknown): ReferenceSource[] => {
    const r = refIn(v);
    return r === null || line(r.target, r.place) === '' ? [] : [{ role: null, title: line(r.target, r.place), place: r.place, href: href(r.target) }];
  });
  const roled = layered.sources.flatMap((s): ReferenceSource[] => (line(s.target, s.place) === '' ? [] : [{ role: s.role, title: line(s.target, s.place), place: s.place, href: href(s.target) }]));
  return {
    ok: true, ref, part: 'lexicon', library: lib.libraryId, id: entity.id,
    title: labelOf({ ...entity, data: data as typeof entity.data }, lib.look),
    definition: say(data.definition) || say(data.statement) || summaryOf(lib, entity.id),
    origin: '', text: '', sources: [...roled, ...plain], href: cogitaPath(lib.libraryId, 'wpisy', entity.id)
  };
}

function fromBooks(entry: LibEntry, library: string, look: Lookup, ref: string, place: string): OpenedReference {
  const quote = entry.kind === 'quote';
  const origin = quote ? originOf(entry, look) : entry.kind === 'work' ? segText(workSegs(entry, look, 'full', place)) : [entryTitle(entry, look), place].filter(Boolean).join(', ');
  const work = entry.kind === 'work' ? entry : quote ? look.get(ids(entry.data, 'work')[0] ?? '') : undefined, at = quote ? str(entry.data, 'locator') : place;
  const passage = work?.kind === 'work' && str(work.data, 'workType') === 'bible' && at !== '' ? { place: at, psalms: str(work.data, 'psalms'), quoted: workTitle(work.data) } : undefined;
  return {
    ok: true, ref, part: 'bibliotheca', library, id: entry.id, title: entryTitle(entry, look), definition: '', origin,
    text: quote ? say(str(entry.data, 'text')) : '', sources: [], href: containerPath(library, entry.id), ...(passage === undefined ? {} : { passage })
  };
}

/* -- Opening ------------------------------------------------------------------------------------------------------------ */

const openedBases = new Map<string, Promise<CogitaLibrary | null>>();
/** The ways of this browser; a base that could not be read is asked again next time. */
const browserReaders: ReferenceReaders = {
  lexicon: (library) => {
    const had = openedBases.get(library);
    if (had !== undefined) return had;
    const coming = import('../cogita/pageBase').then((m) => m.openPageBase(library)).catch(() => null);
    openedBases.set(library, coming);
    void coming.then((lib) => { if (lib === null) openedBases.delete(library); });
    return coming;
  },
  books: (library) => import('../library/libraryOpen').then((m) => m.pageLibrary(library)).catch(() => null)
};

const books = new WeakMap<LibraryStore, { readonly revision: number; readonly find: (name: string) => string | undefined }>();
function findIn(store: LibraryStore): (name: string) => string | undefined {
  const had = books.get(store);
  if (had !== undefined && had.revision === store.revision) return had.find;
  const find = nameBook(store.all());
  books.set(store, { revision: store.revision, find });
  return find;
}

/** What `ref` (`shelf:entry`) is. Never throws: what cannot be shown says why. */
export async function openReference(ref: string, options: OpenReferenceOptions): Promise<Reference> {
  const missing = (why: MissingReference['why']): MissingReference => ({ ok: false, ref, why });
  const said = readShelfRef(ref);
  if (said === null) return missing('form');
  const shelf = options.shelves.find((s) => s.name.toLowerCase() === said.shelf);
  if (shelf === undefined) return missing('shelf');
  if (shelf.library === NO_LIBRARY) return missing('closed');
  const readers = options.readers ?? browserReaders;
  try {
    if (shelf.part === 'lexicon') {
      const lib = await readers.lexicon(shelf.library);
      if (lib === null) return missing('closed');
      const id = findIn(lib.store)(said.entry) ?? lib.sourceList().map((s) => findIn(s.store as LibraryStore)(said.entry)).find((x) => x !== undefined);
      return (id === undefined ? null : await fromLexicon(lib, lib.entry(id)?.id ?? id, ref, options.language ?? appLang())) ?? missing('entry');
    }
    const store = await readers.books(shelf.library);
    if (store === null) return missing('closed');
    const id = findIn(store)(said.entry);
    const entry = id === undefined ? undefined : store.get(id);
    return entry === undefined ? missing('entry') : fromBooks(entry, shelf.library, store, ref, options.place ?? '');
  } catch {
    return missing('closed');
  }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  openedBases.clear();
});
