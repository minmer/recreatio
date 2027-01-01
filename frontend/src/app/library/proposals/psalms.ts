/**
 * PROPOSALS — PSALMS QUOTED WITH THE NUMBER OF THE OTHER COUNTING. Until 2027-01-01 words marked in a Bible with the Greek counting were stored with
 * the Hebrew number: the words of its Ps 22 as "Ps 23", which in that Bible is the next psalm. Where the text lies here, the words of the quotation are
 * looked for in both psalms: only in the one before, then it is certain. Where that cannot be seen, it is a list to go through by hand.
 */
import { t } from '../../core/i18n';
import { ids, str } from '../libraryKinds';
import { formatPlace, greekPlace, overlap, parsePlace, workOptions, type Place, type Span } from '../locations';
import { findBlocks, plainOfText, readManifest, readPart, textOptions } from '../sourceText';
import { looseFormsOf } from '../versions/revision';
import { proposal } from './make';
import { firstWords, memberOf, type Collection, type Going, type Member, type Proposal, type Shelf, type Thing } from './model';

/** The order number of the Psalms in `locations.ts`, and how many words a psalm must share with a quotation to be told from another one. */
const PSALMS = 23, LEAST = 3;
/** The whole psalms in which a place lies. */
const whole = (place: Place): Place => ({ ...place, pages: [], spans: place.spans.map((s): Span => ({ from: s.from.slice(0, 2), to: s.to.slice(0, 2) })) });

interface Asked { readonly quote: Thing; readonly said: string; /** As the work counts. */ readonly stored: Place; /** As it was meant, if the number is the other one. */ readonly meant: Place; readonly at: string }
function askedOf(quote: Thing): Asked | null {
  const said = str(quote.data, 'locator'), stored = parsePlace(said, 'bible', { psalms: 'greek' }), meant = parsePlace(said, 'bible');
  /* "Ps 22(23)" names both numbers: nobody mixed them up */
  if (meant.spans.length === 0 || meant.spans.some((s) => s.from[0] !== PSALMS || s.from.length < 2 || s.marks?.other !== undefined)) return null;
  const own = greekPlace(meant), at = own === null ? '' : formatPlace(own);
  return at === '' || at === formatPlace(meant) ? null : { quote, said, stored, meant, at };
}

/** The words of whole psalms of one work, read psalm by psalm; what was opened for it is closed again. */
function reader(shelf: Shelf, work: string) {
  const texts = shelf.collections.flatMap((c: Collection) => c.store.ownTexts(work).map((e) => ({ store: c.store, manifest: readManifest(e.data) }))).filter((x) => x.manifest.scheme === 'bible');
  return async (place: Place): Promise<string | null> => {
    for (const { store, manifest } of texts) {
      const options = textOptions(manifest.edition), parts = manifest.parts.filter((p) => {
        if (p.first === undefined) return true;
        const a = parsePlace(p.first, 'bible', options).spans[0], b = parsePlace(p.last ?? p.first, 'bible', options).spans.slice(-1)[0];
        return a !== undefined && b !== undefined && place.spans.some((s) => overlap({ from: a.from, to: b.to }, s));
      }).map((p) => p.id);
      const shut = parts.filter((id) => !store.heavyIsOpen(id)), loaded = await store.heavyMany(parts);
      const words = loaded.flatMap((e) => { const blocks = e === null ? [] : readPart(e.data).blocks; return findBlocks(blocks, place, 'bible', manifest.edition).map((i) => [blocks[i]!.text ?? '', ...(blocks[i]!.items ?? [])].map(plainOfText).join(' ')); });
      store.closeHeavy(shut);
      if (words.length > 0) return ` ${looseFormsOf(words.join(' ')).join(' ')} `;
    }
    return null;
  };
}

/** What was left out of a quotation stands between its pieces. */
const piecesOf = (text: string): string[][] => plainOfText(text).split(/\[?(?:…|\.{3})\]?/u).map(looseFormsOf).filter((w) => w.length > 0);
const holds = (words: string | null, pieces: readonly (readonly string[])[]): boolean => words !== null && pieces.every((p) => words.includes(` ${p.join(' ')} `));

export async function shiftedPsalms(shelf: Shelf, going: Going): Promise<Proposal[]> {
  const works = new Map<string, Asked[]>(), out: Proposal[] = [], look: Member[] = [];
  for (const e of shelf.things) {
    if (!(await going.on())) return out;
    if (e.kind !== 'quote' || shelf.homeOf(e.id)?.leads !== true) continue;
    const work = ids(e.data, 'work')[0], data = work === undefined ? undefined : shelf.get(work)?.data;
    if (data === undefined || workOptions(data).psalms !== 'greek') continue;
    const asked = askedOf(e);
    if (asked !== null) works.set(work!, [...works.get(work!) ?? [], asked]);
  }
  const all = [...works.values()].reduce((n, list) => n + list.length, 0);
  let done = 0;
  for (const [work, list] of works) {
    const read = reader(shelf, work), kept = new Map<string, string | null>();
    const psalm = async (place: Place): Promise<string | null> => {
      const at = whole(place), key = JSON.stringify(at.spans);
      if (!kept.has(key)) kept.set(key, await read(at));
      return kept.get(key)!;
    };
    for (const { quote, said, stored, meant, at } of list) {
      if (!(await going.on())) return out;
      const text = str(quote.data, 'text'), pieces = piecesOf(text), enough = pieces.reduce((n, p) => n + p.length, 0) >= LEAST;
      const right = enough && holds(await psalm(stored), pieces), before = enough && !right && holds(await psalm(meant), pieces);
      going.at?.(done += 1, all);
      if (right) continue;
      const member = (place: string): Member => memberOf(shelf, quote, { place, ...(shelf.title(quote).startsWith(firstWords(text).replace(/ …$/, '')) ? {} : { words: firstWords(text) }) });
      if (before) out.push(proposal('psalms', 'psalmShift', at, [member(said)], { sure: true, ways: ['rightPsalm'] }));
      else look.push(member(t('proposals.psalmAsked', { said, at })));
    }
  }
  if (look.length > 0) out.push(proposal('psalms', 'psalmLook', '', look, { ways: ['rightPsalm'], wide: true }));
  return out;
}
