/**
 * FETCHING — ONE PASSAGE FROM ONE SOURCE: its pages asked one after the other, the passage found on each; all of it, or nothing and the reason. What
 * comes back lives with whoever asked for it and nowhere else: this file keeps nothing, writes nothing down and says nothing to our service.
 *
 * Pure but for the wire. Check: `scripts/app-fetch-check.mjs`.
 */
import type { Plan } from './plan';
import { versesOf, wordsOf, type NotFound, type Verse } from './recognise';
import { askPage, type NoAnswer, type Wire } from './request';
import type { Template } from './template';

export interface Piece { /** The place as the website counts it, when it counts otherwise. */ readonly there?: string; readonly chapter: number; readonly verses: readonly Verse[]; readonly lines: readonly string[] }
export type Fetched = { readonly ok: true; readonly pieces: readonly Piece[]; readonly wholeVerse: boolean } | { readonly ok: false; readonly why: NotFound | NoAnswer | 'plan' };

/** First and last words, for a book without verses. */
export interface Ends { readonly first: readonly string[]; readonly last: readonly string[] }

export async function fetchPassage(t: Template, plan: Plan, wire: Wire, signal?: AbortSignal, ends: Ends = { first: [], last: [] }): Promise<Fetched> {
  if (t.read === undefined || plan.no !== undefined || plan.pages.length === 0) return { ok: false, why: 'plan' };
  const pieces: Piece[] = [];
  for (const page of plan.pages) {
    if (page.url === null) return { ok: false, why: 'plan' };
    const got = await askPage(wire, page.url, t.site, t.read, signal);
    if (!got.ok) return got;
    if (t.of === 'work') {
      const lines = wordsOf(got.text, t.read, page.values, ends.first, ends.last);
      if (!lines.ok) return lines;
      pieces.push({ chapter: page.chapter, verses: [], lines: lines.got });
    } else {
      const verses = versesOf(got.text, t.read, page.values, page.chapter, page.wants);
      if (!verses.ok) return verses;
      pieces.push({ ...(page.there === undefined ? {} : { there: page.there }), chapter: page.chapter, verses: verses.got, lines: [] });
    }
  }
  return { ok: true, pieces, wholeVerse: plan.wholeVerse };
}

/** For the small check: how many verses, how many letters, and a mark of the words that says nothing about them. */
export async function markOf(pieces: readonly Piece[]): Promise<{ readonly verses: number; readonly letters: number; readonly mark: string }> {
  const words = pieces.flatMap((p) => [...p.verses.flatMap((v) => [v.n, ...v.lines]), ...p.lines]).join('\n').normalize('NFC');
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words)));
  return { verses: pieces.reduce((n, p) => n + p.verses.length, 0), letters: words.replace(/[^\p{L}]/gu, '').length, mark: [...sum.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('') };
}
