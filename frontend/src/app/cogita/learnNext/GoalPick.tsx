/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D2) — CHOOSING A GOAL: a region or a story of this world, and "no goal". It is kept with the
 * learner's places (`goal.ts`) and only moves the next step: everything stays open.
 * <code>
 *   GoalPick     the world's entrance: one list of the regions not conquered and the stories not finished (a tower that is the goal, too)
 *   GoalButton   beside a story in the list, outside the map: "Make this my goal" ⇄ "This is your goal"
 * </code>
 */

import { useId, useMemo } from 'react';

import { useT } from '../../core/i18n';
import type { Learner } from '../learn';
import { useProgress } from '../useProgress';
import { goalOf, keepGoal, sameGoal, type Goal } from './goal';
import type { BaseNext } from './nextOfBase';
import { nextNames } from './nextWords';

interface Option { readonly value: string; readonly label: string }
const valueOf = (g: Goal): string => `${g.kind}:${g.id}`;
/* A region inside a region stands a step further in. */
const INSET = '\u2003';

export function GoalPick({ next, learner, libraryId, baseName }: { readonly next: BaseNext; readonly learner: Learner; readonly libraryId: string; readonly baseName: string }) {
  const t = useT();
  const id = useId();
  const { model, chapters, layers, goal, still, state } = next;
  const { regions, stories, tower } = useMemo(() => {
    const name = nextNames(still, { baseName, t });
    const list: Option[] = [];
    const walk = (key: string, depth: number): void => {
      for (const k of model.regions.get(key)?.children ?? []) {
        if (chapters.get(k)?.conquered === true) continue;
        list.push({ value: valueOf({ kind: 'region', id: k }), label: INSET.repeat(depth) + name.region(k) });
        walk(k, depth + 1);
      }
    };
    walk(model.root, 0);
    return {
      regions: list,
      stories: layers.stories.filter((s) => s.progress?.done !== true).map((s) => ({ value: valueOf({ kind: 'story', id: s.id }), label: name.thing(s.id) })),
      tower: goal?.kind === 'tower' && model.towers.has(goal.id) && state.towers.get(goal.id)?.conquered !== true ? { value: valueOf(goal), label: name.tower(goal.id) } : null
    };
  }, [still, model, chapters, layers, goal, state, baseName, t]);
  const all = [...regions, ...stories, ...(tower === null ? [] : [tower])];
  if (all.length < 2) return null;
  const now = goal === null ? '' : valueOf(goal);
  const choose = (value: string) => {
    const cut = value.indexOf(':');
    void keepGoal(learner, libraryId, value === '' ? null : { kind: value.slice(0, cut) as Goal['kind'], id: value.slice(cut + 1) });
  };
  const options = (list: readonly Option[]) => list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
  return (
    <div className="cg-next-goal">
      <label htmlFor={id}>{t('cogitaNext.goal.label')}</label>
      <select id={id} value={all.some((o) => o.value === now) ? now : ''} onChange={(e) => choose(e.target.value)} data-goal-pick={now}>
        <option value="">{t('cogitaNext.goal.none')}</option>
        {tower !== null && options([tower])}
        {regions.length > 0 && <optgroup label={t('cogitaNext.goal.regions')}>{options(regions)}</optgroup>}
        {stories.length > 0 && <optgroup label={t('cogitaNext.goal.stories')}>{options(stories)}</optgroup>}
      </select>
    </div>
  );
}

export function GoalButton({ learner, libraryId, goal }: { readonly learner: Learner; readonly libraryId: string; readonly goal: Goal }) {
  const t = useT();
  const progress = useProgress(learner);
  const on = sameGoal(goalOf(libraryId, progress?.positions), goal);
  return (
    <button type="button" className="wk-link-btn cg-next-goal-btn" title={on ? t('cogitaNext.goal.letGo') : t('cogitaNext.goal.says')} onClick={() => void keepGoal(learner, libraryId, on ? null : goal)}
      data-goal={valueOf(goal)} data-goal-on={on ? '' : undefined}>
      {on ? t('cogitaNext.goal.is') : t('cogitaNext.goal.set')}
    </button>
  );
}
