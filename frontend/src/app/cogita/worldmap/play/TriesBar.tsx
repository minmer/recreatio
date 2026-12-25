/**
 * 2026-12-25 (owner: "maybe at the bottom … my amount of life … and every wrong answer takes me one of this life";
 * documentation/world-map/ARENA.md) — THE LEARNER'S TRIES at the foot of the arena: as many as questions were missing at the start of
 * the challenge (`ChallengeState.tries`), one goes out with every wrong answer (`wrongs`). Up to TRIES_DOTS they stand as small lights,
 * a spent one hollow; more: one calm bar with "left of all". Calm word ("Tries"), no hearts, no martial picture.
 * The light that goes out: MOTION-ORDER W4 (it grows to 2.4× and fades, 600 ms, `--mo-out`; reduced: it only fades; off: at once),
 * played with the Web Animations API from `ARENA_MS.lightOut` (no time in CSS). Nothing moves at rest.
 */

import { useLayoutEffect, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { ARENA_MS, LIGHT_OUT_SCALE } from './arena/arenaModel';

/** Up to this many tries stand as single lights; more: one bar. */
export const TRIES_DOTS = 12;
/** `--mo-out` as the Web Animations API takes it. */
const MO_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

export function TriesBar({ left, all, motion }: { readonly left: number; readonly all: number; readonly motion: 'full' | 'reduced' | 'off' }) {
  const t = useT();
  const root = useRef<HTMLDivElement | null>(null);
  const was = useRef(left);
  const l = Math.max(0, Math.min(all, left));
  /* One light out (or the bar shorter): a copy of the light grows and fades where it stood. */
  useLayoutEffect(() => {
    const before = was.current;
    was.current = l;
    const el = root.current;
    if (el === null || l >= before || motion === 'off' || typeof el.animate !== 'function') return;
    const dots = el.querySelectorAll<HTMLElement>('[data-rg-try]');
    for (let i = l; i < Math.min(before, dots.length); i += 1) {
      const d = dots[i];
      if (d === undefined) continue;
      const ghost = document.createElement('span');
      ghost.className = 'rg-try-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      d.appendChild(ghost);
      const frames = motion === 'full'
        ? [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${LIGHT_OUT_SCALE})`, opacity: 0 }]
        : [{ opacity: 1 }, { opacity: 0 }];
      const a = ghost.animate(frames, { duration: ARENA_MS.lightOut, easing: MO_OUT, fill: 'forwards' });
      a.onfinish = () => ghost.remove();
      a.oncancel = () => ghost.remove();
    }
  }, [l, motion]);
  if (all <= 0) return null;
  const label = t('cogitaChallenge.tries.label', { count: l, all });
  return (
    <div ref={root} className="rg-tries" role="img" aria-label={label} title={label} data-rg-tries={l} data-rg-tries-of={all}>
      <span className="rg-tries-word" aria-hidden="true">{t('cogitaChallenge.tries.word')}</span>
      {all <= TRIES_DOTS ? (
        <span className="rg-tries-dots" aria-hidden="true">
          {Array.from({ length: all }, (_, i) => <span key={i} className={`rg-try${i < l ? ' is-on' : ''}`} data-rg-try={i < l ? 'on' : 'out'} />)}
        </span>
      ) : (
        <span className="rg-tries-bar" aria-hidden="true">
          <span className="rg-tries-fill" ref={(el) => { el?.style.setProperty('--rg-tries-k', String(all === 0 ? 0 : l / all)); }} data-rg-try="bar" />
          <span className="rg-tries-count">{t('cogitaChallenge.tries.count', { left: l, all })}</span>
        </span>
      )}
    </div>
  );
}
