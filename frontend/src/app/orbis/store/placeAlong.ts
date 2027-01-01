/**
 * ORBIS STORE — A PLACE THAT WAS LINKED WITH AN ACCOUNT: what was learned with it in Orbis and (0171, R35) in the earlier worlds (`cogita/placeBases.ts`) comes along, once its person has said "that was me"
 * (`seats/BindSeat.tsx`, DECISIONS D94). Another device may hold answers of the place that were not sent yet when it was asked; so for whoever said yes it
 * is done again when the place is used the next time: on its page, and when a world is opened on a device that holds its link. The service cannot do it, the
 * answers are sealed for the place; the learner's own browser opens them and seals them for the person. The ids stay, so nothing counts twice, however
 * often it is begun. The place keeps its own. What could not be finished (no network, the tab closed) goes on the next time this person signs in here.
 */

import { holderOfMe, seatHere } from '../../cogita/holders';
import type { Holder } from '../../cogita/learn';
import { forgetOnLeaving } from '../../core/leaving';
import type { Me } from '../../core/me';
import { remembered, setValue, valuesUnder } from '../../core/prefs';
import { WorkspaceError } from '../../core/session';
import { heldSeats, recall } from '../../seats/seatKeep';
import { adoptPlace, atPlace } from './learner';
import { copyDocs, goalsOf } from './learnerDoc';
import { notePlace, placeBrought, placesToBring } from './placeNote';

type Person = Extract<Holder, { kind: 'role' }>;

const earlier = () => import('../../cogita/placeBases');
/** The bases this account may open by itself: the service takes answers for no others. */
async function opensOf(): Promise<(libraryId: string) => Promise<boolean>> {
  const { loadLibraries } = await import('../../library/library');
  const mine = new Set((await loadLibraries('service')).libraries.map((l) => l.libraryId.toLowerCase()));
  return (libraryId) => Promise.resolve(mine.has(libraryId.toLowerCase()));
}

/** `came`: something was there and all of it lies with the person. `nothing`: nobody learned there. `later`: not everything yet. */
export type PlaceCame = 'came' | 'nothing' | 'later';

/** What there is to take along (a win comes with its answers and is not counted beside them); `null`: it cannot be looked at now. */
export interface PlaceLeft { readonly answers: number; readonly goals: boolean }
export async function placeLeft(token: string): Promise<PlaceLeft | null> {
  try {
    const seat = await seatHere(token);
    if (seat === null) return null;
    if (seat.holder === null || seat.holder.kind !== 'seat') return { answers: 0, goals: false };
    const place = seat.holder, { by, docs, complete } = await atPlace(place);
    if (!complete) return null;
    const bases = await earlier().then((m) => m.basesAt(place));
    if (!bases.complete) return null;
    const answers = [...by.values()].reduce((n, one) => n + one.answers.length + one.carried.length, 0) + [...bases.by.values()].reduce((n, one) => n + one.answers.size, 0);
    return { answers, goals: answers === 0 && await goalsOf(place, docs) };
  } catch (e) {
    if (e instanceof WorkspaceError) return null;
    throw e;
  }
}

/** Who said "that was me", for which place: kept with the account (sealed), so it holds on every device. */
const YES = 'orbis-place:';
export const sayYes = (seatId: string, roleId: string): void => { setValue(YES + seatId.toLowerCase(), roleId.toLowerCase()); };
export const saidYes = async (seatId: string): Promise<string> => remembered(YES + seatId.toLowerCase(), '');

/** Not more often than this for one place, as long as the tab stays open. */
const AGAIN = 10 * 60_000;
const looked = new Map<string, number>();
forgetOnLeaving(() => {
  looked.clear();
});
/** Somebody of this account opens a world here: what has reached their places since, on the links this device holds. Nothing comes twice. */
export async function bringAgain(me: Me, now: number = Date.now()): Promise<void> {
  await remembered(YES, '');
  const yes = valuesUnder(YES);
  if (Object.keys(yes).length === 0) return;
  for (const token of heldSeats()) {
    if (now - (looked.get(token) ?? -AGAIN) < AGAIN) continue;
    looked.set(token, now);
    const seat = await seatHere(token).catch(() => { looked.delete(token); return null; });
    if (seat === null || seat.holder === null || seat.holder.kind !== 'seat') continue;
    const said = yes[seat.holder.seatId.toLowerCase()] ?? '', role = me.roles.find((r) => r.kind === 'person' && r.id.toLowerCase() === said);
    if (role === undefined) continue;
    const person = holderOfMe(me, role.id);
    if (person.kind === 'role' && await bringPlace(token, person).catch(() => 'later') === 'later') looked.delete(token);
  }
}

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
    const orbis = whole && await copyDocs(seat.holder, person, layers);
    /* Neither holds up the other: what of the one can go, goes. */
    const bases = await (await earlier()).adoptBases(seat.holder, person, await opensOf());
    if (!orbis || !bases.whole) return 'later';
    placeBrought(token);
    return layers.length === 0 && bases.bases === 0 ? 'nothing' : 'came';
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
