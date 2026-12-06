/**
 * DIE FÜHRUNG (2026-12-06) — wo das Werk steht und EIN nächster Schritt als Knopf, der in den richtigen Reiter und zum
 * richtigen Knoten führt (`workGuide.ts`). Ganz in der Übersicht (`GuideBox`), als eine Zeile über jedem anderen Reiter
 * (`GuideBar`). Wer ein Werk zum ersten Mal schreibt, muss so nie wissen, welcher Reiter jetzt dran ist.
 */

import { useT, type T } from '../../core/i18n';
import { str } from '../../library/libraryKinds';
import type { GuideStep } from './workGuide';
import { stepTrail, type Stand } from './workStand';
import type { WorkCtx } from './WorkView';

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

export function GuideBar({ ctx, stand }: { ctx: WorkCtx; stand: Stand }) {
  const t = useT();
  const next = stand.guide.next;
  return (
    <div className="guide-bar" role="status">
      <span className="guide-bar-stand">{standPhrases(stand, t).join(' · ')}</span>
      <a className="wk-btn wk-btn-small guide-bar-next" href={ctx.href(...stepTrail(next))}>{stepText(next, t)}</a>
      <a className="wk-link-btn guide-bar-all" href={ctx.href('przeglad')}>{t('workOverview.guide.overview')}</a>
    </div>
  );
}

export function GuideBox({ ctx, stand }: { ctx: WorkCtx; stand: Stand }) {
  const t = useT();
  const { next, also } = stand.guide;
  const noBase = ctx.work.model.bases.length === 0 && str(ctx.project.data, 'workTemplate') !== '';
  return (
    <section className="guide-box" aria-label={t('workOverview.guide.label')}>
      <h2 className="wk-h2">{t('workOverview.guide.title')}</h2>
      <p className="guide-stand">{standPhrases(stand, t).join(' · ')}</p>
      <div className="guide-next">
        <span className="guide-next-label">{t('workOverview.guide.next')}</span>
        <a className="wk-btn guide-next-btn" href={ctx.href(...stepTrail(next))}>{stepText(next, t)}</a>
      </div>
      {also.length > 0 && (
        <ul className="guide-also">
          {also.map((s, i) => <li key={i}><a href={ctx.href(...stepTrail(s))}>{stepText(s, t)}</a></li>)}
        </ul>
      )}
      {noBase && <p className="wk-note guide-no-base">{t('workOverview.guide.noBase')} <a href={ctx.href('ustawienia')}>{t('workOverview.guide.toSettings')}</a></p>}
    </section>
  );
}
