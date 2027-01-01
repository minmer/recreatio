/**
 * COGITA — DATEIEN DER BIBLIOTHEK (COGITA.md §8, [G10, F31]): Erzählton,
 * Bilder, Filme, Dokumente.
 *
 * Versiegelt im Browser unter dem jüngsten Schlüssel des Bereichs — wie jeder
 * Eintrag —, beim Dienst nur als Hülle mit Grösse. Ein Eintrag zeigt auf eine
 * Datei mit `{file, type, name, mime}` (Feldtyp `media`).
 *
 * 2026-10-22 (Schritt 8) — keine offenen Kopien mehr: ein Besucher ohne Konto
 * holt die Hülle einer öffentlichen Baza (`/library/{id}/file/{fileId}/sealed`)
 * und öffnet sie mit dem offengelegten Schlüssel ihres Bereichs — dieselbe
 * Regel wie für ihre Einträge. Alte Kopien zieht „Kto czyta → Wycofaj stare kopie" zurück (`oldCopies.ts`).
 */

import { forgetOnLeaving } from '../core/leaving';
import { aad, Field, open, seal } from '../core/crypto';
import { newId } from '../core/ids';
import { dropFile, keepFile, keptFile, pinFile } from '../core/keptFiles';
import { heldProofs } from '../links/linkAccess';
import { API, call, LINKS_HEADER, Unreachable, WorkspaceError } from '../core/session';
import type { MediaRef, MediaType } from './schema';
import { WHOLE_MAX } from './media/fileLimit';
import { appLang, localeOf, t } from '../core/i18n';
import { rightsRefusal } from '../library/rights/refusal';

/* 2026-12-23 — die Grenze einer Hülle steht an EINER Stelle (`media/fileLimit.ts`); längere Medien gehen in Stücken (`LibraryStore.upload`). */
const MAX = WHOLE_MAX;

const fileAad = (fileId: string) => aad('library', 'file', fileId, Field.LibraryFile, 1);

const mediaTypeOf = (mime: string): MediaType =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'document';

interface FileRow {
  readonly fileId: string;
  readonly epoch: number;
  readonly size: number;
  readonly createdAt: string;
  readonly publicSize: number | null;
  readonly publicType: string | null;
  readonly publicAt: string | null;
}

export const loadFiles = (libraryId: string): Promise<{ files: readonly FileRow[]; total: number; quota: number }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/files`);

const GB = 1024 * 1024 * 1024;

/** 2026-12-23 — Bytes in GB, in der Sprache der App („3,2"). */
export const gbText = (bytes: number): string =>
  (bytes / GB).toLocaleString(localeOf(appLang()), { maximumFractionDigits: 1, minimumFractionDigits: bytes > 0 && bytes < GB ? 1 : 0 });

/**
 * 2026-12-23 — EIN NEIN DES DIENSTES WEGEN PLATZ in der Sprache der App (`Library.Quota.cs`): die Bibliothek ist voll — mit ihrer
 * wirklichen Grenze —, oder der Datenträger des Dienstes. Alles andere bleibt, wie es kam.
 */
export function spaceRefusal(error: unknown): unknown {
  const said = error instanceof WorkspaceError ? error.detail as { code?: unknown; quota?: unknown; used?: unknown } | null : null;
  if (said?.code === 'libraryFull') {
    const quota = typeof said.quota === 'number' ? said.quota : 0;
    const used = typeof said.used === 'number' ? said.used : 0;
    return new WorkspaceError(t('cogitaData.files.libraryFull', { quota: gbText(quota), used: gbText(used) }), null, said);
  }
  if (said?.code === 'diskFull') return new WorkspaceError(t('cogitaData.files.diskFull'), null, said);
  return rightsRefusal(error);
}

/** Eine Datei versiegeln und hinauf — gibt den Verweis zurück, der in ein Feld gehört. */
export async function uploadFile(libraryId: string, newest: { epoch: number; key: Uint8Array }, file: File, reach?: number): Promise<MediaRef> {
  if (file.size > MAX - 64) throw new WorkspaceError(t('cogitaData.files.tooBig', { mb: 50 }));
  const fileId = newId();
  await putFileBytes(libraryId, newest, fileId, new Uint8Array(await file.arrayBuffer()), reach);
  const mime = file.type || 'application/octet-stream';
  /* 0110 — der Verweis weiss, wo die Datei liegt: eine Baza wiedzy, die diesen Eintrag wiederverwendet, holt sie von dort. */
  return { file: fileId, type: mediaTypeOf(mime), name: file.name.slice(0, 200), mime, library: libraryId };
}

/** 0172 — `reach`: how far the file goes, in a library that keeps rights (`library/rights/marks.ts`). */
/** Bytes under an id that is given already: sealed and sent. Back: the size as stored. (2026-12-29 — taken out of `uploadFile`, for the content files of Orbis.) */
export async function putFileBytes(libraryId: string, newest: { epoch: number; key: Uint8Array }, fileId: string, bytes: Uint8Array, reach?: number): Promise<number> {
  if (bytes.length > MAX - 64) throw new WorkspaceError(t('cogitaData.files.tooBig', { mb: 50 }));
  const sealed = await seal(newest.key, fileAad(fileId), bytes);
  /*
   * 2026-12-23 — up to three times when the service did not answer (as the pieces of a long medium, `mediaStore.ts`). The same
   * id each time: when the first one did arrive, the service says „already there" (409) — then it is there.
   */
  for (let attempt = 1; ; attempt++) {
    try {
      await call(`/workspace/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}?epoch=${newest.epoch}${reach === undefined ? '' : `&reach=${reach}`}`, {
        method: 'PUT', body: new Blob([sealed as BlobPart])
      }, { 'Content-Type': 'application/octet-stream' });
      return sealed.length;
    } catch (e) {
      if (attempt > 1 && (e as { status?: unknown }).status === 409) return sealed.length;
      if (attempt >= 3 || !(e instanceof Unreachable)) throw spaceRefusal(e);
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

/** The sealed bytes of a file, opened with this key — `null`: not its key, or not this file. */
export const openFileBytes = (key: Uint8Array, fileId: string, sealed: Uint8Array): Promise<Uint8Array | null> => open(key, fileAad(fileId), sealed).catch(() => null);

export const removeFile = (libraryId: string, fileId: string): Promise<{ deleted: boolean }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}`, { method: 'DELETE' });

/** Die versiegelten Bytes vom Dienst — ein anderer Status als ok: seine Zahl; kein Netz: es wirft. */
export async function fetchSealed(libraryId: string, fileId: string, seat?: string): Promise<{ readonly bytes: Uint8Array; readonly epoch: number | null } | number> {
  const path = seat === undefined
    ? `/workspace/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}`
    : `/seat/${encodeURIComponent(seat)}/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}`;
  const links = seat === undefined ? await heldProofs().catch(() => [] as string[]) : [];
  let response = await fetch(`${API}${path}`, { credentials: 'include', headers: links.length > 0 ? { [LINKS_HEADER]: links.join(',') } : {} });
  /* 2026-10-22 (Schritt 8) — ohne Zugang als Mitglied: die Hülle einer öffentlichen Bibliothek (geöffnet mit dem offengelegten Schlüssel). */
  if (!response.ok && seat === undefined) {
    response = await fetch(`${API}/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}/sealed`);
  }
  if (!response.ok) return response.status;
  /*
    2026-10-17 — `X-Epoch` sieht der Browser über Herkünfte hinweg (recreatio.pl
    → api.recreatio.pl) nur, wenn der Dienst die Kopfzeile freigibt
    (Program.cs, `WithExposedHeaders`). Ein Dienst ohne die Freigabe liefert
    `null`: dann die gehaltenen Schlüssel der Reihe nach, der jüngste zuerst.
  */
  const header = response.headers.get('X-Epoch');
  return { bytes: new Uint8Array(await response.arrayBuffer()), epoch: header === null ? null : Number(header) };
}

/**
 * 2026-12-20 — EINE DATEI AUF DIESEM GERÄT BEHALTEN (`worldOffline.ts`), versiegelt, ohne sie zu öffnen. Eine Datei ändert sich unter
 * ihrer Kennung nie: was schon hier liegt, wird nur angeheftet. Zurück ihre Grösse; `missing`: der Dienst hat sie nicht (mehr);
 * `full`: hier ist kein Platz. Kein Netz: es wirft.
 */
export async function keepSealedFile(libraryId: string, fileId: string, pin: string): Promise<number | 'missing' | 'full'> {
  const had = await pinFile(fileId, pin);
  if (had !== null) return had;
  const got = await fetchSealed(libraryId, fileId);
  if (typeof got === 'number') return 'missing';
  return await keepFile(fileId, got.bytes, got.epoch, pin) ? got.bytes.length : 'full';
}

const opened = new Map<string, Promise<string | null>>();
/** 2026-12-20 — was schon offen ist, ohne zu warten: ein vorab geholtes Bild steht im selben Augenblick da wie sein Text. */
const ready = new Map<string, string>();
export const fileReady = (libraryId: string, ref: MediaRef): string | undefined => ready.get(`${libraryId}:${ref.file}`);

/** Die Epochen, deren Schlüssel dieser Browser hält — ab der ersten, bis eine fehlt; die jüngste zuerst. */
async function heldEpochs(keyOf: (epoch: number) => Promise<Uint8Array | undefined>): Promise<number[]> {
  const out: number[] = [];
  for (let epoch = 1; epoch <= 32 && (await keyOf(epoch)) !== undefined; epoch += 1) out.push(epoch);
  return out.reverse();
}

/** Die versiegelten Bytes mit dem Schlüssel ihrer Epoche (unbekannt: jeder gehaltene, der jüngste zuerst) — `null`: keiner passt. */
async function openedWith(sealed: Uint8Array, epoch: number | null, ref: MediaRef, keyOf: (epoch: number) => Promise<Uint8Array | undefined>): Promise<string | null> {
  for (const one of epoch !== null ? [epoch] : await heldEpochs(keyOf)) {
    const key = await keyOf(one);
    if (key === undefined) continue;
    const plain = await open(key, fileAad(ref.file), sealed).catch(() => null);
    if (plain !== null) return URL.createObjectURL(new Blob([plain as BlobPart], { type: ref.mime ?? '' }));
  }
  return null;
}

/**
 * Eine Datei öffnen — als `blob:`-Adresse für `<img>`, `<audio>`, `<video>`.
 * `keyOf`: der Schlüssel einer Epoche des Bereichs (Konto, Link oder Platz).
 * `seat`: über einen Platz holen. Einmal je Tab und Datei.
 * 2026-12-25 — every recording of a Library is in pieces now: such a reference plays through the service worker
 * (`media/mediaStore.ts` `piecedSource`), wherever it is shown.
 */
export function fileUrl(libraryId: string, ref: MediaRef, keyOf: (epoch: number) => Promise<Uint8Array | undefined>, seat?: string): Promise<string | null> {
  if ((ref as { pieced?: unknown }).pieced === true) {
    return import('./media/mediaStore').then((m) => m.piecedSource(libraryId, ref, keyOf, seat)).then((s) => s?.url ?? null, () => null);
  }
  const slot = `${libraryId}:${ref.file}`;
  let found = opened.get(slot);
  if (found === undefined) {
    found = (async () => {
      /* 2026-12-20 — was dieses Gerät schon hat, versiegelt wie beim Dienst: gleich, und auch ohne Netz (`core/keptFiles.ts`). */
      const had = seat === undefined ? await keptFile(ref.file).catch(() => null) : null;
      if (had !== null) {
        const url = await openedWith(had.bytes, had.epoch, ref, keyOf);
        if (url !== null) return url;
        await dropFile(ref.file).catch(() => undefined);
      }
      const got = await fetchSealed(libraryId, ref.file, seat);
      if (typeof got === 'number') return null;
      const url = await openedWith(got.bytes, got.epoch, ref, keyOf);
      if (url !== null && seat === undefined) void keepFile(ref.file, got.bytes, got.epoch).catch(() => undefined);
      return url;
    })().catch(() => null);
    opened.set(slot, found);
    found.then((url) => { if (url === null) opened.delete(slot); else ready.set(slot, url); }, () => opened.delete(slot));
  }
  return found;
}

/** Eine alte offene Kopie zurückziehen (neue gibt es seit Schritt 8 nicht mehr — gelesen wird die Hülle). */
export const unpublishFile = (libraryId: string, fileId: string): Promise<{ unpublished: boolean }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}/public`, { method: 'DELETE' });

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  for (const url of ready.values()) URL.revokeObjectURL(url); ready.clear(); opened.clear();
});
