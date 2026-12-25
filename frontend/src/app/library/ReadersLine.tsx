/**
 * 2026-12-25 (package 4) — WHO READS THIS, said in the header of a Library and a Scriptorium: the members of its area, or —
 * a public area — everyone, at once and everything (an import there asks for a tick, `MissingLinks.tsx` `PublicTick`).
 */

import { useT } from '../core/i18n';
import type { LibraryRow } from './library';

export function ReadersLine({ library }: { library: Pick<LibraryRow, 'areaPublic' | 'areaRuleAt'> }) {
  const t = useT();
  const key = library.areaPublic !== true ? 'libraryData.readers.members'
    : library.areaRuleAt == null ? 'libraryData.readers.publicWaiting' : 'libraryData.readers.public';
  return <p className={library.areaPublic === true ? 'wk-warn' : 'wk-note'} data-readers={library.areaPublic === true ? 'public' : 'members'}>{t(key)}</p>;
}
