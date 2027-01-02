/**
 * DIE OFFENE BIBLIOTHEK IM BROWSER (0064).
 *
 * <b>Alles, was der Dienst nicht kann, geschieht hier:</b> öffnen, suchen,
 * Verweise und Rückverweise („wo wird dieses Zitat genannt?"), Schlüssel
 * eindeutig machen, und vor dem Veröffentlichen ausrechnen, was mitgeht.
 * Der Dienst gleicht nur ab — dieser Speicher holt beim zweiten Mal bloss,
 * was sich seither geändert hat.
 *
 * Ein Speicher je Bibliothek und Tab, über Ansichten hinweg: wer von der
 * Liste in einen Eintrag und zurück geht, lädt nicht neu.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useEffect, useState } from 'react';

import { areaKeys, areaKeysFor, newestKey } from '../chat/chat';
import { idbDelete, idbForget, idbGet, idbKeys, idbPut } from '../core/idb';
import { Pace } from '../core/steps';
import { copyLater } from './aiWait';
import { dropRows, keepRows, readRows } from './keptRows';
import { newId } from '../core/ids';
import { t } from '../core/i18n';
import type { Ring } from '../core/keys';
import {
  forgetEntries, forgetLibraryNames, loadEntries, loadLibraries, moveEntry, knownLibrariesFrom, NOTE_ROW_KIND, notesRowOf, onLibraryGone, openedLibraryKind, openedLibraryRow, openEntry, openLibraries, putEntries, putEntry, putTogether, removeEntries, removeEntry, sealEntry, withdrawEntries,
  type EntryDoc, type EntrySource, type LibraryRow, type PublishedAs, type PutEntryRow, type EntryRoom, type SealedEntry, loadRoom
} from './library';
import { planForget } from './forget';
import { originOf } from './libraryCite';
import { MERGED, mergeEntryData, mergedOf, NOT_SAME, swapId } from './libraryDuplicates';
import {
  ALIASES, aliasesOf, entryTitle, fieldRefs, FIGURES_KIND, kindOf, recordsOf, mapMarkups, markupsOf, nextAliases, PUBLICATION_KIND, refTarget, saidOn, storedMarkup, suggestKey, tagsOf, uniqueKey,
  type EntryData, type LibEntry, type Lookup
} from './libraryKinds';
import { citedKeys, mapRefTokens } from './libraryMarkup';
import { HEAVY_KINDS, TEXT_KIND } from './sourceText';
import { keepsKey, whoNow, WorkspaceError } from '../core/session';
import { fileUrl, removeFile, uploadFile } from '../cogita/files';
import { fileFits, goesPieced, isPiecedRef, limitMb } from '../cogita/media/fileLimit';
import type { MediaRef } from '../cogita/schema';
import { mediaOf } from './music';
import { ADDITION_KIND } from './additions';
import { FULL_KINDS, MARKED_KINDS, RIGHTS_KIND } from './rights/kind';
import type { PutReach } from './library';
import { openVersion, type VersionRow } from '../cogita/versions';
import { mayStandThere } from './voices/consent';
import { picturesComing, picturesIn, refusePictures, withPictures } from './figures/mayHold';
import { refuseHidden } from '../refs/guard';
import { fold } from '../shell/search';

export interface Entry extends LibEntry {
  /** 2026-10-22 — die Bibliothek (und damit der Bereich), in der er liegt. */
  readonly libraryId: string;
  readonly key?: string;
  readonly version: number;
  readonly epoch: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly publishedAt: string | null;
  /** Eine alte offene Fassung (bis 2026-10-22) — nur noch, damit „Wycofaj stare kopie" sie zurückzieht. */
  readonly publishedAs: PublishedAs | null;
}

/** Was gespeichert wird: ohne Kennung ein neuer Eintrag. */
export interface SaveInput {
  readonly id?: string;
  readonly kind: string;
  readonly key?: string;
  readonly data: EntryData;
  /**
   * 2026-12-23 — AN ENTRY BACK FROM THE TRASH under its own id: the service keeps a tombstone of it, one version above the version it
   * had when it was removed. Only for an id this store does not hold.
   */
  readonly restoreVersion?: number;
}

/** 2026-12-23 — what a save does besides writing: `keepFiles` — the files of removed entries stay (they went to the trash with it). */
/** 0172 — `reach`: how far entries and files of this library go, told together with the records of their rights (`rights/`). */
export interface SaveOptions { readonly keepFiles?: boolean; readonly reach?: PutReach }

/** 2026-11-03 — ein Eintrag, versiegelt und bereit für einen Zapis (`saveAll`), mit dem, was danach hier steht. */
interface Prepared {
  readonly row: PutEntryRow;
  /** The real kind (in my notes the row says `note`, 2026-12-25). */
  readonly kind: string;
  readonly key?: string;
  readonly data: EntryData;
  readonly before: Pick<Entry, 'createdAt' | 'publishedAt' | 'publishedAs'> | undefined;
}

/**
 * 2026-12-08 — EIN ZAPIS EINER BIBLIOTHEK, VORBEREITET (`prepareSave`): versiegelte Zeilen und Löschungen, noch nicht
 * gesendet. `finish` trägt ein, was der Dienst bestätigt hat. `local`: ein Speicher ohne Dienst (Prüfungen, `MemoryStore`)
 * schreibt selbst — `refuses` sagt vorher, ob er es ablehnen würde (alle oder keiner auch dort).
 */
export interface PreparedSave {
  readonly store: LibraryStore;
  readonly rows: readonly PutEntryRow[];
  readonly gone: readonly { readonly entryId: string; readonly version: number }[];
  readonly reach?: PutReach;
  readonly finish: (done: { readonly entries: readonly { entryId: string; version: number; updatedAt: string }[] }) => Promise<Entry[]>;
  readonly local?: { readonly refuses: () => string | null; readonly run: () => Promise<Entry[]> };
}

/**
 * 2026-12-08 — MEHRERE BIBLIOTHEKEN, EIN ZAPIS, EINE TRANSAKTION (ein Werk im Skryptorium und seine Baza wiedzy): alle Teile
 * werden zusammen gesendet (`putTogether`), der Dienst schreibt alle oder keinen. Ein einziger Teil geht den gewohnten Weg
 * (`putEntries`). Leere Teile fallen weg. Scheitert der Zapis, ändert sich hier nichts; ein neuerer Stand irgendwo gleicht
 * jede beteiligte Bibliothek ab.
 */
export async function saveTogether(parts: readonly PreparedSave[], sent?: (done: number, total: number) => void): Promise<Entry[][]> {
  const live = parts.filter((p) => p.rows.length + p.gone.length + (p.reach?.length ?? 0) > 0 || p.local !== undefined);
  const ids = new Set<string>();
  for (const p of live) {
    if (live.filter((q) => q.store.libraryId === p.store.libraryId).length > 1) throw new WorkspaceError(t('libraryData.store.togetherTwice', { id: p.store.libraryId }));
    for (const id of [...p.rows.map((r) => r.entryId), ...p.gone.map((g) => g.entryId)]) {
      if (ids.has(id.toLowerCase())) throw new WorkspaceError(t('libraryData.store.twice', { id }));
      ids.add(id.toLowerCase());
    }
  }
  if (live.length > 0 && live.every((p) => p.local !== undefined)) {
    const refused = live.map((p) => p.local!.refuses()).find((r) => r !== null);
    if (refused !== undefined && refused !== null) throw new WorkspaceError(refused, 'conflict');
    const out: Entry[][] = [];
    for (const p of live) out.push(await p.local!.run());
    return parts.map((p) => out[live.indexOf(p)] ?? []);
  }
  if (live.some((p) => p.local !== undefined)) throw new WorkspaceError(t('libraryData.store.togetherMixed'));
  let done: Awaited<ReturnType<typeof putTogether>>;
  try {
    done = live.length === 1
      ? [await putEntries(live[0]!.store.libraryId, live[0]!.rows, live[0]!.gone, sent, live[0]!.reach)]
      : await putTogether(live.map((p) => ({ libraryId: p.store.libraryId, entries: p.rows, remove: p.gone, ...(p.reach === undefined ? {} : { reach: p.reach }) })), sent);
  } catch (e) {
    if (e instanceof WorkspaceError && e.verdict === 'stale') await Promise.all(live.map((p) => p.store.sync().catch(() => undefined)));
    throw e;
  }
  const out: Entry[][] = [];
  for (const [i, p] of live.entries()) out.push(await p.finish(done[i]!));
  return parts.map((p) => out[live.indexOf(p)] ?? []);
}

/**
 * 2026-11-03 — wie viel ein Zapis höchstens trägt. 2026-11-22 (A4): bis 20 000 Elemente und 200 MB Hüllen (als Text) —
 * was nicht in eine Anfrage passt, geht in Stücken (`putEntries`, 0143) und wird doch in EINER Transaktion geschrieben
 * (der Dienst: 20 000 Einträge, 160 MB Hüllen als Bytes).
 */
export const SAVE_ALL_MAX = 20_000;
const SAVE_ALL_BYTES = 200 * 1024 * 1024;

/**
 * 2026-12-20 — WO EINE LEERE LISTE EINE ANTWORT IST: ein Odcinek mit `"needs": []` braucht nichts und steht allen offen — das ist etwas
 * anderes als „nicht gesagt". Je Art des Eintrags die Schlüssel, deren leere Liste bleibt. 2026-12-26 — so auch `"correct": []` einer Frage
 * „kilka z kilku": keine der Möglichkeiten ist richtig (fehlt `correct`, ist die Frage nur nicht fertig). Fragen liegen unter derselben Art
 * wie alles andere, darum entscheidet hier, was im Eintrag steht (`data`).
 */
const EMPTY_SAYS: Readonly<Record<string, ReadonlySet<string>>> = { episode: new Set(['needs', 'introduces']) };
export const emptySays = (kind: string | undefined, key: string, data?: EntryData): boolean =>
  (kind !== undefined && EMPTY_SAYS[kind]?.has(key) === true) || (key === 'correct' && data?.form === 'many');

/** Leere Werte fallen weg — ein Eintrag trägt nur, was gesagt ist (`emptySays`: auch eine leere Liste kann etwas sagen). */
export function cleanData(data: EntryData, kind?: string): EntryData {
  const out: EntryData = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    if (Array.isArray(value) && value.length === 0 && !emptySays(kind, key, data)) continue;
    out[key] = typeof value === 'string' ? value.replace(/\s+$/, '') : value;
  }
  return out;
}

/*
 * 0109 — DIE VERSIEGELTE ABSCHRIFT EINER BIBLIOTHEK im Browser [N2]. Eine
 * grosse Bibliothek (Zehntausende Einträge) lädt beim zweiten Öffnen nur, was
 * sich seither geändert hat — auch nach einem Neustart. Abgelegt werden die
 * Hüllen, wie der Dienst sie schickt: zu öffnen nur mit dem Schlüssel des
 * Bereichs. Im strengen Betrieb (der Schlüssel lebt nur im Tab) und nach der
 * Abmeldung liegt nichts.
 */
let cacheOn: boolean | null = null;

/** Ob Abschriften abgelegt werden dürfen — `kept`: ja, `tab` oder niemand: nein. */
export function setLibraryCache(on: boolean): void {
  cacheOn = on;
}
/** Noch nicht gesagt (2026-12-20: eine Bibliothek ging schneller auf, als der Rahmen es sagte, und lud dann alles neu): was er über das Konto weiss. */
export function libraryCacheOn(): boolean {
  if (cacheOn !== null) return cacheOn;
  const who = whoNow();
  return who !== null && keepsKey(who);
}

/* 2026-12-27 — die grosse Abschrift liegt in Stücken (`keptRows.ts`); `scope` (2026-12-10): die eines Teils sagt, welcher (`StoreScope.key`). */
const cacheKey = (libraryId: string) => `entries:${libraryId}`;
/** 2026-12-10 — die Abschrift eines Teils liegt daneben, nie unter dem Schlüssel des Ganzen. */
const partKey = (libraryId: string) => `entries-part:${libraryId}`;
/** 2026-12-20 — was vor einer Wahl zuletzt geholt wurde (`peek`): mit ihm entscheidet sich die Wahl sofort, auch ohne Netz. */
/** 2026-12-26 — je Zweck ein Platz (`slot`): was die Nachbarn sagen (`cogita/worlds/near.ts`, "near") liegt neben dem Verzeichnis (""), keines überschreibt das andere. */
const peekKey = (libraryId: string, slot = '') => (slot === '' ? `entries-peek:${libraryId}` : `entries-peek:${libraryId}:${slot}`);
/** Alle Plätze einer Bibliothek vom Gerät. */
const dropPeeks = async (libraryId: string): Promise<void> => {
  const all = await idbKeys('library', peekKey(libraryId));
  await Promise.all(all.filter((k) => k === peekKey(libraryId) || k.startsWith(`${peekKey(libraryId)}:`)).map((k) => idbDelete('library', k)));
};
interface Peeked { readonly v: 1; readonly kinds: readonly string[]; readonly rows: readonly SealedEntry[] }

/**
 * 2026-12-10 — EIN TEIL EINER BIBLIOTHEK (eine Welt in Teilen, `cogita/worldScope.ts`): welche Einträge geladen werden. Der Dienst
 * erfährt dabei nur Kennungen (wie bei jedem `ids=`); was ein Teil ist, steht im versiegelten Verzeichnis.
 */
export interface StoreScope {
  /** Dieselbe Wahl über demselben Verzeichnis — für die Abschrift auf dem Gerät. */
  readonly key: string;
  /** Was geladen wird (Kennungen, klein geschrieben). */
  readonly ids: ReadonlySet<string>;
  /** Alles, was das Verzeichnis kannte (klein geschrieben) — was nicht darin steht, ist neuer und kommt immer mit. */
  readonly known: ReadonlySet<string>;
  /** Der Stand des Verzeichnisses (Zeit des Dienstes): was sich seither geändert hat, wird nach `ids`/`known` gesiebt geholt. */
  readonly since: string;
  /** Was der Teil über sich sagt (Cogita liest es: Teile, Türme ausserhalb). */
  readonly info?: unknown;
}

/** Die Zeile einer schweren Art, ohne Hülle. */
const thinRow = (row: SealedEntry): SealedEntry => ({ ...row, sealed: null, heavy: true });

/**
 * 2026-10-22 — ALLE LESBAREN BIBLIOTHEKEN ZUSAMMEN. Jeder Bereich hat seine
 * Bibliothek; wer mehrere lesen darf, arbeitet mit allen zugleich: ein
 * Verweis, ein Zitat im Text, die Suche und die Rückverweise reichen über
 * die Bibliothek hinaus, in der man gerade steht. Gelistet und geschrieben
 * wird weiter je Bibliothek (`all`, `ofKind`, `save` — der eigene Bereich).
 * Die Nachbarn sind die anderen offenen Speicher derselben Art: die des
 * Kontos im Arbeitsbereich, die einer Seite auf der Seite (`setPeers`).
 */
const bus = new Set<LibraryStore>();

/** Was für ein Speicher das ist (`LibraryStore` "mode"). */
type StoreMode = 'collection' | 'notes' | 'aside';

export class LibraryStore implements Lookup {
  readonly libraryId: string;
  readonly areaId: string;
  /** `null`: ein Speicher ohne Konto (`readOnlyStore`) — er liest nur, und er legt keine Abschrift ab. */
  private readonly ring: Ring | null;
  private readonly entries = new Map<string, Entry>();
  private readonly keys = new Map<string, string>();
  /** 2026-10-22 — alte Schlüssel (`_aliases`): ein Text mit einem alten Schlüssel findet den Eintrag weiter. */
  private readonly aliases = new Map<string, string>();
  /** 2026-12-08 — ZUSAMMENGEFÜHRT (`_merged` am Bleibenden): die Kennung eines aufgegangenen Eintrags → der Bleibende. */
  private readonly redirects = new Map<string, string>();
  private readonly listeners = new Set<() => void>();
  private since: string | null = null;
  private syncing: Promise<void> | null = null;
  private backIndex: Map<string, Set<string>> | null = null;
  private searchIndex: Map<string, string> | null = null;
  /** Die Hüllen, wie sie kamen — für die Abschrift (nur, wenn sie abgelegt werden darf). */
  private readonly sealedRows = new Map<string, SealedEntry>();
  private cacheWrite: number | null = null;
  /**
   * 2026-10-24 — SCHWERE ARTEN (Teile eines Quellentexts, `sourceText.ts`): der Abgleich bringt
   * nur ihre Zeile (`heavyRows`); geöffnet werden sie, wenn jemand liest (`heavy`), und sie
   * stehen nie unter den Einträgen — nicht in Listen, Suche, Verweisen, JSON, Abschrift für AI.
   */
  private readonly heavyRows = new Map<string, SealedEntry>();
  private readonly heavyOpen = new Map<string, Entry>();
  private readonly heavyWait = new Map<string, Promise<Entry | null>>();

  /** Einträge, deren Hülle sich hier nicht öffnen lässt (Schlüssel einer fremden Epoche). */
  unreadable = 0;
  revision = 0;
  /**
   * 2026-12-27 (telemetry: twelve other libraries came in while a map stood, and each time all its questions, its world and its lines were
   * made anew) — only what changed IN HERE; `revision` also rises when a neighbour changed. `CogitaLibrary.revision` counts this one, for itself
   * and for each of its sources.
   */
  content = 0;
  loaded = false;
  /** 0172 — this library keeps rights, as the service said last (without a network: as it said when the copy on the device was written). What arrived, this reader may have. */
  keepsRights = false;

  /**
   * 2026-12-25 (package 5) — MY NOTES (`openNotes`): every row says `note`, the real kind is inside the envelope; no neighbours,
   * never on the bus, never moved, never in an AI copy or a world index.
   */
  private readonly notes: boolean;
  /**
   * 2026-12-26 (`cogita/worlds`) — BESIDE THE TAB (`asideStore`): opened to look something up or to work something out, then let go. Never on
   * the bus (a change here redraws nobody, a change there nobody here), no neighbours, no AI copy, no world index, no writing — but it
   * reads and keeps the copy on this device like every store.
   */
  private readonly aside: boolean;

  constructor(ring: Ring | null, library: Pick<LibraryRow, 'libraryId' | 'areaId'>, mode: StoreMode = 'collection') {
    this.ring = ring;
    this.libraryId = library.libraryId;
    this.areaId = library.areaId;
    this.notes = mode === 'notes';
    this.aside = mode === 'aside';
    if (mode === 'collection') bus.add(this);
  }

  /** 2026-12-25 — whether this is my notes (`openNotes`). */
  get isNotes(): boolean { return this.notes; }

  /** 2026-12-26 — whose keys open it (`null`: no account) — for what is opened beside it the same way (`cogita/sources.ts`). */
  get account(): Ring | null { return this.ring; }

  /* -- Die Nachbarn ----------------------------------------------------------------------- */

  private peerSource: (() => readonly LibraryStore[]) | null = null;

  /** Wer die Nachbarn sind, wenn es nicht die Speicher des Kontos sind (eine Seite). */
  setPeers(source: () => readonly LibraryStore[]): void {
    this.peerSource = source;
  }

  /**
   * Die anderen lesbaren Behälter, durch die Verweise und Schlüssel gehen:
   * eine Bibliothek sieht Bibliotheken (Quellen zeigen nur auf Quellen); ein
   * Skryptorium (2026-10-23) Bibliotheken und andere Skryptoria — ein Text
   * zitiert aus der Bibliothek, ein Wygłoszenie nennt einen Text, der in ein
   * öffentliches Skryptorium gezogen ist. Bazy wiedzy nie (`bases`).
   */
  peers(): LibraryStore[] {
    if (this.notes || this.aside) return [];
    if (this.peerSource !== null) return this.peerSource().filter((s) => s !== this && s.loaded);
    const mine = openedLibraryKind(this.libraryId);
    if (this.ring === null || (mine !== 'books' && mine !== 'writing' && mine !== 'liturgy')) return [];
    const wanted = (kind: string | undefined) => kind === 'books' || kind === 'liturgy' || (mine === 'writing' && kind === 'writing');
    return [...stores.values()].filter((s) => s !== this && s.loaded && wanted(openedLibraryKind(s.libraryId)));
  }

  /** 2026-12-06 — ein Nachbar wurde gelöscht: neu zeichnen (Verweise auf ihn sind jetzt offen). */
  peerGone(): void { this.peerChanged(); }

  /** Ein Nachbar hat sich geändert: neu zeichnen, die Verzeichnisse neu bauen — nicht weitersagen. */
  private peerChanged(): void {
    this.revision += 1;
    this.backIndex = null;
    for (const listener of this.listeners) listener();
  }

  /** Nur hier, ohne Nachbarn. */
  own(id: string): Entry | undefined { return this.entries.get(id); }

  ownByKey(key: string): Entry | undefined {
    const id = this.keys.get(key.toLowerCase()) ?? this.aliases.get(key.toLowerCase());
    return id !== undefined ? this.entries.get(id) : key.includes(':') ? saidOn(key, (k) => this.ownByKey(k), () => this.all()) as Entry | undefined : undefined;
  }

  /** In welcher Bibliothek ein Eintrag liegt — diese oder ein Nachbar. */
  homeOf(id: string): LibraryStore | undefined {
    if (this.entries.has(id)) return this;
    return this.peers().find((p) => p.own(id) !== undefined);
  }

  /** Alles Lesbare: hier und bei den Nachbarn. */
  readable(): Entry[] {
    return [...this.all(), ...this.peers().flatMap((p) => p.all())];
  }

  /* -- Lesen ------------------------------------------------------------------------------- */

  get(id: string): Entry | undefined {
    const here = this.entries.get(id);
    if (here !== undefined) return here;
    for (const peer of this.peers()) { const there = peer.own(id); if (there !== undefined) return there; }
    /* 2026-10-22 (Schritt 11) — ein Słowo, ein Widok einer Baza wiedzy, auf die ein Kazanie verweist: über die Kennung (Schlüssel gelten nur unter Bibliotheken). */
    for (const base of this.bases()) { const there = base.own(id); if (there !== undefined) return there; }
    /* 2026-12-08 — ein zusammengeführter Eintrag: jeder alte Verweis (auch einer, den niemand umschreiben durfte) findet den Bleibenden. */
    const to = this.redirectOf(id);
    return to === undefined || to === id ? undefined : this.get(to);
  }

  /** Wohin eine Kennung nach einer Zusammenführung zeigt — hier, bei den Nachbarn, in den offenen Bazy wiedzy. */
  redirectOf(id: string): string | undefined {
    const low = id.toLowerCase();
    for (const store of [this, ...this.peers(), ...this.bases()]) { const to = store.redirects.get(low); if (to !== undefined) return to; }
    return undefined;
  }

  /** 2026-10-22 (Schritt 11) — die geöffneten Bazy wiedzy des Kontos (eine Seite hat sie schon unter ihren Nachbarn). */
  private bases(): LibraryStore[] {
    if (this.peerSource !== null || this.ring === null || this.notes || this.aside) return [];
    return [...stores.values()].filter((s) => s !== this && s.loaded && openedLibraryKind(s.libraryId) === 'knowledge');
  }

  /** Ein Schlüssel gilt zuerst hier, dann bei den Nachbarn (in einer Bibliothek ist er eindeutig, über sie hinweg nicht). */
  byKey(key: string): Entry | undefined {
    const here = this.ownByKey(key);
    if (here !== undefined) return here;
    for (const peer of this.peers()) { const there = peer.ownByKey(key); if (there !== undefined) return there; }
    return undefined;
  }

  all(): Entry[] { return [...this.entries.values()]; }

  /* -- 2026-10-24: Texte der Werke ----------------------------------------------------------- */

  /** Die Texte (Verzeichnisse) eines Werks — hier und bei den Nachbarn: nur, was dieser Leser lesen darf. */
  texts(workId: string): Entry[] {
    return [...this.ownTexts(workId), ...this.peers().flatMap((p) => p.ownTexts(workId))];
  }

  private textIndex: Map<string, Entry[]> | null = null;

  /** Die Texte eines Werks in dieser Bibliothek (ein Verzeichnis, neu gebaut nach jeder Änderung). */
  ownTexts(workId: string): Entry[] {
    if (this.textIndex === null) {
      const index = new Map<string, Entry[]>();
      for (const e of this.entries.values()) {
        if (e.kind !== TEXT_KIND || typeof e.data.work !== 'string') continue;
        const list = index.get(e.data.work);
        if (list === undefined) index.set(e.data.work, [e]); else list.push(e);
      }
      this.textIndex = index;
    }
    return this.textIndex.get(workId) ?? [];
  }

  /** Ist dieser schwere Eintrag hier (seine Zeile)? */
  ownsHeavy(id: string): boolean { return this.heavyRows.has(id); }
  /** 2026-12-31 — the state of a heavy entry of this library, without opening it: what was worked out from it holds until this number changes. */
  heavyVersion(id: string): number | undefined { return this.heavyRows.get(id)?.version; }
  /** Whoever opens many of them one after the other (all texts, looked through) closes again what it opened. */
  heavyIsOpen(id: string): boolean { return this.heavyOpen.has(id); }
  closeHeavy(ids: readonly string[]): void { for (const id of ids) this.heavyOpen.delete(id); }

  /**
   * EINEN SCHWEREN EINTRAG ÖFFNEN — aus dieser Bibliothek oder einem Nachbarn; geholt nur,
   * wenn er noch nicht offen ist oder sich seither geändert hat. `null`: es gibt ihn nicht
   * (mehr), oder er lässt sich nicht öffnen.
   */
  async heavy(id: string): Promise<Entry | null> {
    if (!this.heavyRows.has(id)) {
      const there = this.peers().find((p) => p.ownsHeavy(id));
      return there === undefined ? null : there.heavy(id);
    }
    const row = this.heavyRows.get(id)!;
    const open = this.heavyOpen.get(id);
    if (open !== undefined && open.version === row.version) return open;
    return (await this.heavyMany([id]))[0] ?? null;
  }

  /** Viele auf einmal (die Suche im ganzen Text) — in Paketen zu 50, in der gegebenen Reihenfolge. */
  async heavyMany(ids: readonly string[], progress?: (done: number, total: number) => void): Promise<(Entry | null)[]> {
    const want = ids.filter((id) => {
      const row = this.heavyRows.get(id);
      return row !== undefined && this.heavyOpen.get(id)?.version !== row.version && !this.heavyWait.has(id);
    });
    for (let at = 0; at < want.length; at += 50) {
      const chunk = want.slice(at, at + 50);
      const wait = this.source(null, chunk).then(async ({ entries }) => {
        const keys = await this.keysFor(entries.filter((r) => r.sealed !== null).map((r) => r.epoch));
        for (const row of entries) {
          if (row.deletedAt !== null || !HEAVY_KINDS.has(row.kind)) continue;
          const entry = await this.opened(keys, row);
          if (entry !== null) { this.heavyOpen.set(entry.id, entry); this.heavyRows.set(entry.id, thinRow(row)); }
        }
      }).finally(() => { for (const id of chunk) this.heavyWait.delete(id); });
      for (const id of chunk) this.heavyWait.set(id, wait.then(() => this.heavyOpen.get(id) ?? null));
      await wait;
      progress?.(Math.min(at + 50, want.length), want.length);
    }
    return Promise.all(ids.map(async (id) => {
      const waiting = this.heavyWait.get(id);
      if (waiting !== undefined) return waiting;
      return this.heavyOpen.get(id) ?? (this.heavyRows.has(id) ? null : (await this.peers().find((p) => p.ownsHeavy(id))?.heavy(id)) ?? null);
    }));
  }

  ofKind(kind: string): Entry[] { return this.all().filter((e) => e.kind === kind); }

  title(entry: LibEntry): string { return entryTitle(entry, this); }

  /** In dieser Bibliothek vergeben — als Schlüssel oder als alter Schlüssel eines anderen Eintrags. */
  keyTaken(key: string, except?: string): boolean {
    const id = this.keys.get(key.toLowerCase()) ?? this.aliases.get(key.toLowerCase());
    return id !== undefined && id !== except;
  }

  /**
   * 2026-10-22 — derselbe Schlüssel in einer anderen lesbaren Bibliothek: kein
   * Fehler (Texte halten Kennungen), aber eine Warnung beim Vergeben. Bibliotheken,
   * die ich nicht lesen kann, werden nie gefragt.
   */
  keyTakenElsewhere(key: string, except?: string): LibraryStore | undefined {
    return this.peers().find((p) => p.keyTaken(key, except));
  }

  /**
   * 2026-10-22 — ALLES ÖFFNEN, WAS DIESES KONTO LESEN DARF: jede Bibliothek und
   * jede Baza wiedzy, für das Verzeichnis der Verweise (`refIndex.ts`) und
   * die Suche nach einer Stelle der Schrift. Ein Speicher ohne Konto öffnet
   * nichts. Es kommt nur dazu, was ohnehin lesbar ist.
   */
  async openEverything(): Promise<number> {
    if (this.ring === null) return 0;
    const ring = this.ring;
    const opened = await openLibraries(ring, (await loadLibraries()).libraries);
    await Promise.all(opened.map((row) => storeOf(ring, row).sync().catch(() => undefined)));
    return opened.length;
  }

  /** 2026-12-27 — another collection of this account, opened when it is not yet: a session of the Cantorium uses sheet music where it stands. */
  async elsewhere(libraryId: string): Promise<LibraryStore | null> {
    const id = libraryId.toLowerCase(), open = () => [...stores.values()].find((s) => s.libraryId.toLowerCase() === id);
    if (open() !== undefined || this.ring === null) return open() ?? null;
    const row = (await loadLibraries().catch(() => null))?.libraries.find((r) => r.libraryId.toLowerCase() === id);
    if (row === undefined) return null;
    const [opened] = await openLibraries(this.ring, [row]);
    return opened === undefined ? null : storeOf(this.ring, opened);
  }

  /** Wer auf einen Eintrag zeigt — hier und in den Nachbarn. */
  backlinks(id: string): Entry[] {
    return [...this.ownBacklinks(id), ...this.peers().flatMap((p) => p.ownBacklinks(id))];
  }

  /** Wer hier auf einen Eintrag zeigt — über ein Feld oder einen Verweis im Text. */
  ownBacklinks(id: string): Entry[] {
    if (this.backIndex === null) {
      const index = new Map<string, Set<string>>();
      const add = (target: string, source: string) => {
        if (target === source) return;
        let set = index.get(target);
        if (set === undefined) { set = new Set(); index.set(target, set); }
        set.add(source);
      };
      for (const entry of this.entries.values()) {
        for (const ref of fieldRefs(entry)) add(ref, entry.id);
        /* 2026-10-21 — auch der Zapis in Unterfeldern: ein Zitat im Plan einer Predigt. */
        for (const key of citedKeys(...markupsOf(entry))) {
          const target = refTarget(this, key);
          if (target !== undefined) add(target.id, entry.id);
        }
      }
      this.backIndex = index;
    }
    return [...(this.backIndex.get(id) ?? [])].map((one) => this.entries.get(one)).filter((e): e is Entry => e !== undefined);
  }

  /** Suchen — hier zuerst, dann in den Nachbarn. */
  search(query: string, kinds?: readonly string[]): Entry[] {
    return [...this.ownSearch(query, kinds), ...this.peers().flatMap((p) => p.ownSearch(query, kinds))];
  }

  /** Suchen — in Titel, Schlüssel und allen Textfeldern, ohne Rücksicht auf Akzente. */
  ownSearch(query: string, kinds?: readonly string[]): Entry[] {
    if (this.searchIndex === null) {
      const index = new Map<string, string>();
      for (const entry of this.entries.values()) {
        /* 2026-10-24 — ein Verzeichnis eines Textes ist kein Fund; im Text sucht der Czytnik. */
        if (entry.kind === TEXT_KIND || entry.kind === PUBLICATION_KIND || entry.kind === FIGURES_KIND || entry.kind === 'trash') continue;
        const parts = [this.title(entry), entry.key ?? ''];
        /* 2026-12-20 — Tags: das Wort und, bei einem bekannten, wie es in der Sprache der App heisst. */
        for (const field of kindOf(entry.kind)?.fields ?? []) {
          if (field.type === 'tags') for (const word of tagsOf(entry.data, field.key)) parts.push(word, field.options?.find((o) => o.value === word)?.label ?? '');
        }
        for (const value of Object.values(entry.data)) {
          if (typeof value === 'string') parts.push(value);
          /* 2026-10-21 — die Punkte eines Plans, die Zeilen eines Wygłoszenia. */
          else if (Array.isArray(value)) for (const item of value) if (typeof item === 'object' && item !== null) for (const one of Object.values(item)) if (typeof one === 'string') parts.push(one);
        }
        if (entry.kind === 'quote') parts.push(originOf(entry, this));
        if (entry.kind === 'work') for (const id of fieldRefs(entry)) { const p = this.get(id); if (p !== undefined) parts.push(this.title(p)); }
        index.set(entry.id, fold(parts.join(' ')));
      }
      this.searchIndex = index;
    }
    const words = fold(query).split(/\s+/).filter(Boolean);
    return this.all().filter((entry) => (kinds === undefined || kinds.includes(entry.kind))
      && this.searchIndex!.has(entry.id) && words.every((w) => this.searchIndex!.get(entry.id)!.includes(w)));
  }

  /* -- Abgleich --------------------------------------------------------------------------- */

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /*
    2026-12-19 (the world screen's loading layer, `cogita/worldmap/worldLoad.ts`) — HOW FAR THE FIRST OPENING IS, while nothing is
    loaded yet: reading the kept copy, fetching from the server, opening the entries (counted). Its own listeners: it never counts the
    revision up (nothing changed in the entries).
  */
  opening: { readonly step: 'copy' | 'fetch' | 'open'; readonly done: number; readonly total: number } | null = null;
  private readonly openingListeners = new Set<() => void>();
  onOpening(listener: () => void): () => void {
    this.openingListeners.add(listener);
    return () => { this.openingListeners.delete(listener); };
  }
  private setOpening(o: LibraryStore['opening']): void {
    this.opening = o;
    for (const listener of this.openingListeners) listener();
  }

  private changed(): void {
    this.revision += 1;
    this.content += 1;
    this.backIndex = null;
    this.searchIndex = null;
    this.textIndex = null;
    for (const listener of this.listeners) listener();
    if (this.aside) return;
    for (const other of bus) if (other !== this) other.peerChanged();
  }

  /** 2026-12-26 — how an entry is shown to a reader without an account (`visitorSees.ts`); `null`: as it is. */
  private dress: ((kind: string, data: Entry['data']) => Entry['data']) | null = null;
  /** Only for a store that never writes: what it holds is not what lies there. */
  dressAs(dress: (kind: string, data: Entry['data']) => Entry['data']): void { this.dress = dress; }

  private put(given: Entry): void {
    const entry = this.dress === null ? given : { ...given, data: this.dress(given.kind, given.data) };
    const before = this.entries.get(entry.id);
    if (before !== undefined) this.unindex(before);
    this.entries.set(entry.id, entry);
    if (entry.key !== undefined) this.keys.set(entry.key.toLowerCase(), entry.id);
    for (const alias of aliasesOf(entry.data)) if (!this.aliases.has(alias.toLowerCase())) this.aliases.set(alias.toLowerCase(), entry.id);
    for (const gone of mergedOf(entry.data)) this.redirects.set(gone, entry.id);
  }

  private unindex(entry: Entry): void {
    if (entry.key !== undefined && this.keys.get(entry.key.toLowerCase()) === entry.id) this.keys.delete(entry.key.toLowerCase());
    for (const alias of aliasesOf(entry.data)) if (this.aliases.get(alias.toLowerCase()) === entry.id) this.aliases.delete(alias.toLowerCase());
    for (const gone of mergedOf(entry.data)) if (this.redirects.get(gone) === entry.id) this.redirects.delete(gone);
  }

  private drop(id: string): void {
    const before = this.entries.get(id);
    if (before !== undefined) this.unindex(before);
    this.entries.delete(id);
    /* 2026-12-06 — der Schlüssel eines gelöschten Eintrags ist frei; trug ihn noch ein anderer, gilt jetzt dieser. */
    if (before?.key !== undefined && !this.keys.has(before.key.toLowerCase())) {
      const other = [...this.entries.values()].find((e) => e.key !== undefined && e.key.toLowerCase() === before.key!.toLowerCase());
      if (other !== undefined) this.keys.set(before.key.toLowerCase(), other.id);
    }
    this.heavyRows.delete(id);
    this.heavyOpen.delete(id);
  }

  /** Eine Hülle als Eintrag dieser Bibliothek — `null`, wenn sie sich nicht öffnen lässt. */
  private async opened(keys: ReadonlyMap<number, Uint8Array>, row: SealedEntry): Promise<Entry | null> {
    const doc = await openEntry(keys, row, this.notes);
    if (doc === null) return null;
    return {
      libraryId: this.libraryId, id: doc.id, kind: doc.kind, ...(doc.key === undefined ? {} : { key: doc.key }), data: doc.data,
      version: row.version, epoch: row.epoch, createdAt: row.createdAt, updatedAt: row.updatedAt,
      publishedAt: row.publishedAt, publishedAs: row.publishedAs
    };
  }

  /** 0109 — woher die Schlüssel kommen, wenn kein Konto liest (ein Link, ein Platz: `areaReader`). */
  private keySource: ((areaId: string, epochs: readonly number[]) => Promise<ReadonlyMap<number, Uint8Array>>) | null = null;

  useKeys(source: (areaId: string, epochs: readonly number[]) => Promise<ReadonlyMap<number, Uint8Array>>): void {
    this.keySource = source;
  }

  /** Open a selected earlier envelope using the existing Library revision service. */
  async version(id: string, revision: VersionRow): Promise<EntryDoc | null> {
    if (this.own(id) === undefined) throw new WorkspaceError(t('liturgy.errors.missing_entry'));
    return openVersion(this.libraryId, id, revision.version, await this.keysFor([revision.epoch]));
  }

  /** 2026-12-25 (order „Circles”, 0158) — a version an entry left here when it moved to another circle (it is no longer this store's own). */
  async versionLeft(id: string, revision: VersionRow): Promise<EntryDoc | null> {
    return openVersion(this.libraryId, id, revision.version, await this.keysFor([revision.epoch]));
  }

  /**
   * 2026-12-11 (Cogita-Schichten, Medien) — die Schlüssel dieser Bibliothek für Code ausserhalb einer Ansicht (`cogita/media/mediaStore.ts`:
   * eine Datei in Stücken versiegeln und öffnen). Dieselben wie intern; nichts wird gespeichert.
   */
  keysOf(epochs: Iterable<number>): Promise<ReadonlyMap<number, Uint8Array>> { return this.keysFor(epochs); }

  /** Der jüngste Schlüssel zum Schreiben (wie `upload`); wirft ohne Schreibrecht. */
  writeKeyNow(): Promise<{ epoch: number; key: Uint8Array }> { return this.writeKey(); }

  private async keysFor(epochs: Iterable<number>): Promise<ReadonlyMap<number, Uint8Array>> {
    if (this.keySource !== null) return this.keySource(this.areaId, [...new Set(epochs)]);
    if (this.ring === null) return new Map();
    const wanted = [...epochs];
    let keys = await areaKeysFor(this.ring, this.areaId, wanted);
    if (wanted.some((e) => !keys.has(e))) keys = await areaKeys(this.ring, this.areaId, true);
    return keys;
  }

  /**
   * 2026-10-26 (Muzyka) — EINE DATEI IN DIESE BIBLIOTHEK: im Browser versiegelt unter dem jüngsten Schlüssel
   * des Bereichs, wie in Nauka (`cogita/files.ts`); zurück kommt der Verweis, der in ein Feld gehört.
   */
  /*
   * 2026-12-23 — Ton und Film (since 2026-12-25 every recording, whatever its size) gehen in Stücken hinauf (`cogita/media/mediaStore.ts` `uploadPieces`, bis 500 MB); der
   * Verweis trägt dann `pieced`, `piece`, `pieces`. Alles andere bleibt EINE Hülle bis 50 MB (`cogita/media/fileLimit.ts`).
   * `onProgress(bytes, alle)`; `signal` bricht ab.
   */
  async upload(file: File, onProgress?: (done: number, total: number) => void, signal?: AbortSignal, reach?: number): Promise<MediaRef> {
    if (!fileFits(file)) throw new WorkspaceError(t('cogitaData.files.tooBig', { mb: limitMb(file) }));
    const newest = await this.writeKey();
    if (goesPieced(file)) {
      const [{ probeMedia, uploadPieces }, { mediaFacts }] = await Promise.all([import('../cogita/media/mediaStore'), import('../cogita/media/mediaFacts')]);
      const probe = await probeMedia(file);
      /* 2026-12-26 — its length and SHA-256 are counted once, here, and go along in the reference. */
      const [ref, facts] = await Promise.all([uploadPieces(this.libraryId, newest, file, onProgress, signal, probe, reach), probe.mime.startsWith('audio/') || probe.mime.startsWith('video/') ? mediaFacts(file, file.name, probe).catch(() => ({})) : {}]);
      return { ...ref, ...facts };
    }
    signal?.throwIfAborted();
    const ref = await uploadFile(this.libraryId, newest, file, reach);
    onProgress?.(file.size, file.size);
    return ref;
  }

  /** Wo eine Datei liegt und mit welchen Schlüsseln sie sich öffnet — in einer Nachbarbibliothek mit deren. */
  private fileHome(ref: MediaRef): { owner: string; keyOf: (epoch: number) => Promise<Uint8Array | undefined> } | null {
    const owner = ref.library ?? this.libraryId;
    const home: LibraryStore | undefined = owner === this.libraryId ? this : this.peers().find((p) => p.libraryId === owner);
    if (home === undefined) return null;
    return { owner, keyOf: async (epoch) => (await home.keysFor([epoch])).get(epoch) };
  }

  /**
   * … und eine öffnen, als Adresse für `<img>`, `<audio>`, `<video>` oder einen Download. Eine Datei in Stücken spielt über den
   * Service Worker in Bereichen (springen holt nur die Stücke an der Stelle); wer sie nicht mehr braucht, gibt sie mit
   * `releaseSource(url)` frei (`mediaStore.ts`).
   */
  openFile(ref: MediaRef): Promise<string | null> {
    const home = this.fileHome(ref);
    if (home === null) return Promise.resolve(null);
    if (isPiecedRef(ref)) {
      return import('../cogita/media/mediaStore')
        .then(async (m) => {
          const source = await m.piecedSource(home.owner, ref, home.keyOf);
          /* 2026-12-25 — a recording that is really played stays on this device, sealed, piece by piece (as a whole file up to
             50 MB did before every recording went into pieces); only where this store may keep anything. */
          if (source !== null && this.copies) m.keepOnFirstPlay(source.url, () => m.keepFileOffline(home.owner, ref, home.keyOf));
          return source?.url ?? null;
        })
        .catch(() => null);
    }
    return fileUrl(home.owner, ref, home.keyOf);
  }

  /** 2026-12-25 — keep one recording of this library on this device on purpose (it stays until dropped); `false`: not here. */
  async keepFileHere(ref: MediaRef, onProgress?: (done: number, total: number) => void): Promise<boolean> {
    const home = this.fileHome(ref);
    if (home === null || !isPiecedRef(ref) || !this.copies) return false;
    const { keepFileOffline } = await import('../cogita/media/mediaStore');
    return keepFileOffline(home.owner, ref, home.keyOf, { asked: true, ...(onProgress === undefined ? {} : { onProgress }) });
  }

  /** 2026-12-23 — die ganze Datei geöffnet (Kopieren, Veröffentlichen): eine in Stücken Stück für Stück; `null`: sie öffnet sich nicht. */
  async fileBlob(ref: MediaRef): Promise<Blob | null> {
    const home = this.fileHome(ref);
    if (home === null) return null;
    if (isPiecedRef(ref)) {
      const { piecedBlob } = await import('../cogita/media/mediaStore');
      return piecedBlob(home.owner, ref, home.keyOf).catch(() => null);
    }
    const url = await fileUrl(home.owner, ref, home.keyOf);
    return url === null ? null : (await fetch(url)).blob();
  }

  /** Ob dieser Speicher eine Abschrift auf dem Gerät halten darf — nur der eines Kontos, und nur bei `kept`. */
  private get copies(): boolean {
    return libraryCacheOn() && this.ring !== null;
  }

  /** `part`: these rows are one piece of a copy read in pieces — how many came before it, and of how many. */
  private async absorb(rows: readonly SealedEntry[], part: { readonly done: number; readonly total: number } = { done: 0, total: rows.length }): Promise<void> {
    const keys = await this.keysFor(rows.filter((r) => r.sealed !== null).map((r) => r.epoch));
    let unreadable = 0;
    /* The first opening is counted (the world's loading layer); a later sync with a few changes is not. */
    const counted = !this.loaded && rows.length > 0;
    let seen = 0, told = 0;
    const pace = new Pace('open', 40);
    if (counted) this.setOpening({ step: 'open', done: part.done, total: part.total });
    for (const row of rows) {
      seen += 1;
      if (counted && pace.due()) await pace.rest();
      if (counted && (seen - told >= 200 || seen === rows.length)) { told = seen; this.setOpening({ step: 'open', done: part.done + seen, total: part.total }); }
      const heavy = HEAVY_KINDS.has(row.kind);
      if (row.deletedAt !== null) this.rowIds.delete(row.entryId.toLowerCase()); else this.rowIds.add(row.entryId.toLowerCase());
      if (this.copies) {
        if (row.deletedAt !== null) this.sealedRows.delete(row.entryId);
        /* Schwere Arten nur als Zeile auf dem Gerät — gelesen wird über das Netz. */
        else this.sealedRows.set(row.entryId, heavy ? thinRow(row) : row);
      }
      if (row.deletedAt !== null) { this.drop(row.entryId); continue; }
      if (heavy) {
        this.heavyRows.set(row.entryId, thinRow(row));
        const was = this.heavyOpen.get(row.entryId);
        if (was !== undefined && was.version !== row.version) this.heavyOpen.delete(row.entryId);
        /* Ein Dienst ohne `light` schickt die Hülle mit — dann gleich offen. */
        if (row.sealed !== null) { const entry = await this.opened(keys, row); if (entry !== null) this.heavyOpen.set(entry.id, entry); }
        continue;
      }
      const entry = await this.opened(keys, row);
      if (entry === null) { unreadable += 1; continue; }
      this.put(entry);
    }
    this.unreadable = this.since === null && part.done === 0 ? unreadable : this.unreadable + unreadable;
  }

  /**
   * Woher die Hüllen kommen — der Weg eines Kontos oder Links; ein Platz
   * (`/seat/…/library`) setzt seinen eigenen (`readVia`).
   */
  private source: EntrySource = (since, ids, kinds) => loadEntries(this.libraryId, since, ids, kinds);

  /** 0109 — die Hüllen über einen anderen Weg holen (ein Platz ohne Konto). */
  readVia(source: EntrySource): void {
    this.source = source;
  }

  /* -- 2026-12-10: ein Teil der Bibliothek (eine Welt in Teilen) ------------------------------------------------------ */

  /**
   * 2026-12-10 — NUR EIN TEIL IST GELADEN (`cogita/worldScope.ts`, COGITA.md §19): die Kennungen aus dem versiegelten Verzeichnis
   * einer grossen Welt (`worldindex`) — die gewählten Teile mit dem, was sie brauchen. `null`: alles, wie immer.
   * Ein Teil ist nur zum Lesen: wer schreibt, löscht oder importiert, braucht das Ganze (`mustBeWhole`).
   */
  private scope: StoreScope | null = null;
  /** Die Kennungen der Zeilen, die hier stehen (klein geschrieben) — was einem Teil noch fehlt. */
  private readonly rowIds = new Set<string>();

  /** Ist nur ein Teil geladen? */
  get partial(): boolean { return this.scope !== null; }
  /** Was der Teil über sich sagt (Cogita: die Wahl, die Türme ausserhalb) — `null`: alles geladen. */
  get scopeInfo(): unknown { return this.scope?.info ?? null; }
  /** Welche Wahl (`StoreScope.key`) — `null`: alles. */
  get scopeKey(): string | null { return this.scope?.key ?? null; }

  private inScope(entryId: string): boolean {
    const s = this.scope;
    if (s === null) return true;
    const id = entryId.toLowerCase();
    return s.ids.has(id) || !s.known.has(id);
  }

  private mustBeWhole(): void {
    if (this.aside) throw new WorkspaceError(t('libraryData.store.readOnly'));
    if (this.scope !== null) throw new WorkspaceError(t('libraryData.store.partial'));
  }

  /**
   * 2026-12-10 — NUR DIESE ARTEN, OHNE SIE EINZUTRAGEN (das Verzeichnis einer Welt, bevor jemand wählt): geöffnet zurück. Ein
   * älterer Dienst kennt `kinds` nicht und schickt ALLES — dann ist das der erste Abgleich (eingetragen, `full`), nichts doppelt geholt.
   * 2026-12-26 — `slot`: unter welchem Platz es auf dem Gerät bleibt; zwei Zwecke fragen nach verschiedenen Arten (`peekKey`).
   */
  async peek(kinds: readonly string[], slot = ''): Promise<{ readonly entries: readonly Entry[]; readonly full: boolean }> {
    if (this.loaded) {
      if (slot !== '') this.keepPeek(kinds, slot, [...this.sealedRows.values()].filter((r) => kinds.includes(r.kind)));
      return { entries: this.all().filter((e) => kinds.includes(e.kind)), full: true };
    }
    const read = await this.source(null, undefined, kinds);
    if (read.entries.some((r) => !kinds.includes(r.kind))) {
      if (!this.loaded && this.scope === null) {
        await this.absorb(read.entries);
        this.since = read.now;
        this.loaded = true;
        this.changed();
        this.keepCopy();
      }
      if (slot !== '') this.keepPeek(kinds, slot, read.entries.filter((r) => r.deletedAt === null && kinds.includes(r.kind)));
      return { entries: this.all().filter((e) => kinds.includes(e.kind)), full: true };
    }
    const rows = read.entries.filter((r) => r.deletedAt === null);
    this.keepPeek(kinds, slot, rows);
    return { entries: await this.openAll(rows), full: false };
  }

  private keepPeek(kinds: readonly string[], slot: string, rows: readonly SealedEntry[]): void {
    this.peekKinds.set(slot, kinds);
    if (this.copies) void idbPut('library', peekKey(this.libraryId, slot), { v: 1, kinds: [...kinds], rows } satisfies Peeked);
  }

  private async openAll(rows: readonly SealedEntry[]): Promise<Entry[]> {
    const keys = await this.keysFor(rows.filter((r) => r.sealed !== null).map((r) => r.epoch));
    const out: Entry[] = [];
    for (const row of rows) { const e = await this.opened(keys, row); if (e !== null) out.push(e); }
    return out;
  }

  /** 2026-12-20 — dasselbe aus der Abschrift des letzten Males, ohne den Dienst zu fragen; `null`: keine da. */
  async peekKept(kinds: readonly string[], slot = ''): Promise<readonly Entry[] | null> {
    if (!this.copies) return null;
    const kept = await idbGet<Peeked>('library', peekKey(this.libraryId, slot));
    if (kept === null || kept.v !== 1 || !Array.isArray(kept.rows) || !kinds.every((k) => kept.kinds.includes(k))) return null;
    if (!this.loaded) this.peekKinds.set(slot, kinds);
    return this.openAll(kept.rows);
  }
  /**
   * 2026-12-26 — ETWAS GERECHNETES NUR AUF DIESEM GERÄT (die Höhenkarte, solange kein Schreibender eine abgelegt hat): versiegelt wie ein
   * Eintrag dieser Baza, unter dem jüngsten Schlüssel, mit dem hier etwas liegt; `peekKept([kind], slot)` öffnet es. `false`: hier darf
   * nichts liegen, oder der Schlüssel fehlt.
   */
  async keepMade(slot: string, kind: string, data: Readonly<Record<string, unknown>>, at: string): Promise<boolean> {
    if (!this.copies || this.partial) return false;
    const epoch = this.all().reduce((max, e) => Math.max(max, e.epoch), 0);
    const key = (await this.keysFor([epoch])).get(epoch);
    if (key === undefined) return false;
    const id = newId();
    const row: SealedEntry = { entryId: id, kind, epoch, sealed: await sealEntry(key, { v: 1, id, kind, data: { ...data } }), version: 1, createdAt: at, updatedAt: at, deletedAt: null, publishedAt: null, publishedAs: null };
    return idbPut('library', peekKey(this.libraryId, slot), { v: 1, kinds: [kind], rows: [row] } satisfies Peeked);
  }

  /** Welche Arten vor einer Wahl gefragt wurden, je Platz — ihre Abschrift geht mit der grossen mit (`writeCopy`). */
  private readonly peekKinds = new Map<string, readonly string[]>();

  /** 2026-12-20 — liegt, was hier geladen wird (das Ganze, oder der gewählte Teil), schon auf diesem Gerät? */
  async hasCopy(): Promise<boolean> {
    const key = this.scope === null ? cacheKey(this.libraryId) : partKey(this.libraryId);
    return this.copies && (await idbKeys('library', key)).includes(key);
  }

  /**
   * 2026-12-20 — GELADEN, sobald etwas da ist: aus der Abschrift dieses Geräts sofort, sonst vom Dienst. Der Abgleich läuft weiter;
   * was er bringt, zeichnet über `subscribe` neu. Ohne Netz und ohne Abschrift wirft es wie `sync`.
   */
  ready(): Promise<void> {
    if (this.loaded) { void this.sync().catch(() => undefined); return Promise.resolve(); }
    return new Promise((done, fail) => {
      const off = this.subscribe(() => { if (this.loaded) { off(); done(); } });
      this.sync().then(() => { off(); done(); }, (e: unknown) => { off(); if (this.loaded) done(); else fail(e instanceof Error ? e : new Error(String(e))); });
    });
  }

  /**
   * 2026-12-10 — EINEN TEIL WÄHLEN (oder `null`: das Ganze). Stand hier schon etwas, beginnt der Speicher von vorn (der nächste
   * `sync` lädt, was die Wahl verlangt).
   */
  setScope(scope: StoreScope | null): void {
    if (scope === null && this.scope === null) return;
    if (scope !== null && this.scope !== null && scope.key === this.scope.key) { this.scope = scope; return; }
    this.scope = scope;
    this.reset();
  }

  /** Alles vergessen, was hier stand (ein anderer Teil) — der nächste Abgleich beginnt von vorn. */
  private reset(): void {
    this.entries.clear(); this.keys.clear(); this.aliases.clear(); this.redirects.clear();
    this.sealedRows.clear(); this.heavyRows.clear(); this.heavyOpen.clear(); this.rowIds.clear();
    this.since = null;
    this.loaded = false;
    this.unreadable = 0;
    this.changed();
  }

  /** Holen, was sich geändert hat — beim ersten Mal alles. Gleichzeitige Aufrufe teilen sich einen Gang. */
  sync(): Promise<void> {
    if (this.syncing !== null) return this.syncing;
    this.syncing = (async () => {
      try {
        /* 0109 — zuerst die Abschrift, dann nur, was seither geschah. 2026-12-10 — ein Teil hat seine eigene (dieselbe Wahl). */
        if (this.since === null && this.copies) {
          if (!this.loaded) this.setOpening({ step: 'copy', done: 0, total: 0 });
          const scope = this.scope;
          const copy = await readRows(scope === null ? cacheKey(this.libraryId) : partKey(this.libraryId), (c) => (c.scope ?? null) === (scope?.key ?? null),
            (rows, done, total) => this.absorb(rows, { done, total }));
          /* Half a copy is none: from the service, as on a new device. */
          if (copy === 'broken') this.reset();
          else if (copy !== 'none') {
            this.since = copy.since;
            this.keepsRights = copy.keeps === true;
            this.loaded = true;
            this.changed();
            if (copy.old) this.keepCopy();
          }
        }
        let read: { now: string; entries: readonly SealedEntry[] }, keeps = false;
        if (!this.loaded) this.setOpening({ step: 'fetch', done: 0, total: 0 });
        if (this.since === null && this.scope !== null) {
          /*
            2026-12-10 — DER ERSTE ABGLEICH EINES TEILS: was sich seit dem Verzeichnis geändert hat (gesiebt: im Teil, oder neuer als
            das Verzeichnis), dann die übrigen Kennungen des Teils ganz (`pickEntries`). Danach gleicht er ab wie jeder Speicher — gesiebt.
          */
          const scope = this.scope;
          const delta = await this.source(scope.since);
          const seen = new Set(delta.entries.map((r) => r.entryId.toLowerCase()));
          const missing = [...scope.ids].filter((id) => !seen.has(id) && !this.rowIds.has(id));
          const picked = missing.length === 0 ? [] : (await this.source(null, missing)).entries;
          read = { now: delta.now, entries: [...delta.entries, ...picked] };
          keeps = delta.keeps === true;
        } else { const got = await this.source(this.since); read = got; keeps = got.keeps === true; }
        const { now } = read, turned = this.keepsRights !== keeps;
        this.keepsRights = keeps;
        const entries = this.scope === null ? read.entries : read.entries.filter((r) => this.inScope(r.entryId));
        const first = !this.loaded;
        await this.absorb(entries);
        this.since = now;
        this.loaded = true;
        /*
          2026-11-03 — EIN ABGLEICH OHNE NEUES ÄNDERT NICHTS: jedes Zurückkommen in den Tab gleicht ab; zählte das den
          Stand hoch, rechnete jede Ansicht alles neu — der Krajobraz verschwand dabei samt Zoom, Wahl und Bildlauf.
        */
        if (first || entries.length > 0) {
          this.changed();
          this.keepCopy();
        } else if (turned) this.keepCopy();
        /* 2026-12-06 — beim ersten Öffnen: fehlt die Abschrift für AI, ist sie alt oder aus älterer Fassung, entsteht sie (`aiCatchUp`). */
        if (first && this.ring !== null && this.peerSource === null && this.scope === null && !this.notes && !this.aside) {
          const ring = this.ring;
          const catchUp = () => { void import('../aiAccess/aiAccess').then((m) => m.aiCatchUp(ring, this.areaId, this.libraryId)).catch(() => undefined); };
          if (!copyLater(this.libraryId, catchUp)) catchUp();
          /* 2026-12-10 — eine grosse Welt ohne (aktuelles) Verzeichnis bekommt eines, wenn ein Schreibender sie ganz öffnet. */
          if (openedLibraryKind(this.libraryId) === 'knowledge') void import('../cogita/worldIndexKeeper').then((m) => m.indexCatchUp(this)).catch(() => undefined);
        }
      } finally {
        this.syncing = null;
        if (this.opening !== null) this.setOpening(null);
      }
    })();
    return this.syncing;
  }

  /** Die Abschrift schreiben — einmal kurz nach dem letzten Abgleich, nicht bei jedem. */
  private keepCopy(): void {
    if (!this.copies || typeof window === 'undefined' || this.since === null) return;
    if (this.cacheWrite !== null) window.clearTimeout(this.cacheWrite);
    this.cacheWrite = window.setTimeout(() => { void this.writeCopy(); }, 1500);
  }

  /** Sie jetzt schreiben (`cogita/worldOffline.ts`: „auf diesem Gerät behalten" wartet darauf). `false`: hier darf keine liegen. */
  async writeCopy(): Promise<boolean> {
    if (this.cacheWrite !== null) { window.clearTimeout(this.cacheWrite); this.cacheWrite = null; }
    if (!this.copies || this.since === null) return false;
    /* 2026-12-10 — ein Teil legt seine Abschrift getrennt ab, mit seiner Wahl: nie für das Ganze gehalten. */
    const scope = this.scope;
    const since = this.since, all = [...this.sealedRows.values()];
    for (const [slot, kinds] of this.peekKinds) void idbPut('library', peekKey(this.libraryId, slot), { v: 1, kinds: [...kinds], rows: all.filter((r) => kinds.includes(r.kind)) } satisfies Peeked);
    return keepRows(scope === null ? cacheKey(this.libraryId) : partKey(this.libraryId), { since, ...(scope === null ? {} : { scope: scope.key }), ...(this.keepsRights ? { keeps: true } : {}) }, all, () => this.copies);
  }

  /** Die Abschrift dieser Bibliothek wegwerfen (sie wurde gelöscht). */
  dropCopy(): void {
    void dropRows(cacheKey(this.libraryId));
    void dropRows(partKey(this.libraryId));
    void dropPeeks(this.libraryId);
  }

  /* -- Schreiben -------------------------------------------------------------------------- */

  /**
   * Ein Schlüssel für diesen Eintrag: der gewünschte (eindeutig in der
   * Bibliothek; in einer anderen lesbaren nur gewarnt), sonst ein Vorschlag,
   * der in KEINER lesbaren Bibliothek vergeben ist (2026-10-22).
   */
  keyFor(entry: LibEntry, wanted?: string, reserved?: ReadonlySet<string>): string | undefined {
    if (kindOf(entry.kind)?.keyed !== true) return undefined;
    /* 2026-11-03 — `reserved`: Schlüssel, die derselbe Zapis schon vergeben hat (`saveAll`) — zwei neue nehmen nie denselben. */
    const taken = (key: string) => this.keyTaken(key, entry.id) || reserved?.has(key.toLowerCase()) === true;
    if ((wanted ?? '').trim() !== '') return uniqueKey(wanted!.trim(), taken);
    return uniqueKey(suggestKey(entry, this), (key) => taken(key) || this.keyTakenElsewhere(key, entry.id) !== undefined);
  }

  /**
   * SPEICHERN — versiegelt unter dem jüngsten Schlüssel des Bereichs. Hat
   * inzwischen jemand anderes geändert, lehnt der Dienst ab (`stale`); dann
   * wird abgeglichen, und der Editor zeigt den neueren Stand.
   */
  async save(input: SaveInput): Promise<Entry> {
    const newest = await this.writeKey();
    try {
      const entry = await this.write(input, newest);
      this.changed();
      this.written();
      return entry;
    } catch (e) {
      if (e instanceof WorkspaceError && e.verdict === 'stale') await this.sync().catch(() => undefined);
      throw e;
    }
  }

  /**
   * 2026-10-17 — VIELE AUF EINMAL (ein Formularz dodawania, eine eingefügte
   * Liste): der Schlüssel einmal, einige Anfragen zugleich unterwegs, die
   * Ansichten nur ab und zu neu. Was scheitert, steht in `failed`; der Rest
   * ist gespeichert. Ein `stale` gleicht danach einmal ab.
   */
  async saveMany(inputs: readonly SaveInput[], progress?: (done: number, total: number) => void, parallel = 4): Promise<{ saved: Entry[]; failed: { id: string; error: string }[] }> {
    if (inputs.length === 0) return { saved: [], failed: [] };
    const newest = await this.writeKey();
    const saved: Entry[] = [];
    const failed: { id: string; error: string }[] = [];
    let next = 0;
    let done = 0;
    let stale = false;
    const worker = async () => {
      while (next < inputs.length) {
        const input = inputs[next++];
        try {
          saved.push(await this.write(input, newest));
        } catch (e) {
          if (e instanceof WorkspaceError && e.verdict === 'stale') stale = true;
          failed.push({ id: input.id ?? '', error: e instanceof Error && e.message !== '' ? e.message : t('libraryData.catalog.saveFailed') });
        }
        done += 1;
        progress?.(done, inputs.length);
        if (done % 25 === 0) this.changed();
      }
    };
    await Promise.all(Array.from({ length: Math.min(parallel, inputs.length) }, worker));
    this.changed();
    if (saved.length > 0) this.written();
    if (stale) await this.sync().catch(() => undefined);
    return { saved, failed };
  }

  /** 2026-11-04 (Prompt 15) — die Abschriften neu, ohne dass etwas geschrieben wurde (eine einmalige Reparatur, `cogita/titleSigns.ts`). */
  copiesStale(): void { this.written(); }

  /**
   * 0126 — NACH EIGENEM SCHREIBEN: schreibt ein Dostęp dla AI diesen Behälter
   * ab, entsteht seine Abschrift neu, wenn Ruhe ist (`aiAccess/aiAccess.ts`,
   * nachgeladen — ein Bereich ohne Link kostet eine Frage je zehn Minuten).
   */
  private written(): void {
    const ring = this.ring;
    if (ring === null || this.scope !== null || this.notes) return;
    if (copyLater(this.libraryId, () => this.written())) return;
    /* 2026-12-10 — eine grosse Welt: ihr versiegeltes Verzeichnis neu, wenn Ruhe ist (`cogita/worldIndexKeeper.ts`; nur Bazy wiedzy). */
    if (openedLibraryKind(this.libraryId) === 'knowledge') void import('../cogita/worldIndexKeeper').then((m) => m.indexWritten(this)).catch(() => undefined);
    void import('../aiAccess/aiAccess').then((m) => m.libraryWritten(ring, this.areaId, this.libraryId)).catch(() => undefined);
  }

  private async writeKey(): Promise<{ epoch: number; key: Uint8Array }> {
    this.mustBeWhole();
    if (this.ring === null) throw new WorkspaceError(t('libraryData.store.readOnly'));
    const newest = newestKey(await areaKeys(this.ring, this.areaId, true));
    if (newest === null) throw new WorkspaceError(t('libraryData.store.noKey'));
    return newest;
  }

  /**
   * 2026-12-26 — ids this store does not hold but the service remembers (removed by the undo of an import): id → the version of the
   * tombstone. A save under such an id brings the entry back instead of being refused (`collectionSetUndo.ts`).
   */
  private readonly returning = new Map<string, number>();
  expectReturn(versions: ReadonlyMap<string, number>): void { for (const [id, v] of versions) this.returning.set(id, v); }

  /** Versiegeln und schreiben — der Speicher kennt den Eintrag danach; wer zeichnet, erfährt es über `changed()`. */
  private async write(input: SaveInput, newest: { epoch: number; key: Uint8Array }): Promise<Entry> {
    const ready = await this.prepare(input, newest);
    const reach = await this.marksOfNew([{ ...input, id: ready.row.entryId }]);
    if (reach.length > 0) {
      const both = await putEntries(this.libraryId, [ready.row], [], undefined, reach);
      return this.land(ready, both.entries[0]!);
    }
    const done = await putEntry(this.libraryId, ready.row.entryId, { kind: ready.row.kind, epoch: ready.row.epoch, sealed: ready.row.sealed, version: ready.row.version });
    return this.land(ready, done);
  }

  /**
   * Was ein Eintrag zum Schreiben braucht — versiegelt, mit dem Stand, auf dem geändert wird; noch nichts gesendet.
   * `reserved`: Schlüssel, die derselbe Zapis schon vergibt (`saveAll`).
   */
  private async prepare(input: SaveInput, newest: { epoch: number; key: Uint8Array }, reserved?: Set<string>): Promise<Prepared> {
    const id = input.id ?? newId();
    const thin = this.heavyRows.get(id);
    const before: Pick<Entry, 'key' | 'data' | 'version' | 'createdAt' | 'publishedAt' | 'publishedAs'> | undefined = this.entries.get(id) ?? this.heavyOpen.get(id)
      ?? (thin === undefined ? undefined : { data: {}, version: thin.version, createdAt: thin.createdAt, publishedAt: null, publishedAs: null });
    /* 2026-12-23 — an id that only redirects (a merged duplicate coming back from the trash) is not another library's */
    if (before === undefined && ((this.get(id) !== undefined && this.redirectOf(id) === undefined) || this.peers().some((p) => p.ownsHeavy(id)))) throw new WorkspaceError(t('libraryData.store.otherLibraryChange'));
    /* 2026-10-22 — im Speicher stehen Kennungen: ein Schlüssel im Zapis, der aufgeht, wird die Kennung seines Eintrags. */
    const data: EntryData = { ...storedMarkup(input.kind, cleanData(input.data, input.kind), this) };
    const key = this.keyFor({ id, kind: input.kind, data }, input.key ?? before?.key, reserved);
    if (key !== undefined) reserved?.add(key.toLowerCase());
    /* Der bisherige Schlüssel bleibt als alter Schlüssel — ein Text, der ihn noch nennt, findet den Eintrag weiter. */
    const aliases = nextAliases(before?.key, key, [...aliasesOf(before?.data ?? {}), ...aliasesOf(data)]);
    if (aliases.length > 0) data[ALIASES] = aliases; else delete data[ALIASES];
    /* 2026-12-27 (0162) — no singer's voice into a public area without a yes, whichever way it comes. */
    await mayStandThere(this.libraryId, openedLibraryRow(this.libraryId)?.areaPublic === true, input.kind, data, before?.data);
    if (openedLibraryRow(this.libraryId)?.areaPublic === true && picturesComing(input.kind, data, before?.data).length > 0)
      refusePictures(true, input.kind, data, before?.data, await (await import('./rights/pictures')).allowedHere(this, id));
    /* 2026-12-29 — what everybody can read never newly points at what they cannot. What comes back from a version or the trash stands as it was. */
    if (input.restoreVersion === undefined && !this.returning.has(id)) await refuseHidden(this.libraryId, input.kind, data, before?.data, (token) => this.byKey(token)?.id, [this, ...this.peers(), ...loadedStores()]);
    const doc: EntryDoc = { v: 1, id, kind: input.kind, ...(key === undefined ? {} : { key }), data };
    return {
      row: { entryId: id, kind: this.notes ? NOTE_ROW_KIND : input.kind, epoch: newest.epoch, sealed: await sealEntry(newest.key, doc), version: before?.version ?? input.restoreVersion ?? this.returning.get(id) ?? 0 },
      kind: input.kind, ...(key === undefined ? {} : { key }), data,
      before: before === undefined ? undefined : { createdAt: before.createdAt, publishedAt: before.publishedAt, publishedAs: before.publishedAs }
    };
  }

  /**
   * 0172 — WHOLE TEXTS THAT COME IN, IN A LIBRARY WHERE SOMEBODY SAID SOMETHING ABOUT RIGHTS: how far each may go, from the records already there
   * (`rights/onSave.ts`). Without a record nothing is loaded, asked or sent. A mark speaks about words: a whole text that is here already gets its mark said
   * again with its new words, or the service takes it back. No save opens anything further, that is a step of the page "Rights".
   */
  private async marksOfNew(inputs: readonly (SaveInput & { readonly id: string })[]): Promise<PutReach> {
    /* Back from the trash: the service still holds its mark, and coming back opens nothing. */
    const back = (x: SaveInput & { readonly id: string }): boolean => x.restoreVersion !== undefined || this.returning.has(x.id);
    const fresh = inputs.filter((x) => MARKED_KINDS.has(x.kind) && !this.entries.has(x.id) && !this.heavyRows.has(x.id) && !(back(x) && FULL_KINDS.has(x.kind)));
    const kept = inputs.filter((x) => FULL_KINDS.has(x.kind) && !fresh.includes(x));
    if (this.notes || (fresh.length === 0 && kept.length === 0) || ![this, ...this.peers()].some((s) => s.ofKind(RIGHTS_KIND).length > 0)) return [];
    const { marksOfNew, marksOfKept } = await import('./rights/onSave');
    return [...(fresh.length === 0 ? [] : await marksOfNew(this, fresh, inputs)), ...await marksOfKept(this, kept, inputs)];
  }

  /** 0172 — how far a file of this entry goes, told when it is uploaded; `undefined`: nobody said anything about it. */
  private async reachOfFile(entry: Pick<Entry, 'id' | 'kind' | 'data'>, file: string): Promise<number | undefined> {
    return [this, ...this.peers()].some((s) => s.ofKind(RIGHTS_KIND).length > 0) ? (await import('./rights/onSave')).reachOfFile(this, entry, file) : undefined;
  }

  /** The same for a file that has no name yet. */
  async reachOfNew(entryId: string | undefined, voice: boolean): Promise<number | undefined> {
    const entry = entryId === undefined ? undefined : this.get(entryId);
    return entry === undefined || ![this, ...this.peers()].some((s) => s.ofKind(RIGHTS_KIND).length > 0) ? undefined : (await import('./rights/onSave')).reachOfFile(this, entry, '', voice);
  }

  /** Was geschrieben ist, steht jetzt hier (ohne `changed()` — das tut, wer schrieb, einmal). */
  private land(ready: Prepared, done: { version: number; updatedAt: string }): Entry {
    const { entryId: id, epoch } = ready.row;
    const kind = ready.kind;
    const entry: Entry = {
      libraryId: this.libraryId, id, kind, ...(ready.key === undefined ? {} : { key: ready.key }), data: ready.data,
      version: done.version, epoch, createdAt: ready.before?.createdAt ?? done.updatedAt, updatedAt: done.updatedAt,
      publishedAt: ready.before?.publishedAt ?? null, publishedAs: ready.before?.publishedAs ?? null
    };
    if (HEAVY_KINDS.has(ready.row.kind)) {
      this.heavyOpen.set(id, entry);
      this.heavyRows.set(id, {
        entryId: id, kind: ready.row.kind, epoch, sealed: null, version: done.version, createdAt: entry.createdAt, updatedAt: done.updatedAt,
        deletedAt: null, publishedAt: null, publishedAs: null, heavy: true
      });
    } else this.put(entry);
    return entry;
  }

  /**
   * 2026-11-03 — ALLE ODER KEINER (ein Import einer Baza wiedzy): jeder Eintrag versiegelt, dann EIN Aufruf, den der
   * Dienst in einer Transaktion schreibt — in dieser Reihenfolge. Geht einer nicht (ein neuerer Stand, eine fremde
   * Bibliothek, zu gross), ist keiner gespeichert: der Fehler nennt jeden Eintrag, der nicht ging (`problems`), und
   * hier ändert sich nichts. Vorher, im Browser: ein Eintrag einer anderen Bibliothek, eine Kennung zweimal, zu viel.
   */
  async saveAll(inputs: readonly SaveInput[], progress?: (done: number, total: number) => void, remove: readonly string[] = [], sent?: (done: number, total: number) => void, options: SaveOptions = {}): Promise<Entry[]> {
    if (inputs.length === 0 && remove.length === 0 && (options.reach?.length ?? 0) === 0) return [];
    const ready = await this.prepareSave(inputs, remove, progress, options);
    let done: Awaited<ReturnType<typeof putEntries>>;
    try {
      done = await putEntries(this.libraryId, ready.rows, ready.gone, sent, ready.reach);
    } catch (e) {
      if (e instanceof WorkspaceError && e.verdict === 'stale') await this.sync().catch(() => undefined);
      throw e;
    }
    return ready.finish(done);
  }

  /**
   * 2026-12-08 — EIN ZAPIS, VORBEREITET, NOCH NICHT GESENDET: versiegelt und geprüft wie in `saveAll`, damit mehrere
   * Bibliotheken ihn zusammen senden können (`saveTogether` — ein Werk und seine Baza wiedzy in einer Transaktion).
   * `finish` trägt danach ein, was der Dienst bestätigt hat.
   */
  async prepareSave(inputs: readonly SaveInput[], remove: readonly string[] = [], progress?: (done: number, total: number) => void, options: SaveOptions = {}): Promise<PreparedSave> {
    if (inputs.length + remove.length > SAVE_ALL_MAX) throw new WorkspaceError(t('libraryData.store.tooMany', { n: inputs.length + remove.length, max: SAVE_ALL_MAX }));
    /* 2026-11-03 — was derselbe Zapis löscht: nur eigene Einträge, mit dem Stand, den dieser Browser kennt. */
    const gone: { entryId: string; version: number }[] = [];
    for (const id of remove) {
      const version = this.entries.get(id)?.version ?? this.heavyRows.get(id)?.version;
      if (version === undefined) throw new WorkspaceError(t('libraryData.store.removeForeign', { id }));
      if (inputs.some((x) => x.id === id)) throw new WorkspaceError(t('libraryData.store.saveAndRemove', { id }));
      gone.push({ entryId: id, version });
    }
    /* 2026-12-23 — a file another entry of this save still names (an entry back from the trash) is never dropped. */
    const still = new Set(inputs.flatMap((x) => this.ownFiles({ kind: x.kind, data: x.data }).map((f) => f.file)));
    const goneFiles = options.keepFiles === true ? [] : remove.flatMap((id) => this.ownFiles(this.entries.get(id))).filter((f) => !still.has(f.file));
    const newest = await this.writeKey();
    const reserved = new Set<string>();
    const seen = new Set<string>();
    const ready: Prepared[] = [];
    let size = 0;
    for (const input of inputs) {
      const one = await this.prepare(input.id === undefined ? { ...input, id: newId() } : input, newest, reserved);
      if (seen.has(one.row.entryId)) throw new WorkspaceError(t('libraryData.store.twice', { id: one.row.entryId }));
      seen.add(one.row.entryId);
      size += one.row.sealed.length;
      if (size > SAVE_ALL_BYTES) throw new WorkspaceError(t('libraryData.store.tooBig', { mb: Math.round(SAVE_ALL_BYTES / (1024 * 1024)) }));
      ready.push(one);
      progress?.(ready.length, inputs.length);
    }
    const reach = options.reach ?? await this.marksOfNew(inputs.map((x, i) => ({ ...x, id: ready[i]!.row.entryId })));
    return {
      store: this,
      rows: ready.map((r) => r.row),
      gone,
      ...(reach.length === 0 ? {} : { reach }),
      finish: async (done) => {
        const at = new Map(done.entries.map((d) => [d.entryId.toLowerCase(), d]));
        const saved = ready.map((r) => {
          const d = at.get(r.row.entryId.toLowerCase());
          if (d === undefined) throw new WorkspaceError(t('libraryData.store.notConfirmed', { id: r.row.entryId }));
          return this.land(r, d);
        });
        for (const id of remove) this.drop(id);
        this.changed();
        this.written();
        await this.dropFiles(goneFiles);
        return saved;
      }
    };
  }

  /** 2026-12-29 — how many entries this library holds and may hold; `null`: nobody to ask (in memory, a link, an older service, no network). */
  async entryRoom(): Promise<EntryRoom | null> {
    return this.ring === null ? null : loadRoom(this.libraryId).catch(() => null);
  }

  /**
   * 2026-11-03 — DIE ABSCHRIFT FÜR AI GLEICH NEU (nach einem Import): ohne die Ruhe abzuwarten, die sonst nach dem
   * Schreiben gilt — damit ein Assistent über den Link (MCP) sofort sieht, was gespeichert ist. `null`: hier kein Konto.
   */
  async refreshAiNow(all = false): Promise<{ refreshed: number; failed: number; reason?: string } | null> {
    if (this.notes) return null;
    const ring = this.ring;
    if (ring === null || this.scope !== null) return null;
    if (copyLater(this.libraryId, () => this.refreshAiNow(all))) return null;
    const m = await import('../aiAccess/aiAccess');
    return m.libraryWrittenNow(ring, this.areaId, this.libraryId, all);
  }

  async remove(id: string, options: SaveOptions = {}): Promise<void> {
    this.mustBeWhole();
    const files = options.keepFiles === true ? [] : this.ownFiles(this.entries.get(id));
    await removeEntry(this.libraryId, id);
    this.drop(id);
    this.changed();
    this.written();
    await this.dropFiles(files);
  }

  /**
   * 2026-10-26 (Muzyka) — DIE DATEIEN EINES EINTRAGS (die Spuren eines Nagrania, die Dateien der Nuty), die in
   * dieser Bibliothek liegen: sie gehören ihm allein und gehen mit ihm — beim Löschen weg, beim Umzug mit.
   */
  private ownFiles(entry: Pick<Entry, 'kind' | 'data'> | undefined): MediaRef[] {
    /* 2026-12-25 (order „Circles") — an addition holds files in its list items (a score, a recording that stays private). */
    if (entry !== undefined && entry.kind === ADDITION_KIND) {
      const lists = entry.data.items;
      const all = typeof lists === 'object' && lists !== null && !Array.isArray(lists) ? Object.values(lists as Record<string, unknown>) : [];
      /* 2026-12-26 — and in the fillings of open places. */
      const fill = entry.data.fill;
      if (typeof fill === 'object' && fill !== null && !Array.isArray(fill)) all.push(Object.values(fill as Record<string, unknown>));
      return all.flatMap((list) => (Array.isArray(list) ? list : [])).flatMap((item) => (typeof item === 'object' && item !== null ? Object.values(item as Record<string, unknown>) : []))
        .flatMap((v) => { const ref = mediaOf(v); return ref !== null && (ref.library ?? this.libraryId) === this.libraryId ? [ref] : []; });
    }
    /* 2026-12-31 — the pictures of a text stand at figures, as second pictures of one, and under names inside sentences. */
    if (entry !== undefined && entry.kind === FIGURES_KIND) return [...new Map(picturesIn(entry.data).filter((ref) => (ref.library ?? this.libraryId) === this.libraryId).map((ref) => [ref.file, ref])).values()];
    const def = entry === undefined ? undefined : kindOf(entry.kind);
    if (entry === undefined || def === undefined) return [];
    const out: MediaRef[] = [];
    for (const field of def.fields) {
      const media = field.type === 'items' || field.type === 'object' ? (field.item ?? []).filter((sub) => sub.type === 'media') : [];
      for (const item of media.length === 0 ? [] : recordsOf(entry.data, field)) {
        for (const sub of media) {
          const ref = mediaOf(item[sub.key]);
          if (ref !== null && (ref.library ?? this.libraryId) === this.libraryId) out.push(ref);
        }
      }
    }
    return out;
  }

  /**
   * 2026-12-25 (order „Circles", package 6) — the files these fields hold in this store, copied into `target` (sealed there anew):
   * a field taken over from an old twin keeps its recording when the old collection goes. `made`: the copies (drop them on failure).
   */
  copyFilesTo(kind: string, data: EntryData, target: LibraryStore): Promise<{ data: EntryData; made: MediaRef[] }> {
    return this.carryFiles(kind, data, target);
  }

  /** 2026-12-23 — the files an entry of this store owns (they go into the trash with it, `scriptorium/trash.ts`). */
  filesOf(id: string): MediaRef[] {
    return this.ownFiles(this.entries.get(id));
  }

  /**
   * 2026-12-25 (package 5) — FORGET, for every collection: the entries go with all their versions and files, out of the import logs
   * and out of the trash (`forget.ts` plans it). The service keeps only a mark with the day; other devices drop their sealed copy at
   * the next sync. A sealed copy stays in the backups of the database until they are overwritten (the dialog says so).
   */
  async forget(ids: readonly string[]): Promise<{ readonly forgotten: number; readonly files: number }> {
    this.mustBeWhole();
    const all = [...this.entries.values()];
    const plan = planForget(all, ids, (e) => this.ownFiles(e), this.libraryId);
    if (plan.entries.length === 0) return { forgotten: 0, files: 0 };
    if (plan.entries.length > 200 || plan.files.length > 200 || plan.rewrite.length > 200) throw new WorkspaceError(t('libraryData.notes.forgetTooMany'));
    const newest = plan.rewrite.length === 0 ? null : await this.writeKey();
    const ready = newest === null ? [] : await Promise.all(plan.rewrite.map((r) => this.prepare({ id: r.id, kind: r.kind, ...(r.key === undefined ? {} : { key: r.key }), data: r.data }, newest)));
    let done;
    try {
      done = await forgetEntries(this.libraryId, { entries: plan.entries, files: plan.files.map((f) => f.file), rewrite: ready.map((p) => p.row) });
    } catch (e) {
      if (e instanceof WorkspaceError && e.verdict === 'stale') await this.sync().catch(() => undefined);
      throw e;
    }
    for (const id of plan.entries) {
      this.drop(id);
      this.sealedRows.delete(id);
      this.rowIds.delete(id.toLowerCase());
    }
    /* The rewritten logs: one version up, and no earlier version kept (the service deleted them). */
    const now = new Date().toISOString();
    for (const p of ready) {
      const entry = this.land(p, { version: p.row.version + 1, updatedAt: now });
      if (this.copies) this.sealedRows.set(p.row.entryId, { ...p.row, version: entry.version, createdAt: entry.createdAt, updatedAt: now, deletedAt: null, publishedAt: entry.publishedAt, publishedAs: entry.publishedAs });
    }
    this.changed();
    this.keepCopy();
    this.written();
    return { forgotten: done.forgotten, files: done.files };
  }

  /** 2026-12-23 — files that no entry holds any more (emptying the trash, `scriptorium/TrashView.tsx`). */
  async removeFiles(files: readonly MediaRef[]): Promise<void> {
    this.mustBeWhole();
    await this.dropFiles(files);
  }

  private async dropFiles(files: readonly MediaRef[]): Promise<void> {
    for (const ref of files) await removeFile(this.libraryId, ref.file).catch(() => undefined);
  }

  /** Die eigenen Dateien eines Eintrags drüben neu versiegelt — die Daten mit den neuen Verweisen, und was drüben entstand. */
  private async carryFiles(kind: string, data: EntryData, target: LibraryStore, id?: string): Promise<{ data: EntryData; made: MediaRef[] }> {
    const def = kindOf(kind);
    const own = this.ownFiles({ kind, data });
    if (def === undefined || own.length === 0) return { data, made: [] };
    const made: MediaRef[] = [];
    const moved = new Map<string, MediaRef>();
    try {
      for (const ref of own) {
        const blob = await this.fileBlob(ref);
        if (blob === null) throw new WorkspaceError(t('libraryData.store.fileUnopenable', { name: ref.name ?? t('libraryData.music.file') }));
        const copy = await target.upload(new File([blob], ref.name ?? 'plik', { type: ref.mime ?? blob.type }), undefined, undefined, id === undefined ? undefined : await this.reachOfFile({ id, kind, data }, ref.file));
        made.push(copy);
        moved.set(ref.file, copy);
      }
    } catch (e) {
      await target.dropFiles(made);
      throw e;
    }
    if (kind === FIGURES_KIND) return { data: withPictures(data, moved), made };
    const out: EntryData = { ...data };
    for (const field of def.fields) {
      const media = field.type === 'items' || field.type === 'object' ? (field.item ?? []).filter((sub) => sub.type === 'media') : [];
      const one = field.type === 'object';
      if (media.length === 0 || (one ? recordsOf(data, field).length === 0 : !Array.isArray(data[field.key]))) continue;
      const copied = recordsOf(data, field).map((item) => {
        let next = item;
        for (const sub of media) {
          const ref = mediaOf(item[sub.key]);
          const copy = ref === null ? undefined : moved.get(ref.file);
          if (copy !== undefined) next = { ...next, [sub.key]: copy };
        }
        return next;
      });
      out[field.key] = one ? copied[0] : copied;
    }
    return { data: out, made };
  }

  /**
   * 2026-10-23 — VIELE AUF EINMAL LÖSCHEN (Zaznaczone → Usuń, „Stare wpisy"):
   * nur eigene Einträge, in Paketen zu 200. Was danach noch da ist, gleicht
   * der nächste Abgleich ab.
   */
  async removeMany(ids: readonly string[], progress?: (done: number, total: number) => void): Promise<number> {
    this.mustBeWhole();
    const own = ids.filter((id) => this.entries.has(id) || this.heavyRows.has(id));
    let done = 0;
    for (let at = 0; at < own.length; at += 200) {
      const chunk = own.slice(at, at + 200);
      const files = chunk.flatMap((id) => this.ownFiles(this.entries.get(id)));
      await removeEntries(this.libraryId, chunk);
      for (const id of chunk) this.drop(id);
      await this.dropFiles(files);
      done += chunk.length;
      progress?.(done, own.length);
      this.changed();
    }
    if (done > 0) this.written();
    return done;
  }

  /**
   * 2026-10-22 — IN DIE BIBLIOTHEK EINES ANDEREN BEREICHS TRAGEN: so wird ein
   * Eintrag öffentlich (oder wieder nur für wenige). Die Kennung bleibt —
   * jeder Verweis zeigt weiter auf ihn; der Schlüssel bleibt, wenn er drüben
   * frei ist (sonst ein freier, und `keyChanged` sagt es).
   *
   * `as` (2026-10-22, Schritt 6): der Eintrag kommt drüben als andere Art an —
   * ein „Wiedza" einer Baza wiedzy wird ein Komentarz der Bibliothek desselben
   * Bereichs (der Dienst erlaubt das nur so). Kennung bleibt; Verweise im Zapis
   * werden drüben Kennungen wie bei jedem Speichern.
   */
  async moveTo(id: string, target: LibraryStore, as?: { readonly kind: string; readonly data: EntryData; /** The data as it will lie there, its files new: before anything is moved. */ readonly before?: (data: EntryData) => Promise<void> }): Promise<{ entry: Entry; keyChanged: boolean; from?: string; pinned: number }> {
    this.mustBeWhole();
    if (this.notes || target.notes) throw new WorkspaceError(t('libraryData.notes.noMove'));
    if (this.entries.get(id) === undefined) throw new WorkspaceError(t('libraryData.store.otherLibrary'));
    if (target === this) return { entry: this.entries.get(id)!, keyChanged: false, pinned: 0 };
    /* Erst die Texte, die ihn noch über den Schlüssel nennen, auf seine Kennung — drüben könnte der Schlüssel einem anderen gehören. */
    const { pinned } = await this.pinCitations(id);
    const entry = this.entries.get(id);
    if (entry === undefined) throw new WorkspaceError(t('libraryData.store.otherLibrary'));
    const newest = await target.writeKey();
    const kind = as?.kind ?? entry.kind;
    /* 2026-10-26 — die eigenen Dateien ziehen mit (die Musik): drüben neu versiegelt, hier nach dem Umzug entfernt. */
    /* 2026-12-25 (order „Circles", package 4) — moved as `as`: only the files that go along leave; the rest stays with the addition here. */
    const going = as === undefined ? null : new Set(this.ownFiles({ kind, data: as.data }).map((f) => f.file));
    const left = this.ownFiles(entry).filter((f) => going === null || going.has(f.file));
    const carried = await this.carryFiles(kind, as === undefined ? entry.data : storedMarkup(kind, as.data, target), target, id);
    const shaped = carried.data;
    const key = target.keyFor({ ...entry, kind, data: shaped }, entry.key);
    const aliases = nextAliases(entry.key, key, aliasesOf(shaped));
    const data: EntryData = { ...shaped };
    if (aliases.length > 0) data[ALIASES] = aliases; else delete data[ALIASES];
    const doc: EntryDoc = { v: 1, id, kind, ...(key === undefined ? {} : { key }), data };
    let done;
    try {
      await as?.before?.(data);
      await mayStandThere(target.libraryId, openedLibraryRow(target.libraryId)?.areaPublic === true, kind, data, undefined);
      refusePictures(openedLibraryRow(target.libraryId)?.areaPublic === true, kind, data, undefined);
      done = await moveEntry(this.libraryId, id, {
        toLibrary: target.libraryId, kind, epoch: newest.epoch, sealed: await sealEntry(newest.key, doc), version: entry.version, ...(as === undefined ? { again: true as const } : {})
      });
    } catch (e) {
      await target.dropFiles(carried.made);
      if (e instanceof WorkspaceError && e.verdict === 'stale') await this.sync().catch(() => undefined);
      throw e;
    }
    await this.dropFiles(left);
    this.drop(id);
    const moved: Entry = {
      ...entry, kind, libraryId: target.libraryId, ...(key === undefined ? {} : { key }), data,
      version: done.version, epoch: newest.epoch, updatedAt: done.updatedAt, publishedAt: null, publishedAs: null
    };
    target.put(moved);
    this.changed();
    target.changed();
    this.written();
    target.written();
    return { entry: moved, keyChanged: key !== entry.key, ...(entry.key === undefined ? {} : { from: entry.key }), pinned };
  }

  /** 2026-12-10 — die schweren Einträge dieser Bibliothek (Teile der Texte), ohne sie zu öffnen. */
  heavyIds(): string[] { return [...this.heavyRows.keys()]; }

  /**
   * 2026-12-10 — EINEN SCHWEREN EINTRAG (einen Teil eines Textes) in eine andere Bibliothek tragen, wie `moveTo`: die Kennung
   * bleibt (das Verzeichnis des Textes zeigt weiter auf ihn), drüben neu versiegelt. Für das Zusammenlegen von Bibliotheken.
   */
  async moveHeavyTo(id: string, target: LibraryStore): Promise<void> {
    this.mustBeWhole();
    if (this.notes || target.notes) throw new WorkspaceError(t('libraryData.notes.noMove'));
    if (target === this) return;
    if (!this.heavyRows.has(id)) throw new WorkspaceError(t('libraryData.store.otherLibrary'));
    const entry = await this.heavy(id);
    if (entry === null) throw new WorkspaceError(t('libraryData.store.otherLibrary'));
    const newest = await target.writeKey();
    const doc: EntryDoc = { v: 1, id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: entry.data };
    const done = await moveEntry(this.libraryId, id, {
      toLibrary: target.libraryId, kind: entry.kind, epoch: newest.epoch, sealed: await sealEntry(newest.key, doc), version: entry.version, again: true
    });
    this.drop(id);
    const moved: Entry = { ...entry, libraryId: target.libraryId, version: done.version, epoch: newest.epoch, updatedAt: done.updatedAt, publishedAt: null, publishedAs: null };
    target.heavyOpen.set(id, moved);
    target.heavyRows.set(id, {
      entryId: id, kind: entry.kind, epoch: newest.epoch, sealed: null, version: done.version, createdAt: entry.createdAt, updatedAt: done.updatedAt,
      deletedAt: null, publishedAt: null, publishedAs: null, heavy: true
    });
    this.changed();
    target.changed();
    this.written();
    target.written();
  }

  /**
   * 2026-12-08 (Eigentümer: „zwei Einträge über dasselbe Werk zusammenführen; alle Verweise sollen es berücksichtigen") —
   * ZUSAMMENFÜHREN: `dropId` geht in `keepId` auf (beide in dieser Bibliothek, dieselbe Art).
   * <ol>
   *   <li>Was den Aufgehenden über seinen Schlüssel nennt, nennt ihn über die Kennung (`pinCitations`).</li>
   *   <li>Jeder Eintrag in jeder offenen Bibliothek und Baza wiedzy, der seine Kennung trägt (Feld, Zapis, Text eines Werks), trägt
   *       danach die des Bleibenden — wo ich schreiben darf (`failed`: wo nicht).</li>
   *   <li>Der Bleibende bekommt, was ihm fehlt (`mergeEntryData`), die Schlüssel des anderen als alte Schlüssel und dessen Kennung
   *       in `_merged`: wer noch auf die alte Kennung zeigt, landet beim Bleibenden (`get`).</li>
   *   <li>Der Aufgehende wird gelöscht; seine Dateien nur, soweit der Bleibende sie nicht übernommen hat.</li>
   * </ol>
   */
  async mergeInto(keepId: string, dropId: string): Promise<{ rewritten: number; failed: number }> {
    this.mustBeWhole();
    const keep = this.entries.get(keepId);
    const drop = this.entries.get(dropId);
    if (keep === undefined || drop === undefined || keepId === dropId) throw new WorkspaceError(t('libraryData.store.otherLibrary'));
    if (keep.kind !== drop.kind) throw new WorkspaceError(t('libraryData.merge.otherKind'));
    await this.pinCitations(dropId);
    let rewritten = 0;
    let failed = 0;
    for (const store of new Set([this, ...this.peers(), ...this.bases(), ...loadedStores()])) {
      for (const entry of store.all()) {
        if (entry.id === dropId) continue;
        const data = swapId(entry.data, dropId, keepId) as EntryData;
        if (data === entry.data) continue;
        try {
          await store.save({ id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data });
          rewritten += 1;
        } catch {
          failed += 1;
        }
      }
    }
    const now = this.entries.get(keepId) ?? keep;
    const fresh = this.entries.get(dropId) ?? drop;
    const data = mergeEntryData(now.kind, now.data, swapId(fresh.data, dropId, keepId) as EntryData);
    const names = [fresh.key, ...aliasesOf(fresh.data)].filter((k): k is string => k !== undefined && k.toLowerCase() !== now.key?.toLowerCase());
    data[ALIASES] = nextAliases(undefined, now.key, [...aliasesOf(now.data), ...names]);
    data[MERGED] = [...new Set([...mergedOf(now.data), dropId.toLowerCase(), ...mergedOf(fresh.data)])];
    await this.save({ id: keepId, kind: now.kind, ...(now.key === undefined ? {} : { key: now.key }), data });
    const kept = new Set(this.ownFiles(this.entries.get(keepId)).map((f) => f.file));
    const files = this.ownFiles(fresh).filter((f) => !kept.has(f.file));
    await removeEntry(this.libraryId, dropId);
    this.drop(dropId);
    this.changed();
    this.written();
    await this.dropFiles(files);
    return { rewritten, failed };
  }

  /** 2026-12-08 — „das ist nicht dasselbe": an beiden vermerkt (`_notSame`), damit sie nie wieder vorgeschlagen werden. */
  async markDistinct(a: string, b: string): Promise<void> {
    for (const [one, other] of [[a, b], [b, a]] as const) {
      const entry = this.entries.get(one);
      if (entry === undefined) continue;
      const was = Array.isArray(entry.data[NOT_SAME]) ? (entry.data[NOT_SAME] as unknown[]).filter((x): x is string => typeof x === 'string') : [];
      if (was.includes(other)) continue;
      await this.save({ id: one, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: { ...entry.data, [NOT_SAME]: [...was, other] } });
    }
  }

  /**
   * 2026-10-22 — TEXTE, DIE EINEN EINTRAG NOCH ÜBER SEINEN SCHLÜSSEL NENNEN (aus
   * der Zeit vor den Kennungen, aus einem Import, als alter Schlüssel), nennen
   * ihn danach über seine Kennung — in jeder lesbaren Bibliothek, in der ich
   * schreiben darf. Vor jeder Änderung des Schlüssels und vor jedem Umzug: so
   * verwaist kein Zitat. Wo ich nicht schreiben darf, bleibt der alte
   * Schlüssel als zweiter am Eintrag und findet ihn weiter.
   */
  async pinCitations(id: string): Promise<{ pinned: number; failed: number }> {
    const target = this.get(id);
    if (target === undefined) return { pinned: 0, failed: 0 };
    const names = new Set([target.key, ...aliasesOf(target.data)].filter((k): k is string => k !== undefined).map((k) => k.toLowerCase()));
    if (names.size === 0) return { pinned: 0, failed: 0 };
    let pinned = 0;
    let failed = 0;
    for (const store of [this, ...this.peers()]) {
      for (const entry of store.all()) {
        const next = mapMarkups(entry.kind, entry.data, (text) => mapRefTokens(text, (token) =>
          names.has(token.toLowerCase()) && refTarget(store, token)?.id === id ? id : token));
        if (next === entry.data) continue;
        try {
          await store.save({ id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: next });
          pinned += 1;
        } catch {
          failed += 1;
        }
      }
    }
    return { pinned, failed };
  }

  /* -- Alte offene Fassungen (bis 2026-10-22) ------------------------------------------------- */

  /**
   * 2026-10-22 (Schritt 8) — alte offene Fassungen zurückziehen („Wycofaj stare kopie" in den Einstellungen).
   * Hinaus geht nichts mehr: wer liest, sagt der Bereich.
   */
  async withdraw(ids: readonly string[]): Promise<number> {
    this.mustBeWhole();
    let done = 0;
    for (let i = 0; i < ids.length; i += 400) done += (await withdrawEntries(this.libraryId, ids.slice(i, i + 400))).unpublished;
    for (const id of ids) {
      const entry = this.entries.get(id);
      if (entry !== undefined) this.put({ ...entry, publishedAs: null, publishedAt: null });
    }
    this.changed();
    return done;
  }
}

/* -- Ein Speicher je Bibliothek und Tab ------------------------------------------------------ */

const stores = new Map<string, LibraryStore>();

/** 2026-12-25 — counted up at every sign-out (`forgetLibraries`): whoever drew from the open stores draws again (`CircleUi.tsx`). */
let forgottenEpoch = 0;
const forgottenListeners = new Set<() => void>();
export const librariesForgottenEpoch = (): number => forgottenEpoch;
export const onLibrariesForgotten = (listener: () => void): (() => void) => { forgottenListeners.add(listener); return () => { forgottenListeners.delete(listener); }; };

/** 0109 — die Bibliotheken, die dieser Tab schon offen hat (für die Suche, Ctrl K). */
export const loadedStores = (): LibraryStore[] => [...stores.values()].filter((s) => s.loaded);

/**
 * 0109 — BEI DER ABMELDUNG bleibt nichts aus den Bibliotheken: nicht im Tab
 * (die offenen Einträge, die Namen), nicht auf dem Gerät (die Abschriften).
 * Die Powtórki für die Zeit ohne Netz gehören je einem Konto und gehen mit
 * seinem Abmelden (`core/away.ts`, `forgetAway` — 2026-10-28; die anderer
 * Konten dieses Geräts bleiben, unter deren Schlüsseln). Was ohne Konto gelernt
 * wurde (`progress`) gehört dem Gerät, und die Ablage (`outbox`) ist versiegelt
 * und geht mit der nächsten Anmeldung desselben Halters hinaus — beide bleiben.
 */
export function forgetLibraries(): void {
  forgetStores();
  void idbForget('library').catch(() => undefined);
}

/* What this tab holds of them; what lies on the device stays. */
function forgetStores(): void {
  cacheOn = null;
  for (const store of stores.values()) bus.delete(store);
  stores.clear();
  /* 2026-12-25 (order „Circles", package 7) — what a page drew from the narrower circles goes from the page as well */
  forgottenEpoch += 1;
  for (const l of forgottenListeners) l();
  notesStore = null;
  forgetLibraryNames();
}

/**
 * 0109 — EIN SPEICHER OHNE KONTO: ein Platz liest die Bibliothek über seinen
 * eigenen Weg (`/seat/…/library`) und mit den Schlüsseln, die er hält
 * (`areaReader`). Er steht nicht in der Liste des Tabs — die gehört dem
 * Konto —, schreibt nichts und legt nichts auf dem Gerät ab.
 */
export function readOnlyStore(
  library: Pick<LibraryRow, 'libraryId' | 'areaId'>,
  source: EntrySource,
  keys: (areaId: string, epochs: readonly number[]) => Promise<ReadonlyMap<number, Uint8Array>>,
  mode: 'collection' | 'aside' = 'collection'
): LibraryStore {
  const store = new LibraryStore(null, library, mode);
  store.readVia(source);
  store.useKeys(keys);
  return store;
}

/**
 * 2026-12-20 — EIN SPEICHER FÜR EINE SEITE, DEN DAS KONTO LIEST: ein eigener (er kann auf einen Teil beschränkt sein, ohne den des
 * Arbeitsplatzes zu berühren), aber mit den Abschriften dieses Geräts — die Karte einer Klasse steht sofort da, auch ohne Netz.
 */
export const accountStore = (ring: Ring, library: Pick<LibraryRow, 'libraryId' | 'areaId'>): LibraryStore => new LibraryStore(ring, library);

/**
 * 2026-12-26 (`cogita/worlds`) — EIN SPEICHER NEBEN DEM TAB (`mode: 'aside'`): zum Nachsehen und Rechnen geöffnet, dann losgelassen. Wer ihn
 * nicht mehr hält, gibt seinen Platz im Arbeitsspeicher frei — er steht in keiner Liste.
 */
export const asideStore = (ring: Ring, library: Pick<LibraryRow, 'libraryId' | 'areaId'>): LibraryStore => new LibraryStore(ring, library, 'aside');

/** 2026-12-26 — der ganze Speicher einer Bibliothek, wenn dieser Tab sie schon geladen hat (nie ein Teil einer Welt). */
export const wholeStore = (libraryId: string): LibraryStore | undefined => { const s = stores.get(libraryId); return s !== undefined && s.loaded && !s.partial ? s : undefined; };

/**
 * 2026-12-26 — LOSLASSEN: der Speicher verlässt den Tab (Liste und Bus); seine Abschrift bleibt auf dem Gerät, das nächste Öffnen liest sie
 * von dort. Nur für eine Bibliothek, die keine Ansicht mehr zeigt (`cogita/worlds.ts` `releaseWorld` prüft es).
 */
export function releaseStore(libraryId: string): void {
  const store = stores.get(libraryId);
  if (store === undefined) return;
  stores.delete(libraryId);
  bus.delete(store);
}

/**
 * 2026-12-26 — was unter einem Platz (`slot`) von Bibliotheken liegt, die `keep` nicht nennt, geht vom Gerät (dieses Konto liest sie nicht
 * mehr — was sie sagten, gilt nicht mehr). Wie viele es waren.
 */
export async function forgetPeeks(slot: string, keep: ReadonlySet<string>): Promise<number> {
  const from = peekKey(''), end = `:${slot}`;
  const old = (await idbKeys('library', from)).filter((k) => k.endsWith(end) && !keep.has(k.slice(from.length, -end.length).toLowerCase()));
  await Promise.all(old.map((k) => idbDelete('library', k)));
  return old.length;
}

/**
 * 2026-12-06 — EIN GELÖSCHTER BEHÄLTER (`library.ts` → `onLibraryGone`): sein Speicher verlässt den Tab und seine Abschrift das
 * Gerät; die Nachbarn zeichnen neu. Vorher fand ein Import in einem neuen Skryptorium die Schlüssel des gelöschten
 * (`@wl-czesc-2` …) als „bestehende Einträge einer anderen Bibliothek" und brach ab.
 */
export function forgetLibrary(libraryId: string): void {
  const store = stores.get(libraryId);
  stores.delete(libraryId);
  void dropRows(cacheKey(libraryId)).catch(() => undefined);
  void dropRows(partKey(libraryId)).catch(() => undefined);
  void dropPeeks(libraryId).catch(() => undefined);
  if (store !== undefined) bus.delete(store);
  if (store !== undefined) for (const other of stores.values()) other.peerGone();
}
onLibraryGone(forgetLibrary);

/**
 * 2026-12-25 (package 5, joint 4) — MY NOTES, OPENED: a store of its own, never in `stores` — so `loadedStores()`, the search,
 * links, lists, snapshots and the world map cannot meet it. Signing out clears it with the others (`forgetLibraries`).
 * `null` while there is no notes collection in this personal area (or the list was not loaded yet).
 */
let notesStore: LibraryStore | null = null;

export function openNotes(ring: Ring, areaId: string): LibraryStore | null {
  const row = notesRowOf(areaId);
  if (row === undefined) return null;
  if (notesStore === null || notesStore.libraryId !== row.libraryId) notesStore = new LibraryStore(ring, row, 'notes');
  return notesStore;
}
knownLibrariesFrom(() => [...stores.values()].map((s) => ({ libraryId: s.libraryId, areaId: s.areaId })));

export function storeOf(ring: Ring, library: Pick<LibraryRow, 'libraryId' | 'areaId'>): LibraryStore {
  let store = stores.get(library.libraryId);
  if (store === undefined) {
    store = new LibraryStore(ring, library);
    stores.set(library.libraryId, store);
  }
  return store;
}

/** Den Speicher abonnieren — und beim ersten Mal (und bei jedem Öffnen) abgleichen. */
export function useLibraryStore(ring: Ring | null, library: Pick<LibraryRow, 'libraryId' | 'areaId'> | null, hold = false): {
  readonly store: LibraryStore | null;
  readonly revision: number;
  readonly failed: string | null;
} {
  const store = ring === null || library === null ? null : storeOf(ring, library);
  /*
    2026-11-05 (Prompt 23) — ein Zähler statt der Revision als Zustand: wechselt die Bibliothek (ein Link von einem Spieler in
    einen anderen), hatte die neue oft dieselbe Revision wie die alte — kein neues Zeichnen, „Otwieranie bazy wiedzy…" blieb stehen.
  */
  const [, setTick] = useState(0);
  const revision = store?.revision ?? 0;
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (store === null) return undefined;
    const off = store.subscribe(() => setTick((n) => n + 1));
    /* 2026-12-10 — `hold`: noch nicht abgleichen (eine grosse Welt fragt zuerst, welche Teile — `cogita/worldScope.ts`). */
    if (hold) return off;
    let alive = true;
    store.sync().then(() => { if (alive) { setFailed(null); setTick((n) => n + 1); } }, (e: unknown) => {
      if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('libraryData.store.loadFailed'));
    });
    const again = () => { if (document.visibilityState === 'visible') void store.sync().catch(() => undefined); };
    document.addEventListener('visibilitychange', again);
    return () => { alive = false; off(); document.removeEventListener('visibilitychange', again); };
  }, [store, hold]);

  return { store, revision, failed };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  forgetStores(); /* cacheOn, stores, bus, notesStore */
});
