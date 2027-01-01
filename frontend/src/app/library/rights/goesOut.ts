/**
 * WHAT GOES OUT OF THE LIBRARY AT ONCE — a print, a file, the copy for the AI assistant: which of it may go, asked of the one decision (`decide.ts`).
 *
 * A picture never goes out along with something (`pictureGoes`): only its own record lets it.
 */

import type { LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { trialOn } from '../../core/trials';
import { sortOut, mayHave } from './decide';
import { closed } from './rights';
import { FULL_KINDS, RIGHTS_KIND } from './kind';
import { knownFrom, type Known } from './known';

/** The records may stand in another library than the thing. */
const everythingOpen = (more: Iterable<LibEntry> = []): LibEntry[] => [...loadedStores().flatMap((s) => s.all()), ...more];

/** Something that is about to be printed, written into a file or shown to others: a text of the Liturgia by its own name, or an entry by its id. */
export interface Going { readonly libraryId?: string; readonly text?: string; readonly entry?: string }

/**
 * Are the records asked for what lies in this library? Where it KEEPS RIGHTS, for everybody; elsewhere only while the rights are looked at (the trial), and
 * otherwise only the licence of an edition counts, as before.
 */
const asks = (store: { readonly keepsRights?: boolean } | undefined): boolean => trialOn('sources') || store?.keepsRights === true;

/**
 * What of it may not, by its title. What the app brings along itself stands in no library: nothing was ever said about it, and nothing is held back.
 *
 * Shown LIVE only a record holds something back, never an old field: that an edition has no yes for it yet is what the window itself says, and it offers to
 * give one to whoever may (`liturgy/show/ShareWindow.tsx`). A yes that was given stays one.
 */
export function heldBack(going: readonly Going[], use: 'print' | 'live' = 'print'): string[] {
  const stores = loadedStores();
  if (!stores.some(asks)) return [];
  const rows = stores.flatMap((s) => s.all().map((e) => ({ e, at: s.libraryId, asks: asks(s) }))), known = knownFrom({ entries: rows.map((r) => r.e), older: use !== 'live' });
  const found = going.flatMap((g) => {
    const hit = rows.find((r) => (g.libraryId === undefined || r.at === g.libraryId) && (g.entry !== undefined ? r.e.id === g.entry : r.e.kind === 'lit_text' && r.e.data.id === g.text));
    return hit === undefined || !hit.asks ? [] : [hit.e];
  });
  return [...new Set(sortOut(found, (e) => known.of(e.id), use).stays.map(({ one }) => String(one.data.title ?? one.id)))];
}
/** The same for a whole collection of the Liturgia: what goes, and the titles of what stays. */
export function collectionOut<T extends { readonly id: string; readonly entity_type: string; readonly title: string }>(entities: readonly T[], libraryId: string): { readonly goes: readonly T[]; readonly stays: readonly string[] } {
  const store = loadedStores().find((s) => s.libraryId === libraryId);
  if (!asks(store)) return { goes: entities, stays: [] };
  const known = knownFrom({ entries: everythingOpen() });
  const at = new Map((store?.all() ?? []).filter((e) => FULL_KINDS.has(e.kind)).map((e) => [String(e.data.id), e.id]));
  const out = sortOut(entities, (e) => { const id = at.get(e.id); return id === undefined ? null : known.of(id); }, 'print');
  return { goes: out.goes, stays: out.stays.map(({ one }) => one.title) };
}

/** Its own record has to say so, also towards oneself: nothing said means it stays. */
export const pictureGoes = (known: Known, entry: string, file: string, use: 'print' | 'public' | 'class' | 'assistant'): boolean => {
  const said = known.picture(entry, file);
  return said !== null && !closed(said.state) && said.uses.has(use);
};

/**
 * THE COPY FOR THE ASSISTANT leaves out the words of which a record says no. Without a record everything is as before: then only the switch of the text
 * itself counts (`ai`). The service holds the same back in a library that keeps rights.
 */
export interface Barred { text(id: string): boolean; part(text: string, part: string): boolean }
const NOTHING: Barred = { text: () => false, part: () => false };
export function barredForAssistant(entries: Iterable<LibEntry>): Barred {
  const all = everythingOpen(entries);
  if (!all.some((e) => e.kind === RIGHTS_KIND)) return NOTHING;
  const known = knownFrom({ entries: all, older: false }), no = (r: ReturnType<Known['of']>): boolean => r !== null && !mayHave(r, 'assistant', 'assistant').may;
  return { text: (id) => no(known.of(id)), part: (text, part) => no(known.part(text, part)) };
}
