/**
 * 2026-12-19 (owner, evening) — "THE TOUR APPEARS EVERY TIME": the memory that the map tour was seen, once per world per device.
 *
 * Cause: the mark was written only to localStorage and a failed write was swallowed ("no storage: every time"). The app's
 * localStorage is crowded (landscape states, region memories, learner copies), so `setItem` can throw QuotaExceededError — and
 * then the tour started again on every visit. Now the mark is kept in three places, and any one of them is enough:
 * <code>
 *   memory    this page load (also when nothing else works)
 *   storage   localStorage `cg-wm-tour:<scope>` = '1'
 *   cookie    `cgwt_<hash of scope>=1`, five years (small, separate quota)
 * </code>
 * Pure over the given storage / cookie jar (`app-wm-tour-check` runs it with a throwing storage).
 */

export const TOUR_SEEN_PREFIX = 'cg-wm-tour:';

export interface SeenStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }
export interface CookieJar { get(): string; set(c: string): void }

const hash = (s: string): string => { let h = 2166136261; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const tourCookieName = (scope: string, prefix: string = TOUR_SEEN_PREFIX): string => `${prefix === TOUR_SEEN_PREFIX ? 'cgwt' : 'cgwa'}_${hash(scope)}`;

/** 2026-12-22 — the same memory for the arrow to the house (`tourArrow.ts`), under another prefix. */
export function tourSeenStore(storage: () => SeenStorage | null, jar: () => CookieJar | null, prefix: string = TOUR_SEEN_PREFIX) {
  const mem = new Set<string>();
  const cookieHas = (scope: string): boolean => {
    try { const c = jar(); return c !== null && c.get().split(';').some((x) => x.trim() === `${tourCookieName(scope, prefix)}=1`); } catch { return false; }
  };
  return {
    seen(scope: string): boolean {
      if (mem.has(scope) || cookieHas(scope)) return true;
      try { const s = storage(); return s !== null && s.getItem(prefix + scope) === '1'; } catch { return false; }
    },
    keep(scope: string): void {
      mem.add(scope);
      try { const s = storage(); if (s !== null) s.setItem(prefix + scope, '1'); } catch { /* full or blocked: the cookie below */ }
      try { const c = jar(); if (c !== null) c.set(`${tourCookieName(scope, prefix)}=1; max-age=${5 * 365 * 86400}; path=/; SameSite=Lax`); } catch { /* the memory still holds */ }
    }
  };
}

const browser = tourSeenStore(
  () => (typeof localStorage === 'undefined' ? null : localStorage),
  () => (typeof document === 'undefined' ? null : { get: () => document.cookie, set: (c: string) => { document.cookie = c; } })
);
export const tourSeen = (scope: string): boolean => browser.seen(scope);
export const keepTourSeen = (scope: string): void => browser.keep(scope);
