/**
 * 2026-12-25 (owner: "maybe at the bottom … my amount of life … and every wrong answer takes me one of this life";
 * documentation/world-map/ARENA.md) — THE LEARNER'S TRIES at the foot of the arena: as many as questions were missing at the start of
 * the challenge (`ChallengeState.tries`), one goes out with every wrong answer (`wrongs`). Up to TRIES_DOTS they stand as small lights,
 * more: one calm bar with "left of all" beside it. Calm word ("Tries"), no hearts, no martial picture.
 * 2026-12-25 (owner: "if I have all the tries, it should be green, all the dots. If I'm getting lower, then they become red … the
 * active dots that I can use are colored, and the dots I had already used are grayed out") — every try always stands; the ones left
 * share one colour from the guardians' tone ramp (`toneHue` of left / all: all left = green, then yellow, orange, red), a spent one
 * is a grey dot; the bar the same (coloured part = left, grey = spent). The colour changes with the light going out, no own motion.
 * The light that goes out: MOTION-ORDER W4 (it grows to 2.4× and fades, 600 ms, `--mo-out`; reduced: it only fades; off: at once),
 * played with the Web Animations API from `ARENA_MS.lightOut` (no time in CSS). Nothing moves at rest.
 */

import { useLayoutEffect, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { toneHue } from '../map3d/m3Guardians';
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
  const hue = triesHue(l, all);
  /* The colour of what is left (CSS custom property, no inline style), before the first paint. */
  useLayoutEffect(() => { root.current?.style.setProperty('--rg-tries-h', hue.toFixed(1)); }, [hue]);
  /* One light out (or the bar shorter): a copy of the light, in the colour it had, grows and fades where it stood. */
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
      ghost.style.setProperty('--rg-tries-h', triesHue(before, all).toFixed(1));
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
    <div ref={root} className="rg-tries" role="img" aria-label={label} title={label} data-rg-tries={l} data-rg-tries-of={all} data-rg-tries-hue={Math.round(hue)}>
      <span className="rg-tries-word" aria-hidden="true">{t('cogitaChallenge.tries.word')}</span>
      {all <= TRIES_DOTS ? (
        <span className="rg-tries-dots" aria-hidden="true">
          {Array.from({ length: all }, (_, i) => <span key={i} className={`rg-try${i < l ? ' is-on' : ''}`} data-rg-try={i < l ? 'on' : 'out'} />)}
        </span>
      ) : (
        <>
          <span className="rg-tries-bar" aria-hidden="true">
            <span className="rg-tries-fill" ref={(el) => { el?.style.setProperty('--rg-tries-k', String(all === 0 ? 0 : l / all)); }} data-rg-try="bar" />
          </span>
          <span className="rg-tries-count" aria-hidden="true">{t('cogitaChallenge.tries.count', { left: l, all })}</span>
        </>
      )}
    </div>
  );
}

/** The OKLCh hue of the tries left: the guardians' tone ramp at left / all (all left = green … none = red). */
export const triesHue = (left: number, all: number): number => toneHue(all <= 0 ? 0 : left / all);
