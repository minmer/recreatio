/**
 * Feedback 2026-12-19 (phone, point 6) — THE PREREQUISITES BAR instead of the battle's size word ("duża bitwa"): a small bar of the
 * tower's direct prerequisites conquered out of all of them, with the numbers ("3/5"). The same in the tooltip, the tower's panel and
 * the battle's first screen. No prerequisites: a short note instead of an empty bar.
 */
import type { T } from '../../../core/i18n';
import type { Prereq } from './rgEffort';
import './regions.css';

export function PrereqBar({ prereq, t }: { readonly prereq: Prereq; readonly t: T }) {
  const { done, total } = prereq;
  const share = total === 0 ? 0 : Math.round((100 * done) / total);
  if (total === 0) return <span className="rg-prereq is-none" data-rg-prereq="0/0">{t('cogitaRegions.prereq.none')}</span>;
  return (
    <span className="rg-prereq" data-rg-prereq={`${done}/${total}`} role="img" aria-label={t('cogitaRegions.prereq.label', { done, total })}>
      <span className="rg-prereq-bar" aria-hidden="true"><i ref={(el) => { el?.style.setProperty('--w', `${share}%`); }} /></span>
      <span className="rg-prereq-num" aria-hidden="true">{t('cogitaRegions.prereq.count', { done, total })}</span>
    </span>
  );
}
