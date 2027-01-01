/**
 * THE PAGE OF A PASSAGE, FOR WHOEVER KEEPS THE BOOK: does somebody without an account read the words here, and if not, what is missing? The page of an
 * address is made to be handed on; that a visitor sees only "how to find it" is otherwise noticed by nobody but the visitor.
 */
import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { viewPath } from '../../routes';
import { loadLibraries, type LibraryRow } from '../library';
import { loadedStores } from '../libraryStore';
import { mayHave } from '../rights/decide';
import { knownFrom, type Known } from '../rights/known';
import { strictest } from '../rights/rights';
import type { OpenText } from './open';

export type Missing = 'free' | 'guard';
/** What is still missing so that everybody reads these chapters; `null`: nothing. A visitor is never sent the records, so only a library that keeps rights can show words to one. */
export function missingFor(known: Known, work: string, chapters: readonly string[], keeps: boolean): Missing | null {
  const said = chapters.length > 0 ? strictest(chapters.map((key) => known.place(work, key))) : known.of(work);
  return mayHave(said, 'everybody').may ? (keeps ? null : 'guard') : 'free';
}

export function ForVisitors({ text, chapters }: { readonly text: OpenText; readonly chapters: readonly string[] }) {
  const t = useT(), at = text.at, [row, setRow] = useState<LibraryRow | undefined>(undefined), touched = chapters.join('\n');
  useEffect(() => {
    let alive = true;
    void loadLibraries('kept').catch(() => loadLibraries()).then(({ libraries }) => { if (alive) setRow(libraries.find((l) => l.libraryId === at?.libraryId)); }, () => undefined);
    return () => { alive = false; };
  }, [at]);
  const mine = at !== undefined && row?.writes === true && row.areaPublic === true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const missing = useMemo(() => (mine ? missingFor(knownFrom({ entries: loadedStores().flatMap((s) => s.all()) }), text.work.id, chapters, at.keepsRights) : null), [mine, text, at, touched]);
  if (missing === null || at === undefined) return null;
  return <p className="wk-note psg-noprint" data-passage-visitors={missing}>{t(`passage.visitors.${missing}`)} <a className="wk-link" href={viewPath('library', at.libraryId, 'prawa')}>{t('passage.visitors.rights')}</a></p>;
}
