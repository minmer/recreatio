/**
 * 2026-12-21 — THE TEXTS OF A TEXT LAB, fetched from the Library before the lab opens (the same way as the passage of a reading
 * question: the sources of the base, then every open library). What is found is kept for the page (`text/textSources.ts`), so
 * the lab, the grading and the explanation read the same words. A scene without such texts costs nothing here.
 */

import { useContext, useEffect, useState, type ReactNode } from 'react';

import { useT } from '../core/i18n';
import type { Lookup } from '../library/libraryKinds';
import { readStoredWords } from '../library/words';
import { keepVerses, missingTexts, textsIn, versesHere, type SourceVerse, type WantedText } from '../pages/motion/text/textSources';
import { versesFrom } from './labTexts';
import { loadPassage } from './reading/PassageLines';
import type { CogitaLibrary } from './store';
import { CogitaContext } from './ui';

/** The verses of one place, out of the Library. */
export async function versesOf(look: Lookup | undefined, want: WantedText): Promise<SourceVerse[]> {
  const found = await loadPassage(look, { work: want.work, locator: want.loc });
  if (found === null) return [];
  return versesFrom(found.blocks, found.hit, want.loc, readStoredWords(found.words));
}

/** Fetches what is missing — those that could not be read come back. */
async function fetchTexts(look: Lookup | undefined, missing: readonly WantedText[]): Promise<WantedText[]> {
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

/** Shows its children once the texts of the drawing are here; says so when one cannot be read. */
export function WithTexts({ drawing, children }: { readonly drawing: unknown; readonly children: () => ReactNode }) {
  const t = useT();
  const look = useContext(CogitaContext)?.lib.markupLook;
  const [, seen] = useState(0);
  const [lost, setLost] = useState<readonly WantedText[]>([]);
  const missing = missingTexts(drawing);
  const key = missing.map((w) => `${w.work}|${w.loc}`).join('\n');
  const revision = look?.revision ?? 0;
  useEffect(() => {
    if (key === '') return undefined;
    let alive = true;
    void fetchTexts(look, missing).then((all) => { if (alive) { setLost(all); seen((n) => n + 1); } });
    return () => { alive = false; };
  }, [key, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  if (missing.length === 0) return <>{children()}</>;
  if (lost.length === 0) return <p className="wk-muted" role="status">{t('textLab.loading')}</p>;
  return <p className="wk-error" role="alert">{t('textLab.lost', { texts: lost.map((w) => w.loc || w.work).join('; ') })}</p>;
}
