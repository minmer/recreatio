/**
 * ORBIS — WHAT A TOWER SAYS WHERE ONLY A PART OF THE WORLD IS CHOSEN: why it is here, what is still to come, what it waits for. It names only what a
 * higher class of a chosen subject brings; what nobody chose is not mentioned (D99). A whole tower that was chosen says nothing.
 */

import { useT } from '../../../core/i18n';
import type { TowerId } from '../../core/types';
import type { Session } from '../../run/session';
import { sayings } from './said';
import './choice.css';

export function TowerSays({ session, tower, later = 0, offer = false, toTower }: {
  readonly session: Session; readonly tower: TowerId;
  /** Questions that wait for something else (`TowerPage.later`). */
  readonly later?: number;
  /** A tower outside of the choice can be added here; on the map opening it does that. */
  readonly offer?: boolean;
  readonly toTower: (id: TowerId) => void;
}) {
  const t = useT();
  const { chosen } = session, its = chosen?.tower(tower) ?? null;
  if (chosen === undefined || its === null) return null;
  const say = sayings(chosen, session.world, t), level = session.look(tower).level;
  if (its.how === 'hidden') {
    return (
      <div className="orb-part" data-orb-part="hidden">
        <p>{t(chosen.wonHidden(tower) ? 'orbisChoice.tower.hiddenWon' : 'orbisChoice.tower.hidden')}</p>
        {offer && <div className="orb-actions"><button type="button" className="wk-btn wk-btn-line" data-orb-part-add="" onClick={() => chosen.add(tower)}>{t('orbisChoice.tower.add')}</button></div>}
      </div>
    );
  }
  if (its.how === 'waits') {
    const first = its.waitsFor[0];
    return (
      <div className="orb-part" data-orb-part="waits">
        <p>{first !== undefined && <strong>{say.comesWith(first.step)}</strong>} {t('orbisChoice.tower.waits')}</p>
        {first !== undefined && (
          <div className="orb-actions">
            <button type="button" className="wk-btn wk-btn-line" data-orb-part-to={first.tower} onClick={() => toTower(first.tower)}>{t('orbisChoice.tower.to', { tower: say.tower(first.tower) })}</button>
            <button type="button" className="wk-btn wk-btn-line" data-orb-part-take="" onClick={() => chosen.take({ id: '', ...first.step })}>{t('orbisChoice.take', { name: say.upTo(first.step) })}</button>
          </div>
        )}
      </div>
    );
  }
  const classes = [...new Set(its.coming.map((c) => c.step.class))].sort((a, b) => a - b), last = classes[classes.length - 1];
  const top = its.cameFor?.top, lines = [
    top !== undefined && t('orbisChoice.tower.along', { tower: say.tower(top) }),
    its.grown !== null && t('orbisChoice.tower.grown', { won: its.grown, count: its.on }),
    last !== undefined && `${t(classes.length === 1 ? 'orbisChoice.tower.comes' : 'orbisChoice.tower.comesBy', { on: its.on, count: its.on + its.coming.length, class: last })}${level < 1 ? ` ${t('orbisChoice.tower.still')}` : ''}`,
    later > 0 && t('orbisChoice.tower.later', { count: later })
  ].filter((l): l is string => typeof l === 'string');
  if (lines.length === 0) return null;
  return <div className="orb-part" data-orb-part={its.how}>{lines.map((l) => <p key={l}>{l}</p>)}</div>;
}
