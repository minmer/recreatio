/** Whose a booking is, and how certain that is. Pure; no name is ever compared. */

import { personRef, type PersonRef } from '../people/refs';

/** What ties a booking to somebody: the link or the person that took it — or, for a booking with only a name, what the office noted (0169). */
export interface Tied {
  readonly seatId?: string | null;
  readonly roleId: string | null;
  readonly notedSeatId?: string | null;
  readonly notedRoleId?: string | null;
}

/** Only a name so far: nobody took it with a link or an account. */
export const nameOnly = (claim: Tied): boolean => (claim.seatId ?? null) === null && claim.roleId === null;

/** Did the office say whose it is? */
export const isNoted = (claim: Tied): boolean => nameOnly(claim) && ((claim.notedSeatId ?? null) !== null || (claim.notedRoleId ?? null) !== null);

/** Whose window its name opens. */
export const refsOfClaim = (claim: Tied): PersonRef[] => (nameOnly(claim)
  ? [personRef('seat', claim.notedSeatId), personRef('person', claim.notedRoleId)]
  : [personRef('seat', claim.seatId), personRef('person', claim.roleId)]).filter((r): r is PersonRef => r !== null);
