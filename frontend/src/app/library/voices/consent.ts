/**
 * 2026-12-27 — A VOICE IS A PERSON (documentation/LIBRARY.md „Voices of a recording", 0162): before a singer's voice lies in a public area
 * somebody asked the singer and got a yes. The Cantorium asks and declares the files (`declareVoices`); every way of writing into a public
 * collection passes `mayStandThere`, so an import, a move or a hand-made entry brings no voice that was not declared. A reader without an
 * account is shown only declared voices (`lines.ts` `shownToVisitors`, with the service's list).
 */

import { sha256, toBase64Url } from '../../core/crypto';
import { t } from '../../core/i18n';
import { call, WorkspaceError } from '../../core/session';
import type { EntryData } from '../libraryKinds';
import { voiceFilesOf } from './lines';

const base = (libraryId: string) => `/workspace/library/${encodeURIComponent(libraryId)}/voices`;

/** A singer as the service knows it: a hash of the studio and the profile — the same person again, never who it is. */
export const singerTag = async (studioId: string, voiceId: string): Promise<string> => toBase64Url(await sha256(`voice:${studioId.toLowerCase()}:${voiceId.toLowerCase()}`));

/** These files hold the voice of a singer who agreed. An older service refuses: then nothing goes out. */
export async function declareVoices(libraryId: string, singer: string, files: readonly string[]): Promise<void> {
  try { await call(base(libraryId), { method: 'POST', body: JSON.stringify({ singer, agreed: true, files }) }); }
  catch (e) { throw e instanceof WorkspaceError ? new WorkspaceError(t('voices.consent.notYet'), e.verdict) : e; }
}

/** These files are mixes with the voices of other files in them: everybody who agreed there is heard here too. A voice nobody declared: refused. */
export async function declareMixed(libraryId: string, files: readonly string[], of: readonly string[]): Promise<void> {
  try { await call(base(libraryId), { method: 'POST', body: JSON.stringify({ agreed: true, files, of }) }); }
  catch (e) { throw e instanceof WorkspaceError ? new WorkspaceError(t('voices.consent.notMixed'), e.verdict) : e; }
}

/** All voices of a singer out of every collection I may write in, files included; elsewhere (a mix of somebody else) visitors do not see them any more: `hidden` files. */
export const withdrawVoices = (singer: string): Promise<{ readonly files: readonly { readonly libraryId: string; readonly fileId: string }[]; readonly hidden?: number }> =>
  call('/workspace/library/voices/withdraw', { method: 'POST', body: JSON.stringify({ singer }) });

export async function declared(libraryId: string): Promise<ReadonlySet<string>> {
  const { voices } = await call<{ voices?: readonly string[] | null }>(base(libraryId));
  return new Set((voices ?? []).map((v) => v.toLowerCase()));
}

/** Refuses a voice nobody was asked about in a public collection. What stood there before is left alone (visitors do not see it). */
export async function mayStandThere(libraryId: string, areaPublic: boolean, kind: string, data: EntryData, before: EntryData | undefined): Promise<void> {
  if (!areaPublic) return;
  const had = new Set(before === undefined ? [] : voiceFilesOf(kind, before));
  const coming = voiceFilesOf(kind, data).filter((f) => !had.has(f));
  if (coming.length === 0) return;
  const agreed = await declared(libraryId).catch(() => new Set<string>());
  if (!coming.every((f) => agreed.has(f))) throw new WorkspaceError(t('voices.consent.refused'));
}
