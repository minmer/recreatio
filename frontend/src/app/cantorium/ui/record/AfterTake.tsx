/**
 * 2026-12-25 — RIGHT AFTER A TAKE (documentation/CANTORIUM.md "Recording engine", order §1.4–§1.6): the take being sealed into the
 * studio with its progress; then what came out of it — how many lanes (a cycle gives one per pass), the level advice from its
 * loudest peak (`engine/meters.ts` `gainAdvice`), frames the capture could not hand over, and the bleed check of every lane
 * against what the headphones played (`engine/calibrate.ts` `bleedCheck`). With bleed the person chooses: "Usuń przesłuch" makes a
 * cleaned NEW take beside the original (`bleed.ts`), "Zostaw" keeps the take as recorded — its mark stays on the lane. Nothing is
 * changed silently. The analysis of every saved lane runs in the background (`session/analyse.ts`).
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import type { LibraryStore } from '../../../library/libraryStore';
import type { MixSource } from '../../engine/headphoneMix';
import { gainAdvice } from '../../engine/meters';
import type { RecordedTake } from '../../engine/recovery';
import { studioIndex } from '../../store/docs';
import { errorWords, valueWords } from '../errors';
import { analyseInBackground } from '../session/analyse';
import { cleanTake, saveCleaned } from './bleed';
import type { SavedLane } from './rig';

export interface AfterState {
  readonly take: RecordedTake;
  /** What the headphones played (the bleed reference). */
  readonly sources: readonly MixSource[];
  readonly phase: 'saving' | 'saved' | 'failed';
  readonly done: number;
  readonly total: number;
  readonly lanes: readonly SavedLane[];
  readonly error?: unknown;
}

export function AfterTake({ store, state, onClose }: { store: LibraryStore; state: AfterState; onClose: () => void }) {
  const t = useT();
  const [cleaned, setCleaned] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const { take, phase } = state;
  const advice = gainAdvice(take.peakDb, take.clipped, take.truePeakDb);
  const bleeding = state.lanes.filter((l) => l.bleed !== null && l.bleed.level !== 'none');
  const pct = state.total > 0 ? Math.round((state.done / state.total) * 100) : 0;

  const clean = async (lane: SavedLane) => {
    setFailed(null);
    try {
      const original = studioIndex(store).takes.get(lane.id);
      const mono = lane.channels[0];
      if (original === undefined || mono === undefined || lane.bleed === null) return;
      const out = await cleanTake(mono, state.sources, take.sr, lane.at);
      const made = await saveCleaned(store, original, out, take.sr, lane.bleed.correlation, t('cantoriumRecord.after.cleanedNote'));
      analyseInBackground(store, made.id);
      setCleaned(new Set([...cleaned, lane.id]));
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  return (
    <section className="wk-box ct-after" data-ct="after-take" data-phase={phase} aria-live="polite">
      <div className="ct-headrow">
        <h2 className="wk-h3">{t(phase === 'saving' ? 'cantoriumRecord.after.saving' : phase === 'failed' ? 'cantoriumRecord.after.failed' : 'cantoriumRecord.after.saved', { count: Math.max(1, state.lanes.length) })}</h2>
        {phase !== 'saving' && (
          <button type="button" className="wk-icon-btn" aria-label={t('common.close')} title={t('common.close')} onClick={onClose}><Icon name="x" /></button>
        )}
      </div>
      {phase === 'saving' && <progress className="ct-progressbar" max={100} value={pct} aria-label={t('cantoriumRecord.after.progress', { pct })} />}
      {phase === 'failed' && <p className="wk-error" role="alert">{t('cantoriumRecord.after.failedBody', { why: errorWords(state.error, t) })}</p>}
      {phase !== 'failed' && (
        <ul className="ct-after-list">
          <li className={`ct-advice is-${advice.state}`}>{valueWords(t, advice.key, advice.values)}</li>
          {take.dropped > 0 && <li className="ct-warn">{t('cantoriumRecord.after.dropped', { ms: Math.round((take.dropped / take.sr) * 1000) })}</li>}
          {take.missing > 0 && <li className="ct-warn">{t('cantoriumRecord.after.missing', { ms: Math.round((take.missing / take.sr) * 1000) })}</li>}
          {state.lanes.length > 1 && <li>{t('cantoriumRecord.after.lanes', { count: state.lanes.length })}</li>}
          {state.lanes.filter((l) => l.bleed !== null).length > 0 && bleeding.length === 0 && <li>{t('cantoriumEngine.bleed.none', { percent: 0, ms: 0 })}</li>}
        </ul>
      )}
      {phase === 'saved' && bleeding.map((lane) => (
        <div key={lane.id} className="ct-bleed-box" data-ct="bleed">
          <p className="wk-note ct-warn">
            <Icon name="alert" /> {state.lanes.length > 1 ? `${t('cantoriumRecord.after.pass', { n: lane.pass + 1 })} · ` : ''}{valueWords(t, lane.bleed!.key, lane.bleed!.values)}
          </p>
          {cleaned.has(lane.id) ? (
            <p className="wk-note">{t('cantoriumRecord.after.cleaned')}</p>
          ) : (
            <div className="wk-actions">
              <WorkButton label={t('cantoriumRecord.after.removeBleed')} icon="bolt" run={() => clean(lane)} attrs={{ 'data-ct': 'remove-bleed' }} />
              <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('cantoriumRecord.after.keep')}</button>
            </div>
          )}
        </div>
      ))}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}
