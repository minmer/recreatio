/**
 * PASSAGES — HOW THE PLACE IS WRITTEN IN A FOOTNOTE, by the kind of copy one really had. With printed pages: the page. An electronic book without
 * pages: chapter and paragraph, counted in the chapter as a reader would count, or the heading where the chapter has no number. Never the position
 * of a device, never a percentage, never an estimated page, never the number of a file.
 *
 * Pure. Check: `scripts/app-cite-check.mjs`, `scripts/app-passage-check.mjs`.
 */
import { t } from '../../core/i18n';
import type { CopyKind } from '../cite/copyKinds';
import { formatPlace, parsePlace } from '../locations';
import { placeOptions, selectionLocator } from '../sourceText';
import { chapterAt, countParagraphs, type Copy } from './chapters';
import { chapters } from './hints';

const OF_THE_BOOK: ReadonlySet<string> = new Set(['bible', 'numbered', 'aquinas', 'decimal', 'sections']);

/** The place of blocks `first` to `last` (counted through the whole copy) of a copy of this kind. Empty: the text says nothing of it. */
export function placeInCopy(copy: Copy, first: number, last: number, kind: CopyKind | undefined): string {
  const own = selectionLocator(copy.blocks, first, last, copy.scheme, copy.edition);
  /* a verse, a number of a document, an article: the same in every copy */
  if (OF_THE_BOOK.has(copy.scheme) && own !== '') return own;
  const place = parsePlace(own, copy.scheme, placeOptions(copy.edition));
  /* act and scene, stanza and line */
  if (place.spans.some((x) => x.from.slice(6).some((n) => n !== null))) return own;
  if (kind !== 'ebook' && kind !== 'web') return place.pages.length > 0 || own !== '' ? own : '';
  const chapter = chapterAt(chapters(copy), first);
  if (chapter === undefined) return '';
  const { numbers } = countParagraphs(copy, chapter), a = numbers.get(first), b = numbers.get(last);
  const name = chapter.place !== undefined ? chapter.place : chapter.number !== undefined ? formatPlace(parsePlace(`${chapter.volume === undefined ? '' : `t. ${chapter.volume}, `}rozdz. ${chapter.number}`, 'outline')) : chapter.label === '' ? '' : `„${chapter.label}”`;
  const paragraph = a === undefined ? '' : `ak. ${a}${b === undefined || b === a ? '' : `–${b}`}`;
  return [name, paragraph].filter((x) => x !== '').join(', ');
}

/** What is said beside a computed place: it was counted by the app and is not printed in the book. */
export const countedHere = (): string => t('passage.counted');
