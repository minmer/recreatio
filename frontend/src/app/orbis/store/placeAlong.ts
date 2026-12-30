/**
 * ORBIS STORE — A PLACE THAT WAS LINKED WITH AN ACCOUNT: what was learned with it in Orbis comes along (DECISIONS D94). The service cannot do it, the
 * answers are sealed for the place; the learner's own browser opens them and seals them for the person. The ids stay, so nothing counts twice, however
 * often it is begun. The place keeps its own. What could not be finished (no network, the tab closed) goes on the next time this person signs in here.
 */

import { holderOfMe, seatHere } from '../../cogita/holders';
import type { Holder } from '../../cogita/learn';
import type { Me } from '../../core/me';
import { WorkspaceError } from '../../core/session';
import { recall } from '../../seats/seatKeep';
import { adoptPlace } from './learner';
import { copyDocs } from './learnerDoc';
import { notePlace, placeBrought, placesToBring } from './placeNote';

type Person = Extract<Holder, { kind: 'role' }>;

/** `came`: something was there and all of it lies with the person. `nothing`: nobody learned there. `later`: not everything yet. */
export type PlaceCame = 'came' | 'nothing' | 'later';

export async function bringPlace(token: string, person: Person): Promise<PlaceCame> {
  notePlace(token, person.roleId);
  try {
    const seat = await seatHere(token);
    if (seat === null) {
      if (recall(token) === null) placeBrought(token);
      return 'later';
    }
    if (seat.holder === null || seat.holder.kind !== 'seat') { placeBrought(token); return 'nothing'; }
    const { layers, whole } = await adoptPlace(seat.holder, person);
    if (!whole || !await copyDocs(seat.holder, person, layers)) return 'later';
    placeBrought(token);
    return layers.length === 0 ? 'nothing' : 'came';
  } catch (e) {
    if (e instanceof WorkspaceError) return 'later';
    throw e;
  }
}

/** After signing in: what is left of an earlier time, for the persons of this account. */
export async function bringPlaces(me: Me): Promise<void> {
  for (const { token, roleId } of placesToBring()) {
    if (!me.roles.some((r) => r.id === roleId && r.kind === 'person')) continue;
    const person = holderOfMe(me, roleId);
    if (person.kind === 'role') await bringPlace(token, person).catch(() => 'later');
  }
}
