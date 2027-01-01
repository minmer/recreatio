/**
 * FORMS — ONE READER FOR EVERY PASSAGE. It takes a passage of an exact version, asks for its words (`versions/load.ts`) and draws them with the
 * division reader every version has (`versions/divide.ts`): verse and half verse, two choirs, stanzas, refrain, `*` and `†`, roles, headings.
 *
 * A text of Liturgia says besides how it is said (`Said`): a psalm is no hymn, a responsory is an exchange, a prayer begins with "Let us pray", an
 * ending holds only on some days. That is read from the entry itself. Everything else that carries words (a passage of a book, a quotation, an own
 * text) is drawn by its division alone.
 *
 * Other words than those that were meant are never drawn: then the part says what is the matter. Pure.
 */
import { strophes, withVariant } from '../liturgy/compose';
import type { LibEntry } from '../libraryKinds';
import { placeText } from '../liturgy/resources';
import type { TextResource, Unit } from '../liturgy/schema';
import { inStanzas, layoutOf, modeOf, nextChoir, performanceLines, type Line, type Mode } from '../liturgy/text';
import { divisionLines, modeOfUnits, plainUnits } from '../versions/divide';
import { wordsAtOnce, type Ground } from '../versions/load';
import { revOf } from '../versions/revision';
import { targetOf, type Carrier, type Division, type VUnit, type Words } from '../versions/types';
import type { FormPart } from './hour';

type Same = Extract<Words, { state: 'same' }>;
export type DrawnPart =
  | { readonly state: 'same'; readonly lines: readonly Line[] }
  | Exclude<Words, { state: 'same' }>;

/* -- How a text of Liturgia is said --------------------------------------------------------------------------------------------------- */

const saidOf = new WeakMap<object, TextResource | null>();
/** The text of Liturgia in an entry, as it is read; `null`: there is none. */
export function said(entry: LibEntry | undefined): TextResource | null {
  if (entry === undefined || entry.kind !== 'lit_text') return null;
  let had = saidOf.get(entry.data);
  if (had === undefined) {
    const { raw } = placeText(Object.fromEntries(Object.entries(entry.data).filter(([k]) => !k.startsWith('_'))));
    had = raw.entity_type === 'text_resource' && typeof raw.text === 'string' ? raw as unknown as TextResource : null;
    saidOf.set(entry.data, had);
  }
  return had;
}

/* -- Words and units that are not the whole text ---------------------------------------------------------------------------------------- */

/** Some units on their own, as a text without anything between them that is not said. */
function alone(text: string, units: readonly Unit[]): { readonly text: string; readonly units: VUnit[] } {
  let out = '';
  const moved = units.map((u): VUnit => { const at = out === '' ? 0 : out.length + 1; out += `${out === '' ? '' : ' '}${text.slice(u.at, u.to)}`; return { ...u, at, to: out.length }; });
  return { text: out, units: moved };
}

/** Divided as asked; words whose division was made for other words are shown in their own paragraphs, not under a division that does not fit. */
function lines(text: string, units: readonly VUnit[], how: Parameters<typeof divisionLines>[3] & { mode: Mode }): Line[] {
  const rev = revOf(text), division: Division = { id: 'said', on: rev, units };
  return divisionLines(text, rev, division, how) ?? divisionLines(text, rev, { ...division, units: plainUnits(text) }, { ...how, sung: false }) ?? [];
}

const partOf = (words: Same, id: string | undefined): readonly VUnit[] | undefined => words.divisions.find((d) => d.id === (id ?? 'layout'))?.units ?? (id === undefined ? undefined : words.divisions.find((d) => d.id === 'layout')?.units);

/** Whole text: do its stanzas keep it from being said by two choirs? Asked of the whole, also where only one of them stands here. */
const turns = (r: TextResource, division: string | undefined): 1 | 'none' => (inStanzas(layoutOf(r, division)) ? 'none' : 1);

/* -- One part ------------------------------------------------------------------------------------------------------------------------- */

type Choir = 1 | 2 | 'none';
/** The words of a part, once they are read. `r`: how the text is said, for a text of Liturgia; `begins`: the choir whose turn it is (after a psalm). */
export function drawWords(p: Omit<FormPart, 'kind'> & { readonly kind?: FormPart['kind'] }, words: Words, r: TextResource | null, look: (c: Carrier) => { words: Words; r: TextResource | null }, begins: Choir = 1): DrawnPart {
  if (words.state !== 'same') return words;
  if (r === null) return { state: 'same', lines: ofVersion(words, p) };
  const whole: VUnit[] = [{ at: 0, to: words.text.length }], units = partOf(words, p.division) ?? whole;
  if (p.kind === 'antiphon' || p.kind === 'antiphon_repeat') return { state: 'same', lines: lines(words.text, units, { mode: 'prose', repeat: p.kind === 'antiphon_repeat' }) };
  if (p.kind === 'doxology') return { state: 'same', lines: lines(words.text, units, { mode: 'verse', choir: begins }) };

  const mode = modeOf(r.resource_type), notes: NonNullable<TextResource['notes']> = [...(p.part === undefined ? [] : [{ type: 'part' as const, text: p.part, at: 'start' }]), ...(r.notes ?? [])];
  const intro: Line[] = r.intro_formula === undefined || p.stanza !== undefined ? [] : [{ kind: 'text', role: 'presider', segs: [{ text: r.intro_formula, style: 'bold' }] }];
  if (p.from.in === 'liturgy' && p.from.units === undefined && p.from.words === undefined && p.variant === undefined && (r.performance?.length ?? 0) > 0) {
    const own: TextResource = { ...r, text: words.text, notes };
    const other = (id: string): TextResource | undefined => {
      const c = p.between?.[id], got = c === undefined ? undefined : look(c);
      return got === undefined || got.words.state !== 'same' || got.r === null ? undefined : { ...got.r, text: got.words.text };
    };
    return { state: 'same', lines: [...intro, ...performanceLines(own, r.performance!, other)] };
  }
  let text = words.text, mine: readonly Unit[] = units, choir = turns(r, p.division);
  if (p.variant !== undefined) {
    const v = r.variants?.find((x) => x.id === p.variant!.id);
    if (v === undefined) return { state: 'missing', why: 'unit' };
    if (revOf(v.text) !== p.variant.rev) return { state: 'changed', now: v.text };
    ({ text, units: mine } = withVariant({ text }, mine, v));
  }
  if (p.stanza !== undefined) {
    const one = strophes(mine)[p.stanza];
    if (one === undefined) return { state: 'missing', why: 'unit' };
    mine = one;
  }
  const it = alone(text, mine);
  return { state: 'same', lines: [...intro, ...lines(it.text, it.units, { mode, notes: p.stanza === undefined || p.stanza === 0 ? notes : [], choir, sung: mode === 'stanza' && p.stanza === undefined })] };
}

/** Any other version: its own division, else its paragraphs. The numbers of a breviary count strophes, so they are not shown as verses. */
function ofVersion(words: Same, p: { readonly division?: string }): Line[] {
  const d = words.divisions.find((x) => x.id === p.division) ?? words.divisions[0], units = d?.units ?? plainUnits(words.text);
  const mode = modeOfUnits(units), sung = mode === 'stanza' && units.some((u) => u.kind === 'response');
  return lines(words.text, units, { mode, sung, ...(units.some((u) => u.end === 'mediant') && !units.some((u) => u.role === 'choir1' || u.role === 'choir2') ? {} : { choir: 'none' as const }) });
}

/** What a carrier says, at once; `null`: a book has to be opened for it. */
export const readAtOnce = (c: Carrier, ground: Ground): { readonly words: Words; readonly r: TextResource | null } | null => {
  const words = wordsAtOnce(c, ground);
  return words === null ? null : { words, r: c.in === 'liturgy' ? said(ground.get(targetOf(c))) : null };
};

/** The parts of one place of an hour, drawn at once. After a psalm the doxology goes on with the choir whose turn it is. */
export function drawPlace(parts: readonly FormPart[], ground: Ground): DrawnPart[] {
  const look = (c: Carrier) => readAtOnce(c, ground) ?? { words: { state: 'closed' as const }, r: null };
  const one = (p: FormPart, begins?: Choir): DrawnPart => { const { words, r } = look(p.from); return drawWords(p, words, r, look, begins); };
  return parts.map((p) => {
    if (p.kind !== 'doxology') return one(p);
    const main = parts.find((x) => x.kind === 'main'), r = main === undefined ? null : look(main.from).r;
    if (main === undefined || r === null || turns(r, main.division) === 'none') return one(p, 'none');
    /* the whole psalm counts, also where it is said stanza by stanza */
    const { stanza: _, ...psalm } = main, all = one(psalm);
    return one(p, all.state === 'same' ? nextChoir(all.lines) : 1);
  });
}
