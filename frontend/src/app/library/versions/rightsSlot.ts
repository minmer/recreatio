/**
 * VERSIONS — MAY THIS BE TRANSLATED HERE? The answer belongs to the rights of the original (`rights/`), not to this folder; whoever decides it
 * puts one function in here. As long as nobody has, the answer is no: an own translation is offered only of what is known to be free.
 */
import type { LibEntry } from '../libraryKinds';
import type { Version } from './version';

export interface Translatable { readonly yes: boolean; /** One sentence for the person, in their language; empty: the general one. */ readonly why: string }
/** `books`: the works and editions the original stands in, as far as this reader sees them. */
export type MayTranslate = (original: Version, books: readonly LibEntry[]) => Translatable;

let asked: MayTranslate | null = null;
export const setMayTranslate = (fn: MayTranslate | null): void => { asked = fn; };
export function mayTranslate(original: Version, books: readonly LibEntry[]): Translatable {
  /* an own text and an own delivery belong to whoever writes here */
  if ((original.origin === 'text' || original.origin === 'transcript') && original.entry?.data.origin !== 'quoted') return { yes: true, why: '' };
  return asked === null ? { yes: false, why: '' } : asked(original, books);
}
