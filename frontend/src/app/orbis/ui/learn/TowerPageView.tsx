/**
 * ORBIS — THE PAGE OF A TOWER (order 4.1, 4.4): how it stands, what of it is secure, one next step. The explanation with its
 * practice questions and the bridges open on the same address.
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { LevelMark } from '../../../ui/LevelMark';
import { MenuButton } from '../../../ui/Menu';
import type { TowerId } from '../../core/types';
import type { Given, Outcome, Session, TowerPage, Turn } from '../../run/session';
import { TowerSays } from '../choice/TowerSays';
import { StoriesAt } from '../story/StoryRows';
import { levelWord } from '../map/Panel';
import { Screen, Trouble, useArrive, useLoad, useNames, useRevision, Wait, Waiting, type Go } from './common';
import { Gains } from './Gains';
import { askPath, MAP, towerPath, TREE } from './paths';
import { QuestionStage } from './QuestionStage';
import { RunEnd } from './RunEnd';
import { Running } from './Running';
import { Slides } from './Slides';

export interface TowerPageViewProps { readonly session: Session; readonly tower: TowerId; readonly go: Go }

export type Standing = 'secure' | 'due' | 'unknown';
export const standingOf = (knowness: number | null): Standing => (knowness === null || knowness < 0.1 ? 'unknown' : knowness >= 1 - 1e-9 ? 'secure' : 'due');
const SIGN: Record<Standing, string> = { secure: '✓', due: '↻', unknown: '○' };

export type Action = 'learn' | 'show' | 'refresh' | 'map';
/** The one thing the state asks for. */
export function mainAction(level: number, due: number, known: boolean, slides: boolean): Action {
  if (due > 0) return 'refresh';
  if (level === -1) return 'show';
  if (level === 0) return known || !slides ? 'show' : 'learn';
  return level < 3 ? 'show' : 'map';
}

type Mode = { readonly is: 'page' } | { readonly is: 'read' } | { readonly is: 'practise'; readonly at: number } | { readonly is: 'ready' } | { readonly is: 'bridge'; readonly id: string } | { readonly is: 'refresh' };

export default function TowerPageView(p: TowerPageViewProps) {
  return <Tower key={p.tower} {...p} />;
}
export { TowerPageView };

function Tower({ session, tower, go }: TowerPageViewProps) {
  const t = useT();
  const names = useNames(session);
  const revision = useRevision(session);
  /* Another choice is another page: with other parts of it. */
  const page = useLoad(() => session.page(tower), `${tower}:${session.chosen?.now?.at ?? ''}`);
  const due = useLoad(() => session.countRepeat(tower, 'tower'), `${tower}:${revision}`);
  useEffect(() => { session.sight([tower]); }, [session, tower]);
  const [dueWas, setDueWas] = useState<number | undefined>(undefined);
  if (due.value !== undefined && due.value !== dueWas) setDueWas(due.value);
  const [mode, setMode] = useState<Mode>({ is: 'page' });
  /* The page was read before the bridge: what has been seen since is kept here. */
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const title = names.tower(tower);

  if (mode.is === 'page') {
    return (
      <Screen name="tower" back={t('orbisLearn.back.map')} onBack={() => go(MAP)}>
        {page.failed ? <Trouble session={session} retry={page.retry} /> : page.value === undefined || dueWas === undefined && !due.failed ? (
          <><h1 className="wk-h1">{title}</h1><Wait shape="list" rows={4} /></>
        ) : (
          <Front session={session} page={{ ...page.value, bridges: page.value.bridges.map((b) => (seen.has(b.id) ? { ...b, seen: true } : b)) }} due={dueWas ?? 0} go={go} read={() => setMode({ is: 'read' })} refresh={() => setMode({ is: 'refresh' })} bridge={(id) => setMode({ is: 'bridge', id })} />
        )}
        <Waiting session={session} />
      </Screen>
    );
  }

  const value = page.value!;
  const leave = () => setMode({ is: 'page' });
  if (mode.is === 'refresh') return <Refresh session={session} tower={tower} title={title} leave={leave} go={go} />;
  if (mode.is === 'bridge') {
    const bridge = value.bridges.find((b) => b.id === mode.id)!;
    return (
      <Screen name="bridge" back={t('orbisLearn.back.tower')} onBack={leave} aside={<span>{t('orbisLearn.bridge.to', { tower: names.tower(bridge.to) })}</span>}>
        <Slides session={session} slides={bridge.slides} identity={bridge.id} heading={t('orbisLearn.bridge.to', { tower: names.tower(bridge.to) })}
          doneLabel={t('orbisLearn.bridge.done')} onDone={leave} onSeenAll={() => { session.seenBridge(bridge.id); setSeen((s) => new Set(s).add(bridge.id)); }} />
      </Screen>
    );
  }
  const afterReading = () => setMode(value.practice.length > 0 ? { is: 'practise', at: 0 } : { is: 'ready' });
  return (
    <Screen name={mode.is} back={t('orbisLearn.back.tower')} onBack={leave} aside={<span>{title}</span>}>
      {mode.is === 'read' && (
        <Slides session={session} slides={value.slides} identity={tower} heading={title} onDone={afterReading}
          doneLabel={value.practice.length > 0 ? t('orbisLearn.slides.practise') : t('orbisLearn.slides.done')} />
      )}
      {mode.is === 'practise' && (
        <Practice key={mode.at} session={session} tower={tower} id={value.practice[mode.at]!} number={mode.at} all={value.practice.length}
          next={() => setMode(mode.at + 1 < value.practice.length ? { is: 'practise', at: mode.at + 1 } : { is: 'ready' })} skip={() => setMode({ is: 'ready' })} />
      )}
      {mode.is === 'ready' && <Ready title={title} go={() => go(askPath(tower))} back={leave} />}
      <Waiting session={session} />
    </Screen>
  );
}

/* On this address: a tower's id and a region's look alike, so `repeat/<id>` is left to the map's regions. */
function Refresh({ session, tower, title, leave, go }: { readonly session: Session; readonly tower: TowerId; readonly title: string; readonly leave: () => void; readonly go: Go }) {
  const t = useT();
  const run = useLoad(() => session.startRepeat(tower, 'tower'), tower);
  const [won, setWon] = useState<Outcome['won'] | null>(null);
  return (
    <Screen name="refresh" back={t('orbisLearn.back.tower')} onBack={leave} aside={<span>{t('orbisLearn.run.repeat')} · {title}</span>}>
      {run.failed ? <Trouble session={session} retry={run.retry} /> : run.value === undefined ? <Wait shape="question" />
        : won === null ? <Running session={session} run={run.value} onDone={setWon} />
          : <RunEnd session={session} run={run.value} won={won} tower={tower} again={leave} go={(path) => (path === towerPath(tower) ? leave() : go(path))} />}
    </Screen>
  );
}

function Front({ session, page, due, go, read, refresh, bridge }: {
  readonly session: Session; readonly page: TowerPage; readonly due: number; readonly go: Go; readonly read: () => void; readonly refresh: () => void; readonly bridge: (id: string) => void;
}) {
  const t = useT();
  const names = useNames(session);
  const tower = page.tower;
  const level = session.look(tower).level;
  const groups = page.groups.map((g) => ({ id: g.id, title: names.words(g.title), is: standingOf(session.group(g.id)) }));
  const counts = (is: Standing) => groups.filter((g) => g.is === is).length;
  const known = counts('secure') + counts('due') > 0;
  const hasSlides = page.slides.length > 0;
  const main = mainAction(level, due, known, hasSlides), waits = session.chosen?.tower(tower)?.how === 'waits';

  const doing: Record<Action, { readonly label: string; readonly run: () => void }> = {
    learn: { label: t('orbisLearn.tower.learn'), run: read },
    show: { label: level === -1 ? t('orbisLearn.tower.refresh') : t('orbisLearn.tower.show'), run: () => go(askPath(tower)) },
    refresh: { label: t('orbisLearn.tower.refreshCount', { count: due }), run: refresh },
    map: { label: t('orbisLearn.back.map'), run: () => go(MAP) }
  };
  const more = [
    main !== 'learn' && hasSlides && { label: t('orbisLearn.tower.learn'), onSelect: read },
    main !== 'show' && { label: t('orbisLearn.tower.show'), onSelect: () => go(askPath(tower)) },
    {
      label: t('orbisLearn.tower.goal'), onSelect: () => {
        session.chosen?.want(tower);
        if (!session.goals.some((g) => g.kind === 'tower' && g.id === tower)) session.setGoals([...session.goals, { kind: 'tower', id: tower }]);
        go(TREE);
      }
    },
    ...page.bridges.filter((b) => b.seen).map((b) => ({ label: t('orbisLearn.bridge.again', { tower: names.tower(b.to) }), onSelect: () => bridge(b.id) }))
  ];

  return (
    <div className="orl-tower mo-fade">
      <header className="orl-head">
        <h1 className="wk-h1">{names.tower(tower)}</h1>
        <p className={`orl-level is-${level}`} data-orl-level={level}>
          <LevelMark level={Math.max(0, level)} label={levelWord(level, t)} shown />
          {level === 3 && <span className="orl-star" aria-hidden="true">★</span>}
        </p>
        {level === -1 && <p className="orl-lede">{t('orbisLearn.tower.fallen')}</p>}
      </header>

      {session.chosen?.part === true && <TowerSays session={session} tower={tower} later={page.later ?? 0} offer toTower={(id) => go(towerPath(id))} />}

      {page.missing.length > 0 && !waits && (
        <section className="orl-missing" aria-labelledby="orl-missing">
          <h2 id="orl-missing" className="wk-h3">{t('orbisLearn.tower.missing')}</h2>
          <ul>{page.missing.map((id) => <li key={id}><button type="button" className="wk-link-btn" data-orl-missing={id} onClick={() => go(towerPath(id))}>{names.tower(id)} <Icon name="next" /></button></li>)}</ul>
          <p className="orl-quiet">{t('orbisLearn.tower.open')}</p>
        </section>
      )}

      <div className="orl-actions">
        <button type="button" className="wk-btn orl-main" data-orl-main={main} onClick={doing[main].run}>{doing[main].label}</button>
        <MenuButton label={t('orbisMap.panel.moreOf', { name: names.tower(tower) })} text={t('orbisMap.panel.more')} items={more} />
      </div>
      <StoriesAt session={session} kind="tower" id={tower} open={(...trail) => go(trail.join('/'))} />

      <section aria-labelledby="orl-groups">
        <h2 id="orl-groups" className="wk-h3">{t('orbisLearn.tower.inside')}</h2>
        <p className="orl-quiet" data-orl-summary="">
          {(['secure', 'due', 'unknown'] as const).filter((is) => counts(is) > 0).map((is) => t(`orbisLearn.group.count.${is}`, { count: counts(is) })).join(' · ')}
        </p>
        <ul className="orl-list">
          {groups.map((g) => (
            <li key={g.id} className={`orl-row is-${g.is}`}>
              <span className="orl-sign" aria-hidden="true">{SIGN[g.is]}</span>
              <span className="orl-row-name">{g.title}</span>
              <span className="orl-row-said">{t(`orbisLearn.group.is.${g.is}`)}</span>
            </li>
          ))}
        </ul>
      </section>

      {page.bridges.filter((b) => !b.seen).map((b) => (
        <section key={b.id} className="orl-bridge">
          <p>{t('orbisLearn.bridge.offer', { tower: names.tower(b.to) })}</p>
          <button type="button" className="wk-btn wk-btn-line" data-orl-bridge={b.id} onClick={() => bridge(b.id)}>{t('orbisLearn.bridge.read')}</button>
        </section>
      ))}
    </div>
  );
}

function Practice({ session, tower, id, number, all, next, skip }: {
  readonly session: Session; readonly tower: TowerId; readonly id: string; readonly number: number; readonly all: number; readonly next: () => void; readonly skip: () => void;
}) {
  const t = useT();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const turn = useLoad<Turn | null>(() => session.practiceTurn(tower, id), id);
  /* One that cannot be shown is passed over. */
  const skipped = turn.value === null;
  const onward = useRef(next);
  onward.current = next;
  useEffect(() => { if (skipped) onward.current(); }, [skipped]);
  const answer = async (given: Given) => { setOutcome(await session.practise(tower, turn.value!, given)); };
  return (
    <div className="orl-run" data-orl-practice={number}>
      <p className="orl-left">{t('orbisLearn.practice.count', { at: number + 1, all })}</p>
      <p className="orl-note">{t('orbisLearn.practice.says')}</p>
      <Gains session={session} outcome={outcome} />
      {turn.failed ? <Trouble session={session} retry={turn.retry} /> : turn.value === undefined || turn.value === null ? <Wait shape="question" /> : (
        <QuestionStage explainRight session={session} turn={turn.value} number={number} onAnswer={answer} onNext={next} onSkip={(sound) => { session.skip(turn.value!, sound); next(); }} />
      )}
      <div className="orl-skip"><button type="button" className="wk-link-btn" onClick={skip} data-orl-skip="">{t('orbisLearn.practice.skip')}</button></div>
    </div>
  );
}

function Ready({ title, go, back }: { readonly title: string; readonly go: () => void; readonly back: () => void }) {
  const t = useT();
  const heading = useArrive<HTMLHeadingElement>('ready');
  return (
    <section className="orl-end" data-orl-ready="">
      <h2 ref={heading} tabIndex={-1} className="wk-h2">{t('orbisLearn.ready.title')}</h2>
      <p className="orl-lede">{t('orbisLearn.ready.says', { tower: title })}</p>
      <div className="orl-actions">
        <button type="button" className="wk-btn orl-main" onClick={go} data-orl-main="show">{t('orbisLearn.tower.show')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={back}>{t('orbisLearn.ready.later')}</button>
      </div>
    </section>
  );
}
