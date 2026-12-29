/**
 * Welches Personenfenster offen ist — EINES für die ganze App (PEOPLE-AND-GROUPS.md §9). Jede Liste ruft
 * {@link openPerson}; der Wirt im Rahmen (`PersonSheetHost`) zeigt es. Ein neuer Klick ersetzt das offene Fenster,
 * „zurück" führt zum vorigen (ein Name im Fenster öffnet den nächsten).
 */

import { forgetOnLeaving } from '../core/leaving';
import { uniqueRefs, type PersonHint, type PersonRef } from './refs';

export interface OpenPerson {
  refs: PersonRef[];
  hint: PersonHint;
}

export interface OpenGroup {
  areaId: string;
  name?: string | null;
}

/**
 * Was offen sein kann: eine Person, eine Gruppe (Teil 3), die Einstellungen einer Gruppe hinter ihrem Zahnrad (Teil 5),
 * und (P5) wer in der Gruppe was tut.
 */
export type SheetOpen = ({ kind: 'person' } & OpenPerson) | ({ kind: 'group' } & OpenGroup) | ({ kind: 'settings' } & OpenGroup)
  | ({ kind: 'roles' } & OpenGroup);

/** Was offen ist — und was davor offen war. */
export interface SheetState {
  open: SheetOpen | null;
  back: SheetOpen[];
}

let state: SheetState = { open: null, back: [] };
const listeners = new Set<() => void>();

function set(next: SheetState) {
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeSheet(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const sheetNow = (): SheetState => state;

/** Ein Klick auf einen Namen. Nichts Erkennbares (keine Kennung) öffnet nichts. */
export function openPerson(refs: PersonRef | ReadonlyArray<PersonRef | null | undefined> | null, hint: PersonHint = {}): void {
  const list = uniqueRefs(Array.isArray(refs) ? refs : [refs as PersonRef | null]);
  if (list.length === 0) return;
  set({ open: { kind: 'person', refs: list, hint }, back: state.open === null ? [] : [...state.back, state.open].slice(-8) });
}

/** Teil 3 — ein Klick auf eine Gruppe. */
export function openGroup(areaId: string | null | undefined, name?: string | null): void {
  if (areaId === null || areaId === undefined || areaId === '') return;
  set({ open: { kind: 'group', areaId, name }, back: state.open === null ? [] : [...state.back, state.open].slice(-8) });
}

/** Teil 5 — das Zahnrad im Kopf der Gruppe: „Einstellungen → Zugang und Schlüssel". Zurück führt in die Gruppe. */
export function openGroupSettings(areaId: string, name?: string | null): void {
  set({ open: { kind: 'settings', areaId, name }, back: state.open === null ? [] : [...state.back, state.open].slice(-8) });
}

/** P5 — „Kto co robi": die Rollen der Gruppe und die Menschen in ihnen. Zurück führt in die Gruppe. */
export function openGroupRoles(areaId: string, name?: string | null): void {
  set({ open: { kind: 'roles', areaId, name }, back: state.open === null ? [] : [...state.back, state.open].slice(-8) });
}

export function sheetBack(): void {
  const back = [...state.back];
  const previous = back.pop() ?? null;
  set({ open: previous, back });
}

export function closeSheet(): void {
  set({ open: null, back: [] });
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  set({ open: null, back: [] }); /* state */
});
