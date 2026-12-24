/**
 * 2026-12-24 (MAP-USE-ORDER §3, "the same in the laboratory") — THE BOX OF A CHOSEN THING HANGS ABOVE IT: a word, a part, a line of the
 * text or the board. The placement is the shared one of the world map (`ui/above.ts`, CSS `.wk-above` in `ui/kit.css`), not a copy:
 * <code>
 *   anchor     the top middle of the thing (`BenchObject.rectOf`, viewport px) in the box's offset parent (`.bn-work`)
 *   follows    on scroll, wheel, a pointer or a finger moving, a resize, every render — one placement per frame for a short while after
 *              each of them (a smooth scroll or a zoom settles), never React state, never frames while nothing moves
 *   never      clamped: scrolled or zoomed out of the view the thing takes its box along; not drawn (rectOf null): the box hides
 *   opening    the view glides ONCE (the text scrolls) when the box does not fit above the thing; its body never grows past the room
 *              above the thing then (at least two tiles), and scrolls inside
 *   a drag     that starts on the box's surface (not on a button or a field) scrolls the text below, or is handed to the picture below
 *              (`dragThrough`); a wheel over a box that cannot scroll goes on to the thing below
 *   keyboard   opened by a key, the focus goes into the box; when it closes the focus comes back to where it was
 * </code>
 */

import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

import { ABOVE_GAP, dragThrough, placeAbove } from '../../../../ui/above';

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

/** How long the box follows by frames after something moved (ms). */
const FOLLOW_MS = 320;
/** The room kept free above the box at the edge of the work when it opens (px). */
const EDGE = 8;

/* was the last thing the person did a key (the box takes the focus then), or a pointer? */
let byKey = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Meta') byKey = true; }, true);
  window.addEventListener('pointerdown', () => { byKey = false; }, true);
}

const OWN = 'button, a, input, select, textarea, label, [data-above-own]';

/** The nearest ancestor of `el` (up to `stop`) that scrolls now. */
export function scrollerOf(el: Element | null, stop: Element | null): HTMLElement | null {
  for (let x: Element | null = el; x !== null && x !== stop; x = x.parentElement) {
    if (!(x instanceof HTMLElement)) continue;
    const s = getComputedStyle(x);
    if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && x.scrollHeight > x.clientHeight + 1) return x;
  }
  return null;
}

/** The element under the box at a point of the screen (what a press there would have hit without the box). */
function underBox(box: HTMLElement, x: number, y: number): HTMLElement | null {
  for (const el of document.elementsFromPoint(x, y)) if (el instanceof HTMLElement && !box.contains(el)) return el;
  return null;
}

export interface FollowAbove {
  /** The box element (it carries `.wk-above`). */
  readonly box: RefObject<HTMLDivElement | null>;
  /** Its scrolling body (inside: the pointer of `.wk-above::after` must not be clipped). */
  readonly body: RefObject<HTMLDivElement | null>;
  /** The work of the bench: the box's offset parent, where scrolling and zooming are heard. */
  readonly work: HTMLElement | null;
  /** Is the box above a thing open now? */
  readonly on: boolean;
  /** Changes when another thing (or another kind of box) is opened: the glide and the focus happen once per key. */
  readonly openKey: string;
  /** Where the thing stands now (viewport px), null: not drawn. */
  readonly rect: () => Rect | null;
  /** Bring the thing into view (it was not drawn when the box opened). */
  readonly reveal: () => void;
}

/** Hangs the box above its thing and keeps it there. Returns the listeners for the box's surface. */
export function useFollowAbove({ box, body, work, on, openKey, rect, reveal }: FollowAbove): { readonly onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void } {
  const rectRef = useRef(rect);
  rectRef.current = rect;
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  const place = useRef(() => { /* set below */ });
  place.current = () => {
    const el = box.current;
    if (el === null) return;
    let r: Rect | null = null;
    try { r = rectRef.current(); } catch { r = null; }
    const parent = (el.offsetParent ?? work)?.getBoundingClientRect();
    placeAbove(el, r === null || parent === undefined ? null : { x: r.x + r.w / 2 - parent.left, y: r.y - parent.top, on: true });
  };

  /* -- follow: one placement per frame while something moves, and a little after -- */
  const until = useRef(0);
  const frame = useRef(0);
  const follow = useRef(() => { /* set below */ });
  follow.current = () => {
    until.current = performance.now() + FOLLOW_MS;
    if (frame.current !== 0) return;
    const step = () => {
      place.current();
      frame.current = performance.now() < until.current ? window.requestAnimationFrame(step) : 0;
    };
    frame.current = window.requestAnimationFrame(step);
  };

  /* every render: the thing may have changed (a value, a zoom level) */
  useLayoutEffect(() => { if (on) { place.current(); follow.current(); } });

  /* opening: the room above the thing, the glide once, the focus */
  useLayoutEffect(() => {
    const el = box.current;
    const inner = body.current;
    if (!on || el === null || inner === null || work === null) return undefined;
    let r: Rect | null = null;
    try { r = rectRef.current(); } catch { r = null; }
    if (r === null) {
      const id = window.requestAnimationFrame(() => { try { revealRef.current(); } catch { /* gone */ } follow.current(); });
      return () => window.cancelAnimationFrame(id);
    }
    const top = work.getBoundingClientRect().top;
    inner.style.removeProperty('--bn-above-room');
    const need = el.offsetHeight + ABOVE_GAP + EDGE;
    let room = r.y - top;
    if (room < need) {
      /* the camera glides once: the text scrolls so far that the box fits above the thing (as far as it can) */
      const scroller = scrollerOf(document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2), work);
      if (scroller !== null) {
        const by = Math.min(need - room, scroller.scrollTop, Math.max(0, work.getBoundingClientRect().bottom - (r.y + r.h) - EDGE));
        if (by > 0) { scroller.scrollTop -= by; room += by; }
      }
    }
    inner.style.setProperty('--bn-above-room', `${Math.floor(Math.max(0, room - ABOVE_GAP - EDGE - (el.offsetHeight - inner.offsetHeight)))}px`);
    place.current();
    follow.current();
    return undefined;
  }, [on, openKey, work]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!on) return undefined;
    const el = box.current;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (byKey && el !== null) {
      const first = el.querySelector<HTMLElement>('button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
      (first ?? el).focus({ preventScroll: true });
    }
    return () => {
      /* the box closes (or another thing's opens): the focus that was in it comes back */
      const now = document.activeElement;
      if (before !== null && before.isConnected && (now === null || now === document.body || (el !== null && el.contains(now)))) before.focus({ preventScroll: true });
    };
  }, [on, openKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- what moves the thing: scrolling (any scroller inside the work), wheel, pointer and finger moves, a resize -- */
  useEffect(() => {
    if (!on || work === null) return undefined;
    const go = () => follow.current();
    const opts = { capture: true, passive: true } as const;
    const kinds = ['scroll', 'wheel', 'pointermove', 'touchmove', 'transitionrun', 'transitionend'] as const;
    for (const k of kinds) work.addEventListener(k, go, opts);
    window.addEventListener('resize', go);
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(go);
    watch?.observe(work);
    return () => {
      for (const k of kinds) work.removeEventListener(k, go, opts);
      window.removeEventListener('resize', go);
      watch?.disconnect();
      if (frame.current !== 0) { window.cancelAnimationFrame(frame.current); frame.current = 0; }
    };
  }, [on, work]);

  /* -- a wheel over a box that cannot scroll goes on to the thing below -- */
  useEffect(() => {
    const el = box.current;
    if (!on || el === null) return undefined;
    const onWheel = (e: WheelEvent) => {
      const inner = body.current;
      if (inner !== null && inner.contains(e.target as Node) && inner.scrollHeight > inner.clientHeight + 1 && !e.ctrlKey) return;
      const under = underBox(el, e.clientX, e.clientY);
      if (under === null) return;
      e.preventDefault();
      const scroller = e.ctrlKey ? null : scrollerOf(under, work);
      if (scroller !== null) scroller.scrollBy({ left: e.deltaX, top: e.deltaY });
      else under.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey, clientX: e.clientX, clientY: e.clientY }));
      follow.current();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [on, work]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- a drag that starts on the box: the text below scrolls, or the picture below takes the gesture (`dragThrough`) -- */
  const press = useRef<{ x: number; y: number } | null>(null);
  const handOn = useRef(dragThrough(() => {
    const el = box.current;
    const p = press.current;
    return el === null || p === null ? null : underBox(el, p.x, p.y);
  }));
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = box.current;
    const target = e.target instanceof Element ? e.target : null;
    if (el === null || (target !== null && target.closest(OWN) !== null)) return;
    /* a body that scrolls itself keeps a press inside it */
    const inner = body.current;
    if (inner !== null && target !== null && inner.contains(target) && inner.scrollHeight > inner.clientHeight + 1) return;
    press.current = { x: e.clientX, y: e.clientY };
    const under = underBox(el, e.clientX, e.clientY);
    const scroller = scrollerOf(under, work);
    if (scroller === null) { handOn.current(e); return; }
    const start = { x: e.clientX, y: e.clientY, top: scroller.scrollTop, left: scroller.scrollLeft, id: e.pointerId };
    let moving = false;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== start.id) return;
      if (!moving && Math.hypot(m.clientX - start.x, m.clientY - start.y) < 6) return;
      moving = true;
      scroller.scrollTop = start.top - (m.clientY - start.y);
      scroller.scrollLeft = start.left - (m.clientX - start.x);
      follow.current();
    };
    const stop = () => { window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', stop, true); window.removeEventListener('pointercancel', stop, true); };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', stop, true);
    window.addEventListener('pointercancel', stop, true);
  };

  return { onPointerDown };
}
