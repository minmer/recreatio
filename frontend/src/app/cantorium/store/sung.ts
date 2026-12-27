/**
 * 2026-12-27 — WHO SINGS WHAT, AND WHERE (documentation/CANTORIUM.md "Rows"): a row (track) is one written voice, one singer, one octave
 * — data (`TrackDoc.part`, `voice`, `transpose` in semitones), chosen before singing. Every take carries the same three itself
 * (`TakeDoc.sung`), taken over when it was recorded; a later change of the row leaves the takes that are there as they were sung.
 * Only takes sung as their row says belong together: only they are compared, chosen and joined.
 *   sungOf / belongs / rowTakes   read it;
 *   keepSung(…)    the saves that give older takes of a row, which say nothing, what the row said until now;
 *   tellTakes(…)   „these three were an octave lower”: the takes, and the row with them when asked.
 */

import type { LibraryStore, SaveInput } from '../../library/libraryStore';
import { mustGet, saveOf, studioIndex, type Doc, type StudioIndex } from './docs';
import { TAKE, TRACK, type SungAs, type TakeDoc, type TrackDoc } from './model';

export const OCTAVE = 12;

/** What is sung on a row now. Pure. */
export const sungAs = (track: Pick<TrackDoc, 'part' | 'voice' | 'transpose'>): SungAs => ({
  ...(track.part === undefined ? {} : { part: track.part }), ...(track.voice === undefined ? {} : { voice: track.voice }), transpose: track.transpose ?? 0
});

/** What a take was sung as (one that does not say: as its row says). Pure. */
export const sungOf = (take: Pick<TakeDoc, 'sung'>, track: Pick<TrackDoc, 'part' | 'voice' | 'transpose'>): SungAs => take.sung ?? sungAs(track);

const samePart = (a: SungAs['part'], b: SungAs['part']): boolean => a === undefined || b === undefined || (a.partId === b.partId && a.voice === b.voice);
/** The same written voice, singer and octave; what is not known is no difference. Pure. */
export const sameSung = (a: SungAs, b: SungAs): boolean =>
  (a.transpose ?? 0) === (b.transpose ?? 0) && samePart(a.part, b.part) && (a.voice === undefined || b.voice === undefined || a.voice === b.voice);

export const belongs = (take: Pick<TakeDoc, 'sung'>, track: Pick<TrackDoc, 'part' | 'voice' | 'transpose'>): boolean => sameSung(sungOf(take, track), sungAs(track));

/** The takes of a row that were sung as the row says. */
export function rowTakes(index: StudioIndex, trackId: string): readonly Doc<TakeDoc>[] {
  const track = index.tracks.get(trackId)?.doc;
  return track === undefined ? [] : (index.takesOf.get(trackId) ?? []).filter((x) => belongs(x.doc, track));
}

/** The rows that sing the same written voice as this one, in their order, itself included (without a written voice: only itself). */
export function rowsOfVoice(index: StudioIndex, trackId: string): readonly Doc<TrackDoc>[] {
  const own = index.tracks.get(trackId);
  if (own === undefined) return [];
  const { part, session } = own.doc;
  return part === undefined ? [own] : (index.tracksOf.get(session) ?? []).filter((x) => x.doc.part !== undefined && samePart(x.doc.part, part));
}

/** What the notes of a take are measured against, as a word: the written voice and the octave (`TakeAnalysis.against`). Pure. */
export const againstOf = (sung: SungAs): string => `${sung.part === undefined ? '' : `${sung.part.partId}/${sung.part.voice}`}@${sung.transpose ?? 0}`;

/** Before a row changes: its takes that say nothing are given what the row said (a singer it never named is named with it). */
export function keepSung(index: StudioIndex, trackId: string, next: Pick<TrackDoc, 'part' | 'voice' | 'transpose'>): SaveInput[] {
  const track = index.tracks.get(trackId)?.doc;
  if (track === undefined) return [];
  const was = sungAs(track), voice = was.voice ?? next.voice, part = was.part ?? next.part;
  const full: SungAs = { ...was, ...(voice === undefined ? {} : { voice }), ...(part === undefined ? {} : { part }) };
  return (index.takesOf.get(trackId) ?? []).flatMap((x) => {
    const sung = x.doc.sung === undefined ? full : x.doc.sung.voice === undefined && track.voice === undefined && next.voice !== undefined ? { ...x.doc.sung, voice: next.voice } : null;
    return sung === null ? [] : [saveOf(x.id, TAKE, { ...x.doc, sung })];
  });
}

/** THE TAKES ARE TOLD what they were sung as (only the information changes, never their sound); `row`: from now on the row too. */
export async function tellTakes(store: LibraryStore, trackId: string, ids: readonly string[], patch: Partial<SungAs>, row = false): Promise<void> {
  const index = studioIndex(store), track = mustGet(index.tracks, trackId).doc, told = new Set(ids);
  const saves = [...ids].flatMap((id) => {
    const take = index.takes.get(id);
    if (take === undefined) return [];
    const { analysis, ...rest } = take.doc, sung = { ...sungOf(take.doc, track), ...patch };
    /* Told otherwise: how far it lay from what was chosen before says nothing any more (it is measured again when it is opened). */
    return [saveOf(id, TAKE, { ...rest, sung, ...(analysis === undefined ? {} : { analysis: { file: analysis.file, v: analysis.v } }) })];
  });
  if (row) {
    const next = { ...track, ...patch };
    /* The others keep what they were sung as. */
    saves.push(...keepSung(index, trackId, next).filter((s) => !told.has(s.id!)), saveOf(trackId, TRACK, next));
  }
  await store.saveAll(saves);
}
