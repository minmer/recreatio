/**
 * 2026-12-21 — THE TEXTS OF A TEXT LAB, fetched from the Library before the lab opens (the same way as the passage of a reading
 * question: the sources of the base, then every open library). What is found is kept for the page (`text/textSources.ts`), so
 * the lab, the grading and the explanation read the same words. A scene without such texts costs nothing here.
 */

import { useContext, useEffect, useState, type ReactNode } from 'react';

import { useT } from '../core/i18n';
import type { Lookup } from '../library/libraryKinds';
import { wordedText } from '../library/sourceText';
import { readStoredWords } from '../library/words';
import { keepVerses, missingTexts, type SourceVerse, type WantedText } from '../pages/motion/text/textSources';
import { loadPassage } from './reading/PassageLines';
import { CogitaContext } from './ui';

/** The verses of one place: every block with running text; a place written without its book takes the book from the question. */
export async function versesOf(look: Lookup | undefined, want: WantedText): Promise<SourceVerse[]> {
  const found = await loadPassage(look, { work: want.work, locator: want.loc });
  if (found === null) return [];
  const stored = readStoredWords(found.words);
  const book = want.loc.match(/^\s*((?:\d\s*)?\p{L}[\p{L}.]*)\s+\d/u)?.[1] ?? '';
  let last = '';
  return found.hit.flatMap((i): SourceVerse[] => {
    const b = found.blocks[i];
    const text = b === undefined ? null : wordedText(b);
    if (b === undefined || text === null || text.trim() === '') return [];
    const own = b.loc?.trim() ?? '';
    last = own === '' ? last : /\p{L}/u.test(own) || book === '' ? own : `${book} ${own}`;
    /* words are counted from the text as it stands; a text with a leading space is counted anew */
    return [{ loc: last || want.loc, text, words: text === text.trim() ? stored?.b[i] ?? null : null }];
  });
}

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
    void Promise.all(missing.map(async (w) => {
      const verses = await versesOf(look, w).catch(() => []);
      if (verses.length > 0) keepVerses(w.work, w.loc, verses);
      return verses.length > 0 ? null : w;
    })).then((all) => { if (alive) { setLost(all.filter((w): w is WantedText => w !== null)); seen((n) => n + 1); } });
    return () => { alive = false; };
  }, [key, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  if (missing.length === 0) return <>{children()}</>;
  if (lost.length === 0) return <p className="wk-muted" role="status">{t('textLab.loading')}</p>;
  return <p className="wk-error" role="alert">{t('textLab.lost', { texts: lost.map((w) => w.loc || w.work).join('; ') })}</p>;
}
