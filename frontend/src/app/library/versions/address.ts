/**
 * VERSIONS — THE ADDRESS OF A TEXT. One page for everything that has words, whatever part it lies in:
 *   #/workspace/library/wersje/<entry>                    a version, a quotation, a text of Liturgia, an own text, a delivery
 *   #/workspace/library/wersje/<entry>/-/<a-b>            some of its words
 *   #/workspace/library/wersje/<work>/=lyrics             the words of a song
 *   #/workspace/library/wersje/<work>/<place>/<a-b>       a passage of a book; `-` for the place and the key of the part where it has no numbers
 * Light: the links to the page load this and nothing else.
 */
import { viewPath } from '../../routes';
import type { Carrier, WordRange } from './types';

export const VERSIONS_STEP = 'wersje';
const words = (r: WordRange | undefined): string => (r === undefined ? '' : `${r[0]}-${r[1]}`);
const range = (s: string | undefined): WordRange | undefined => { const m = /^(\d+)-(\d+)$/.exec(s ?? ''); return m === null || Number(m[1]) < 1 || Number(m[2]) < Number(m[1]) ? undefined : [Number(m[1]), Number(m[2])]; };

/** Without its end: the empty steps behind the last one that says something. */
const steps = (...all: readonly string[]): string[] => { let n = all.length; while (n > 1 && (all[n - 1] === '' || all[n - 1] === '-')) n -= 1; return all.slice(0, n).map((s) => s || '-'); };
export const entryTextPath = (entryId: string, lyrics = false): string => viewPath('library', VERSIONS_STEP, ...steps(entryId, lyrics ? '=lyrics' : ''));
export const passagePath = (work: string, locator: string, range_?: WordRange, part = ''): string => viewPath('library', VERSIONS_STEP, ...steps(work, locator, words(range_), part), ...(locator === '' && range_ === undefined && part === '' ? ['-'] : []));
export function carrierPath(c: Carrier): string {
  if (c.in === 'source') return passagePath(c.work, c.locator, c.words, c.part ?? '');
  return viewPath('library', VERSIONS_STEP, ...steps(c.entry, c.in === 'text' && c.field === 'lyrics' ? '=lyrics' : '', words(c.words)));
}

export type Address = { readonly entry: string; readonly lyrics?: true; readonly words?: WordRange } | { readonly work: string; readonly locator: string; readonly words?: WordRange; readonly part?: string };
/** `isWork`: the first step names a book; without a second step it is asked for as a whole. */
export function readAddress(trail: readonly string[], isWork: (id: string) => boolean): Address | null {
  const [id, place = '', w, part = ''] = trail;
  if (id === undefined || id === '') return null;
  const got = range(w), some = got === undefined ? {} : { words: got };
  if (place === '=lyrics') return { entry: id, lyrics: true, ...some };
  if (!isWork(id)) return { entry: id, ...some };
  return { work: id, locator: place === '-' ? '' : place, ...some, ...(part === '' ? {} : { part }) };
}
