/**
 * LINES OF OTHERS in "What is not right in my texts" (`TextReport.tsx`). Whoever knows something more about a text — on what right it stands there,
 * a quotation that no longer agrees with it — adds one entry here; the page asks each of them for every text, shows its lines beside its own, and
 * goes on when one of them fails.
 */

import { t } from '../../core/i18n';
import type { LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import type { TextManifest } from '../sourceText';
import type { TextLine } from './findings';

export interface CheckedText {
  readonly store: LibraryStore;
  readonly publicArea: boolean;
  /** The entry of the text (`sourcetext`) and its book; the book may lie in a library this account does not read. */
  readonly entry: LibEntry;
  readonly work: LibEntry | undefined;
  readonly manifest: TextManifest;
}

export interface OtherLines {
  /** The `kind` of its lines. */
  readonly id: string;
  /** The name of the group and of its filter, already in the language that is spoken. */
  readonly title: () => string;
  /** Cheap: it is asked for every text, every time the page is opened. */
  readonly lines: (text: CheckedText) => readonly TextLine[] | Promise<readonly TextLine[]>;
}

export const OTHERS: readonly OtherLines[] = [
  { id: 'rights', title: () => t('rights.lines.title'), lines: async (text) => (await import('../rights/textLines')).rightsOfText(text) },
  { id: 'quotes', title: () => t('rights.lines.quotes'), lines: async (text) => (await import('../rights/textLines')).quotesOfText(text) }
];
