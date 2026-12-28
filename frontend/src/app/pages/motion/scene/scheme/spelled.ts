/**
 * THE RELATION SAID IN WORDS (pure) — a sign that must be learned is not enough: a form names its places (`options.words`: reason, objection,
 * answer), and in a net every connection carries a word. What the author wrote (`role`, `label`) stays. In the language of the page, so it
 * is done where the drawing is made, never in what is stored.
 */

import { t } from '../../../../core/i18n';
import type { Scheme } from './scheme';
import { RELATION, splitPlace, templateOf, type TemplateBook } from './templates';

export const relationWord = (kind: string): string => t(`scheme.relation.${RELATION.has(kind) ? kind : 'belongs'}`);

/** The word as it is read along the arrow: a relation said from the later thing to the earlier one is turned round. */
export const alongWord = (kind: string): string => (RELATION.get(kind)?.reverse === true ? t(`scheme.along.${kind}`) : relationWord(kind));

export function spelled(s: Scheme, book: TemplateBook): Scheme {
  const form = templateOf(book, s.form);
  const words = form.options.words as Readonly<Record<string, string>> | undefined;
  const net = form.layout === 'net' && form.options.way !== 'argument';
  const items = s.items.map((x) => {
    const word = x.role === undefined ? words?.[splitPlace(x.place).name] : undefined;
    const child = x.child === undefined ? undefined : spelled(x.child, book);
    return word === undefined && child === x.child ? x : { ...x, ...(word === undefined ? {} : { role: t(`scheme.part.${word}`) }), ...(child === undefined ? {} : { child }) };
  });
  const links = net ? s.links.map((l) => (l.label === undefined || l.label === '' ? { ...l, label: alongWord(l.kind) } : l)) : s.links;
  return links === s.links && items.every((x, i) => x === s.items[i]) ? s : { ...s, items, links };
}
