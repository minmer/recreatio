/**
 * ORBIS — "WAS THAT YOU?" Somebody signs in (or comes with a link of their own) in a tab in which somebody learned without: asked once whether to take it
 * along. Without a yes nothing is taken; after yes or no the tab holds nothing any more. Closed without an answer it asks again after reloading, as
 * long as this tab stays open. On a computer that several use the one who signs in may be somebody else, so the text says it first.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { endVisit } from '../../core/visit';
import { Modal } from '../../ui/Modal';
import { visitLeft } from '../store/visitAlong';

export interface VisitQuestionProps {
  /** Who would get it — `null`: no name is known. */
  readonly name: string | null;
  readonly take: () => Promise<boolean>;
  readonly onDone: (taken: boolean) => void;
}

export default function VisitQuestion({ name, take, onDone }: VisitQuestionProps) {
  const t = useT();
  const [left, setLeft] = useState<Awaited<ReturnType<typeof visitLeft>> | null>(null);
  const [state, setState] = useState<'ask' | 'busy' | 'failed' | 'over'>('ask');
  useEffect(() => {
    let alive = true;
    void visitLeft().then((got) => {
      if (!alive) return;
      /* Only looked around: nothing to ask, nothing to keep. */
      if (got.answers === 0 && !got.goals) { endVisit(); setState('over'); return; }
      setLeft(got);
    });
    return () => { alive = false; };
  }, []);
  if (left === null || state === 'over') return null;
  const over = (taken: boolean): void => { setState('over'); onDone(taken); };
  const yes = (): void => {
    setState('busy');
    void take().catch(() => false).then((taken) => { if (taken) over(true); else setState('failed'); });
  };
  return (
    <Modal title={t('orbisVisit.ask.title')} onClose={() => { if (state !== 'busy') setState('over'); }}>
      <div data-orb-visit-ask={left.answers}>
        <p>{left.answers === 0 ? t('orbisVisit.ask.goals') : t('orbisVisit.ask.text', { count: left.answers })}</p>
        <p>{name === null ? t('orbisVisit.ask.whoNoName') : t('orbisVisit.ask.who', { name })}</p>
        {state === 'failed' && <p className="wk-error" role="alert">{t('orbisVisit.ask.failed')}</p>}
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={state === 'busy'} onClick={yes} data-orb-visit-yes="">{t('orbisVisit.ask.yes')}</button>
          <button type="button" className="wk-btn wk-btn-line" disabled={state === 'busy'} onClick={() => { endVisit(); over(false); }} data-orb-visit-no="">{t('orbisVisit.ask.no')}</button>
        </div>
      </div>
    </Modal>
  );
}
