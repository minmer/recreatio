/**
 * DIE HÜLLE — was nur in der Android-App geschieht, und zwar BEVOR die Seite
 * startet. Im Browser wird diese Datei gar nicht geladen (`main.tsx`).
 *
 * <code>
 *   Start ohne Adresse      → der Arbeitsplatz (#/workspace), nicht die Startseite
 *   Link auf recreatio.pl   → in der App geöffnet, beim Start wie im Lauf
 *   Zurück-Taste            → erst schliessen, was offen ist, dann zurück,
 *                             zuletzt die App in den Hintergrund (nicht beenden:
 *                             der Schlüssel im Speicher bliebe sonst nicht)
 *   <a download> mit blob:  → der Dokumentenwähler (eine WebView lädt nichts herunter)
 *   Hell ↔ Dunkel           → die Symbole der Statusleiste wechseln mit
 * </code>
 */

import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';

import { saveBlob } from './app/core/platform';
import { t } from './app/core/i18n';
import { isDark, onTheme } from './app/core/theme';

const HOME = '#/workspace';
/** Wohin das Symbol „SMS" der Ausgabe sms führt (Edition.adjust, 2026-10-26). */
const SMS_ENTRY = '#/workspace/sms';
const OWN_HOSTS = new Set(['recreatio.pl', 'www.recreatio.pl']);

/**
 * Welcher Startlink schon verarbeitet ist. Die App liefert ihn bei JEDEM
 * Neuladen der Seite wieder. Ohne diese Marke spränge die Seite dann jedes Mal
 * zurück an den Anfang.
 */
const LAUNCH_SLOT = 'recreatio:shell:launch';

const inSms = (hash: string): boolean => hash === SMS_ENTRY || hash.startsWith(`${SMS_ENTRY}/`) || hash.startsWith(`${SMS_ENTRY}?`);

/** Was hinter einem der eigenen Links steht — oder `null`, wenn er nicht uns gehört. */
function ownLink(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && OWN_HOSTS.has(parsed.hostname.toLowerCase()) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Einen eigenen Link hier öffnen.
 *
 * Eine blosse Raute wechselt ohne Neuladen (der Schlüssel im Speicher bleibt);
 * ein anderer Pfad (etwa /usun-konto/) lädt die Seite von hier neu — die
 * App liefert sie aus sich selbst, nicht aus dem Netz.
 *
 * 2026-12-30 — with its file name: an address that ends in a folder the app answers with its own start page (Capacitor's
 * `html5mode`), so `/regulamin/` showed the workspace. `staticPage` puts it right where a page links to another one.
 */
const STATIC = /^\/(prywatnosc|regulamin|ochrona-dzieci|usun-konto)\/?$/;
const withFile = (path: string): string => path.replace(STATIC, '/$1/index.html');

function openHere(link: URL, starting: boolean): void {
  const rootPath = link.pathname === '/' || link.pathname === '' || link.pathname === '/index.html';

  if (!rootPath) {
    const path = withFile(link.pathname);
    if (window.location.pathname !== path || window.location.hash !== link.hash) {
      window.location.replace(`${path}${link.search}${link.hash}`);
    }
    return;
  }

  const hash = link.hash === '' || link.hash === '#' ? HOME : link.hash;
  if (starting) window.history.replaceState(null, '', `/${hash}`);
  else window.location.hash = hash;
}

/** Ist etwas offen, das Esc schliesst? Dann schliesst die Zurück-Taste zuerst das. */
const OPEN_OVERLAY = [
  '.wk-modal-back',
  '.wk-full',
  '.wk-sitemenu-link[aria-expanded="true"]',
  '.wk-sitemenu-sub[aria-expanded="true"]',
  '.wk-crumb-more[aria-expanded="true"]'
].join(', ');

/**
 * Die Zurück-Taste.
 *
 * <b>`canGoBack` allein genügt nicht.</b> Chromium überspringt beim Zurück
 * Einträge, die ohne Fingertipp entstanden sind (die Seite wechselt nach dem
 * Speichern selbst die Adresse) — `canGoBack` sagt dann „nein", obwohl es ein
 * Zurück gibt. Deshalb wird es versucht: bewegt sich innerhalb eines Moments
 * nichts, gab es kein Zurück, und die App geht in den Hintergrund.
 */
function onBack({ canGoBack }: { canGoBack: boolean }): void {
  if (document.querySelector(OPEN_OVERLAY) !== null) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return;
  }

  if (canGoBack) {
    window.history.back();
    return;
  }

  const before = window.location.href;
  let moved = false;
  const onMove = () => { moved = true; };
  const events = ['popstate', 'hashchange', 'pagehide'] as const;
  events.forEach((name) => window.addEventListener(name, onMove));

  window.history.back();

  window.setTimeout(() => {
    events.forEach((name) => window.removeEventListener(name, onMove));
    if (!moved && window.location.href === before) void App.minimizeApp();
  }, 300);
}

/**
 * Ein Klick auf einen Download-Link, der auf etwas im Speicher der Seite zeigt.
 * Abgefangen in der Einfangphase, bevor die WebView ihn als Navigation nimmt.
 */
function onDownload(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  const link = target?.closest('a[download]');
  if (!(link instanceof HTMLAnchorElement)) return;
  if (!link.href.startsWith('blob:') && !link.href.startsWith('data:')) return;

  event.preventDefault();
  const name = link.getAttribute('download') || t('app.shell.file');

  void fetch(link.href)
    .then((response) => response.blob())
    .then((blob) => saveBlob(blob, name))
    .catch(() => { window.alert(t('app.shell.saveFailed')); });
}

/** The start page came for the address of a static page: on to the page itself. */
function staticPage(): boolean {
  if (!STATIC.test(window.location.pathname)) return false;
  window.location.replace(`${withFile(window.location.pathname)}${window.location.hash}`);
  return true;
}

export async function startShell(): Promise<void> {
  if (staticPage()) { await new Promise(() => undefined); return; }
  /* Die App erkennt sich an dieser Klasse (app.css: was in der App anders aussieht). */
  document.documentElement.classList.add('is-app');

  let launched: string | null = null;
  try {
    launched = (await App.getLaunchUrl())?.url ?? null;
  } catch { /* ohne Startlink eben die Startseite */ }

  let handled: string | null = null;
  try { handled = sessionStorage.getItem(LAUNCH_SLOT); } catch { /* dann gilt er als neu */ }

  const link = launched !== null && launched !== handled ? ownLink(launched) : null;
  if (link !== null) {
    try { sessionStorage.setItem(LAUNCH_SLOT, launched!); } catch { /* höchstens einmal zu oft */ }
    openHere(link, true);
  } else {
    const hash = window.location.hash;
    if (window.location.pathname === '/' && (hash === '' || hash === '#' || hash === '#/')) {
      window.history.replaceState(null, '', `/${HOME}`);
    }
  }

  await App.addListener('appUrlOpen', ({ url }) => {
    const own = ownLink(url);
    if (own === null) return;
    /* Das Symbol „SMS", während die App schon in den SMS steht: bleiben, wo man war (im Gespräch, im Archiv). */
    if (own.hash === SMS_ENTRY && inSms(window.location.hash)) return;
    openHere(own, false);
  });

  await App.addListener('backButton', onBack);

  document.addEventListener('click', onDownload, true);

  /*
   * Die Symbole der Statusleiste folgen der Seite nicht von selbst: SystemBars
   * legt „DEFAULT" beim Start nach dem Gerät fest und bleibt dabei — dunkle Uhr
   * auf dunklem Grund. 2026-11-06: hell/dunkel ist wählbar (Konto → Wygląd) und
   * eine Seite kann es festlegen — also nach dem, was gerade gilt (`core/theme.ts`;
   * `Dark` = helle Symbole auf dunklem Grund).
   */
  let barsDark: boolean | null = null;
  const bars = () => {
    const dark = isDark();
    if (dark === barsDark) return;
    barsDark = dark;
    void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);
  };
  bars();
  onTheme(bars);
}
