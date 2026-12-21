/**
 * 2026-12-21 — READING THE TEXTS OF TEXT LABS OUT OF THE LIBRARY, without anything to look at: the lab waits for them (`TextSources.tsx`), the
 * import, the world checks and the snapshot of an AI access fetch them before they judge a solution. No component may be imported here:
 * the core of the Library loads this file.
 */

import type { Lookup } from '../library/libraryKinds';
import { readStoredWords } from '../library/words';
import { keepVerses, textsIn, versesHere, type SourceVerse, type WantedText } from '../pages/motion/text/textSources';
import { versesFrom } from './labTexts';
import { loadPassage } from './reading/passage';
import type { CogitaLibrary } from './store';

/** The verses of one place, out of the Library. */
export async function versesOf(look: Lookup | undefined, want: WantedText): Promise<SourceVerse[]> {
  const found = await loadPassage(look, { work: want.work, locator: want.loc });
  if (found === null) return [];
  return versesFrom(found.blocks, found.hit, want.loc, readStoredWords(found.words));
}

/** Fetches what is missing — those that could not be read come back. */
export async function fetchTexts(look: Lookup | undefined, missing: readonly WantedText[]): Promise<WantedText[]> {
  const lost = await Promise.all(missing.map(async (w) => {
    const verses = await versesOf(look, w).catch(() => []);
    if (verses.length > 0) keepVerses(w.work, w.loc, verses);
    return verses.length > 0 ? null : w;
  }));
  return lost.filter((w): w is WantedText => w !== null);
}

/**
 * The texts of every scene in a value — a document before it is imported, the questions and graphics of a base before its checks —
 * so that the authors' solutions can be tried on the real words. Without a text lab this costs one walk through the value.
 */
export async function readTextsOf(look: Lookup | undefined, value: unknown): Promise<void> {
  const missing = textsIn(value).filter((w) => versesHere(w.work, w.loc) === undefined);
  if (missing.length > 0) await fetchTexts(look, missing);
}

/** The scenes of a base: its own questions with a drawing to work on, and its graphics. */
export const readTextsOfBase = (lib: CogitaLibrary): Promise<void> => readTextsOf(lib.markupLook, [
  ...lib.entities().filter((e) => lib.isOwn(e.id) && e.kinds.includes('question') && e.data.form === 'interactive').map((e) => (e.data as Record<string, unknown>).drawing),
  ...lib.docs('graphic').map((d) => (d.data as Record<string, unknown>).drawing)
]);
