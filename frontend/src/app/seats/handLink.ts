/**
 * 2026-12-31 (0171, DECISIONS.md R30) — WHOEVER LEADS MAKES A NEW LINK FOR SOMEBODY: it is shown this one time, to be handed over, and whoever opens it first takes
 * it over. The leader's name goes along, sealed under the key of the place, so that the person reads who it was.
 */

import { keysFor } from '../core/ringOf';
import { whoIsThere } from '../core/session';
import { myRoleNames } from '../roles/roleNames';
import { relinkSeat, type Link, type SeatRow } from './seat';
import type { CheckAnswer } from './seatCheck';

export async function myself(): Promise<{ readonly roleId: string; readonly name: string } | null> {
  try {
    const who = await whoIsThere();
    if (who === null) return null;
    const [{ graph }, names] = await Promise.all([keysFor(who), myRoleNames(who)]);
    const persons = graph.roles.filter((role) => role.kind === 'person');
    /* Several persons in one account (a parent, a child): which of them leads cannot be said, so nobody is named wrongly. */
    const name = persons.length === 1 ? names.get(persons[0]!.id) : undefined;
    return name === undefined ? null : { roleId: persons[0]!.id, name };
  } catch { return null; }
}

export const handLink = async (row: Pick<SeatRow, 'seatId'>, seatKey: Uint8Array, check: readonly CheckAnswer[] = []): Promise<Link> =>
  relinkSeat(row.seatId, seatKey, check, { by: await myself() });

/**
 * May this caller make a new link for this person? Not where the person can do it themselves with their account: nobody else does it then. Except where two
 * say that the place is theirs (R36), and this caller is neither of them.
 */
export const mayHandLink = (row: Pick<SeatRow, 'personHolds' | 'claimHand'>): boolean => row.personHolds !== true || row.claimHand === true;
