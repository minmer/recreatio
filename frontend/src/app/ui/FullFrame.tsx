/**
 * 2026-12-13 — EIN TEIL DER SEITE IM GANZEN FENSTER, OHNE NEU ANZUFANGEN (Eigentümer: „Karten der Arbeit und Geschichten
 * im Vollbild"). Derselbe Inhalt bleibt stehen: seine Knoten wandern nur aus dem Platz auf der Seite in das Fenster darüber und
 * zurück. Ein Hörspiel spielt weiter, eine halb gelöste Aufgabe bleibt halb gelöst.
 *
 * 2026-12-22 (WORKBENCH-ORDER.md C.2/C.3, W1) — DAS FENSTER IST EIN ORT DER EINEN BÜHNE (`ui/stage/`): kein eigener Kopf, kein eigenes
 * Zurück mehr. Der Knoten des Inhalts wandert in den Körper des Ortes; der Kopf der Bühne trägt ‹, den Namen und darunter, wo der Ort
 * liegt; ‹, Esc und „zurück" des Browsers sind derselbe Schritt; der Knopf für den ganzen Bildschirm des Browsers steht im Kopf der Bühne.
 * <code>
 *   aus      der Inhalt steht an seinem Platz, darüber ein Knopf „Pełny ekran" (nur mit `button`) — das „Wejdź" eines Ortes auf einer Seite
 *   offen    ein Ort der Bühne (wächst aus dem Platz, schrumpft beim Verlassen dorthin zurück)
 * </code>
 *
 * Steht ein FullFrame schon IN einem Ort (das Modul „Wybór nauki", der Spieler in der Welt, die Leinwand der Zajęcia), zeichnet der innere
 * nur seinen Inhalt (`InFullFrame`). Ohne DOM (Prüfungen in Node) steht der Inhalt einfach an seinem Platz.
 */

import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../core/i18n';
import { Icon } from './icons';
import { InFullFrame } from './stage/inStage';
import type { PlaceKind } from './stage/placeTypes';
import { worldPlaceOf } from './stage/stageModel';
import { stepNow } from './stage/stageStore';
import { useStagePlace } from './stage/usePlace';

export { InFullFrame };

export type FullMode = 'page' | 'screen';

export interface FullFrameProps {
  readonly title: string;
  readonly children: ReactNode;
  /** Gleich im ganzen Fenster beginnen (das Modul „Wybór nauki", ein Ort über seine eigene Adresse). */
  readonly startOpen?: boolean;
  /** Das Fenster wurde verlassen (‹, Esc, zurück) — wer es mit `startOpen` öffnete, schliesst es damit. */
  readonly onExit?: () => void;
  /** Der Knopf „Pełny ekran" über dem Inhalt, solange er auf der Seite steht. */
  readonly button?: boolean;
  /** Früher: was „‹" sagte. Die Bühne sagt jetzt selbst, wohin ‹ führt (der Ort darum). */
  readonly backLabel?: string;
  /** Für Prüfungen und Styles: welcher Inhalt (`data-fullframe`). */
  readonly what?: string;
  /** 2026-12-22 — welche Art Ort (sonst aus `what`), seine bleibende Adresse, wo er liegt (Adresse und Name, wenn er allein geöffnet ist). */
  readonly kind?: PlaceKind;
  readonly address?: string;
  readonly inside?: string | null;
  readonly insideName?: string | null;
}

const KIND_OF: Readonly<Record<string, PlaceKind>> = { episode: 'story', worksheet: 'worksheet', play: 'question', 'play-group': 'question', lesson: 'lesson', contest: 'contest' };
/** What a tab of the Nauka shows by its own address — opened so, it is full screen at once, and ‹ leads to where it lies in the world (W16/W17). */
const ROUTED: ReadonlySet<string> = new Set(['episode', 'worksheet', 'lesson']);

export function FullFrame(props: FullFrameProps) {
  const inside = useContext(InFullFrame);
  if (inside) return <>{props.children}</>;
  return <Frame {...props} />;
}

const hashNow = (): string => (typeof window === 'undefined' ? '' : window.location.hash);

function Frame({ title, children, startOpen = false, onExit, button = false, what, kind, address, inside = null, insideName = null }: FullFrameProps) {
  const t = useT();
  /* Opened by its own address (`#/…/arkusze/<id>`): the place at once; going out leads into the world, to where it lies. */
  const [routed] = useState(() => (ROUTED.has(what ?? '') ? worldPlaceOf(hashNow()) : null));
  const [own] = useState(hashNow);
  /* 2026-12-26 — left because a link inside it leads elsewhere (the card "next" at its end, "Print"): that address stays. */
  const linked = (): boolean => { const now = hashNow(); return worldPlaceOf(now) !== routed || (now !== own && stepNow() === undefined); };
  const [open, setOpen] = useState(startOpen || routed !== null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  /* Der Inhalt hängt an einem eigenen Knoten, der zwischen Platz und Ort wandert — React zeichnet ihn nie neu. */
  const [host] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const made = document.createElement('div');
    made.className = 'wk-fullframe-host';
    return made;
  });
  const slot = useRef<HTMLDivElement | null>(null);
  const entry = useStagePlace(open ? {
    kind: kind ?? KIND_OF[what ?? ''] ?? 'worksheet', name: title, address: address ?? hashNow(), inside: inside ?? routed, insideName,
    look: 'page', cls: 'wk-fullframe', bodyCls: 'wk-fullframe-body',
    onLeave: () => { setOpen(false); if (routed === null) exitRef.current?.(); else if (!linked()) window.location.hash = routed.slice(1); }
  } : null, slot.current);

  useLayoutEffect(() => {
    if (host === null) return;
    const target = open && entry?.body != null ? entry.body : slot.current;
    if (target !== null && host.parentNode !== target) target.appendChild(host);
  });
  /* Geht der Inhalt fort (eine andere Ansicht), nimmt er seinen Knoten mit. */
  useLayoutEffect(() => () => { host?.remove(); }, [host]);

  return (
    <>
      {!open && button && (
        <div className="wk-fullframe-bar" data-fullframe-inline={what ?? ''}>
          <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => setOpen(true)} title={t('ui.fullFrame.openSays')} data-fullframe-open={what ?? ''}>
            <Icon name="fit" />{t('ui.fullFrame.open')}
          </button>
        </div>
      )}
      <div ref={slot} className="wk-fullframe-slot" data-fullframe={what ?? ''} data-fullframe-mode={open ? 'page' : 'off'}>
        {host === null ? children : null}
      </div>
      {host !== null && createPortal(<InFullFrame.Provider value={open}>{children}</InFullFrame.Provider>, host)}
    </>
  );
}
