/**
 * FORMS — IS IT THE SAME AS THE PRESENT BREVIARY? Both sides become rows, one for everything a person sees: the title of the hour, of a place, a
 * status, a text to choose, and every line with its signs, its role, its number and its choir. Then row by row. Nothing is stored and nothing is
 * sent: this runs where the texts are, and it says only where the two differ.
 *
 * The rows of the present breviary come from its own answer (`Composition`, the lines it draws); the rows of the form from its passages alone.
 */
import type { Composition } from '../liturgy/compose';
import type { Line } from '../liturgy/text';
import type { Ground } from '../versions/load';
import { drawPlace } from './draw';
import type { FormHour } from './hour';

export interface Row { readonly what: 'hour' | 'day' | 'note' | 'place' | 'status' | 'choice' | 'ant' | 'part' | 'line' | 'gone'; readonly place: string; readonly says: string }

/** Everything of a line that is drawn, in one string that can be read. */
export function lineSays(l: Line): string {
  const words = l.segs.map((s) => `${s.cross === true ? '✠ ' : ''}${s.style === undefined ? '' : `<${s.style}>`}${s.text}${s.mark === undefined ? '' : ` ${s.mark}`}`).join(' | '); // i18n-ignore — for comparing
  const more = [l.kind === 'text' ? '' : l.kind, l.gap ?? '', l.role ?? '', l.verse ?? '', l.second === true ? '2' : '', l.refrain === true ? 'R' : ''].map((x) => (x === '' ? '·' : x)).join(' ');
  return `${more} ${words}`;
}
interface Common { readonly name: string; readonly label: string; readonly required: boolean; readonly status: string; readonly choice?: { readonly key: string; readonly chosen: string; readonly offered: readonly { readonly token: string; readonly words: string; readonly label?: string }[] } }
interface Shown { readonly kind: string; readonly lines: readonly Line[] | null; readonly why?: string }

/** What is on the page: a place that is left out, and one that may be missing, is not there. */
export const isShown = (s: { readonly status: string; readonly required: boolean }): boolean => s.status !== 'omitted' && (s.required || s.status !== 'missing');

function rows<S extends Common>(h: { readonly hour: string; readonly vespers?: string; readonly complete: boolean; readonly date: string; readonly day: Composition['day'] }, places: readonly S[], partsOf: (s: S) => readonly Shown[]): Row[] {
  const out: Row[] = [{ what: 'hour', place: '', says: `${h.hour} ${h.vespers ?? ''}`.trim() }];
  if (h.day.date !== h.date) out.push({ what: 'day', place: '', says: `${h.day.date} ${h.day.selected.title}` });
  if (!h.complete) out.push({ what: 'note', place: '', says: 'incomplete' });
  for (const s of places) {
    if (!isShown(s)) continue;
    const add = (what: Row['what'], says: string) => out.push({ what, place: s.name, says });
    add('place', s.label);
    if (s.choice !== undefined) for (const o of s.choice.offered) add('choice', `${o.token === s.choice.chosen ? '(x)' : '( )'} ${o.words}${o.label === undefined ? '' : ` · ${o.label}`}`);
    if (s.status !== 'ready') add('status', s.status);
    for (const p of partsOf(s)) {
      add(p.kind === 'antiphon' || p.kind === 'antiphon_repeat' ? 'ant' : 'part', p.kind);
      if (p.lines === null) add('gone', p.why ?? ''); else for (const l of p.lines) add('line', lineSays(l));
    }
  }
  return out;
}
export const presentRows = (c: Composition): Row[] => rows({ ...c, date: c.requestedDate }, c.slots, (s) => s.parts);
export const formRows = (f: FormHour, ground: Ground): Row[] => rows(f, f.places, (p) => drawPlace(p.parts, ground).map((d, i) => (d.state === 'same' ? { kind: p.parts[i]!.kind, lines: d.lines } : { kind: p.parts[i]!.kind, lines: null, why: d.state })));

/** A place where the two differ: what the present breviary has and what the form has. */
export interface Difference { readonly date: string; readonly hour: Composition['hour']; readonly place: string; readonly label: string; readonly present: string; readonly form: string }
export function differences(c: Composition, f: FormHour, ground: Ground): Difference[] {
  const a = presentRows(c), b = formRows(f, ground), out: Difference[] = [];
  const labels = new Map([...c.slots, ...f.places].map((s) => [s.name, s.label]));
  const at = (place: string, present: string, form: string) => out.push({ date: c.requestedDate, hour: c.hour, place, label: labels.get(place) ?? '', present, form });
  /* place by place, so that one line too many does not make everything behind it look different */
  for (const place of [...new Set([...a, ...b].map((r) => r.place))]) {
    const x = a.filter((r) => r.place === place).map((r) => `${r.what} ${r.says}`), y = b.filter((r) => r.place === place).map((r) => `${r.what} ${r.says}`);
    let from = 0, xe = x.length, ye = y.length;
    while (from < xe && from < ye && x[from] === y[from]) from += 1;
    while (xe > from && ye > from && x[xe - 1] === y[ye - 1]) { xe -= 1; ye -= 1; }
    for (let i = 0; i < Math.max(xe, ye) - from; i += 1) at(place, from + i < xe ? x[from + i]! : '', from + i < ye ? y[from + i]! : '');
  }
  if (out.length === 0 && a.map((r) => r.place).join() !== b.map((r) => r.place).join()) at('', a.map((r) => r.place).join(), b.map((r) => r.place).join());
  return out;
}
