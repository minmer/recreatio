/**
 * 2026-12-26 — THE OVERVIEW ("ABLAUF") OF ONE VOICE (documentation/CANTORIUM.md "Editor", decision 49; the owner: "give me the
 * possibility to see really what is going on, what different parts are doing"): the four steps from the recordings to the sound, each
 * with what it does, where it really is now (never a guessed state) and what can be done there — the takes analysed, the best take
 * chosen per phrase, the corrections accepted in what is heard, the sound computed (quick, then final) and saved. Nothing runs by
 * itself that changes the sound: choosing and correcting wait for a press, and both can be taken back. View.
 */

import type { ReactNode } from 'react';
import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import { ANALYSIS_VERSION } from '../../dsp/types';
import type { Doc } from '../../store/docs';
import type { TakeDoc, TrackDoc } from '../../store/model';
import { AnalysisText, useAnalysisQueue } from './AnalysisText';
import { countPerTake, type PhraseWhy } from './compWhy';
import type { SlotState } from './desk';
import { heardOf, type OpenHints, type TakeSound } from './hearing';

type StepState = 'done' | 'now' | 'open' | 'later' | 'bad';

export interface UsedTake {
  readonly id: string;
  readonly n: number;
  /** Open suggestions where this take is heard; null: not analysed yet. */
  readonly hints: OpenHints | null;
  /** Corrected notes and regions in the take. */
  readonly corrected: number;
  readonly sound: TakeSound;
}

interface FlowProps {
  readonly track: Doc<TrackDoc>;
  readonly takes: readonly Doc<TakeDoc>[];
  readonly slotOf: (takeId: string) => { readonly state: SlotState; readonly notes: number };
  readonly nameOf: (takeId: string) => string;
  readonly edited: string | null;
  /** The takes this voice plays now. */
  readonly used: readonly UsedTake[];
  /** Why which take plays, per phrase; null: not scored yet. */
  readonly why: readonly PhraseWhy[] | null;
  readonly saving: 'saved' | 'waiting' | 'failed';
  readonly canWrite: boolean;
  readonly bypass: boolean;
  readonly onRetry: (takeId: string) => void;
  readonly onEdit: (takeId: string) => void;
  readonly onAuto: () => Promise<void>;
  readonly onAccept: (which: 'clear' | 'small') => Promise<void>;
  readonly onRenderAgain: (takeId: string) => void;
  /** Open a panel (for a take). */
  readonly onOpen: (panel: 'takes' | 'sugg' | 'changes' | 'render', takeId?: string) => void;
}

const MARK: Readonly<Record<StepState, IconName>> = { done: 'check', now: 'clock', open: 'next', later: 'dots', bad: 'alert' };

function Step({ n, state, title, what, children }: { n: number; state: StepState; title: string; what: string; children: ReactNode }) {
  const t = useT();
  return (
    <li className="ct-ed-step" data-step={n} data-state={state}>
      <p className="ct-ed-step-head">
        <span className="ct-ed-step-mark"><Icon name={MARK[state]} /></span>
        <strong>{t('cantoriumEdit.flow.numbered', { n, title })}</strong>
        <span className={`wk-tag${state === 'done' ? ' wk-tag-ok' : state === 'bad' ? ' wk-tag-danger' : state === 'open' ? ' wk-tag-warn' : state === 'now' ? ' wk-tag-new' : ''}`}>{t(`cantoriumEdit.flow.state.${state}`)}</span>
      </p>
      <p className="ct-ed-step-what">{what}</p>
      {children}
    </li>
  );
}

export function FlowPanel(p: FlowProps) {
  const t = useT();
  const running = useAnalysisQueue().running;
  const slots = p.takes.map((x) => ({ doc: x, ...p.slotOf(x.id) }));
  const readyCount = slots.filter((s) => s.state === 'ready').length;
  const allReady = readyCount === slots.length;
  const step1: StepState = slots.some((s) => s.state === 'failed') ? 'bad' : allReady ? 'done' : 'now';

  const comp = p.track.doc.comp;
  const chosen = (comp?.segments.length ?? 0) > 0;
  const step2: StepState = p.takes.length < 2 || chosen ? 'done' : allReady ? 'open' : 'later';
  const counts = p.why === null ? [] : countPerTake(p.why, p.takes.map((x) => x.id));
  const nOf = (id: string) => p.takes.findIndex((x) => x.id === id) + 1;

  const known = p.used.filter((u) => u.hints !== null);
  const clear = known.reduce((s, u) => s + u.hints!.clear.length, 0);
  const small = known.reduce((s, u) => s + u.hints!.small.length, 0);
  const corrected = p.used.reduce((s, u) => s + u.corrected, 0);
  const step3: StepState = known.length < p.used.length || p.used.length === 0 ? 'later' : clear > 0 ? 'open' : 'done';

  const heard = p.used.map((u) => ({ u, h: heardOf(u.sound, false) }));
  const step4: StepState = heard.some((x) => x.h === 'failed' || x.h === 'quickOnly') ? 'bad'
    : heard.some((x) => x.h === 'loading' || x.h === 'quick') || p.saving === 'waiting' ? 'now'
      : p.saving === 'failed' ? 'bad'
        : corrected === 0 && heard.every((x) => x.h === 'untouched') ? 'later' : 'done';

  return (
    <div className="ct-ed-flow">
      <p className="ct-ed-step-what">{t('cantoriumEdit.flow.lede')}</p>
      <ol className="ct-ed-steps">
        <Step n={1} state={step1} title={t('cantoriumEdit.flow.analyse.title')} what={t('cantoriumEdit.flow.analyse.what')}>
          <ul className="ct-ed-flow-list">
            {slots.map((s, i) => (
              <li key={s.doc.id} data-flow-take={s.doc.id} data-state={s.state}>
                <button type="button" className="wk-link-btn" aria-pressed={s.doc.id === p.edited} onClick={() => p.onEdit(s.doc.id)}>{t('cantoriumEdit.takes.take', { n: i + 1 })}</button>{' '}
                {s.state === 'ready' ? t('cantoriumEdit.flow.analyse.ready', { count: s.notes })
                  : s.state === 'failed' ? <>{t('cantoriumEdit.status.failed')} <button type="button" className="wk-link-btn" onClick={() => p.onRetry(s.doc.id)}>{t('cantoriumEdit.status.retry')}</button></>
                    : (
                      <>
                        <AnalysisText takeId={s.doc.id} nameOf={p.nameOf} short />
                        {s.doc.doc.analysis !== undefined && s.doc.doc.analysis.v !== ANALYSIS_VERSION && <> {t('cantoriumEdit.flow.analyse.again')}</>}
                        {running?.takeId === s.doc.id && (
                          <progress className="wk-progress ct-ed-flow-bar" value={running.fraction} max={1} aria-label={t('cantoriumEdit.flow.analyse.bar', { n: i + 1 })} />
                        )}
                      </>
                    )}
              </li>
            ))}
          </ul>
        </Step>

        <Step n={2} state={step2} title={t('cantoriumEdit.flow.choose.title')} what={t('cantoriumEdit.flow.choose.what')}>
          <p>
            {p.takes.length < 2 ? t('cantoriumEdit.flow.choose.single')
              : !chosen ? t('cantoriumEdit.flow.choose.none', { n: p.used[0]?.n ?? 1 })
                : (
                  <>
                    {counts.map((c) => t('cantoriumEdit.flow.choose.count', { n: nOf(c.take), count: c.count })).join(' · ')}{' '}
                    {t(comp?.auto === true ? 'cantoriumEdit.flow.choose.auto' : 'cantoriumEdit.flow.choose.hand')}
                  </>
                )}
          </p>
          {p.takes.length > 1 && (
            <div className="ct-ed-flow-act">
              {p.canWrite && !chosen && <WorkButton label={t('cantoriumEdit.flow.choose.go')} icon="shuffle" disabled={!allReady || p.why === null} run={p.onAuto} attrs={{ 'data-act': 'flow-auto' }} />}
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => p.onOpen('takes')}>{t('cantoriumEdit.flow.choose.see')}</button>
            </div>
          )}
        </Step>

        <Step n={3} state={step3} title={t('cantoriumEdit.flow.correct.title')} what={t('cantoriumEdit.flow.correct.what')}>
          <ul className="ct-ed-flow-list">
            {p.used.map((u) => (
              <li key={u.id} data-flow-hints={u.id}>
                <button type="button" className="wk-link-btn" onClick={() => p.onOpen('sugg', u.id)}>{t('cantoriumEdit.takes.take', { n: u.n })}</button>{' '}
                {u.hints === null ? t('cantoriumEdit.takes.waiting') : (
                  <>
                    {t('cantoriumEdit.flow.correct.open', { clear: u.hints.clear.length, small: u.hints.small.length, look: u.hints.look.length })}{' '}
                    {u.corrected === 0 ? t('cantoriumEdit.flow.correct.untouched') : (
                      <button type="button" className="wk-link-btn" onClick={() => p.onOpen('changes', u.id)}>{t('cantoriumEdit.flow.correct.corrected', { count: u.corrected })}</button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {step2 === 'open' && <p>{t('cantoriumEdit.flow.correct.chooseFirst')}</p>}
          {p.canWrite && (clear > 0 || small > 0) && (
            <div className="ct-ed-flow-act">
              {clear > 0 && <WorkButton label={t('cantoriumEdit.flow.correct.clear', { count: clear })} icon="check" run={() => p.onAccept('clear')} attrs={{ 'data-act': 'flow-clear' }} />}
              {small > 0 && <WorkButton label={t('cantoriumEdit.flow.correct.small', { count: small })} className="wk-btn wk-btn-quiet" run={() => p.onAccept('small')} attrs={{ 'data-act': 'flow-small' }} />}
            </div>
          )}
        </Step>

        <Step n={4} state={step4} title={t('cantoriumEdit.flow.sound.title')} what={t('cantoriumEdit.flow.sound.what')}>
          <ul className="ct-ed-flow-list">
            {heard.map(({ u, h }) => (
              <li key={u.id} data-flow-sound={u.id} data-heard={h}>
                <button type="button" className="wk-link-btn" onClick={() => p.onOpen('render', u.id)}>{t('cantoriumEdit.takes.take', { n: u.n })}</button>{' '}
                {t(`cantoriumEdit.flow.sound.${h}`, { tier: u.sound.tier ?? '' })}
                {(h === 'failed' || h === 'quickOnly') && <> <button type="button" className="wk-link-btn" onClick={() => p.onRenderAgain(u.id)}>{t('cantoriumEdit.status.retry')}</button></>}
              </li>
            ))}
          </ul>
          <p>{t(`cantoriumEdit.status.saving.${p.saving}`)}{p.saving === 'saved' && <> · {t('cantoriumEdit.flow.sound.safe')}</>}</p>
          {p.bypass && corrected > 0 && <p>{t('cantoriumEdit.flow.sound.bypass')}</p>}
        </Step>
      </ol>
    </div>
  );
}
