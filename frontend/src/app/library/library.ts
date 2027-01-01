/**
 * DIE BIBLIOTHEK (0064) — der Weg zum Dienst und die Hüllen.
 *
 * Ein Eintrag geht als EIN versiegeltes Dokument hinaus (`EntryDoc`), unter
 * dem jüngsten Schlüssel des Bereichs, dem die Bibliothek gehört; die AAD
 * nennt seine Kennung, das Dokument selbst noch einmal Kennung und Art —
 * eine Hülle lässt sich so weder an einen anderen Platz noch in eine andere
 * Art schieben, ohne dass das Öffnen es merkt.
 *
 * Wer liest, entscheidet der Bereich (2026-10-22): Mitglieder über
 * `/workspace/library/…/entries`, jeder andere über `/library/{id}/open` —
 * dieselben Hüllen, geöffnet mit dem offengelegten Schlüssel des Bereichs.
 * 2026-10-22 (Schritt 8) ebenso jede Baza wiedzy: offene Fassungen entstehen
 * nicht mehr; alte werden nur noch zurückgezogen (`withdrawEntries`).
 */

import { forgetOnLeaving } from '../core/leaving';
import { hasOwnKeys } from '../core/ownKeys';
import { areaKeys, areaKeysFor, newestKey } from '../chat/chat';
import { callFrom, wasCopy, type From } from '../core/copies';
import { aad, Field, fromBase64Url, openText, sealText, toBase64Url } from '../core/crypto';
import { newId } from '../core/ids';
import { appLang, localeOf, t } from '../core/i18n';
import type { Ring } from '../core/keys';
import type { EntryData } from './libraryKinds';
import type { MarkRow } from './rights/marks';
import { call, Unreachable, whoNow, WorkspaceError } from '../core/session';
import { readRowsText } from './keptRows';
import { viewPath } from '../routes';
import { rightsRefusal } from './rights/refusal';

/* -- Bibliotheken --------------------------------------------------------------------- */

/** Wie ein Eintrag früher hinausging (ausdrücklich oder mitgezogen) — nur noch, um alte offene Fassungen zurückzuziehen. */
export type PublishedAs = 'explicit' | 'implicit';

/**
 * 0110 — ZWEI STRUKTUREN NEBENEINANDER, EIN SPEICHER: `books` ist die
 * Bibliothek (eine Sammlung von Büchern — Werke, Zitate, Texte, Personen,
 * Themen), `knowledge` eine Baza wiedzy für Cogita (Arten, Wissen, Fragen,
 * Vorlagen, Wiederholungen, Abläufe). Sie verweist auf Bibliotheken und andere
 * Bazy wiedzy, auch in anderen Bereichen (`cogita/sources.ts`).
 *
 * 2026-10-23 — und `writing`: ein Skryptorium (Texte, Wygłoszenia, Projekte,
 * eigene Rodzaje tekstów); die Bibliothek hält seitdem nur Quellen.
 */
export type LibraryKind = 'books' | 'knowledge' | 'writing' | 'liturgy' | 'notes' | 'studio' | 'orbis';

/**
 * 2026-12-25 (package 5) — MY NOTES (`notes`): a collection only in a personal area, one per area, only for its person. Every entry
 * has the same readable kind word (`note`); the real kind lies inside the envelope. It is never listed with the others
 * (`loadLibraries` leaves it out, `notesRowOf` keeps it): only `openNotes()` (`libraryStore.ts`) opens it.
 */
export const NOTES_KIND = 'notes';
export const NOTE_ROW_KIND = 'note';
/**
 * 2026-12-25 — THE CANTORIUM (`studio`, 0160, documentation/CANTORIUM.md): recordings and everything done to them, one per area. Its rows
 * never reach the lists of the other parts (`shownLibraryRow` leaves them out); the Cantorium reads them with `studioRows()`.
 */
export const STUDIO_KIND = 'studio';
/**
 * 2026-12-29 — ORBIS (`orbis`, 0167, documentation/orbis/ARCHITECTURE.md): one collection is one layer, several per area. Like the studios its
 * rows reach no list of the other parts; Orbis reads them with `orbisRows()` (`orbis/store/`).
 */
export const ORBIS_KIND = 'orbis';
/** The kinds that are shown. A kind this browser does not know (a newer service) is not shown at all. */
const SHOWN_KINDS: ReadonlySet<string> = new Set(['books', 'knowledge', 'writing', 'liturgy']);
/** Rows from before 0110 carry no kind: they are libraries. */
export const shownLibraryRow = (row: { readonly kind?: string | null }): boolean => row.kind === undefined || row.kind === null || SHOWN_KINDS.has(row.kind);

export interface LibraryRow {
  readonly libraryId: string;
  readonly areaId: string;
  readonly epoch: number;
  readonly nameSealed: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly entries: number;
  readonly published: number;
  readonly writes: boolean;
  /** 0110 — Bibliothek (`books`) oder Baza wiedzy (`knowledge`). */
  readonly kind: LibraryKind;
  /** 2026-10-22 — ob jeder liest (der Bereich ist öffentlich); ein älterer Dienst schickt es nicht. */
  readonly areaPublic?: boolean;
  /** 0122 — wann die Umstellung auf die Regel des Bereichs durchgesehen wurde; `null`: noch nicht. */
  readonly areaRuleAt?: string | null;
}

/** The kinds a list shows (every kind but my notes). */
export type ShownKind = Exclude<LibraryKind, 'notes' | 'studio' | 'orbis'>;
/**
 * The kind of a listed row. Only rows that `loadLibraries` lets through come here (`shownLibraryRow`): a row without a kind is from
 * before 0110 and a library; my notes and kinds this browser does not know never reach a list (2026-12-25).
 */
export const libraryKindOf = (row: { readonly kind?: string | null }): ShownKind => (row.kind === 'knowledge' ? 'knowledge' : row.kind === 'writing' ? 'writing' : row.kind === 'liturgy' ? 'liturgy' : 'books');

export interface OpenLibrary extends LibraryRow {
  readonly name: string;
}

const nameAad = (libraryId: string) => aad('library', 'library', libraryId, Field.LibraryName, 1);
const entryAad = (entryId: string) => aad('library', 'entry', entryId, Field.LibraryEntry, 1);

/**
 * 2026-12-06 — EIN GELÖSCHTER BEHÄLTER IST FORT, AUCH IM TAB: wer ihn noch offen hatte (`libraryStore.ts` hängt sich hier an),
 * vergisst ihn — seine Einträge, Schlüssel und Kennungen gehen nicht mehr in Suche, Verweise und Importe ein. Nach dem Löschen
 * hier, nach jedem Auflisten für alles, was die Liste nicht mehr nennt (in einem anderen Tab oder Gerät gelöscht).
 */
const goneListeners: ((libraryId: string) => void)[] = [];
export function onLibraryGone(listener: (libraryId: string) => void): void { goneListeners.push(listener); }
function libraryGone(libraryId: string): void {
  openedNames.delete(libraryId);
  openedRows.delete(libraryId);
  openedKinds.delete(libraryId);
  for (const listener of goneListeners) listener(libraryId);
}
/**
 * Was die Liste des Kontos in einem Bereich, den sie nennt, nicht mehr nennt, ist fort (vorsichtig: ein Behälter eines
 * Bereichs, den die Liste gar nicht nennt — eine Seite, ein Platz —, bleibt unberührt).
 */
export function librariesListed(listed: readonly { readonly libraryId: string; readonly areaId: string }[], known: readonly { readonly libraryId: string; readonly areaId: string }[]): string[] {
  const ids = new Set(listed.map((r) => r.libraryId));
  const areas = new Set(listed.map((r) => r.areaId));
  const gone = known.filter((k) => areas.has(k.areaId) && !ids.has(k.libraryId)).map((k) => k.libraryId);
  for (const id of gone) libraryGone(id);
  return gone;
}
/** Wer Behälter offen hält, nennt sie hier (`libraryStore.ts`) — für `librariesListed`. */
let knownLibraries: () => readonly { readonly libraryId: string; readonly areaId: string }[] = () => [];
export function knownLibrariesFrom(fn: () => readonly { readonly libraryId: string; readonly areaId: string }[]): void { knownLibraries = fn; }

export const loadLibraries = async (from: From = 'service'): Promise<{ libraries: readonly LibraryRow[] }> => {
  const list = await callFrom<{ libraries: readonly LibraryRow[] }>(from, '/workspace/libraries');
  /* 2026-12-20 — nur was der Dienst JETZT sagt, sagt auch, was fort ist: eine Abschrift von gestern kennt den Behälter von heute nicht. */
  if (from === 'service' && !wasCopy('/workspace/libraries')) librariesListed(list.libraries, knownLibraries());
  /* 2026-12-25 — my notes stay out of every list (`notesRowOf`), and so does a kind this browser does not know. */
  notesRows.clear();
  for (const row of list.libraries) if (row.kind === NOTES_KIND) notesRows.set(row.areaId.toLowerCase(), row);
  studioRowsNow.length = 0;
  for (const row of list.libraries) if (row.kind === STUDIO_KIND) studioRowsNow.push(row);
  orbisRowsNow = list.libraries.filter((row) => row.kind === ORBIS_KIND);
  listedRows.clear();
  for (const row of list.libraries) listedRows.set(row.libraryId.toLowerCase(), row);
  return { ...list, libraries: list.libraries.filter(shownLibraryRow) };
};

/** 2026-12-25 — the notes collection of a personal area, as the last list named it (only its person ever gets it). */
const notesRows = new Map<string, LibraryRow>();
export const notesRowOf = (areaId: string): LibraryRow | undefined => notesRows.get(areaId.toLowerCase());
/** 2026-12-25 — the Cantoria (`studio`) this account may read, as the last list named them (one per area). */
const studioRowsNow: LibraryRow[] = [];
export const studioRows = (): readonly LibraryRow[] => studioRowsNow;
/** 2026-12-29 — the layers of Orbis this account may read, as the last list named them. */
let orbisRowsNow: readonly LibraryRow[] = [];
export const orbisRows = (): readonly LibraryRow[] => orbisRowsNow;
/** 2026-12-29 — every row of the last list, whatever its kind, opened in this tab or not (`orbis/store/openness.ts`: who reads it). */
const listedRows = new Map<string, LibraryRow>();
export const listedLibraryRow = (libraryId: string): LibraryRow | undefined => listedRows.get(libraryId.toLowerCase());
export const isNotesLibrary = (libraryId: string): boolean => [...notesRows.values()].some((r) => r.libraryId.toLowerCase() === libraryId.toLowerCase());

/** 0109 — die Namen, die dieser Tab schon geöffnet hat (für die Suche, Ctrl K); nur im Speicher. */
const openedNames = new Map<string, string>();
const openedKinds = new Map<string, LibraryKind>();
/** 2026-12-25 — the rows behind them: what this account may read, open in this tab or not (`pointsAt.ts` names what is not open). */
const openedRows = new Map<string, LibraryRow>();
export const openedLibraryRow = (libraryId: string): LibraryRow | undefined => openedRows.get(libraryId);
export const openedLibraryRows = (): readonly LibraryRow[] => [...openedRows.values()];
export const openedLibraryNames = (): ReadonlyMap<string, string> => openedNames;
/** 0110 — ob eine geöffnete Bibliothek eine Bibliothek ist oder eine Baza wiedzy (für die Wege der Suche). */
export const openedLibraryKind = (libraryId: string): LibraryKind | undefined => openedKinds.get(libraryId);
/** 2026-12-10 — ob dieses Konto in einer geöffneten Bibliothek schreibt (das Verzeichnis einer Welt legt nur ein Schreibender ab). */
const openedWrites = new Set<string>();
export const openedLibraryWrites = (libraryId: string): boolean => openedWrites.has(libraryId);

/**
 * 2026-10-23 — DREI TEILE, EIN SPEICHER: wo im Arbeitsbereich ein Behälter
 * steht. Die Bibliothek (Quellen) unter `library`, das Skryptorium (Texte)
 * unter `scriptorium`; eine Baza wiedzy hat ihre eigenen Wege in Nauka.
 */
type PartView = 'library' | 'scriptorium';
export const partOf = (row: { readonly kind?: string | null }): PartView => (libraryKindOf(row) === 'writing' ? 'scriptorium' : 'library');

/** Eine Adresse in einem Behälter, nach seiner Art (wie er geöffnet wurde) — Bibliothek oder Skryptorium. */
export const containerPath = (libraryId: string, ...trail: readonly string[]): string =>
  viewPath(openedLibraryKind(libraryId) === 'writing' ? 'scriptorium' : openedLibraryKind(libraryId) === STUDIO_KIND ? 'cantorium' : openedLibraryKind(libraryId) === ORBIS_KIND ? 'orbis' : 'library', libraryId, ...trail);
export const forgetLibraryNames = (): void => { openedNames.clear(); openedKinds.clear(); openedWrites.clear(); openedRows.clear(); notesRows.clear(); studioRowsNow.length = 0; orbisRowsNow = []; listedRows.clear(); };

export function openLibraries(ring: Ring, rows: readonly LibraryRow[]): Promise<OpenLibrary[]> {
  /* 2026-12-20 — nebeneinander (jeder Bereich kostete eine Frage, eine nach der anderen), und die Schlüssel zuerst aus der Abschrift. */
  return Promise.all(rows.map(async (row): Promise<OpenLibrary> => {
    let name = 'Biblioteka';
    try {
      const key = (await areaKeysFor(ring, row.areaId, [row.epoch])).get(row.epoch);
      if (key !== undefined) name = await openText(key, nameAad(row.libraryId), fromBase64Url(row.nameSealed));
    } catch {
      // Nicht lesbar — die Bibliothek steht trotzdem da, ohne Namen.
    }
    openedNames.set(row.libraryId, name);
    openedKinds.set(row.libraryId, row.kind === STUDIO_KIND || row.kind === ORBIS_KIND ? row.kind : libraryKindOf(row));
    openedRows.set(row.libraryId, row);
    if (row.writes) openedWrites.add(row.libraryId); else openedWrites.delete(row.libraryId);
    return { ...row, name };
  }));
}

/** The key what is written now is sealed with. */
export async function newest(ring: Ring, areaId: string): Promise<{ epoch: number; key: Uint8Array }> {
  const found = newestKey(await areaKeys(ring, areaId, true));
  if (found === null) throw new WorkspaceError(t('libraryData.store.noKey'));
  return found;
}

/** 2026-12-26 — the bare container, with an id that is given already: nothing is put into it (a world cut in two, `cogita/worlds/cut/run.ts`). */
export async function createLibraryAs(ring: Ring, areaId: string, libraryId: string, name: string, kind: LibraryKind): Promise<void> {
  const { epoch, key } = await newest(ring, areaId);
  await call('/workspace/libraries', {
    method: 'POST',
    body: JSON.stringify({ libraryId, areaId, epoch, kind, nameSealed: toBase64Url(await sealText(key, nameAad(libraryId), name)) })
  });
}

export async function createLibrary(ring: Ring, areaId: string, name: string, kind: LibraryKind = 'books'): Promise<string> {
  /* 2026-12-25 — my notes are made only by `createNotes` (own keys, no AI hook). */
  if (kind === 'notes') return createNotes(ring, areaId);
  const libraryId = newId();
  const fallback = kind === 'knowledge' ? 'Baza wiedzy' : kind === 'writing' ? 'Skryptorium' : kind === 'liturgy' ? 'Liturgia' : kind === STUDIO_KIND ? 'Cantorium' : kind === ORBIS_KIND ? 'Orbis' : 'Biblioteka';
  await createLibraryAs(ring, areaId, libraryId, name.trim() || fallback, kind);
  /*
    2026-11-22 (guide-good-world §1.3, I7) — eine neue Baza wiedzy beginnt mit den empfohlenen Stufen der Eroberung (2 Stufen: 75 %
    beliebig, 90 % mit einer Korrektur, Pfade ab Stufe 1) — gleich wo sie entsteht. Geht es nicht, bleibt sie ohne (wie bisher).
  */
  if (kind === 'knowledge') await import('../cogita/baseDefaults').then((m) => m.seedNewBase(ring, { libraryId, areaId })).catch(() => undefined);
  /* 2026-10-24 (0128) — folgt ein Link für AI diesem Bereich, bekommt er den neuen Behälter: seine Abschrift entsteht hier. */
  void import('../aiAccess/aiAccess').then((m) => m.aiCollectionAdded(ring, areaId, libraryId)).catch(() => undefined);
  return libraryId;
}

/**
 * 2026-12-25 (package 5) — MAKE MY NOTES in a personal area: only when the account has keys of its own (`core/ownKeys.ts`,
 * the same fact the service asks, `HasOwnKeysAsync`). Until People & Groups build them, both say no — and nothing is sent.
 * No AI hook and no seed: a notes collection is never in an AI copy.
 */
export async function createNotes(ring: Ring, areaId: string): Promise<string> {
  if (!hasOwnKeys(whoNow())) throw new WorkspaceError(t('libraryData.notes.noOwnKeys'));
  const libraryId = newId();
  const { epoch, key } = await newest(ring, areaId);
  await call('/workspace/libraries', {
    method: 'POST',
    body: JSON.stringify({ libraryId, areaId, epoch, kind: NOTES_KIND, nameSealed: toBase64Url(await sealText(key, nameAad(libraryId), t('libraryData.notes.name'))) })
  });
  return libraryId;
}

export async function renameLibrary(ring: Ring, library: Pick<LibraryRow, 'libraryId' | 'areaId'>, name: string): Promise<void> {
  const { epoch, key } = await newest(ring, library.areaId);
  await call(`/workspace/library/${encodeURIComponent(library.libraryId)}`, {
    method: 'POST',
    body: JSON.stringify({ epoch, nameSealed: toBase64Url(await sealText(key, nameAad(library.libraryId), name.trim() || 'Biblioteka')) })
  });
}

export const deleteLibrary = async (libraryId: string): Promise<{ deleted: boolean }> => {
  const done = await call<{ deleted: boolean }>(`/workspace/library/${encodeURIComponent(libraryId)}`, { method: 'DELETE' });
  libraryGone(libraryId);
  return done;
};

/* -- Einträge ------------------------------------------------------------------------------- */

export interface SealedEntry {
  readonly entryId: string;
  readonly kind: string;
  readonly epoch: number;
  readonly sealed: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly publishedAt: string | null;
  readonly publishedAs: PublishedAs | null;
  /** 2026-10-24 — eine schwere Art (Teil eines Quellentexts) ohne Hülle: sie kommt erst, wenn jemand liest (`ids`). */
  readonly heavy?: true;
}

/**
 * 2026-10-24 — WAS DER ABGLEICH FRAGT: `light=1` (schwere Arten nur als Zeile) und seit wann;
 * oder, mit `ids`, genau diese Einträge ganz (höchstens 50 — so holt der Leser einen Teil).
 * 2026-12-10 — `kinds`: nur Einträge dieser Arten (das versiegelte Verzeichnis einer Welt in Teilen, `cogita/worldIndex.ts`).
 */
const entriesQuery = (since: string | null, ids?: readonly string[], kinds?: readonly string[], after: string | null = null): string =>
  ids !== undefined
    ? `?ids=${encodeURIComponent(ids.join(','))}`
    : `?light=1${since === null ? '' : `&since=${encodeURIComponent(since)}`}${kinds === undefined || kinds.length === 0 ? '' : `&kinds=${encodeURIComponent(kinds.join(','))}`}&paged=1${after === null ? '' : `&after=${encodeURIComponent(after)}`}`;

/**
 * 2026-12-29 — A LARGE LIBRARY COMES IN PAGES (`Library.Pages.cs`): `paged=1`, then `after` with the `next` of the answer before. An older
 * service sends everything at once and no `next`. An entry changed between two pages comes twice: the later one counts, at its later
 * place. The time is that of the first page, so the next sync asks for everything that happened meanwhile.
 */
export async function readPages<R extends { readonly entries: readonly SealedEntry[]; readonly next?: string | null }>(page: (after: string | null) => Promise<R>): Promise<R> {
  const first = await page(null);
  let next = first.next ?? null;
  if (next === null) return first;
  const rows = new Map(first.entries.map((e) => [e.entryId, e]));
  while (next !== null) {
    const more = await page(next);
    for (const e of more.entries) { rows.delete(e.entryId); rows.set(e.entryId, e); }
    const then = more.next ?? null;
    if (then === next) throw new WorkspaceError(t('libraryData.store.loadFailed'));
    next = then;
  }
  return { ...first, next: null, entries: [...rows.values()] };
}

/**
 * Woher ein Speicher seine Hüllen holt — mit `ids` genau diese, ganz (beliebig viele: die Wege teilen sie auf, `pickEntries`);
 * mit `kinds` nur Einträge dieser Arten (ein älterer Dienst kennt das nicht und schickt alle — wer fragt, prüft es).
 */
export type EntrySource = (since: string | null, ids?: readonly string[], kinds?: readonly string[]) => Promise<{ now: string; entries: readonly SealedEntry[]; /** 0172 — the library keeps rights: every whole text in the answer is one this reader may have. */ keeps?: boolean | null }>;

/** Wie viele Kennungen eine Adresse trägt (`ids=`, die Grenze des Dienstes und der Adresse) und wie viele ein `…/entries/pick`. */
export const IDS_PER_GET = 50;
export const IDS_PER_PICK = 500;

/** 2026-12-10 — kennt der Dienst `…/entries/pick`? Ein älterer nicht: dann einmal gemerkt, und es geht in Stücken zu 50. */
let pickKnown: boolean | null = null;

type EntriesRead = { readonly now: string; readonly entries: readonly SealedEntry[]; readonly next?: string | null; readonly keeps?: boolean | null };

/**
 * 2026-12-10 — VIELE EINTRÄGE GANZ, NACH KENNUNG (eine Welt in Teilen): in Stücken zu `IDS_PER_PICK` über `POST …/pick`; bei
 * einem Dienst ohne diesen Weg (404 ohne Grund) in Stücken zu `IDS_PER_GET` über die Adresse. Die Antworten zusammen; `now`: die erste.
 */
export async function pickEntries(
  ids: readonly string[],
  viaPost: ((chunk: readonly string[]) => Promise<EntriesRead>) | null,
  viaGet: (chunk: readonly string[]) => Promise<EntriesRead>
): Promise<EntriesRead> {
  const out: SealedEntry[] = [];
  let now: string | null = null;
  let at = 0;
  while (at < ids.length) {
    const post = viaPost !== null && pickKnown !== false && ids.length - at > IDS_PER_GET;
    const chunk = ids.slice(at, at + (post ? IDS_PER_PICK : IDS_PER_GET));
    let got: EntriesRead;
    if (post) {
      try {
        got = await viaPost(chunk);
        pickKnown = true;
      } catch (e) {
        /* Nicht „kein Netz" und kein Nein mit Grund, und der Weg war noch nie da: ein älterer Dienst — in Stücken über die Adresse. */
        if (pickKnown === true || !(e instanceof WorkspaceError) || e.verdict !== null || e.detail !== null || e instanceof Unreachable) throw e;
        pickKnown = false;
        continue;
      }
    } else got = await viaGet(chunk);
    now ??= got.now;
    out.push(...got.entries);
    at += chunk.length;
  }
  return { now: now ?? new Date().toISOString(), entries: out };
}

/** Ein Weg mit `…/entries` und `…/entries/pick` unter `base`. */
const readEntries = (base: string, since: string | null, ids?: readonly string[], kinds?: readonly string[]): Promise<EntriesRead> =>
  ids !== undefined && ids.length > IDS_PER_GET
    ? pickEntries(ids, (chunk) => call(`${base}/pick`, { method: 'POST', body: JSON.stringify({ ids: chunk }) }, {}, readRowsText), (chunk) => call(`${base}${entriesQuery(null, chunk)}`))
    : readPages((after) => call(`${base}${entriesQuery(since, ids, kinds, after)}`, {}, {}, readRowsText));

/** Was in der Hülle steht. */
export interface EntryDoc {
  readonly v: 1;
  readonly id: string;
  readonly kind: string;
  readonly key?: string;
  readonly data: EntryData;
}

export const loadEntries = (libraryId: string, since: string | null, ids?: readonly string[], kinds?: readonly string[]): Promise<{ now: string; entries: readonly SealedEntry[] }> =>
  readEntries(`/workspace/library/${encodeURIComponent(libraryId)}/entries`, since, ids, kinds);

/** 0109 — dieselben Wege für einen Platz: seine Bibliothek (ihr Bereich, ihr versiegelter Name) und ihre Hüllen. */
/** `cited` (0171, R37): a place for learning reads only single entries of it, those a world cites (`citedRead.ts`). */
export const loadSeatLibrary = (token: string, libraryId: string): Promise<LibraryRow & { readonly cited?: boolean }> =>
  call(`/seat/${encodeURIComponent(token)}/library/${encodeURIComponent(libraryId)}`);

export const loadSeatEntries = (token: string, libraryId: string, since: string | null, ids?: readonly string[], kinds?: readonly string[]): Promise<{ now: string; entries: readonly SealedEntry[] }> =>
  readEntries(`/seat/${encodeURIComponent(token)}/library/${encodeURIComponent(libraryId)}/entries`, since, ids, kinds);

/** 0109 — den Namen mit einem Schlüssel öffnen, der nicht aus einem Bund kommt (ein Platz). */
export async function libraryNameWith(key: Uint8Array, row: Pick<LibraryRow, 'libraryId' | 'nameSealed'>): Promise<string> {
  try {
    return await openText(key, nameAad(row.libraryId), fromBase64Url(row.nameSealed));
  } catch {
    return 'Biblioteka';
  }
}

export async function sealEntry(key: Uint8Array, doc: EntryDoc): Promise<string> {
  return toBase64Url(await sealText(key, entryAad(doc.id), JSON.stringify(doc)));
}

/**
 * Eine Hülle öffnen — `null`, wenn der Schlüssel fehlt oder sie nicht zu ihrem Platz passt.
 * `notes` (2026-12-25): in my notes the row says `note` and the real kind is only inside the envelope.
 */
export async function openEntry(keys: ReadonlyMap<number, Uint8Array>, row: SealedEntry, notes = false): Promise<EntryDoc | null> {
  if (row.sealed === null) return null;
  const key = keys.get(row.epoch);
  if (key === undefined) return null;
  try {
    const doc = JSON.parse(await openText(key, entryAad(row.entryId), fromBase64Url(row.sealed))) as Partial<EntryDoc>;
    const kindFits = notes ? row.kind === NOTE_ROW_KIND && typeof doc.kind === 'string' && doc.kind !== '' : doc.kind === row.kind;
    if (doc.id !== row.entryId || !kindFits || typeof doc.data !== 'object' || doc.data === null) return null;
    return { v: 1, id: doc.id, kind: doc.kind as string, ...(typeof doc.key === 'string' && doc.key !== '' ? { key: doc.key } : {}), data: doc.data };
  } catch {
    return null;
  }
}

export const putEntry = (
  libraryId: string, entryId: string, body: { kind: string; epoch: number; sealed: string; version: number }
): Promise<{ entryId: string; version: number; updatedAt: string }> =>
  call<{ entryId: string; version: number; updatedAt: string }>(`/workspace/library/${encodeURIComponent(libraryId)}/entry/${encodeURIComponent(entryId)}`, {
    method: 'PUT', body: JSON.stringify(body)
  }).catch((e: unknown) => { throw fullRefusal(e); });

/** 2026-12-29 — how many entries a library holds, how many it may hold, and how many one save may carry (`Library.Room.cs`). */
export interface EntryRoom { readonly entries: number; readonly max: number; readonly maxItems: number }
export const loadRoom = (libraryId: string): Promise<EntryRoom> => call(`/workspace/library/${encodeURIComponent(libraryId)}/room`);

/** The library would hold too many entries: said in the language of the app, with the numbers of the service. */
function fullRefusal(e: unknown): unknown {
  if (!(e instanceof WorkspaceError) || e.verdict !== 'full') return rightsRefusal(e);
  const said = (e.detail ?? {}) as { now?: unknown; after?: unknown; max?: unknown };
  const n = (x: unknown): string => Number(x).toLocaleString(localeOf(appLang()));
  return new WorkspaceError(t('libraryData.store.entriesFull', { now: n(said.now), after: n(said.after), max: n(said.max) }), 'full', e.detail);
}

/**
 * 2026-12-29 — THE LAST CALL OF A SAVE. Everything goes in one transaction, so a refusal means that nothing was saved. Without an answer, or
 * with a failure of which the service does not say `nothingSaved`, nobody here can know: the error says so (`verdict` `unsure`)
 * instead of claiming that nothing happened.
 */
async function lastCall<R>(send: () => Promise<R>): Promise<R> {
  try { return await send(); } catch (e) {
    const said = e instanceof WorkspaceError ? (e.detail as { traceId?: unknown; nothingSaved?: unknown } | null) : null;
    const lost = e instanceof Unreachable || (typeof said?.traceId === 'string' && said.nothingSaved !== true);
    throw lost ? new WorkspaceError(t('libraryData.store.saveUnsure', { reason: (e as Error).message }), 'unsure', said) : fullRefusal(e);
  }
}

/**
 * 2026-11-03 — VIELE IN EINEM ZUG, ALLE ODER KEINER (ein Import): der Dienst schreibt sie in einer Transaktion, in
 * dieser Reihenfolge — oder keinen, und nennt dann jeden, der nicht ging (`WorkspaceError.detail.problems`).
 */
export interface PutEntryRow {
  readonly entryId: string;
  readonly kind: string;
  readonly epoch: number;
  readonly sealed: string;
  readonly version: number;
}

/** 0172 — how far one entry or file goes, told in the same save as the record of its rights (`rights/marks.ts`). Only to a service that knows it. */
export type PutReach = readonly MarkRow[];
const withReach = (reach: PutReach | undefined): { reach?: PutReach } => (reach === undefined || reach.length === 0 ? {} : { reach });

/**
 * 2026-11-22 (A4) — EIN STÜCK EINES GROSSEN ZAPIS: höchstens so viele Einträge (mit Löschungen) und so viele Zeichen
 * Hüllen. So bleibt jede Anfrage weit unter der Grenze des IIS (30 MB) — der Dienst legt die Stücke ab (0143) und
 * schreibt sie mit dem letzten Aufruf in EINER Transaktion.
 */
export const SAVE_PART_ITEMS = 2000;
export const SAVE_PART_CHARS = 16 * 1024 * 1024;

type PutRemove = { readonly entryId: string; readonly version: number };
type PutResult = { saved: number; entries: readonly { entryId: string; version: number; updatedAt: string }[]; removed?: readonly { entryId: string; version: number }[] };

/** 2026-11-22 — die Stücke eines Zapis: Einträge der Reihe nach (je Stück höchstens `items` und `chars`), dann die Löschungen. Rein. */
export function saveParts(
  entries: readonly PutEntryRow[], remove: readonly PutRemove[], items = SAVE_PART_ITEMS, chars = SAVE_PART_CHARS
): { entries: PutEntryRow[]; remove: PutRemove[] }[] {
  const parts: { entries: PutEntryRow[]; remove: PutRemove[]; chars: number }[] = [];
  let at: (typeof parts)[number] | undefined;
  const room = (size: number) => at !== undefined && at.entries.length + at.remove.length < items && (size === 0 || at.chars + size <= chars || at.entries.length === 0);
  for (const row of entries) {
    if (!room(row.sealed.length)) { at = { entries: [], remove: [], chars: 0 }; parts.push(at); }
    at!.entries.push(row);
    at!.chars += row.sealed.length;
  }
  for (const one of remove) {
    if (!room(0)) { at = { entries: [], remove: [], chars: 0 }; parts.push(at); }
    at!.remove.push(one);
  }
  return parts.map((p) => ({ entries: p.entries, remove: p.remove }));
}

/**
 * 2026-11-03 — `remove`: Einträge, die derselbe Zapis löscht (Kennung und der Stand, den der Browser sah).
 * 2026-11-22 (A4) — passt der Zapis nicht in ein Stück (mehr als `SAVE_PART_ITEMS` oder `SAVE_PART_CHARS`), geht er in
 * Stücken (`…/entries/save/stage`), und der letzte Aufruf (`"stage"`) schreibt alles in einer Transaktion: alle oder
 * keiner, wie aus einem Guss. `sent`: wie viele Stücke schon beim Dienst liegen.
 */
export async function putEntries(
  libraryId: string, entries: readonly PutEntryRow[], remove: readonly PutRemove[] = [], sent?: (done: number, total: number) => void, reach?: PutReach
): Promise<PutResult> {
  const base = `/workspace/library/${encodeURIComponent(libraryId)}/entries/save`;
  const parts = saveParts(entries, remove);
  if (parts.length <= 1) return lastCall(() => call(base, { method: 'POST', body: JSON.stringify({ entries, ...(remove.length === 0 ? {} : { remove }), ...withReach(reach) }) }));
  let token: string | undefined;
  for (const [part, one] of parts.entries()) {
    const done = await call<{ token: string }>(`${base}/stage`, { method: 'POST', body: JSON.stringify({ ...(token === undefined ? {} : { token }), part, entries: one.entries, ...(one.remove.length === 0 ? {} : { remove: one.remove }) }) });
    token = done.token;
    sent?.(part + 1, parts.length);
  }
  return lastCall(() => call(base, { method: 'POST', body: JSON.stringify({ stage: token, ...withReach(reach) }) }));
}

/** 2026-12-08 — der Teil einer Bibliothek in einem gemeinsamen Zapis (`putTogether`). */
export interface TogetherPut {
  readonly libraryId: string;
  readonly entries: readonly PutEntryRow[];
  readonly remove: readonly PutRemove[];
  readonly reach?: PutReach;
}

/**
 * 2026-12-08 — EIN ZAPIS ÜBER MEHRERE BIBLIOTHEKEN, EINE TRANSAKTION (`/workspace/library/save-together`): ein Werk im
 * Skryptorium und seine Baza wiedzy ändern sich zusammen oder gar nicht. Ein Teil, der nicht in eine Anfrage passt (oder
 * alle zusammen nicht), wird vorher in Stücken bei SEINER Bibliothek abgelegt (`…/entries/save/stage`) und im gemeinsamen
 * Aufruf nur mit seinem Zeichen genannt. Die Antwort: je Bibliothek, was geschrieben wurde, in der Reihenfolge der Teile.
 */
export async function putTogether(parts: readonly TogetherPut[], sent?: (done: number, total: number) => void): Promise<PutResult[]> {
  const body = await partsBody(parts, sent);
  const done = await lastCall(() => call<{ parts: (PutResult & { library: string })[] }>('/workspace/library/save-together', { method: 'POST', body: JSON.stringify({ parts: body }) }));
  const byLibrary = new Map(done.parts.map((r) => [r.library.toLowerCase(), r]));
  return parts.map((p) => byLibrary.get(p.libraryId.toLowerCase()) ?? { saved: 0, entries: [] });
}

/** 2026-12-26 — one entry that changes its library, as it lies there: its seal, id and version stay. */
export interface MoveRow { readonly entryId: string; readonly from: string; readonly to: string; readonly version: number }
/**
 * 2026-12-26 — MANY ENTRIES INTO ANOTHER LIBRARY AND WHAT CHANGES WITH IT, IN ONE TRANSACTION (`Library.MoveTogether.cs`): all or nothing. An
 * entry that moves and changes is named in the part of its new library, with the version it had.
 */
export async function moveTogether(moves: readonly MoveRow[], parts: readonly TogetherPut[], sent?: (done: number, total: number) => void): Promise<{ readonly moved: number; readonly at: string }> {
  const body = await partsBody(parts, sent);
  return call<{ readonly moved: number; readonly at: string }>('/workspace/library/move-together', { method: 'POST', body: JSON.stringify({ moves, parts: body }) }).catch((e: unknown): never => { throw rightsRefusal(e); });
}

/** The parts as one request takes them: what is too large lies there already, in pieces, and is named by its sign. */
async function partsBody(parts: readonly TogetherPut[], sent?: (done: number, total: number) => void): Promise<Record<string, unknown>[]> {
  const split = parts.map((p) => saveParts(p.entries, p.remove));
  const chars = (p: TogetherPut) => p.entries.reduce((n, r) => n + r.sealed.length, 0);
  const items = (p: TogetherPut) => p.entries.length + p.remove.length;
  /* Inline bleibt, was in EIN Stück passt — solange alles Inline zusammen noch in ein Stück passt; der Rest geht in Stücken. */
  const staged = new Set<number>();
  split.forEach((s, i) => { if (s.length > 1) staged.add(i); });
  const inlineFits = () => {
    const inline = parts.filter((_, i) => !staged.has(i));
    return inline.reduce((n, p) => n + chars(p), 0) <= SAVE_PART_CHARS && inline.reduce((n, p) => n + items(p), 0) <= SAVE_PART_ITEMS;
  };
  const bySize = parts.map((p, i) => ({ i, size: chars(p) })).sort((a, b) => b.size - a.size);
  for (const { i } of bySize) { if (inlineFits()) break; staged.add(i); }
  const totalPieces = [...staged].reduce((n, i) => n + Math.max(1, split[i]!.length), 0);
  let pieces = 0;
  const body: Record<string, unknown>[] = [];
  for (const [i, p] of parts.entries()) {
    if (!staged.has(i)) { body.push({ library: p.libraryId, entries: p.entries, ...(p.remove.length === 0 ? {} : { remove: p.remove }), ...withReach(p.reach) }); continue; }
    let token: string | undefined;
    for (const [part, one] of split[i]!.entries()) {
      const done = await call<{ token: string }>(`/workspace/library/${encodeURIComponent(p.libraryId)}/entries/save/stage`, {
        method: 'POST', body: JSON.stringify({ ...(token === undefined ? {} : { token }), part, entries: one.entries, ...(one.remove.length === 0 ? {} : { remove: one.remove }) })
      });
      token = done.token;
      pieces += 1;
      sent?.(pieces, totalPieces);
    }
    body.push({ library: p.libraryId, stage: token, ...withReach(p.reach) });
  }
  return body;
}

export const removeEntry = (libraryId: string, entryId: string): Promise<{ deleted: boolean }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/entry/${encodeURIComponent(entryId)}`, { method: 'DELETE' });

/** 2026-10-23 — viele auf einmal (höchstens 500 je Aufruf): ausdrücklich gewählt und bestätigt. */
export const removeEntries = (libraryId: string, ids: readonly string[]): Promise<{ deleted: number }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/entries/remove`, { method: 'POST', body: JSON.stringify({ ids }) });

/**
 * 2026-12-25 (package 5) — FORGET: the entries go with all versions and their named files; the import logs in `rewrite` are written
 * again without keeping a version (each at the version this browser saw, else 409 and nothing changes). Works for every collection.
 */
export const forgetEntries = (
  libraryId: string, body: { entries: readonly string[]; files: readonly string[]; rewrite: readonly PutEntryRow[] }
): Promise<{ forgotten: number; files: number; rewritten: number }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/forget`, { method: 'POST', body: JSON.stringify(body) });

/** 2026-10-22 — einen Eintrag in die Bibliothek eines anderen Bereichs tragen: dieselbe Kennung, neu versiegelt. `again` (0172): the words are the same. */
export const moveEntry = (
  libraryId: string, entryId: string, body: { toLibrary: string; kind: string; epoch: number; sealed: string; version: number; again?: true }
): Promise<{ entryId: string; libraryId: string; version: number; updatedAt: string }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/entry/${encodeURIComponent(entryId)}/move`, {
    method: 'POST', body: JSON.stringify(body)
  });

/** 0122 — die Umstellung dieser Bibliothek ist durchgesehen; erst dann liest ein öffentlicher Bereich sie offen. */
export const settleLibrary = (libraryId: string): Promise<{ areaRuleAt: string }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/area-rule`, { method: 'POST' });

/** 2026-10-22 (Schritt 8) — alte offene Fassungen zurückziehen; hinaus geht nichts mehr (der Dienst nimmt nur das an). */
export const withdrawEntries = (libraryId: string, ids: readonly string[]): Promise<{ unpublished: number; at: string }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/publish`, {
    method: 'POST', body: JSON.stringify({ publish: [], unpublish: ids })
  });

/* -- Öffentlich ------------------------------------------------------------------------------ */

/** 2026-10-22 — eine Bibliothek eines öffentlichen Bereichs, ohne Konto: alle Hüllen. */
export interface OpenRead {
  readonly now: string;
  readonly libraryId: string;
  readonly areaId: string;
  readonly nameSealed: string;
  readonly nameEpoch: number;
  readonly entries: readonly SealedEntry[];
  readonly next?: string | null;
  /** 0162 — the files of singers who agreed to be heard by everyone; an older service does not say it (then none are shown). */
  readonly voices?: readonly string[] | null;
  /** 0172 — it keeps rights. */
  readonly keeps?: boolean | null;
}

/** Eine öffentliche Bibliothek lesen — viele Kennungen in Stücken zu 50 (der öffentliche Weg kennt kein `pick`). */
export async function loadOpen(libraryId: string, since: string | null, ids?: readonly string[], kinds?: readonly string[]): Promise<OpenRead> {
  const path = (q: string) => `/library/${encodeURIComponent(libraryId)}/open${q}`;
  if (ids === undefined || ids.length <= IDS_PER_GET) return readPages((after) => call<OpenRead>(path(entriesQuery(since, ids, kinds, after)), {}, {}, readRowsText));
  let head: OpenRead | null = null;
  const got = await pickEntries(ids, null, async (chunk) => { const r = await call<OpenRead>(path(entriesQuery(null, chunk))); head ??= r; return r; });
  const first = head as OpenRead | null;
  return { libraryId, areaId: first?.areaId ?? '', nameSealed: first?.nameSealed ?? '', nameEpoch: first?.nameEpoch ?? 0, now: got.now, entries: got.entries, voices: first?.voices ?? null };
}

/** Wo diese Einträge liegen — nur die, die dieser Browser lesen darf; die anderen fehlen in der Antwort. */
export const libraryWhere = (ids: readonly string[]): Promise<{ found: readonly { entryId: string; libraryId: string }[] }> =>
  call(`/library/where?ids=${encodeURIComponent(ids.join(','))}`);

/** Der offengelegte Schlüssel einer bestimmten Epoche (`/area/{id}/key?epoch=`). */
export const loadPublicKeyAt = (areaId: string, epoch: number): Promise<{ areaId: string; epoch: number; key: string }> =>
  call(`/area/${encodeURIComponent(areaId)}/key?epoch=${epoch}`);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string): boolean => UUID.test(value);

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  forgetLibraryNames(); /* notesRows, studioRowsNow, orbisRowsNow, listedRows, openedNames, openedKinds, openedRows, openedWrites */
});
