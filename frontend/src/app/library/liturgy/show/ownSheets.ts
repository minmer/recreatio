/** 2026-12-28 — the sheet music of my own screen, from the files of the Library (apart from `SheetView.tsx`: whoever comes with a link does not load the Library). */
import { useEffect, useMemo } from 'react';

import { loadedStores } from '../../libraryStore';
import { storeById } from '../rooms';
import { ownBook, type SheetBook } from './sheetBook';
import { sheetsOf, shownOf, withSheets } from './sheets';
import type { ShowSource } from './source';
import type { ShowDoc } from './steps';

/** On my own screen: the document with the sheet music the Library has for it. */
export function useOwnBook(source: ShowSource | null): { readonly doc: ShowDoc | null; readonly book: SheetBook | null } {
  const now = loadedStores().map((s) => `${s.libraryId}${s.revision}`).join(' ');
  const refs = useMemo(() => (source?.music === undefined ? [] : shownOf(sheetsOf(source.music, loadedStores().flatMap((s) => [...s.all()])))), [source, now]);
  /* Another revision with the same files is the same book. */
  const key = refs.map((r) => `${r.key} ${r.media.file} ${r.parts.join(',')}`).join('|');
  const made = useMemo(() => ({ doc: source === null ? null : withSheets(source.doc, refs), book: refs.length === 0 ? null : ownBook(refs, storeById) }), [source, key]);
  useEffect(() => () => made.book?.close(), [made]);
  return made;
}
