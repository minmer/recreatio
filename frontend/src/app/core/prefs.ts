/**
 * DER GEMERKTE STAND (0054) — was man zuletzt offen hatte, und in welcher
 * Reihenfolge man die Dinge benutzt.
 *
 * Nach dem Neuladen stand bisher das alphabetisch Erste da: der erste
 * Terminarz, der erste Bereich — gleich, woran man gerade arbeitete. Jetzt
 * merkt sich jeder Teil des Arbeitsplatzes (ein `scope`), was zuletzt gewählt
 * war, und die Listen stellen das zuletzt Benutzte nach vorn.
 *
 * <b>Versiegelt, unter dem Schlüssel des Kontos.</b> Der Dienst hebt eine
 * Hülle auf (`/workspace/state`) und weiss nicht, was darin steht — also auch
 * nicht, was man zuletzt angesehen hat. Auf jedem Gerät, an dem man sich
 * anmeldet, gilt derselbe Stand. Ist der Schlüssel gerade nicht offen (die
 * Karte fragt nach dem Passwort), merkt sich der Stand nur diese Karte.
 *
 * <b>Ein Speicher für die ganze Karte</b>, mit einem Haken (`useRecent`) je
 * Teil: gelesen wird einmal, geschrieben gebündelt eine Sekunde nach der
 * letzten Änderung — nicht bei jedem Klick eine Runde zum Dienst.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';

import { callFrom, wasCopy, type From } from './copies';
import { aad, Field, fromBase64Url, openText, sealText, toBase64Url } from './crypto';
import { onReach, reachable } from './reach';
import { keysFor } from './ringOf';
import { call, whoIsThere, whoNow, type Who } from './session';

interface Stored {
  readonly v: 1;
  /** Je Teil die Kennungen, zuletzt benutzt zuerst. */
  readonly recent: Record<string, readonly string[]>;
  /** Je Teil ein einzelner Wert — eine Ansicht, ein Filter. */
  readonly values: Record<string, string>;
}

const EMPTY: Stored = { v: 1, recent: {}, values: {} };

/** Wie viele je Teil — genug für jede Liste, die man vorn sortieren will. */
const KEEP = 40;

const stateAad = (accountId: string) => aad('account', 'state', accountId, Field.WorkspaceState, 1);

/*
 * 2026-12-20 — DREI SCHICHTEN: `base`, was gelesen wurde (zuerst die Abschrift dieses Geräts, dann der Dienst), `mine`, was in dieser
 * Karte gewählt wurde (gewinnt immer), und `state`, beides zusammen. Geschrieben wird erst, wenn der DIENST gelesen ist (`asked`):
 * ein Stand, den er gerade nicht geben konnte, darf ihn nicht mit einem fast leeren überschreiben.
 */
let base: Stored = EMPTY;
let mine: Stored = EMPTY;
let state: Stored = EMPTY;
let loaded: Promise<void> | null = null;
let asked: Promise<boolean> | null = null;
const merge = (): void => { state = { v: 1, recent: { ...base.recent, ...mine.recent }, values: { ...base.values, ...mine.values } }; };
let sealer: { key: Uint8Array; accountId: string } | null = null;
let timer: number | null = null;
/* Zählt die Abmeldungen (`forget`): ein Laden, das davor begann, legt danach nichts mehr ab. */
let era = 0;
const listeners = new Set<() => void>();

const notify = () => { for (const one of listeners) one(); };

/** Die Hülle holen (von diesem Gerät oder vom Dienst) und öffnen. `true`: gelesen — auch, wenn noch keine da war. */
async function read(who: Who, from: From, when: number): Promise<boolean> {
  const { ring, graph } = await keysFor(who, from);
  if (ring === null || graph.personRoleId === null || when !== era) return false;
  const own = { key: ring.keyOf(graph.personRoleId), accountId: who.accountId };
  const found = await callFrom<{ stateSealed: string | null }>(from, '/workspace/state');
  if (when !== era) return false;
  const copy = from === 'kept' || wasCopy('/workspace/state');
  if (!copy) sealer = own;
  try {
    const opened = found.stateSealed === null ? {} : JSON.parse(await openText(own.key, stateAad(own.accountId), fromBase64Url(found.stateSealed))) as Partial<Stored>;
    if (when !== era) return false;
    base = { v: 1, recent: opened.recent ?? {}, values: opened.values ?? {} };
    merge();
    notify();
  } catch {
    // Ein Stand, der nicht aufgeht, ist kein Fehler — dann beginnt er eben leer.
  }
  return !copy;
}

/**
 * Einmal je Karte: zuerst, was dieses Gerät hat, und zugleich der Dienst. Das Versprechen gilt, sobald einer von beiden etwas gab —
 * sagt der Dienst danach etwas anderes, zeigen es die Ansichten von selbst (`notify`). Gelingt beides nicht, beginnt der Stand leer.
 */
function load(): Promise<void> {
  if (loaded !== null) return loaded;

  const when = era;
  loaded = (async () => {
    const who = whoNow() ?? await whoIsThere().catch(() => null);
    if (when !== era) return;
    /*
     * Noch niemand (SMS ohne Konto, 2026-10-26): beim nächsten Mal wieder fragen. Sonst bliebe der
     * Stand nach der Anmeldung leer — und, weil ohne Schlüssel nichts hinausgeht, auch ungemerkt.
     */
    if (who === null) { loaded = null; return; }
    let late = false;
    const early = read(who, 'kept', when).then(() => true, () => false);
    const service = fromService(who, when).then(() => { late = true; });
    if (!await early && !late) await service;
  })();

  return loaded;
}

/** Der Dienst hat den Stand gesagt — erst dann darf einer hinaus. Misslingt es, fragt die nächste Änderung wieder. */
function fromService(who: Who, when: number): Promise<boolean> {
  if (asked !== null) return asked;
  const one = read(who, 'service', when).catch(() => false);
  asked = one;
  void one.then((said) => { if (!said && asked === one) asked = null; });
  return one;
}

/*
 * VERSIEGELT WIRD SOFORT, GESCHICKT GEBÜNDELT. Jede Änderung wird gleich
 * versiegelt und liegt fertig da (`ready`); hinaus geht sie eine Sekunde
 * nach der letzten Änderung — oder sofort, wenn die Karte verschwindet. Dann
 * bleibt keine Zeit mehr zum Verschlüsseln: was geht, muss schon fertig sein.
 */
let ready: string | null = null;
let sealing = 0;
/** Eine Änderung konnte nicht hinaus (kein Dienst): sobald er wieder antwortet, geht sie. */
let waiting = false;
onReach(() => { if (reachable() && waiting) save(); });

async function reseal(): Promise<void> {
  const when = era;
  await load();
  if (asked === null || !await asked) {
    const who = whoNow() ?? await whoIsThere().catch(() => null);
    if (who === null || when !== era || !await fromService(who, when)) { waiting = when === era; return; }
  }
  if (sealer === null || when !== era) return;
  waiting = false;
  const turn = ++sealing;
  try {
    const sealed = toBase64Url(await sealText(sealer.key, stateAad(sealer.accountId), JSON.stringify(state)));
    if (turn === sealing) ready = sealed;
  } catch {
    // Dann eben beim nächsten Mal.
  }
}

/** Was fertig ist, hinaus — `keepalive`: auch wenn die Karte gerade geschlossen wird. */
function post(): void {
  if (ready === null) return;
  const body = JSON.stringify({ stateSealed: ready });
  ready = null;
  call('/workspace/state', { method: 'POST', keepalive: true, body }).catch(() => undefined);
}

function save(): void {
  void reseal();
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    void reseal().then(post);
  }, 1000);
}

/*
 * WER DIE KARTE SCHLIESST, VERLIERT NICHTS. Wer die Ansicht umschaltet und
 * gleich schliesst, fände sonst beim nächsten Mal den Stand von davor. Sobald
 * die Karte verschwindet (Schliessen, Wechsel, Telefon gesperrt), geht, was
 * noch wartet, sofort hinaus.
 */
function flush(): void {
  if (timer === null) return;
  window.clearTimeout(timer);
  timer = null;
  post();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
}

/** Etwas wurde benutzt: nach vorn. */
export function touch(scope: string, id: string): void {
  if (id === '') return;
  const was = state.recent[scope] ?? [];
  if (was[0] === id) return;
  mine = { ...mine, recent: { ...mine.recent, [scope]: [id, ...was.filter((one) => one !== id)].slice(0, KEEP) } };
  merge();
  notify();
  save();
}

export function setValue(scope: string, value: string): void {
  if (state.values[scope] === value) return;
  mine = { ...mine, values: { ...mine.values, [scope]: value } };
  merge();
  notify();
  save();
}

/** Für Prüfstände und die Abmeldung: alles vergessen. */
export function forget(): void {
  /* Was noch wartet, gehört dem, der geht — es darf nicht unter dem Nächsten hinausgehen. */
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
  ready = null;
  sealing++;
  era++;
  waiting = false;
  base = EMPTY; mine = EMPTY; state = EMPTY;
  loaded = null; asked = null;
  sealer = null;
  notify();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/**
 * Die zuletzt benutzten Dinge eines Teils — und wie man sie ordnet.
 *
 * `order` stellt das zuletzt Benutzte nach vorn und lässt den Rest, wie er
 * war (die Reihenfolge des Aufrufers — meist alphabetisch). `last` ist das
 * zuletzt Benutzte, das es in `items` noch gibt.
 */
export function useRecent(scope: string): {
  readonly ids: readonly string[];
  readonly ready: boolean;
  order: <T>(items: readonly T[], idOf: (item: T) => string) => T[];
  last: <T>(items: readonly T[], idOf: (item: T) => string) => T | null;
  touch: (id: string) => void;
} {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => state);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void load().then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);

  const ids = snapshot.recent[scope] ?? [];
  const rank = new Map(ids.map((id, i) => [id, i]));

  return {
    ids,
    ready,
    order: (items, idOf) => [...items].sort((a, b) => (rank.get(idOf(a)) ?? KEEP) - (rank.get(idOf(b)) ?? KEEP)),
    last: (items, idOf) => {
      for (const id of ids) {
        const found = items.find((one) => idOf(one) === id);
        if (found !== undefined) return found;
      }
      return null;
    },
    touch: (id: string) => touch(scope, id)
  };
}

/** Ein gemerkter Wert ausserhalb der Ansicht (der Läufer im Hintergrund) — nachdem der Stand geladen ist. */
export async function remembered(scope: string, fallback: string): Promise<string> {
  await load();
  return state.values[scope] ?? fallback;
}

/** Ein gemerkter Wert eines Teils — eine Ansicht, ein Filter. */
export function useRemembered(scope: string, fallback: string): [string, (value: string) => void, boolean] {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => state);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void load().then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);

  return [snapshot.values[scope] ?? fallback, (value: string) => setValue(scope, value), ready];
}
