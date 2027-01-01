/**
 * FORMS BY DATE — AN HOUR OF THE BREVIARY AS A FORM. The calendar and the rules stay where they are: `composeOffice` says what is prayed on a day,
 * unchanged and for both. This file turns its answer into a form: places in order, and at every place passages of exact versions (`Carrier`). No word
 * is copied, not even the drawn lines of the present breviary are looked at; the reader (`draw.ts`) fetches the words of each passage and divides them.
 *
 *   the whole text, or its verses by name (`units`), of which wording (`rev`)
 *   which of its divisions; the other ending for this day; one stanza where the antiphon comes back after each
 *
 * Pure. Check: `scripts/app-forms-hours-check.mjs`, which compares every line with the present breviary.
 */
import type { Composition, SlotChoice } from '../liturgy/compose';
import { layoutOf } from '../liturgy/text';
import type { LitEntity, TextResource } from '../liturgy/schema';
import { takeUnits, unitName } from '../versions/carrier';
import { revOf } from '../versions/revision';
import type { Carrier } from '../versions/types';
import { psalmsOf } from './fetched';

export interface FormPart {
  readonly kind: 'main' | 'antiphon' | 'antiphon_repeat' | 'doxology';
  readonly from: Carrier;
  /** Which of the divisions of that text; without it its first. */
  readonly division?: string;
  /** Another ending (or stanza) that holds on this day, and which wording of it. */
  readonly variant?: { readonly id: string; readonly rev: string };
  /** Only this stanza (from 0): the antiphon comes back after each. */
  readonly stanza?: number;
  /** Other texts said in between (the answer of all in a responsory), by their names in Liturgia. */
  readonly between?: Readonly<Record<string, Carrier>>;
  /** The name of the part of a long psalm ("II"). */
  readonly part?: string;
}
export type PlaceStatus = Composition['slots'][number]['status'];
export interface FormPlace {
  readonly name: string; readonly label: string; readonly explanation?: string; readonly required: boolean;
  readonly status: PlaceStatus; readonly reason: string; readonly choice?: SlotChoice;
  /** What the book asks for here, also where the text itself is not there: whoever fetches it needs the name. */
  readonly wanted?: string;
  readonly parts: readonly FormPart[];
}
export interface FormHour {
  readonly date: string; readonly hour: Composition['hour']; readonly day: Composition['day']; readonly vespers?: 'first' | 'second';
  readonly complete: boolean; readonly diagnostics: readonly string[]; readonly places: readonly FormPlace[];
  /** Its psalms, to know the same prayer elsewhere; `null`: one of them is not known. */
  readonly psalms: readonly number[] | null;
}

/** The collection the texts lie in: its things by their names, and the entry a text is kept in. */
export interface Shelf { readonly index: ReadonlyMap<string, LitEntity>; entryOf(id: string): string | undefined }

const whole = new WeakMap<TextResource, string>();
/** The hash of a wording, computed once: a doxology stands in every psalm. */
const revOfText = (r: TextResource): string => { let rev = whole.get(r); if (rev === undefined) { rev = revOf(r.text); whole.set(r, rev); } return rev; };

/** An hour as a form. A text that is in no entry (it cannot be pointed at) leaves its place without that part. */
export function hourForm(c: Composition, shelf: Shelf): FormHour {
  const textOf = (id: string): TextResource | undefined => { const e = shelf.index.get(id); return e?.entity_type === 'text_resource' ? e : undefined; };
  const wholeText = (r: TextResource): Carrier | null => { const entry = shelf.entryOf(r.id); return entry === undefined ? null : { in: 'liturgy', entry, rev: revOfText(r) }; };
  const places = c.slots.map((s): FormPlace => {
    const main = s.canonicalResourceId === undefined ? undefined : textOf(s.canonicalResourceId);
    const parts: FormPart[] = [];
    let stanza = 0;
    const antiphonDivision = s.antiphon?.layout;
    for (const p of s.parts) {
      const r = p.kind === 'main' ? main : textOf(p.resourceId);
      if (r === undefined) continue;
      if (p.kind !== 'main') {
        const from = wholeText(r);
        if (from !== null) parts.push({ kind: p.kind, from, ...(p.kind === 'doxology' || antiphonDivision === undefined ? {} : { division: antiphonDivision }) });
        continue;
      }
      const from = mainFrom(s, r, shelf), performed = performs(r, s, shelf);
      const variant = s.variantId === undefined ? undefined : r.variants?.find((v) => v.id === s.variantId);
      const between = Object.fromEntries((performed ? r.performance! : []).flatMap((step) => { const other = step.resource === undefined ? undefined : textOf(step.resource), it = other === undefined ? null : wholeText(other); return it === null ? [] : [[step.resource!, it] as const]; }));
      if (from !== null) parts.push({ kind: 'main', ...from, ...(variant === undefined ? {} : { variant: { id: variant.id, rev: revOf(variant.text) } }), ...(s.antiphon?.repeat === 'strophes' && !performed ? { stanza } : {}), ...(Object.keys(between).length === 0 ? {} : { between }), ...(s.partLabel === undefined ? {} : { part: s.partLabel }) });
      stanza += 1;
    }
    return { name: s.name, label: s.label, required: s.required, status: s.status, reason: s.reason, parts, ...(s.explanation === undefined ? {} : { explanation: s.explanation }), ...(s.choice === undefined ? {} : { choice: s.choice }), ...(s.resourceId === undefined ? {} : { wanted: s.resourceId }) };
  });
  return { date: c.requestedDate, hour: c.hour, day: c.day, ...(c.vespers === undefined ? {} : { vespers: c.vespers }), complete: c.complete, diagnostics: c.diagnostics, places, psalms: psalmsOf(c.slots, shelf.index) };
}

type Slot = Composition['slots'][number];
const passageOf = (s: Slot, shelf: Shelf) => { const e = s.resourceId === undefined ? undefined : shelf.index.get(s.resourceId); return e?.entity_type === 'passage_definition' ? e : undefined; };
/** Said step after step (a responsory), not read as it is written. */
const performs = (r: TextResource, s: Slot, shelf: Shelf): boolean => passageOf(s, shelf) === undefined && s.variantId === undefined && (r.performance?.length ?? 0) > 0;

/** Some units of a text of Liturgia, by their places in its division. */
export function unitsOf(r: TextResource, entry: string, at: readonly number[]): Carrier | null {
  if (at.length === 0) return null;
  const all = layoutOf(r), units = at.map((i) => unitName({ id: 'layout', units: all }, i));
  return { in: 'liturgy', entry, units, rev: revOf(takeUnits(r.text, all, units, 'layout')!.text) };
}
/** The verses a passage of Liturgia names. */
export function versesOf(passage: Extract<LitEntity, { entity_type: 'passage_definition' }>, r: TextResource, entry: string): Carrier | null {
  const omitted = new Set(passage.omitted_verses ?? []);
  return unitsOf(r, entry, layoutOf(r).flatMap((u, i) => (u.verse !== undefined && !omitted.has(u.verse) && passage.ranges.some((x) => u.verse! >= x.start_verse && u.verse! <= x.end_verse) ? [i] : [])));
}

/** The main text of a place: whole with the division the book asks for, or some of its verses. */
function mainFrom(s: Slot, r: TextResource, shelf: Shelf): Pick<FormPart, 'from' | 'division'> | null {
  const entry = shelf.entryOf(r.id);
  if (entry === undefined) return null;
  const passage = passageOf(s, shelf);
  if (passage !== undefined) { const from = versesOf(passage, r, entry); return from === null ? null : { from }; }
  const assigned = s.assignmentId === undefined ? undefined : shelf.index.get(s.assignmentId);
  /* the division belongs to the first text of the assignment, not to one that was chosen or stands in for it */
  const own = assigned?.entity_type === 'liturgical_assignment' && s.ruleId === undefined && s.fallback === undefined && (shelf.index.get(assigned.resource_ref.id)?.id ?? '') === r.id && !otherChosen(s) ? assigned.main_layout : undefined;
  return { from: { in: 'liturgy', entry, rev: revOfText(r) }, ...(own === undefined || !r.layouts?.some((l) => l.id === own) ? {} : { division: own }) };
}
const otherChosen = (s: Slot): boolean => s.choice?.offered.find((o) => o.token === s.choice!.chosen)?.main !== undefined;
