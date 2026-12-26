/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §4, §D3) — THE WORLD'S ENTRANCE (`worldmap/WorldScreen.tsx`): a calm card in the workspace; the map
 * never opens by itself.
 * <code>
 *   what it is       the base's own sentence (its settings); without one, how many regions and towers it has
 *   the next step    the same card as everywhere: at the first opening two or three regions to begin with (the choice is the goal)
 *   Open the map     always there, also while the step is being found
 *   Your goal        a region or a story, changeable at any time
 *   Worlds of the group   the way to the map of its group, when it is in one (`worlds/GroupWay.tsx`)
 *   Keep on this device   for the way without a network (`WorldOnDevice.tsx`; the head of the page leaves its own out meanwhile)
 * </code>
 * No movement of its own but the card's M7.
 */

import { useMemo, type ReactNode, type Ref } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Card } from '../cardBasics';
import type { Learner } from '../learn';
import { useCtx } from '../ui';
import { WorldOnDevice } from '../WorldOnDevice';
import { GroupWay } from '../worlds/GroupWay';
import '../worldmap/worldStart.css';
import { GoalPick } from './GoalPick';
import { NextStepBody } from './NextStepCard';
import { leafRegions } from './regionsNow';
import { useNextStep } from './useNextStep';

export function WorldCard({ title, learner, cards, failed, button, onOpen }: {
  readonly title: string;
  readonly learner: Learner | null;
  readonly cards: readonly Card[] | null;
  /** The questions could not be made: the map says more (its loading layer has the way to try again). */
  readonly failed: boolean;
  readonly button: Ref<HTMLButtonElement>;
  readonly onOpen: () => void;
}) {
  const t = useT();
  const { lib, me, who, base, href, name, learnerStatus } = useCtx();
  const found = useNextStep({ lib, me, href, baseName: name, learner, cards, waits: learner === null && learnerStatus?.status === 'loading' });
  const now = failed ? { ready: true, next: null, words: null, failed: true } : found;
  const { next, words } = now;
  const own = lib.settings().description;
  const about = useMemo(() => {
    if (own !== undefined) return own;
    if (next === null) return null;
    const regions = leafRegions(next).length;
    const towers = next.model.order.length;
    return regions < 2 ? t('cogitaNext.start.towers', { count: towers }) : t('cogitaNext.start.regions', { count: towers, regions });
  }, [own, next, t]);
  /* Where the step itself is only "open the map", one button says it. */
  const plain = words !== null && (words.what === 'done' || words.href === href('swiat')) && !(words.what === 'choose' && learner !== null);
  const open = (first: boolean): ReactNode => (
    <button ref={button} type="button" className={`wk-btn${first ? '' : ' wk-btn-line'} cg-next-btn`} title={t('cogitaWorld.map.startNote')} onClick={onOpen} data-world-start-go=""><Icon name="map" />{t('cogitaNext.openMap')}</button>
  );
  return (
    <section className="cg-wm-start cg-world-card" data-world-start="ready" aria-label={title}>
      <span className="cg-wm-start-sign" aria-hidden="true"><Icon name="map" /></span>
      <p className="cg-world-about" data-world-about="">{about}</p>
      <NextStepBody now={now} lib={lib} href={href} learner={learner} bare {...(plain || now.failed ? { main: open(true), beside: null } : { beside: open(false) })} onSame={onOpen} />
      {next !== null && learner !== null && <GoalPick next={next} learner={learner} libraryId={lib.libraryId} baseName={name} />}
      <GroupWay look="card" />
      {me !== null && who !== null && base !== undefined && <WorldOnDevice who={who} me={me} base={base} />}
    </section>
  );
}
