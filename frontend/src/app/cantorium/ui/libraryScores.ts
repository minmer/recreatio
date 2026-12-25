/**
 * 2026-12-25 — SCORES FROM THE LIBRARY FOR A SESSION (documentation/CANTORIUM.md "Data model" — score sources; order §7): the MusicXML
 * files of Library `score` works (`work` entries with `workType: 'score'`, their `files` items `{ id, label, file, version, current }`,
 * `library/scoreVersions.ts`), from every Library collection this account can read — the studio's own area first. A session keeps
 * `library: { libraryId, entryId, fileId, version }` (`fileId` = the id of the `files` item, as in `?nuty=…~<item>`) and the SHA-256
 * of the bytes it recorded against; `scoreIsCurrent` says whether the work's current MusicXML is still that item
 * (`store/refs.ts` `onCurrentScore`). Browser glue (the service, sealed stores) around the pure `scoreFilesOf`.
 */

import type { Ring } from '../../core/keys';
import type { MediaRef } from '../../cogita/schema';
import { libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../../library/library';
import { itemsOf, str, type EntryData } from '../../library/libraryKinds';
import { storeOf, type Entry, type LibraryStore } from '../../library/libraryStore';
import type { ScoreSource } from '../store/model';
import { onCurrentScore } from '../store/refs';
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
  const marked = items.find((x) => x.item.current === true);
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

/** The `ScoreSource` link of a chosen Library file (the sealed copy is made by `attachScore`). Pure. */
export const libraryLink = (choice: ScoreFileChoice): NonNullable<ScoreSource['library']> =>
  ({ libraryId: choice.libraryId, entryId: choice.entryId, fileId: choice.itemId, ...(choice.version === undefined ? {} : { version: choice.version }) });

/**
 * Is the session's Library score still the work's current version? Null when the session's score is not from the Library or the
 * work cannot be read here; otherwise the current file (when there is one) and the answer.
 */
export async function scoreIsCurrent(ring: Ring, source: ScoreSource): Promise<{ readonly current: ScoreFileChoice | null; readonly same: boolean } | null> {
  const link = source.library;
  if (link === undefined) return null;
  const library = (await libraries(ring)).find((l) => l.libraryId.toLowerCase() === link.libraryId.toLowerCase());
  if (library === undefined) return null;
  const store = await openStore(ring, library);
  const entry = store.get(link.entryId);
  if (entry === undefined) return null;
  const current = scoreFilesOf(library, entry).find((f) => f.current) ?? null;
  if (current === null) return { current: null, same: true };
  const same = onCurrentScore(
    { libraryId: link.libraryId, session: '', title: '', tracks: 0, takes: 0, fileId: link.fileId, sha256: source.sha256, published: [], updatedAt: '' },
    { fileId: current.itemId }
  ) && (link.version === undefined || current.version === undefined || link.version === current.version);
  return { current, same };
}
