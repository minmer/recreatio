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
 * 2026-12-26 — WHAT A CLASS IS SHOWN LIES OVER A WHOLE PAGE (`liftApp`): a lesson or a contest is drawn in the page (`#root`), and a pupil's
 * open map (a whole page) hid it. While it is shown, the app is seen again and the stage stands behind it:
 * <code>
 *   'over'   it covers everything: the stage steps under it (components.css, `html.wk-app-over`) — but not a place opened from inside it.
 *            When it ends, the focus goes back to where it was in the page under it
 *   'call'   it only waits as a line at the foot: that line stands over the stage (`html.wk-app-call`)
 * </code>
 *
 * Mehrere zugleich (eine Bühne, darin ein Fenster) zählen: erst die letzte gibt die App frei. Ohne DOM (Prüfungen in Node) nichts.
 */

import { useEffect } from 'react';

/** Die Klasse am Dokument, solange eine ganze Seite steht. */
export const FULL_PAGE_CLASS = 'wk-fullpage-open';

let holders = 0;
const lifts: { over: number; call: number } = { over: 0, call: 0 };
/** Where the focus was when what the class is shown came over the page. */
let under: HTMLElement | null = null;
let held: { readonly el: HTMLElement; readonly inert: boolean; readonly hidden: string | null; readonly focus: HTMLElement | null } | null = null;

/** Die App hinter einer ganzen Seite: der Knoten, in den `mount.tsx` zeichnet. */
function appRoot(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('root');
}

/** Wie viele ganze Seiten gerade stehen (für Prüfungen). */
export function fullPagesOpen(): number {
  return holders;
}

/** The app behind the whole page: out of reach — unless something for the class is shown in it. */
function rest(): void {
  if (held === null) return;
  if (lifts.over + lifts.call > 0) { wake(held); return; }
  held.el.setAttribute('inert', '');
  held.el.setAttribute('aria-hidden', 'true');
}

function wake(was: NonNullable<typeof held>): void {
  if (!was.inert) was.el.removeAttribute('inert');
  if (was.hidden === null) was.el.removeAttribute('aria-hidden');
  else was.el.setAttribute('aria-hidden', was.hidden);
}

/** What the class is shown now, in the page, over any whole page (see above). Gives back what ends it (once). */
export function liftApp(how: 'over' | 'call'): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const say = () => { document.documentElement.classList.toggle(`wk-app-${how}`, lifts[how] > 0); rest(); };
  if (how === 'over' && lifts.over === 0) under = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  lifts[how] += 1;
  say();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    lifts[how] = Math.max(0, lifts[how] - 1);
    say();
    if (how !== 'over' || lifts.over > 0) return;
    const to = under;
    under = null;
    /* After this drawing: only then is the view of the class gone, and with it a focus that was in it. */
    window.setTimeout(() => {
      const at = document.activeElement;
      if (to !== null && to.isConnected && lifts.over === 0 && (at === null || at === document.body)) to.focus({ preventScroll: true });
    }, 0);
  };
}

/** Eine ganze Seite steht: die App dahinter tritt zurück. Gibt zurück, was sie wieder freigibt (einmal). */
export function holdFullPage(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  holders += 1;
  if (holders === 1) {
    const el = appRoot();
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (el !== null) held = { el, inert: el.hasAttribute('inert'), hidden: el.getAttribute('aria-hidden'), focus: active };
    document.documentElement.classList.add(FULL_PAGE_CLASS);
    rest();
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holders = Math.max(0, holders - 1);
    if (holders > 0) return;
    document.documentElement.classList.remove(FULL_PAGE_CLASS);
    const was = held;
    if (was === null) return;
    wake(was);
    held = null;
    if (was.focus !== null && was.focus.isConnected && was.el.contains(was.focus)) was.focus.focus({ preventScroll: true });
  };
}

/** Solange `on`, steht eine ganze Seite (siehe oben). */
export function useFullPage(on: boolean): void {
  useEffect(() => (on ? holdFullPage() : undefined), [on]);
}
