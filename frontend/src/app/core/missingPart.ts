/**
 * 2026-12-29 — A PART OF THE APP THAT COULD NOT BE FETCHED. Views come when they are opened; a part is missing when the network was gone
 * for a moment, or when a new version was put online while the window stood open (its files have other names). The browser keeps such a
 * failure, so "try again" inside the page never helps: loading the page does, and it brings the new version at once.
 *
 * 2027-01-02 — Words that did not come (`locales/index.ts`) are such a part too. A refusal for a moment (too many requests, the server busy, no
 * network) is tried again (`fetchPatiently`). The page is never loaded anew by itself while files are chosen or an import runs (`keepPage`).
 */

/** What Chrome, Firefox, Safari and the build's own loader say. */
const SAID = /dynamically imported module|importing a module script failed|unable to preload css|expected a javascript(-or-wasm)? module script|^words \w\w \w+: /i;

export const isMissingPart = (error: unknown): boolean => SAID.test(error instanceof Error ? error.message : String(error));

/** Who needs this page to stay as it is: chosen files and a running import are gone with it. */
const keepers = new Set<object>();
export function keepPage(): () => void {
  const one = {};
  keepers.add(one);
  return () => { keepers.delete(one); };
}

const pause = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
/** Too many requests, or the server is busy or away: it may say yes in a moment. */
const LATER: ReadonlySet<number> = new Set([429, 502, 503, 504]);
const WAITS = [500, 1500, 4000, 10_000] as const;
/** A server that wants a longer break than this (ms) is not waited for. */
const LONGEST = 60_000;
/** What the server asks for in `Retry-After`: seconds or a time; ms, or null. */
function askedPause(said: string | null): number | null {
  if (said === null || said.trim() === '') return null;
  const n = Number(said), ms = Number.isFinite(n) ? n * 1000 : Date.parse(said) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : null;
}
/** A file of the app: a refusal for a moment gets a few more tries, each after a longer pause. Any other answer comes back as it is. */
export async function fetchPatiently(url: string, init?: RequestInit): Promise<Response> {
  for (let n = 0; ; n += 1) {
    let wait = WAITS[n] as number | undefined;
    try {
      const got = await fetch(url, init);
      if (!LATER.has(got.status) || wait === undefined) return got;
      wait = Math.max(wait, askedPause(got.headers.get('Retry-After')) ?? 0);
      if (wait > LONGEST) return got;
    } catch (e) {
      if (wait === undefined) throw e;
    }
    /* Not all files at the same moment again. */
    await pause(wait * (1 + Math.random() * 0.2));
  }
}

const SLOT = 'recreatio.partReload';
/** Loaded anew by itself at most once in this time; after that the person decides. */
const REST = 5 * 60_000;

/** May the page be loaded anew by itself now? Says yes once, then keeps quiet for a while; never without a network. */
export function mayReloadForPart(now = Date.now(), store: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage, online = navigator.onLine): boolean {
  if (!online || keepers.size > 0) return false;
  try {
    const last = Number(store.getItem(SLOT) ?? 0);
    if (now - last < REST) return false;
    store.setItem(SLOT, String(now));
    return true;
  } catch { return false; }
}

/** Fetch a part; a short gap in the network gets one more try. */
export const fetchPart = <M,>(load: () => Promise<M>, wait = 700): Promise<M> =>
  load().catch(async (error: unknown) => {
    /* Words have had their tries already. */
    if (!isMissingPart(error) || /preload css|^(Error: )?words /i.test(String(error))) throw error;
    await pause(wait);
    /* The browser does not say why: a file that is gone is not asked for again, a busy server is waited for. */
    const url = /https?:\/\/\S+\.js\b/.exec(String(error))?.[0];
    if (url !== undefined) {
      const there = await fetchPatiently(url).catch(() => null);
      if (there === null || !there.ok) throw error;
    }
    return load();
  });
