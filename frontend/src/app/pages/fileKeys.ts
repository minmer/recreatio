/**
 * 2026-12-30 — THE KEYS OF THE FILES OF A PAGE WITH LIMITED ACCESS.
 *
 * A picture is asked for by the browser itself, which can send neither a seat nor a link along. So the service gives a page out together
 * with a key for each of its files (`fileKeys`: the file's id → its key; `Pages/PageFiles.cs`), and the key stands in the address of the
 * file. Files of public pages have none.
 *
 * <code>
 *   fileUrl          the address of a file — `imageUrl` (`slides/slideLook.ts`) and the cards of groups ask here
 *   freshFileUrl     the same for a request that is made now
 *   rememberFileKeys whoever loads an answer with `fileKeys` tells them here, and how to ask for them again
 * </code>
 *
 * <b>A page that stays open.</b> A key is good for 12 to 24 hours. While the tab is looked at, keys that end soon are asked for anew; a
 * picture that failed is asked for once more with the new key, and a link to a document takes the present key when it is clicked.
 *
 * <b>What is on the screen keeps its address.</b> A new key does not load a picture again or start a film from the beginning: an address
 * that was handed out stays until its key has ended, and as long as something shows it, until that fails.
 *
 * <b>The clock of the device may be wrong.</b> A key is made in the window before the last one it names. If the device's clock agrees with
 * that, the end is known exactly; otherwise the key counts as good for twelve hours from the moment it came, which is never too long.
 */

import { API } from '../core/session';
import { forgetOnLeaving } from '../core/leaving';

/** What an answer of the service carries: the file's id → its key; `null`: all of them are public. */
export type FileKeys = Readonly<Record<string, string>> | null | undefined;

interface Held { readonly key: string; readonly ends: number }
interface Source { readonly ids: readonly string[]; readonly ask: () => Promise<FileKeys>; readonly askedAt: number }

const keys = new Map<string, Held>();
/** The key each file's address was handed out with. */
const handedOut = new Map<string, Held>();
/** Where the keys came from, the newest last: the page itself, a card. */
const sources = new Map<string, Source>();
const MOST_SOURCES = 12;

/** As in `PageFiles.Window`: a key names the last window it is good in. */
const WINDOW = 12 * 60 * 60 * 1000;
/** Asked anew when less than this is left. */
const SOON = 3 * 60 * 60 * 1000;
/** The same page is not asked again sooner: after a picture that failed, and because of the time. */
const AFTER_FAILURE = 60 * 1000;
const BY_TIME = 15 * 60 * 1000;

const windowOf = (key: string): number | null => {
  const last = /^(\d{1,12})\./.exec(key);
  return last === null ? null : Number(last[1]);
};

/** When a key that came at this moment ends, by the clock of this device (ms); something else than a key: at once. */
export function endOfKey(key: string, came: number): number {
  const last = windowOf(key);
  if (last === null) return 0;
  const clockAgrees = Math.floor(came / WINDOW) === last - 1;
  return clockAgrees ? (last + 1) * WINDOW : came + WINDOW;
}

const addressOf = (id: string, held: Held | undefined): string =>
  `${API}/page-image/${encodeURIComponent(id)}${held === undefined ? '' : `?k=${encodeURIComponent(held.key)}`}`;

/** The address of a file at the service with the present key: for a request that is made now. */
export const freshFileUrl = (id: string): string => addressOf(id, keys.get(id.toLowerCase()));

/** The address of a file for something that shows it: the same one as before, as long as it is good or on the screen. */
export function fileUrl(id: string): string {
  const name = id.toLowerCase();
  const held = keys.get(name);
  if (held === undefined) return addressOf(id, undefined);
  const before = handedOut.get(name);
  if (before !== undefined && before.key !== held.key) {
    /* Of the same time but another one: made for another reader or place, so the old one may be over. */
    const stays = windowOf(before.key) !== windowOf(held.key) && before.ends > Date.now();
    if (stays || onScreen(addressOf(id, before))) return addressOf(id, before);
  }
  handedOut.set(name, held);
  return addressOf(id, held);
}

/** Does something show this address, and did it load? */
function onScreen(url: string): boolean {
  if (typeof document === 'undefined') return false;
  return [...document.querySelectorAll<HTMLImageElement | HTMLMediaElement>('img, video, audio')].some((one) => one.getAttribute('src') === url
    && (one instanceof HTMLMediaElement ? one.error === null : !one.complete || one.naturalWidth > 0));
}

/** The id of the file an address of the service leads to — `null`: some other address. */
export function fileIdOf(url: string): string | null {
  if (!url.startsWith(API) && !url.startsWith('/')) return null;
  return /\/page-image\/([0-9a-f-]{36})(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? null;
}

export function rememberFileKeys(given: FileKeys, again?: { readonly name: string; readonly ask: () => Promise<FileKeys> }, now = Date.now()): void {
  if (again !== undefined) sources.delete(again.name);
  if (given === null || given === undefined) return;
  const ids: string[] = [];
  for (const [id, key] of Object.entries(given)) {
    const name = id.toLowerCase();
    /* The same key again says nothing new about its end. */
    if (keys.get(name)?.key !== key) keys.set(name, { key, ends: endOfKey(key, now) });
    ids.push(name);
  }
  if (again === undefined || ids.length === 0) return;
  sources.set(again.name, { ids, ask: again.ask, askedAt: now });
  while (sources.size > MOST_SOURCES) sources.delete(sources.keys().next().value!);
  watch();
}

let renewing: Promise<void> | null = null;

/** Ask anew where keys end soon — `only`: where this file's key came from, whatever is left of it (it failed). */
export async function renewFileKeys(now = Date.now(), only: string | null = null): Promise<void> {
  /* Something is being asked already: wait for it, then see what is still missing. */
  if (renewing !== null) { await renewing; if (only === null) return; }
  const due = [...sources].filter(([, one]) => (only !== null
    ? one.ids.includes(only) && Math.abs(now - one.askedAt) >= AFTER_FAILURE
    : one.ids.some((id) => (keys.get(id)?.ends ?? 0) - now < SOON) && Math.abs(now - one.askedAt) >= BY_TIME));
  if (due.length === 0) return;
  const run = async (): Promise<void> => {
    for (const [name, one] of due) {
      const asked: Source = { ...one, askedAt: now };
      if (sources.get(name) !== one) continue;
      sources.set(name, asked);
      const given = await one.ask().catch(() => undefined);
      /* Signed out meanwhile, or the page was loaded again: what came back is nobody's any more. */
      if (given !== undefined && sources.get(name) === asked) rememberFileKeys(given, { name, ask: one.ask }, now);
    }
  };
  renewing = run().finally(() => { renewing = null; });
  return renewing;
}

/* -- In the tab ---------------------------------------------------------------------------------------------------- */

let watching = false;

function watch(): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  const look = (): void => { if (document.visibilityState === 'visible') void renewFileKeys(); };
  document.addEventListener('visibilitychange', look);
  window.setInterval(look, 15 * 60 * 1000);

  const tried = new WeakMap<Element, number>();
  document.addEventListener('error', (e) => {
    const at = e.target;
    if (!(at instanceof HTMLImageElement || at instanceof HTMLMediaElement) || Date.now() - (tried.get(at) ?? 0) < AFTER_FAILURE) return;
    const was = at.getAttribute('src') ?? '';
    const id = fileIdOf(was);
    if (id === null || !keys.has(id)) return;
    tried.set(at, Date.now());
    void renewFileKeys(Date.now(), id).then(() => {
      if (at.getAttribute('src') !== was || freshFileUrl(id) === was) return;
      handedOut.delete(id);
      at.setAttribute('src', fileUrl(id));
    });
  }, true);

  const refresh = (e: Event): void => {
    const link = e.target instanceof Element ? e.target.closest('a[href*="/page-image/"]') : null;
    const id = link === null ? null : fileIdOf(link.getAttribute('href') ?? '');
    if (link !== null && id !== null && keys.has(id)) link.setAttribute('href', freshFileUrl(id));
  };
  document.addEventListener('click', refresh, true);
  document.addEventListener('auxclick', refresh, true);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  keys.clear();
  handedOut.clear();
  sources.clear();
});
