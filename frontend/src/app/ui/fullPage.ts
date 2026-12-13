/**
 * 2026-12-13 — EINE GANZE SEITE OHNE DIE APP DAHINTER (Eigentümer: „nach der Wahl nur die Karte, die Opowieść, das Labor — und nichts
 * sonst; die Seitenleiste darf nicht zu sehen sein").
 *
 * Wer eine ganze Seite zeigt (`FullFrame.tsx` im Fenster oder Bildschirm, die Bühne von „Wybór nauki" `cogita/choose/ChooseStage.tsx`),
 * steht in einem Portal am Ende von `<body>` (`usePortal`) — und hält, solange er steht, die App selbst (`#root`: Seitenleiste,
 * Kopfleiste, Leiste des Telefons, die Seite) zurück:
 *
 * <code>
 *   #root      `inert` (kein Fokus, kein Klick, Tab bleibt in der ganzen Seite) und `aria-hidden`; `html.wk-fullpage-open` macht ihn
 *              unsichtbar (`visibility: hidden`, components.css) — kein Stück der App scheint durch, gleich welche Ebene es hätte
 *   darüber    alles, was aus der ganzen Seite heraus geöffnet wird, geht selbst an `<body>` (Dialoge `Modal`, `Fullscreen`, Auswahl,
 *              Bildbetrachter, Rückmeldung, Belohnungen) und liegt damit über ihr; die Meldungen (`toast`) haben einen eigenen Wirt
 *              über allen (`dialogs.tsx`)
 *   zurück     geht die letzte ganze Seite, kommt die App wieder — und der Fokus dorthin, wo er vorher war
 * </code>
 *
 * Mehrere zugleich (eine Bühne, darin ein Fenster) zählen: erst die letzte gibt die App frei. Ohne DOM (Prüfungen in Node) nichts.
 */

import { useEffect } from 'react';

/** Die Klasse am Dokument, solange eine ganze Seite steht. */
export const FULL_PAGE_CLASS = 'wk-fullpage-open';

let holders = 0;
let held: { readonly el: HTMLElement; readonly inert: boolean; readonly hidden: string | null; readonly focus: HTMLElement | null } | null = null;

/** Die App hinter einer ganzen Seite: der Knoten, in den `mount.tsx` zeichnet. */
function appRoot(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('root');
}

/** Wie viele ganze Seiten gerade stehen (für Prüfungen). */
export function fullPagesOpen(): number {
  return holders;
}

/** Eine ganze Seite steht: die App dahinter tritt zurück. Gibt zurück, was sie wieder freigibt (einmal). */
export function holdFullPage(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  holders += 1;
  if (holders === 1) {
    const el = appRoot();
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (el !== null) {
      held = { el, inert: el.hasAttribute('inert'), hidden: el.getAttribute('aria-hidden'), focus: active };
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    }
    document.documentElement.classList.add(FULL_PAGE_CLASS);
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holders = Math.max(0, holders - 1);
    if (holders > 0) return;
    document.documentElement.classList.remove(FULL_PAGE_CLASS);
    const was = held;
    held = null;
    if (was === null) return;
    if (!was.inert) was.el.removeAttribute('inert');
    if (was.hidden === null) was.el.removeAttribute('aria-hidden');
    else was.el.setAttribute('aria-hidden', was.hidden);
    if (was.focus !== null && was.focus.isConnected && was.el.contains(was.focus)) was.focus.focus({ preventScroll: true });
  };
}

/** Solange `on`, steht eine ganze Seite (siehe oben). */
export function useFullPage(on: boolean): void {
  useEffect(() => (on ? holdFullPage() : undefined), [on]);
}
