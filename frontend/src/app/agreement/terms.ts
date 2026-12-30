/**
 * THE VERSIONS OF THE TERMS (`terms.json`, the one place: the static pages take their day from it too, `scripts/legal-pages.mjs`).
 *
 * A version holds from its day on. A change is made by adding a line with the day it was `announced`: from then until it holds the app says so
 * in one quiet line (`LegalLinks.tsx`); from the day on, whoever writes is asked once again (`gate.ts`).
 */
import file from './terms.json';

export interface TermsVersion {
  readonly version: number;
  /** The first day it holds, `2027-01-01`. */
  readonly from: string;
  /** The day people could read of it, at least 14 days before (`app-legal-check.mjs`). The first version needs none. */
  readonly announced?: string;
}

const VERSIONS: readonly TermsVersion[] = file.versions;

const dayOf = (at: Date): string => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;

/** The version that holds on this day — `null`: none yet, nobody is asked. */
export function holding(at: Date = new Date()): TermsVersion | null {
  const day = dayOf(at);
  return [...VERSIONS].reverse().find((v) => v.from <= day) ?? null;
}

/** The version that is announced and does not hold yet. */
export function coming(at: Date = new Date()): TermsVersion | null {
  const day = dayOf(at);
  return VERSIONS.find((v) => v.from > day && v.announced !== undefined && v.announced <= day) ?? null;
}

export const versionOf = (version: number): TermsVersion | null => VERSIONS.find((v) => v.version === version) ?? null;

/** `2027-01-01` as a day of this place (noon: no zone moves it to the day before). */
export const dayDate = (day: string): Date => new Date(`${day}T12:00:00`);
