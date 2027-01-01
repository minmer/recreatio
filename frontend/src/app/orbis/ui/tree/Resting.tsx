/** ORBIS — A GOAL THAT RESTS because it is not in what is chosen, or waits for something that is not: said, with the way to change it. */

import { useT } from '../../../core/i18n';
import type { SavedGoal, Session } from '../../run/session';
import { Invites } from '../choice/Invites';
import { useNames, type Go } from '../learn/common';
import { CHOICE } from '../learn/paths';

export function Resting({ session, goal, why, go }: { readonly session: Session; readonly goal: SavedGoal; readonly why: 'hidden' | 'waits'; readonly go: Go }) {
  const t = useT(), names = useNames(session), chosen = session.chosen!;
  if (goal.kind === 'region') {
    return (
      <div className="ort-rest" data-ort-rest={why}>
        <p>{t(why === 'waits' ? 'orbisTree.rest.waits' : 'orbisTree.rest.region')}</p>
        {why === 'hidden' ? <Invites chosen={chosen} world={session.world} region={goal.id} take={(f) => chosen.take(f)} /> : <button type="button" className="wk-btn wk-btn-line" onClick={() => go(CHOICE)}>{t('orbisTree.rest.choice')}</button>}
      </div>
    );
  }
  return (
    <div className="ort-rest" data-ort-rest={why}>
      <p>{t(why === 'waits' ? 'orbisTree.rest.waits' : 'orbisTree.rest.hidden')}</p>
      <button type="button" className="wk-btn wk-btn-line" data-ort-rest-add={goal.id} aria-label={t('orbisTree.rest.addOne', { goal: names.tower(goal.id) })} onClick={() => chosen.add(goal.id)}>{t('orbisTree.rest.add')}</button>
    </div>
  );
}
