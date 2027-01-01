/** ORBIS — GREY LAND: what would bring something here, each with one press. An invitation, never a backlog. */

import { useT } from '../../../core/i18n';
import type { RegionId } from '../../core/types';
import type { Chosen, Picked } from '../../run/chosen';
import type { World, WorldFilter } from '../../world/world';
import { sayings } from './said';
import './choice.css';

const MOST = 4;
export function Invites({ chosen, world, region, now, take }: {
  readonly chosen: Chosen; readonly world: World; readonly region: RegionId;
  /** What is picked just now, while choosing. */
  readonly now?: Picked;
  readonly take: (filter: WorldFilter) => void;
}) {
  const t = useT();
  const say = sayings(chosen, world, t), found = chosen.invites(region, now);
  return (
    <div className="orb-part" data-orb-invites={found.length}>
      <p>{t(found.length === 0 ? 'orbisChoice.grey.nothing' : 'orbisChoice.grey.text')}</p>
      {found.length > 0 && (
        <ul className="orb-invites">
          {found.slice(0, MOST).map(({ filter, towers }) => (
            <li key={filter.id}>
              <span><strong>{say.filter(filter)}</strong><small>{t('orbisChoice.grey.here', { count: towers })}</small></span>
              <button type="button" className="wk-btn wk-btn-line" aria-label={t('orbisChoice.take', { name: say.filter(filter) })} data-orb-take={filter.name} onClick={() => take(filter)}>{t('orbisChoice.grey.take')}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
