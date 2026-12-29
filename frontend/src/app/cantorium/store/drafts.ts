/**
 * 2026-12-27 — RECORDINGS THAT ARE NOT DECIDED YET (documentation/CANTORIUM.md "Keep or discard"): a new recording is heard and judged
 * like a take, but it is none: it is in no track, has no number, and nothing of it is uploaded. Its sound lies in the device's
 * recording folder (`engine/chunks.ts`) with the decision beside it (`engine/decisions.ts`); this register only lends it to the
 * analysis and the players of this tab under the id it will have as a take. `ui/record/undecided.ts` decides. Module state of the tab.
 */

import { forgetOnLeaving } from '../../core/leaving';
import type { LibraryStore } from '../../library/libraryStore';
import { audioFile, FLAC_CODEC } from './audio';
import { mustGet, studioIndex } from './docs';
import type { SungAs, TakeDoc } from './model';

const PREFIX = 'draft:';

interface Draft { readonly doc: TakeDoc; readonly channels: readonly Float32Array[]; file: Promise<File> | null }
const drafts = new Map<string, Draft>();

/** `doc` as the take will be; its file is only named here, never stored. */
export function addDraft(id: string, doc: Omit<TakeDoc, 'file'>, channels: readonly Float32Array[]): TakeDoc {
  const made: TakeDoc = { ...doc, file: { file: draftFileId(id), type: 'audio' } };
  drafts.set(id, { doc: made, channels, file: null });
  return made;
}
/** What it was sung as is corrected before it is kept. */
export function tellDraft(id: string, sung: SungAs): void {
  const d = drafts.get(id);
  if (d !== undefined) drafts.set(id, { ...d, doc: { ...d.doc, sung } });
}
/** How the sound of a recording is named while it waits. */
export const draftFileId = (id: string): string => `${PREFIX}${id}`;
export const dropDraft = (id: string): void => { drafts.delete(id); };
export const isDraft = (id: string): boolean => drafts.has(id);
export const isDraftFile = (file: string): boolean => file.startsWith(PREFIX);

/** The recording as the file it would be stored as (made once; keeping it uploads the same file). */
export function draftFile(id: string): Promise<File> {
  const d = drafts.get(id);
  if (d === undefined) return Promise.reject(new Error('cantorium: no such recording'));
  d.file ??= audioFile(d.channels, d.doc.sampleRate, d.doc.bits, 'take', FLAC_CODEC);
  return d.file;
}

/** A take of the studio, or a recording that waits for its decision; throws when there is neither. */
export const takeDocOf = (store: LibraryStore, id: string): TakeDoc => studioIndex(store).takes.get(id)?.doc ?? drafts.get(id)?.doc ?? mustGet(studioIndex(store).takes, id).doc;
/** The bytes of a take's sound, from the account or from this device. */
export async function takeBytes(store: LibraryStore, take: TakeDoc): Promise<Uint8Array> {
  const blob = isDraftFile(take.file.file) ? await draftFile(take.file.file.slice(PREFIX.length)) : await store.fileBlob(take.file);
  if (blob === null) throw new Error('cantorium: take audio unreadable');
  return new Uint8Array(await blob.arrayBuffer());
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  drafts.clear();
});
