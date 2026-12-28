/**
 * THE EXACT TIMES OF A DELIVERY, WHERE IT IS DESCRIBED (2026-12-27): whether they are there, and taking them from the subtitle file that
 * lies beside the recording or from the disk. Nothing is read by itself from what was stored before; a file attached now is.
 */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import { itemsOf, str, type EntryData } from '../../../library/libraryKinds';
import type { MediaRef } from '../../../cogita/schema';
import { timeText } from '../../sermon';
import { transcriptFrom } from '../transcript';
import { cuesField, readCues } from './cues';

type BlobOf = (ref: MediaRef) => Promise<Blob | null>;
const isRef = (v: unknown): v is MediaRef => typeof v === 'object' && v !== null && typeof (v as { file?: unknown }).file === 'string';
/** The subtitle files attached to the recordings of a delivery. */
export const timeFiles = (data: EntryData): MediaRef[] => itemsOf(data, 'recordings').flatMap((r) => (isRef(r.vtt) ? [r.vtt] : []));

/** What a subtitle file fills in: the exact times, and the transcript where there is none. `null`: the file holds no times. */
export function timesPatch(data: EntryData, raw: string): EntryData | null {
  const cues = cuesField(raw);
  if (cues === null || cues === '') return null;
  return { cues, ...(str(data, 'transcript').trim() === '' ? { transcript: transcriptFrom(raw) } : {}) };
}
export async function timesFromFiles(data: EntryData, blobOf: BlobOf): Promise<EntryData | null> {
  for (const ref of timeFiles(data)) { const blob = await blobOf(ref).catch(() => null); const patch = blob === null ? null : timesPatch(data, await blob.text()); if (patch !== null) return patch; }
  return null;
}

export function TimesField({ data, blobOf, take }: { data: EntryData; blobOf: BlobOf; take: (patch: EntryData) => void }) {
  const t = useT();
  const [says, setSays] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cues = readCues(str(data, 'cues'));
  const run = async (from: () => Promise<EntryData | null>) => {
    setBusy(true); setSays(null);
    try { const patch = await from(); if (patch === null) setSays(t('sermonPassages.times.none')); else take(patch); } catch { setSays(t('sermonPassages.times.failed')); } finally { setBusy(false); }
  };
  return (
    <div className="sm-times" data-sermon-times={cues.length}>
      <p className="lib-meta">{cues.length === 0 ? t('sermonPassages.times.missing') : t('sermonPassages.times.there', { count: cues.length, to: timeText(cues[cues.length - 1]!.end / 1000) })}</p>
      <p className="sm-links">
        {timeFiles(data).length > 0 && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => timesFromFiles(data, blobOf))}>{t(cues.length === 0 ? 'sermonPassages.times.take' : 'sermonPassages.times.again')}</button>}
        <label className="wk-link-btn sm-times-file">{t('sermonPassages.times.file')}
          <input type="file" hidden accept=".vtt,.srt,.json" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f !== undefined) void run(async () => timesPatch(data, await f.text())); }} /></label>
      </p>
      {says !== null && <p className="wk-error" role="status">{says}</p>}
    </div>
  );
}
