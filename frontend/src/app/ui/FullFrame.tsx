/**
 * 2026-12-13 — EIN TEIL DER SEITE IM GANZEN FENSTER, OHNE NEU ANZUFANGEN (Eigentümer: „Karten der Arbeit und Geschichten
 * im Vollbild"). Anders als `Fullscreen` (`Modal.tsx`), das seinen Inhalt neu zeichnet, bleibt hier derselbe Inhalt
 * stehen: seine Knoten wandern nur aus dem Platz auf der Seite in das Fenster darüber und zurück. Ein Hörspiel spielt
 * weiter, eine halb gelöste Aufgabe bleibt halb gelöst.
 *
 * <code>
 *   aus      der Inhalt steht an seinem Platz, darüber ein Knopf „Pełny ekran" (nur mit `button`)
 *   page     das ganze Fenster des Browsers (fest über der Seite; die Seite darunter rollt nicht; die App dahinter — Seitenleiste,
 *            Kopfleiste, Leiste des Telefons — ist unsichtbar und `inert`, `fullPage.ts`; der Fokus steht auf „‹")
 *   screen   dazu der ganze Bildschirm (Fullscreen-Schnittstelle am Dokument — Dialoge bleiben sichtbar); ohne sie: page
 *   zurück   „‹ Wróć", ×, Esc und „zurück" des Browsers/Telefons (`backStep.ts`): Bildschirm → Fenster → aus
 * </code>
 *
 * Steht ein FullFrame schon IN einem (das Modul „Wybór nauki" öffnet einen Odcinek im Fenster, der Spieler trägt
 * selbst einen), zeichnet der innere nur seinen Inhalt (`InFullFrame`). Ohne DOM (Prüfungen in Node) steht der
 * Inhalt einfach an seinem Platz.
 */

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../core/i18n';
import { useBackStep } from '../chat/backStep';
import { Icon } from './icons';
import { usePortal } from './Modal';
import { holdFullPage } from './fullPage';

/** Liegt schon ein Fenster darum (oder eine eigene Bühne, etwa die Leinwand der Zajęcia)? Dann kein zweites. */
export const InFullFrame = createContext(false);

export type FullMode = 'page' | 'screen';

export interface FullFrameProps {
  readonly title: string;
  readonly children: ReactNode;
  /** Gleich im ganzen Fenster beginnen (das Modul „Wybór nauki"). */
  readonly startOpen?: boolean;
  /** Das Fenster wurde verlassen (‹, ×, Esc, zurück) — wer es mit `startOpen` öffnete, schliesst es damit. */
  readonly onExit?: () => void;
  /** Der Knopf „Pełny ekran" über dem Inhalt, solange er auf der Seite steht. */
  readonly button?: boolean;
  /** Was „‹" oben links sagt (sonst „Wróć"). */
  readonly backLabel?: string;
  /** Für Prüfungen und Styles: welcher Inhalt (`data-fullframe`). */
  readonly what?: string;
}

const canScreen = (): boolean => typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function';

export function FullFrame(props: FullFrameProps) {
  const inside = useContext(InFullFrame);
  if (inside) return <>{props.children}</>;
  return <Frame {...props} />;
}

/** Solange sie steht, nimmt „zurück" des Browsers sie fort (und nur sie). */
function BackStep({ onBack }: { onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

function Frame({ title, children, startOpen = false, onExit, button = false, backLabel, what }: FullFrameProps) {
  const t = useT();
  const id = useId();
  const [mode, setMode] = useState<FullMode | null>(startOpen ? 'page' : null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const askedScreen = useRef(false);
  /* Der Inhalt hängt an einem eigenen Knoten, der zwischen Platz und Fenster wandert — React zeichnet ihn nie neu. */
  const [host] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const made = document.createElement('div');
    made.className = 'wk-fullframe-host';
    return made;
  });
  const slot = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const backBtn = useRef<HTMLButtonElement | null>(null);
  const portal = usePortal();

  useLayoutEffect(() => {
    if (host === null) return;
    const target = mode === null ? slot.current : body.current;
    if (target !== null && host.parentNode !== target) target.appendChild(host);
  });
  /* Geht der Inhalt fort (eine andere Ansicht), bleibt kein Bildschirm im Vollbild zurück. */
  useEffect(() => () => {
    host?.remove();
    if (askedScreen.current && document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined);
  }, [host]);

  const leave = () => {
    askedScreen.current = false;
    if (typeof document !== 'undefined' && document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined);
    setMode(null);
    exitRef.current?.();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  const enter = (m: FullMode) => {
    if (m === 'page' || !canScreen()) {
      askedScreen.current = false;
      if (document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined);
      setMode('page');
      return;
    }
    setMode('screen');
    void document.documentElement.requestFullscreen().then(() => { askedScreen.current = true; }, () => { setMode('page'); });
  };

  /* Der Browser verliess den Bildschirm (Esc): eine Stufe zurück — das Fenster bleibt. */
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => { if (document.fullscreenElement == null && askedScreen.current) { askedScreen.current = false; setMode((m) => (m === 'screen' ? 'page' : m)); } };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  /* Offen: die Seite darunter rollt nicht; Esc (nicht in einem Feld, nicht in einem Dialog, nicht schon genommen) schliesst. */
  useEffect(() => {
    if (mode === null) return undefined;
    const html = document.documentElement;
    html.classList.add('wk-fullframe-locked');
    /* Die App dahinter (Seitenleiste, Kopfleiste, Leiste des Telefons) tritt zurück; der Blick geht auf „‹" (`fullPage.ts`). */
    const release = holdFullPage();
    backBtn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || modeRef.current !== 'page') return;
      const el = e.target instanceof Element ? e.target : null;
      if (el !== null && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]:not(.wk-fullframe)') !== null) return;
      /* Erst, wenn der Inhalt selbst Esc nicht gebraucht hat (eine offene Karte im Spieler schliesst damit). */
      window.setTimeout(() => { if (!e.defaultPrevented && modeRef.current === 'page') leaveRef.current(); }, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => { html.classList.remove('wk-fullframe-locked'); window.removeEventListener('keydown', onKey); release(); };
  }, [mode !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {mode === null && button && (
        <div className="wk-fullframe-bar" data-fullframe-inline={what ?? ''}>
          <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => enter(canScreen() ? 'screen' : 'page')} title={t('ui.fullFrame.openSays')} data-fullframe-open={what ?? ''}>
            <Icon name="fit" />{t('ui.fullFrame.open')}
          </button>
        </div>
      )}
      <div ref={slot} className="wk-fullframe-slot" data-fullframe={what ?? ''} data-fullframe-mode={mode ?? 'off'}>
        {host === null ? children : null}
      </div>
      {host !== null && createPortal(children, host)}
      {mode !== null && portal !== null && createPortal(
        <div className="wk-full wk-fullframe" role="dialog" aria-modal="true" aria-labelledby={id} data-fullframe-open-mode={mode}>
          <BackStep onBack={() => { askedScreen.current = false; if (document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined); setMode(null); exitRef.current?.(); }} />
          <div className="wk-full-head">
            <button ref={backBtn} type="button" className="wk-full-back" title={t('ui.fullFrame.leaveSays')} onClick={leave} data-fullframe-back="">‹ {backLabel ?? t('ui.fullFrame.back')}</button>
            <h2 id={id} className="wk-full-title">{title}</h2>
            {canScreen() && (
              <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => enter(mode === 'screen' ? 'page' : 'screen')}
                title={mode === 'screen' ? t('ui.fullFrame.windowSays') : t('ui.fullFrame.screenSays')} data-fullframe-toggle={mode}>
                <Icon name="fit" /><span className="wk-fullframe-word">{mode === 'screen' ? t('ui.fullFrame.window') : t('ui.fullFrame.screen')}</span>
              </button>
            )}
            <button type="button" className="wk-modal-x" aria-label={t('ui.fullFrame.leaveSays')} onClick={leave}>×</button>
          </div>
          <div ref={body} className="wk-full-body wk-fullframe-body" />
        </div>,
        portal
      )}
    </>
  );
}
