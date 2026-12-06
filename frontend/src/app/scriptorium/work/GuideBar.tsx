/**
 * DIE FÜHRUNG (2026-12-06) — wo das Werk steht und wer dran ist. Seit der Durchsicht (`ReviewView.tsx`) sagt sie
 * dasselbe wie deren Kopf: EIN Satz aus `workTurn.ts` (der Autor entscheidet / liest — oder die KI schlägt vor,
 * überarbeitet, schreibt) und ein Verweis zur Durchsicht. Nie „Plane die Teile" als Knopf für den Autor, wenn das die
 * Arbeit der KI ist. Im Plan (`GuideBox`) mit dem Stand in Sätzen; als eine Zeile über den anderen Reitern
 * (`GuideBar`), nicht über der Durchsicht selbst.
 *
 * `stepText` bleibt für die Liste der Werke (der nächste Schritt aus `workGuide.ts`).
 */

import { useMemo } from 'react';

import { useT, type T } from '../../core/i18n';
import type { GuideStep } from './workGuide';
import type { Stand } from './workStand';
import { focusScope, turnOf, type Turn } from './workTurn';
import { pathKeyOf, type WorkCtx } from './WorkView';

/** Der Satz eines Schritts, in der Sprache der App. */
export function stepText(step: GuideStep, t: T): string {
  return t(`workOverview.guide.${step.action}`, {
    number: step.number,
    title: step.title || t('workOverview.untitled'),
    level: step.levelName || t('workOverview.levelN', { n: (step.depth ?? 0) + 1 }),
    count: step.count
  });
}

/** Wo das Werk steht — kurze, ganze Sätze. */
export function standPhrases(stand: Stand, t: T): string[] {
  const s = stand.guide.stand;
  const out = [t('workOverview.stand.whole', { stage: t(`workUi.stage.${s.wholeStage}`) })];
  if (s.depth !== null) out.push(t('workOverview.stand.level', { level: s.levelName || t('workOverview.levelN', { n: s.depth + 1 }), accepted: s.accepted, total: s.total }));
  else if (s.total > 0) out.push(t('workOverview.stand.planAccepted'));
  if (s.units > 0) out.push(t('workOverview.stand.written', { written: s.written, units: s.units }));
  return out;
}

/** Wer im ganzen Werk dran ist: der Bereich, in dem der Autor zuerst gebraucht wird (sonst die nächste Arbeit der KI). */
export function useWorkTurn(ctx: WorkCtx): Turn {
  const t = useT();
  const { model } = ctx.work;
  const pathKey = pathKeyOf(ctx);
  return useMemo(() => turnOf(model, ctx.store, focusScope(model, ctx.store, pathKey), pathKey, t),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, ctx.store, ctx.store.revision, pathKey, t]);
}

const reviewHref = (ctx: WorkCtx, turn: Turn) => ctx.href('przeglad', turn.scopeId ?? '~');

export function GuideBar({ ctx }: { ctx: WorkCtx; stand?: Stand }) {
  const t = useT();
  const turn = useWorkTurn(ctx);
  return (
    <div className={`guide-bar is-${turn.owner}`} role="status">
      <span className="guide-bar-owner">{t(`workReview.owner.${turn.owner}`)}</span>
      <span className="guide-bar-stand">{turn.sentence}</span>
      <a className="wk-link-btn guide-bar-all" href={reviewHref(ctx, turn)}>{t('workReview.toReview')}</a>
    </div>
  );
}

export function GuideBox({ ctx, stand }: { ctx: WorkCtx; stand: Stand }) {
  const t = useT();
  const turn = useWorkTurn(ctx);
  return (
    <section className="guide-box" aria-label={t('workOverview.guide.label')}>
      <h2 className="wk-h2">{t('workOverview.guide.title')}</h2>
      <p className="guide-stand">{standPhrases(stand, t).join(' · ')}</p>
      <div className="guide-next">
        <span className="guide-next-label">{t(`workReview.owner.${turn.owner}`)}</span>
        <span className="guide-turn">{turn.sentence}</span>
        <a className="wk-btn guide-next-btn" href={reviewHref(ctx, turn)}>{t('workReview.toReview')}</a>
      </div>
    </section>
  );
}
