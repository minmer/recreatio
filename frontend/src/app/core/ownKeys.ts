/**
 * KEYS OF ITS OWN (joint 5 of the common goal) — may something lie in this account that must stay the person's alone
 * (the collection `notes`)? The browser and the service (`Identity/OwnKeys.cs`, `HasOwnKeysAsync`) answer from the same
 * fact, so the browser never offers what the service would refuse. For now the answer is "no".
 */

import type { Who } from './session';

export function hasOwnKeys(who: Pick<Who, 'accountId'> | null): boolean {
  void who;
  return false;
}
