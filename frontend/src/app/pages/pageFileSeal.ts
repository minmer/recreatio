/**
 * 0155 — DIE DATEIEN EINER VERSIEGELTEN SEITE, die Browserseite.
 *
 * Bilder, Filme, Klänge und Dokumente einer versiegelten Seite liegen beim
 * Dienst nur versiegelt. Jede Datei hat ihren eigenen Zufallsschlüssel:
 *
 * <code>
 *   Datei   AES-GCM( Dateischlüssel, Etikett page_file_body:<id> , Bytes )      → <id>.sealed beim Dienst
 *   Hülle   rcs1.<Fassung>.… unter dem Seitenschlüssel, Etikett page_file:<id>  → page_image.sealed_meta
 *           { k: Dateischlüssel, n: Name, t: Art, s: Grösse }
 * </code>
 *
 * Ein neuer Seitenschlüssel verpackt nur die Hüllen neu, nie die Dateien.
 * Ausgeliefert wird die versiegelte Datei denen, für die die Seite aufgeht
 * (`fileKeys.ts`); geöffnet liegt sie in diesem Tab als `blob:`
 * (`openedFiles.ts`), und die Seite zeigt sie wie zuvor.
 *
 * <b>Eine Seite, die schon versiegelt war, als ihre Dateien noch offen lagen</b>:
 * jede offene Datei wird DANEBEN versiegelt, vom Dienst wieder geholt, geöffnet
 * und mit der offenen verglichen; die offene geht nicht mehr hinaus und wird erst
 * gelöscht, wenn der Eigentümer bestätigt.
 */

import { aad, Field, fromBase64Url, open, seal, toBase64Url, type Aad } from '../core/crypto';
import { API, call, WorkspaceError } from '../core/session';
import { t } from '../core/i18n';
import { openPiece, sealPiece, type PageKey } from './pageSeal';
import { loadPage, pageKeyOf } from './page';
import { encodePath, SEALED_TYPE, type PageImageRow } from './pageImages';
import { freshFileUrl, rememberFileKeys, type FileKeys } from './fileKeys';
import { openedFile, rememberOpened } from './openedFiles';

const META_HEADER = 'X-File-Meta';

/** Was die Hülle einer Datei trägt. */
export interface FileMeta {
  /** Der Schlüssel der Datei (base64url). */
  readonly k: string;
  readonly n: string | null;
  readonly t: string;
  readonly s: number;
}

/** Eine versiegelte Datei, wie die Seite sie nennt: Kennung und Hülle. */
export interface SealedFile {
  readonly id: string;
  readonly m: string;
}

const metaAad = (fileId: string, v: number): Aad => aad('page', 'page_file', fileId.toLowerCase(), Field.PageFile, v);
const bodyAad = (fileId: string): Aad => aad('page', 'page_file_body', fileId.toLowerCase(), Field.PageFileBody, 1);

/* -- Versiegeln und Öffnen ---------------------------------------------------------------------- */

/** Eine Datei versiegeln: die Datei unter einem neuen Schlüssel, der Schlüssel (mit Name, Art, Grösse) unter dem der Seite. */
export async function sealFile(key: PageKey, fileId: string, bytes: Uint8Array, name: string | null, type: string): Promise<{ readonly meta: string; readonly body: Uint8Array }> {
  const fileKey = crypto.getRandomValues(new Uint8Array(32));
  const body = await seal(fileKey, bodyAad(fileId), bytes);
  const said: FileMeta = { k: toBase64Url(fileKey), n: name, t: type, s: bytes.length };
  return { meta: await sealPiece(key, metaAad(fileId, key.v), JSON.stringify(said)), body };
}

/** Die Hülle einer Datei öffnen — `null`: falscher Schlüssel, falsches Etikett, kaputt. */
export async function openFileMeta(key: PageKey, fileId: string, envelope: string): Promise<FileMeta | null> {
  const text = await openPiece(key, metaAad(fileId, key.v), envelope);
  if (text === null) return null;
  try {
    const m = JSON.parse(text) as Partial<FileMeta>;
    return typeof m.k === 'string' && typeof m.t === 'string' && typeof m.s === 'number'
      ? { k: m.k, n: typeof m.n === 'string' ? m.n : null, t: m.t, s: m.s }
      : null;
  } catch {
    return null;
  }
}

/** Die Datei selbst öffnen. */
export const openFileBody = (meta: FileMeta, fileId: string, sealed: Uint8Array): Promise<Uint8Array> =>
  open(fromBase64Url(meta.k), bodyAad(fileId), sealed);

/** Ein neuer Seitenschlüssel: die Hülle neu verpacken, die Datei bleibt. `null`: die alte geht nicht auf. */
export async function rewrapMeta(from: PageKey, to: PageKey, fileId: string, envelope: string): Promise<string | null> {
  const text = await openPiece(from, metaAad(fileId, from.v), envelope);
  return text === null ? null : sealPiece(to, metaAad(fileId, to.v), text);
}

/* -- Der Weg zum Dienst ------------------------------------------------------------------------- */

/**
 * Die Datei, wie der Dienst sie ausliefert. Immer nachgefragt (`no-cache`): eine Datei,
 * die eben noch offen war, darf nicht aus dem Zwischenspeicher kommen, wenn sie
 * inzwischen versiegelt ist.
 */
async function fetchFile(fileId: string, fresh = false): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetch(freshFileUrl(fileId), { cache: fresh ? 'no-store' : 'no-cache', credentials: 'include' });
  } catch {
    throw new WorkspaceError(t('pages.files.noConnection'));
  }
  if (!response.ok) throw new WorkspaceError(t('pages.sealedFiles.missing'));
  return new Uint8Array(await response.arrayBuffer());
}

interface Said {
  readonly id?: string;
  readonly error?: string;
  readonly verdict?: string;
  readonly deleted?: number;
  readonly fileKeys?: FileKeys;
}

async function send(url: string, method: string, body: Uint8Array | null, meta: string | null, type = SEALED_TYPE): Promise<Said> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': type, Accept: 'application/json', ...(meta === null ? {} : { [META_HEADER]: meta }) },
      body: body === null ? null : new Blob([body as BlobPart], { type })
    });
  } catch {
    throw new WorkspaceError(t('pages.files.noConnection'));
  }
  const said = await response.json().catch(() => null) as Said | null;
  if (!response.ok) throw new WorkspaceError(said?.error ?? t('pages.files.fileFailed'), said?.verdict ?? null);
  return said ?? {};
}

/** Immer nur einige zugleich — eine Seite mit vielen Bildern legt sonst die Leitung lahm. */
async function eachLimited<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const run = async (): Promise<void> => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await work(item).catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Der Schlüssel der Seite — geladen, falls die Seite in diesem Tab noch nicht offen war. */
async function keyOf(path: string): Promise<PageKey | null> {
  const known = pageKeyOf(path);
  if (known !== null) return known;
  await loadPage(path).catch(() => undefined);
  return pageKeyOf(path);
}

/** Die Zeilen, wie der Dienst sie nennt — ungeöffnet. */
const rawRows = async (path: string): Promise<{ images: readonly PageImageRow[] }> => {
  const found = await call<{ images: readonly PageImageRow[]; fileKeys?: FileKeys }>(`/workspace/page-images/${encodePath(path)}`);
  rememberFileKeys(found.fileKeys);
  return found;
};

/* -- Eine Seite lesen --------------------------------------------------------------------------- */

/** Die Kennungen der Dateien, die eine geöffnete Seite nennt (`page-image:<id>` irgendwo in ihr). */
export function usedFileIds(content: unknown): Set<string> {
  const found = new Set<string>();
  for (const match of JSON.stringify(content).matchAll(/page-image:([0-9a-f-]{36})/gi)) found.add(match[1].toLowerCase());
  return found;
}

/** Die versiegelten Dateien öffnen, die die Seite zeigt (`used`; `null`: alle). Was nicht aufgeht, fehlt — wie eine fehlende Datei. */
export async function openPageFiles(key: PageKey, files: readonly SealedFile[], used: ReadonlySet<string> | null): Promise<void> {
  const wanted = files.filter((one) => (used === null || used.has(one.id.toLowerCase())) && openedFile(one.id) === null);
  await eachLimited(wanted, 4, async (one) => {
    const meta = await openFileMeta(key, one.id, one.m);
    if (meta === null) return;
    rememberOpened(one.id, await openFileBody(meta, one.id, await fetchFile(one.id)), meta.n, meta.t);
  });
}

/** Für die Auswahl im Editor: versiegelte Zeilen mit Name, Art und Grösse aus ihrer Hülle — und geöffnet, damit sie sich zeigen. */
export async function openRows(path: string, rows: readonly PageImageRow[]): Promise<PageImageRow[]> {
  const key = await keyOf(path);
  const out = [...rows];
  if (key === null) return out;
  const sealed = rows.flatMap((row, at) => (row.sealed == null ? [] : [{ row, at, envelope: row.sealed }]));
  await eachLimited(sealed, 4, async ({ row, at, envelope }) => {
    const meta = await openFileMeta(key, row.id, envelope);
    if (meta === null) return;
    out[at] = { ...row, contentType: meta.t, size: meta.s, name: meta.n };
    if (openedFile(row.id) === null) rememberOpened(row.id, await openFileBody(meta, row.id, await fetchFile(row.id)), meta.n, meta.t);
  });
  return out;
}

/* -- Hochladen ---------------------------------------------------------------------------------- */

/**
 * Eine Datei an eine VERSIEGELTE Seite legen: versiegelt, unter einer Kennung,
 * die dieser Browser wählt (sie steht im Etikett). `null`: die Seite ist offen
 * — dann geht die Datei offen hinaus, wie bisher.
 */
export async function sealedUpload(path: string, file: Blob, name: string, type: string, reload = false): Promise<PageImageRow | null> {
  if (reload) await loadPage(path).catch(() => undefined);
  const key = pageKeyOf(path);
  if (key === null) return null;

  const id = crypto.randomUUID();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { meta, body } = await sealFile(key, id, bytes, name, type);
  try {
    rememberFileKeys((await send(`${API}/workspace/page-image/${encodePath(path)}?sealed=1&id=${id}`, 'POST', body, meta)).fileKeys);
  } catch (e) {
    /* Der Schlüssel ist inzwischen ein anderer (oder die Seite wieder offen): einmal neu. */
    if (e instanceof WorkspaceError && e.verdict === 'sealed' && !reload) return sealedUpload(path, file, name, type, true);
    if (e instanceof WorkspaceError && e.verdict === 'open') return null;
    throw e;
  }
  rememberOpened(id, bytes, name, type);
  return { id, contentType: type, size: bytes.length, name, createdAt: new Date().toISOString(), sealed: meta, openKept: false };
}

/* -- Die Einstellungen der Seite ----------------------------------------------------------------- */

export interface FilesState {
  /** Offen beim Dienst — auf einer versiegelten Seite: noch zu versiegeln. */
  readonly open: number;
  /** Versiegelt, die offene Abschrift liegt noch da — bis zur Bestätigung. */
  readonly kept: number;
  readonly sealed: number;
}

export async function filesState(path: string): Promise<FilesState> {
  const { images } = await rawRows(path);
  return {
    open: images.filter((one) => one.sealed == null).length,
    kept: images.filter((one) => one.sealed != null && one.openKept === true).length,
    sealed: images.filter((one) => one.sealed != null).length
  };
}

/**
 * DIE OFFENEN DATEIEN EINER VERSIEGELTEN SEITE DANEBEN VERSIEGELN — eine nach
 * der anderen (eine kann 30 MB haben). Jede wird danach so geholt, wie der Dienst
 * sie jetzt ausliefert, geöffnet und mit der offenen verglichen; passt sie nicht,
 * wird sie zurückgenommen und bleibt offen.
 */
export async function sealOpenFiles(path: string): Promise<{ readonly sealed: number; readonly failed: number }> {
  const key = await keyOf(path);
  if (key === null) throw new WorkspaceError(t('pages.sealed.noKey'));
  const { images } = await rawRows(path);

  let sealed = 0;
  let failed = 0;
  for (const row of images.filter((one) => one.sealed == null)) {
    try {
      const bytes = await fetchFile(row.id, true);
      const { meta, body } = await sealFile(key, row.id, bytes, row.name, row.contentType);
      await send(`${API}/workspace/page-image-file/${encodeURIComponent(row.id)}/sealed`, 'PUT', body, meta);

      const opened = await openFileMeta(key, row.id, meta);
      const back = opened === null ? null : await openFileBody(opened, row.id, await fetchFile(row.id, true)).catch(() => null);
      if (back === null || !sameBytes(back, bytes)) {
        await send(`${API}/workspace/page-image-file/${encodeURIComponent(row.id)}/open`, 'POST', null, null).catch(() => undefined);
        failed += 1;
        continue;
      }
      rememberOpened(row.id, bytes, row.name, row.contentType);
      sealed += 1;
    } catch {
      failed += 1;
    }
  }
  return { sealed, failed };
}

/** Der Eigentümer bestätigt: die offenen Abschriften der versiegelten Dateien gehen. */
export async function dropOpenCopies(path: string): Promise<number> {
  const said = await send(`${API}/workspace/page-files-confirm/${encodePath(path)}`, 'POST', null, null, 'application/json');
  return said.deleted ?? 0;
}

/**
 * WIEDER OFFEN: jede versiegelte Datei wird geöffnet — liegt die offene Abschrift
 * noch da, genügt ein Wort; sonst geht die geöffnete Datei offen hinaus und wird
 * geprüft wie beim ersten Hochladen. Was nicht aufgeht, hält das Öffnen der Seite an.
 */
export async function openSealedFiles(path: string): Promise<void> {
  const { images } = await rawRows(path);
  const sealedRows = images.filter((one) => one.sealed != null);
  if (sealedRows.length === 0) return;
  const key = await keyOf(path);
  if (key === null) throw new WorkspaceError(t('pages.sealed.noKey'));

  for (const row of sealedRows) {
    const url = `${API}/workspace/page-image-file/${encodeURIComponent(row.id)}/open`;
    if (row.openKept === true) {
      const done = await send(url, 'POST', null, null).then(() => true, () => false);
      if (done) continue;
    }
    const meta = await openFileMeta(key, row.id, row.sealed!);
    if (meta === null) throw new WorkspaceError(t('pages.sealedFiles.cannotOpen'));
    const bytes = await openFileBody(meta, row.id, await fetchFile(row.id, true));
    await send(`${url}?name=${encodeURIComponent(meta.n ?? '')}`, 'POST', bytes, null, meta.t);
  }
}
