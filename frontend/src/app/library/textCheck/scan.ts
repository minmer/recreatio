/**
 * LOOKING THROUGH ALL TEXTS, in the background and one after the other. What a part said is remembered on this device, sealed like the library itself,
 * together with the state of the part; only a part that changed since is opened again. So the second visit with 250 books opens nothing.
 *
 * Parts that were opened only for this are closed again: all books of a library at once would not fit into the memory of a phone.
 */

import { Pace } from '../../core/steps';
import { ids, type LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { readManifest, readPart, TEXT_KIND, type TexCheck, type TextManifest } from '../sourceText';
import { namesOfText } from '../figures/figures';
import { itemsNow } from '../figures/put';
import { findingsOfPart, linesOf, readFindings, RULES, type PartFindings, type TextLine } from './findings';
import { OTHERS, type OtherLines } from './others';

export interface TextRow {
  readonly store: LibraryStore;
  readonly publicArea: boolean;
  readonly entry: LibEntry;
  readonly manifest: TextManifest;
}
export interface TextResult { readonly row: TextRow; readonly lines: readonly TextLine[]; /** Parts that could not be opened. */ readonly unread: number }

const KIND = 'textcheck';
const slotOf = (textId: string): string => `${KIND}-${textId}`;
interface Kept { readonly version: number; readonly found: PartFindings }

/** The texts of these libraries. */
export const textsIn = (stores: readonly { readonly store: LibraryStore; readonly publicArea: boolean }[]): TextRow[] =>
  stores.flatMap(({ store, publicArea }) => store.all().filter((e) => e.kind === TEXT_KIND).map((entry) => ({ store, publicArea, entry, manifest: readManifest(entry.data) })));

async function remembered(row: TextRow, tex: boolean): Promise<Map<string, Kept>> {
  const out = new Map<string, Kept>();
  const entry = (await row.store.peekKept([KIND], slotOf(row.entry.id)).catch(() => null))?.[0];
  if (entry === undefined || entry.data.rules !== RULES || typeof entry.data.parts !== 'object' || entry.data.parts === null) return out;
  for (const [id, raw] of Object.entries(entry.data.parts as Record<string, { version?: unknown; found?: unknown }>)) {
    const found = readFindings(raw.found);
    if (found !== null && typeof raw.version === 'number' && (found.checked || !tex)) out.set(id, { version: raw.version, found });
  }
  return out;
}

/** One text. `tex`: the typesetter; `null` when it cannot be had (then nothing is said about formulas). */
export async function lookThrough(row: TextRow, tex: TexCheck | null, work: LibEntry | undefined, stopped: () => boolean, others: readonly OtherLines[] = OTHERS): Promise<TextResult | null> {
  const { store, manifest, entry } = row;
  const was = await remembered(row, tex !== null);
  const now = new Map<string, Kept>();
  const open = manifest.parts.filter((p) => {
    const kept = was.get(p.id);
    if (kept === undefined || kept.version !== store.heavyVersion(p.id)) return true;
    now.set(p.id, kept);
    return false;
  });
  const pace = new Pace('text-check', 12, true);
  let unread = 0;
  for (let at = 0; at < open.length; at += 10) {
    if (stopped()) return null;
    const chunk = open.slice(at, at + 10);
    const mine = chunk.filter((p) => !store.heavyIsOpen(p.id)).map((p) => p.id);
    const parts = await store.heavyMany(chunk.map((p) => p.id));
    for (const [i, p] of chunk.entries()) {
      const part = parts[i];
      if (part === null || part === undefined) { unread += 1; continue; }
      now.set(p.id, { version: part.version, found: findingsOfPart(p.id, readPart(part.data).blocks, manifest.edition.macros ?? {}, tex ?? undefined) });
      if (pace.due()) await pace.rest();
    }
    store.closeHeavy(mine);
  }
  if (open.length > unread) await store.keepMade(slotOf(entry.id), KIND, { rules: RULES, parts: Object.fromEntries(now) }, new Date().toISOString()).catch(() => false);
  const lines = linesOf(manifest, new Map([...now].map(([id, k]) => [id, k.found])), itemsNow(store, entry.id), namesOfText(store.all(), entry.id));
  const more = await Promise.all(others.map(async (o) => { try { return await o.lines({ store, publicArea: row.publicArea, entry, work, manifest }); } catch { return []; } }));
  return { row, lines: [...lines, ...more.flat()], unread };
}

export const workOf = (row: TextRow, look: (id: string) => LibEntry | undefined): LibEntry | undefined => { const id = ids(row.entry.data, 'work')[0] ?? row.manifest.work; return id === '' ? undefined : look(id); };
