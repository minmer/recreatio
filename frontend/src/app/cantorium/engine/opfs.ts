/**
 * 2026-12-25 — WHERE THE RECORDER KEEPS ITS CHUNKS ON THIS DEVICE (documentation/CANTORIUM.md "Recording engine"): `ChunkStore`s
 * (`chunks.ts`) over the browser's storage, best first —
 *
 *   opfs-sync  the origin private file system with sync access handles (dedicated workers: Chrome/Edge 102+, Firefox 111+,
 *              Safari 15.2+): appends go straight to the file, `flush()` makes them durable;
 *   opfs       OPFS through writables (`createWritable`, keepExistingData): each flush commits a new version of the chunk;
 *   idb        IndexedDB records, one per file, rewritten whole on every flush (a chunk is ≤ 1 s): Firefox private windows, old Safari;
 *   memory     nothing kept (calibration and room-tone recordings, which are never needed after a crash).
 *
 * Browser-only (navigator.storage, IndexedDB); the writer worker opens one, the recovery reads them all.
 */

import { REC_DIR, type ChunkStore, type StoreKind } from './chunks';

/* -- types the DOM library of this TypeScript does not carry ------------------------------------------------------------------ */

interface SyncHandle {
  write(buffer: ArrayBufferView, options?: { at?: number }): number;
  read(buffer: ArrayBufferView, options?: { at?: number }): number;
  getSize(): number;
  truncate(size: number): void;
  flush(): void;
  close(): void;
}
interface SyncFileHandle extends FileSystemFileHandle {
  createSyncAccessHandle(): Promise<SyncHandle>;
}
interface ListableDir extends FileSystemDirectoryHandle {
  keys(): AsyncIterableIterator<string>;
}

const segments = (path: string): string[] => path.split('/').filter((s) => s !== '');

const isNotFound = (e: unknown): boolean => e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError');

async function opfsRoot(): Promise<FileSystemDirectoryHandle> {
  if (typeof navigator === 'undefined' || navigator.storage?.getDirectory === undefined) throw new Error('no-opfs');
  return navigator.storage.getDirectory();
}

async function dirOf(root: FileSystemDirectoryHandle, parts: readonly string[], create: boolean): Promise<FileSystemDirectoryHandle> {
  let dir = root;
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
  return dir;
}

async function fileOf(root: FileSystemDirectoryHandle, path: string, create: boolean): Promise<FileSystemFileHandle> {
  const parts = segments(path);
  const name = parts.pop();
  if (name === undefined) throw new Error('empty path');
  return (await dirOf(root, parts, create)).getFileHandle(name, { create });
}

async function opfsList(root: FileSystemDirectoryHandle, dir: string): Promise<string[]> {
  try {
    const d = (await dirOf(root, segments(dir), false)) as ListableDir;
    const out: string[] = [];
    for await (const name of d.keys()) out.push(name);
    return out;
  } catch (e) {
    if (isNotFound(e)) return [];
    throw e;
  }
}

async function opfsRead(root: FileSystemDirectoryHandle, path: string): Promise<Uint8Array | null> {
  try {
    const file = await (await fileOf(root, path, false)).getFile();
    return new Uint8Array(await file.arrayBuffer());
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

async function opfsRemove(root: FileSystemDirectoryHandle, path: string): Promise<void> {
  const parts = segments(path);
  const name = parts.pop();
  if (name === undefined) return;
  try {
    await (await dirOf(root, parts, false)).removeEntry(name, { recursive: true });
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
}

/* -- opfs-sync ---------------------------------------------------------------------------------------------------------------- */

async function opfsSyncStore(): Promise<ChunkStore> {
  const root = await opfsRoot();
  const open = new Map<string, { h: SyncHandle; size: number }>();
  const handle = async (path: string): Promise<{ h: SyncHandle; size: number }> => {
    let o = open.get(path);
    if (o === undefined) {
      const h = await ((await fileOf(root, path, true)) as SyncFileHandle).createSyncAccessHandle();
      o = { h, size: await h.getSize() };
      open.set(path, o);
    }
    return o;
  };
  const closeUnder = async (path: string): Promise<void> => {
    for (const [p, o] of [...open]) if (p === path || p.startsWith(`${path}/`)) { await o.h.close(); open.delete(p); }
  };
  return {
    kind: 'opfs-sync',
    async append(path, bytes) {
      const o = await handle(path);
      let at = 0;
      /* `write` may write less than asked on a full disk; loop until all is written or nothing moves. */
      while (at < bytes.length) {
        const n = await o.h.write(bytes.subarray(at), { at: o.size });
        if (!(n > 0)) throw new Error('opfs write failed');
        o.size += n;
        at += n;
      }
    },
    async flush(path) {
      const o = open.get(path);
      if (o !== undefined) await o.h.flush();
    },
    async close(path) {
      const o = open.get(path);
      if (o !== undefined) { await o.h.flush(); await o.h.close(); open.delete(path); }
    },
    async write(path, bytes) {
      await closeUnder(path);
      const h = await ((await fileOf(root, path, true)) as SyncFileHandle).createSyncAccessHandle();
      try {
        await h.truncate(0);
        await h.write(bytes, { at: 0 });
        await h.flush();
      } finally {
        await h.close();
      }
    },
    async read(path) {
      const o = open.get(path);
      if (o !== undefined) {
        const out = new Uint8Array(o.size);
        await o.h.read(out, { at: 0 });
        return out;
      }
      return opfsRead(root, path);
    },
    list: (dir) => opfsList(root, dir),
    async remove(path) {
      await closeUnder(path);
      await opfsRemove(root, path);
    }
  };
}

/* -- opfs (writables) --------------------------------------------------------------------------------------------------------- */

async function opfsWritableStore(): Promise<ChunkStore> {
  const root = await opfsRoot();
  const sizes = new Map<string, number>();
  const writeAt = async (path: string, bytes: Uint8Array, at: number, keep: boolean): Promise<void> => {
    const fh = await fileOf(root, path, true);
    const w = await fh.createWritable({ keepExistingData: keep });
    try {
      if (!keep) await w.truncate(0);
      await w.seek(at);
      await w.write(bytes as Uint8Array<ArrayBuffer>);
    } finally {
      await w.close();
    }
  };
  return {
    kind: 'opfs',
    async append(path, bytes) {
      let size = sizes.get(path);
      if (size === undefined) size = (await opfsRead(root, path))?.length ?? 0;
      await writeAt(path, bytes, size, true);
      sizes.set(path, size + bytes.length);
    },
    /* Every append is committed when its writable closes. */
    async flush() { /* nothing */ },
    async close(path) { sizes.delete(path); },
    async write(path, bytes) { await writeAt(path, bytes, 0, false); },
    read: (path) => opfsRead(root, path),
    list: (dir) => opfsList(root, dir),
    async remove(path) {
      for (const p of [...sizes.keys()]) if (p === path || p.startsWith(`${path}/`)) sizes.delete(p);
      await opfsRemove(root, path);
    }
  };
}

/* -- idb ---------------------------------------------------------------------------------------------------------------------- */

const IDB_NAME = 'cantorium-rec';
const IDB_STORE = 'files';

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('idb-open'));
  });
}

function idbDo<R>(db: IDBDatabase, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R> | null): Promise<R | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, mode);
    const req = fn(tx.objectStore(IDB_STORE));
    let value: R | undefined;
    if (req !== null) req.onsuccess = () => { value = req.result; };
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error ?? new Error('idb'));
    tx.onabort = () => reject(tx.error ?? new Error('idb-abort'));
  });
}

const concat = (parts: readonly Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

const childNames = (keys: readonly IDBValidKey[], dir: string): string[] => {
  const prefix = `${segments(dir).join('/')}/`;
  const names = new Set<string>();
  for (const k of keys) if (typeof k === 'string' && k.startsWith(prefix)) { const rest = k.slice(prefix.length); names.add(rest.split('/')[0]!); }
  return [...names];
};

async function idbStore(): Promise<ChunkStore> {
  const db = await idbOpen();
  /** Files being appended: their whole content so far (a chunk is at most about a second). */
  const growing = new Map<string, Uint8Array[]>();
  const readRaw = async (path: string): Promise<Uint8Array | null> => {
    const v = await idbDo<unknown>(db, 'readonly', (s) => s.get(path));
    if (v instanceof Uint8Array) return v;
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    return null;
  };
  const range = (path: string): IDBKeyRange => IDBKeyRange.bound(`${path}/`, `${path}/\uffff`);
  const flush = async (path: string): Promise<void> => {
    const parts = growing.get(path);
    if (parts === undefined) return;
    const whole = concat(parts);
    parts.splice(0, parts.length, whole);
    await idbDo(db, 'readwrite', (s) => s.put(whole, path));
  };
  return {
    kind: 'idb',
    async append(path, bytes) {
      let parts = growing.get(path);
      if (parts === undefined) {
        const existing = await readRaw(path);
        parts = existing === null ? [] : [existing];
        growing.set(path, parts);
      }
      parts.push(bytes.slice());
    },
    flush,
    async close(path) {
      await flush(path);
      growing.delete(path);
    },
    async write(path, bytes) { await idbDo(db, 'readwrite', (s) => s.put(bytes.slice(), path)); },
    async read(path) {
      const parts = growing.get(path);
      return parts !== undefined ? concat(parts) : readRaw(path);
    },
    async list(dir) {
      const keys = (await idbDo<IDBValidKey[]>(db, 'readonly', (s) => s.getAllKeys(range(segments(dir).join('/'))))) ?? [];
      return childNames(keys, dir);
    },
    async remove(path) {
      for (const p of [...growing.keys()]) if (p === path || p.startsWith(`${path}/`)) growing.delete(p);
      await idbDo(db, 'readwrite', (s) => { s.delete(path); return s.delete(range(path)); });
    }
  };
}

/* -- memory ------------------------------------------------------------------------------------------------------------------- */

/** A store that keeps nothing beyond this page (recordings that are never recovered: calibration, room tone). */
export function memoryChunkStore(): ChunkStore {
  const files = new Map<string, Uint8Array[]>();
  return {
    kind: 'memory',
    async append(path, bytes) { const p = files.get(path) ?? []; p.push(bytes.slice()); files.set(path, p); },
    async flush() { /* nothing */ },
    async close() { /* nothing */ },
    async write(path, bytes) { files.set(path, [bytes.slice()]); },
    async read(path) { const p = files.get(path); return p === undefined ? null : concat(p); },
    async list(dir) { return childNames([...files.keys()], dir); },
    async remove(path) { for (const p of [...files.keys()]) if (p === path || p.startsWith(`${path}/`)) files.delete(p); }
  };
}

/* -- choosing ----------------------------------------------------------------------------------------------------------------- */

const inWorker = (): boolean => typeof document === 'undefined' && typeof self !== 'undefined';

/** Can this context write OPFS through sync handles? (Only dedicated workers can.) */
export function hasSyncHandles(): boolean {
  const fh = (globalThis as { FileSystemFileHandle?: { prototype: object } }).FileSystemFileHandle;
  return inWorker() && fh !== undefined && 'createSyncAccessHandle' in fh.prototype;
}

async function probe(store: ChunkStore): Promise<ChunkStore> {
  const path = `${REC_DIR}/.probe`;
  await store.append(path, new Uint8Array([1, 2, 3, 4]));
  await store.flush(path);
  await store.close(path);
  const back = await store.read(path);
  await store.remove(path);
  if (back === null || back.length !== 4) throw new Error('probe');
  return store;
}

const OPENERS: Readonly<Record<StoreKind, () => Promise<ChunkStore>>> = {
  'opfs-sync': async () => { if (!hasSyncHandles()) throw new Error('no-sync'); return probe(await opfsSyncStore()); },
  opfs: async () => {
    const fh = (globalThis as { FileSystemFileHandle?: { prototype: object } }).FileSystemFileHandle;
    if (fh === undefined || !('createWritable' in fh.prototype)) throw new Error('no-writable');
    return probe(await opfsWritableStore());
  },
  idb: async () => probe(await idbStore()),
  memory: async () => memoryChunkStore()
};

/** The best store this context has (`prefer` first, if it works). Memory only when asked for. */
export async function openChunkStore(prefer?: StoreKind): Promise<ChunkStore> {
  const order: StoreKind[] = ['opfs-sync', 'opfs', 'idb'];
  const tries = prefer === undefined ? order : [prefer, ...order.filter((k) => k !== prefer)];
  for (const kind of tries) {
    try { return await OPENERS[kind](); } catch { /* the next one */ }
  }
  throw new Error('no-storage');
}

/**
 * The stores a recovery must look into (main thread or worker): OPFS read through files (whichever way it was written) and
 * IndexedDB. Missing ones are left out.
 */
export async function recoveryStores(): Promise<ChunkStore[]> {
  const out: ChunkStore[] = [];
  try { out.push(hasSyncHandles() ? await opfsSyncStore() : await opfsWritableStore()); } catch { /* no OPFS here */ }
  try { out.push(await idbStore()); } catch { /* no IndexedDB here */ }
  return out;
}
