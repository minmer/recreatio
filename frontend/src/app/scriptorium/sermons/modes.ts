/**
 * DIE ADRESSEN DES REITERS „KAZANIA" (2026-12-20, 2026-12-23) — `#/workspace/scriptorium/<id>/kazania/…`.
 *
 * <code>
 *   kazania                                  the home, on the entry used last on this device (else „droga")
 *   kazania/<droga|kalendarz|cykle|tematy|bloki|szukaj>[/<arg>…]
 *                                            the home's entries; cykle/<project>, bloki/<block>, tematy/<topic>,
 *                                            kalendarz/<yyyy-mm>, szukaj/<words>
 *   kazania/kazanie/<text>[/<view>[/<point>[/<delivery>]]]
 *                                            ONE sermon page; view tafla|transkrypt|artykul|plan, the chosen point (`z5/t3`),
 *                                            the chosen delivery; "-" stands for an empty step before a later one
 *   kazania/watek/<project>/<strand>         one strand of a booklet read through
 *   kazania/sprawdz[/<structure or text>]    the one review queue of what imports proposed
 *   kazania/<zapis|pisanie|opis|porzadek|publikacja>[/<chosen>]
 *                                            the five ways of working (C56), unchanged addresses
 * </code>
 */

import { viewPath } from '../../routes';

export const SERMON_TAB = 'kazania';
export const SERMON_MODES = ['capture', 'write', 'describe', 'organize', 'publish'] as const;
export type SermonMode = (typeof SERMON_MODES)[number];
const SLUGS: Readonly<Record<SermonMode, string>> = { capture: 'zapis', write: 'pisanie', describe: 'opis', organize: 'porzadek', publish: 'publikacja' };
const modeOf = (slug: string | undefined | null): SermonMode | null => SERMON_MODES.find((m) => SLUGS[m] === slug) ?? null;
export const modeOfTrail = (trail: readonly string[]): SermonMode | null => modeOf(trail[0]);

/** Die Adresse einer Ansicht, mit dem gewählten Kazanie (oder der Struktur). */
export const sermonsPath = (libraryId: string, mode: SermonMode, chosen = ''): string => viewPath('scriptorium', libraryId, SERMON_TAB, SLUGS[mode], chosen);

const KEPT = 'recreatio.sermons.mode';
export const keptMode = (): SermonMode | null => { try { return modeOf(window.localStorage.getItem(KEPT)); } catch { return null; } };
export const keepMode = (mode: SermonMode): void => { try { window.localStorage.setItem(KEPT, SLUGS[mode]); } catch { /* ohne Speicher: nur für jetzt */ } };

/* -- 2026-12-23: the home, the sermon page, strands, the review queue ------------------------------------------------------- */

export const HOME_ENTRIES = ['droga', 'kalendarz', 'cykle', 'tematy', 'bloki', 'szukaj'] as const;
export type HomeEntry = (typeof HOME_ENTRIES)[number];
export const isHomeEntry = (word: string | undefined): word is HomeEntry => (HOME_ENTRIES as readonly string[]).includes(word ?? '');

export const SERMON_VIEWS = ['tafla', 'transkrypt', 'artykul', 'plan'] as const;
export type SermonViewKind = (typeof SERMON_VIEWS)[number];
export const isSermonView = (word: string | undefined): word is SermonViewKind => (SERMON_VIEWS as readonly string[]).includes(word ?? '');

const EMPTY = '-';
const step = (v: string | null | undefined): string => (v === null || v === undefined || v === '' ? EMPTY : v);
const unstep = (v: string | undefined): string | null => (v === undefined || v === '' || v === EMPTY ? null : v);
/** Drop trailing empty steps. */
const trim = (steps: readonly string[]): string[] => { const out = [...steps]; while (out.length > 0 && out[out.length - 1] === EMPTY) out.pop(); return out; };

export const homePath = (libraryId: string, entry: HomeEntry, ...arg: readonly string[]): string => viewPath('scriptorium', libraryId, SERMON_TAB, entry, ...arg);
export const structurePath = (libraryId: string, projectId: string): string => homePath(libraryId, 'cykle', projectId);
export const blockPath = (libraryId: string, blockId: string): string => homePath(libraryId, 'bloki', blockId);
export const topicPath = (libraryId: string, topic: string): string => homePath(libraryId, 'tematy', topic);

/** The one sermon page: view, chosen point, chosen delivery — each may be left out. */
export const sermonPath = (libraryId: string, textId: string, view: SermonViewKind | null = null, point: string | null = null, delivery: string | null = null): string =>
  viewPath('scriptorium', libraryId, SERMON_TAB, 'kazanie', textId, ...trim([step(view), step(point), step(delivery)]));

export const strandPath = (libraryId: string, projectId: string, strand: string): string => viewPath('scriptorium', libraryId, SERMON_TAB, 'watek', projectId, strand);
export const reviewPath = (libraryId: string, at = ''): string => viewPath('scriptorium', libraryId, SERMON_TAB, 'sprawdz', at);

export type SermonRoute =
  | { readonly kind: 'mode'; readonly mode: SermonMode; readonly chosen: string }
  | { readonly kind: 'home'; readonly entry: HomeEntry | null; readonly arg: readonly string[] }
  | { readonly kind: 'sermon'; readonly id: string; readonly view: SermonViewKind | null; readonly point: string | null; readonly delivery: string | null }
  | { readonly kind: 'strand'; readonly project: string; readonly strand: string }
  | { readonly kind: 'review'; readonly at: string };

/** The trail after `kazania` → what to show. `home.entry === null`: the entry kept on this device. */
export function readSermonTrail(trail: readonly string[]): SermonRoute {
  const [first, ...rest] = trail;
  const mode = modeOf(first);
  if (mode !== null) return { kind: 'mode', mode, chosen: rest[0] ?? '' };
  if (first === 'kazanie' && rest[0] !== undefined) {
    const view = unstep(rest[1]);
    return { kind: 'sermon', id: rest[0], view: isSermonView(view ?? undefined) ? view as SermonViewKind : null, point: unstep(rest[2]), delivery: unstep(rest[3]) };
  }
  if (first === 'watek' && rest[0] !== undefined) return { kind: 'strand', project: rest[0], strand: rest[1] ?? '' };
  if (first === 'sprawdz') return { kind: 'review', at: rest[0] ?? '' };
  if (isHomeEntry(first)) return { kind: 'home', entry: first, arg: rest };
  return { kind: 'home', entry: null, arg: [] };
}

const KEPT_HOME = 'recreatio.sermons.home';
export const keptHome = (): HomeEntry | null => { try { const v = window.localStorage.getItem(KEPT_HOME) ?? ''; return isHomeEntry(v) ? v : null; } catch { return null; } };
export const keepHome = (entry: HomeEntry): void => { try { window.localStorage.setItem(KEPT_HOME, entry); } catch { /* only for now */ } };
