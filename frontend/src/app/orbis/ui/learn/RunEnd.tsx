/** ORBIS — the end of a round: what stands now, until when, and one next step. */

import { useT } from '../../../core/i18n';
import { LevelMark } from '../../../ui/LevelMark';
import type { Outcome, Run, Session } from '../../run/session';
import { levelWord } from '../map/Panel';
import { useArrive, useDate, useLoad, useNames, type Go } from './common';
import { PutOffNote } from './PutOffNote';
import { MAP, repeatPath, towerPath, TREE } from './paths';

export function RunEnd({ session, run, won, go, again, tower }: {
  readonly session: Session; readonly run: Run; readonly won: Outcome['won']; readonly go: Go; readonly again: () => void;
  /** A repetition begun on this tower's page. */
  readonly tower?: string;
}) {
  const t = useT();
  const names = useNames(session);
  const date = useDate();
  const heading = useArrive<HTMLHeadingElement>('end');
  const repeat = run.kind === 'repeat';
  const standing = run.standing();
  const rest = useLoad(() => (repeat ? session.countRepeat(null) : Promise.resolve(0)), 'rest');
  const fresh = new Set(won.map((w) => w.tower));
  const now = Date.now();
  const until = (id: string) => { const at = session.tower(id).repeat; return at !== null && at > now ? at : null; };

  const title = run.kind === 'arena' ? t('orbisLearn.end.arena') : repeat ? t('orbisLearn.end.repeat') : t('orbisLearn.end.tower');
  const list = run.kind === 'arena' ? [...standing].sort((a, b) => b.level - a.level) : standing;
  const wonCount = standing.filter((s) => s.level >= 1).length;

  const from = tower ?? (run.kind === 'tower' ? run.at : null);
  const back = from !== null
    ? { label: t('orbisLearn.end.toTower'), path: towerPath(from) }
    : run.kind === 'tree-repeat' ? { label: t('orbisLearn.end.toTree'), path: TREE } : { label: t('orbisLearn.end.toMap'), path: MAP };
  const more = repeat && (rest.value ?? 0) > 0 ? rest.value! : 0;

  return (
    <section className="orl-end" data-orl-end={run.kind}>
      <h1 ref={heading} tabIndex={-1} className="wk-h1">{title}</h1>
      {run.kind === 'arena' && <p className="orl-lede">{t('orbisLearn.end.wonOf', { count: standing.length, won: wonCount })}</p>}
      {list.length === 0 && <p className="orl-lede">{t('orbisLearn.end.nothing')}</p>}
      <ul className="orl-list">
        {list.map((s) => {
          const at = until(s.tower);
          return (
            <li key={s.tower} className="orl-row">
              <span className="orl-row-name">{names.tower(s.tower)}</span>
              {repeat ? (
                <span className="orl-row-said">{at !== null ? t('orbisLearn.end.secureUntil', { date: date(at) }) : t('orbisLearn.end.partly', { right: s.right, of: s.of })}</span>
              ) : (
                <span className="orl-row-said">
                  <LevelMark level={Math.max(0, s.level)} label={levelWord(s.level, t)} shown />
                  {s.level === 3 && <span className="orl-star" aria-hidden="true">★</span>}
                  <span className="orl-quiet">{t('orbisLearn.end.right', { right: s.right, of: s.of })}{fresh.has(s.tower) ? ` · ${t('orbisLearn.end.new')}` : ''}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <PutOffNote session={session} />
      <div className="orl-actions">
        {more > 0 ? (
          <>
            <button type="button" className="wk-btn orl-main" data-orl-main="rest" onClick={() => { if (run.at === null) again(); else go(repeatPath()); }}>{t('orbisLearn.end.rest', { count: more })}</button>
            <button type="button" className="wk-btn wk-btn-line" onClick={() => go(back.path)}>{back.label}</button>
          </>
        ) : (
          <button type="button" className="wk-btn orl-main" data-orl-main="back" onClick={() => go(back.path)}>{back.label}</button>
        )}
      </div>
    </section>
  );
}
