/** ORBIS — the text of `Words` (content/content.ts) in the wanted language, else the world's language, else any. */

import type { Words } from '../content/content';

export function wordsOf(words: Words | undefined, language: string, fallback: string): string {
  if (words === undefined) return '';
  if (typeof words === 'string') return words;
  for (const one of [words[language], words[fallback], ...Object.values(words)]) if (typeof one === 'string' && one !== '') return one;
  return '';
}
