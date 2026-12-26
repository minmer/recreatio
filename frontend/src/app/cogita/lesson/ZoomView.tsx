/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F4) — ENLARGE WHAT THE BIG SCREEN SHOWS, on the own device and only there.
 *
 * <code>
 *   two fingers, Ctrl + wheel   larger and smaller, around the place that is touched
 *   − and +                     the same without a gesture (44 px)
 *   enlarged                    the picture is moved by scrolling (one finger, arrow keys) or dragging with the mouse; double tap: whole again
 * </code>
 * The content keeps its layout and is only drawn larger (CSS transform); what lies in it can still be tapped. A drawing that has its own
 * gestures (a canvas) keeps them. No movement of its own: the size follows the finger.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import './zoom.css';

const MOST = 4;
const STEPS = [1, 1.5, 2, 3, MOST] as const;
const clamp = (z: number): number => Math.min(MOST, Math.max(1, z));
/** Its own gestures, or a field that needs the finger. */
const OWN = 'canvas, input, textarea, select, audio, video, [role="slider"]';

export function ZoomView({ lead, watch = '', children }: {
  /** At the beginning of the row of buttons ("‹ Look to the front"). */
  lead?: ReactNode;
  /** Something else is shown: whole again. */
  watch?: string;
  children: ReactNode;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoomNow] = useState(1);
  const now = useRef(1);
  /* The point of the picture that has to stay under the finger, and where the finger is. */
  const hold = useRef<{ x: number; y: number; atX: number; atY: number } | null>(null);

  const zoomTo = useCallback((next: number, atX?: number, atY?: number) => {
    const el = box.current;
    if (el === null) return;
    const z = clamp(Math.abs(next - 1) < 0.04 ? 1 : next);
    if (z === now.current) return;
    const px = atX ?? el.clientWidth / 2;
    const py = atY ?? el.clientHeight / 2;
    hold.current = { x: (el.scrollLeft + px) / now.current, y: (el.scrollTop + py) / now.current, atX: px, atY: py };
    now.current = z;
    setZoomNow(z);
  }, []);
  useEffect(() => { zoomTo(1); }, [watch, zoomTo]);

  /* The size of the drawn picture, then the place under the finger. */
  useLayoutEffect(() => {
    const el = box.current;
    const pic = inner.current;
    if (el === null || pic === null) return undefined;
    const size = () => {
      el.style.setProperty('--zoom', String(zoom));
      el.style.setProperty('--zoom-w', `${el.clientWidth}px`);
      el.style.setProperty('--zoom-h', `${el.clientHeight}px`);
      el.style.setProperty('--zoom-tall', `${Math.max(pic.offsetHeight, el.clientHeight) * zoom}px`);
    };
    size();
    const h = hold.current;
    hold.current = null;
    if (h !== null) { el.scrollLeft = h.x * zoom - h.atX; el.scrollTop = h.y * zoom - h.atY; }
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size);
    ro?.observe(el);
    ro?.observe(pic);
    return () => ro?.disconnect();
  }, [zoom]);

  /* Two fingers and Ctrl + wheel: not passive, otherwise the browser enlarges the whole page and the buttons leave the screen. */
  useEffect(() => {
    const el = box.current;
    if (el === null) return undefined;
    let from: { gap: number; zoom: number } | null = null;
    let lastTap = 0;
    const spot = (e: TouchEvent) => {
      const [a, b] = [e.touches[0]!, e.touches[1]!];
      const r = el.getBoundingClientRect();
      return { gap: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
    };
    const start = (e: TouchEvent) => { from = e.touches.length === 2 ? { gap: spot(e).gap, zoom: now.current } : null; };
    const move = (e: TouchEvent) => {
      if (from === null || e.touches.length !== 2) return;
      e.preventDefault();
      const s = spot(e);
      zoomTo(from.zoom * (s.gap / from.gap), s.x, s.y);
    };
    const end = (e: TouchEvent) => {
      const two = from !== null;
      if (e.touches.length < 2) from = null;
      if (two || e.changedTouches.length !== 1 || e.touches.length > 0) return;
      if (e.timeStamp - lastTap < 300 && now.current > 1) { e.preventDefault(); zoomTo(1); lastTap = 0; } else lastTap = e.timeStamp;
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomTo(now.current * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
    };
    /* With the mouse the enlarged picture is taken and moved; a drag is not a click. */
    let drag: { x: number; y: number; left: number; top: number; moved: boolean } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || now.current <= 1 || (e.target as Element).closest(OWN) !== null) return;
      drag = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
    };
    const over = (e: PointerEvent) => {
      if (drag === null) return;
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      el.scrollLeft = drag.left - dx;
      el.scrollTop = drag.top - dy;
    };
    const up = () => {
      if (drag?.moved === true) el.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
      drag = null;
    };
    const twice = () => { if (now.current > 1) zoomTo(1); };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', end, { passive: false });
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', down);
    el.addEventListener('dblclick', twice);
    window.addEventListener('pointermove', over);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel); el.removeEventListener('pointerdown', down); el.removeEventListener('dblclick', twice);
      window.removeEventListener('pointermove', over); window.removeEventListener('pointerup', up);
    };
  }, [zoomTo]);

  const step = (up: boolean) => {
    const next = up ? STEPS.find((s) => s > now.current + 0.01) : [...STEPS].reverse().find((s) => s < now.current - 0.01);
    if (next !== undefined) zoomTo(next);
  };
  const large = zoom > 1;
  return (
    <div className="cg-zoom" data-zoom={zoom.toFixed(2)}>
      <div className="cg-zoom-row">
        {lead}
        <span className="cg-zoom-keys">
          <button type="button" className="wk-icon-btn" disabled={!large} onClick={() => step(false)} aria-label={t('cogitaFollow.zoom.smaller')} title={t('cogitaFollow.zoom.smaller')} data-zoom-out=""><Icon name="minus" /></button>
          <button type="button" className="wk-icon-btn" disabled={zoom >= MOST} onClick={() => step(true)} aria-label={t('cogitaFollow.zoom.larger')} title={t('cogitaFollow.zoom.larger')} data-zoom-in=""><Icon name="plus" /></button>
        </span>
      </div>
      <div ref={box} className={`cg-zoom-box${large ? ' is-large' : ''}`} {...(large ? { tabIndex: 0, role: 'group', 'aria-label': t('cogitaFollow.zoom.large') } : {})}>
        <div className="cg-zoom-size"><div ref={inner} className="cg-zoom-in">{children}</div></div>
      </div>
    </div>
  );
}
