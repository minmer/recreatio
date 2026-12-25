/**
 * 2026-12-11 — MEDIEN OHNE NETZ (documentation/cogita-layers/DESIGN.md §5, D23).
 *
 * Wie die Wiederholungen einer Baza (`settings.offline`, `offline.ts`): was dort genannt ist, hält das Gerät bereit. Für Medien
 * heisst das — ein Odcinek (oder ein Medium selbst) steht in `settings.offline` — seine Dateien liegen im Cache des Browsers
 * (`rc-media-<baza>`), VERSIEGELT, Stück für Stück, wie sie vom Dienst kommen. Der Service Worker (`media-sw.js`) und das
 * Abspielen ohne Worker sehen zuerst dort nach. Offene Bytes und Schlüssel kommen nie auf die Platte. Im strengen Betrieb
 * („tab": das Gerät behält nichts) bleibt auch der Cache leer.
 *
 * 2026-12-13 (Geschichten, P1): ein Odcinek auf einem Ablauf (oder ein Ablauf mit Medien an den Schritten) hält ALLE seine Medien —
 * die lange Aufnahme, Ton/Musik/Film/Bild jedes Schrittes und der Folie, die er zeigt, die Bilder der Sprecher
 * (`story/storyCore.ts` `episodeMediaRefs`): `storyMediaDocs`, `keepStoryOffline`.
 */

import { readGraph } from '../graph';
import type { Episode, MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { episodeBindingsOf, episodeMediaRefs, lookupOfLib, mediaDocOf } from '../story/storyCore';
import { FILE_MAX } from '../../core/keptFiles';
import { native } from '../../core/platform';
import type { MediaRef } from '../schema';
import { mediaCacheName, mediaCacheUrl, MEDIA_CACHE_ORIGIN } from './mediaSeal';
import { fetchSealedPiece, mediaAccessOf, openMedia, openPieced, type EpochKeys, type OpenedMedia } from './mediaStore';

const hasCache = (): boolean => typeof caches !== 'undefined';

/** Put the sealed head and every missing piece of one opened file into the device cache. `onProgress(pieces, all)`. */
async function fillCache(o: OpenedMedia, onProgress?: (done: number, total: number) => void): Promise<void> {
  const total = o.layout.pieces + 1;
  let done = 0;
  const cache = await caches.open(mediaCacheName(o.libraryId));
  await cache.put(mediaCacheUrl(o.fileId, 'head'), new Response(o.start as BlobPart, { headers: { 'X-Epoch': String(o.epoch), 'Content-Type': 'application/octet-stream' } }));
  onProgress?.(++done, total);
  for (let i = 0; i < o.layout.pieces; i++) {
    if ((await cache.match(mediaCacheUrl(o.fileId, i))) === undefined) {
      const sealed = await fetchSealedPiece(o, i);
      await cache.put(mediaCacheUrl(o.fileId, i), new Response(sealed as BlobPart, { headers: { 'Content-Type': 'application/octet-stream' } }));
    }
    onProgress?.(++done, total);
  }
}

/* -- 2026-12-25 — Library recordings (no Baza): every recording is in pieces now, so the device keeps them here ---------------- */

/** How much the device keeps of recordings it was not asked to keep: like `core/keptFiles.ts` (the longest unused goes first). */
const KEEP_BUDGET = (native ? 1024 : 200) * 1024 * 1024;
const KEPT_LIST = 'rc-media-kept';

interface KeptRecording { readonly l: string; readonly f: string; readonly size: number; readonly p: number; readonly used: number; readonly asked?: true }

function keptList(): KeptRecording[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEPT_LIST) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is KeptRecording => typeof x === 'object' && x !== null && typeof (x as KeptRecording).f === 'string' && typeof (x as KeptRecording).l === 'string' && typeof (x as KeptRecording).p === 'number') : [];
  } catch { return []; }
}

function writeKept(list: readonly KeptRecording[]): void {
  try { localStorage.setItem(KEPT_LIST, JSON.stringify(list)); } catch { /* full or blocked: the cache still works */ }
}

async function dropCached(libraryId: string, fileId: string, pieces: number): Promise<void> {
  const cache = await caches.open(mediaCacheName(libraryId));
  await cache.delete(mediaCacheUrl(fileId, 'head'));
  for (let i = 0; i < pieces; i++) await cache.delete(mediaCacheUrl(fileId, i));
}

/**
 * Keep one Library recording on this device, sealed, piece by piece, as the service holds it (`asked`: the reader asked for it,
 * it stays until dropped; otherwise it was only played and goes first when room is short). The caller says whether this device may
 * keep anything (`LibraryStore`: only an account's store, not in the strict mode); signing out empties the cache (`core/copies.ts`).
 * `false`: it cannot lie here.
 */
export async function keepFileOffline(
  libraryId: string, ref: MediaRef, keyOf: EpochKeys, options: { readonly asked?: boolean; readonly onProgress?: (done: number, total: number) => void } = {}
): Promise<boolean> {
  if (!hasCache()) return false;
  const o = await openPieced(libraryId, ref, keyOf);
  const size = o.layout.head.size;
  if (options.asked !== true && size > FILE_MAX) return false;
  await fillCache(o, options.onProgress);
  const had = keptList().filter((k) => !(k.l === libraryId && k.f === ref.file));
  const asked = options.asked === true || keptList().some((k) => k.l === libraryId && k.f === ref.file && k.asked === true);
  const list = [...had, { l: libraryId, f: ref.file, size, p: o.layout.pieces, used: Date.now(), ...(asked ? { asked: true as const } : {}) }];
  /* Room: the recordings nobody asked for, the longest unused first. */
  let room = list.filter((k) => k.asked !== true).reduce((n, k) => n + k.size, 0);
  const gone = new Set<string>();
  for (const k of [...list].filter((x) => x.asked !== true).sort((a, b) => a.used - b.used)) {
    if (room <= KEEP_BUDGET || k.f === ref.file) continue;
    room -= k.size;
    gone.add(`${k.l}:${k.f}`);
    await dropCached(k.l, k.f, k.p).catch(() => undefined);
  }
  writeKept(list.filter((k) => !gone.has(`${k.l}:${k.f}`)));
  return true;
}

/** How much of one Library recording this device holds: pieces (with the head) and all. */
export async function fileOfflineState(libraryId: string, ref: MediaRef & { readonly pieces?: number }): Promise<{ readonly kept: number; readonly total: number }> {
  const pieces = typeof ref.pieces === 'number' ? ref.pieces : 0;
  if (!hasCache() || pieces === 0) return { kept: 0, total: pieces + 1 };
  const cache = await caches.open(mediaCacheName(libraryId));
  let kept = (await cache.match(mediaCacheUrl(ref.file, 'head'))) === undefined ? 0 : 1;
  for (let i = 0; i < pieces; i++) if ((await cache.match(mediaCacheUrl(ref.file, i))) !== undefined) kept += 1;
  return { kept, total: pieces + 1 };
}

/** One Library recording no longer on this device. */
export async function dropFileOffline(libraryId: string, ref: MediaRef & { readonly pieces?: number }): Promise<void> {
  writeKept(keptList().filter((k) => !(k.l === libraryId && k.f === ref.file)));
  if (!hasCache()) return;
  await dropCached(libraryId, ref.file, typeof ref.pieces === 'number' ? ref.pieces : 0);
}

/** Soll das Gerät diese Dinge ohne Netz halten? — ein Odcinek, ein Medium (seine Kennung in `settings.offline`). */
export function offlineWanted(lib: CogitaLibrary, ids: readonly string[]): boolean {
  const kept = lib.settings().offline;
  return ids.some((id) => id !== '' && kept.includes(id));
}

/** Die Medien einer Baza bereithalten (fehlende Stücke holen). `onProgress(Stücke, alle)`. */
export async function keepOffline(lib: CogitaLibrary, media: readonly MediaDoc[], onProgress?: (done: number, total: number) => void): Promise<void> {
  if (!hasCache() || mediaAccessOf(lib)?.keeps === false) return;
  const list = media.filter((m) => m.file !== undefined);
  const total = list.reduce((n, m) => n + (m.file?.pieces ?? 0) + 1, 0);
  let done = 0;
  void (navigator.storage?.persist?.() ?? Promise.resolve(false)).catch(() => false);
  for (const m of list) {
    const o = await openMedia(lib, m);
    const cache = await caches.open(mediaCacheName(o.libraryId));
    await cache.put(mediaCacheUrl(o.fileId, 'head'), new Response(o.start as BlobPart, { headers: { 'X-Epoch': String(o.epoch), 'Content-Type': 'application/octet-stream' } }));
    onProgress?.(++done, total);
    for (let i = 0; i < o.layout.pieces; i++) {
      if ((await cache.match(mediaCacheUrl(o.fileId, i))) === undefined) {
        const sealed = await fetchSealedPiece(o, i);
        await cache.put(mediaCacheUrl(o.fileId, i), new Response(sealed as BlobPart, { headers: { 'Content-Type': 'application/octet-stream' } }));
      }
      onProgress?.(++done, total);
    }
  }
}

/** Wie viel eines Mediums das Gerät hält: Stücke (mit dem Kopf) und alle. */
export async function offlineState(lib: CogitaLibrary, media: MediaDoc): Promise<{ readonly kept: number; readonly total: number }> {
  const file = media.file;
  if (file === undefined || !hasCache()) return { kept: 0, total: 0 };
  const cache = await caches.open(mediaCacheName(file.library ?? lib.libraryId));
  let kept = (await cache.match(mediaCacheUrl(file.file, 'head'))) === undefined ? 0 : 1;
  for (let i = 0; i < file.pieces; i++) if ((await cache.match(mediaCacheUrl(file.file, i))) !== undefined) kept += 1;
  return { kept, total: file.pieces + 1 };
}

/** Was nicht mehr gehalten werden soll, fort — alles ausser den Dateien in `keep` (ohne `keep`: alles der Baza). */
export async function dropOffline(lib: CogitaLibrary, keep: readonly MediaDoc[] = []): Promise<void> {
  if (!hasCache()) return;
  const keepIds = new Set(keep.map((m) => m.file?.file).filter((x): x is string => x !== undefined));
  const cache = await caches.open(mediaCacheName(lib.libraryId));
  for (const request of await cache.keys()) {
    const fileId = request.url.startsWith(MEDIA_CACHE_ORIGIN) ? request.url.slice(MEDIA_CACHE_ORIGIN.length).split('/')[0] ?? '' : '';
    if (!keepIds.has(fileId)) await cache.delete(request);
  }
}

/** 2026-12-20 — genau diese Medien nicht mehr halten (eine ganze Welt geht vom Gerät, `worldOffline.ts`); die anderen bleiben. */
export async function dropMedia(lib: CogitaLibrary, media: readonly MediaDoc[]): Promise<void> {
  if (!hasCache()) return;
  for (const { file } of media) {
    if (file === undefined) continue;
    const cache = await caches.open(mediaCacheName(file.library ?? lib.libraryId));
    await cache.delete(mediaCacheUrl(file.file, 'head'));
    for (let i = 0; i < file.pieces; i++) await cache.delete(mediaCacheUrl(file.file, i));
  }
}

/**
 * Die Medien einer Geschichte: eines Odcinek (mit seinem gebundenen Ablauf) oder eines Ablaufs allein (`episode` null) — als Docs,
 * ohne Doppelte, nur die mit einer Datei. `flowId`: der Ablauf, wenn der Aufrufer ihn schon kennt (sonst aus der Bindung).
 */
export function storyMediaDocs(lib: CogitaLibrary, episode: Pick<Episode, 'id' | 'media' | 'segments' | 'flow'> | null, flowId?: string | null): MediaDoc[] {
  const flow = flowId ?? (episode === null ? undefined : episodeBindingsOf(lib).byEpisode.get(episode.id)) ?? null;
  const doc = flow === null ? undefined : lib.docs('flow').find((d) => d.id === flow);
  const graph = doc === undefined ? null : readGraph((doc.data as { graph?: unknown }).graph, true);
  const refs = episodeMediaRefs(episode ?? { segments: [] }, graph, lookupOfLib(lib));
  const out = new Map<string, MediaDoc>();
  for (const ref of refs) {
    const m = mediaDocOf(lib, ref);
    if (m !== null && m.file !== undefined && !out.has(m.id)) out.set(m.id, m);
  }
  return [...out.values()];
}

/**
 * Die Medien einer Geschichte bereithalten, wenn sie gewünscht ist (`settings.offline` nennt den Odcinek, den Ablauf oder eines
 * seiner Medien). Gibt zurück, ob gehalten wird.
 */
export async function keepStoryOffline(
  lib: CogitaLibrary, episode: Pick<Episode, 'id' | 'media' | 'segments' | 'flow'> | null, flowId?: string | null,
  onProgress?: (done: number, total: number) => void
): Promise<boolean> {
  const docs = storyMediaDocs(lib, episode, flowId);
  const flow = flowId ?? (episode === null ? undefined : episodeBindingsOf(lib).byEpisode.get(episode.id)) ?? '';
  if (docs.length === 0 || !offlineWanted(lib, [episode?.id ?? '', flow, ...docs.map((d) => d.id)])) return false;
  await keepOffline(lib, docs, onProgress);
  return true;
}
