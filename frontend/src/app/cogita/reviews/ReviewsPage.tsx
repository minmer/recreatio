/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D4) — REVIEWS IN A WORLD (address `nauka`): not a list of the author's plans, but which regions
 * fade, and a short round there. A base of facts keeps its own page (`LearnTab` in `CogitaHome.tsx`), and a plan opened by its address too.
 * <code>
 *   one button above all   the region with the most fading towers (what the next step would offer)
 *   also fading            the other regions, one tap each: into the map, the round begins at once (`swiat?go=review:<region>`)
 *   nothing fades          said in one line, and the next step
 *   prepared for you       the author's review plans that have questions due now; the others one tap further
 * </code>
 * No movement of its own.
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { TexText } from '../../ui/tex/Tex';
import type { Card } from '../cardBasics';
import { DailyGoal } from '../DailyGoal';
import { answersArea } from '../answersTo';
import { dueNow } from '../learnNext/factsNext';
import { followNoted, NextStepBody } from '../learnNext/NextStepCard';
import { nextNames } from '../learnNext/nextWords';
import { fadingRegions } from '../learnNext/regionsNow';
import { afterPaint, useNextStep } from '../learnNext/useNextStep';
import { withGo } from '../learnNext/worldGo';
import type { Learner } from '../learn';
import { renamer } from '../learn';
import { useBaseRewards } from '../RewardsEditor';
import { RewardBoard } from '../RewardViews';
import { planFor } from '../RevisionRun';
import { SpacingLine } from '../SpacingSettings';
import { useCtx } from '../ui';
import './reviews.css';

interface PlanRow { readonly id: string; readonly name: string; readonly summary: string | null; /** Questions due now; null: not counted (yet, or its answers lie elsewhere). */ readonly due: number | null }

/** The author's plans with what is due in each, counted one after the other once the page stands. */
function usePlans(learner: Learner | null, cards: readonly Card[] | null, go: boolean): readonly PlanRow[] {
  const t = useT();
  const { lib } = useCtx();
  const rev = lib.revision;
  const plans = useMemo(() => lib.docs('revision').map((e) => ({
    id: e.id, name: String(e.data.name ?? t('cogitaViews.home.revisionDefault')), summary: typeof e.data.summary === 'string' && e.data.summary !== '' ? e.data.summary : null,
    elsewhere: answersArea(e.data.storageAreaId) !== null
  })), [lib, rev, t]); // eslint-disable-line react-hooks/exhaustive-deps -- by the state of the base
  const [due, setDue] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    if (!go || learner === null || cards === null || plans.length === 0) return undefined;
    let alive = true;
    let stop = () => {};
    const count = (k: number) => {
      const p = plans[k];
      if (!alive || p === undefined) return;
      stop = afterPaint(() => {
        void (p.elsewhere ? Promise.resolve(null) : planFor(lib, p.id, learner, 'learn')).then((r) => {
          if (!alive) return;
          if (r !== null && r.plan !== null) { const n = dueNow(lib, r.cards, learner, Date.now(), r.plan.cards); setDue((was) => new Map(was).set(p.id, n)); }
          count(k + 1);
        }, () => count(k + 1));
      });
    };
    count(0);
    return () => { alive = false; stop(); };
  }, [lib, rev, learner, cards, plans, go]);
  return plans.map(({ id, name, summary }) => ({ id, name, summary, due: due.get(id) ?? null }));
}

export function ReviewsPage({ learner, cards, go }: { readonly learner: Learner | null; readonly cards: readonly Card[] | null; readonly go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, me, href, name, learnerStatus } = useCtx();
  const now = useNextStep({ lib, me, href, baseName: name, learner, cards, waits: learner === null && learnerStatus?.status === 'loading' });
  const { next } = now;
  const fading = useMemo(() => (next === null ? [] : fadingRegions(next)), [next]);
  const names = useMemo(() => (next === null ? null : nextNames(next.still, { baseName: name, t })), [next, name, t]);
  const plans = usePlans(learner, cards, now.ready);
  const rewards = useBaseRewards();
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  if (!now.ready) return <Loading label={t('cogitaNext.card.finding')} />;
  const world = href('swiat');
  const round = (key: string): string => withGo(world, { what: 'review', id: key });
  const [first, ...others] = fading;
  const due = plans.filter((p) => (p.due ?? 0) > 0);
  const rest = plans.filter((p) => !((p.due ?? 0) > 0));
  const row = (p: PlanRow) => (
    <li key={p.id} className="cg-rev-row" data-review-plan={p.id}>
      <span className="cg-rev-text">
        <strong><TexText text={p.name} /></strong>
        {p.summary !== null && <span className="cg-muted"><TexText text={p.summary} /></span>}
        {(p.due ?? 0) > 0 && <span className="cg-muted">{t('cogitaNext.reviews.planDue', { count: p.due! })}</span>}
      </span>
      <button type="button" className="wk-btn wk-btn-line cg-rev-go" aria-label={t('cogitaNext.reviews.practiseThis', { name: p.name })} onClick={() => go('nauka', p.id)}>{t('cogitaViews.home.practise')}</button>
    </li>
  );
  return (
    <div className="cg cg-reviews" data-reviews={first === undefined ? 'none' : 'due'}>
      {first !== undefined && names !== null ? (
        <section className="cg-next" data-review-first={first.key}>
          <p className="cg-next-title">{t('cogitaNext.reviews.title')}</p>
          <p className="cg-next-say">{t('cogitaRegions.next.fading', { name: names.region(first.key), count: first.towers.length })}</p>
          <div className="cg-next-go"><a className="wk-btn cg-next-btn" href={round(first.key)} onClick={(e) => followNoted(e)} data-review-go={first.key}><Icon name="play" />{t('cogitaNext.go.review')}</a></div>
        </section>
      ) : (
        <>
          <p className="cg-rev-none" data-review-none="">{t('cogitaNext.reviews.none')}</p>
          <NextStepBody now={now} lib={lib} href={href} learner={learner} />
        </>
      )}
      {others.length > 0 && names !== null && (
        <section className="cg-rev-part">
          <h3 className="cg-rev-h">{t('cogitaNext.reviews.also')}</h3>
          <ul className="cg-rev-list">
            {others.map((r) => (
              <li key={r.key} className="cg-rev-row" data-review-region={r.key}>
                <span className="cg-rev-text"><strong>{names.region(r.key)}</strong><span className="cg-muted">{t('cogitaNext.reviews.towers', { count: r.towers.length })}</span></span>
                <a className="wk-btn wk-btn-line cg-rev-go" href={round(r.key)} onClick={(e) => followNoted(e)} aria-label={t('cogitaNext.reviews.startThis', { name: names.region(r.key) })}>{t('cogitaNext.reviews.start')}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {due.length > 0 && (
        <section className="cg-rev-part" data-review-plans="">
          <h3 className="cg-rev-h">{t('cogitaNext.reviews.plans')}</h3>
          <ul className="cg-rev-list">{due.map(row)}</ul>
        </section>
      )}
      {rewards.on ? <RewardBoard learner={learner} rules={rewards.rules} rename={rename} shape="compact" /> : <DailyGoal lib={lib} learner={learner} />}
      {rest.length > 0 && <details className="cg-card" data-review-other-plans={rest.length}><summary>{t('cogitaNext.reviews.otherPlans', { count: rest.length })}</summary><ul className="cg-rev-list">{rest.map(row)}</ul></details>}
      <SpacingLine lib={lib} learner={learner} />
    </div>
  );
}
