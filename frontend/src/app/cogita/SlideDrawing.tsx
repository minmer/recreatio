/**
 * 2026-11-05 (Prompt 23, D1) — EIN RYSUNEK NEBEN DEM TEXT EINER FOLIE (ein Schritt „show"): dasselbe JSON wie der Baustein
 * „Animacja" einer Seite und eine Frage „interactive" — still oder mit Schiebern, ohne Ziel und ohne Wertung.
 * <code>
 *   "drawing": {…}           das Bild selbst im Schritt (vars, let, controls, elements …)
 *   "drawing": "{…}"         dasselbe als JSON-Text
 *   "drawing": "rysunek"     der Name eines Feldes des gezeigten Eintrags (Typ "json" oder "text"), das das Bild trägt
 * </code>
 * Breit (ab 34rem): der Text links, das Bild rechts; schmal (Telefon): untereinander. Das Bild kommt erst, wenn eine solche Folie gezeigt
 * wird.
 *
 * 2026-11-26 — dazu eine GRAFIK DER BAZA ("drawing": "@atom" oder { "graphic": "@atom", "add" … }, `slideGraphics.ts`). Zeigte die
 * vorige Folie dieselbe (`continued`), kommt nur der Text neu — das Bild bleibt stehen und gleitet in seinen neuen Stand.
 *
 * 2026-12-06 (owner, pilot @fiz/f/fala) —
 * <code>
 *   "drawingAt"   "below" (default) | "above": where the drawing stands on a narrow screen (a phone) — under or over the whole
 *                 text; a wide screen keeps text left, drawing right. Footnotes always come last, after the drawing (`NotesSlot`).
 *   full screen   a button on the drawing opens it over the whole screen with its controls and readouts; Esc, the button or
 *                 the browser's own full-screen exit close it. The drawing is the SAME instance (moved, not rebuilt): its values
 *                 and its running simulation stay as they were.
 *   fit           the drawing shrinks (never below MIN_STAGE) so that drawing and controls fit together into the visible
 *                 height above the bar "Wstecz / Dalej" — on a phone in landscape the controls stand beside the drawing.
 * </code>
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { drawingOfText } from './interactive';
import type { Drawing } from '../pages/motion/drawing';
import type { PublicEntity } from './publish';
import type { CogitaLibrary } from './store';
import { NotesSlot } from '../library/markupView';
import { WithTexts } from './TextSources';
import type { DrawingAt } from './slideTransition';
import { useT } from '../core/i18n';
import { later } from '../ui/later';
import './slideDrawing.css';

const Live = later(() => import('../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

/** Der Text des Bildes aus der Einstellung des Schrittes (und dem gezeigten Eintrag) — `null`: keines. */
export function slideDrawingText(value: unknown, entity: PublicEntity | null): string | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return JSON.stringify(value);
  if (typeof value !== 'string' || value.trim() === '') return null;
  const t = value.trim();
  if (t.startsWith('{')) return t;
  const field = entity?.fields.find((f) => f.key === t || f.label === t);
  return field === undefined || field.text.trim() === '' ? null : field.text.trim();
}

/** Eine Grafik der Baza aus ihrer Kennung, ihrem bleibenden Namen ("@atom") oder ihrem Namen — mit ihrem Bild. */
export function graphicLookup(lib: CogitaLibrary): (ref: string) => { readonly id: string; readonly drawing: Record<string, unknown> } | null {
  return (ref) => lib.namedGraphic(ref);
}

/** The drawing never gets smaller than this (CSS px) to keep the controls on screen — below that it scrolls. */
const MIN_STAGE = 140;
/** Air between the controls and the bar "Wstecz / Dalej". */
const AIR = 12;

/** The box that scrolls the slide (the world map's full view, or the page). */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p !== null; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return null;
}

/**
 * THE DRAWING FITS ABOVE THE BAR: the largest height of the drawing (`--slide-stage-max` on the pair) so that the drawing and
 * its controls (when they stand under it) fit into the visible height above the bar "Wstecz / Dalej" (and the phone's own
 * bar of the workspace). Measured again when the window, the controls or the slide change size.
 */
function useStageFit(pair: HTMLElement | null, on: boolean): void {
  useLayoutEffect(() => {
    if (pair === null || !on) return undefined;
    let raf = 0;
    const fit = () => {
      raf = 0;
      const stage = pair.querySelector<HTMLElement>('.cg-slide-pair-drawing .lv-stage');
      if (stage === null) return;
      const panel = pair.querySelector<HTMLElement>('.cg-slide-pair-drawing .lv-panel');
      const scroller = scrollerOf(pair);
      const viewH = scroller?.clientHeight ?? window.innerHeight;
      const bar = pair.closest('.cg-flow-step')?.querySelector<HTMLElement>('.cg-flow-controls') ?? null;
      /* 2026-12-21 — on a wide screen the round buttons stand in their own column beside the slide: they take no height. */
      const barBox = bar?.getBoundingClientRect() ?? null;
      const barH = barBox === null || barBox.left >= pair.getBoundingClientRect().right - 1 ? 0 : barBox.height;
      const phone = scroller === null ? document.querySelector<HTMLElement>('.wk-phone-bar') : null;
      const phoneH = phone !== null && getComputedStyle(phone).display !== 'none' ? phone.getBoundingClientRect().height : 0;
      const s = stage.getBoundingClientRect();
      const p = panel?.getBoundingClientRect() ?? null;
      /* Controls under the drawing count; beside it (a phone in landscape, a wide panel) they do not. */
      const under = p !== null && p.height > 0 && p.top >= s.bottom - 1 ? p.bottom - s.bottom : 0;
      /* CSS zoom of the world map's full view: measured px → CSS px. */
      const zoom = stage.offsetHeight > 0 ? s.height / stage.offsetHeight : 1;
      const avail = (viewH - barH - phoneH - under - AIR) / (zoom > 0 ? zoom : 1);
      const next = `${Math.max(MIN_STAGE, Math.floor(avail))}px`;
      if (pair.style.getPropertyValue('--slide-stage-max') !== next) pair.style.setProperty('--slide-stage-max', next);
    };
    const ask = () => { if (raf === 0) raf = requestAnimationFrame(fit); };
    const ro = new ResizeObserver(ask);
    ro.observe(pair);
    const scroller = scrollerOf(pair);
    if (scroller !== null) ro.observe(scroller);
    const mo = new MutationObserver(ask);
    mo.observe(pair, { childList: true, subtree: true });
    window.addEventListener('resize', ask);
    ask();
    return () => { ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', ask); cancelAnimationFrame(raf); };
  }, [pair, on]);
}

/**
 * 2026-12-10 — THE DRAWING WITH ITS FULL-SCREEN BUTTON, for whoever shows one (a slide, a question card): the drawing is rendered
 * into its own box, which moves between its place (`home`) and the full screen — the same instance, its values stay. The parent
 * gives the figure (`position: relative`, the button stands in its corner). `onFull`: told when the full screen opens or closes.
 */
export function FullDrawing({ drawing, identity, onFull }: { drawing: Drawing; identity: string; onFull?: (full: boolean) => void }) {
  const t = useT();
  const [full, setFull] = useState(false);
  const [host] = useState<HTMLDivElement | null>(() => (typeof document === 'undefined' ? null : document.createElement('div')));
  const home = useRef<HTMLDivElement | null>(null);
  const fullBody = useRef<HTMLDivElement | null>(null);
  const fullBox = useRef<HTMLDivElement | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const closer = useRef<HTMLButtonElement | null>(null);
  const told = useRef(onFull);
  told.current = onFull;
  useEffect(() => { told.current?.(full); }, [full]);

  useLayoutEffect(() => {
    if (host === null) return;
    host.className = 'cg-slide-live';
    const target = full ? fullBody.current : home.current;
    if (target !== null && host.parentElement !== target) target.appendChild(host);
  });
  useEffect(() => () => { host?.remove(); }, [host]);

  const close = useCallback(() => {
    setFull(false);
    if (typeof document !== 'undefined' && document.fullscreenElement !== null && document.fullscreenElement === fullBox.current) void document.exitFullscreen().catch(() => undefined);
    requestAnimationFrame(() => opener.current?.focus());
  }, []);
  useEffect(() => {
    if (!full) return undefined;
    closer.current?.focus();
    /* Also on phones the whole screen (without the browser's bars) — where the browser allows it. */
    const box = fullBox.current;
    let entered = false;
    if (box !== null && document.fullscreenElement === null && typeof box.requestFullscreen === 'function') {
      box.requestFullscreen().then(() => { entered = true; }).catch(() => undefined);
    }
    /* Esc first for this view (before the map or the player hear it). */
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    /* The browser's own exit (Esc, the back gesture) closes this view too. */
    const left = () => { if (entered && document.fullscreenElement !== box) close(); };
    window.addEventListener('keydown', esc, true);
    document.addEventListener('fullscreenchange', left);
    return () => { window.removeEventListener('keydown', esc, true); document.removeEventListener('fullscreenchange', left); };
  }, [full, close]);

  const label = t('cogitaLearn.slide.drawingFull');
  /* In the browser's full screen only that element is shown: the view goes into it. */
  const fullParent = typeof document === 'undefined' ? null : (document.fullscreenElement as HTMLElement | null) ?? document.body;
  return (
    <>
      <div ref={home} className="cg-slide-pair-home" />
      <button ref={opener} type="button" className="cg-slide-full-open" onClick={() => setFull(true)} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={full} data-slide-full="">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
      </button>
      {full && fullParent !== null && createPortal(
        <div ref={fullBox} className="cg-slide-full" role="dialog" aria-modal="true" aria-label={label} data-slide-full-view="">
          <div className="cg-slide-full-head">
            <button ref={closer} type="button" className="wk-btn wk-btn-line cg-slide-full-close" onClick={close} data-slide-full-close="">
              <span aria-hidden="true">×</span> {t('cogitaLearn.slide.drawingClose')}
            </button>
          </div>
          <div ref={fullBody} className="cg-slide-full-body" />
        </div>,
        fullParent
      )}
      {/* 2026-12-21 (A7) — a scene on a slide keeps the teacher's steps; the learner may look at parts (inspector read-only) */}
      {host !== null && createPortal(<Live drawing={drawing} identity={identity} inspectOnly />, host)}
    </>
  );
}

/** Text und Bild nebeneinander (`text` links); ohne brauchbares Bild nur der Text — und ein Hinweis, warum. */
export function WithSlideDrawing(props: SlidePairProps) {
  /* a text lab on a slide opens when its texts are here; any other picture at once */
  return <WithTexts drawing={props.text}>{() => <SlidePair {...props} />}</WithTexts>;
}

interface SlidePairProps {
  readonly text: string | null; readonly identity: string; readonly children: ReactNode; readonly broken: string;
  readonly continued?: boolean; readonly graphic?: string | null; readonly at?: DrawingAt;
}

function SlidePair({ text, identity, children, broken, continued = false, graphic = null, at = 'below' }: SlidePairProps) {
  const drawing = useMemo(() => (text === null ? null : drawingOfText(text)), [text]);
  const [pair, setPair] = useState<HTMLDivElement | null>(null);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [full, setFull] = useState(false);
  useStageFit(pair, drawing !== null && !full);

  if (text === null) return <>{children}</>;
  return (
    <div ref={setPair} className={`cg-slide-pair${continued ? ' is-continued' : ''}${at === 'above' ? ' is-above' : ''}`} data-slide-drawing={drawing === null ? 'broken' : 'ok'}
      data-slide-graphic={graphic ?? ''} data-slide-continued={continued ? '1' : '0'} data-slide-at={at}>
      <div className="cg-slide-pair-grid">
        <div className="cg-slide-pair-text"><NotesSlot.Provider value={slot}>{children}</NotesSlot.Provider></div>
        <figure className="cg-slide-pair-drawing">
          {drawing === null ? <p className="wk-note">{broken}</p> : <FullDrawing drawing={drawing} identity={identity} onFull={setFull} />}
        </figure>
      </div>
      <div ref={setSlot} className="cg-slide-pair-notes" />
    </div>
  );
}
