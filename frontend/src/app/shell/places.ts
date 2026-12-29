/**
 * VIEWS THAT ARE ONE PLACE: time, messages, people, groups. The menu keeps one entry for each, the views keep their addresses,
 * and `PlaceSwitch` offers the choice between those this person really has. Pure; the order here is also the search's order.
 */

import type { View } from '../routes';

export type PlaceName = 'time' | 'messages' | 'people' | 'groups';

export const PLACES: Readonly<Record<PlaceName, readonly View[]>> = {
  time: ['calendar', 'tasks', 'bookings', 'masses'],
  messages: ['chat', 'sms'],
  people: ['people', 'contacts', 'registry'],
  groups: ['areas', 'wspolnoty', 'roles']
};

/** What a choice is offered for: rights, data, edition. Everything not named here is for everybody. */
export interface Rights { readonly phone: boolean; readonly bookings: boolean; readonly masses: boolean; readonly registry: boolean }

const NEEDS: Partial<Record<View, keyof Rights>> = { sms: 'phone', contacts: 'phone', bookings: 'bookings', masses: 'masses', registry: 'registry' };

export const placeNameOf = (view: View): PlaceName | null => (Object.keys(PLACES) as PlaceName[]).find((p) => PLACES[p].includes(view)) ?? null;

/** The choices beside `view` (which always is one of them: one stands in it) — none when there is nothing to choose. */
export function choicesOf(view: View, rights: Rights): readonly View[] {
  const place = placeNameOf(view);
  if (place === null) return [];
  const all = PLACES[place].filter((v) => v === view || NEEDS[v] === undefined || rights[NEEDS[v]!]);
  return all.length > 1 ? all : [];
}

/** The choice stands over a view's first screen, not over one thing opened in it (a conversation, a person, a reservation). */
export function atRoot(view: View, trail: readonly string[]): boolean {
  const first = trail[0];
  if (first === undefined || first === 'nowy' || first === 'nowa') return true;
  if (view === 'calendar') return /^\d{4}-\d{2}-\d{2}$/.test(first);
  /* The register and the Mass office open on one group or calendar straight away. */
  return (view === 'registry' || view === 'masses') && trail.length === 1;
}

/** The places in the menu's order; what is not named follows in the order of the addresses. */
export const ordered = (views: readonly View[]): View[] => {
  const first: readonly View[] = [...PLACES.time, ...PLACES.messages, ...PLACES.people, ...PLACES.groups];
  return [...first.filter((v) => views.includes(v)), ...views.filter((v) => !first.includes(v))];
};
