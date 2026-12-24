/**
 * 2026-12-24 (MAP-USE-ORDER §3, "the same in the laboratory") — THE BOX OF A CHOSEN THING HANGS ABOVE IT: a word, a part, a line of the
 * text or the board. The placement is the shared one of the world map (`ui/above.ts`, CSS `.wk-above` in `ui/kit.css`), not a copy:
 * <code>
 *   anchor     the top middle of the thing (`BenchObject.rectOf`, viewport px) in the box's offset parent (`.bn-work`)
 *   follows    on scroll, wheel, a pointer or a finger moving, a resize, every render — one placement per frame for a short while after
 *              each of them (a smooth scroll or a zoom settles), never React state, never frames while nothing moves
 *   never      clamped up or down: scrolled or zoomed out of the view the thing takes its box along; not drawn (rectOf null): the box
 *              hides. A thing in a text (which never moves sideways) keeps its box inside the work sideways while it is itself inside,
 *              the pointer still on the thing (`placeAbove` `sideways`)
 *   opening    the view glides ONCE (the text scrolls) when the box does not fit above the thing; its body is never taller than the room
 *              above the thing then (at least two tiles), and scrolls inside
 *   a drag     that starts on the box's surface (not on a button or a field) scrolls the text below, or is handed to the picture below
 *              (`dragThrough`) — on a body that scrolls itself only from its head (the title row); a wheel over a box that cannot
 *              scroll goes on to the thing below
 *   keyboard   opened by a key, the focus goes into the box; when it closes the focus comes back to where it was
 *   the finger that opened it  never presses one of its buttons: a click (or pointerup) whose press began before the box opened is
 *              swallowed — only a press that starts on the box acts (a key's click, `detail` 0, always does); the box hangs above the
 *              thing, so it never opens under the finger
 * </code>
 */

import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

import { ABOVE_GAP, dragThrough, placeAbove } from '../../../../ui/above';

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

/** How long the box follows by frames after something moved (ms). */
const FOLLOW_MS = 320;
/** The least body that must be seen whole when the box opens: the CSS minimum of `.bn-above-body` (2 × --bn-tile 4.5rem + --bn-target 2.75rem), in px. */
const MIN_BODY = (): number => { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; return 11.75 * rem; };
/** The room kept free above the box at the edge of the work when it opens (px). */
const EDGE = 8;

/* was the last thing the person did a key (the box takes the focus then), or a pointer? */
let byKey = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Meta') byKey = true; }, true);
  window.addEventListener('pointerdown', () => { byKey = false; }, true);
}

const OWN = 'button, a, input, select, textarea, label, [data-above-own]';
/** The head of a box: a drag from it always moves the text or the picture below. */
const GRIP = '.bn-box-head, .bn-ask-head, [data-above-grip]';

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
  /**
   * Move the whole picture down by so many px (0: back) — the glide of an object that cannot scroll (a board, a scene), or of a text
   * already at its top, so that the box of a thing near the top can be seen whole. Called once when the box opens, 0 when it closes.
   */
  readonly glide?: (px: number) => void;
}

/** Hangs the box above its thing and keeps it there. Returns the listeners for the box's surface. */
export function useFollowAbove({ box, body, work, on, openKey, rect, reveal, glide }: FollowAbove): { readonly onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void } {
  const rectRef = useRef(rect);
  rectRef.current = rect;
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const glideRef = useRef(glide);
  glideRef.current = glide;
  const glided = useRef(0);

  /* a thing in a text that scrolls up and down only: the box keeps inside the work sideways while its thing is (ui/above.ts `sideways`) */
  const sideways = useRef(false);
  /* the room above the thing for the box's body (px): set when it opens, it only grows while the thing moves down */
  const room = useRef(0);
  const place = useRef(() => { /* set below */ });
  place.current = () => {
    const el = box.current;
    if (el === null) return;
    let r: Rect | null = null;
    try { r = rectRef.current(); } catch { r = null; }
    const host = el.offsetParent ?? work;
    const parent = host?.getBoundingClientRect();
    /* the offset parent may itself have been scrolled (a "show" that scrolled the work): its scroll is part of the box's place */
    const sx = host instanceof HTMLElement ? host.scrollLeft : 0;
    const sy = host instanceof HTMLElement ? host.scrollTop : 0;
    placeAbove(el, r === null || parent === undefined ? null : { x: r.x + r.w / 2 - parent.left + sx, y: r.y - parent.top + sy, on: true }, ABOVE_GAP,
      sideways.current && host instanceof HTMLElement ? { width: host.clientWidth, edge: EDGE } : undefined);
    const inner = body.current;
    if (r !== null && parent !== undefined && inner !== null && room.current > 0) {
      const now = Math.floor(r.y - parent.top - ABOVE_GAP - EDGE - (el.offsetHeight - inner.offsetHeight));
      if (now > room.current + 1) { room.current = now; inner.style.setProperty('--bn-above-room', `${now}px`); }
    }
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
  useLayoutEffect(() => {
    if (!on) return;
    /* a finger on a body that scrolls scrolls it; on one that does not, the box's own drag moves the text below (touch-action none) */
    const inner = body.current;
    if (inner !== null) { const ta = inner.scrollHeight > inner.clientHeight + 1 ? 'pan-y' : 'none'; if (inner.style.touchAction !== ta) inner.style.touchAction = ta; }
    place.current();
    follow.current();
  });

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
    room.current = 0;
    sideways.current = scrollerOf(document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2), work) !== null;
    /* what must fit above the thing: the box, but at most its head and two rows of tiles (its body scrolls) — the glide stays small */
    const least = Math.max(0, el.offsetHeight - inner.offsetHeight) + Math.min(inner.offsetHeight, MIN_BODY());
    const need = least + ABOVE_GAP + EDGE;
    let space = r.y - top;
    if (space < need) {
      /* the camera glides once: the text scrolls so far that the box fits above the thing (as far as it can) */
      const scroller = scrollerOf(document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2), work);
      if (scroller !== null) {
        const by = Math.min(need - space, scroller.scrollTop, Math.max(0, work.getBoundingClientRect().bottom - (r.y + r.h) - EDGE));
        if (by > 0) { scroller.scrollTop -= by; space += by; }
      }
    }
    /* still no room (a board, a scene, a text at its top): the picture itself glides down, as far as the thing stays in the work */
    const down = space < need ? Math.min(need - space, Math.max(0, work.getBoundingClientRect().bottom - (r.y + r.h) - EDGE - glided.current)) : 0;
    if (glideRef.current !== undefined && (down > 0 || glided.current > 0)) {
      const to = Math.max(0, glided.current + down);
      if (to !== glided.current) { glided.current = to; glideRef.current(to); space += down; }
    }
    const fits = Math.floor(Math.max(0, space - ABOVE_GAP - EDGE - (el.offsetHeight - inner.offsetHeight)));
    inner.style.setProperty('--bn-above-room', `${fits}px`);
    room.current = Math.max(1, fits);
    place.current();
    follow.current();
    return undefined;
  }, [on, openKey, work]); // eslint-disable-line react-hooks/exhaustive-deps

  /* closed: the picture glides back */
  useEffect(() => { if (!on && glided.current > 0) { glided.current = 0; glideRef.current?.(0); } }, [on]);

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

  /* -- the gesture that opened the box never presses its buttons: only a press that began on it acts -- */
  useEffect(() => {
    const el = box.current;
    if (!on || el === null) return undefined;
    let pressed = false;
    const down = () => { pressed = true; };
    const swallow = (e: Event) => {
      if (pressed || (e instanceof MouseEvent && e.type === 'click' && e.detail === 0)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('pointerdown', down, true);
    el.addEventListener('pointerup', swallow, true);
    el.addEventListener('click', swallow, true);
    return () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('pointerup', swallow, true); el.removeEventListener('click', swallow, true); };
  }, [on, openKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
    /* a body that scrolls itself keeps a press inside it — but its head (the title row) is always the grip that moves the text below */
    const inner = body.current;
    if (inner !== null && target !== null && inner.contains(target) && inner.scrollHeight > inner.clientHeight + 1 && target.closest(GRIP) === null) return;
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
