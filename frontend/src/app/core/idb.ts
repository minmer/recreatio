/**
 * EINE KLEINE ABLAGE IM BROWSER (IndexedDB) — für das, was zu gross ist für
 * den `localStorage` und was ein Neustart überstehen soll: die versiegelte
 * Abschrift einer grossen Bibliothek [N2], die Antworten, die ohne Netz
 * entstanden sind und noch hinausmüssen [E9], die Fragen für das Lernen ohne
 * Netz, und (2026-12-20) die Abschriften der Antworten des Dienstes.
 *
 * <b>Hier liegt nichts Offenes.</b> Was hineinkommt, ist versiegelt — unter
 * dem Schlüssel eines Bereichs, unter öffentlichen Schlüsseln (die Antworten)
 * oder unter dem Schlüssel dieses Geräts (`kept.ts`). Die Ablage ist nur der
 * Ort, nicht der Schutz.
 *
 * <b>Duldsam</b>: ein privates Fenster, gesperrte Seitendaten, kein IndexedDB
 * (die Prüfung in Node) — dann ist nichts abgelegt, und nichts wirft.
 */

import { nowMs, since, step } from './steps';

export const STORES = ['library', 'outbox', 'progress', 'offline'] as const;
/**
 * 2026-12-20 — die Abschriften der Antworten und Dateien (`copies.ts`, `keptFiles.ts`) in einer EIGENEN Datenbank: die erste behält
 * ihre Fassung — ein offener Tab mit einem älteren Bau hielte sonst die neue Fassung auf, und mit ihr die Antworten, die noch
 * hinausmüssen. Und hier darf jederzeit alles fort.
 */
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
export type StoreName = (typeof STORES)[number] | (typeof COPY_STORES)[number];

const BASES = {
  local: { name: 'recreatio-local', version: 1, stores: STORES },
  copies: { name: 'recreatio-copies', version: 1, stores: COPY_STORES }
} as const;
type Base = keyof typeof BASES;
const baseOf = (store: StoreName): Base => ((COPY_STORES as readonly string[]).includes(store) ? 'copies' : 'local');

const opening: Partial<Record<Base, Promise<IDBDatabase | null>>> = {};

function db(store: StoreName): Promise<IDBDatabase | null> {
  const which = baseOf(store);
  const had = opening[which];
  if (had !== undefined) return had;
  const base = BASES[which];
  const made = new Promise<IDBDatabase | null>((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const request = indexedDB.open(base.name, base.version);
      request.onupgradeneeded = () => {
        for (const one of base.stores) if (!request.result.objectStoreNames.contains(one)) request.result.createObjectStore(one);
      };
      request.onsuccess = () => {
        const found = request.result;
        /* Eine neuere Fassung (ein anderer Tab) oder der Browser nimmt sie weg: loslassen, beim nächsten Mal neu öffnen. */
        found.onversionchange = () => { found.close(); delete opening[which]; };
        found.onclose = () => { delete opening[which]; };
        resolve(found);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  opening[which] = made;
  return made;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>, name = ''): Promise<T | null> {
  return db(store).then((d) => new Promise<T | null>((resolve) => {
    if (d === null) { resolve(null); return; }
    try {
      const request = work(d.transaction(store, mode).objectStore(store));
      /* 2026-12-27 — here the browser builds the whole value at once: a large one keeps the page busy, so it carries a name (`steps.ts`). */
      request.onsuccess = () => {
        if (name === '' || typeof MessageChannel === 'undefined') { resolve(request.result ?? null); return; }
        const value = step(name, () => request.result), from = nowMs();
        /* What the reader does with it at once runs before the next task: told as well. */
        const after = new MessageChannel();
        after.port1.onmessage = () => { since(name.replace('read', 'after'), from); after.port1.close(); };
        after.port2.postMessage(0);
        resolve(value ?? null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

export const idbGet = <T>(store: StoreName, key: string): Promise<T | null> =>
  run<T>(store, 'readonly', (s) => s.get(key) as IDBRequest<T>, `read ${store === 'library' ? key.split(/[:|]/)[0]! : store}`);

/** `true`: it lies there. That is only so when the whole transaction is through: with the room used up the browser takes the write back. */
export async function idbPut(store: StoreName, key: string, value: unknown): Promise<boolean> {
  const d = await db(store);
  if (d === null) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const work = d.transaction(store, 'readwrite');
      work.oncomplete = () => resolve(true);
      work.onabort = () => resolve(false);
      work.onerror = () => resolve(false);
      work.objectStore(store).put(value, key);
    } catch {
      resolve(false);
    }
  });
}

/**
 * READ, CHANGE AND WRITE IN ONE TRANSACTION: whatever another tab writes to the same key comes before or after it, never in between.
 * `change` gets what lies there (`null`: nothing) and must answer at once; `undefined` takes the key away. `false`: nothing was written.
 */
export async function idbUpdate(store: StoreName, key: string, change: (had: unknown) => unknown): Promise<boolean> {
  const d = await db(store);
  if (d === null) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const work = d.transaction(store, 'readwrite');
      const s = work.objectStore(store);
      const read = s.get(key) as IDBRequest<unknown>;
      read.onsuccess = () => {
        try { const value = change(read.result ?? null); if (value === undefined) s.delete(key); else s.put(value, key); } catch (e) { console.error(e); work.abort(); }
      };
      work.oncomplete = () => resolve(true);
      work.onabort = () => resolve(false);
      work.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  await run(store, 'readwrite', (s) => s.delete(key));
}

/** Die Schlüssel, die mit `prefix` beginnen. */
export async function idbKeys(store: StoreName, prefix = ''): Promise<string[]> {
  const all = prefix === '' || typeof IDBKeyRange === 'undefined' ? undefined : IDBKeyRange.bound(prefix, `${prefix}\uffff`);
  const keys = (await run<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys(all))) ?? [];
  return keys.filter((k): k is string => typeof k === 'string' && k.startsWith(prefix));
}

export async function idbClear(store: StoreName): Promise<void> {
  await run(store, 'readwrite', (s) => s.clear());
}

/** Bei der Abmeldung: alles, was dieser Mensch hier liegen liess. */
export async function idbForget(...stores: readonly StoreName[]): Promise<void> {
  for (const store of stores.length === 0 ? STORES : stores) await idbClear(store);
}
