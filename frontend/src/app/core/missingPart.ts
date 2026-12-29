/**
 * 2026-12-29 — A PART OF THE APP THAT COULD NOT BE FETCHED. Views come when they are opened; a part is missing when the network was gone
 * for a moment, or when a new version was put online while the window stood open (its files have other names). The browser keeps such a
 * failure, so "try again" inside the page never helps: loading the page does, and it brings the new version at once.
 */

/** What Chrome, Firefox, Safari and the build's own loader say. */
const SAID = /dynamically imported module|importing a module script failed|unable to preload css|expected a javascript(-or-wasm)? module script/i;

export const isMissingPart = (error: unknown): boolean => SAID.test(error instanceof Error ? error.message : String(error));

const SLOT = 'recreatio.partReload';
/** Loaded anew by itself at most once in this time; after that the person decides. */
const REST = 5 * 60_000;

/** May the page be loaded anew by itself now? Says yes once, then keeps quiet for a while; never without a network. */
export function mayReloadForPart(now = Date.now(), store: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage, online = navigator.onLine): boolean {
  if (!online) return false;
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
    if (!isMissingPart(error) || /preload css/i.test(String(error))) throw error;
    await new Promise((r) => { setTimeout(r, wait); });
    return load();
  });
