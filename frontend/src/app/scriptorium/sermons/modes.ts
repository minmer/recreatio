/** DIE ANSICHTEN DES REITERS „KAZANIA" UND IHRE ADRESSEN (2026-12-20) — `#/workspace/scriptorium/<id>/kazania/<ansicht>[/<gewähltes>]`. */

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
