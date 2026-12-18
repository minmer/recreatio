/**
 * 2026-12-18 — THE MAP TOUR on the real map: four short steps (the island, a region, a tower, the legend). The map itself moves to
 * each step (`RegionsView` does that, from its own state); this file is the card and the "seen" memory. Nothing is made up:
 * the tour shows the learner's own world as it is.
 *
 * <code>
 *   seen   per world (scope) on this device, key `cg-wm-tour:<scope>` — after that the tour starts only from the Start panel or ☰
 *   card   Back / Next / Close (Done on the last step); Esc closes; `role="dialog"`, no animation when motion is reduced
 * </code>
 */

import { useEffect } from 'react';

import type { T } from '../../../core/i18n';

export const TOUR_STEPS = ['island', 'region', 'tower', 'legend'] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

const SEEN = 'cg-wm-tour:';

/** In a preview (checks, agents) the tour starts by itself only with `?tour=1` — like the question on loading (`inviteWanted`). */
export function tourWanted(): boolean {
  if (typeof window === 'undefined') return false;
  const preview = (window as { recreatioPreview?: unknown }).recreatioPreview !== undefined || window.location.pathname.endsWith('/preview.html');
  return !preview || new URLSearchParams(window.location.search).get('tour') === '1';
}
export const tourSeen = (scope: string): boolean => { try { return localStorage.getItem(SEEN + scope) === '1'; } catch { return true; } };
export const keepTourSeen = (scope: string): void => { try { localStorage.setItem(SEEN + scope, '1'); } catch { /* no storage: every time */ } };

export function MapTour({ at, t, onAt, onClose }: { at: number; t: T; onAt: (next: number) => void; onClose: () => void }) {
  const step = TOUR_STEPS[at] ?? TOUR_STEPS[0];
  const last = at >= TOUR_STEPS.length - 1;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <section key={step} className="cg-wm-tour is-top" role="dialog" aria-label={t('cogitaWorld.tour.start')} data-world-tour={step} data-world-tour-at={at}>
      <p className="cg-wm-tourn">{t('cogitaWorld.tour.of', { n: at + 1, all: TOUR_STEPS.length })}</p>
      <h3 className="cg-wm-tourh">{t(`cogitaWorld.tour.step.${step}.title`)}</h3>
      <p className="cg-wm-tourt">{t(`cogitaWorld.tour.step.${step}.text`)}</p>
      <div className="cg-wm-tourbtns">
        {at > 0 && <button type="button" className="wk-btn wk-btn-line" onClick={() => onAt(at - 1)} data-world-tour-back="">{t('cogitaWorld.tour.back')}</button>}
        {last
          ? <button type="button" className="wk-btn" onClick={onClose} data-world-tour-done="">{t('cogitaWorld.tour.done')}</button>
          : <button type="button" className="wk-btn" onClick={() => onAt(at + 1)} data-world-tour-next="">{t('cogitaWorld.tour.next')}</button>}
        {!last && <button type="button" className="wk-link-btn" onClick={onClose} data-world-tour-close="">{t('cogitaWorld.tour.close')}</button>}
      </div>
    </section>
  );
}
