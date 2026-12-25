/**
 * MORE FOR CTRL K (package 6, joint 8) — whoever has something to find registers it here:
 * `registerSearch({ id, order, load(query) })`. The palette asks every source as soon as something is typed, each with
 * a short time of its own: a slow source never holds up the others, and a failing one gives nothing.
 *
 * Registered here: people (`people/peopleSearch.ts`) and appointments (`calendar/calendarSearch.ts`); groups stand
 * in the palette from the start. The notes about people are NEVER a source.
 */

import type { SearchEntry } from './search';

export interface SearchSource {
  readonly id: string;
  /** Smaller comes first among equal hits. */
  readonly order: number;
  load(query: string): Promise<readonly SearchEntry[]>;
}

const sources = new Map<string, SearchSource>();

/** A source; the same `id` again replaces it. The answer takes it away again. */
export function registerSearch(source: SearchSource): () => void {
  sources.set(source.id, source);
  return () => { if (sources.get(source.id) === source) sources.delete(source.id); };
}

export const searchSources = (): readonly SearchSource[] => [...sources.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

/** How long one source may take before the palette goes on without it. */
export const SOURCE_MS = 2500;

/** Ask every source for `query`; what does not answer within `ms` is left out. */
export async function askSources(query: string, ms = SOURCE_MS): Promise<SearchEntry[]> {
  if (query.trim() === '') return [];
  const answers = await Promise.all(searchSources().map((s) => new Promise<readonly SearchEntry[]>((resolve) => {
    const timer = setTimeout(() => resolve([]), ms);
    s.load(query).then((found) => { clearTimeout(timer); resolve(found); }, () => { clearTimeout(timer); resolve([]); });
  })));
  return answers.flat();
}
