/**
 * WAS DIE TEILE EINES WIDOKS LADEN (0094) — einmal je Karte und halbe Minute.
 *
 * Auf einer Seite des Warsztat stehen mehrere Teile, und mehrere brauchen
 * dasselbe: die Bereiche, die Module, die Rozmowy. Jeder für sich hätte jede
 * Liste einmal geholt. Hier liegt jede Frage als Versprechen, und wer nach
 * ihr fragt, bekommt dasselbe — bis sie veraltet ist (30 s) oder jemand
 * etwas geändert hat (`invalidate`).
 */

import { forgetOnLeaving } from '../core/leaving';
import { useEffect, useState } from 'react';

import { loadAgenda, openAgenda, type OpenedItem } from '../calendar/agenda';
import { loadAreas, type AreaRow } from '../areas/area';
import { loadChats, type ChatRow } from '../chat/chat';
import { keptFirst, type From } from '../core/copies';
import { loadDesk, type Desk } from './desk';
import type { Ring } from '../core/keys';
import { loadLinks, type LinkRow } from '../links/linkAccess';
import { loadModules, type ModuleRow } from '../modules/module';

const FRESH_MS = 30_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  const had = cache.get(key);
  if (had !== undefined && Date.now() - had.at < FRESH_MS) return had.value as Promise<T>;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => { if (cache.get(key)?.value === value) cache.delete(key); });
  return value;
}

/** Nach einer Änderung: alles neu fragen. */
export const invalidate = (): void => { cache.clear(); };

/** Der Warsztat hält seine Seiten und Rollen selbst (`Workspace`) — nach einem Anfang, der eine Seite anlegt, liest er sie neu. */
export const DESK_EVENT = 'recreatio:desk';
export const refreshDesk = (): void => { window.dispatchEvent(new Event(DESK_EVENT)); };

/*
 * 2026-12-20 — `'kept'`: was dieses Gerät von zuletzt weiss (`core/copies.ts`), gleich — es kommt nicht in die Ablage hier, und es wird
 * nur mit `useKept` gefragt, das zugleich den Dienst fragt.
 */
/** 2026-10-16 — der Schreibtisch für den Rahmen (Seitenleiste: wer keine Seite führt, sieht weniger). */
export const deskNow = (from: From = 'service'): Promise<Desk> => (from === 'kept' ? loadDesk('kept') : once('desk', () => loadDesk()));
export const areasNow = async (from: From = 'service'): Promise<readonly AreaRow[]> =>
  (from === 'kept' ? (await loadAreas('kept')).areas : once('areas', async () => (await loadAreas()).areas));
export const modulesNow = async (from: From = 'service'): Promise<readonly ModuleRow[]> =>
  (from === 'kept' ? (await loadModules('kept')).modules : once('modules', async () => (await loadModules()).modules));
export const chatsNow = async (from: From = 'service'): Promise<readonly ChatRow[]> =>
  (from === 'kept' ? (await loadChats('kept')).chats : once('chats', async () => (await loadChats()).chats));
export const linksNow = (): Promise<readonly LinkRow[]> => once('links', async () => (await loadLinks()).invites);

/** Die Termine der nächsten Tage, geöffnet — ab heute 0:00. */
export function agendaNow(ring: Ring, days: number, source: From = 'service'): Promise<readonly OpenedItem[]> {
  const load = async (): Promise<readonly OpenedItem[]> => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + days);
    const [{ occurrences }, areas] = await Promise.all([loadAgenda(from, to, source), areasNow(source)]);
    const opened = await openAgenda(ring, occurrences.filter((o) => o.status !== 'cancelled'), areas);
    return opened.sort((a, b) => a.occurrence.startsAt.localeCompare(b.occurrence.startsAt));
  };
  return source === 'kept' ? load() : once(`agenda:${days}`, load);
}

/** 2026-12-20 — wie `useLoaded`, aber zuerst, was dieses Gerät behielt, dann der Dienst. Ändert sich nur `deps`, bleibt das Alte stehen, bis das Neue da ist. */
export function useKept<T>(load: ((from: From) => Promise<T>) | null, deps: readonly unknown[]): T | null | undefined {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (load === null) { setValue(undefined); return undefined; }
    let alive = true;
    void keptFirst(load, (found) => { if (alive) setValue(() => found); }).catch(() => { if (alive) setValue((had) => had ?? null); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

/** Einmal laden, mit Zustand: `undefined` lädt, `null` ging nicht. */
export function useLoaded<T>(load: (() => Promise<T>) | null, deps: readonly unknown[]): T | null | undefined {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (load === null) { setValue(undefined); return undefined; }
    let alive = true;
    setValue(undefined);
    load().then((found) => { if (alive) setValue(found); }, () => { if (alive) setValue(null); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  invalidate(); cache.clear();
});
