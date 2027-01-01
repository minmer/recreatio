/** Step 4 beside a text that is not open here: the passages somebody made findable, for exactly this place of the book. Without one there is only the source. */

import { useMemo } from 'react';

import { FindIt } from '../passage/FindIt';
import { editionsIn, hintsOfEntry } from '../passage/entry';
import { PASSAGE_KIND } from '../passage/kinds';
import { ids, str, type LibEntry } from '../libraryKinds';
import { overlap, pagesOverlap, parsePlace, workScheme } from '../locations';

export function FindClosed({ work, passages, locator }: { readonly work: LibEntry; readonly passages: readonly LibEntry[]; readonly locator: string }) {
  const found = useMemo(() => passageAt(work, passages, locator), [work, passages, locator]);
  return found === undefined ? null : <FindIt hints={hintsOfEntry(found.data)} work={work.id} scene={str(found.data, 'scene')} editions={editionsIn(found.data)} />;
}

export function passageAt(work: LibEntry, passages: readonly LibEntry[], locator: string): LibEntry | undefined {
  if (locator.trim() === '') return undefined;
  const scheme = workScheme(work.data), mine = passages.filter((p) => p.kind === PASSAGE_KIND && ids(p.data, 'work')[0] === work.id), wanted = parsePlace(locator, scheme);
  const meets = (p: LibEntry): boolean => { const at = parsePlace(str(p.data, 'locator'), scheme); return at.spans.some((a) => wanted.spans.some((b) => overlap(a, b))) || at.pages.some((a) => wanted.pages.some((b) => pagesOverlap(a, b))); };
  return mine.find((p) => str(p.data, 'locator').trim() === locator.trim()) ?? mine.find(meets);
}
