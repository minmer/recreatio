/**
 * 2026-12-25 (owner: "if we have the batch, there should be the real sign that I see, okay, here I have this batch and I can select
 * which batch I want … so that it's easier to understand why I get this amount of guardians at this moment") — THE GROUP BAR over the
 * challenge's arena, the whole run long (GUARDIANS-ORDER §4):
 * <code>
 *   all      one line: everybody asks ("All at once · 40 guardians")
 *   groups   the line "Group 2 of 5 · Powstanie · 6 guardians" and one segment per group (its name, how many still stand in it, its
 *            state: asking, waiting, done ✓); a tap on a waiting one chooses it (`onPick`): during a moment the host switches at once,
 *            while a question is open it waits until "Dalej" and its segment carries a still "next" (`next`)
 *   motion   the active segment's fill is the bar's marker (MOTION-ORDER M4: it glides to the new group); nothing else moves
 * </code>
 */

import { useLayoutEffect, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Marker } from '../../../ui/useMarker';
import { groupOver, standingIn, type ChallengeState } from '../model/challenge';
import { groupName } from './ChallengeRun';

export function GroupBar({ cs, nameOf, next, onPick }: {
  readonly cs: ChallengeState;
  readonly nameOf: (id: string) => string;
  /** The group chosen while a question is open: it asks after "Dalej" (null: none). */
  readonly next: number | null;
  readonly onPick: (group: number) => void;
}) {
  const t = useT();
  const bar = useRef<HTMLDivElement | null>(null);
  /* The active segment stays in sight on a narrow screen (the bar scrolls sideways; no movement: it is put there). */
  useLayoutEffect(() => {
    const el = bar.current, on = el?.querySelector<HTMLElement>('.wk-seg-on');
    if (el == null || on == null) return;
    const l = on.offsetLeft, r = l + on.offsetWidth;
    if (l < el.scrollLeft) el.scrollLeft = Math.max(0, l - 8);
    else if (r > el.scrollLeft + el.clientWidth) el.scrollLeft = r - el.clientWidth + 8;
  }, [cs.active, cs.mode]);
  if (cs.mode === 'all' || cs.groups.length <= 1) {
    return (
      <div className="cg-ch-groups is-all" data-ch-groups="all">
        <p className="cg-ch-groups-now" data-ch-groups-count={standingIn(cs)}>{t('cogitaChallenge.groups.all', { count: standingIn(cs) })}</p>
      </div>
    );
  }
  const g = cs.groups[cs.active];
  const queued = next !== null && next !== cs.active && !groupOver(cs, next) ? next : null;
  return (
    <nav className="cg-ch-groups" aria-label={t('cogitaChallenge.groups.label')} data-ch-groups="groups" data-ch-groups-n={cs.groups.length} data-ch-groups-active={cs.active}>
      <p className="cg-ch-groups-now">
        {g === undefined ? '' : t('cogitaChallenge.groups.now', { n: cs.active + 1, all: cs.groups.length, name: groupName(t, nameOf, g), count: standingIn(cs, cs.active) })}
      </p>
      <div ref={bar} className="wk-seg mo-bar cg-ch-groups-bar" role="group">
        {cs.groups.map((x, i) => {
          const done = groupOver(cs, i), on = i === cs.active, isNext = queued === i;
          const name = groupName(t, nameOf, x), count = done ? x.towers.length : standingIn(cs, i);
          const state = on ? 'active' : done ? 'done' : 'waiting';
          return (
            <button key={i} type="button" className={on ? 'wk-seg-opt wk-seg-on cg-ch-group' : 'wk-seg-opt cg-ch-group'} aria-pressed={on} disabled={on || done}
              data-ch-group={i} data-ch-group-state={state} data-ch-group-next={isNext ? '1' : undefined} data-ch-group-count={count}
              aria-label={`${t('cogitaChallenge.groups.segment', { n: i + 1, name, count })} · ${t(`cogitaChallenge.groups.state.${state}`)}${isNext ? ` · ${t('cogitaChallenge.groups.next')}` : ''}`}
              onClick={() => onPick(i)}>
              {done && <Icon name="check" className="cg-ch-group-done" />}
              <span className="cg-ch-group-name">{name}</span>
              <span className="cg-ch-group-n">{count}</span>
              {isNext && <span className="cg-ch-group-next">{t('cogitaChallenge.groups.next')}</span>}
            </button>
          );
        })}
        <Marker on={cs.active} kind="seg" />
      </div>
    </nav>
  );
}
