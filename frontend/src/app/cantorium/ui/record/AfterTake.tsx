/**
 * 2026-12-25 — RIGHT AFTER A TAKE (documentation/CANTORIUM.md "Recording engine", order §1.4–§1.6): what came out of it — how many lanes (a
 * cycle gives one per pass), the level advice from its loudest peak (`engine/meters.ts` `gainAdvice`), frames the capture could not
 * hand over, and the bleed check of every lane against what the headphones played (`engine/calibrate.ts` `bleedCheck`). With bleed
 * the person chooses: "Usuń przesłuch" makes a cleaned NEW take beside the original (`bleed.ts`), "Zostaw" keeps the take as recorded
 * — its mark stays on the lane. Nothing is changed silently.
 * 2026-12-27 — First it plays and asks: keep or discard (`Decide.tsx`); the bleed is asked about only for what was kept.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import type { LibraryStore } from '../../../library/libraryStore';
import { gainAdvice } from '../../engine/meters';
import { studioIndex } from '../../store/docs';
import { errorWords, valueWords } from '../errors';
import { analyseInBackground } from '../session/analyse';
import { cleanTake, saveCleaned } from './bleed';
import { DecideTake } from './Decide';
import { useUndecided, type Undecided, type UndecidedLane } from './undecided';

export function AfterTake({ store, made, playing, onPlay, onAgain, onClose, canWrite }: {
  store: LibraryStore; made: Undecided; playing: string | null; onPlay: (g: Undecided, l: UndecidedLane) => void; onAgain: () => void; onClose: () => void; canWrite: boolean;
}) {
  const t = useT();
  const [cleaned, setCleaned] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const group = useUndecided().find((g) => g.takeId === made.takeId) ?? null, { take } = made, { takes } = studioIndex(store);
  const advice = gainAdvice(take.peakDb, take.clipped, take.truePeakDb);
  const kept = made.lanes.filter((l) => takes.has(l.id)), bleeding = kept.filter((l) => l.bleed !== null && l.bleed.level !== 'none');
  const open = group !== null && group.lanes.some((l) => l.state === 'open'), saving = group !== null && group.lanes.some((l) => l.state === 'saving');
  const phase = open ? 'undecided' : saving ? 'saving' : kept.length > 0 ? 'saved' : group !== null && group.lanes.some((l) => l.state === 'waiting') ? 'waiting' : 'discarded';

  const clean = async (lane: UndecidedLane) => {
    setFailed(null);
    try {
      const original = takes.get(lane.id), mono = lane.channels[0];
      if (original === undefined || mono === undefined || lane.bleed === null) return;
      const out = await cleanTake(mono, made.sources, take.sr, lane.at);
      const one = await saveCleaned(store, original, out, take.sr, lane.bleed.correlation, t('cantoriumRecord.after.cleanedNote'));
      analyseInBackground(store, one.id);
      setCleaned(new Set([...cleaned, lane.id]));
    } catch (e) {
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  return (
    <section className="wk-box ct-after" data-ct="after-take" data-phase={phase}>
      <div className="ct-headrow">
        <h2 className="wk-h3">{phase === 'saved' ? t('cantoriumRecord.after.saved', { count: kept.length }) : t(`cantoriumRecord.after.phase.${phase}`)}</h2>
        {!open && !saving && <button type="button" className="wk-icon-btn" aria-label={t('common.close')} title={t('common.close')} onClick={onClose}><Icon name="x" /></button>}
      </div>
      {group !== null && <DecideTake store={store} group={group} playing={playing} onPlay={onPlay} onAgain={onAgain} canWrite={canWrite} keys />}
      <ul className="ct-after-list">
        <li className={`ct-advice is-${advice.state}`}>{valueWords(t, advice.key, advice.values)}</li>
        {take.dropped > 0 && <li className="ct-warn">{t('cantoriumRecord.after.dropped', { ms: Math.round((take.dropped / take.sr) * 1000) })}</li>}
        {take.missing > 0 && <li className="ct-warn">{t('cantoriumRecord.after.missing', { ms: Math.round((take.missing / take.sr) * 1000) })}</li>}
        {made.lanes.length > 1 && <li>{t('cantoriumRecord.after.lanes', { count: made.lanes.length })}</li>}
        {made.lanes.some((l) => l.bleed !== null) && made.lanes.every((l) => l.bleed === null || l.bleed.level === 'none') && <li>{t('cantoriumEngine.bleed.none', { percent: 0, ms: 0 })}</li>}
      </ul>
      {bleeding.map((lane) => (
        <div key={lane.id} className="ct-bleed-box" data-ct="bleed">
          <p className="wk-note ct-warn">
            <Icon name="alert" /> {made.lanes.length > 1 ? `${t('cantoriumRecord.after.pass', { n: lane.pass + 1 })} · ` : ''}{valueWords(t, lane.bleed!.key, lane.bleed!.values)}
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
