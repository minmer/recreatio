/**
 * 2026-12-25 — THE SAVED WAYS, THE HOST'S PART (WorldLandscape; the harness page `scripts/harness/way.tsx` uses the same): the plan of
 * every saved way from the learner's state now, the best next thing among them (`wmWays.bestWayNext`), the house's list (`HomeWays`)
 * and what the map gets — `MapWays` (the house and the invitation) and `MapWayPick` of a saved way opened in the house. Nothing at all
 * without a saved way: the map stays as it was.
 */

import { useMemo, useState, type ReactNode } from 'react';

import type { MapWayPick, MapWays } from './regions/MapView';
import { HomeWays } from './WorldWay';
import { stepText, type PanelCtx } from './WorldPanels';
import { routeFocus } from './wmFocus';
import { withoutSkipped, type NavSession } from './wmNav';
import { plan as planRoute, type Plan, type PlanStep } from './wmPlan';
import type { WorldState } from './wmState';
import { HOME, type Lines } from './wmTypes';
import { bestWayNext, reviewPlace, touchWay, towerAt, wayDiffers, wayOfNav, withWay, withoutWay, type SavedWay } from './wmWays';

/** Where the map invites to a step: a travel step where its road begins (the house when it begins there), a review the last conquered
 *  tower it asks about (none: the house), any other step its tower. */
export function stepKeyOnMap(step: PlanStep, lines: Lines, conquered: (id: string) => boolean): string {
  if (step.kind === 'review') { const at = reviewPlace(step, conquered); return at === null ? 'start' : `place:${at}`; }
  if (step.kind !== 'travel') return `place:${step.place}`;
  const from = lines.sections.get(step.section)?.from ?? HOME;
  return from === HOME ? 'start' : `place:${towerAt(lines, from)}`;
}

export interface WaysNow {
  /** For MapView (`ways`); null without a saved way. */
  readonly ways: MapWays | null;
  /** A saved way opened in the house's box: the map shows it (MapView `wayPick`, unless a step is picked in the strip). */
  readonly preview: MapWayPick | null;
  /** The strip's „Save" for the running way. */
  readonly home: { readonly saved: boolean; readonly toggle: () => void } | null;
  /** A saved way was opened or gone: it becomes the one used last. */
  readonly touch: (target: string) => void;
}

export function useWays(o: {
  readonly kept: readonly SavedWay[];
  readonly keep: (list: readonly SavedWay[]) => void;
  readonly state: WorldState;
  readonly lines: Lines;
  readonly refreshed: ReadonlySet<string>;
  readonly ctx: PanelCtx;
  /** The running way (null: none; paused counts as running here — it can be saved). */
  readonly nav: NavSession | null;
  /** Show this way in its strip, the step picked (the invitation, a row's „Go this way"). */
  readonly open: (way: SavedWay, step: PlanStep | null) => void;
  /** Begin this step of the way (its sheet). */
  readonly start: (way: SavedWay, step: PlanStep) => void;
}): WaysNow {
  const { kept, keep, state, lines, refreshed, ctx, nav } = o;
  const { t, nameOf } = ctx;
  const won = (id: string): boolean => state.places.get(id)?.conquered === true;
  const plans = useMemo((): readonly { readonly way: SavedWay; readonly plan: Plan }[] => kept
    .filter((w) => state.world.places.has(w.target))
    .map((way) => ({ way, plan: withoutSkipped(planRoute(state, way.target, { choices: new Map(way.choices), refreshed, ...(way.all === undefined ? {} : { all: way.all }) }), way.skipped) })), [kept, state, refreshed]);
  const best = useMemo(() => bestWayNext(plans.map((x) => ({ way: x.way, next: x.plan.steps[0] ?? null }))), [plans]);
  const [shown, setShown] = useState<string | null>(null);
  const shownPlan = shown === null ? undefined : plans.find((x) => x.way.target === shown);
  const preview = useMemo((): MapWayPick | null => (shownPlan === undefined ? null
    : { key: `house:${shownPlan.way.target}`, route: [...routeFocus(shownPlan.plan, state, lines).remaining], place: shownPlan.way.target, section: null, house: true }), [shownPlan, state, lines]);
  const touch = (target: string) => { const w = kept.find((x) => x.target === target); if (w !== undefined && Date.now() - w.used > 60_000) keep(touchWay(kept, target, Date.now())); };
  const home: ReactNode = plans.length === 0 ? null : (
    <HomeWays ways={plans.map((x) => ({ target: x.way.target, steps: x.plan.steps, best: best?.way.target === x.way.target }))} ctx={ctx}
      onGo={(target) => { const x = plans.find((y) => y.way.target === target); if (x !== undefined) o.open(x.way, x.plan.steps[0] ?? null); }}
      onRemove={(target) => keep(withoutWay(kept, target))} onShow={setShown} />
  );
  const ways: MapWays | null = plans.length === 0 ? null : {
    home,
    next: best === null ? null : {
      key: stepKeyOnMap(best.step, lines, won),
      reason: best.why === 'review' && best.step.kind === 'review'
        ? t('cogitaWorld.way.nextReview', { name: nameOf(best.way.target), count: best.step.cards.length })
        : t('cogitaWorld.way.nextStep', { name: nameOf(best.way.target), step: stepText(best.step, ctx) }),
      label: t('cogitaWorld.way.start'),
      open: () => o.open(best.way, best.step),
      go: () => o.start(best.way, best.step),
      target: best.way.target,
      step: stepText(best.step, ctx)
    },
    /* 2026-12-25 (the owner: "accept this way … after that, it's available. In the start") — the other accepted ways under the house's
       Learn, the one used last first. */
    others: plans.filter((x) => x.plan.steps[0] !== undefined && x.way.target !== best?.way.target).sort((a, b) => b.way.used - a.way.used).map((x) => {
      const step = x.plan.steps[0]!;
      return { target: x.way.target, key: stepKeyOnMap(step, lines, won), step: stepText(step, ctx), go: () => o.start(x.way, step) };
    })
  };
  const savedNow = nav === null ? undefined : kept.find((w) => w.target === nav.target);
  const isSaved = nav !== null && savedNow !== undefined && !wayDiffers(savedNow, nav);
  return {
    ways, preview, touch,
    home: nav === null || !ctx.canLearn ? null : {
      saved: isSaved,
      toggle: () => keep(isSaved ? withoutWay(kept, nav.target) : withWay(kept, wayOfNav(nav, Date.now())))
    }
  };
}
