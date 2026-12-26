/**
 * 2026-11-12, one column since 2026-12-26 — A PART ON THE FULL SCREEN FITS ITSELF IN:
 * <code>
 *   --run-zoom   the whole part grows with the window (base BASE_W × BASE_H, at most MAX_ZOOM); a long question takes it back until the
 *                question, its answers and room for what the answer adds (RESERVE) are in the picture, at least MIN_ZOOM
 *   --face-pad   the free space above a short question
 *   wide         there is room (WIDE_MIN × WIDE_MIN_H after the zoom): the slides of a flow may use it
 * </code>
 * 2026-12-26 (the owner: "after showing the right answer the display isn't showing the whole … another example of bad layouting") — the
 * two fixed halves are gone: the left one cut long answers behind "Next", the right one stood empty until the answer, and each scrolled
 * in itself. A card is ONE centred column, as in the arena and in the stories; only the place itself scrolls. Fitted ONCE per question
 * (and per window size): the answer changes neither the size nor the place of what stands there; what it adds lies below, and when that
 * does not fit, the place glides down until its end is in the picture — never past the button that goes on.
 */

import { useEffect, type RefObject } from 'react';
import { motionLevel } from '../../ui/motion';

const BASE_W = 1000;
const BASE_H = 700;
const MAX_ZOOM = 1.5;
const WIDE_MIN = 860;
const WIDE_MIN_H = 460;
/** The least size of a long question (an order with many pieces). */
const MIN_ZOOM = 0.85;
/** Room kept free under the answers for the verdict and a short explanation (CSS px in the zoomed part). */
const RESERVE = 190;
/** Free space above a short question: at most this. */
const PAD_MAX = 96;
/** Free below the end of what the answer added (px on the screen). */
const BOTTOM = 16;

function runFit(w: number, h: number): { zoom: number; wide: boolean } {
  const zoom = Math.max(1, Math.min(MAX_ZOOM, w / BASE_W, h / BASE_H));
  return { zoom, wide: w / zoom >= WIDE_MIN && h / zoom >= WIDE_MIN_H };
}

export function useRunFit(ref: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!on || el === null) return undefined;
    let raf = 0;
    let fitted = '', shown = '';
    const setZoom = (z: number) => el.style.setProperty('--run-zoom', z.toFixed(3));
    /** How high the question stands (screen px) and what is left for it, from the card's upper edge to the end of the place. */
    const room = (face: HTMLElement, h: number) => {
      const fr = face.getBoundingClientRect();
      const top = fr.top - el.getBoundingClientRect().top + el.scrollTop;
      const pad = parseFloat(getComputedStyle(el).paddingBottom) || 0;
      return { need: fr.height, have: h - top - pad };
    };
    /** What the answer added is brought into the picture, once per answer. */
    const reveal = (face: HTMLElement, h: number) => {
      const after = face.querySelector<HTMLElement>('.cg-face-after');
      const last = after?.lastElementChild ?? null;
      const key = after === null || after.childElementCount === 0 || face.querySelector('.is-revealed') === null ? '' : face.dataset.card ?? 'card';
      if (key === shown) return;
      shown = key;
      if (key === '' || last === null) return;
      const box = el.getBoundingClientRect();
      const over = last.getBoundingClientRect().bottom + BOTTOM - (box.top + h);
      if (over <= 0) return;
      /* Never past the button that goes on (it stands over the verdict). */
      const next = face.querySelector<HTMLElement>('.cg-answer-actions, .cg-next');
      const first = next ?? after!.firstElementChild!;
      const by = Math.min(over, Math.max(0, first.getBoundingClientRect().top - box.top - BOTTOM));
      if (by > 0) el.scrollBy({ top: by, behavior: motionLevel() === 'full' ? 'smooth' : 'auto' });
    };
    const fit = () => {
      raf = 0;
      /* The inner width without the scroll bar (its room is always kept: scrollbar-gutter), so a bar appearing never rescales. */
      const w = el.clientWidth, h = el.clientHeight;
      if (w === 0 || h === 0) return;
      const base = runFit(w, h);
      el.toggleAttribute('data-run-wide', base.wide);
      const face = el.querySelector<HTMLElement>('.cg-face');
      if (face === null || face.closest('.cg-ep') !== null) {
        /* A story keeps one size from slide to question (its reading column). */
        setZoom(base.zoom);
        fitted = '';
        if (face === null) shown = ''; else reveal(face, h);
        return;
      }
      const key = `${face.dataset.card ?? ''}|${w}x${h}`;
      if (key !== fitted) {
        fitted = key;
        el.scrollTop = 0;
        let zoom = base.zoom;
        face.style.setProperty('--face-pad', '0px');
        setZoom(zoom);
        for (let i = 0; i < 4 && zoom > MIN_ZOOM; i += 1) {
          const { need, have } = room(face, h);
          /* Room for the verdict takes the zoom back to 1; only the question itself may take it below. */
          const want = need + (zoom > 1 ? RESERVE * zoom : 0);
          if (want <= have) break;
          const next = Math.max(zoom > 1 ? 1 : MIN_ZOOM, zoom * (have / want) * 0.99);
          if (next === zoom) break;
          zoom = next;
          setZoom(zoom);
        }
        const { need, have } = room(face, h);
        const free = Math.max(0, have - need - RESERVE * zoom);
        face.style.setProperty('--face-pad', `${Math.round(Math.min(PAD_MAX, free / 2 / zoom))}px`);
        face.dataset.runZoom = zoom.toFixed(2);
      }
      reveal(face, h);
    };
    const ask = () => { if (raf === 0) raf = requestAnimationFrame(fit); };
    const ro = new ResizeObserver(ask);
    ro.observe(el);
    const mo = new MutationObserver(ask);
    mo.observe(el, { childList: true, subtree: true });
    ask();
    return () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); };
  }, [ref, on]);
}
