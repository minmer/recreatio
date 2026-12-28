/**
 * 2026-12-23 — A FOLDER OF RECORDINGS, ONE RECORDING AT A TIME (`FolderUpload.tsx`): each recording is saved at its delivery as
 * soon as its files are up. If the run breaks off, what is saved stays (`FolderStopped.saved`); choosing the folder again goes
 * on with the rest — `matchFolder` marks a file already stored at its delivery (`stored`), and it is not uploaded twice.
 * Only the files of the recording whose save failed are removed again.
 */

import { str } from '../../../library/libraryKinds';
import { removeFile } from '../../../cogita/files';
import type { MediaRef } from '../../../cogita/schema';
import { WorkspaceError } from '../../../core/session';
import type { LibEntry } from '../../../library/libraryKinds';
import type { SaveInput } from '../../../library/libraryStore';
import { progressText, retrying } from '../../../library/uploadRun';
import { patchNode } from '../../work/workModel';
import { cuesField } from '../passages/cues';
import { ownFiles, recordingsWith, replacedIn, type FileMatch } from './folderMatch';

/** What the run needs of the library store. */
export interface FolderStore {
  upload(file: File, onProgress?: (done: number, total: number) => void): Promise<MediaRef>;
  get(id: string): LibEntry | undefined;
  saveAll(inputs: readonly SaveInput[]): Promise<unknown>;
}

/** The run stopped: these recordings (file names) are saved; `cause` says why it stopped. */
export class FolderStopped extends Error {
  constructor(readonly saved: ReadonlySet<string>, readonly cause: unknown) { super('folder: stopped'); }
}

/** The bytes of one recording (its sound and its VTT). */
export const bytesOf = (m: FileMatch<File>): number => m.file.size + (m.vtt?.size ?? 0);

/**
 * What a run uploads: every matched file — but a file already stored at its delivery (an earlier run got so far) or one that
 * would replace a recording, only when the author ticked it. `already`: the stored ones left out.
 */
export function goingOf<F extends { readonly name: string }>(matches: readonly FileMatch<F>[], replace: ReadonlySet<string>): { going: FileMatch<F>[]; already: FileMatch<F>[] } {
  const matched = matches.filter((m) => m.delivery !== null);
  return {
    going: matched.filter((m) => (m.stored || m.replaces ? replace.has(m.file.name) : true)),
    already: matched.filter((m) => m.stored && !replace.has(m.file.name))
  };
}

/** Upload and save the recordings one by one; `say` gets the progress line. Returns the saved file names. */
export async function runFolder(
  store: FolderStore, libraryId: string, going: readonly FileMatch<File>[], replace: ReadonlySet<string>, say: (line: string) => void,
  failText: string, remove: (libraryId: string, fileId: string) => Promise<unknown> = removeFile
): Promise<ReadonlySet<string>> {
  const all = going.reduce((n, m) => n + bytesOf(m), 0);
  let doneBytes = 0;
  const saved = new Set<string>();
  try {
    for (const [i, m] of going.entries()) {
      const tell = (bytes: number) => say(progressText(i + 1, going.length, doneBytes + bytes, all));
      tell(0);
      /* This recording's files — removed again only when ITS save fails; what was saved before stays. */
      const made: string[] = [];
      try {
        const file = await store.upload(m.file, (d) => tell(d));
        made.push(file.file);
        const vtt = m.vtt === null ? null : await store.upload(m.vtt, (d) => tell(m.file.size + d));
        if (vtt !== null) made.push(vtt.file);
        const d = m.delivery === null ? undefined : store.get(m.delivery);
        if (d === undefined) throw new WorkspaceError(failText);
        const again = replace.has(m.file.name);
        const old = again ? replacedIn(d.data, m.file.name) : null;
        /* 2026-12-27 — the exact times come with the subtitle file, where the delivery has none (or this recording gives way to a new one). */
        const cues = m.vtt === null || (str(d.data, 'cues') !== '' && !again) ? null : cuesField(await m.vtt.text());
        await retrying(() => store.saveAll([patchNode(d, { ...(cues === null || cues === '' ? {} : { cues }), recordings: recordingsWith(d.data, { name: m.file.name, file, vtt }, again) })]));
        saved.add(m.file.name);
        /* The files of the recording that gave way — only after the save went through (as publishRun.ts does). */
        const left = old === null ? [] : ownFiles(old, libraryId).filter((f) => !made.includes(f));
        await Promise.all(left.map((f) => remove(libraryId, f).catch(() => undefined)));
      } catch (e) {
        await Promise.all(made.map((f) => remove(libraryId, f).catch(() => undefined)));
        throw e;
      }
      doneBytes += bytesOf(m);
    }
  } catch (e) {
    throw new FolderStopped(saved, e);
  }
  return saved;
}
