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

/** The edge arrow's distance from the stage's edge to its middle (px: half its 44 px and a margin). */
const EDGE_PAD = 30;

/**
 * 2026-12-25 (the owner: "there should be an arrow showing to the home base") — THE ARROW TO THE HOUSE AT THE EDGE: whenever the house
 * is not in the free part of the map (the stage less its bottom bar), a round button at the edge points towards it. A tap glides home
 * (W1) and opens the house's three choices. Like HouseArrow it looks where the house is a few times a second (`locate`: the house in
 * client px, also outside the stage) — the map draws no frame for it. It steps aside (hides) where it would cover the open box or the
 * round buttons in the corners. A real button of 44 px: Tab reaches it, Enter takes it.
 */
export function HomeEdge({ t, locate, onGo }: { t: T; locate: () => { readonly x: number; readonly y: number } | null; onGo: () => void }) {
  const [at, setAt] = useState<{ readonly x: number; readonly y: number; readonly a: number } | null>(null);
  const [host, setHost] = useState<HTMLButtonElement | null>(null);
  const where = useRef(locate);
  where.current = locate;
  useEffect(() => {
    if (host === null) return undefined;
    let alive = true;
    const look = () => {
      if (!alive) return;
      const stage = host.parentElement, p = where.current();
      if (stage === null || p === null) { setAt(null); return; }
      const s = stage.getBoundingClientRect();
      const under = stage.querySelector(':scope > .rg-under')?.getBoundingClientRect() ?? null;
      const floor = under !== null && under.height > 0 && under.top > s.top + 2 * EDGE_PAD ? under.top : s.bottom;
      const l = s.left + EDGE_PAD, r = s.right - EDGE_PAD, tp = s.top + EDGE_PAD, b = floor - EDGE_PAD;
      if (r <= l || b <= tp) { setAt(null); return; }
      /* in the free part: no arrow */
      if (p.x >= s.left && p.x <= s.right && p.y >= s.top && p.y <= floor) { setAt(null); return; }
      const cx = (l + r) / 2, cy = (tp + b) / 2, dx = p.x - cx, dy = p.y - cy;
      const k = Math.min(dx === 0 ? Infinity : (r - cx) / Math.abs(dx), dy === 0 ? Infinity : (b - cy) / Math.abs(dy));
      if (!Number.isFinite(k)) { setAt(null); return; }
      const x = cx + dx * k, y = cy + dy * k;
      /* never over the open box, the circle or "?" */
      const hit = [...stage.querySelectorAll(':scope > .rg-box, :scope > .rg-ring, :scope > .rg-help, :scope > .rg-out')].some((e) => {
        const q = e.getBoundingClientRect();
        return q.width > 0 && x + EDGE_PAD > q.left && x - EDGE_PAD < q.right && y + EDGE_PAD > q.top && y - EDGE_PAD < q.bottom;
      });
      if (hit) { setAt(null); return; }
      const rel = { x: x - s.left, y: y - s.top, a: (Math.atan2(dy, dx) * 180) / Math.PI };
      setAt((was) => (was !== null && Math.abs(was.x - rel.x) < 0.5 && Math.abs(was.y - rel.y) < 0.5 && Math.abs(was.a - rel.a) < 1 ? was : rel));
    };
    look();
    const tm = window.setInterval(look, 200);
    return () => { alive = false; window.clearInterval(tm); };
  }, [host]);
  /* the place and the direction as custom properties (no inline style) */
  useLayoutEffect(() => {
    if (host === null || at === null) return;
    host.style.setProperty('--rg-he-x', `${at.x}px`);
    host.style.setProperty('--rg-he-y', `${at.y}px`);
    host.style.setProperty('--rg-he-a', `${at.a.toFixed(1)}deg`);
  }, [host, at]);
  return (
    <button ref={setHost} type="button" className={`rg-home-edge${at === null ? ' is-away' : ''}`} aria-label={t('cogitaRegions.home.edge')} title={t('cogitaRegions.home.edge')}
      onClick={onGo} data-rg-home-edge={at === null ? 'away' : 'on'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5" /><path d="M6.5 10v9h11v-9" /></svg>
      <span className="rg-home-edge-tip" aria-hidden="true" />
    </button>
  );
}
