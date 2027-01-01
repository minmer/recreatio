/**
 * A "PICTURE" THAT IS A FORMULA — an index or a line that a converter kept as an image, often the same file at many places. A person who sees the
 * picture writes the formula once; it is kept beside the text (`putFormula`) and read everywhere instead of the picture. The words of the book stay as
 * they are: some imported books fill their entry to the last byte, and a wrong formula is taken back with one press.
 */

import type { SourceBlock } from '../sourceText';
import { baseOf, type FigureItem, type FigurePlace, type NamedPicture } from './figures';

/** The formula of a figure: for the file it names, or for itself. */
export const texOf = (p: FigurePlace, item: FigureItem | undefined, names: ReadonlyMap<string, NamedPicture>): string | undefined => {
  for (const n of p.names) { const tex = names.get(baseOf(n))?.tex; if (tex !== undefined) return tex; }
  return item?.tex;
};

/** What somebody typed, without the dollars around it. */
export const plainTex = (tex: string): string => tex.trim().replace(/^\${1,2}|\${1,2}$/g, '').trim();

/** What the description offers as a beginning: only what already looks like a formula. */
export function formulaIn(b: SourceBlock): string {
  const alt = (b.alt ?? '').trim();
  const inner = /^\${1,2}([^$]+)\${1,2}$/.exec(alt)?.[1] ?? alt;
  return inner.length <= 200 && /[\\^_=<>+]|^\p{L}\d?$/u.test(inner) && !/\.(?:png|jpe?g|gif|svg|webp)\b/i.test(inner) ? inner.trim() : '';
}
