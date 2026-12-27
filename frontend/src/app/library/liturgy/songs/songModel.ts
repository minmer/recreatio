/**
 * 2026-12-27 — A SONG AND ITS MUSIC (documentation/LITURGY.md, „Songs"): the words stand in Liturgia (a hymn), a piece of music in the Library points at
 * them (`words`), its sheet music and its recordings point at the piece. Here they are found together, from either side; and the words an older piece
 * still holds itself (`lyrics`) become a document for the import of Liturgia.
 *
 * Pure — `scripts/app-songbook-check.mjs`.
 */
import { ids, str, type LibEntry } from '../../libraryKinds';
import { KIND } from '../schema';
import { LITURGY_FORMAT, LITURGY_VERSION } from '../liturgyJson';

export interface SongMusic { /** Every version of the words (texts of one work). */ readonly words: readonly LibEntry[]; readonly pieces: readonly LibEntry[]; readonly scores: readonly LibEntry[]; readonly recordings: readonly LibEntry[] }

const isType = (type: string) => (e: LibEntry): boolean => e.kind === 'work' && str(e.data, 'workType') === type;
const once = (list: readonly LibEntry[]): LibEntry[] => [...new Map(list.map((e) => [e.id, e])).values()];

/** All texts of the same song: the same work, in any collection open here. */
const versionsIn = (all: readonly LibEntry[], from: readonly LibEntry[]): LibEntry[] => {
  const works = new Set(from.map((e) => str(e.data, 'work_id')).filter((w) => w !== ''));
  return once([...from, ...(works.size === 0 ? [] : all.filter((e) => e.kind === KIND.text_resource && works.has(str(e.data, 'work_id'))))]);
};
function around(all: readonly LibEntry[], words: readonly LibEntry[], pieces: readonly LibEntry[]): SongMusic {
  const named = new Set(pieces.map((p) => p.id)), of = (type: string) => once(all.filter((e) => isType(type)(e) && ids(e.data, 'piece').some((p) => named.has(p))));
  return { words, pieces, scores: of('score'), recordings: of('recording') };
}
/** From the words. */
export function musicOfWords(all: readonly LibEntry[], text: LibEntry): SongMusic {
  const words = versionsIn(all, [text]), named = new Set(words.map((w) => w.id));
  return around(all, words, once(all.filter((e) => isType('piece')(e) && ids(e.data, 'words').some((w) => named.has(w)))));
}
/** From the piece. */
export function musicOfPiece(all: readonly LibEntry[], piece: LibEntry): SongMusic {
  const own = ids(piece.data, 'words');
  return around(all, versionsIn(all, all.filter((e) => e.kind === KIND.text_resource && own.includes(e.id))), [piece]);
}

/* -- The words of an older piece ---------------------------------------------------------------------- */

/** How a refrain is named in songbooks. */
const REFRAIN = /^\s*(?:ref(?:ren|rain)?|r|chorus|kehrvers)\s*[.:]+\s*:?\s*/i; // i18n-ignore — reads what stands in the song
const NUMBER = /^\s*(\d{1,2})\s*[.)]\s+/;

export interface SongUnit { readonly text: string; readonly end: 'line' | 'stanza'; readonly label?: string; readonly kind?: 'response' }
export interface SongText { readonly text: string; readonly layout: readonly SongUnit[]; readonly stanzas: number; readonly refrain: boolean }

/** Stanzas from blank lines, their numbers, the refrain once (named, or the same stanza standing several times). */
export function songOf(words: string): SongText {
  const blocks = words.replace(/\r/g, '').split(/\n[ \t]*\n/).map((b) => b.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '')).filter((b) => b.length > 0);
  const said = blocks.map((lines) => {
    const named = REFRAIN.test(`${lines[0]} `) || /^\s*(?:ref(?:ren|rain)?|chorus)\s*[.:]*\s*$/i.test(lines[0]); // i18n-ignore
    const number = NUMBER.exec(lines[0])?.[1];
    const first = named ? `${lines[0]} `.replace(REFRAIN, '').replace(/^\s*(?:ref(?:ren|rain)?|chorus)\s*[.:]*\s*$/i, '').trim() : lines[0].replace(NUMBER, ''); // i18n-ignore
    return { named, number, lines: [first, ...lines.slice(1)].filter((l) => l !== '') };
  });
  const same = (b: { readonly lines: readonly string[] }) => b.lines.join('\n').toLocaleLowerCase();
  const often = new Map<string, number>();
  for (const b of said) often.set(same(b), (often.get(same(b)) ?? 0) + 1);
  const seen = new Set<string>(), kept: { refrain: boolean; number?: string; lines: readonly string[] }[] = [];
  for (const b of said) {
    /* „Ref." alone: the refrain is sung here again. */
    if (b.lines.length === 0) continue;
    const refrain = b.named || ((often.get(same(b)) ?? 0) > 1 && said.length > 2);
    if (refrain && seen.has(same(b))) continue;
    seen.add(same(b));
    kept.push({ refrain, ...(b.number === undefined ? {} : { number: b.number }), lines: b.lines });
  }
  const verses = kept.filter((b) => !b.refrain).length;
  let n = 0;
  const layout = kept.flatMap((b): SongUnit[] => {
    if (!b.refrain) n += 1;
    const label = b.refrain ? 'Ref.' : verses > 1 ? b.number ?? String(n) : undefined;
    return b.lines.map((text, i) => ({ text, end: i === b.lines.length - 1 ? 'stanza' : 'line', ...(b.refrain ? { kind: 'response' as const } : {}), ...(i === 0 && label !== undefined ? { label } : {}) }));
  });
  return { text: kept.map((b) => b.lines.join('\n')).join('\n\n'), layout, stanzas: verses, refrain: kept.some((b) => b.refrain) };
}

export const slugOf = (title: string): string => title.replace(/[łŁ]/g, 'l').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'song'; // i18n-ignore — part of an identifier

export interface WordsPlan {
  readonly title: string;
  readonly words: string;
  readonly language: string;
  /** An edition that stands there, or a new one with its licence. */
  readonly edition: { readonly id: string } | { readonly title: string; readonly license: string };
  /** A song that stands there already: this is another version of it. */
  readonly work?: string;
}
/** The document the import of Liturgia reads, and the text the piece will point at. */
export function wordsDocument(plan: WordsPlan, taken: ReadonlySet<string>, provenance: string): { readonly id: string; readonly doc: Record<string, unknown> } {
  const free = (id: string): string => { if (!taken.has(id)) return id; for (let n = 2; ; n++) if (!taken.has(`${id}.${n}`)) return `${id}.${n}`; };
  const slug = slugOf(plan.title), song = songOf(plan.words);
  const work = plan.work ?? free(`song.${slug}`), id = free(`${work}.text`);
  const edition = 'id' in plan.edition ? plan.edition.id : free(`edition.${slugOf(plan.edition.title)}`);
  return { id, doc: { format: LITURGY_FORMAT, version: LITURGY_VERSION, provenance, entities: [
    ...('id' in plan.edition ? [] : [{ entity_type: 'text_edition', id: edition, title: plan.edition.title.trim(), language: plan.language, license: plan.edition.license.trim(), permitted_usage: ['private'] }]),
    ...(plan.work === undefined ? [{ entity_type: 'canonical_work', id: work, title: plan.title, work_type: 'hymn' }] : []),
    { entity_type: 'text_resource', id, title: plan.title, resource_type: 'hymn', work_id: work, edition_id: edition, language: plan.language, complete: true, text: song.text, layout: song.layout }
  ] } };
}
