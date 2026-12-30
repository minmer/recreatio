/**
 * Etwas ÜBER der Seite — ein Dialog (`Modal`) oder ein Baustein im ganzen
 * Fenster (`Fullscreen`).
 *
 * <b>Beide gehen an den Rand des Dokuments</b> (ein Portal in `<body>`), nicht
 * dorthin, wo sie aufgerufen werden: eine Kachel mit eigener Breitenabfrage
 * (`container`) ist für alles Feste in ihr der Rahmen — ein Dialog darin säße
 * in der Kachel statt über der Seite.
 *
 * <b>Zu schliessen auf jede Art, die man erwartet</b>: das ×, die Taste Esc,
 * ein Klick daneben (beim Dialog) — und der Pfeil zurück oben links im
 * Vollbild, wo man ihn auf dem Telefon mit dem Daumen trifft. Solange etwas
 * offen ist, rollt die Seite darunter nicht mit.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../core/i18n';
import { InFullFrame } from './stage/inStage';
import { useStagePlace } from './stage/usePlace';

/**
 * Ein eigener Wirt am Ende von `<body>` — ausserhalb der App (`#root`), die hinter einer ganzen Seite zurücktritt (`fullPage.ts`).
 * Wirte liegen übereinander in der Reihenfolge, in der sie kommen: was aus einer ganzen Seite geöffnet wird, liegt über ihr.
 * `top`: über allen (die Meldungen, `dialogs.tsx`), auch über später geöffneten.
 */
export function usePortal(top = false): HTMLElement | null {
  const [host] = useState<HTMLElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const made = document.createElement('div');
    made.className = top ? 'wk-root wk-portal is-top' : 'wk-root wk-portal';
    return made;
  });

  useEffect(() => {
    if (host === null) return undefined;
    document.body.appendChild(host);
    return () => { host.remove(); };
  }, [host]);

  return host;
}

/* What lies open, the topmost last: Esc closes only that one. */
const openOnes: object[] = [];

/** Esc schliesst, die Seite darunter steht still, und der Fokus kommt zurück, wo er war. */
function useOverlay(onClose: () => void, box: React.RefObject<HTMLElement | null>) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const me = {};
    openOnes.push(me);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && openOnes[openOnes.length - 1] === me) { e.stopImmediatePropagation(); close.current(); } };
    document.addEventListener('keydown', onKey);

    /* Das erste Feld bekommt den Fokus — sonst tippt man ins Leere. Links zählen mit (2026-12-29): in einer Liste von Links stand der Fokus sonst auf dem letzten Knopf („Abmelden“). */
    const first = box.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, a[href], button:not(.wk-modal-x)');
    first?.focus();

    return () => {
      openOnes.splice(openOnes.indexOf(me), 1);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [box]);
}

export function Modal({ title, onClose, children, wide = false }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const t = useT();
  const host = usePortal();
  const box = useRef<HTMLDivElement | null>(null);
  const id = useId();
  useOverlay(onClose, box);

  if (host === null) return null;

  /*
   * 2026-12-24 (MOTION-ORDER M3) — a window in the middle only fades in; it grows out of nothing (`.mo-fade`, ui/moves.css). The class
   * stands on the dimming and on the window: it replaces their own older entrances (a rise of 6 px, times outside ui/moves.css).
   */
  return createPortal(
    <div className="wk-modal-back mo-fade" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`wk-modal mo-fade${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="wk-modal-head">
          <h2 id={id} className="wk-h2">{title}</h2>
          <button type="button" className="wk-modal-x" aria-label={t('common.close')} onClick={onClose}>×</button>
        </div>
        <div className="wk-modal-body">{children}</div>
      </div>
    </div>,
    host
  );
}

/**
 * EIN BAUSTEIN IM GANZEN FENSTER. Die Seite bleibt, wo sie war; zurück geht es mit ‹, Esc oder „zurück" des Browsers.
 *
 * 2026-12-22 (WORKBENCH-ORDER.md C.2/C.3, W1) — ein Ort der EINEN Bühne (`ui/stage/`): ihr Kopf (‹ und der Name), ihr Zurück; kein
 * eigener Kopf, kein eigenes ×. Der Inhalt ist ein Portal in den Körper des Ortes (der Baustein bleibt in seinem eigenen Baum).
 */
export function Fullscreen({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [address] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash));
  const entry = useStagePlace({ kind: 'part', name: title, address, inside: null, look: 'page', onLeave: () => closeRef.current() });
  if (entry === null || entry.body === null) return null;
  return createPortal(<InFullFrame.Provider value>{children}</InFullFrame.Provider>, entry.body);
}
