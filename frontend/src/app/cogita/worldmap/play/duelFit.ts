/**
 * 2026-12-26 (owner: "after showing the right answer the display isn't showing the whole") — THE CARD IN THE ARENA, FITTED (the
 * challenge screen `.rg-duel` of MapView and RunArena). On a phone the arena takes the upper 44 %; a question that does not fit beside
 * its verdict makes the arena's band low (`is-tall`, once per run: the arena never jumps back). Once the answer shows, what it added is
 * brought into the picture — never past the (first) right answer; a new question starts at its top.
 */

import { useEffect, type RefObject } from 'react';

import { motionLevel } from '../../../ui/motion';

/** Room kept under the question for the verdict and a short explanation (px on the screen). */
const RESERVE = 130;
const EDGE = 12;

export function useDuelFit(ref: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const el = ref.current;
    const card = el?.querySelector<HTMLElement>(':scope > .rg-duel-card') ?? null;
    if (!on || el === null || card === null) return undefined;
    let raf = 0, asked = '', shown = '';
    /* The card that asks, never the still copy of the one before it. */
    const faceNow = () => [...card.querySelectorAll<HTMLElement>('.cg-face')].find((f) => f.closest('.cg-ch-gone') === null) ?? null;
    const keyOf = (face: HTMLElement) => face.closest<HTMLElement>('[data-ch-ask]')?.dataset.chAsk ?? face.dataset.card ?? '';
    const fit = () => {
      raf = 0;
      const face = faceNow();
      if (face === null || card.clientHeight === 0) return;
      const after = face.querySelector<HTMLElement>('.cg-face-after');
      const last = after?.lastElementChild ?? null;
      const revealed = last !== null && face.querySelector('.is-revealed') !== null;
      if (!revealed) {
        shown = '';
        const box = card.getBoundingClientRect(), need = face.getBoundingClientRect().bottom - box.top + card.scrollTop + RESERVE;
        if (need > card.clientHeight) el.classList.add('is-tall');
        return;
      }
      const key = keyOf(face);
      if (key === shown) return;
      shown = key;
      const box = card.getBoundingClientRect();
      const over = last.getBoundingClientRect().bottom + 2 * EDGE - box.bottom;
      const from = (face.querySelector('.cg-answer .is-right') ?? face.querySelector('.cg-answer') ?? after!).getBoundingClientRect().top - EDGE - box.top;
      const by = Math.min(over, from);
      if (by > 0) card.scrollBy({ top: by, behavior: motionLevel() === 'full' ? 'smooth' : 'auto' });
    };
    const ask = () => { if (raf === 0) raf = requestAnimationFrame(fit); };
    const changed = () => {
      const face = faceNow(), key = face === null ? asked : keyOf(face);
      if (key !== asked) { asked = key; card.scrollTop = 0; }
      ask();
    };
    const ro = new ResizeObserver(ask);
    ro.observe(card);
    const mo = new MutationObserver(changed);
    mo.observe(card, { childList: true, subtree: true });
    changed();
    return () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); el.classList.remove('is-tall'); };
  }, [ref, on]);
}
