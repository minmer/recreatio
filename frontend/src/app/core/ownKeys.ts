/**
 * KEYS MADE IN THE BROWSER (joint 5 of the common goal) — has this account keys that the service has never been able
 * to open? Only then may something lie in it that must stay the person's alone (the collection `notes`).
 *
 * Today the answer is "no" for every account. It tells the truth once signing in no longer hands the service what opens
 * the account's keys; the service asks the same question (`Identity/OwnKeys.cs`, `HasOwnKeysAsync`). Both answer from
 * the same fact, so the browser never offers what the service would refuse.
 */

import type { Who } from './session';

export function hasOwnKeys(who: Pick<Who, 'accountId'> | null): boolean {
  void who;
  return false;
}
