/**
 * PASSAGES — FROM AN ADDRESS TO WHAT IT MEANS, with an account or without one. What this browser may not read, what is gone and what never was answer
 * alike: the same question to the service (`/library/where` names only what one may read), the same words on the page. Nothing says which of them it is.
 */
import { ringHere } from '../../core/ringOf';
import { Unreachable } from '../../core/session';
import { segmentsOf } from '../../scriptorium/sermons/transcript';
import { secondsOf } from '../../scriptorium/sermon';
import { libraryKindOf, libraryWhere, loadLibraries } from '../library';
import { editionsOf, readManifest, readPart, TEXT_KIND, textsOfWork, type SourceBlock, type TextManifest } from '../sourceText';
import { ids, str, type LibEntry } from '../libraryKinds';
import { libraryLost, pageLibrary, peekLibrary } from '../libraryOpen';
import { loadedStores, type LibraryStore } from '../libraryStore';
import { partsAt } from '../versions/load';
import type { PassageAddress } from './address';
import { sameEdition } from './address';
import { copyOf, type Copy } from './chapters';
import { PASSAGE_KIND } from './kinds';
import { formsIn } from './stream';

export interface Target {
  /** What the id names, and where it was found. */
  readonly entry: LibEntry;
  readonly store: LibraryStore;
  /** The work it is cited from (none: my own text). */
  readonly work?: LibEntry;
  readonly place: string;
  readonly first: readonly string[];
  readonly last: readonly string[];
}
export type Resolved = { readonly state: 'found'; readonly target: Target } | { readonly state: 'closed' | 'offline' };

/** Which of these an address may name. */
const OWN = new Set(['text', 'delivery']);

async function entryOf(a: PassageAddress): Promise<{ entry: LibEntry; store: LibraryStore } | 'closed' | 'offline'> {
  /* `get` follows an entry that was joined with another one */
  const here = loadedStores().find((s) => s.own(a.id) !== undefined) ?? loadedStores().find((s) => s.get(a.id) !== undefined);
  if (here !== undefined) return { entry: here.get(a.id)!, store: here };
  let homes: readonly string[];
  try { homes = (await libraryWhere([a.id])).found.map((f) => f.libraryId); } catch (e) { if (e instanceof Unreachable) return 'offline'; homes = []; }
  for (const library of [...new Set([...homes, ...(a.in === undefined ? [] : [a.in])])]) {
    const store = await pageLibrary(library);
    /* an entry that was joined with another one leads to that one */
    const entry = store?.get(a.id);
    if (store !== null && entry !== undefined) return { entry, store };
    if (store === null && libraryLost(library)) return 'offline';
  }
  return 'closed';
}

export async function resolvePassage(a: PassageAddress): Promise<Resolved> {
  const got = await entryOf(a);
  if (got === 'closed' || got === 'offline') return { state: got };
  const { entry, store } = got, words = (text: string) => ({ first: formsIn(text).slice(0, 6), last: formsIn(text).length > 6 ? formsIn(text).slice(-6) : [] });
  const asked = { first: a.first, last: a.last };
  if (entry.kind === 'work' || OWN.has(entry.kind)) return { state: 'found', target: { entry, store, ...(entry.kind === 'work' ? { work: entry } : {}), place: a.place, ...asked } };
  if (entry.kind !== 'quote' && entry.kind !== PASSAGE_KIND) return { state: 'closed' };
  const work = store.get(ids(entry.data, 'work')[0] ?? ''), place = a.place || str(entry.data, 'locator');
  const own = entry.kind === 'quote' ? words(str(entry.data, 'text')) : { first: formsIn(str(entry.data, 'first')), last: formsIn(str(entry.data, 'last')) };
  return { state: 'found', target: { entry, store, ...(work === undefined ? {} : { work }), place, ...(a.first.length > 0 ? asked : own) } };
}

/* -- The text, where it lies open -------------------------------------------------------------------------------------------------------- */

export interface OpenText { readonly copy: Copy; /** Every part of it is here. */ readonly whole: boolean; readonly work: LibEntry; readonly at?: LibraryStore; /** The place in this text (a page of another edition is none). */ readonly place: string }

/** The libraries in which a text of this work may lie: the open ones; for somebody signed in also their own, one after the other. */
async function textHome(target: Target): Promise<{ store: LibraryStore; work: LibEntry; text: LibEntry; manifest: TextManifest } | null> {
  const wanted = target.work;
  if (wanted === undefined) return null;
  const inside = (stores: readonly LibraryStore[]) => {
    for (const work of [wanted, ...editionsOf(target.store, wanted)]) for (const store of stores) {
      const text = textsOfWork((id) => store.ownTexts(id), work.id)[0];
      if (text !== undefined) return { store, work, text: text.entry, manifest: text.manifest };
    }
    return null;
  };
  const open = inside([target.store, ...loadedStores()]);
  if (open !== null || ringHere() === null) return open;
  const rows = (await loadLibraries('kept').catch(() => loadLibraries()).catch(() => ({ libraries: [] }))).libraries.filter((l) => libraryKindOf(l) === 'books' && l.libraryId !== target.store.libraryId);
  for (const row of rows) {
    const seen = await peekLibrary(row.libraryId, [TEXT_KIND], 'passage').catch(() => null);
    if (seen === null || !seen.entries.some((e) => readManifest(e.data).work === wanted.id)) continue;
    const store = await pageLibrary(row.libraryId), found = store === null ? null : inside([store]);
    if (found !== null) return found;
  }
  return null;
}

async function partsOf(store: LibraryStore, manifest: TextManifest, wanted: readonly TextManifest['parts'][number][]): Promise<Copy | null> {
  const loaded = await store.heavyMany(wanted.map((p) => p.id)).catch(() => []);
  const parts = wanted.map((p, i) => { const e = loaded[i]; return e === null || e === undefined ? null : { key: p.key, label: readPart(e.data).label, blocks: readPart(e.data).blocks }; });
  return parts.length === 0 || parts.includes(null) ? null : copyOf(parts as NonNullable<(typeof parts)[number]>[], manifest.scheme, manifest.edition);
}

/** First the part in which the place should be, then the whole text; `null`: it does not lie open here. */
export async function openText(target: Target, step: (now: OpenText) => void): Promise<OpenText | null> {
  const home = await textHome(target);
  if (home === null) return null;
  const { store, work, manifest } = home;
  /* a page of one edition says nothing in another one */
  const place = target.work !== undefined && work.id !== target.work.id && !sameEdition(work, target.work) && /^s\.\s*\d/u.test(target.place) ? '' : target.place;
  const out = (copy: Copy, whole: boolean): OpenText => ({ copy, whole, work, at: store, place });
  const near = place === '' ? [] : partsAt(manifest, place);
  if (near.length > 0 && near.length < Math.min(manifest.parts.length, 6)) { const copy = await partsOf(store, manifest, near); if (copy !== null) step(out(copy, false)); }
  const all = await partsOf(store, manifest, manifest.parts);
  return all === null ? null : out(all, true);
}

/* -- My own text and what I said ---------------------------------------------------------------------------------------------------------- */

const HEADING = /^(#{1,6})\s+(.*)$/;
/** The paragraphs of a text, or of a transcript with the minute of each. A place is "ak. 3", in a recording a time: the paragraph that runs then. */
export function ownText(entry: LibEntry, place: string): { readonly copy: Copy; readonly place: string; readonly markup: readonly string[]; readonly times: readonly (number | null)[] } {
  const said = entry.kind === 'delivery' ? segmentsOf(str(entry.data, 'transcript')) : [];
  const rows = entry.kind === 'delivery' ? said.map((s) => s.text) : str(entry.data, 'body').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p !== '');
  let n = 0;
  const blocks = rows.map((text): SourceBlock => { const h = HEADING.exec(text); return h === null ? { type: 'paragraph', text, loc: `ak. ${(n += 1)}` } : { type: 'heading', level: h[1]!.length, text: h[2]! }; });
  let at = place;
  const times = said.map((s) => s.at);
  if (times.some((x) => x !== null) && /^\d+:\d\d/.test(place.trim())) {
    const asked = secondsOf(place.trim());
    let row = -1;
    times.forEach((x, i) => { if (x !== null && asked !== null && x <= asked) row = i; });
    at = row < 0 ? '' : blocks[row]!.loc ?? '';
  }
  return { copy: copyOf([{ key: 'own', label: str(entry.data, 'title'), blocks }], 'outline'), place: at, markup: rows, times };
}
