/**
 * 2026-12-21 — LESEN IN DER EIGENEN GRÖSSE und DER KREIS „DALEJ" des Ablauf-Spielers (`FlowPlayer.tsx`, `story.css`).
 * <code>
 *   Grösse   je Gerät (localStorage `cg-story-text`), Stufen `TEXT_SIZES`; sie wirkt als `--story-scale` auf alles im Schritt (die
 *            Schriften des Themas mal Faktor) und auf die Breite der Karte — grösserer Text nimmt mehr Platz, nicht mehr Zeilen
 *   „Aa"     die Tafel dazu in der Kopfzeile; darin auch, was selten gebraucht wird (die Musik: `extras`; the speed stands in the bar since 2026-12-24)
 *   Kreis    „Wstecz" / „Dalej" stehen in einer eigenen Spalte neben dem Text (nie darüber); der Kreis wird erst unter der Maus zum
 *            Knopf mit dem Wort und den Sekunden, bis es beim Hören von selbst weitergeht (2026-12-24: the round itself shows only ›,
 *            never a number — the owner read it as "still loading")
 *   Oben     2026-12-24 (owner: "the top bar should be really at the top without a gap") — the header stands flush with the top of
 *            its scrolling place (`useFlushTop`)
 * </code>
 */

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

import { useT } from '../../core/i18n';

const SIZE_KEY = 'cg-story-text';
export const TEXT_SIZES = [0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.4] as const;

/** Die gemerkte Stufe — nur eine, die es gibt; sonst die gewöhnliche. */
export const readTextSize = (raw: string | null): number => (TEXT_SIZES as readonly number[]).includes(Number(raw)) ? Number(raw) : 1;

/** Eine Stufe grösser oder kleiner (an den Enden bleibt sie). */
export const stepTextSize = (size: number, by: 1 | -1): number => {
  const at = Math.max(0, (TEXT_SIZES as readonly number[]).indexOf(size));
  return TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, at + by))]!;
};

export interface TextSize {
  readonly size: number;
  readonly change: (by: 1 | -1) => void;
}

/** Die Stufe dieses Geräts, gesetzt auf der Bühne des Spielers (`stage`). */
export function useTextSize(stage: RefObject<HTMLElement | null>): TextSize {
  const [size, setSize] = useState(() => { try { return readTextSize(globalThis.localStorage?.getItem(SIZE_KEY) ?? null); } catch { return 1; } });
  const change = (by: 1 | -1) => {
    const next = stepTextSize(size, by);
    setSize(next);
    try { globalThis.localStorage?.setItem(SIZE_KEY, String(next)); } catch { /* ohne Speicher: bis zum Neuladen */ }
  };
  useLayoutEffect(() => { stage.current?.style.setProperty('--story-text', String(size)); });
  return { size, change };
}

/** The zoom an element is drawn at (CSS `zoom` of it and above). */
const zoomOf = (el: Element): number => {
  const z = (el as Element & { currentCSSZoom?: number }).currentCSSZoom;
  if (typeof z === 'number' && Number.isFinite(z) && z > 0) return z;
  const h = el instanceof HTMLElement ? el.offsetHeight : 0;
  const r = el.getBoundingClientRect().height;
  return h > 0 && r > 0 ? r / h : 1;
};

/** The nearest box that scrolls (a sticky header sticks to it) — `null`: the page itself. */
const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p !== null && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'overlay') return p;
  }
  return null;
};

/**
  2026-12-24 (owner: "the top bar should be really at the top without a gap that is now visible") — a sticky header sticks INSIDE the
  top padding of its scrolling place (and in the world's run place that padding is drawn at the run's zoom), so a strip of text showed
  above it while scrolling. This sets `--story-head-top` to minus that padding, in the header's own pixels (story.css uses it as
  `top`), and measures again when the place changes size or zoom. On the page itself (no scrolling box) nothing is needed.
  The same below: `--story-foot-bottom` on the stage lets the row of „‹ ›" on a phone reach down over the bottom padding (its buttons
  stay where they are), so no strip of text shows under it either.
*/
export function useFlushTop(): (el: HTMLElement | null) => void {
  const [head, setHead] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (head === null) return undefined;
    const box = scrollerOf(head);
    const stage = head.closest<HTMLElement>('.cg-story-stage');
    if (box === null) { head.style.removeProperty('--story-head-top'); stage?.style.removeProperty('--story-foot-bottom'); return undefined; }
    const put = (el: HTMLElement | null, name: string, px: number) => {
      const next = `${Math.round(px * 100) / 100}px`;
      if (el !== null && el.style.getPropertyValue(name) !== next) el.style.setProperty(name, next);
    };
    let raf = 0;
    const measure = () => {
      raf = 0;
      const css = getComputedStyle(box);
      const outer = zoomOf(box);
      const pad = parseFloat(css.paddingTop) || 0;
      const padBottom = parseFloat(css.paddingBottom) || 0;
      put(head, '--story-head-top', pad <= 0 ? 0 : -(pad * outer) / zoomOf(head));
      if (stage !== null) put(stage, '--story-foot-bottom', padBottom <= 0 ? 0 : -(padBottom * outer) / zoomOf(stage));
    };
    const soon = () => { if (raf === 0) raf = requestAnimationFrame(measure); };
    measure();
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(soon);
    sizes?.observe(box);
    /* The run place gets its zoom (`--run-zoom`) and its classes from outside. */
    const style = typeof MutationObserver === 'undefined' ? null : new MutationObserver(soon);
    style?.observe(box, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => { if (raf !== 0) cancelAnimationFrame(raf); sizes?.disconnect(); style?.disconnect(); };
  }, [head]);
  return useCallback((el: HTMLElement | null) => setHead(el), []);
}

/** „Aa": die Schriftgrösse und was selten gebraucht wird. */
export function ReadingMenu({ text, extras }: { readonly text: TextSize; readonly extras: ReactNode }) {
  const t = useT();
  const box = useRef<HTMLDetailsElement | null>(null);
  return (
    <details ref={box} className="cg-story-menu" data-reading-menu=""
      onBlur={(e) => { if (box.current !== null && e.relatedTarget instanceof Node && !box.current.contains(e.relatedTarget)) box.current.open = false; }}>
      <summary aria-label={t('cogitaStory.text.menu')} title={t('cogitaStory.text.menu')}><span aria-hidden>{t('cogitaStory.text.sign')}</span></summary>
      <div className="cg-story-menu-body">
        <div className="cg-story-size" role="group" aria-label={t('cogitaStory.text.label')}>
          <span>{t('cogitaStory.text.label')}</span>
          <button type="button" className="cg-round-btn mo-press" disabled={text.size === TEXT_SIZES[0]} onClick={() => text.change(-1)} aria-label={t('cogitaStory.text.smaller')} title={t('cogitaStory.text.smaller')} data-text-smaller="">−</button>
          <output data-text-size={text.size}>{t('cogitaStory.text.value', { percent: Math.round(text.size * 100) })}</output>
          <button type="button" className="cg-round-btn mo-press" disabled={text.size === TEXT_SIZES[TEXT_SIZES.length - 1]} onClick={() => text.change(1)} aria-label={t('cogitaStory.text.larger')} title={t('cogitaStory.text.larger')} data-text-larger="">+</button>
        </div>
        {extras}
      </div>
    </details>
  );
}

/** „Wstecz" und „Dalej" als Kreise in ihrer eigenen Spalte. */
export function StepControls({ back, forward, countdown }: {
  readonly back: (() => void) | null;
  readonly forward: (() => void) | null;
  readonly countdown: ((say: (seconds: number) => ReactNode) => ReactNode) | null;
}) {
  const t = useT();
  if (back === null && forward === null) return null;
  return (
    <div className="cg-flow-controls" data-flow-controls="">
      {back !== null && (
        <span className="cg-flow-round">
          <button type="button" className="wk-btn wk-btn-line cg-flow-back" onClick={back} data-flow-back=""><b aria-hidden>‹</b><span className="cg-flow-word">{t('cogitaLearn.words.stepBack')}</span></button>
        </span>
      )}
      {forward !== null && (
        <span className="cg-flow-round is-forward">
          <button type="button" className="wk-btn cg-flow-forward" onClick={forward} autoFocus data-flow-go="">
            <span className="cg-flow-word">{t('cogitaLearn.words.goOn')}{countdown?.((seconds) => <span className="cg-flow-left" data-flow-left={seconds}>{t('cogitaStory.step.inSeconds', { seconds })}</span>)}</span>
            {/* 2026-12-24 (owner: the number in the round looked like loading) — the round shows only ›; the seconds stand in the word. */}
            <b aria-hidden><span className="cg-flow-arrow">›</span></b>
          </button>
        </span>
      )}
    </div>
  );
}
