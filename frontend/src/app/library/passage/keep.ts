/**
 * PASSAGES — what this device remembers of somebody's own printed copy: the first and last pages of its chapters and the pages on which something was
 * really found. It never leaves the device. By the work, so the next passage of the same book starts better.
 */
import { isObject } from '../../core/jsonKit';
import type { Hit } from './estimate';

const slot = (work: string): string => `recreatio:my-copy:${work.toLowerCase()}`;
export interface MyCopy { readonly kind?: 'print' | 'ebook' | 'audio'; readonly chapters: Readonly<Record<string, readonly [number, number]>>; readonly times: Readonly<Record<string, readonly [number, number]>>; readonly hits: readonly Hit[] }
const NONE: MyCopy = { chapters: {}, times: {}, hits: [] };

const pairs = (v: unknown): Record<string, readonly [number, number]> => Object.fromEntries(Object.entries(isObject(v) ? v : {}).filter((x): x is [string, [number, number]] => Array.isArray(x[1]) && x[1].length === 2 && x[1].every((n) => typeof n === 'number')));
export function readMyCopy(raw: unknown): MyCopy {
  if (!isObject(raw)) return NONE;
  const hits = (Array.isArray(raw.hits) ? raw.hits : []).filter((h): h is Hit => isObject(h) && typeof h.chapter === 'string' && ['first', 'last', 'percent', 'page'].every((k) => typeof h[k] === 'number'));
  return { ...(raw.kind === 'print' || raw.kind === 'ebook' || raw.kind === 'audio' ? { kind: raw.kind } : {}), chapters: pairs(raw.chapters), times: pairs(raw.times), hits };
}
export function myCopy(work: string): MyCopy {
  try { return readMyCopy(JSON.parse(localStorage.getItem(slot(work)) ?? 'null')); } catch { return NONE; }
}
/** `false`: this browser keeps nothing; the page works, it only forgets. */
export function keepMyCopy(work: string, copy: MyCopy): boolean {
  try { localStorage.setItem(slot(work), JSON.stringify({ ...copy, hits: copy.hits.slice(-60) })); return true; } catch { return false; }
}
/** The same passage found once more replaces what was said before. */
export const withHit = (hits: readonly Hit[], hit: Hit): Hit[] => [...hits.filter((h) => h.chapter !== hit.chapter || Math.abs(h.percent - hit.percent) >= 0.05), hit];
