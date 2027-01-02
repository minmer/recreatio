/** ORBIS — one tower in the tree (order 4.6): ask, explain where needed, ask once more, go on. */

import { useCallback, useEffect, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { TowerId } from '../../core/types';
import type { Given, Outcome, Session, TreeAction, TreeVisit } from '../../run/session';
import { Trouble, useLoad, useNames, Wait, Waiting } from '../learn/common';
import { Gains } from '../learn/Gains';
import { QuestionStage } from '../learn/QuestionStage';
import { Slides } from '../learn/Slides';

export function Visit({ session, tower, onPassed }: { readonly session: Session; readonly tower: TowerId; readonly onPassed: () => void }) {
  const t = useT();
  const names = useNames(session);
  const visit = useLoad<TreeVisit>(() => session.visit(tower), tower);
  const [step, setStep] = useState<{ readonly action: TreeAction; readonly number: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [left, setLeft] = useState(false);
  const count = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);
  const passed = useRef(onPassed);
  passed.current = onPassed;

  const on = useCallback(() => {
    const v = visit.value;
    if (v === undefined || busy.current) return;
    busy.current = true;
    setFailed(false);
    v.step().then(
      (action) => {
        busy.current = false;
        if (!alive.current) return;
        if (action.do === 'on') { passed.current(); return; }
        setStep({ action, number: count.current });
        count.current += 1;
      },
      () => { busy.current = false; if (alive.current) setFailed(true); });
  }, [visit.value]);
  const begun = useRef<TreeVisit | null>(null);
  useEffect(() => {
    alive.current = true;
    if (visit.value !== undefined && begun.current !== visit.value) { begun.current = visit.value; on(); }
    return () => { alive.current = false; };
  }, [visit.value, on]);

  if (visit.failed) return <Trouble session={session} retry={visit.retry} />;
  if (failed) return <Trouble session={session} retry={on} />;
  if (step === null) return <Wait shape="question" />;
  const v = visit.value!;
  const { action } = step;
  if (action.do === 'explain') {
    const read = () => { v.explained(); setOutcome(null); setLeft(true); on(); };
    return (
      <div className="orl-run" data-ort-explain={tower}>
        <p className="orl-note">{t('orbisTree.visit.explain')}</p>
        {action.page.slides.length > 0 ? (
          <Slides key={step.number} session={session} slides={action.page.slides} identity={`${tower}:${step.number}`} heading={names.tower(tower)} doneLabel={t('orbisTree.visit.again')} onDone={read} />
        ) : <button type="button" className="wk-btn orl-main" onClick={read}>{t('orbisTree.visit.again')}</button>}
      </div>
    );
  }
  if (action.do !== 'ask') return null;
  const answer = async (given: Given) => {
    const got = await v.answer(action.turn, given);
    if (alive.current) setOutcome(got);
  };
  return (
    <div className="orl-run" data-ort-ask={tower}>
      {left && <p className="orl-note">{t('orbisTree.visit.second')}</p>}
      <Gains session={session} outcome={outcome} />
      <QuestionStage explainRight key={step.number} session={session} turn={action.turn} number={step.number} onAnswer={answer} onNext={on} onSkip={(sound) => { v.skip(action.turn, sound); on(); }}
        onUnknown={() => { v.unknown(); on(); }} unknownLabel={t('orbisTree.visit.unknown')} />
      <Waiting session={session} />
    </div>
  );
}
