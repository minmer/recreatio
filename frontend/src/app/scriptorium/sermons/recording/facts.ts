/**
 * THE RECORDING AS IT WAS (2026-12-26, documentation/SCRIPTORIUM.md „The recording as it was") — how long a file is and its SHA-256, so that
 * whoever holds a clip can compare it with the original; whether it is a silenced copy; and the places where something is not heard.
 *
 * <code>
 *   recordings[].file      sha256 · seconds · bytes — measured where the file goes up (`LibraryStore.upload`); of a recording that lay there
 *                          before, when its author plays it (`measureRecordings`)
 *   recordings[].silenced  „yes": this file is a silenced copy
 *   gaps[]                 { "at": "12:30", "length": "0:08", "kind": "muted" | "left-out", "reason": "…" } — public, always
 * </code>
 *
 * Pure but for `measureRecordings` — `scripts/app-sentence-check.mjs`.
 */

import type { MediaRef } from '../../../cogita/schema';
import { itemsOf, str, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import { mediaOf } from '../../../library/music';
import { patchNode } from '../../work/workModel';
import { secondsOf } from '../../sermon';
import { recordingsOf } from '../sermonModel';

export interface RecordingFact {
  readonly key: string;
  readonly label: string;
  readonly file: MediaRef;
  readonly sha256: string;
  readonly seconds: number | null;
  readonly silenced: boolean;
}

/** The files of a delivery with what is known of them; `fileOf`: the copy a public edition has (measured when it was made). */
export function factsOf(data: EntryData, fileOf: (ref: MediaRef) => MediaRef = (r) => r): RecordingFact[] {
  return recordingsOf(data).flatMap((r, i) => {
    const own = mediaOf(r.file);
    if (own === null) return [];
    const file = fileOf(own);
    return [{ key: str(r, 'id') || `f${i}`, label: str(r, 'label').trim(), file, sha256: own.sha256 ?? file.sha256 ?? '', seconds: own.seconds ?? file.seconds ?? null, silenced: str(r, 'silenced') === 'yes' }];
  });
}

export interface GapAt {
  readonly id: string;
  readonly at: number | null;
  readonly seconds: number | null;
  readonly kind: 'muted' | 'left-out';
  readonly reason: string;
}

export const gapsOf = (data: EntryData): GapAt[] => itemsOf(data, 'gaps').map((g, i) => ({
  id: str(g, 'id') || `#${i + 1}`, at: secondsOf(str(g, 'at')), seconds: secondsOf(str(g, 'length')), kind: str(g, 'kind') === 'left-out' ? 'left-out' as const : 'muted' as const, reason: str(g, 'reason').trim()
})).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));

/** Files of this delivery nobody has measured yet. */
export const unmeasured = (data: EntryData): MediaRef[] => recordingsOf(data).flatMap((r) => { const f = mediaOf(r.file); return f === null || (f.sha256 !== undefined && f.sha256 !== '') ? [] : [f]; });

interface Measuring {
  own(id: string): LibEntry | undefined;
  fileBlob(ref: MediaRef): Promise<Blob | null>;
  saveAll(inputs: readonly ReturnType<typeof patchNode>[]): Promise<unknown>;
}
const running = new Map<string, Promise<boolean>>();

/**
 * Length and SHA-256 of a delivery's recordings that have none yet, written at their files (nothing else of the delivery changes); the entry is
 * read again before it is saved. `false`: nothing could be measured.
 */
export function measureRecordings(store: Measuring, deliveryId: string, measure: (file: Blob, name: string) => Promise<Partial<MediaRef>>): Promise<boolean> {
  const was = running.get(deliveryId);
  if (was !== undefined) return was;
  const job = (async () => {
    const entry = store.own(deliveryId);
    if (entry === undefined) return false;
    const found = new Map<string, Partial<MediaRef>>();
    for (const ref of unmeasured(entry.data)) {
      const blob = await store.fileBlob(ref);
      if (blob !== null) found.set(ref.file, await measure(blob, ref.name ?? ''));
    }
    const now = store.own(deliveryId);
    if (found.size === 0 || now === undefined) return false;
    const recordings = itemsOf(now.data, 'recordings').map((r) => { const f = mediaOf(r.file); const more = f === null ? undefined : found.get(f.file); return more === undefined ? r : { ...r, file: { ...f, ...more } }; });
    await store.saveAll([patchNode(now, { recordings })]);
    return true;
  })().finally(() => { running.delete(deliveryId); });
  running.set(deliveryId, job);
  return job;
}
