/**
 * 2026-12-28 (documentation/LITURGY.md, „Sheet music on the screen") — WHICH SHEET MUSIC BELONGS TO WHAT IS SHOWN: from the words of a part to its piece, from the
 * piece to its scores, from a score to its files (`songs/songModel.ts`); and a piece or a score of the Library as something that can be shown.
 *
 * Pure — `scripts/app-share-link-check.mjs`.
 */
import type { MediaRef } from '../../../cogita/schema';
import { sheetKind, type SheetKind } from '../../../music/sheet/sheetKind';
import { str, type LibEntry, type Lookup } from '../../libraryKinds';
import { filesOf, pieceBehind } from '../../music';
import { musicOfPiece, musicOfWords } from '../songs/songModel';
import type { From, MusicAt, ShowSource } from './source';
import type { ShowPart } from './steps';

/** One file of one score, and the parts of the document it belongs to. */
export interface SheetRef { readonly key: string; readonly libraryId: string; readonly entry: string; readonly title: string; readonly label: string; readonly media: MediaRef; readonly kind: SheetKind; readonly parts: readonly number[] }
type Kept = LibEntry & { readonly libraryId?: string };
const homeOf = (e: LibEntry, or: string): string => (e as Kept).libraryId ?? or;

export function sheetsOf(music: readonly MusicAt[], all: readonly LibEntry[]): SheetRef[] {
  const out = new Map<string, SheetRef>();
  const byName = new Map<string, LibEntry>();
  for (const e of all) if (e.kind !== 'work' && typeof e.data.id === 'string') byName.set(`${homeOf(e, '')}/${e.data.id}`, e);
  for (const at of music) {
    const text = at.text === undefined ? undefined : byName.get(`${at.libraryId}/${at.text}`), one = all.find((e) => e.id === (at.score ?? at.piece));
    const scores = text !== undefined ? musicOfWords(all, text).scores : one === undefined ? [] : at.score !== undefined ? [one] : musicOfPiece(all, one).scores;
    for (const score of scores) for (const f of filesOf(score.data)) {
      if (f.file === null) continue;
      const key = `${score.id}/${f.id}`, had = out.get(key);
      if (had !== undefined) { if (!had.parts.includes(at.part)) out.set(key, { ...had, parts: [...had.parts, at.part] }); continue; }
      out.set(key, { key, libraryId: homeOf(score, at.libraryId), entry: score.id, title: str(score.data, 'title'), label: f.label, media: f.file, kind: sheetKind(f.file.mime ?? '', f.file.name), parts: [at.part] });
    }
  }
  return [...out.values()];
}
/** What the app can show: pages of a PDF, photographs. */
export const shownOf = (refs: readonly SheetRef[]): SheetRef[] => refs.filter((r) => r.kind !== 'none');
/** The document with the places of its sheet music. */
export const withSheets = <T extends { readonly parts: readonly ShowPart[] }>(doc: T, refs: readonly SheetRef[]): T =>
  ({ ...doc, parts: doc.parts.map((p, i) => { const mine = refs.flatMap((r, k) => (r.parts.includes(i) ? [k] : [])); return mine.length === 0 ? p : { ...p, sheets: mine }; }) });

/** A piece (all its sheet music) or one score: with the words of the piece, where Liturgia has them. */
export function sourceOfWork(entry: LibEntry, libraryId: string, all: readonly LibEntry[], look: Lookup, wordsOf: (e: LibEntry) => { readonly part: ShowPart; readonly editions: readonly string[]; readonly language: string } | null): ShowSource {
  const type = str(entry.data, 'workType'), piece = pieceBehind(entry, look), title = str(entry.data, 'title');
  const words = str(piece.data, 'workType') === 'piece' ? musicOfPiece(all, piece).words.map((e) => ({ e, made: wordsOf(e) })).find((w) => w.made !== null) : undefined;
  const from: From[] = words === undefined ? [] : words.made!.editions.map((edition) => ({ libraryId: homeOf(words.e, libraryId), edition }));
  return {
    doc: { v: 1, title, first: 'sheet', language: words?.made!.language.split('-')[0] ?? '', parts: [{ ...(words?.made!.part ?? { steps: [] }), title }] },
    from, music: [{ part: 0, libraryId, ...(type === 'score' ? { score: entry.id } : { piece: entry.id }) }]
  };
}
