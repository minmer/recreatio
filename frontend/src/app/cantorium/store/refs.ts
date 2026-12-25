/**
 * 2026-12-25 — "RECORDINGS IN THE CANTORIUM" (documentation/CANTORIUM.md "Links between the parts"): the Cantorium points at the
 * Library (which score, which version) and at the Scriptorium (the text the score was picked from); neither stores a link back. What a
 * score's page (or a Scriptorium entry) shows is computed here from the sessions of the studios open in this tab: every session whose
 * score came from that entry, with its tracks, takes, whether it recorded against the score's current file, and where its mixes went.
 */

import type { LibraryStore } from '../../library/libraryStore';
import { studioIndex } from './docs';

export interface StudioRef {
  readonly libraryId: string;
  readonly session: string;
  readonly title: string;
  readonly work?: string;
  readonly number?: string;
  readonly tracks: number;
  readonly takes: number;
  /** The score file the session copied (the Library file id), its version and SHA-256. */
  readonly fileId?: string;
  readonly version?: string;
  readonly sha256: string;
  /** Where its mixes were published (Library recordings). */
  readonly published: readonly { readonly libraryId: string; readonly entryId: string; readonly at: string }[];
  readonly updatedAt: string;
}

/**
 * ONE INDEX over the open studios: per Library entry (a score work) and per Scriptorium entry the sessions that recorded against it,
 * the newest first. Pure over the stores' entries.
 */
export function studioRefIndex(studios: readonly LibraryStore[]): ReadonlyMap<string, readonly StudioRef[]> {
  const out = new Map<string, StudioRef[]>();
  const add = (key: string, ref: StudioRef) => { const list = out.get(key); if (list === undefined) out.set(key, [ref]); else list.push(ref); };
  for (const store of studios) {
    const index = studioIndex(store);
    for (const [id, s] of index.sessions) {
      const score = s.doc.score;
      if (score === undefined || (score.library === undefined && score.scriptorium === undefined)) continue;
      const tracks = index.tracksOf.get(id) ?? [];
      const ref: StudioRef = {
        libraryId: store.libraryId, session: id, title: s.doc.title, tracks: tracks.length,
        takes: tracks.reduce((n, t) => n + (index.takesOf.get(t.id)?.length ?? 0), 0), sha256: score.sha256,
        published: s.doc.published ?? [], updatedAt: s.entry.updatedAt,
        ...(s.doc.work === undefined ? {} : { work: s.doc.work }), ...(s.doc.number === undefined ? {} : { number: s.doc.number }),
        ...(score.library === undefined ? {} : { fileId: score.library.fileId }),
        ...(score.library?.version === undefined ? {} : { version: score.library.version })
      };
      if (score.library !== undefined) add(score.library.entryId.toLowerCase(), ref);
      if (score.scriptorium !== undefined && score.scriptorium.entryId.toLowerCase() !== score.library?.entryId.toLowerCase()) add(score.scriptorium.entryId.toLowerCase(), ref);
    }
  }
  for (const list of out.values()) list.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  return out;
}

/** The sessions recorded against one entry (a Library score work or a Scriptorium text). */
export const recordingsOf = (studios: readonly LibraryStore[], entryId: string): readonly StudioRef[] => studioRefIndex(studios).get(entryId.toLowerCase()) ?? [];

/**
 * Whether a session recorded against the score file that is current now: the same Library file — or, when the file was replaced, a
 * file with the same bytes. Pure.
 */
export const onCurrentScore = (ref: StudioRef, current: { readonly fileId: string; readonly sha256?: string }): boolean =>
  ref.fileId === current.fileId || (current.sha256 !== undefined && current.sha256.toLowerCase() === ref.sha256.toLowerCase());
