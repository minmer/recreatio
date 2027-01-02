/**
 * THINGS ARE THERE, STAND BACK, OR ARE GONE (pure, 2027-01-02) — what is to be seen of a board at one step of a list of steps. Who the steps come
 * from does not matter: the passages of a sermon, the sentences of an explanation, a slide, a person. The drawing is told the result
 * (`SchemeState.stands`) and works nothing out itself; the contract with an example stands in documentation/COGITA.md ("Boards").
 *
 * <code>
 *   a step        { show, hide, back, highlight } — the words of a scene's step (`../steps.ts`), with the same meaning
 *   a thing       "item", "item/element" (an element of what stands in the item), "l:link", "l:item/link"
 *   show          it is there from this step on
 *   highlight     it is meant in this step (and with that it is there)
 *   back          from here on it stands back: quiet, still readable
 *   hide          from here on it is gone, and with it every connection that ends at it; what is shown again comes to its old place
 *   both          in one step `hide` counts more than `show`, here as in a scene
 * </code>
 * THE ONE DIFFERENCE: a step of a scene says everything that is seen in it (`showStep.ts`); the steps of a board add up (`standsAt`).
 *
 * What nobody writes:
 * <code>
 *   the bones     words without which one does not know what is being built (`bones` in `templates.json`; the thing that is the title): from the start
 *   an element    brings the item it lies in; the elements of an item no step names come with the item, or with the last of its elements that is named
 *   a connection  that is named: in that step, with both its ends; that is not: as soon as both ends are there
 *   the rest      what no step names comes with the last step that shows anything on this board; a board no step names is simply there
 * </code>
 */

import { plainWords } from './ink';
import { placed } from './forms';
import { ownThing, type Scheme } from './scheme';
import type { ShowStep } from './showStep';
import { ASIDE, splitPlace, templateOf, type TemplateBook } from './templates';

export type { ShowStep } from './showStep';
/** What is not simply there. */
export type Stand = 'notYet' | 'back' | 'gone';
export type Stands = ReadonlyMap<string, Stand>;
/** Its place is empty. */
export const isEmpty = (s: Stand | undefined): boolean => s === 'notYet' || s === 'gone';

/** What a board consists of, for this rule. */
export interface Things {
  /** Every thing, an item before its elements. */
  readonly all: readonly string[];
  readonly links: readonly { readonly id: string; readonly from: string; readonly to: string }[];
  readonly bones: ReadonlySet<string>;
}

export function thingsOf(s: Scheme, book: TemplateBook): Things {
  const all: string[] = []; const links: { id: string; from: string; to: string }[] = [];
  const bones = new Set<string>();
  const one = (k: Scheme, at: string): void => {
    const t = templateOf(book, k.form); const p = placed({ ...k, items: k.items.filter(ownThing) }, t);
    const names = t.bones ?? [];
    for (const x of k.items) {
      all.push(at + x.id);
      const place = p.place.get(x.id) ?? '';
      /* a thing that says the same as the title stands for the title */
      const subject = at === '' && t.places.find((q) => q.name === place)?.max === 1 && k.name !== '' && plainWords(x.text).toLowerCase() === plainWords(k.name).toLowerCase();
      if (at === '' && ownThing(x) && (names.includes(place) || subject)) bones.add(x.id);
      if (at === '' && x.child !== undefined && (x.place !== ASIDE || x.flat === true)) one(x.child, `${x.id}/`);
    }
    for (const l of k.links) links.push({ id: `l:${at}${l.id}`, from: at + l.from, to: at + l.to });
  };
  one(s, '');
  return { all, links, bones };
}

const rootOf = (id: string): string => splitPlace(id).name;

/**
 * How everything stands at step `at` (-1: before the first; only the bones). A function of the steps and the number alone, so it is the same
 * forwards, backwards and after a jump. `also`: shown besides, before its step (the thing one is about to go into). What is missing in the
 * answer is there.
 */
export function standsAt(things: Things, steps: readonly ShowStep[], at: number, also: readonly string[] = []): Stands {
  const known = new Set(things.all); const line = new Map(things.links.map((l) => [l.id, l]));
  const inner = new Map<string, string[]>();
  for (const id of things.all) { const r = rootOf(id); if (r !== id) { const l = inner.get(r); if (l === undefined) inner.set(r, [id]); else l.push(id); } }
  const shownIn = (s: ShowStep): string[] => [...(s.show ?? []), ...(s.highlight ?? [])].filter((id) => known.has(id) || line.has(id));
  /* what a step brings: the thing, the item it lies in, both ends of a connection */
  const with_ = (id: string): string[] => { const l = line.get(id); return l === undefined ? [...new Set([rootOf(id), id])] : [...with_(l.from), ...with_(l.to), id]; };
  const named = new Set<string>(); const last = new Map<string, number>();
  let end = -1;
  steps.forEach((s, i) => {
    for (const id of shownIn(s)) { end = i; for (const x of with_(id)) { named.add(x); const r = rootOf(x); if (r !== x && !x.startsWith('l:')) last.set(r, i); } }
  });
  if (end < 0 && also.length === 0 && steps.every((s) => (s.hide ?? []).length === 0 && (s.back ?? []).length === 0)) return new Map();
  const own = new Map<string, Stand>();
  if (end >= 0) for (const id of [...known, ...line.keys()]) if (!things.bones.has(id) && (!id.startsWith('l:') || named.has(id))) own.set(id, 'notYet');
  const show = (id: string): void => { own.delete(id); };
  /** The elements nobody names come with the item, or with the last one that is named. */
  const rest = (root: string, i: number): void => { const l = last.get(root); if (l === undefined || i >= l) for (const x of inner.get(root) ?? []) if (own.get(x) === 'notYet' && !named.has(x)) show(x); };
  const apply = (s: ShowStep, i: number): void => {
    for (const id of shownIn(s)) for (const x of with_(id)) { show(x); if (!x.startsWith('l:')) rest(rootOf(x), i); }
    if (i === end) for (const [id, was] of [...own]) if (was === 'notYet' && !named.has(id)) show(id);
    for (const id of s.back ?? []) if (known.has(id) || line.has(id)) own.set(id, 'back');
    for (const id of s.hide ?? []) if (known.has(id) || line.has(id)) own.set(id, 'gone');
  };
  for (let i = 0; i <= Math.min(at, steps.length - 1); i += 1) apply(steps[i]!, i);
  for (const id of also) if (known.has(id)) for (const x of with_(id)) if (own.get(x) === 'notYet') { show(x); rest(rootOf(x), at); }
  /* an element stands no better than the item it lies in, a connection no better than its ends */
  const out = new Map<string, Stand>();
  const worst = (...of: (Stand | undefined)[]): Stand | undefined => of.find((x) => x === 'gone') ?? of.find((x) => x === 'notYet') ?? of.find((x) => x === 'back');
  for (const id of things.all) { const s = worst(own.get(rootOf(id)), own.get(id)); if (s !== undefined) out.set(id, s); }
  for (const l of things.links) { const s = worst(out.get(l.from), out.get(l.to), own.get(l.id)); if (s !== undefined) out.set(l.id, s); }
  return out;
}

/** What stands there now and did not before, in the order of the things. */
export const comesWith = (things: Things, before: Stands, now: Stands): string[] => [...things.all, ...things.links.map((l) => l.id)].filter((id) => isEmpty(before.get(id)) && !isEmpty(now.get(id)));

/** One step of a list, ready for the drawing (`SchemeState`): what is meant, how everything stands, what has just come. `ms`: how long the step lasts. */
export function stepState(things: Things, steps: readonly ShowStep[], at: number, ms: number): { readonly now: ReadonlySet<string>; readonly stands: Stands; readonly comes?: { readonly key: string; readonly ids: readonly string[]; readonly ms: number } } {
  const stands = standsAt(things, steps, at);
  const ids = at < 0 ? [] : comesWith(things, standsAt(things, steps, at - 1), stands);
  return { now: new Set(steps[at]?.highlight ?? []), stands, ...(ids.length === 0 ? {} : { comes: { key: `step ${at}`, ids, ms } }) };
}
