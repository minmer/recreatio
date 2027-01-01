/**
 * VERSIONS — THE ONE LOADER: the words of a carrier, fetched from where they stand. It reads through what the drawing knows (`Lookup`) and the
 * libraries that are open in this tab, never more: what this reader may not see says `closed`, and nothing here can tell whether it exists.
 */
import { ids, type LibEntry, type Lookup } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { overlap, pagesOverlap, parsePlace } from '../locations';
import { finderOf, openPart } from '../sourceFind';
import { labelPart, partPageRanges, placeOptions, textOptions, readPart, textsOfWork, type ManifestPart, type TextManifest } from '../sourceText';
import { looksLikeLabel } from '../textLabels';
import { readStoredWords } from '../words';
import { findWords, piecesAt, piecesOfBlocks, takeWords, wordsOfPieces, wordsOfText, type PartGround } from './carrier';
import { markOf, revOf } from './revision';
import { asWording, liturgyText, ownPieces, WORDING_KIND, wordsBetween, type Version } from './version';
import { CLOSED, missing, targetOf, type Carrier, type WordRange, type Words } from './types';

/** What the words are read from. The checks hand in their own. */
export interface Ground {
  get(id: string): LibEntry | undefined;
  texts(workId: string): readonly LibEntry[];
  part(id: string): Promise<LibEntry | null>;
}
export const groundOf = (look: Lookup | undefined): Ground => ({
  get: (id) => look?.get(id) ?? loadedStores().map((s) => s.own(id)).find((e) => e !== undefined),
  texts: finderOf(look),
  part: (id) => openPart(look, id)
});
/** The same ground as a `Lookup` for names. */
const lookOn = (ground: Ground): Lookup => ({ get: (id) => ground.get(id), byKey: () => undefined });

/** The parts of a text in which a place can stand, in their order; without a place all of them. */
export function partsAt(manifest: TextManifest, locator: string, part?: string): readonly ManifestPart[] {
  const named = part === undefined ? [] : manifest.parts.filter((p) => p.key === part);
  if (named.length > 0 || (part !== undefined && locator.trim() === '')) return named;
  if (locator.trim() === '') return manifest.parts;
  const label = looksLikeLabel(locator) ? labelPart(manifest, locator) : undefined;
  if (label !== undefined) return [label];
  const opts = placeOptions(manifest.edition), wanted = parsePlace(locator, manifest.scheme, opts);
  /* What the text says of itself is read as a text says it: „Jud 1” as a part is a chapter, not a verse. */
  const span = (at: string) => parsePlace(at, manifest.scheme, textOptions(manifest.edition)).spans;
  if (wanted.spans.length > 0) {
    const hits = manifest.parts.filter((p) => {
      const a = p.first === undefined ? undefined : span(p.first)[0], b = p.first === undefined ? undefined : span(p.last ?? p.first).slice(-1)[0];
      return a !== undefined && b !== undefined && wanted.spans.some((w) => overlap({ from: a.from, to: b.to }, w));
    });
    if (hits.length > 0 || wanted.pages.length === 0) return hits;
  }
  return manifest.parts.filter((p) => partPageRanges(p).some((r) => wanted.pages.some((w) => pagesOverlap(w, { from: r[0], to: r[1] }))));
}

/** Some parts of a text, opened; `null`: one of them is not to be had. */
export async function openParts(ground: Ground, manifest: TextManifest, parts: readonly ManifestPart[]): Promise<PartGround[] | null> {
  const out: PartGround[] = [];
  for (const p of parts) {
    const entry = await ground.part(p.id);
    if (entry === null) return null;
    out.push({ blocks: readPart(entry.data).blocks, words: readStoredWords(entry.data.words), scheme: manifest.scheme, edition: manifest.edition });
  }
  return out;
}

const RANK = { same: 3, changed: 2, missing: 1, closed: 0 } as const;
async function wordsInSource(c: Extract<Carrier, { in: 'source' }>, ground: Ground): Promise<Words> {
  let best: Words = CLOSED;
  for (const { manifest } of textsOfWork(ground.texts, c.work)) {
    const parts = await openParts(ground, manifest, partsAt(manifest, c.locator, c.part));
    let said: Words = parts === null ? CLOSED : parts.length === 0 ? missing('place') : wordsOfPieces(piecesAt(parts, c.locator), c, c.words, 'place');
    /* The place is gone or says something else: the same words may stand elsewhere in the same part (a verse was numbered anew). */
    if (parts !== null && said.state !== 'same' && c.words !== undefined) {
      const all = parts.flatMap((p) => piecesOfBlocks(p.blocks, p.blocks.map((_, i) => i), p.scheme, p.edition, p.words));
      const at = findWords(all, c.words[1] - c.words[0] + 1, c.rev, 1), got = at === null ? null : takeWords(all, at);
      if (got !== null) said = { state: 'same', text: got.text, rev: revOf(got.text), divisions: [{ id: 'place', on: revOf(got.text), units: got.units }], moved: true };
    }
    if (said.state === 'same') return said;
    if (RANK[said.state] > RANK[best.state]) best = said;
  }
  return best;
}

/** How far a version may point at a version that points at a version. */
const DEEP = 5;
/** THE WORDS OF A CARRIER. Never other words than those that were meant: then it says what is the matter. */
export async function wordsOf(c: Carrier, ground: Ground, depth = 0): Promise<Words> {
  if (c.in === 'source') return wordsInSource(c, ground);
  const said = wordsAtOnce(c, ground, depth);
  if (said !== null) return said;
  /* a version that points into a book */
  const entry = ground.get(targetOf(c)), v = entry === undefined ? null : asWording(entry);
  return v === null ? missing('text') : within(await readVersion(v, ground, depth + 1), c as Extract<Carrier, { in: 'wording' }>);
}
const within = (said: Words, c: Extract<Carrier, { in: 'wording' }>): Words => (said.state === 'same' ? wordsOfText(said.text, said.divisions, c, c.units, c.words) : said);

/** The same without waiting, for a page that is drawn at once; `null`: a book has to be opened for it (`wordsOf`). */
export function wordsAtOnce(c: Carrier, ground: Ground, depth = 0): Words | null {
  if (c.in === 'source') return null;
  const entry = ground.get(c.entry);
  if (entry === undefined) return CLOSED;
  switch (c.in) {
    case 'quote': {
      const v = entry.kind === 'quote' ? asWording(entry) : null;
      return v?.text == null ? missing('text') : wordsOfText(v.text, v.divisions, c, undefined, c.words);
    }
    case 'liturgy': {
      const lit = liturgyText(entry.data);
      return lit === null ? missing('text') : wordsOfText(lit.text, lit.divisions, c, c.units, c.words);
    }
    case 'text': {
      const pieces = ownPieces(entry.data, c.field);
      if (pieces.length === 0) return missing('text');
      const range = c.words ?? (c.from === undefined || c.to === undefined ? undefined : wordsBetween(entry.data, c.from, c.to));
      return range === null ? missing('words') : wordsOfPieces(pieces, c, range, c.field);
    }
    case 'wording': {
      if (depth >= DEEP || entry.kind !== WORDING_KIND) return missing('text');
      const v = asWording(entry);
      if (v === null) return missing('text');
      const said = versionAtOnce(v, ground, depth + 1);
      return said === null ? null : within(said, c);
    }
  }
}

/** The words of a version, its own or those it points at, with every division that fits them. */
export const readVersion = async (v: Version, ground: Ground, depth = 0): Promise<Words> => versionAtOnce(v, ground, depth) ?? withOwn(v, await wordsOf(v.from!, ground, depth));
export function versionAtOnce(v: Version, ground: Ground, depth = 0): Words | null {
  if (v.text !== null) return { state: 'same', text: v.text, rev: v.rev, divisions: v.divisions.filter((d) => d.on === v.rev) };
  if (v.from === undefined) return missing('text');
  const said = wordsAtOnce(v.from, ground, depth);
  return said === null ? null : withOwn(v, said);
}
function withOwn(v: Version, said: Words): Words {
  if (said.state !== 'same') return said;
  const own = v.divisions.filter((d) => d.on === said.rev);
  return { ...said, divisions: [...own, ...said.divisions.filter((d) => own.every((o) => o.id !== d.id))] };
}

/** An entry as a version with its words; `null`: it carries none. */
export async function openVersionOf(id: string, ground: Ground): Promise<{ readonly version: Version; readonly words: Words } | null> {
  const entry = ground.get(id), version = entry === undefined ? null : asWording(entry, lookOn(ground));
  return version === null ? null : { version, words: await readVersion(version, ground) };
}

/** The works at which the places and the carrier of a version stand. */
export const worksOf = (v: Version): string[] => [...new Set(v.places.map((p) => p.work))];
export const editionRoot = (work: LibEntry): string => ids(work.data, 'editionOf')[0] ?? work.id;

/** What stands at a place of a book now, whole or some of its words: for an address that does not say which words it means. */
export async function readPlace(work: string, locator: string, ground: Ground, words?: WordRange, part?: string): Promise<{ readonly carrier: Extract<Carrier, { in: 'source' }>; readonly words: Words } | null> {
  for (const { manifest } of textsOfWork(ground.texts, work)) {
    const parts = partsAt(manifest, locator, part), opened = parts.length === 0 ? null : await openParts(ground, manifest, parts);
    const got = opened === null ? null : takeWords(piecesAt(opened, locator), words);
    if (got === null || got.text === '') continue;
    const mark = markOf(got.text);
    return { carrier: { in: 'source', work, locator, ...(part === undefined ? {} : { part }), ...(words === undefined ? {} : { words }), ...mark }, words: { state: 'same', text: got.text, rev: mark.rev, divisions: [{ id: 'place', on: mark.rev, units: got.units }] } };
  }
  return null;
}
/** Is a text of this book here at all? */
export const hasText = (work: string, ground: Ground): boolean => textsOfWork(ground.texts, work).length > 0;
/** The name of a part, for a place that has no other: a computed place, never one for a footnote. */
export const partLabel = (work: string, key: string, ground: Ground): string => textsOfWork(ground.texts, work).flatMap((t) => t.manifest.parts).find((p) => p.key === key)?.label ?? '';
