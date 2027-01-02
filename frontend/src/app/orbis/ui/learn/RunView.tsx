/** ORBIS — a round of questions on its own address: a tower, the arena of a region, a repetition (order 4.5). */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Outcome, Run, Session } from '../../run/session';
import { Screen, Trouble, useArrive, useLoad, useNames, useRevision, Wait, type Go } from './common';
import { MAP, towerPath, TREE } from './paths';
import { PutOffNote } from './PutOffNote';
import { RunEnd } from './RunEnd';
import { Running } from './Running';

export interface RunViewProps {
  readonly session: Session;
  /** `of`: what `at` is, for a repetition: tower and region ids look alike. */
  readonly run: { readonly kind: Run['kind']; readonly at: string | null; readonly of?: 'tower' | 'region' };
  readonly go: Go;
}

const start = async (session: Session, kind: Run['kind'], at: string | null, of: 'tower' | 'region'): Promise<Run | null> =>
  kind === 'tower' ? session.startTower(at!) : kind === 'arena' ? session.startArena(at!) : kind === 'repeat' ? session.startRepeat(at, of) : session.treeRepeat();

export default function RunView(p: RunViewProps) {
  return <Round key={`${p.run.kind}:${p.run.of ?? ''}:${p.run.at ?? ''}`} {...p} />;
}
export { RunView };

function Round({ session, run: { kind, at, of = 'region' }, go }: RunViewProps) {
  const t = useT();
  const names = useNames(session);
  useRevision(session);
  const [again, setAgain] = useState(0);
  /* A repetition says first how long it is (order 4.6). */
  const [begun, setBegun] = useState(kind !== 'repeat');
  const [ended, setEnded] = useState<Outcome['won'] | null>(null);
  const count = useLoad(() => (kind === 'repeat' ? session.countRepeat(at, of) : Promise.resolve(0)), `count:${again}`);
  const run = useLoad(() => (begun ? start(session, kind, at, of) : Promise.resolve(null)), `run:${begun}:${again}`);
  const heading = useArrive<HTMLHeadingElement>(`${begun}:${count.value === undefined}`);

  const isTower = kind === 'tower' || (kind === 'repeat' && at !== null && of === 'tower');
  const title = at === null ? names.words(session.world.title) : isTower ? names.tower(at) : names.region(at);
  const backPath = isTower ? towerPath(at!) : kind === 'tree-repeat' ? TREE : MAP;
  const back = backPath === MAP ? t('orbisLearn.back.map') : backPath === TREE ? t('orbisLearn.back.tree') : t('orbisLearn.back.tower');
  const what = kind === 'arena' ? t('orbisLearn.run.arena') : kind === 'tower' ? t('orbisLearn.run.tower') : t('orbisLearn.run.repeat');

  let body;
  if (!begun) {
    body = count.failed ? <Trouble session={session} retry={count.retry} /> : count.value === undefined ? <Wait shape="lines" /> : count.value === 0 ? (
      <section className="orl-end" data-orl-nothing="">
        <h2 ref={heading} tabIndex={-1} className="wk-h2">{t('orbisLearn.run.nothingDue')}</h2>
        <p className="orl-lede">{t('orbisLearn.run.nothingDueSays')}</p>
        <PutOffNote session={session} onAsk={() => setAgain((n) => n + 1)} />
        <div className="orl-actions"><button type="button" className="wk-btn orl-main" onClick={() => go(backPath)}>{back}</button></div>
      </section>
    ) : (
      <section className="orl-end" data-orl-intro="">
        <h2 ref={heading} tabIndex={-1} className="wk-h2">{t('orbisLearn.run.ifAllRight', { count: count.value })}</h2>
        <p className="orl-lede">{t('orbisLearn.run.repeatSays')}</p>
        <div className="orl-actions"><button type="button" className="wk-btn orl-main" onClick={() => setBegun(true)} data-orl-start="">{t('orbisLearn.run.start')}</button></div>
      </section>
    );
  } else if (run.failed) body = <Trouble session={session} retry={run.retry} />;
  else if (run.value === undefined) body = <Wait shape="question" />;
  else if (run.value === null) body = <p className="orl-lede" data-orl-nothing="">{t('orbisLearn.run.nothingDue')}</p>;
  else if (ended !== null) {
    body = <RunEnd session={session} run={run.value} won={ended} go={go} again={() => { setEnded(null); setBegun(false); setAgain((n) => n + 1); }} />;
  } else body = <Running key={again} session={session} run={run.value} onDone={setEnded} />;

  return (
    <Screen name={`run-${kind}`} back={back} onBack={() => go(backPath)} aside={<span>{what} · {title}</span>}>
      {body}
    </Screen>
  );
}
