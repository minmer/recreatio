/**
 * WHOSE TEXT, WHICH LANGUAGE, HOW TRUE (2026-12-23) — the facts of any text of the archive that readers are told.
 *
 * <code>
 *   origin    own (default) · adapted (own reworking of another's text, `source` says whose; the Lektorium labels it) ·
 *             quoted (another's text kept for reference — never published, the import refuses it in a public Scriptorium)
 *   fiction   character | story + `fictionNote` — one line under the text („Francesco Romano jest postacią literacką")
 *   lang      "pl", "de" … on text and delivery (projects have it already); empty: the structure's, else unknown
 * </code>
 */

import { str, type EntryData } from '../../library/libraryKinds';

export type Origin = 'own' | 'adapted' | 'quoted';
export const originOf = (data: EntryData): Origin => {
  const v = str(data, 'origin');
  return v === 'adapted' || v === 'quoted' ? v : 'own';
};

/** A `quoted` text is never published (publishing, the import into a public Scriptorium and the check say so). */
export const mayPublish = (data: EntryData): boolean => originOf(data) !== 'quoted';

export interface Fiction { readonly kind: 'character' | 'story'; readonly note: string }
export function fictionOf(data: EntryData): Fiction | null {
  const kind = str(data, 'fiction');
  return kind === 'character' || kind === 'story' ? { kind, note: str(data, 'fictionNote').trim() } : null;
}

/** The language of a text or delivery; `fallback` (the structure's `lang`) when it has none. */
export const langOf = (data: EntryData, fallback = ''): string => (str(data, 'lang').trim().toLowerCase() || fallback.trim().toLowerCase());
