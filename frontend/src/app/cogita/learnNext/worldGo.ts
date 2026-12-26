/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1) — INTO THE MAP WITH A TASK: `…/swiat?go=<what>:<id>`. What has no lasting address of its own
 * (a tower, a story, a laboratory have one) is said this way: `review` a short round of a region, `path` go on (or begin) this path,
 * `region` show this region. The world opens at once (`WorldScreen.tsx`), does it once and takes it out of the address, so going back or
 * loading the page again never repeats it. A version of the app that does not know it simply shows the map.
 * <code>
 *   withGo · goOf · withoutGo   the address (pure)
 *   takeGo    out of the address BEFORE the map opens: the open map lays its steps over this entry of the history (`chat/backStep.ts`), and × or
 *             Back come back to it — with the task still in it the map would open again and do it again
 *   waitingGo · doneGo   the task taken, until the map can do it
 * </code>
 */

export type WorldGoWhat = 'review' | 'path' | 'region';
export interface WorldGo { readonly what: WorldGoWhat; readonly id: string }

const WHAT: ReadonlySet<string> = new Set(['review', 'path', 'region']);

/** A hash address with a task (`hash` may have a query of its own: it stays). */
export function withGo(hash: string, go: WorldGo): string {
  const bare = withoutGo(hash);
  return `${bare}${bare.includes('?') ? '&' : '?'}go=${go.what}:${encodeURIComponent(go.id)}`;
}

export function goOf(hash: string): WorldGo | null {
  const at = hash.indexOf('?');
  if (at < 0) return null;
  const said = new URLSearchParams(hash.slice(at + 1)).get('go') ?? '';
  const cut = said.indexOf(':');
  const what = said.slice(0, Math.max(0, cut));
  const id = said.slice(cut + 1);
  return WHAT.has(what) && id !== '' ? { what: what as WorldGoWhat, id } : null;
}

/** The address without the task (everything else in it stays, to the letter). */
export function withoutGo(hash: string): string {
  const at = hash.indexOf('?');
  if (at < 0) return hash;
  const left = hash.slice(at + 1).split('&').filter((x) => x !== '' && !x.startsWith('go='));
  return left.length === 0 ? hash.slice(0, at) : `${hash.slice(0, at)}?${left.join('&')}`;
}

let waiting: WorldGo | null = null;

/** The task of this address, taken out of it; without one: the task that waits already. */
export function takeGo(): WorldGo | null {
  if (typeof window === 'undefined') return null;
  const task = goOf(window.location.hash);
  if (task === null) return waiting;
  waiting = task;
  window.history.replaceState(window.history.state, '', withoutGo(window.location.hash));
  return task;
}
export const waitingGo = (): WorldGo | null => waiting;
export const doneGo = (): void => { waiting = null; };
