/**
 * FORMS — AN ARRANGEMENT ON PAPER, ON A SCREEN, BY A LINK: its places as the one document everything of that kind is made from (`liturgy/show`), so the
 * booklet, the screen and "Together" are those that exist. It is made from the places alone, at the moment somebody asks.
 *
 * Every place is asked about its rights by itself (`rights/known.ts`, `rights/decide.ts`): the text, the version it points at, the book it stands in and
 * its part, the edition. What may not go stays here, and is named. A place whose words are other ones now, or are not settled, does not go either.
 * By a link go only texts of Liturgia, whose edition has its own yes for that, and own texts where this person writes: for others the service has no question.
 */
import { plainLines, wordsStep } from './outsideLines';
import { showOf } from '../../scriptorium/songbook/songbook';
import { openedLibraryWrites } from '../library';
import { str } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { roomById, storeById } from '../liturgy/rooms';
import { editionIn } from '../liturgy/show/share';
import { editionsOf, type From, type MusicAt, type ShowSource } from '../liturgy/show/source';
import { stepsOf, type ShowPart } from '../liturgy/show/steps';
import type { TextResource } from '../liturgy/schema';
import type { Line } from '../liturgy/text';
import { mayHave } from '../rights/decide';
import { knownFrom, type Known } from '../rights/known';
import { textsOfWork } from '../sourceText';
import { partsAt, type Ground } from '../versions/load';
import { storeOfEntry } from '../versions/names';
import type { Carrier } from '../versions/types';
import { asWording } from '../versions/version';
import type { Row } from './arrangement';
import { drawWords, readAtOnce } from './draw';
import { decideHere } from './rightsSlot';
import { nameOfPassage, readSaid, sourceOf, sourceWords } from './said';

export type Way = 'print' | 'screen' | 'link';
/** `rights`, `edition`: a record or the licence of the edition says no · `words`: not here, corrected since, or not settled · `link`: nobody could say yes for it. */
export type Stays = 'rights' | 'edition' | 'words' | 'link';
export interface Out { readonly source: ShowSource | null; readonly stays: readonly { readonly row: Row; readonly why: Stays }[] }

/** Everything whose rights speak about these words. A passage of a book is asked about the part it stands in, not about the strictest part of the whole book. */
function mayGo(from: Carrier, ground: Ground, known: Known, use: 'print' | 'live'): boolean {
  const yes = (id: string): boolean => mayHave(known.of(id), 'me', use).may;
  if (from.in === 'source') {
    return yes(from.work) && textsOfWork(ground.texts, from.work).every(({ entry, manifest }) => yes(entry.id) && partsAt(manifest, from.locator, from.part).every((p) => mayHave(known.part(entry.id, p.id), 'me', use).may));
  }
  return mayHave(known.carried(from), 'me', use).may;
}
const libraryOf = (entry: string): string => storeOfEntry(entry)?.libraryId ?? '';
const editionPrints = (f: From): boolean => f.edition === undefined || editionIn(storeById(f.libraryId), f.edition)?.edition.permitted_usage.includes('print') === true;
const kindOf = (r: TextResource | null, lines: readonly Line[]): TextResource['resource_type'] =>
  (r !== null ? r.resource_type : lines.some((l) => l.gap === 'line' || l.second === true) ? 'psalm' : lines.some((l) => l.gap === 'stanza') ? 'hymn' : 'other');

export async function outOf(title: string, rows: readonly Row[], ground: Ground, way: Way, choices: Readonly<Record<string, string>> = {}): Promise<Out> {
  /* only the records: what the licence of an edition says is asked by itself, for paper here and for a link in the window of the link */
  const use = way === 'print' ? 'print' as const : 'live' as const, known = knownFrom({ entries: loadedStores().flatMap((s) => [...s.all()]), older: false });
  const parts: ShowPart[] = [], from = new Map<string, From>(), music: MusicAt[] = [], stays: { row: Row; why: Stays }[] = [];
  let before: string[] = [], language = '';
  /* An edition asked for its yes, and its own record. */
  const editionsGo = (all: readonly From[]): Stays | null => {
    if (way === 'print' && !all.every(editionPrints)) return 'edition';
    return all.every((f) => { const e = f.edition === undefined ? null : editionIn(storeById(f.libraryId), f.edition); return e === null || mayHave(known.of(e.entryId), 'me', use).may; }) ? null : 'rights';
  };
  const put = (made: readonly ShowPart[], sources: readonly From[], texts: readonly MusicAt[]): void => {
    const [first, ...rest] = made as readonly [ShowPart, ...ShowPart[]], at = parts.length;
    /* headings and instructions stand before what follows them */
    parts.push({ ...first, steps: first.steps.map((s, i) => (i === 0 && before.length > 0 ? { ...s, notes: [...before, ...(s.notes ?? [])] } : s)) }, ...rest);
    before = [];
    for (const f of sources) from.set(`${f.libraryId}/${f.edition ?? ''}/${f.entry ?? ''}`, f);
    music.push(...texts.map((m) => ({ ...m, part: m.part + at })));
  };
  for (const row of rows) {
    const no = (why: Stays): void => { stays.push({ row, why }); };
    const numbered = row.number === '' ? {} : { number: row.number };
    /* on paper a heading stands by itself, and an instruction under what was before; on a screen both stand over what follows */
    if (row.block === 'heading') { if (row.title !== '') { if (way === 'print') parts.push({ title: row.title, steps: [] }); else before.push(row.title); } continue; }
    if ('line' in row) {
      const said = plainLines(row.line), last = parts[parts.length - 1], aside = row.block === 'rubric';
      if (aside && (way !== 'print' || last === undefined)) { before.push(...said); continue; }
      if (said.length === 0) continue;
      const steps = said.map((x, i) => ({ ...wordsStep(x, aside), ...(i === 0 && before.length > 0 ? { notes: before } : {}) }));
      before = [];
      if (last === undefined) parts.push({ title: said[0]!.slice(0, 60), steps }); else parts[parts.length - 1] = { ...last, steps: [...last.steps, ...steps] };
      continue;
    }
    if (row.block === 'gone') { no('words'); continue; }
    if (row.block === 'hour') {
      const made = showOf('', [row.item], roomById, choices).source, texts = (made?.music ?? []).flatMap((m) => (m.text === undefined ? [] : [m]));
      if (made === null) { no('words'); continue; }
      const why = editionsGo(made.from) ?? (texts.every((m) => { const id = storeById(m.libraryId)?.all().find((e) => e.kind === 'lit_text' && e.data.id === m.text)?.id; return id === undefined || mayHave(known.of(id), 'me', use).may; }) ? null : 'rights');
      if (why !== null) { no(why); continue; }
      language ||= made.doc.language;
      put(made.doc.parts, made.from, made.music ?? []);
      continue;
    }
    const said = await readSaid(row.from, ground, row.follows === true), c = said.from;
    const drawn = drawWords({ from: c, ...(row.division === undefined ? {} : { division: row.division }) }, said.words, said.r, (one) => readAtOnce(one, ground) ?? { words: { state: 'closed' }, r: null });
    if (row.loose === true || drawn.state !== 'same') { no('words'); continue; }
    const entry = c.in === 'source' ? undefined : ground.get(c.entry), book = sourceOf(c, ground);
    if (decideHere({ from: c, ...(entry === undefined ? {} : { entry }), ...(book === undefined ? {} : { source: book }), there: true, use }).step !== 1 || !mayGo(c, ground, known, use)) { no('rights'); continue; }
    const libraryId = c.in === 'source' ? '' : libraryOf(c.entry), index = roomById(libraryId)?.index;
    const sources: From[] = c.in === 'liturgy' && said.r !== null && index !== undefined ? editionsOf(said.r, index).map((edition) => ({ libraryId, edition })) : c.in === 'text' ? [{ libraryId, entry: c.entry }] : [];
    if (way === 'link' && (sources.length === 0 || (c.in === 'text' && !openedLibraryWrites(libraryId)))) { no('link'); continue; }
    const closed = editionsGo(sources);
    if (closed !== null) { no(closed); continue; }
    const steps = stepsOf(drawn.lines, kindOf(said.r, drawn.lines)), where = c.in === 'liturgy' || c.in === 'text' ? '' : sourceWords(c, ground);
    if (steps.length === 0) { no('words'); continue; }
    language ||= (said.r?.language ?? (entry === undefined ? '' : asWording(entry)?.lang ?? str(entry.data, 'language'))).split('-')[0]!;
    put([{ title: nameOfPassage(row, ground), ...numbered, steps: where === '' ? steps : [...steps, wordsStep(where, true)] }], sources, said.r === null || c.in !== 'liturgy' ? [] : [{ part: 0, libraryId, text: said.r.id }]);
  }
  /* an instruction at the end has nothing after it to stand before */
  const last = parts[parts.length - 1];
  if (before.length > 0 && last !== undefined) parts[parts.length - 1] = { ...last, steps: [...last.steps, ...before.map((x) => wordsStep(x, true))] };
  return { source: parts.every((p) => p.steps.length === 0) ? null : { doc: { v: 1, title, language, parts }, from: [...from.values()], music }, stays };
}
