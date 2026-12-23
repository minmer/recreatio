/**
 * 2026-12-21 — LESEN IN DER EIGENEN GRÖSSE und DER KREIS „DALEJ" des Ablauf-Spielers (`FlowPlayer.tsx`, `story.css`).
 * <code>
 *   Grösse   je Gerät (localStorage `cg-story-text`), Stufen `TEXT_SIZES`; sie wirkt als `--story-scale` auf alles im Schritt (die
 *            Schriften des Themas mal Faktor) und auf die Breite der Karte — grösserer Text nimmt mehr Platz, nicht mehr Zeilen
 *   „Aa"     die Tafel dazu in der Kopfzeile; darin auch, was selten gebraucht wird (Geschwindigkeit, Musik: `extras`)
 *   Kreis    „Wstecz" / „Dalej" stehen in einer eigenen Spalte neben dem Text (nie darüber); der Kreis wird erst unter der Maus zum
 *            Knopf mit dem Wort und den Sekunden, bis es beim Hören von selbst weitergeht
 * </code>
 */

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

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
          <button type="button" className="cg-round-btn" disabled={text.size === TEXT_SIZES[0]} onClick={() => text.change(-1)} aria-label={t('cogitaStory.text.smaller')} title={t('cogitaStory.text.smaller')} data-text-smaller="">−</button>
          <output data-text-size={text.size}>{t('cogitaStory.text.value', { percent: Math.round(text.size * 100) })}</output>
          <button type="button" className="cg-round-btn" disabled={text.size === TEXT_SIZES[TEXT_SIZES.length - 1]} onClick={() => text.change(1)} aria-label={t('cogitaStory.text.larger')} title={t('cogitaStory.text.larger')} data-text-larger="">+</button>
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
            {/* 2026-12-23 — while it counts, the round shows the bare number; the arrow comes back on hover, after "in 5 s". */}
            <b aria-hidden><span className="cg-flow-arrow">›</span>{countdown?.((seconds) => <span className="cg-flow-count" data-flow-count={seconds}>{seconds}</span>)}</b>
          </button>
        </span>
      )}
    </div>
  );
}
