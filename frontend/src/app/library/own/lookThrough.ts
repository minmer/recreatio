/**
 * QUOTATIONS IN MY OWN TEXTS — LOOKING THROUGH WHAT IS OPEN. First what lies here anyway (quotations, texts of Liturgia, versions, songs), then,
 * only when asked, the full texts of the books, part after part. In short slices, so that the page stays awake, and it can be stopped at any time.
 * Import logs and the trash hold texts again and are never looked at.
 */
import { str, type LibEntry } from '../libraryKinds';
import { piecesOfBlocks, takeWords, type Piece } from '../versions/carrier';
import type { Ground } from '../versions/load';
import { carrierFor } from '../versions/make';
import { asWording } from '../versions/version';
import { readManifest, readPart, TEXT_KIND, type SourceBlock, type TextManifest } from '../sourceText';
import { readStoredWords, wordSpans, type StoredWords } from '../words';
import type { Carrier } from '../versions/types';
import { looseOfPieces, runPast, worth, type Found, type Hit, type OwnText, type Seeds } from './connect';

const THINGS: ReadonlySet<string> = new Set(['quote', 'lit_text', 'wording', 'work']);
export interface Run { readonly stopped: () => boolean; readonly onFound: (text: OwnText, found: Found, hit: Hit) => void; readonly onStep?: (done: number, all: number) => void }
const pause = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

const wholePiece = (text: string): Piece[] => [{ raw: text, spans: wordSpans(text), marked: false, before: '\n\n' }];
export async function throughThings(seeds: Seeds, entries: readonly LibEntry[], run: Run): Promise<void> {
  const things = entries.filter((e) => THINGS.has(e.kind) && (e.kind === 'work' ? str(e.data, 'lyrics') : str(e.data, 'text')) !== '');
  let since = Date.now();
  for (const [n, entry] of things.entries()) {
    if (Date.now() - since > 12) { run.onStep?.(n, things.length); await pause(); if (run.stopped()) return; since = Date.now(); }
    const thing = asWording(entry);
    if (thing === null || thing.text === null) continue;
    const pieces = wholePiece(thing.text), count = pieces[0]!.spans.length;
    for (const f of runPast(seeds, looseOfPieces(pieces))) {
      const text = seeds.texts[f.text]!;
      if (worth(f, text)) run.onFound(text, f, { entry, there: f.there, whole: f.there[0] === 1 && f.there[1] === count, words: takeWords(pieces, f.there)!.text });
    }
  }
  run.onStep?.(things.length, things.length);
}

export interface Book { readonly work: LibEntry; readonly manifest: TextManifest }
export const booksIn = (entries: readonly LibEntry[], ground: Ground): Book[] => entries.filter((e) => e.kind === TEXT_KIND).flatMap((e) => { const manifest = readManifest(e.data), work = ground.get(manifest.work); return work === undefined || work.kind !== 'work' ? [] : [{ work, manifest }]; });
export const partsIn = (books: readonly Book[]): number => books.reduce((n, b) => n + b.manifest.parts.length, 0);

/** How many parts could not be opened is said: they have not been looked through. */
export async function throughBooks(seeds: Seeds, books: readonly Book[], ground: Ground, run: Run): Promise<{ readonly closed: number }> {
  const all = partsIn(books);
  let done = 0, closed = 0;
  for (const { work, manifest } of books) for (const part of manifest.parts) {
    run.onStep?.(done, all);
    await pause();
    if (run.stopped()) return { closed };
    const entry = await ground.part(part.id);
    done += 1;
    if (entry === null) { closed += 1; continue; }
    const { blocks } = readPart(entry.data), stored = readStoredWords(entry.data.words), pieces = piecesOfBlocks(blocks, blocks.map((_, i) => i), manifest.scheme, manifest.edition, stored);
    for (const f of runPast(seeds, looseOfPieces(pieces))) {
      const text = seeds.texts[f.text]!;
      if (!worth(f, text)) continue;
      const place = await addressOf(pieces, f, { work: work.id, key: part.key, blocks, words: stored, scheme: manifest.scheme, edition: manifest.edition }, ground);
      if (place !== null) run.onFound(text, f, { entry: work, there: f.there, whole: false, words: takeWords(pieces, f.there)!.text, place });
    }
  }
  run.onStep?.(all, all);
  return { closed };
}
/** The address of the words in the book, read back before it is shown. */
async function addressOf(pieces: readonly Piece[], f: Found, here: { readonly work: string; readonly key: string; readonly blocks: readonly SourceBlock[]; readonly words: StoredWords | null; readonly scheme: TextManifest['scheme']; readonly edition: TextManifest['edition'] }, ground: Ground): Promise<Extract<Carrier, { in: 'source' }> | null> {
  let n = 0, first = -1, last = -1, before = 0;
  for (const p of pieces) {
    const here_ = p.spans.length;
    if (first < 0 && f.there[0] <= n + here_) { first = p.block ?? -1; before = f.there[0] - n - 1; }
    if (f.there[1] <= n + here_) { last = p.block ?? -1; break; }
    n += here_;
  }
  if (first < 0 || last < 0) return null;
  /* a block can be several pieces (its title and its text): what stands before counts within the block */
  let earlier = 0, passed = 0;
  for (const p of pieces) { if (p.block === first && passed + p.spans.length < f.there[0]) earlier += p.spans.length; passed += p.spans.length; }
  return (await carrierFor({ first, last, text: takeWords(pieces, f.there)!.text, before: before + earlier }, here, ground))?.carrier ?? null;
}
