/**
 * ORBIS — REACHING A GOAL (order 4.6): the goals on top, one suggested next tower, any other can be opened; a visit asks first
 * and explains then. A repetition is offered on opening and after half an hour, only between two towers.
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Tree } from '../../core/tree';
import type { TowerId } from '../../core/types';
import type { Run, SavedGoal, Session } from '../../run/session';
import { Screen, Trouble, useArrive, useLoad, useNames, useRevision, Wait, type Go } from '../learn/common';
import { MAP, TREE } from '../learn/paths';
import { PutOffNote } from '../learn/PutOffNote';
import { RunEnd } from '../learn/RunEnd';
import { Running } from '../learn/Running';
import { GoalPick } from './GoalPick';
import { Resting } from './Resting';
import { nextOf } from './treeShape';
import { TreeDrawing, TreeRegions } from './TreeDrawing';
import { Visit } from './Visit';
import './tree.css';

/** From here on a tree is shown as regions first. */
const LARGE = 40;

export interface TreeViewProps { readonly session: Session; readonly go: Go }

type Mode =
  | { readonly is: 'tree' } | { readonly is: 'pick' } | { readonly is: 'visit'; readonly tower: TowerId; readonly times: number }
  | { readonly is: 'passed'; readonly tower: TowerId }
  | { readonly is: 'offer'; readonly run: Run; readonly passed?: TowerId } | { readonly is: 'repeat'; readonly run: Run; readonly passed?: TowerId }
  | { readonly is: 'repeated'; readonly run: Run; readonly passed?: TowerId };

export default function TreeView({ session, go }: TreeViewProps) {
  const t = useT();
  useRevision(session);
  const [mode, setMode] = useState<Mode>({ is: 'tree' });
  const [round, setRound] = useState(0);
  const [last, setLast] = useState<TowerId | undefined>(undefined);
  const goals = session.goals;
  const tree = useLoad<Tree>(() => session.tree(), `${round}:${goals.map((g) => `${g.kind}${g.id}`).join()}:${session.chosen?.now?.at ?? ''}`);
  const visits = useRef(0);

  /* On opening: is there something to bring up again first? */
  const asked = useRef(false);
  const modeNow = useRef(mode);
  modeNow.current = mode;
  useEffect(() => {
    if (asked.current || goals.length === 0) return;
    asked.current = true;
    session.treeRepeat().then((run) => { if (run !== null && modeNow.current.is === 'tree') setMode({ is: 'offer', run }); }, () => undefined);
  }, [session, goals.length]);

  const backToTree = () => { setRound((n) => n + 1); setMode({ is: 'tree' }); };
  const visit = (tower: TowerId) => { setLast(tower); visits.current += 1; setMode({ is: 'visit', tower, times: visits.current }); };
  const passed = (tower: TowerId) => {
    setRound((n) => n + 1);
    setMode({ is: 'passed', tower });
    if (session.timeForTreeRepeat) {
      session.treeRepeat().then((run) => { if (run !== null && modeNow.current.is === 'passed') setMode({ is: 'offer', run, passed: tower }); }, () => undefined);
    }
  };
  const save = (chosen: readonly SavedGoal[]) => { session.setGoals(chosen); asked.current = true; backToTree(); };
  const after = (from: TowerId | undefined) => (from === undefined ? setMode({ is: 'tree' }) : setMode({ is: 'passed', tower: from }));

  const picking = mode.is === 'pick' || goals.length === 0;
  const inTree = mode.is === 'tree' && !picking;
  const back = inTree || goals.length === 0 ? { label: t('orbisLearn.back.map'), run: () => go(MAP) } : { label: t('orbisLearn.back.tree'), run: backToTree };

  return (
    <Screen name={`tree-${picking ? 'pick' : mode.is}`} wide={inTree} back={back.label} onBack={back.run}>
      {picking ? (
        <GoalPick session={session} onDone={save} {...(goals.length > 0 ? { onCancel: backToTree } : {})} />
      ) : mode.is === 'visit' ? (
        <Visit key={mode.times} session={session} tower={mode.tower} onPassed={() => passed(mode.tower)} />
      ) : mode.is === 'passed' ? (
        tree.failed ? <Trouble session={session} retry={tree.retry} /> : tree.value === undefined ? <Wait shape="lines" /> : (
          <Passed session={session} tree={tree.value} tower={mode.tower} visit={visit} toTree={backToTree} />
        )
      ) : mode.is === 'offer' ? (
        <Offer run={mode.run} start={() => setMode({ is: 'repeat', run: mode.run, ...(mode.passed === undefined ? {} : { passed: mode.passed }) })} later={() => after(mode.passed)} />
      ) : mode.is === 'repeat' ? (
        /* Afterwards upwards without interruption. */
        <Running session={session} run={mode.run} onDone={() => { setRound((n) => n + 1); setMode({ is: 'repeated', run: mode.run, ...(mode.passed === undefined ? {} : { passed: mode.passed }) }); }} />
      ) : mode.is === 'repeated' ? (
        <RunEnd session={session} run={mode.run} won={[]} again={backToTree} go={(path) => { if (path === TREE) after(mode.passed); else go(path); }} />
      ) : tree.failed ? <Trouble session={session} retry={tree.retry} /> : tree.value === undefined ? (
        <><h1 className="wk-h1">{t('orbisTree.title')}</h1><Wait shape="list" rows={5} /></>
      ) : (
        <Overview session={session} tree={tree.value} {...(last === undefined ? {} : { last })} visit={visit} pick={() => setMode({ is: 'pick' })} go={go} />
      )}
    </Screen>
  );
}
export { TreeView };

/** There is nothing more to do: every goal is reached, or some of them rest. */
function useOver(session: Session, tree: Tree): string {
  const t = useT(), rest = tree.goals.filter(({ goal }) => session.chosen?.rests(goal as SavedGoal) != null).length;
  return rest === 0 ? t('orbisTree.reached') : t('orbisTree.rest.all', { count: rest });
}

function Overview({ session, tree, last, visit, pick, go }: { readonly go: Go; readonly session: Session; readonly tree: Tree; readonly last?: TowerId; readonly visit: (id: TowerId) => void; readonly pick: () => void }) {
  const t = useT();
  const names = useNames(session);
  const next = nextOf(tree, last), over = useOver(session, tree);
  const Shown = tree.nodes.size > LARGE ? TreeRegions : TreeDrawing;
  return (
    <div className="orl-tower mo-fade">
      <header className="orl-head">
        <h1 className="wk-h1">{t('orbisTree.title')}</h1>
        <ul className="ort-goals">
          {tree.goals.map(({ goal, done, towers, missing }) => {
            const rests = session.chosen?.rests(goal as SavedGoal) ?? null;
            return (
              <li key={`${goal.kind}:${goal.id}`} data-ort-goal={goal.id}>
                <b>{goal.kind === 'region' ? names.region(goal.id) : names.tower(goal.id)}</b>
                {rests !== null ? <Resting session={session} goal={goal as SavedGoal} why={rests} go={go} /> : (
                  <span>
                    {goal.kind === 'region' ? t('orbisTree.ofTowers', { done, count: towers }) : done >= towers ? t('orbisTree.state.done') : ''}
                    {missing > 0 ? `${goal.kind === 'region' ? ' · ' : ''}${t('orbisTree.toGo', { count: missing })}` : ''}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </header>
      {next === null ? <p className="wk-note" data-ort-reached="">{over}</p> : null}
      <div className="orl-actions">
        {next !== null && <button type="button" className="wk-btn orl-main" data-orl-main="next" onClick={() => visit(next)}>{t('orbisTree.next', { tower: names.tower(next) })}</button>}
        <button type="button" className={next === null ? 'wk-btn orl-main' : 'wk-link-btn'} onClick={pick} data-ort-change="">{t('orbisTree.change')}</button>
      </div>
      <Shown session={session} tree={tree} next={next} onOpen={visit} />
    </div>
  );
}

function Passed({ session, tree, tower, visit, toTree }: { readonly session: Session; readonly tree: Tree; readonly tower: TowerId; readonly visit: (id: TowerId) => void; readonly toTree: () => void }) {
  const t = useT();
  const names = useNames(session);
  const heading = useArrive<HTMLHeadingElement>(tower);
  const next = nextOf(tree, tower), over = useOver(session, tree);
  return (
    <section className="orl-end" data-ort-passed={tower}>
      <h2 ref={heading} tabIndex={-1} className="wk-h2">{t('orbisTree.passed.title', { tower: names.tower(tower) })}</h2>
      <p className="orl-lede">{next === null ? over : t('orbisTree.passed.says')}</p>
      <PutOffNote session={session} onAsk={toTree} />
      <div className="orl-actions">
        {next !== null && <button type="button" className="wk-btn orl-main" data-orl-main="next" onClick={() => visit(next)}>{t('orbisTree.next', { tower: names.tower(next) })}</button>}
        <button type="button" className={next === null ? 'wk-btn orl-main' : 'wk-btn wk-btn-line'} onClick={toTree} data-ort-totree="">{t('orbisTree.passed.tree')}</button>
      </div>
    </section>
  );
}

function Offer({ run, start, later }: { readonly run: Run; readonly start: () => void; readonly later: () => void }) {
  const t = useT();
  const heading = useArrive<HTMLHeadingElement>('offer');
  return (
    <section className="orl-end" data-ort-offer="">
      <h2 ref={heading} tabIndex={-1} className="wk-h2">{t('orbisLearn.run.ifAllRight', { count: run.left })}</h2>
      <p className="orl-lede">{t('orbisTree.offer.says')}</p>
      <div className="orl-actions">
        <button type="button" className="wk-btn orl-main" onClick={start} data-orl-start="">{t('orbisTree.offer.start')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={later} data-ort-later="">{t('orbisTree.offer.later')}</button>
      </div>
    </section>
  );
}
