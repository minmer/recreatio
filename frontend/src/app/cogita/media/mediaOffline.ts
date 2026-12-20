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
import { mediaCacheName, mediaCacheUrl, MEDIA_CACHE_ORIGIN } from './mediaSeal';
import { fetchSealedPiece, mediaAccessOf, openMedia } from './mediaStore';

const hasCache = (): boolean => typeof caches !== 'undefined';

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
