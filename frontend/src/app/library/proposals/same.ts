/**
 * PROPOSALS — TEXTS THAT SEEM TO BE THE SAME. Nothing is compared here a second time: equal and similar words come from `versions/equal.ts`, places
 * from `locations.ts`, books from `libraryDuplicates.ts`. This file only gathers what they find into groups and leaves out what is joined already.
 */
import { anyBible } from './bibles';
import { duplicatePairs } from '../libraryDuplicates';
import { ids, str, type LibEntry } from '../libraryKinds';
import { parsePlace, workOptions, type Span } from '../locations';
import { equalIndex, findEqual, passageLike, type EqualIndex } from '../versions/equal';
import { countWords } from '../versions/carrier';
import { readCarrier } from '../versions/types';
import { asWording, liturgyText, ownPieces } from '../versions/version';
import { proposal } from './make';
import { firstWords, memberOf, type Going, type Member, type Proposal, type Shelf, type Thing } from './model';

/** Fewer words than this are said everywhere ("Amen", "Alleluia") and mean nothing. */
const LEAST = 4;
/** What is asked for by its words: short things somebody wrote down. A long text is only looked through. */
const ASKED = new Set(['quote', 'wording']);
/** Two sentences need this much in common before somebody is troubled with them unasked (the page of a text already proposes from 0.55). */
const ALIKE = 0.7;

/** Who belongs together already. */
export class Ties {
  private readonly up = new Map<string, string>();
  root(id: string): string {
    let at = id.toLowerCase();
    for (let next = this.up.get(at); next !== undefined; next = this.up.get(at)) at = next;
    return at;
  }
  tie(a: string, b: string): void { const x = this.root(a), y = this.root(b); if (x !== y) this.up.set(x, y); }
}
/** Versions name their text, a pointer names what it points at, texts of Liturgia their work, editions their original. */
export function tiesOf(things: readonly Thing[], isWork: (id: string) => boolean): Ties {
  const ties = new Ties();
  for (const e of things) {
    if (e.kind === 'wording') {
      const from = readCarrier(e.data.from);
      for (const id of [...ids(e.data, 'of'), ...ids(e.data, 'translates'), ...(from === null || from.in === 'source' ? [] : [from.entry])]) ties.tie(e.id, id);
    } else if (e.kind === 'lit_text') { for (const id of ids(e.data, '_refs')) if (isWork(id)) ties.tie(e.id, id); }
    else if (e.kind === 'work') for (const id of ids(e.data, 'editionOf')) ties.tie(e.id, id);
  }
  return ties;
}

const keyOf = (spans: readonly Span[]): string => spans.map((s) => `${s.from.join('.')}-${s.to.join('.')}`).join(';');
const PSALMS = 23;
const psalmIn = (spans: readonly Span[]): number | null => (spans.length === 1 && spans[0]!.from.length === 2 && spans[0]!.from[0] === PSALMS && spans[0]!.from[1] === spans[0]!.to[1] ? spans[0]!.from[1] : null);

const textOf = (shelf: Shelf, e: LibEntry): string => (e.kind === 'lit_text' ? liturgyText(e.data)?.text ?? '' : asWording(e, shelf.look)?.text ?? '');
export function textMember(shelf: Shelf, e: Thing): Member {
  const place = placeOf(shelf, e), words = firstWords(textOf(shelf, e));
  /* a quotation is called by its own words: once is enough */
  return memberOf(shelf, e, { ...(shelf.title(e).startsWith(words.replace(/ …$/, '')) ? {} : { words }), ...(place === '' ? {} : { place }) });
}
function placeOf(shelf: Shelf, e: Thing): string {
  if (e.kind === 'lit_text') return str(e.data, 'biblical_reference') || str(e.data, 'reference');
  const work = ids(e.data, 'work')[0], book = work === undefined ? undefined : shelf.get(work);
  return [book === undefined ? '' : shelf.title(book), str(e.data, 'locator')].filter(Boolean).join(', ');
}

/** What joining a group costs: the text itself, unless there is one, and a pointer for whatever is no version yet. */
const newOnes = (all: readonly Thing[]): number => (all.some((e) => e.kind === 'wording' && ids(e.data, 'of').length > 0) ? 0 : 1) + all.filter((e) => e.kind !== 'wording').length;
const mine = (shelf: Shelf, all: readonly Thing[]): boolean => all.some((e) => shelf.homeOf(e.id)?.leads === true);

/** What is found at once, and the slow part, which asks for every sentence by itself: it is done when all the rest stands there already. */
export interface Same { readonly found: Proposal[]; readonly similar: (going: Going) => Promise<Proposal[]> }
export async function sameTexts(shelf: Shelf, going: Going): Promise<Same> {
  const out: Proposal[] = [], isLitWork = (id: string) => shelf.get(id)?.kind === 'lit_work';
  const ties = tiesOf(shelf.things, isLitWork);
  const apart = (all: readonly Thing[]): boolean => new Set(all.map((e) => ties.root(e.id))).size > 1;
  const fits = (all: readonly Thing[]): boolean => all.length > 1 && mine(shelf, all) && apart(all);

  /* 1. the same words */
  const none: Same = { found: out, similar: async () => [] };
  const index: EqualIndex = await equalIndex(shelf.things, () => going.on().then(() => undefined), going.stopped);
  if (!(await going.on())) return none;
  const words = new Ties(), byWords = new Map<string, Set<Thing>>(), alike = [...index.keys.values(), ...index.loose.values()].filter((list) => list.length > 1);
  for (const list of alike) for (const e of list) words.tie(e.id, list[0]!.id);
  for (const list of alike) for (const e of list) { const at = words.root(e.id), set = byWords.get(at) ?? new Set<Thing>(); set.add(e as Thing); byWords.set(at, set); }
  for (const set of byWords.values()) {
    if (!(await going.on())) return none;
    const all = [...set];
    if (!fits(all)) continue;
    const text = all.map((e) => textOf(shelf, e)).find((t) => t !== '') ?? '';
    if (text.split(/\s+/).length < LEAST) continue;
    out.push(proposal('same', 'sameWords', firstWords(text), all.map((e) => textMember(shelf, e)), { sure: true, count: newOnes(all), ways: ['joinWords'] }));
    for (const e of all) ties.tie(e.id, all[0]!.id);
  }

  /* 2. the same place of Scripture: a psalm in every edition, another place where two texts of it stand */
  const psalmOf = new Map<string, number>(), places = new Map<string, { readonly spans: readonly Span[]; readonly at: string; readonly all: Set<Thing> }>();
  for (const e of shelf.things) {
    if (e.kind !== 'lit_work' || str(e.data, 'work_type') !== 'psalm') continue;
    const n = Number((e.data.numbering_systems as { hebrew?: unknown } | undefined)?.hebrew);
    if (Number.isInteger(n) && n > 0) psalmOf.set(e.id.toLowerCase(), n);
  }
  const put = (e: Thing, spans: readonly Span[], at: string) => { if (spans.length === 0) return; const key = keyOf(spans), had = places.get(key); if (had === undefined) places.set(key, { spans, at, all: new Set([e]) }); else had.all.add(e); };
  const isBible = (id: string | undefined): Thing | undefined => { const w = id === undefined ? undefined : shelf.get(id); return w?.kind === 'work' && str(w.data, 'workType') === 'bible' ? w : undefined; };
  for (const e of shelf.things) {
    if (!(await going.on())) return none;
    if (e.kind === 'lit_text') {
      const at = str(e.data, 'biblical_reference') || str(e.data, 'reference'), spans = at === '' ? [] : parsePlace(at, 'bible').spans;
      if (spans.length > 0) { put(e, spans, at); continue; }
      const n = ids(e.data, '_refs').map((id) => psalmOf.get(id.toLowerCase())).find((x) => x !== undefined);
      if (n !== undefined) put(e, [{ from: [PSALMS, n], to: [PSALMS, n] }], `Ps ${n}`); // i18n-ignore — how a place of Scripture is written
    } else if (e.kind === 'quote') {
      const book = isBible(ids(e.data, 'work')[0]), at = str(e.data, 'locator');
      if (book !== undefined && at !== '') put(e, parsePlace(at, 'bible', workOptions(book.data)).spans, at);
    } else if (e.kind === 'wording') {
      for (const p of asWording(e, shelf.look)?.places ?? []) { const book = isBible(p.work); if (book !== undefined && p.locator !== '') { put(e, parsePlace(p.locator, 'bible', workOptions(book.data)).spans, p.locator); break; } }
    }
  }
  const bibles = anyBible(shelf);
  for (const { spans, at, all } of places.values()) {
    if (!(await going.on())) return none;
    const psalm = psalmIn(spans), have = [...all];
    const told = new Set(have.flatMap((e) => (e.kind === 'wording' ? (asWording(e, shelf.look)?.places ?? []).map((p) => p.work.toLowerCase()) : ids(e.data, 'work').map((id) => id.toLowerCase()))));
    const editions = psalm === null ? [] : bibles.with(spans).filter((b) => !told.has(b.id.toLowerCase()));
    if (have.length + editions.length < 2 || !mine(shelf, [...have, ...editions]) || (editions.length === 0 && !apart(have))) continue;
    const name = psalm === null ? at : `Ps ${psalm}`; // i18n-ignore — how a place of Scripture is written
    out.push(proposal('same', psalm === null ? 'samePlace' : 'samePsalm', name, [...have.map((e) => textMember(shelf, e)), ...editions.map((b) => memberOf(shelf, b, { place: name }))],
      { sure: psalm !== null, count: newOnes(have) + editions.length, ways: ['joinText'] }));
    for (const e of have) ties.tie(e.id, have[0]!.id);
  }

  /* 3. the same book twice, or in several editions: asked once as it stands and once without its year and edition */
  const books = shelf.things.filter((e) => e.kind === 'work' && !['piece', 'score', 'recording', 'album', 'periodical'].includes(str(e.data, 'workType')));
  const bare = books.map((e) => ({ id: e.id, kind: e.kind, data: { ...e.data, year: '', edition: '' } }));
  if (!(await going.on())) return none;
  const pairs = [...duplicatePairs(books), ...duplicatePairs(bare)], groups = new Ties(), sure = new Set<string>();
  for (const p of pairs) if (ties.root(p.a) !== ties.root(p.b)) { groups.tie(p.a, p.b); if (p.sure) { sure.add(p.a.toLowerCase()); sure.add(p.b.toLowerCase()); } }
  const byGroup = new Map<string, Thing[]>();
  for (const e of books) { const at = groups.root(e.id); byGroup.set(at, [...byGroup.get(at) ?? [], e]); }
  for (const all of byGroup.values()) {
    if (!fits(all)) continue;
    out.push(proposal('same', 'sameBook', shelf.title(all[0]!), all.map((e) => memberOf(shelf, e, { place: [str(e.data, 'edition'), str(e.data, 'year')].filter(Boolean).join(', ') })),
      { sure: all.some((e) => sure.has(e.id.toLowerCase())), count: all.length - 1, ways: ['joinBook'] }));
  }

  return { found: out, similar: async (going) => {
    /* 4. mostly the same words: a sentence quoted from memory, another translation of it, a passage inside an own text */
    const like: Proposal[] = [], seen = new Set<string>(), asked = shelf.things.filter((e) => ASKED.has(e.kind) && shelf.homeOf(e.id)?.leads === true);
    for (const [i, e] of asked.entries()) {
      if (!(await going.on())) return like;
      going.at?.(i, asked.length);
      if (seen.has(e.id)) continue;
      const text = textOf(shelf, e);
      if (text === '') continue;
      const found = findEqual(index, text, new Set([e.id]));
      const near = [...found.close, ...found.like].filter((x) => x.like >= ALIKE && ties.root(x.entry.id) !== ties.root(e.id) && !seen.has(x.entry.id)).flatMap(({ entry }): { e: Thing; words: string }[] => {
        const it = shelf.get(entry.id);
        if (it === undefined) return [];
        if (entry.kind !== 'text' && entry.kind !== 'delivery') return [{ e: it, words: firstWords(textOf(shelf, it)) }];
        const pieces = ownPieces(entry.data, entry.kind === 'text' ? 'body' : 'transcript'), range = passageLike(pieces, text);
        if (range === null || range[1] - range[0] + 1 >= countWords(pieces)) return [];
        const flat = pieces.flatMap((p) => p.spans.map(([a, b]) => p.raw.slice(a, b)));
        return [{ e: it, words: firstWords(flat.slice(range[0] - 1, range[1]).join(' ')) }];
      });
      if (near.length === 0) continue;
      for (const x of [e, ...near.map((l) => l.e)]) seen.add(x.id);
      const all = [e, ...near.map((l) => l.e)];
      like.push(proposal('same', 'similar', firstWords(text), [textMember(shelf, e), ...near.map((l) => ({ ...textMember(shelf, l.e), words: l.words }))], { sure: false, count: newOnes(all), ways: ['joinText'] }));
    }
    return like;
  } };
}
