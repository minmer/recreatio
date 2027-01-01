/** How the reader lends its pictures to the drawing of a text (`SourceBlocks.tsx`). Without it a text looks as it always did. */

import { createContext, type ReactNode } from 'react';

import type { SourceBlock } from '../sourceText';

/** A line of the text: words, a figure it names, or a picture or formula that stands inside it. */
export type Bit = { readonly t: 'text'; readonly v: string } | { readonly t: 'figure'; readonly v: string; readonly label: string } | { readonly t: 'drawn'; readonly node: ReactNode };

export interface FigureArt {
  /** The figure with its picture, or with the word that it is missing. `words` draws a line of the book with its formulas. */
  readonly draw: (block: SourceBlock, index: number, words: (text: string) => ReactNode) => ReactNode;
  readonly bits: (text: string) => readonly Bit[];
  /** A reference to a figure that only a converter numbered ("Grafika EPUB 0027") is no way to somewhere but the picture itself; `null`: an ordinary one. */
  readonly ref: (label: string) => ReactNode | null;
}

export const FiguresContext = createContext<FigureArt | null>(null);

/** The address of one block of a part (`…/tekst/~<part>~<block>`): for places that have no name of their own. */
export const blockAddress = (part: string, index: number): string => `~${part}~${index}`;
export function readBlockAddress(at: string): { readonly part: string; readonly index: number } | null {
  const m = /^~([^~]+)~(\d{1,6})$/.exec(at);
  return m === null ? null : { part: m[1]!, index: Number(m[2]) };
}
