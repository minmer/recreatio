/**
 * 2026-12-22 (owner's order, part A) — THE ARROW TO THE HOUSE: a new person (`tourArrow.ts`) sees, at the first opening, an arrow
 * over the house with one line: "Here is the guide to the map." It follows the house while the map moves (a look at its place a few
 * times a second; the map says where it stands, `spot('home')`), stands still when the house is not in the picture, and never opens
 * anything itself. Pointer events go through it: the house below stays the thing to touch.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { T } from '../../../core/i18n';

export function HouseArrow({ t, locate }: { t: T; locate: () => { readonly x: number; readonly y: number } | null }) {
  const [at, setAt] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const where = useRef(locate);
  where.current = locate;
  useEffect(() => {
    let alive = true;
    const look = () => {
      if (!alive) return;
      const p = where.current();
      const box = host?.offsetParent?.getBoundingClientRect() ?? null;
      const rel = p === null || box === null ? null : { x: p.x - box.left, y: p.y - box.top };
      setAt((was) => (rel === null ? null : was !== null && Math.abs(was.x - rel.x) < 0.5 && Math.abs(was.y - rel.y) < 0.5 ? was : rel));
    };
    look();
    const tm = window.setInterval(look, 150);
    return () => { alive = false; window.clearInterval(tm); };
  }, [host]);
  /* the place as custom properties (no inline style) */
  useLayoutEffect(() => {
    if (host === null) return;
    if (at === null) { host.style.removeProperty('--rg-ha-x'); host.style.removeProperty('--rg-ha-y'); return; }
    host.style.setProperty('--rg-ha-x', `${at.x}px`);
    host.style.setProperty('--rg-ha-y', `${at.y}px`);
  }, [host, at]);
  return (
    <div ref={setHost} className={`rg-house-arrow${at === null ? ' is-away' : ''}`} role="note" data-rg-house-arrow={at === null ? 'away' : 'on'}>
      <span className="rg-house-arrow-text">{t('cogitaWorld.tour.arrow')}</span>
      <span className="rg-house-arrow-tip" aria-hidden="true">▼<span className="rg-house-glow mo-glow" /></span>
    </div>
  );
}
