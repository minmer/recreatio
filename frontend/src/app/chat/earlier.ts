/**
 * 2026-12-26 — THE EARLIER PAGES OF THE OPEN CONVERSATION, FETCHED AHEAD (`useRoom.ts`, mode „everything" of `core/preload.ts`): they
 * lie here sealed, in memory, right before the first message on the screen; „earlier" takes the nearest page from them. Pure.
 */

import type { SealedMessage } from './chat';

/** No more than this lies ready; beyond it „earlier" asks the service again. */
const MOST = 10_000;

export interface Earlier {
  /** The message on the screen these lie right before. */
  readonly at: string | null;
  /** The oldest first. */
  readonly messages: readonly SealedMessage[];
  /** There is nothing before them. */
  readonly end: boolean;
}

export const startEarlier = (at: string | null): Earlier => ({ at, messages: [], end: false });

/** Before which message the next page is asked for — `null`: all of it is here, or enough. */
export const earlierFrom = (e: Earlier, first: SealedMessage): SealedMessage | null =>
  (e.end || e.messages.length >= MOST ? null : e.messages[0] ?? first);

/** The page right before `first` — `null`: it is not here. */
export function takeEarlier(e: Earlier, first: string, page: number): { readonly page: readonly SealedMessage[]; readonly rest: Earlier } | null {
  if (e.at !== first || (e.messages.length === 0 && !e.end)) return null;
  const cut = Math.max(0, e.messages.length - page);
  const taken = e.messages.slice(cut);
  return { page: taken, rest: { at: taken[0]?.messageId ?? first, messages: e.messages.slice(0, cut), end: e.end } };
}
