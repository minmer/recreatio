/**
 * PROPOSALS — A LOOK AT WHAT COULD BE PUT IN ORDER, NOTHING MORE. The page reads what is open to this person and says: these texts seem to be the same,
 * this stands where others read it, this is missing. It WRITES NOTHING, also not after a tap: there is no way from here to a save, a move, a mark or a
 * release. What this folder may touch of a collection is the type `ReadStore`, a list of reading functions; `scripts/app-proposals-check.mjs` looks at
 * the imports of the folder and runs everything over a store whose every other function throws.
 *
 * An answer (yes, no, later) is a note on this device (`marks.ts`) or in the file somebody takes out (`file.ts`). No entry ever hears of it.
 */
import type { LibraryStore } from '../libraryStore';
import type { LibEntry, Lookup } from '../libraryKinds';

/** What may be done with a collection here: read it. */
export type ReadStore = Pick<LibraryStore, 'libraryId' | 'revision' | 'all' | 'own' | 'ownByKey' | 'ownTexts' | 'filesOf' | 'heavyMany' | 'heavyIsOpen' | 'closeHeavy'>;
/** Who reads a collection: only I (or whoever writes there), others too, or everybody. */
export type Reach = 'me' | 'others' | 'everybody';
export interface Collection {
  readonly id: string;
  readonly name: string;
  readonly kind: 'books' | 'liturgy' | 'writing' | 'knowledge';
  readonly reach: Reach;
  /** Everybody reads it and somebody agreed that this collection may be read (0122). */
  readonly forAll: boolean;
  /** I lead the group it lies in: only then something here is mine to put in order. */
  readonly leads: boolean;
  readonly store: ReadStore;
  /** What the service holds back from everybody who does not write there: things and files, by id. */
  readonly held?: ReadonlySet<string>;
  /** The files whose singers agreed to be heard by everybody. */
  readonly agreed?: ReadonlySet<string>;
}
export type Thing = LibEntry & { readonly libraryId: string; readonly key?: string; readonly updatedAt: string };

/** Everything that is open, as the groups need it. */
export interface Shelf {
  readonly collections: readonly Collection[];
  readonly things: readonly Thing[];
  readonly look: Lookup;
  /** The names of collections that could not be opened, or were not opened any more. */
  readonly closed: readonly string[];
  homeOf(id: string): Collection | undefined;
  get(id: string): Thing | undefined;
  title(e: LibEntry): string;
}

export const GROUPS = ['same', 'open', 'psalms', 'sermons', 'gaps', 'tests', 'stays'] as const;
export type GroupId = (typeof GROUPS)[number];

/** What was seen. Its words: `proposals.kind.<kind>`. */
export type Kind =
  | 'sameWords' | 'samePsalm' | 'samePlace' | 'similar' | 'sameBook'
  | 'piece' | 'whole' | 'file' | 'long' | 'log' | 'names' | 'points'
  | 'psalmShift' | 'psalmLook'
  | 'sermonSame' | 'sermonChanged' | 'sermonAlone'
  | 'noYears' | 'noPages' | 'noLanguage' | 'noCopy'
  | 'testWord' | 'keys' | 'empty'
  | 'songs' | 'songbooks' | 'sermonDays' | 'breviary' | 'ids' | 'answers';
/** What could be done. Its words: `proposals.way.<way>`: what it does, costs, risks, and how one gets back. */
export type Way =
  | 'joinWords' | 'joinText' | 'joinBook'
  | 'sayFree' | 'quote' | 'private' | 'permission' | 'shorten' | 'putAway' | 'rewrite' | 'describe'
  | 'published' | 'rightPsalm'
  | 'addYears' | 'addPages' | 'addLanguage' | 'addCopy'
  | 'removeTest';

export interface Member {
  readonly id: string;
  /** The collection it lies in. */
  readonly library: string;
  readonly kind: string;
  readonly title: string;
  readonly place?: string;
  /** The first words, never more than nine. */
  readonly words?: string;
  /** A number that belongs to it: how many sources wait for this person, how often it is used. */
  readonly count?: number;
}
export interface Proposal {
  /** The same as long as the same things are meant, so that an answer finds its proposal again. */
  readonly id: string;
  readonly group: GroupId;
  readonly kind: Kind;
  /** What it is about, in the words of the data; empty where the kind says enough. */
  readonly about: string;
  readonly sure: boolean;
  readonly members: readonly Member[];
  /** What the words of a way need to know: how many new entries, how many places to look at. */
  readonly count: number;
  /** A second number of the kind (what would be won). */
  readonly won?: number;
  readonly reach?: Reach;
  readonly ways: readonly Way[];
}

/** What a group is given: when to rest, when to stop, how far it is. */
export interface Going {
  /** `false`: stop now. Called often; it rests by itself so that the page stays awake. */
  readonly on: () => Promise<boolean>;
  readonly stopped: () => boolean;
  readonly at?: (done: number, of: number) => void;
}

const WORDS = 9;
export const firstWords = (text: string): string => { const w = text.replace(/\s+/g, ' ').trim().split(' '); return w.length <= WORDS ? w.join(' ') : `${w.slice(0, WORDS).join(' ')} …`; };
export const memberOf = (shelf: Shelf, e: Thing, more: Partial<Member> = {}): Member => ({ id: e.id, library: e.libraryId, kind: e.kind, title: shelf.title(e), ...more });
