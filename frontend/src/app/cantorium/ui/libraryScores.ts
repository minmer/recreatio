/**
 * 2026-12-25 — SCORES FROM THE LIBRARY FOR A SESSION (documentation/CANTORIUM.md "Data model" — score sources; order §7): the MusicXML
 * files of Library `score` works (`work` entries with `workType: 'score'`, their `files` items `{ id, label, file, version, current }`,
 * `library/scoreVersions.ts`), from every Library collection this account can read — the studio's own area first. A session names the
 * work, the item and its version (`library: { libraryId, entryId, fileId, version }`) and the SHA-256 of the bytes it recorded against.
 * 2026-12-27 — Sheet music of the base (`isBaseFor`) is used where it stands, without a copy (`chooseScore`, `store/score.ts`);
 * `scoreNews` compares bytes: is there a newer version, and does a copy of this session stand in the base too. Browser glue.
 */

import type { Ring } from '../../core/keys';
import type { MediaRef } from '../../cogita/schema';
import { setsOfStores } from '../../library/circles';
import { libraryKindOf, loadLibraries, openedLibraryRow, openedLibraryRows, openLibraries, type OpenLibrary } from '../../library/library';
import { itemsOf, str, type EntryData } from '../../library/libraryKinds';
import { loadedStores, storeOf, type Entry, type LibraryStore } from '../../library/libraryStore';
import type { ScoreSource, SessionDoc } from '../store/model';
import { attachScore, sha256Hex, standsElsewhere } from '../store/score';
import type { OpenStudio } from '../store/studio';
import { isScoreName } from './sessionDraft';

/** One MusicXML file of a Library score work. */
export interface ScoreFileChoice {
  readonly libraryId: string;
  readonly libraryName: string;
  readonly areaId: string;
  readonly entryId: string;
  /** The work's title. */
  readonly title: string;
  /** The `files` item's id, label and version. */
  readonly itemId: string;
  readonly label: string;
  readonly version?: string;
  /** The work marks it as its current version (or it is the only / last MusicXML file). */
  readonly current: boolean;
  readonly ref: MediaRef;
  readonly fileName: string;
}

const refOf = (v: unknown): MediaRef | null =>
  typeof v === 'object' && v !== null && typeof (v as { file?: unknown }).file === 'string' && (v as { file: string }).file !== '' ? v as MediaRef : null;

/** The MusicXML files of one score work, the current one marked. Pure. */
function scoreFilesOf(library: Pick<OpenLibrary, 'libraryId' | 'name' | 'areaId'>, entry: Pick<Entry, 'id' | 'kind' | 'data'>): ScoreFileChoice[] {
  const data: EntryData = entry.data;
  if (entry.kind !== 'work' || str(data, 'workType') !== 'score') return [];
  const items = itemsOf(data, 'files').map((item, i) => ({ item, i, ref: refOf(item.file) }))
    .filter((x): x is { item: Record<string, unknown>; i: number; ref: MediaRef } => x.ref !== null && isScoreName(x.ref.name ?? ''));
  if (items.length === 0) return [];
  const marked = items.find((x) => x.item.current === true || x.item.current === 'yes');
  const currentIndex = (marked ?? items[items.length - 1]!).i;
  const title = str(data, 'title').trim();
  return items.map(({ item, i, ref }) => {
    const version = str(item, 'version').trim();
    return {
      libraryId: library.libraryId, libraryName: library.name, areaId: library.areaId, entryId: entry.id, title,
      itemId: typeof item.id === 'string' && item.id !== '' ? item.id : `f${i + 1}`, label: str(item, 'label').trim(),
      ...(version === '' ? {} : { version }), current: i === currentIndex, ref, fileName: ref.name ?? 'score.musicxml'
    };
  });
}

/** The Library collections this account reads (opened, names unsealed); those of `areaId` first. */
async function libraries(ring: Ring, areaId?: string): Promise<OpenLibrary[]> {
  const listed = await loadLibraries();
  const opened = await openLibraries(ring, listed.libraries.filter((r) => libraryKindOf(r) === 'books'));
  const here = (l: OpenLibrary) => (areaId !== undefined && l.areaId.toLowerCase() === areaId.toLowerCase() ? 0 : 1);
  return opened.sort((a, b) => here(a) - here(b) || a.name.localeCompare(b.name));
}

async function openStore(ring: Ring, library: OpenLibrary): Promise<LibraryStore> {
  const store = storeOf(ring, library);
  await store.sync();
  return store;
}

/** Every MusicXML file of every score work in the Libraries I can read (the studio's area first). */
export async function libraryScoreFiles(ring: Ring, areaId?: string): Promise<ScoreFileChoice[]> {
  const out: ScoreFileChoice[] = [];
  for (const library of await libraries(ring, areaId)) {
    const store = await openStore(ring, library).catch(() => null);
    if (store === null) continue;
    for (const entry of store.ofKind('work')) out.push(...scoreFilesOf(library, entry));
  }
  return out;
}

/** The file a `?nuty=<library>~<entry>~<item>` names, or null when it is not readable here. */
export async function findScoreFile(ring: Ring, nuty: { readonly libraryId: string; readonly entryId: string; readonly itemId: string }): Promise<ScoreFileChoice | null> {
  const library = (await libraries(ring)).find((l) => l.libraryId.toLowerCase() === nuty.libraryId.toLowerCase());
  if (library === undefined) return null;
  const store = await openStore(ring, library);
  const entry = store.get(nuty.entryId);
  if (entry === undefined) return null;
  return scoreFilesOf(library, entry).find((f) => f.itemId === nuty.itemId) ?? null;
}

/** The chosen file's bytes, as a File named like it. */
export async function scoreFileOf(ring: Ring, choice: ScoreFileChoice): Promise<File> {
  const library = (await libraries(ring)).find((l) => l.libraryId === choice.libraryId);
  if (library === undefined) throw new Error('score.notMusicXml');
  const blob = await (await openStore(ring, library)).fileBlob(choice.ref);
  if (blob === null) throw new Error('score.notMusicXml');
  return new File([blob], choice.fileName, { type: blob.type || 'application/vnd.recordare.musicxml+xml' });
}

/** The `ScoreSource` link of a chosen Library file. Pure. */
export const libraryLink = (choice: ScoreFileChoice): NonNullable<ScoreSource['library']> =>
  ({ libraryId: choice.libraryId, entryId: choice.entryId, fileId: choice.itemId, ...(choice.version === undefined ? {} : { version: choice.version }) });

/** Everybody in the studio can read this Library: it is of the same area, public, or a circle the area's own collections belong to. */
export function isBaseFor(library: { readonly libraryId: string; readonly areaId: string; readonly areaPublic?: boolean }, studioArea: string): boolean {
  const area = studioArea.toLowerCase();
  if (library.areaId.toLowerCase() === area || library.areaPublic === true) return true;
  const sets = setsOfStores(loadedStores());
  return openedLibraryRows().some((r) => r.areaId.toLowerCase() === area && sets.wider(library.libraryId, r.libraryId));
}

/** THE CHOSEN SHEET MUSIC FOR A SESSION: used where it stands when it is of the base, else a sealed copy of the session's own. */
export function chooseScore(studio: OpenStudio, sessionId: string, file: File, choice: ScoreFileChoice): Promise<SessionDoc> {
  const row = openedLibraryRow(choice.libraryId);
  return attachScore(studio.store, sessionId, file, { from: 'library', library: libraryLink(choice) }, row !== undefined && isBaseFor(row, studio.library.areaId) ? { ...choice.ref, library: choice.libraryId } : undefined);
}

export interface ScoreNews {
  /** The work's current file is another one than the session's. */
  readonly newer: ScoreFileChoice | null;
  /** The session holds a copy of a file that stands in the base with the same bytes: it can be used there. */
  readonly there: ScoreFileChoice | null;
}

/** What the Library says about a session's sheet music now; `null`: it does not come from a Library, or the work cannot be read here. */
export async function scoreNews(ring: Ring, studio: OpenStudio, source: ScoreSource): Promise<ScoreNews | null> {
  const link = source.library;
  if (link === undefined) return null;
  /* The work keeps its id when it moves to another circle. */
  const all = await libraries(ring), library = all.find((l) => l.libraryId.toLowerCase() === link.libraryId.toLowerCase());
  const store = library === undefined ? null : await openStore(ring, library), entry = store?.own(link.entryId);
  const moved = entry !== undefined ? undefined : loadedStores().find((s) => s.own(link.entryId) !== undefined);
  const home = moved === undefined ? library : all.find((l) => l.libraryId === moved.libraryId), work = entry ?? moved?.own(link.entryId);
  if (home === undefined || work === undefined) return null;
  const files = scoreFilesOf(home, work), from = moved ?? store!;
  const same = async (c: ScoreFileChoice): Promise<boolean | null> => {
    if (c.ref.file === source.file.file) return true;
    const blob = await from.fileBlob(c.ref);
    return blob === null ? null : await sha256Hex(await blob.arrayBuffer()) === source.sha256;
  };
  const current = files.find((f) => f.current) ?? null, mine = files.find((f) => f.itemId === link.fileId);
  const now = current === null ? true : await same(current);
  const copy = !standsElsewhere(source, studio.store.libraryId) && isBaseFor(home, studio.library.areaId);
  const there = !copy ? null : now === true ? current : mine !== undefined && await same(mine) === true ? mine : null;
  return { newer: now === false ? current : null, there };
}
