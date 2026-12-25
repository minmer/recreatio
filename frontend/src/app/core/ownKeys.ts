/**
 * KEYS OF ITS OWN (joint 5 of the common goal) — may something lie in this account that must stay the person's alone
 * (the collection `notes`)? Yes once the account has its own keys (0154, `core/session.ts`): signing in then sends a
 * key that opens nothing. The browser and the service (`Identity/OwnKeys.cs`,
 * `HasOwnKeysAsync`) answer from the same fact (`ownKeys` in the session), so the browser never offers what the service
 * would refuse.
 */

import type { Who } from './session';

export function hasOwnKeys(who: Pick<Who, 'ownKeys'> | null): boolean {
  return who !== null && who.ownKeys === true;
}
