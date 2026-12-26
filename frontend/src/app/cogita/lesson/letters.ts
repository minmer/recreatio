/**
 * 2026-12-26 — THE LETTERS OF A VOTE ARE THE SAME EVERYWHERE. Every device shuffles the options of a question for itself (`screenOrder`),
 * so a device that joined with the code alone — it sees only A, B, C and looks at the big screen — answered with another option than the
 * one its letter stood for there. Now the device that opens a vote says in which order the options stand (`order`, sealed with the
 * question); the big screen and the teacher show them so, and an answer given by letter carries `letter: true`: who counts turns it into
 * the option (nothing of the order goes into the open half, `slot`). Without `order` (an older website asked) everything is as before.
 */

import { inScreenOrder, screenOrder, type Card } from '../cardBasics';

/** The order this device shows the options in — sent with the question; nothing for a question without options. */
export const orderToSend = (card: Card): { readonly order?: readonly number[] } =>
  (card.answer.form === 'one' || card.answer.form === 'many' ? { order: screenOrder(card) } : {});

/** The order that came with a question — `null` when there is none, or it does not fit its options. */
export function readOrder(card: Card, order: unknown): readonly number[] | null {
  const a = card.answer;
  if (!Array.isArray(order) || (a.form !== 'one' && a.form !== 'many') || order.length !== a.options.length) return null;
  return a.options.every((_o, i) => order.includes(i)) ? order as number[] : null;
}

/** A list per option (texts, bars) in the order of the vote; what follows the options („none of these“) stays last. */
export function inVoteOrder<T>(card: Card, order: unknown, list: readonly T[]): T[] {
  const said = readOrder(card, order);
  if (said === null || list.length < said.length || list.length > said.length + 1) return inScreenOrder(card, list);
  return [...said.map((i) => list[i]!), ...list.slice(said.length)];
}

/** What somebody answered: a letter becomes the option it stood for on the big screen. */
export function optionOfLetter(given: unknown, letter: unknown, card: Card | undefined, order: unknown): unknown {
  if (letter !== true || card === undefined) return given;
  const said = readOrder(card, order);
  if (said === null) return given;
  const one = (g: unknown): unknown => (typeof g === 'number' && g >= 0 ? said[g] ?? g : g);
  return Array.isArray(given) ? given.map(one) : one(given);
}
