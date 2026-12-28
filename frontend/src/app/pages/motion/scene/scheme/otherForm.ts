/**
 * THE SAME THINGS IN ANOTHER FORM (pure) — for "show it as …": only the places change, every item keeps its id and its key, so the change
 * is a movement of the same things. Offered are forms of the same shape (a sequence, one and many, pairs) and always the outline, which
 * says least and is therefore never wrong. What a form SAYS stays the author's choice: this only draws, it never writes a board.
 */

import { ownThing, type Scheme, type SchemeItem } from './scheme';
import { builtInBook, FALLBACK, splitPlace, templateOf, type TemplateBook } from './templates';

const SHAPES: readonly (readonly string[])[] = [
  ['chain', 'stairs', 'derive', 'layers', 'row', 'cycle', 'mirror'],
  ['centre', 'whole', 'spread', 'converge', 'tree'],
  ['match', 'root']
];

/** The forms this scheme can be shown in without losing a thing; its own is not among them. */
export function formsFor(s: Scheme, book: TemplateBook = builtInBook): string[] {
  const shape = SHAPES.find((l) => l.includes(s.form)) ?? [];
  return [...shape, FALLBACK].filter((f) => f !== s.form && inForm(s, f, book) !== null);
}

export function inForm(s: Scheme, form: string, book: TemplateBook = builtInBook): Scheme | null {
  if (form === s.form) return s;
  /* blocks of their own and what stands beside keep their place in every form */
  const apart = s.items.filter((x) => !ownThing(x));
  if (apart.length === 0) return changed(s, form, book);
  const made = changed({ ...s, items: s.items.filter(ownThing) }, form, book);
  return made === null ? null : { ...made, items: [...made.items, ...apart] };
}
function changed(s: Scheme, form: string, book: TemplateBook): Scheme | null {
  if (form === FALLBACK) return asOutline(s, book);
  const shape = SHAPES.find((l) => l.includes(s.form) && l.includes(form));
  if (shape === undefined) return null;
  const [from, to] = [templateOf(book, s.form), templateOf(book, form)];
  /* the place of one thing, the place of many, what belongs to one of them */
  const parts = (t: typeof from) => ({ one: t.places.find((p) => p.max === 1 && p.of === undefined)?.name, many: t.places.find((p) => p.max === undefined && p.of === undefined)?.name, owned: t.places.find((p) => p.of !== undefined && p.max === undefined)?.name });
  const [a, b] = [parts(from), parts(to)];
  const items: SchemeItem[] = [];
  for (const x of s.items) {
    const { name, of } = splitPlace(x.place);
    const place = name === a.one ? b.one : name === a.many || name === '' ? b.many : name === a.owned && b.owned !== undefined ? `${b.owned}/${of}` : undefined;
    if (place === undefined) return null;
    items.push({ ...x, place });
  }
  return { ...s, form, items };
}

/** Every scheme as points and what belongs to them; the questions of a table become points. */
function asOutline(s: Scheme, book: TemplateBook): Scheme {
  const t = templateOf(book, s.form);
  if (t.axes === true) {
    const items = s.rows.flatMap((r): SchemeItem[] => {
      const cells = s.items.filter((x) => splitPlace(x.place).name === r.id);
      return cells.length === 0 ? [] : [{ id: `row-${r.id}`, place: 'point', text: r.name }, ...s.columns.flatMap((c) => cells.filter((x) => splitPlace(x.place).of === c.id)).map((x): SchemeItem => ({ ...x, place: `under/row-${r.id}`, ...(x.role === undefined ? { role: s.columns.find((c) => c.id === splitPlace(x.place).of)?.name ?? '' } : {}) }))];
    });
    return { ...s, form: FALLBACK, items, columns: [], rows: [] };
  }
  const own = new Map(t.places.map((p) => [p.name, p.of]));
  const top = s.items.filter((x) => own.get(splitPlace(x.place).name) === undefined || splitPlace(x.place).of === '');
  const under = (id: string): SchemeItem[] => s.items.filter((x) => !top.includes(x) && splitPlace(x.place).of === id);
  const { up: _up, ...rest } = s;
  return { ...rest, form: FALLBACK, items: top.flatMap((x) => [{ ...x, place: 'point' }, ...under(x.id).map((y) => ({ ...y, place: `under/${x.id}` }))]) };
}
