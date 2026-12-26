/**
 * THE RECORDING AS IT WAS, DRAWN (2026-12-26, `facts.ts`) — under a player: how long the file is, its SHA-256, the file itself; that it is
 * a silenced copy; and the places where something is not heard, with how long and why. Another reader's gap is always said, never hidden.
 */

import { useState } from 'react';

import type { MediaRef } from '../../../cogita/schema';
import { useT } from '../../../core/i18n';
import type { EntryData } from '../../../library/libraryKinds';
import { toast } from '../../../ui/dialogs';
import { timeText } from '../../sermon';
import type { OpenFile } from '../SermonPlayer';
import { factsOf, gapsOf, type RecordingFact } from './facts';

export type BlobOf = (ref: MediaRef) => Promise<Blob | null>;

const viaPlayer = (openFile: OpenFile): BlobOf => async (ref) => { const url = await openFile(ref); return url === null ? null : (await fetch(url)).blob(); };

/** `measure`: the author may have length and SHA-256 counted for files that have none yet. */
export function RecordingFacts({ data, openFile, blobOf, fileOf, measure }: { data: EntryData; openFile: OpenFile; blobOf?: BlobOf; fileOf?: (ref: MediaRef) => MediaRef; measure?: () => Promise<boolean> }) {
  const t = useT();
  const facts = factsOf(data, fileOf);
  const [busy, setBusy] = useState(false);
  if (facts.length === 0) return null;
  const count = () => {
    if (measure === undefined) return;
    setBusy(true);
    measure().then((ok) => { if (!ok) toast(t('sentence.file.failed'), { kind: 'error' }); }, () => toast(t('sentence.file.failed'), { kind: 'error' })).finally(() => setBusy(false));
  };
  return (
    <div className="sq-facts" data-recording-facts="">
      {facts.map((f) => <OneFile key={f.key} fact={f} many={facts.length > 1} blobOf={blobOf ?? viaPlayer(openFile)} />)}
      {measure !== undefined && facts.some((f) => f.sha256 === '') && (
        <p>{t('sentence.file.unmeasured')} <button type="button" className="wk-link-btn" disabled={busy} onClick={count} data-recording-measure="">{busy ? t('sentence.file.measuring') : t('sentence.file.measure')}</button></p>
      )}
    </div>
  );
}

function OneFile({ fact, many, blobOf }: { fact: RecordingFact; many: boolean; blobOf: BlobOf }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const name = fact.file.name ?? 'recording';
  const save = () => {
    setState('busy');
    void Promise.all([blobOf(fact.file), import('../../../core/platform')]).then(async ([blob, { saveBlob }]) => {
      if (blob === null) { setState('failed'); return; }
      await saveBlob(blob, name);
      setState('idle');
    }).catch(() => setState('failed'));
  };
  return (
    <div className="sq-file" data-recording-file={fact.sha256}>
      {fact.silenced && <p className="sq-silenced" data-recording-silenced="">{t('sentence.file.silenced')}</p>}
      <p>
        {many && <strong>{fact.label || name} · </strong>}
        {fact.seconds !== null && <span data-recording-length={fact.seconds}>{t('sentence.file.length', { time: timeText(fact.seconds) })} · </span>}
        <button type="button" className="wk-link-btn" disabled={state === 'busy'} onClick={save} data-recording-save="">{state === 'busy' ? t('sentence.file.saving') : t('sentence.file.save')}</button>
      </p>
      {fact.sha256 !== '' && <p>{t('sentence.file.sha')} <code>{fact.sha256}</code></p>}
      {state === 'failed' && <p className="wk-error" role="alert">{t('sentence.file.failed')}</p>}
    </div>
  );
}

/** Where the recording is muted or something was left out: where, how long, why. */
export function RecordingGaps({ data, onSeek }: { data: EntryData; onSeek?: (seconds: number) => void }) {
  const t = useT();
  const gaps = gapsOf(data);
  const silenced = factsOf(data).some((f) => f.silenced);
  if (gaps.length === 0) return silenced ? <p className="sq-gaps" data-recording-gaps="0">{t('sentence.gaps.unnamed')}</p> : null;
  return (
    <section className="sq-gaps" aria-label={t('sentence.gaps.title')} data-recording-gaps={gaps.length}>
      <p><strong>{t('sentence.gaps.title')}</strong></p>
      <ul>
        {gaps.map((g) => (
          <li key={g.id}>
            {g.at !== null && (onSeek === undefined ? <span className="lib-mark-time">{timeText(g.at)}</span>
              : <button type="button" className="lib-mark-time" onClick={() => onSeek(g.at!)} aria-label={t('scriptorium.sermon.playFrom', { time: timeText(g.at) })}>▶ {timeText(g.at)}</button>)}{' '}
            {t(g.kind === 'muted' ? 'sentence.gaps.muted' : 'sentence.gaps.leftOut')}{g.seconds !== null && <>, {t('sentence.gaps.seconds', { count: g.seconds })}</>}
            {' — '}{g.reason === '' ? t('sentence.gaps.noReason') : t('sentence.gaps.reason', { reason: g.reason })}
          </li>
        ))}
      </ul>
    </section>
  );
}
