/**
 * 2026-12-26 — WHAT IS WRONG WITH THE PLACE LINKS OF A DOCUMENT (`[[Kock|map:51.6417,22.4417]]`, `placeLink.ts`), in words, for every
 * import (knowledge base, library, page): coordinates nobody can read or that are not on Earth, a link without words. Whether a named
 * entry exists and has coordinates only its own import knows (`cogita/placeImport.ts`; the library: like every other link).
 */

import { t } from '../core/i18n';
import { placeFaults } from './libraryMarkup';

/** The sentences for one text. */
export const placeWarnings = (text: string): string[] => placeFaults(text).map((f) => t(`visuals.place.warn.${f.fault}`, { target: f.raw.slice(0, 60) }));

/** Every text in a value that holds a place link, with the id of the step it stands in (a flow: `{ "id", "config" }`). */
export function textsWithPlaces(value: unknown): { readonly text: string; readonly step: string | null }[] {
  const out: { text: string; step: string | null }[] = [];
  const walk = (v: unknown, step: string | null, depth: number): void => {
    if (depth > 40) return;
    if (typeof v === 'string') { if (v.includes('|map:')) out.push({ text: v, step }); return; }
    if (typeof v !== 'object' || v === null) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, step, depth + 1); return; }
    const o = v as Record<string, unknown>;
    const here = typeof o.id === 'string' && typeof o.config === 'object' ? o.id : step;
    for (const x of Object.values(o)) walk(x, here, depth + 1);
  };
  walk(value, null, 0);
  return out;
}

/** The sentences for everything in a value, each once. */
export const placeWarningsIn = (value: unknown): string[] => [...new Set(textsWithPlaces(value).flatMap((x) => placeWarnings(x.text)))];
