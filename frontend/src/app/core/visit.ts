/**
 * 2026-12-30 — A VISIT: somebody opened a public world of Orbis without an account, a personal link or a place in a class. What they learn lies in
 * this tab only (`sessionStorage`): reloading keeps it, closing the tab ends it, the service never hears of it. Nothing of a visit is ever written
 * into the lasting storage of the browser, so whoever comes next does not find it.
 *
 * Emptied when somebody signs out, and when the question after signing in was answered (`orbis/ui/VisitQuestion.tsx`). It is NOT emptied when
 * another account comes (`core/leaving.ts`): exactly then the question is asked.
 */

const PREFIX = 'recreatio.orbis.visit:';
/** Where the tab lends no storage (or it is full): as long as the page is not reloaded. */
const memory = new Map<string, string>();
const store = (): Storage | null => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

function read(key: string): string | null {
  const had = memory.get(key);
  if (had !== undefined) return had;
  try { return store()?.getItem(PREFIX + key) ?? null; } catch { return null; }
}
function write(key: string, text: string | null): void {
  memory.delete(key);
  try {
    const at = store();
    if (at === null) throw new Error('No storage.');
    if (text === null) at.removeItem(PREFIX + key); else at.setItem(PREFIX + key, text);
  } catch { if (text !== null) memory.set(key, text); }
}
const keys = (prefix: string): string[] => {
  const out = new Set([...memory.keys()].filter((k) => k.startsWith(prefix)));
  try {
    const at = store(), whole = PREFIX + prefix;
    for (let i = 0; at !== null && i < at.length; i += 1) { const key = at.key(i); if (key?.startsWith(whole)) out.add(key.slice(PREFIX.length)); }
  } catch { /* a locked storage: what the memory has */ }
  return [...out];
};

/** What was learned in this visit, under the same keys as the lasting storage of the browser would have (`orbis/store/place.ts`). */
const KEPT = 'kept:';
const parsed = <T>(text: string | null): T | null => { try { return text === null ? null : JSON.parse(text) as T; } catch { return null; } };
export const visitStore = {
  get: <T>(key: string): Promise<T | null> => Promise.resolve(parsed<T>(read(KEPT + key))),
  put: (key: string, value: unknown): Promise<boolean> => { write(KEPT + key, JSON.stringify(value)); return Promise.resolve(true); },
  /** As `idbUpdate`: `undefined` takes the key away. */
  update: (key: string, change: (had: unknown) => unknown): Promise<boolean> => {
    const value = change(parsed<unknown>(read(KEPT + key)));
    write(KEPT + key, value === undefined ? null : JSON.stringify(value));
    return Promise.resolve(true);
  },
  remove: (key: string): Promise<void> => { write(KEPT + key, null); return Promise.resolve(); },
  keys: (prefix = ''): Promise<string[]> => Promise.resolve(keys(KEPT + prefix).map((k) => k.slice(KEPT.length)))
};

/** Small notes of the visit: what was said or chosen in it. */
export const visitNote = (name: string): string | null => read(`note:${name}`);
export const noteVisit = (name: string, value: string | null): void => write(`note:${name}`, value);
export const visitNotes = (prefix: string): string[] => keys(`note:${prefix}`).map((k) => k.slice('note:'.length)); // i18n-ignore

/** Every visit has a sign of its own, so two tabs, or two visits after each other, never look like one learner. */
export const VISIT_SIGN = 'visit-';
export function visitId(): string {
  const had = read('id');
  if (had !== null) return had;
  const made = `${VISIT_SIGN}${crypto.randomUUID()}`;
  write('id', made);
  return made;
}

/** Was anything learned or set in this tab without signing in? Cheap: asked before the question after signing in is loaded at all. */
export const visitThere = (): boolean => keys(KEPT).length > 0;

/** Everything of the visit goes. */
export function endVisit(): void {
  memory.clear();
  try {
    const at = store();
    for (let i = (at?.length ?? 0) - 1; i >= 0; i -= 1) { const key = at!.key(i); if (key?.startsWith(PREFIX)) at!.removeItem(key); }
  } catch { /* a locked storage held nothing */ }
}
