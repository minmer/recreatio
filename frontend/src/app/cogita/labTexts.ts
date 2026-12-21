/**
 * 2026-12-21 — THE WORDS OF A TEXT LAB FROM BLOCKS OF THE LIBRARY, one calculation for everybody: the lab itself and the import
 * in the browser (`TextSources.tsx`) and the checks on the service, which is handed the blocks (`importCheck/server.ts`,
 * `AiMcp.LabTexts.cs`).
 */

import { isObject } from '../core/jsonKit';
import { wordedText, type SourceBlock } from '../library/sourceText';
import type { StoredWords } from '../library/words';
import { keepVerses, keepWhy, type SourceVerse } from '../pages/motion/text/textSources';

/** The verses of a place: every block with running text; a place written without its book takes the book from the question. */
export function versesFrom(blocks: readonly SourceBlock[], hit: readonly number[], asked: string, stored: StoredWords | null): SourceVerse[] {
  const book = asked.match(/^\s*((?:\d\s*)?\p{L}[\p{L}.]*)\s+\d/u)?.[1] ?? '';
  let last = '';
  return hit.flatMap((i): SourceVerse[] => {
    const b = blocks[i];
    const text = b === undefined ? null : wordedText(b);
    if (b === undefined || text === null || text.trim() === '') return [];
    const own = b.loc?.trim() ?? '';
    last = own === '' ? last : /\p{L}/u.test(own) || book === '' ? own : `${book} ${own}`;
    /* words are counted from the text as it stands; a text with a leading space is counted anew */
    return [{ loc: last || asked, text, words: text === text.trim() ? stored?.b[i] ?? null : null }];
  });
}

/** What the service found for a check: `[{work, loc, blocks} | {work, loc, why}]`. */
export function useLabTexts(value: unknown): void {
  for (const x of Array.isArray(value) ? value : []) {
    if (!isObject(x) || typeof x.work !== 'string') continue;
    const loc = typeof x.loc === 'string' ? x.loc : '';
    const blocks = Array.isArray(x.blocks) ? x.blocks.filter((b): b is SourceBlock & Record<string, unknown> => isObject(b)) : [];
    const verses = versesFrom(blocks, blocks.map((_, i) => i), loc, null);
    if (verses.length > 0) keepVerses(x.work, loc, verses);
    else if (typeof x.why === 'string' && x.why !== '') keepWhy(x.work, loc, x.why);
  }
}
