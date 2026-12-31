/**
 * Was mehrere Abschnitte des Personenfensters brauchen — einmal geholt, solange das Fenster lebt: der Bund dieses
 * Tabs, die eigenen Bereiche (mit ihren Namen), die Kanzlei eines Formulars. Jeder Abschnitt fragt nur, was er
 * selbst zeigt; dieselbe Frage zweimal geht einmal hinaus.
 */

import { forgetOnLeaving } from '../core/leaving';
import { loadAreas, loadMembers, type AreaRow, type Member, type MemberGuest } from '../areas/area';
import type { Ring } from '../core/keys';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { loadEntryDesk, type DeskRow, type EntryDesk } from '../forms/entryDesk';
import type { WhereItem } from './where';

let ringAsked: Promise<Ring | null> | null = null;
let areasAsked: { at: number; areas: Promise<readonly AreaRow[]> } | null = null;
const KEEP_MS = 60_000;

/** Der Bund dieses Tabs — `null`: niemand angemeldet, oder der Schlüssel ist zu. */
export function ringNow(): Promise<Ring | null> {
  const who = whoNow();
  if (who === null) return Promise.resolve(null);
  ringAsked ??= keysFor(who).then((k) => k.ring).catch(() => null);
  void ringAsked.then((r) => { if (r === null) ringAsked = null; });
  return ringAsked;
}

/** Die Bereiche, die ich sehe (eine Minute lang dieselbe Antwort). */
export function areasNow(): Promise<readonly AreaRow[]> {
  if (areasAsked === null || Date.now() - areasAsked.at > KEEP_MS) {
    areasAsked = { at: Date.now(), areas: loadAreas().then((r) => r.areas).catch(() => [] as readonly AreaRow[]) };
  }
  return areasAsked.areas;
}

/** Ein Eintrag in der Kanzlei seines Formulars — mit dem Formular, wie die Kanzlei es liest. */
export interface DeskEntry {
  item: WhereItem;
  desk: EntryDesk;
  row: DeskRow;
  ring: Ring;
}

/**
 * Die Einsendungen unter `items` (Art `entry`), jede in der Kanzlei ihres Formulars geöffnet (`loadEntryDesk`, mit
 * ihrem eigenen Behälter). Was sich nicht öffnen lässt, zählt als verschlossen — der Dienst hat es schon geprüft,
 * also fehlt der Schlüssel.
 */
export async function deskEntries(items: readonly WhereItem[]): Promise<{ entries: DeskEntry[]; locked: boolean }> {
  const open = items.filter((i) => i.thing === 'entry' && !i.locked && i.id !== null && i.moduleId !== null);
  let locked = items.some((i) => i.thing === 'entry' && i.locked);
  /* Ohne Einsendung nichts zu öffnen — und nicht auf den Schlüsselbund warten. */
  if (open.length === 0) return { entries: [], locked };
  const ring = await ringNow();
  if (ring === null) return { entries: [], locked: locked || open.length > 0 };

  const entries: DeskEntry[] = [];
  const forms = [...new Set(open.map((i) => i.moduleId!))];
  const desks = await Promise.all(forms.map((formId) => loadEntryDesk(formId, ring).catch(() => null)));
  for (const item of open) {
    const desk = desks[forms.indexOf(item.moduleId!)];
    const row = desk?.rows.find((r) => r.s.registrationId === item.id) ?? null;
    if (desk === null || desk === undefined || row === null) { locked = true; continue; }
    entries.push({ item, desk, row, ring });
  }
  entries.sort((a, b) => (b.item.at ?? '').localeCompare(a.item.at ?? ''));
  return { entries, locked };
}

/** Ein Datum aus dem Dienst als Date — oder `null`. */
export const dateOf = (at: string | null | undefined): Date | null => {
  if (at === null || at === undefined || at === '') return null;
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? null : d;
};

type Listed = Awaited<ReturnType<typeof loadMembers>>;
const membersAsked = new Map<string, { at: number; listed: Promise<Listed | null> }>();

function listedNow(areaId: string): Promise<Listed | null> {
  const had = membersAsked.get(areaId);
  if (had !== undefined && Date.now() - had.at <= KEEP_MS) return had.listed;
  const listed = loadMembers(areaId).catch(() => null);
  membersAsked.set(areaId, { at: Date.now(), listed });
  return listed;
}

/** Die Mitglieder einer Gruppe (eine Minute lang dieselbe Antwort) — `null`: der Betrachter liest sie nicht. */
export const membersNow = (areaId: string): Promise<readonly Member[] | null> => listedNow(areaId).then((r) => r?.members ?? null);

/** 2026-12-31 — classes that open a world of this group without belonging to it (the same answer of the service). */
export const guestsNow = (areaId: string): Promise<readonly MemberGuest[]> => listedNow(areaId).then((r) => r?.guests ?? []);

/** Who is in this group has changed: the next question goes to the service again. */
export const forgetMembers = (areaId: string): void => { membersAsked.delete(areaId); };

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  ringAsked = null; areasAsked = null; membersAsked.clear();
});
