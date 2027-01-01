/** ORBIS — the text of `Words` (content/content.ts) in the wanted language, else the world's language, else any. */

import type { Words } from '../content/content';

export function renamedWords(words: Words, language: string, fallback: string, name: string): Words {
  if (typeof words === 'string') return name;
  /* The language that is shown (`wordsOf`) gets the new name; the others stay. */
  const shown = [language, fallback, ...Object.keys(words)].find((k) => typeof words[k] === 'string' && words[k] !== '') ?? language;
  return { ...words, [shown]: name };
}

export function wordsOf(words: Words | undefined, language: string, fallback: string): string {
  if (words === undefined) return '';
  if (typeof words === 'string') return words;
  for (const one of [words[language], words[fallback], ...Object.values(words)]) if (typeof one === 'string' && one !== '') return one;
  return '';
}
