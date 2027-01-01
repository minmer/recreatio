/**
 * BIBLIOTHEKEN AUF EINER SEITE LESEN (2026-10-22) — seit Schritt 8 auch die
 * Bazy wiedzy (`cogita/pageBase.ts`).
 *
 * Wer eine Bibliothek liest, entscheidet ihr Bereich. Eine Seite holt darum
 * keine „veröffentlichten Fassungen" mehr, sondern dieselben Hüllen wie ein
 * Mitglied und öffnet sie hier, im Browser:
 *
 * <code>
 *   öffentlicher Bereich   /library/{id}/open  + /area/{id}/key?epoch=   (ohne Konto)
 *   sonst, als Mitglied    /workspace/library/{id}/entries + die eigenen Schlüssel
 *   sonst                  nichts — die Seite sagt, dass sie die Bibliothek nicht lesen kann
 * </code>
 *
 * Verweise reichen über die Bibliothek hinaus. Was hier fehlt, sucht
 * `/library/where`: liegt es in einer Bibliothek, die dieser Browser lesen
 * darf, wird sie dazugeholt; sonst bleibt der Verweis ein Verweis ohne Ziel —
 * man sieht, dass es ihn gibt, aber nichts über das, worauf er zeigt
 * (`unreadable()` in `libraryMarkup.ts`).
 */

import { forgetOnLeaving } from '../core/leaving';
import { useEffect, useState } from 'react';

import { areaReader, type AreaReader } from '../areas/areaRead';
import { fromBase64Url } from '../core/crypto';
import { ringHere } from '../core/ringOf';
import { carryLinks, Unreachable, whoIsThere } from '../core/session';
import { heldProofs } from '../links/linkAccess';
import { heldLinks } from '../links/linkKeep';
import { libraryWhere, loadEntries, loadLibraries, loadOpen, loadPublicKeyAt, loadSeatEntries, loadSeatLibrary, type LibraryRow, type OpenRead } from './library';
import { seatsToTry, unlockSeat } from '../seats/seatUnlock';
import { citedSource, followCited } from './citedRead';
import { fieldRefs, FIGURES_KIND, type LibEntry } from './libraryKinds';
import { refsOf } from './refIndex';
import { accountStore, libraryCacheOn, readOnlyStore, type Entry, type LibraryStore } from './libraryStore';
import { visitorData } from './visitorSees';
import { shownToVisitors } from './voices/lines';
import { TEXT_KINDS } from './sourceText';

/** 0162 — the voices whose singers agreed to be heard by everyone. */
const agreedIn = (r: OpenRead): ReadonlySet<string> => new Set((r.voices ?? []).map((v) => v.toLowerCase()));

let reader: AreaReader | null = null;
const readerOf = (): AreaReader => (reader ??= areaReader());

const publicKeys = new Map<string, Promise<Uint8Array | undefined>>();

/** Die Schlüssel der Epochen — zuerst die offengelegten, dann was dieser Browser sonst hält (Link, Platz, Konto). */
async function keysOf(areaId: string, epochs: readonly number[]): Promise<ReadonlyMap<number, Uint8Array>> {
  const out = new Map<number, Uint8Array>();
  for (const epoch of new Set(epochs)) {
    const at = `${areaId}:${epoch}`;
    let shown = publicKeys.get(at);
    if (shown === undefined) {
      shown = loadPublicKeyAt(areaId, epoch).then((k) => (k.epoch === epoch ? fromBase64Url(k.key) : undefined), () => undefined);
      publicKeys.set(at, shown);
    }
    const key = (await shown) ?? (await readerOf().key(areaId, epoch).catch(() => undefined));
    if (key !== undefined) out.set(epoch, key);
  }
  return out;
}

/** 2026-10-22 (Schritt 8) — der Schlüssel einer Epoche, wie die Seite ihn hat (offengelegt, oder über Link, Platz, Konto). */
export const pageKey = (areaId: string, epoch: number): Promise<Uint8Array | undefined> => keysOf(areaId, [epoch]).then((keys) => keys.get(epoch));

/* -- Die Speicher der Seite ------------------------------------------------------------- */

const opened = new Map<string, Promise<LibraryStore | null>>();
const ready = new Map<string, LibraryStore>();
const pagePeers = (): LibraryStore[] => [...ready.values()];
/** What was opened here without opening the library itself: for a word on a slide, for a page. */
export const pageStores = (): LibraryStore[] => pagePeers();
/** Die auf dem öffentlichen Weg gelesenen (jeder liest sie). */
const openWay = new Set<string>();

/**
 * 2026-12-10 — EIN PLAN VOR DEM ERSTEN ABGLEICH (eine Welt in Teilen, `cogita/worldScope.ts` `classPlan`): er darf den Speicher auf einen
 * Teil beschränken. Ein Speicher mit Plan ist ein eigener (neben dem ganzen derselben Bibliothek); der öffentliche Weg lädt beim
 * ersten Mal ohnehin alles — dort gilt kein Plan.
 */
export interface PagePlan {
  readonly key: string;
  readonly apply: (store: LibraryStore) => Promise<void>;
}

/** 2026-12-29 — nicht erreicht (kein Netz) ist nicht „darf sie nicht lesen": dann wird beim nächsten Mal neu gefragt. */
const lost = new Set<string>();
export const libraryLost = (libraryId: string): boolean => lost.has(libraryId);

/** Eine Bibliothek für die Seite öffnen — `null`: dieser Browser darf sie nicht lesen (oder erreicht sie nicht: `libraryLost`). */
export function pageLibrary(libraryId: string, plan?: PagePlan): Promise<LibraryStore | null> {
  const key = plan === undefined ? libraryId : `${libraryId}|${plan.key}`;
  let found = opened.get(key);
  if (found === undefined) {
    lost.delete(libraryId);
    found = openOne(libraryId, plan).catch((e: unknown) => {
      if (e instanceof Unreachable) { lost.add(libraryId); opened.delete(key); }
      return null;
    });
    opened.set(key, found);
  }
  return found;
}

/**
 * 2026-12-20 — ANGEMELDET, und die eigene Liste nennt die Bibliothek: gelesen wird als Mitglied, mit der Abschrift dieses Geräts
 * (`libraryStore.ts`) — ohne zuerst nach dem öffentlichen Weg zu fragen. `null`: die Wege unten.
 */
async function ofAccount(libraryId: string): Promise<LibraryStore | null> {
  const ring = ringHere();
  if (ring === null || !libraryCacheOn()) return null;
  const row = (await loadLibraries('kept')).libraries.find((l) => l.libraryId.toLowerCase() === libraryId.toLowerCase());
  return row === undefined ? null : accountStore(ring, row);
}

async function openOne(libraryId: string, plan?: PagePlan): Promise<LibraryStore | null> {
  let open = false;
  let store: LibraryStore | null = await ofAccount(libraryId).catch(() => null);
  const mine = store !== null;

  /* Der öffentliche Weg: die erste Antwort dient gleich als erster Abgleich. */
  let unreached: Unreachable | null = null, cited = false;
  const first = mine ? null : await loadOpen(libraryId, null).catch((e: unknown) => { if (e instanceof Unreachable) unreached = e; return null; });
  if (mine) {
    /* schon da */
  } else if (first !== null) {
    open = true;
    openWay.add(libraryId);
    let pending: OpenRead | null = first;
    let agreed: ReadonlySet<string> = agreedIn(first);
    store = readOnlyStore({ libraryId, areaId: first.areaId }, async (since, ids, kinds) => {
      if (pending !== null && since === null && ids === undefined && kinds === undefined) { const r = pending; pending = null; return r; }
      const r = await loadOpen(libraryId, since, ids, kinds);
      agreed = agreedIn(r);
      return r;
    }, keysOf);
    store.dressAs((kind, data) => shownToVisitors(kind, visitorData(kind, data), agreed));
  } else {
    /* Der Weg eines Mitglieds (oder eines Links): die Liste der Bibliotheken nennt den Bereich — 2026-10-22 auch einer Baza wiedzy. */
    const row = await memberRow(libraryId);
    if (row !== undefined) store = readOnlyStore(row, (since, ids, kinds) => loadEntries(libraryId, since, ids, kinds), keysOf);
    else {
      /*
        2026-11-24 — DER WEG EINES PLATZES (eine Person ohne Konto, etwa einer Klasse, auf einem neuen Gerät mit nur ihrem
        eigenen Link): der Platz dieser Seite zuerst, dann die anderen, die dieser Browser hält. Er schliesst auf, was er lesen
        darf (`seatUnlock.ts`), und liest über seinen eigenen Weg.
      */
      const seat = await seatRowOf(libraryId);
      if (seat === null) { if (unreached !== null) throw unreached; return null; }
      cited = seat.cited;
      store = readOnlyStore(seat.row, cited
        ? citedSource((ids) => loadSeatEntries(seat.token, libraryId, null, ids), () => [...ready.values()].flatMap((one) => one.all()))
        : (since, ids, kinds) => loadSeatEntries(seat.token, libraryId, since, ids, kinds), keysOf);
    }
  }

  if (store === null) return null;
  store.setPeers(pagePeers);
  const readyKey = plan === undefined ? libraryId : `${libraryId}|${plan.key}`;
  ready.set(readyKey, store);
  try {
    if (plan !== undefined && !open) await plan.apply(store);
    await store.ready();
    if (cited) await followCited(store);
  } catch (e) {
    ready.delete(readyKey);
    if (e instanceof Unreachable) throw e;
    return null;
  }
  void reach(store);
  return store;
}

/**
 * Die Zeile einer Bibliothek aus der Liste — als Mitglied, sonst (2026-10-27) als Link ohne Konto: dann reisen ab
 * jetzt seine Beweise mit (wie im Kalender, `linkMe.ts`), und der Dienst nennt die Bibliotheken der Bereiche, die
 * der Link liest. So lernt, wer den Link eines Kurses bekommen hat, auf dessen Seite ohne Konto.
 */
async function memberRow(libraryId: string): Promise<LibraryRow | undefined> {
  const find = () => loadLibraries().then((r) => r.libraries.find((l) => l.libraryId === libraryId), () => undefined);
  const found = await find();
  if (found !== undefined || heldLinks().length === 0 || (await whoIsThere()) !== null) return found;
  carryLinks(heldProofs);
  return find();
}

/** 2026-11-24 — die Zeile einer Bibliothek über einen behaltenen Platz (der dieser Seite zuerst) — `null`: keiner liest sie. */
async function seatRowOf(libraryId: string): Promise<{ token: string; row: LibraryRow; cited: boolean } | null> {
  for (const token of seatsToTry().slice(0, 6)) {
    if (!(await unlockSeat(token))) continue;
    const row = await loadSeatLibrary(token, libraryId).catch(() => null);
    if (row !== null) return { token, row, cited: row.cited === true };
  }
  return null;
}

/**
 * 2026-12-26 — NUR EINIGE ARTEN EINER BIBLIOTHEK, auf demselben Weg wie die Seite (öffentlich, Link, Platz), ohne sie zu laden oder für den
 * Tab zu behalten: was eine Welt über sich sagt (`cogita/worlds/near.ts`), wenn niemand angemeldet ist. `null`: dieser Browser darf sie nicht lesen.
 */
export async function peekLibrary(libraryId: string, kinds: readonly string[], slot = ''): Promise<{ readonly entries: readonly Entry[]; readonly areaId: string; readonly open: boolean } | null> {
  const here = ready.get(libraryId);
  if (here?.loaded === true) return { entries: (await here.peek(kinds, slot)).entries, areaId: here.areaId, open: openWay.has(libraryId) };
  const first = await loadOpen(libraryId, null, undefined, kinds).catch(() => null);
  let store: LibraryStore;
  if (first !== null) { openWay.add(libraryId); store = readOnlyStore({ libraryId, areaId: first.areaId }, () => Promise.resolve(first), keysOf, 'aside'); }
  else {
    const row = await memberRow(libraryId);
    const seat = row === undefined ? await seatRowOf(libraryId) : null;
    /* A source only for what is cited: it has nothing to say about itself. */
    if (seat?.cited === true) return null;
    if (row !== undefined) store = readOnlyStore(row, (since, ids, only) => loadEntries(libraryId, since, ids, only), keysOf, 'aside');
    else if (seat !== null) store = readOnlyStore(seat.row, (since, ids, only) => loadSeatEntries(seat.token, libraryId, since, ids, only), keysOf, 'aside');
    else return null;
  }
  return { entries: (await store.peek(kinds, slot)).entries, areaId: store.areaId, open: first !== null };
}

/** Ziele, die schon gefragt wurden — eine Kennung wird nur einmal gesucht. */
const asked = new Set<string>();

/** Die Verweise eines Speichers, die nirgends liegen: suchen und, wo erlaubt, ihre Bibliotheken dazuholen. */
async function reach(store: LibraryStore): Promise<void> {
  const missing = new Set<string>();
  for (const entry of store.all()) {
    /* 2026-10-24 — das Verzeichnis eines Textes zeigt auf sein Werk und seine Teile — nichts, was die Seite dazuholen müsste. */
    if (TEXT_KINDS.has(entry.kind) || entry.kind === FIGURES_KIND) continue;
    /* 2026-10-22 (Schritt 11) — auch was der Zapis nennt (ein Słowo, ein Widok einer Baza): `refsOf` liest Felder, Zapis, Plan und die Zellen von Bausteinen. */
    for (const ref of [...fieldRefs(entry), ...refsOf(entry, () => undefined).map((r) => r.target)]) {
      if (!asked.has(ref) && store.get(ref) === undefined) missing.add(ref);
    }
  }
  const ids = [...missing];
  for (const id of ids) asked.add(id);
  const libraries = new Set<string>();
  for (let i = 0; i < ids.length; i += 400) {
    const found = await libraryWhere(ids.slice(i, i + 400)).catch(() => ({ found: [] }));
    for (const one of found.found) if (!opened.has(one.libraryId)) libraries.add(one.libraryId);
  }
  await Promise.all([...libraries].map((id) => pageLibrary(id)));
}

/**
 * Einen Eintrag für die Seite finden: in der genannten Bibliothek, bei ihren
 * Nachbarn — oder, ist er umgezogen (ein Text, der öffentlich wurde), dort,
 * wo `/library/where` ihn findet. `null`: dieser Leser darf ihn nicht lesen.
 */
export async function findOnPage(libraryId: string, entryId: string): Promise<{ store: LibraryStore; entry: LibEntry } | null> {
  const store = await pageLibrary(libraryId);
  const here = store?.get(entryId);
  if (store !== null && here !== undefined) return { store, entry: here };
  const where = await libraryWhere([entryId]).catch(() => ({ found: [] }));
  const home = where.found[0]?.libraryId;
  if (home === undefined) return null;
  const there = await pageLibrary(home);
  const entry = there?.get(entryId);
  return there === null || entry === undefined ? null : { store: there, entry };
}

/** Eine Bibliothek auf der Seite — mit allem, was sie erreicht; zeichnet neu, wenn etwas dazukommt. */
export function usePageLibrary(libraryId: string | null): {
  readonly store: LibraryStore | null;
  readonly revision: number;
  readonly state: 'loading' | 'ready' | 'closed';
  /** Bei `closed`, weil der Dienst nicht zu erreichen war: noch einmal versuchen. */
  readonly retry: (() => void) | null;
} {
  const [store, setStore] = useState<LibraryStore | null>(libraryId === null ? null : ready.get(libraryId) ?? null);
  const [state, setState] = useState<'loading' | 'ready' | 'closed'>(store === null ? 'loading' : 'ready');
  const [revision, setRevision] = useState(0);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (libraryId === null) { setStore(null); setState('closed'); return undefined; }
    let alive = true;
    let off: (() => void) | null = null;
    setState(ready.has(libraryId) ? 'ready' : 'loading');
    void pageLibrary(libraryId).then((found) => {
      if (!alive) return;
      setStore(found);
      setState(found === null ? 'closed' : 'ready');
      if (found !== null) off = found.subscribe(() => setRevision(found.revision));
    });
    return () => { alive = false; off?.(); };
  }, [libraryId, round]);

  return { store, revision, state, retry: state === 'closed' && libraryId !== null && libraryLost(libraryId) ? () => setRound((n) => n + 1) : null };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  reader = null; opened.clear(); ready.clear(); openWay.clear(); lost.clear(); asked.clear(); publicKeys.clear();
});
