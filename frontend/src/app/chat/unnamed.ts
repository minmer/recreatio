/**
 * 0170 — WHO DOES NOT SHOW THEIR NAME: in a group that says what it asks for, somebody who has not agreed that the others see their name can
 * still write. A message carries the name of its author inside, sealed, where the service cannot see it; so it is left out here, at the one
 * place every message is sent from. The service says with each conversation for which of one's own persons that holds.
 */

import { forgetOnLeaving } from '../core/leaving';

const quiet = new Map<string, ReadonlySet<string>>();
const key = (id: string): string => id.toLowerCase();
forgetOnLeaving(() => {
  quiet.clear();
});

export const noteUnnamed = (chatId: string, ids: readonly string[] | undefined): void => {
  if (ids === undefined || ids.length === 0) quiet.delete(key(chatId));
  else quiet.set(key(chatId), new Set(ids.map(key)));
};

export const isUnnamed = (chatId: string, personOrSeat: string): boolean => quiet.get(key(chatId))?.has(key(personOrSeat)) === true;

/** The name as it may travel in a message of this person. */
export const nameFor = (chatId: string, personOrSeat: string, name: string | null): string | null => (isUnnamed(chatId, personOrSeat) ? null : name);
