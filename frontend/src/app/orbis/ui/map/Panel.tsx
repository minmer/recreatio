/**
 * ORBIS MAP — THE PANEL OF WHAT IS CHOSEN: a region (title, question, how much is won, what is due) or a tower (title, level in
 * words, what is missing). One main action; the rest under "More". Beside the map on a computer, a sheet from below on a phone.
 */

import { useEffect, useState, type ReactNode } from 'react';

import { useT, type T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { LevelMark } from '../../../ui/LevelMark';
import { MenuButton } from '../../../ui/Menu';
import type { Words } from '../../content/content';
import type { Level, RegionId, TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { Session } from '../../run/session';
import { Invites } from '../choice/Invites';
import { TowerSays } from '../choice/TowerSays';
import { StoriesAt } from '../story/StoryRows';
import type { MapIndex } from './model';

export interface Actions {
  readonly select: (thing: { readonly kind: 'region' | 'tower'; readonly id: string }) => void;
  readonly close: () => void;
  /** An address below the world: `tower/<id>`, `arena/<region>`, `repeat/region/<region>`, `tree`. */
  readonly open: (...trail: readonly string[]) => void;
  /** Glide there. */
  readonly go: (thing: { readonly kind: 'region' | 'tower'; readonly id: string }) => void;
}

interface Common extends Actions {
  readonly session: Session;
  readonly index: MapIndex;
  readonly words: (words: Words | undefined) => string;
  /** Only a part of the world is chosen. */
  readonly part?: PartView | null;
}

export const levelWord = (level: Level, t: T): string =>
  t(level === 3 ? 'orbisMap.level.three' : level === 2 ? 'orbisMap.level.two' : level === 1 ? 'orbisMap.level.one' : level === -1 ? 'orbisMap.level.fallen' : 'orbisMap.level.none');

/** Above this a number of questions only frightens: then it is not said. */
export const MANY = 100;

/** "Repeat", with the number of questions while it is small; else a quiet line that the most helpful come first. */
export function RepeatButton({ count, onClick, className = '' }: { readonly count: number | null; readonly onClick: () => void; readonly className?: string }) {
  const t = useT();
  const many = count !== null && count > MANY;
  const button = (
    <button type="button" className={`wk-btn ${many ? '' : className}`} onClick={onClick}>
      {count === null || many ? t('orbisMap.panel.repeat') : t('orbisMap.panel.repeatCount', { count })}
    </button>
  );
  if (!many) return button;
  return (
    <span className={`orb-repeat ${className}`}>
      {button}
      <span className="orb-say">{t('orbisMap.panel.manyDue', { count: MANY })}</span>
    </span>
  );
}

/** The signs of the map again, so a colour is never needed to read them. */
export function Sign({ kind }: { readonly kind: 'due' | 'warn' | 'fallen' }) {
  return <span className={`orb-sign is-${kind}`} aria-hidden="true" />;
}

const addGoal = (session: Session, kind: 'tower' | 'region', id: string): void => {
  if (!session.goals.some((g) => g.kind === kind && g.id === id)) session.setGoals([...session.goals, { kind, id }]);
};

function Shell({ label, onClose, children }: { readonly label: string; readonly onClose: () => void; readonly children: ReactNode }) {
  const t = useT();
  return (
    <section className="orb-panel" aria-label={label} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <button type="button" className="wk-icon-btn orb-close" aria-label={t('orbisMap.panel.close')} title={t('orbisMap.panel.close')} onClick={onClose}><Icon name="x" /></button>
      {children}
    </section>
  );
}

export function RegionPanel({ id, session, index, words, close, open, go, part = null, town }: Common & { readonly id: RegionId; /** Shows it as a town (a trial). */ readonly town?: (() => void) | undefined }) {
  const t = useT();
  const region = index.world.regions.get(id);
  const look = session.region(id);
  const [questions, setQuestions] = useState<number | null>(null);
  const care = look.due + look.warn + look.fallen;
  const repeats = look.due + look.warn > 0;

  useEffect(() => {
    let alive = true;
    setQuestions(null);
    if (repeats) void session.countRepeat(id, 'region').then((n) => { if (alive) setQuestions(n); }, () => undefined);
    return () => { alive = false; };
  }, [session, id, repeats, session.revision]);

  if (region === undefined) return null;
  const title = words(region.title), along = look.along ?? { towers: 0, won: 0 };
  if (part?.empty(id) === true && session.chosen !== undefined) {
    const { chosen } = session;
    return (
      <Shell label={title} onClose={close}>
        <header className="orb-panel-head">
          <h2 className="wk-h2 orb-panel-title">{title}</h2>
          <p className="orb-panel-question">{words(region.question)}</p>
        </header>
        <Invites chosen={chosen} world={session.world} region={id} take={(f) => chosen.take(f)} />
      </Shell>
    );
  }
  const learn = () => { addGoal(session, 'region', id); open('tree'); };
  const conquer = () => open('arena', id);
  const repeat = () => open('repeat', 'region', id);
  /* What the state asks for: repeat what is due, else begin, else conquer. */
  const main = repeats && questions !== 0 ? 'repeat' : look.won === 0 && look.fallen === 0 ? 'learn' : 'conquer';

  return (
    <Shell label={title} onClose={close}>
      <header className="orb-panel-head">
        <h2 className="wk-h2 orb-panel-title">{title}</h2>
        <p className="orb-panel-question">{words(region.question)}</p>
      </header>
      {(look.towers > 0 || part === null) && (
        <>
          <p className="orb-panel-count">{t('orbisMap.panel.won', { won: look.won, count: look.towers })}</p>
          <progress className="orb-progress" value={look.won} max={Math.max(1, look.towers)} aria-hidden="true" />
        </>
      )}
      {along.towers > 0 && <p className="orb-panel-count">{t('orbisChoice.region.along', { won: along.won, count: along.towers })}</p>}
      {care > 0 && (
        <ul className="orb-care">
          {look.due > 0 && <li><Sign kind="due" />{t('orbisMap.care.due', { count: look.due })}</li>}
          {look.warn > 0 && <li><Sign kind="warn" />{t('orbisMap.care.warn', { count: look.warn })}</li>}
          {look.fallen > 0 && <li><Sign kind="fallen" />{t('orbisMap.care.fallen', { count: look.fallen })}</li>}
        </ul>
      )}
      {look.towers + along.towers === 0 ? <p className="orb-say">{t(part !== null ? 'orbisChoice.region.waits' : session.unread != null ? 'orbisMap.unread.some' : 'orbisMap.panel.empty')}</p> : (
        <div className="orb-actions">
          {main === 'repeat' ? <RepeatButton className="orb-main" count={questions} onClick={repeat} /> : (
            <button type="button" className="wk-btn orb-main" onClick={main === 'learn' ? learn : conquer}>
              {main === 'learn' ? t('orbisMap.panel.learn') : t('orbisMap.panel.conquer')}
            </button>
          )}
          <MenuButton
            label={t('orbisMap.panel.moreOf', { name: title })} text={t('orbisMap.panel.more')}
            items={[
              main !== 'learn' && { label: t('orbisMap.panel.learn'), onSelect: learn },
              main !== 'conquer' && { label: t('orbisMap.panel.conquer'), onSelect: conquer },
              main !== 'repeat' && repeats && { label: t('orbisMap.panel.repeat'), onSelect: repeat },
              { label: t('orbisMap.panel.show'), onSelect: () => go({ kind: 'region', id }) }
            ]}
          />
          {town !== undefined && <button type="button" className="wk-btn wk-btn-line" data-orb-to-town="" onClick={town}>{t('orbisTown.open')}</button>}
        </div>
      )}
      <StoriesAt session={session} kind="region" id={id} open={open} />
    </Shell>
  );
}

export function TowerPanel({ id, session, index, words, close, open, go, select, part = null }: Common & { readonly id: TowerId }) {
  const t = useT();
  const tower = index.world.towers.get(id);
  if (tower === undefined) return null;
  const look = session.look(id);
  const { missing } = session.needs(id);
  const above = (index.world.above.get(id) ?? []).filter((other) => index.world.towers.has(other) && (part === null || part.there(other)));
  const waits = part?.mark(id)?.waits === true, hidden = part !== null && !part.there(id);

  const goTo = (other: TowerId) => { select({ kind: 'tower', id: other }); go({ kind: 'tower', id: other }); };
  const region = index.world.regions.get(tower.region);
  const title = words(tower.title);

  const list = (heading: string, towers: readonly TowerId[]) => (
    <div className="orb-needs">
      <h3 className="orb-needs-head">{heading}</h3>
      <ul>
        {towers.slice(0, 6).map((other) => (
          <li key={other}>
            <button type="button" className="orb-need" onClick={() => goTo(other)}>
              {words(index.world.towers.get(other)!.title)}
            </button>
          </li>
        ))}
        {towers.length > 6 && <li className="orb-say">{t('orbisMap.panel.andMore', { count: towers.length - 6 })}</li>}
      </ul>
    </div>
  );

  return (
    <Shell label={title} onClose={close}>
      <header className="orb-panel-head">
        {region !== undefined && <button type="button" className="orb-where" onClick={() => select({ kind: 'region', id: tower.region })}>{words(region.title)}</button>}
        <h2 className="wk-h2 orb-panel-title">{title}</h2>
      </header>
      <p className="orb-level">
        <LevelMark level={Math.max(0, look.level)} label={levelWord(look.level, t)} shown />
        {look.level === 3 && <span className="orb-star" aria-hidden="true">★</span>}
      </p>
      {look.quiet === true && <p className="wk-note">{t('orbisRun.quiet')}</p>}
      {look.care > 0 && (
        <ul className="orb-care">
          <li><Sign kind={look.care === 1 ? 'due' : 'warn'} />{t(look.care === 1 ? 'orbisMap.panel.towerDue' : 'orbisMap.panel.towerWarn')}</li>
        </ul>
      )}
      {part !== null && <TowerSays session={session} tower={id} toTower={goTo} />}
      {missing.length > 0 && !waits && !hidden && list(t('orbisMap.panel.missing'), missing)}
      <div className="orb-actions">
        <button type="button" className="wk-btn orb-main" onClick={() => { session.chosen?.want(id); open('tower', id); }}>{t('orbisMap.panel.open')}</button>
        <MenuButton
          label={t('orbisMap.panel.moreOf', { name: title })} text={t('orbisMap.panel.more')}
          items={[
            { label: t('orbisMap.panel.ask'), onSelect: () => open('tower', id, 'ask') },
            { label: t('orbisMap.panel.goal'), onSelect: () => { session.chosen?.want(id); addGoal(session, 'tower', id); open('tree'); } },
            { label: t('orbisMap.panel.show'), onSelect: () => go({ kind: 'tower', id }) }
          ]}
        />
      </div>
      <StoriesAt session={session} kind="tower" id={id} open={open} />
      {above.length > 0 && (
        <details className="orb-above">
          <summary>{t('orbisMap.panel.above', { count: above.length })}</summary>
          {list(t('orbisMap.panel.aboveHead'), above)}
        </details>
      )}
    </Shell>
  );
}
