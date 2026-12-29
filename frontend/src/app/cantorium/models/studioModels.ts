/**
 * 2026-12-25 — THE ACCOUNT'S MODEL COPIES OVER THE SERVICE (documentation/CANTORIUM.md "Models and licences"): the studios of the
 * person as `ModelStudio`s (`account.ts`), over their sealed stores (`store/studio.ts` `studioStore`) and the service's pieced
 * file routes (`Library.Media.cs`). The Cantorium's shell names the studios it listed (`setModelAccount`); from then on the loader's
 * third step reads there (`fetching.ts` `setAccountSource`). The service sees sealed pieces and their sizes, nothing more.
 *
 * Where an interrupted upload stands is kept on this device per studio and file (`recreatio.cantorium.models.upload.*`), at most
 * 20 hours (the service keeps parts a day): the next attempt sends only what is missing.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { newId } from '../../core/ids';
import { API, call, Unreachable, WorkspaceError } from '../../core/session';
import type { Ring } from '../../core/keys';
import { loadFiles, removeFile, spaceRefusal } from '../../cogita/files';
import type { OpenLibrary } from '../../library/library';
import type { LibraryStore } from '../../library/libraryStore';
import { saveOf, studioIndex } from '../store/docs';
import { MODEL, type ModelFileDoc } from '../store/model';
import { studioStore } from '../store/studio';
import { accountReader, AccountFull, copyDoc, type ModelStudio, type StudioCopy } from './account';
import { ModelLoadError } from './loader';
import { forgetPlaces, isPhone, setAccountSource } from './fetching';
import { getSealed, putSealed, type PieceTransport, type UploadState } from './sealedPieces';
import { readSettings } from './settings';

/* -- The service's routes ------------------------------------------------------------------------------------------------------- */

const mediaPath = (libraryId: string, fileId: string): string =>
  `/workspace/library/${encodeURIComponent(libraryId)}/media/${encodeURIComponent(fileId)}`;

const pause = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

/** The status of a refusal of the service (`call` throws them with it), or null. */
const statusOf = (e: unknown): number | null => {
  const s = (e as { readonly status?: unknown } | null)?.status;
  return typeof s === 'number' ? s : null;
};

/** The service's pieced routes for one studio. */
export function serviceTransport(libraryId: string): PieceTransport {
  return {
    async putPart(fileId, n, sealed, signal) {
      for (let attempt = 0; ; attempt += 1) {
        signal?.throwIfAborted();
        try {
          await call(`${mediaPath(libraryId, fileId)}/part/${n}`, { method: 'PUT', body: new Blob([sealed as BlobPart]), ...(signal === undefined ? {} : { signal }) }, { 'Content-Type': 'application/octet-stream' });
          return;
        } catch (e) {
          /* The file was joined already (an earlier attempt finished, its note was lost): `finish` says `already`. */
          if (statusOf(e) === 409) return;
          if (attempt >= 2 || signal?.aborted === true || !(e instanceof Unreachable)) throw refusal(e);
          await pause(1000 * (attempt + 1));
        }
      }
    },
    async finish(fileId, epoch, parts, signal) {
      for (let attempt = 0; ; attempt += 1) {
        signal?.throwIfAborted();
        try {
          await call(`${mediaPath(libraryId, fileId)}/finish?epoch=${epoch}&parts=${parts}`, { method: 'POST', ...(signal === undefined ? {} : { signal }) });
          return { missing: [] };
        } catch (e) {
          const missing = (e instanceof WorkspaceError ? (e.detail as { missing?: unknown } | null)?.missing : undefined);
          if (statusOf(e) === 409 && Array.isArray(missing)) return { missing: missing.filter((n): n is number => typeof n === 'number') };
          if (attempt >= 2 || signal?.aborted === true || !(e instanceof Unreachable)) throw refusal(e);
          await pause(1000 * (attempt + 1));
        }
      }
    },
    async range(fileId, from, length, signal) {
      const url = `${API}/workspace/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}`;
      let res: Response;
      try {
        res = await fetch(url, { credentials: 'include', headers: { Range: `bytes=${from}-${from + length - 1}` }, ...(signal === undefined ? {} : { signal }) });
      } catch {
        throw new Unreachable();
      }
      /* A refusal of the service (no right, gone): the loader says the copy could not be read. */
      if (!res.ok) throw new ModelLoadError('network', fileId);
      const bytes = new Uint8Array(await res.arrayBuffer());
      return res.status === 206 ? bytes : bytes.subarray(from, from + length);
    }
  };
}

/** A refusal for lack of room as `AccountFull` (with the bytes the service names), else as `spaceRefusal` words it. */
function refusal(e: unknown): unknown {
  const said = e instanceof WorkspaceError ? e.detail as { code?: unknown; quota?: unknown; used?: unknown } | null : null;
  if (said?.code === 'libraryFull' && typeof said.quota === 'number' && typeof said.used === 'number') return new AccountFull(0, said.used, said.quota);
  return spaceRefusal(e);
}

/* -- Where an upload stands, on this device ------------------------------------------------------------------------------------- */

const HALF = 'recreatio.cantorium.models.upload.';
const HALF_MS = 20 * 3600_000;

function halfOf(libraryId: string, sha256: string): UploadState | null {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(`${HALF}${libraryId}:${sha256}`) ?? 'null') as (UploadState & { at?: number }) | null;
    if (v === null || typeof v.fileId !== 'string' || typeof v.at !== 'number' || Date.now() - v.at > HALF_MS) return null;
    return v;
  } catch {
    return null;
  }
}

function keepHalf(libraryId: string, sha256: string, s: UploadState | null): void {
  try {
    const key = `${HALF}${libraryId}:${sha256}`;
    if (s === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify({ ...s, at: Date.now() }));
  } catch { /* private mode: no resume */ }
}

/* -- A studio ------------------------------------------------------------------------------------------------------------------- */

const SYNC_MS = 2 * 60_000;

/** One studio as `ModelStudio`: its copies from its index, files over `transport` (the service; the checks pass a stand-in). */
export function storeStudio(store: LibraryStore, row: { readonly libraryId: string; readonly name: string; readonly writes: boolean }, transport: PieceTransport = serviceTransport(row.libraryId)): ModelStudio {
  let synced = 0;
  const keyOf = async (epoch: number): Promise<Uint8Array | undefined> => (await store.keysOf([epoch])).get(epoch);
  const studio: ModelStudio = {
    libraryId: row.libraryId,
    name: row.name,
    writes: row.writes,
    copies: () => [...studioIndex(store).models.values()].map((d) => ({ entryId: d.id, doc: d.doc })),
    async refresh() {
      await store.sync();
      synced = Date.now();
    },
    async add(file, blob, hooks) {
      const newest = await store.writeKeyNow();
      const sealed = await putSealed(transport, { newest, keyOf }, blob, { name: file.name, type: 'application/octet-stream' }, halfOf(row.libraryId, file.sha256), {
        onState: (s) => keepHalf(row.libraryId, file.sha256, s),
        ...(hooks.onProgress === undefined ? {} : { onProgress: hooks.onProgress }),
        ...(hooks.signal === undefined ? {} : { signal: hooks.signal })
      });
      keepHalf(row.libraryId, file.sha256, null);
      const doc = copyDoc(file, sealed, row.libraryId);
      try {
        const entry = await store.save(saveOf(newId(), MODEL, doc));
        forgetPlaces();
        return { entryId: entry.id, doc } satisfies StudioCopy;
      } catch (e) {
        await removeFile(row.libraryId, sealed.fileId).catch(() => undefined);
        throw e;
      }
    },
    read(copy, onProgress) {
      return getSealed(transport, keyOf, { fileId: copy.doc.file.file, epoch: copy.doc.epoch }, onProgress);
    },
    async remove(sha256) {
      /* Every entry of these files (two devices at once may have stored one twice), with its sealed file. */
      const all = store.all().filter((e) => e.kind === MODEL && typeof e.data.sha256 === 'string' && sha256.has(e.data.sha256));
      for (const e of all) {
        await store.remove(e.id);
        const ref = (e.data as unknown as ModelFileDoc).file;
        if (ref !== undefined && typeof ref.file === 'string') await store.removeFiles([ref]).catch(() => undefined);
      }
      if (all.length > 0) forgetPlaces();
      return all.length;
    },
    async space() {
      try {
        const f = await loadFiles(row.libraryId);
        return f.quota > 0 ? { used: f.total, quota: f.quota } : null;
      } catch {
        return null;
      }
    },
    halfway: (sha256) => halfOf(row.libraryId, sha256) !== null
  };
  /** Synced before the first look, then at most every two minutes. */
  const fresh = async (): Promise<void> => {
    if (Date.now() - synced < SYNC_MS) return;
    synced = Date.now();
    await store.sync().catch(() => undefined);
  };
  return Object.assign(studio, { fresh });
}

/* -- The person's studios ------------------------------------------------------------------------------------------------------- */

type Fresh = ModelStudio & { readonly fresh: () => Promise<void> };

let account: { readonly ring: Ring; readonly studios: readonly Fresh[] } | null = null;
const listeners = new Set<() => void>();

/**
 * The studios the person can open (the Cantorium's shell lists them, `readableStudios`): from now on the loader reads model copies
 * there. Called again with a new list, it replaces the old one.
 */
export function setModelAccount(ring: Ring, rows: readonly OpenLibrary[]): void {
  const same = account !== null && account.ring === ring && account.studios.length === rows.length
    && account.studios.every((s, i) => s.libraryId === rows[i]!.libraryId && s.writes === rows[i]!.writes && s.name === rows[i]!.name);
  if (same) return;
  account = { ring, studios: rows.map((r) => storeStudio(studioStore(ring, r), r) as Fresh) };
  setAccountSource(() => reader);
  for (const fn of listeners) fn();
}

/** Forget the account (signed out). */
export function clearModelAccount(): void {
  account = null;
  setAccountSource(() => null);
  for (const fn of listeners) fn();
}

/** The studios, synced at most every two minutes. */
export async function modelStudios(): Promise<readonly ModelStudio[]> {
  const now = account;
  if (now === null) return [];
  await Promise.all(now.studios.map((s) => s.fresh()));
  return now.studios;
}

/** The studios as they are (no sync), for the panel's first draw. */
export const modelStudiosNow = (): readonly ModelStudio[] => account?.studios ?? [];

export function subscribeModelAccount(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

const reader = accountReader(modelStudios, () => ({ settings: readSettings(), phone: isPhone() }));

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  clearModelAccount(); /* account */
});
