/**
 * IN WELCHEN GRUPPEN EINE NUMMER STEHT (2026-12-26) — neben dem Namen in der Liste der SMS und im Kopf des Gesprächs.
 *
 * <code>
 *   contact   die Gruppen des Kontakts (Kontakty)
 *   form      die Gruppe der Formulare, in der ein Eintrag mit dieser Nummer steht — ohne Gruppe das Formular
 *   area      Gruppen und Rollen, in denen der Mensch hinter der Nummer Mitglied ist (`people/peopleList.ts`)
 * </code>
 *
 * Berechnet nur in diesem Browser aus dem, was das Konto ohnehin liest; keine Nummer geht zum Dienst. Weil dafür viele Formulare
 * geöffnet werden, bleibt das Ergebnis versiegelt auf dem Gerät (`copies.ts`, im strengen Betrieb nicht): beim nächsten Mal steht es
 * sofort da und wird danach erneuert.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useCallback, useEffect, useState } from 'react';

import { keepText, keptText } from '../core/copies';
import type { Who } from '../core/session';
import { loadModules, type FormGroup, type ModuleRow } from '../modules/module';
import { formEntries, type KnownEntry } from '../people/knownPeople';
import { peopleNow, type PeopleRow } from '../people/peopleList';
import { groupPath } from '../people/peoplePaths';
import { refKey } from '../people/refs';
import type { Contact } from './contactStore';
import { contactsOf } from './lines';
import { phoneKey } from './numbers';

export interface NumberGroup {
  readonly name: string;
  readonly kind: 'contact' | 'form' | 'area';
  /** Die Seite der Gruppe — `null`: sie hat keine (eine Gruppe aus Kontakty, eine Rolle). */
  readonly href: string | null;
}
export type GroupTable = Readonly<Record<string, readonly NumberGroup[]>>;

/** Rein — `phoneKey` → seine Gruppen: erst die der Formulare, dann Mitgliedschaften, dann Kontakty; jeder Name einmal. */
export function groupTable(o: {
  readonly contacts: readonly Pick<Contact, 'id' | 'phones' | 'groups'>[];
  readonly entries: readonly Pick<KnownEntry, 'ref' | 'phones' | 'formId' | 'form'>[];
  readonly modules: readonly Pick<ModuleRow, 'moduleId' | 'name' | 'extendsId' | 'groupId'>[];
  readonly folders: readonly Pick<FormGroup, 'groupId' | 'name' | 'nameLocked'>[];
  readonly people: readonly Pick<PeopleRow, 'refs' | 'from'>[];
}): GroupTable {
  const found = new Map<string, NumberGroup[]>();
  const add = (number: string, group: NumberGroup) => {
    const name = group.name.trim();
    if (number === '' || name === '') return;
    const list = found.get(number) ?? [];
    if (list.some((g) => g.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return;
    found.set(number, [...list, { ...group, name }]);
  };

  const modules = new Map(o.modules.map((m) => [m.moduleId, m]));
  const folders = new Map(o.folders.filter((f) => f.nameLocked !== true).map((f) => [f.groupId, f]));
  const formGroup = (e: Pick<KnownEntry, 'formId' | 'form'>): NumberGroup => {
    /* Ein Zusatzformular gehört zu seinem Hauptformular. */
    let main = modules.get(e.formId);
    for (let i = 0; i < 5 && main?.extendsId != null && modules.has(main.extendsId); i++) main = modules.get(main.extendsId);
    const folder = main?.groupId == null ? undefined : folders.get(main.groupId);
    if (folder !== undefined) return { name: folder.name, kind: 'form', href: groupPath(`folder:${folder.groupId}`) };
    return { name: main?.name ?? e.form, kind: 'form', href: groupPath(`form:${main?.moduleId ?? e.formId}`) };
  };

  const byRef = new Map(o.people.flatMap((row) => row.refs.map((r) => [refKey(r), row] as const)));
  const memberOf = (number: string, key: string) => {
    for (const f of byRef.get(key)?.from ?? []) {
      if (f.kind === 'role' && f.name !== null) add(number, { name: f.name, kind: 'area', href: null });
      if (f.kind === 'member' || f.kind === 'seat') add(number, { name: f.group, kind: 'area', href: f.areaId === undefined ? null : groupPath(`area:${f.areaId}`) });
    }
  };

  for (const e of o.entries) for (const p of e.phones) add(p.key, formGroup(e));
  for (const e of o.entries) if (e.ref !== null) for (const p of e.phones) memberOf(p.key, refKey(e.ref));
  for (const c of o.contacts) for (const p of c.phones) memberOf(phoneKey(p.number), `contact:${c.id}`);
  for (const c of o.contacts) for (const p of c.phones) for (const g of c.groups) add(phoneKey(p.number), { name: g, kind: 'contact', href: null });
  return Object.fromEntries(found);
}

const SLOT = 'sms:groups:v1';
const KEEP_MS = 10 * 60_000;
const NONE: readonly NumberGroup[] = [];

let last: { readonly accountId: string; readonly table: GroupTable; readonly at: number } | null = null;
let running: { readonly accountId: string; readonly done: Promise<void> } | null = null;
const listeners = new Set<() => void>();
const show = (accountId: string, table: GroupTable, at: number): void => {
  last = { accountId, table, at };
  for (const one of listeners) one();
};

/** Zuerst, was dieses Gerät behielt, dann neu — höchstens alle zehn Minuten und nie zweimal zugleich. */
function look(who: Who): void {
  const accountId = who.accountId;
  if (running?.accountId === accountId || (last?.accountId === accountId && Date.now() - last.at < KEEP_MS)) return;
  const done = (async () => {
    if (last?.accountId !== accountId) {
      const text = await keptText(SLOT).catch(() => null);
      if (text !== null) try { show(accountId, JSON.parse(text) as GroupTable, 0); } catch { /* dann neu */ }
    }
    const contacts = await contactsOf(who).catch(() => null);
    /* Ist noch nichts da, stehen die Gruppen aus Kontakty schon — die Formulare brauchen länger. */
    if (contacts !== null && last?.accountId !== accountId) show(accountId, groupTable({ contacts, entries: [], modules: [], folders: [], people: [] }), 0);
    const [entries, found, people] = await Promise.all([formEntries().catch(() => null), loadModules().catch(() => null), peopleNow().catch(() => null)]);
    /* Fehlt ein Teil (kein Netz), bleibt das Alte stehen: eine halbe Liste sähe aus, als wäre jemand ausgetreten. */
    if (contacts === null || entries === null || found === null || people === null) return;
    const table = groupTable({ contacts, entries: entries.entries, modules: found.modules, folders: found.groups ?? [], people: people.rows });
    show(accountId, table, Date.now());
    await keepText(SLOT, JSON.stringify(table)).catch(() => undefined);
  })().catch(() => undefined).finally(() => { if (running?.done === done) running = null; });
  running = { accountId, done };
}

/** Nummer → Gruppen. Leer, solange nichts da ist (oder ohne Konto). */
export function useNumberGroups(who: Who | null): (number: string) => readonly NumberGroup[] {
  const accountId = who?.accountId ?? null;
  const [table, setTable] = useState<GroupTable | null>(last !== null && last.accountId === accountId ? last.table : null);
  useEffect(() => {
    if (who === null) { setTable(null); return undefined; }
    const take = () => { if (last?.accountId === who.accountId) setTable(last.table); };
    take();
    listeners.add(take);
    /* Erst die Gespräche, dann die Suche: sie öffnet beim ersten Mal die Antworten jedes Formulars. */
    const timer = window.setTimeout(() => look(who), 800);
    return () => { listeners.delete(take); window.clearTimeout(timer); };
  }, [who]);
  return useCallback((number: string) => table?.[phoneKey(number)] ?? NONE, [table]);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  last = null; running = null; for (const l of listeners) l();
});
