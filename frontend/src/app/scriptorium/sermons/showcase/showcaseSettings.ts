/** WHAT THE MODULE „GALLERY OF SERMONS" SAYS (2026-12-28), read — small, because every page loads it with the list of modules. */

export type ShowGroup = 'new' | 'series' | 'topics' | 'year';
/** The words are those of the Lektorium (`room.ts`). */
export const GROUP_WORD: Readonly<Record<ShowGroup, string>> = { new: 'nowe', series: 'cykle', topics: 'tematy', year: 'rok' }; // i18n-ignore
export const SHOW_GROUPS = Object.keys(GROUP_WORD) as readonly ShowGroup[];
/** Anything else is the newest first. */
export const groupOf = (word: string): ShowGroup => SHOW_GROUPS.find((g) => GROUP_WORD[g] === word.trim().toLowerCase() || g === word.trim()) ?? 'new';

export const COUNT = 12;
export const COUNT_MAX = 60;
/** How many at first; 0: only the large sermon. */
export function countOf(raw: string): number {
  const n = raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.min(COUNT_MAX, Math.floor(n))) : COUNT;
}
