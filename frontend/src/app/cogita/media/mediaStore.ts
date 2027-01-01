/**
 * 2026-12-11 — MEDIEN DER BAZA: hochladen, abspielen, prüfen (documentation/cogita-layers/DESIGN.md §5, D5–D7, D23).
 *
 * <b>Hochladen</b>: im Browser gemessen (`probeMedia`: Dauer, Art, Grösse), Stück für Stück versiegelt (`mediaSeal.ts` `pieceFor`: 1 MiB and more,
 * der Schlüssel der Datei aus dem jüngsten Epochenschlüssel des Bereichs) und einzeln geschickt —
 * `PUT /workspace/library/{id}/media/{fileId}/part/{n}` (n = 0 der Kopf, 1… die Stücke; jedes bis zu dreimal), dann
 * `POST …/finish?epoch&parts`: der Dienst setzt sie zu EINER versiegelten Datei zusammen, eine Zeile `app.library_file` wie jede
 * Datei der Bibliothek (Quote wie bisher, höchstens 500 MB je Medium).
 *
 * <b>Abspielen</b>: der Kopf wird mit `Range` geholt und geöffnet; dann bekommt der Service Worker (`media-sw.js`) den Schlüssel
 * DIESER Datei und beantwortet die Bereichsanfragen von `<audio>`/`<video>` Stück für Stück (nie die ganze Datei im Speicher).
 * Ohne Service Worker (alte WebView, privater Modus): bis 100 MB ganz geöffnet als Blob, darüber eine Meldung (D6).
 *
 * <b>Schlüssel</b>: aus dem Zusammenhang der Baza (`CogitaContext`: `keyOf`, `keyIn`, der Platz), den `MediaPlayer` und
 * `MediaUpload` hier anmelden (`useMediaAccess` in `MediaPlayer.tsx`); sonst aus dem Speicher der Bibliothek selbst (Konto, Link, Platz).
 */

import { forgetOnLeaving } from '../../core/leaving';
import { t } from '../../core/i18n';
import { newId } from '../../core/ids';
import { API, call, LINKS_HEADER, Unreachable, WorkspaceError } from '../../core/session';
import { heldProofs } from '../../links/linkAccess';
import { spaceRefusal } from '../files';
import type { MediaDoc, PiecedRef } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import {
  fileKeyFor, HEAD_MAX, headEnd, isPieced, MEDIA_MAX, mediaCacheName, mediaCacheUrl, openMediaHead, openMediaPiece,
  pieceFor, pieceSpan, piecesFor, sealMediaHead, sealMediaPiece, type FileKey, type MediaLayout
} from './mediaSeal';
import { cleanSvgFile } from './svgClean';
import { mediaTypeOf, mimeOf } from './mime';
import type { MediaRef } from '../schema';

export { keepOffline, dropOffline, offlineWanted, offlineState, storyMediaDocs, keepStoryOffline, keepFileOffline, fileOfflineState, dropFileOffline } from './mediaOffline';
export { packCourse, readPackage, packageText } from './mediaPackage';

/** Was beim Hochladen im Browser gemessen wird (nie aus einem Import übernommen). */
export interface MediaProbe {
  readonly duration: number | null;
  readonly mime: string;
  readonly size: number;
  /** Bei einem Bild (2026-12-13): Pixel, wenn der Browser es öffnen konnte. Nicht im Doc gespeichert. */
  readonly width?: number;
  readonly height?: number;
}

/** Ob ein Medium da ist und sich öffnen lässt (`layer.mediaMissing`, `layer.mediaUnreadable`). */
export type MediaState = 'ok' | 'missing' | 'unreadable';

/** So gross darf ein Medium ohne Service Worker sein (ganz im Speicher geöffnet). */
const BLOB_MAX = 100 * 1024 * 1024;

/* -- Schlüssel ------------------------------------------------------------------------------------------------------------- */

/** Woher die Schlüssel kommen — aus dem Zusammenhang der Baza. */
export interface MediaAccess {
  readonly keyOf: (epoch: number) => Promise<Uint8Array | undefined>;
  readonly keyIn?: (areaId: string, epoch: number) => Promise<Uint8Array | undefined>;
  /** Ein Platz, über den gelesen wird (ein Mensch ohne Konto). */
  readonly seat?: string;
  /** Darf das Gerät etwas behalten (nicht im strengen Betrieb „tab")? */
  readonly keeps?: boolean;
}

const access = new WeakMap<CogitaLibrary, MediaAccess>();

/** Den Zugang anmelden — `MediaPlayer`/`MediaUpload` tun es aus `CogitaContext`; wer ausserhalb rechnet, darf es selbst. */
export function rememberMediaAccess(lib: CogitaLibrary, a: MediaAccess): void { access.set(lib, a); }

export const mediaAccessOf = (lib: CogitaLibrary): MediaAccess | undefined => access.get(lib);

/*
 * Der Speicher der Bibliothek kennt die Schlüssel (Konto, Link, Platz: `keysOf`, zum Schreiben `writeKeyNow`). Ohne angemeldeten
 * Zugang (eine Prüfung, ein Import ausserhalb einer Ansicht) wird er gefragt.
 */
async function keyFor(lib: CogitaLibrary, libraryId: string, epoch: number): Promise<Uint8Array | undefined> {
  const a = access.get(lib);
  const area = lib.areaOf(libraryId) ?? lib.areaId;
  if (area !== lib.areaId) return a?.keyIn?.(area, epoch);
  const fromCtx = await a?.keyOf(epoch).catch(() => undefined);
  if (fromCtx !== undefined) return fromCtx;
  return (await lib.store.keysOf([epoch]).catch(() => new Map<number, Uint8Array>())).get(epoch);
}

async function writeKeyOf(lib: CogitaLibrary): Promise<{ epoch: number; key: Uint8Array }> {
  if (!lib.writes) throw new WorkspaceError(t('cogitaMedia.errors.readOnly'));
  return lib.store.writeKeyNow();
}

/* -- Messen ---------------------------------------------------------------------------------------------------------------- */

export { MEDIA_EXTENSIONS, mimeOf, mediaTypeOf } from './mime';

/** Ein Dateiname ohne Pfad und Steuerzeichen. */
export function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (clean === '' ? 'media' : clean).slice(0, 200);
}

/** Breite und Höhe eines Bildes (über ein losgelöstes `<img>`); `null`, wenn es sich nicht öffnen lässt. */
async function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => resolve(null), 10000);
      img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : null); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Dauer, Art und Grösse einer Datei (über ein losgelöstes Medienelement); bei einem Bild Breite und Höhe, wenn es sich öffnen lässt. */
export async function probeMedia(file: File): Promise<MediaProbe> {
  const mime = mimeOf(file.name, file.type);
  const size = file.size;
  const kind = mediaTypeOf(mime);
  if (kind === 'image') {
    const box = await imageSize(file).catch(() => null);
    return { duration: null, mime, size, ...(box === null ? {} : box) };
  }
  if ((kind !== 'audio' && kind !== 'video') || typeof document === 'undefined') return { duration: null, mime, size };
  const url = URL.createObjectURL(file);
  try {
    const duration = await new Promise<number | null>((resolve) => {
      const el = document.createElement(kind);
      const done = (d: number | null) => { clearTimeout(timer); el.removeAttribute('src'); el.load(); resolve(d); };
      const timer = setTimeout(() => done(null), 15000);
      el.preload = 'metadata';
      el.muted = true;
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration)) { done(el.duration); return; }
        /* Manche Dateien (WebM aus einem Rekorder) nennen ihre Dauer erst, wenn man ans Ende springt. */
        el.ondurationchange = () => { if (Number.isFinite(el.duration) && el.duration > 0) done(el.duration); };
        el.currentTime = 1e9;
      };
      el.onerror = () => done(null);
      el.src = url;
    });
    return { duration: duration === null ? null : Math.round(duration * 1000) / 1000, mime, size };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* -- Hochladen ------------------------------------------------------------------------------------------------------------- */

const mediaPath = (libraryId: string, fileId: string) => `/workspace/library/${encodeURIComponent(libraryId)}/media/${encodeURIComponent(fileId)}`;

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
});

/** Ein Stück hinauf — bis zu dreimal (ein abgebrochenes Stück darf einfach noch einmal kommen; der Dienst ersetzt es). */
async function putPart(libraryId: string, fileId: string, n: number, bytes: Uint8Array, signal?: AbortSignal, reach?: number): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      await call(`${mediaPath(libraryId, fileId)}/part/${n}${reach === undefined ? '' : `?reach=${reach}`}`, { method: 'PUT', body: new Blob([bytes as BlobPart]), ...(signal === undefined ? {} : { signal }) }, { 'Content-Type': 'application/octet-stream' });
      return;
    } catch (error) {
      /* Nur wenn der Dienst nicht antwortete — ein Nein des Dienstes (Quote, Grösse, Recht) gilt. */
      if (attempt >= 2 || signal?.aborted === true || !(error instanceof Unreachable)) throw spaceRefusal(error);
      await pause(1000 * (attempt + 1), signal);
    }
  }
}

/**
 * Eine Datei versiegelt in Stücken hochladen; gibt das Medium mit `file`, `duration`, `mime`, `size` (noch nicht gespeichert:
 * `id` ist leer — wer es braucht, speichert `mediaJson(…)` als Doc `media`). `onProgress(bytes, alle)`.
 */
export async function uploadMedia(lib: CogitaLibrary, given: File, onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<MediaDoc> {
  if (given.size > MEDIA_MAX) throw new WorkspaceError(t('cogitaMedia.errors.tooBig', { mb: MEDIA_MAX / 1024 / 1024 }));
  /* 2026-12-13 — ein SVG wird vor dem Versiegeln bereinigt (`svgClean.ts`); ist es keines, geht es nicht hinauf. */
  let file = given;
  if (mimeOf(given.name, given.type) === 'image/svg+xml') {
    const cleaned = await cleanSvgFile(given);
    if (cleaned === null) throw new WorkspaceError(t('cogitaMedia.errors.badSvg'));
    file = cleaned.file;
  }
  const probe = await probeMedia(file);
  const ref = await uploadPieces(lib.libraryId, await writeKeyOf(lib), file, onProgress, signal, probe);
  return { id: '', name: ref.name ?? cleanName(file.name), mime: probe.mime, duration: probe.duration, size: file.size, file: ref };
}

/**
 * 2026-12-23 — EINE DATEI IN STÜCKEN HINAUF, ohne Baza: unter dem jüngsten Schlüssel `newest` einer Bibliothek (`LibraryStore.upload`
 * für Ton und Film über 50 MB). Zurück der Verweis mit `pieced`, `piece`, `pieces` — er gehört so, wie er ist, in ein Feld.
 */
export async function uploadPieces(
  libraryId: string, newest: { epoch: number; key: Uint8Array }, file: File,
  onProgress?: (done: number, total: number) => void, signal?: AbortSignal, measured?: MediaProbe, reach?: number
): Promise<PiecedRef> {
  if (file.size > MEDIA_MAX) throw new WorkspaceError(t('cogitaMedia.errors.tooBig', { mb: MEDIA_MAX / 1024 / 1024 }));
  const probe = measured ?? await probeMedia(file);
  const fileId = newId();
  const k = await fileKeyFor(newest.key, fileId);
  const name = cleanName(file.name);
  const piece = pieceFor(file.size);
  const pieces = piecesFor(file.size, piece);
  onProgress?.(0, file.size);
  await putPart(libraryId, fileId, 0, await sealMediaHead(k, { name, type: probe.mime, size: file.size, duration: probe.duration }, piece), signal, reach);
  for (let i = 0; i < pieces; i++) {
    const plain = new Uint8Array(await file.slice(i * piece, Math.min(file.size, (i + 1) * piece)).arrayBuffer());
    await putPart(libraryId, fileId, i + 1, await sealMediaPiece(k, i, pieces, plain), signal, reach);
    onProgress?.(Math.min(file.size, (i + 1) * piece), file.size);
  }
  await finishPieces(libraryId, fileId, newest.epoch, pieces + 1, signal, reach);
  return { file: fileId, type: mediaTypeOf(probe.mime), name, mime: probe.mime, library: libraryId, pieced: true, piece, pieces };
}

/** Zusammensetzen lassen — ein abgebrochenes `finish` darf noch einmal kommen (der Dienst sagt dann `already`). */
async function finishPieces(libraryId: string, fileId: string, epoch: number, parts: number, signal?: AbortSignal, reach?: number): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      await call(`${mediaPath(libraryId, fileId)}/finish?epoch=${epoch}&parts=${parts}${reach === undefined ? '' : `&reach=${reach}`}`, { method: 'POST', ...(signal === undefined ? {} : { signal }) });
      return;
    } catch (error) {
      if (attempt >= 2 || signal?.aborted === true || !(error instanceof Unreachable)) throw spaceRefusal(error);
      await pause(1000 * (attempt + 1), signal);
    }
  }
}

/** Ein hochgeladenes Medium wieder fort (die Datei; das Doc bleibt Sache des Aufrufers). */
export const removeMediaFile = (libraryId: string, fileId: string): Promise<{ deleted: boolean }> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/file/${encodeURIComponent(fileId)}`, { method: 'DELETE' });

/* -- Öffnen ---------------------------------------------------------------------------------------------------------------- */

/** Woher die versiegelte Datei kommt (Adresse, Köpfe), und ihr geöffneter Kopf. */
export interface OpenedMedia {
  readonly libraryId: string;
  readonly fileId: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly credentials: RequestCredentials;
  readonly key: FileKey;
  readonly layout: MediaLayout;
  readonly epoch: number;
  /** Der Anfang, versiegelt (für den Cache des Geräts). */
  readonly start: Uint8Array;
}

class MissingMedia extends Error {}

const opened = new Map<string, Promise<OpenedMedia>>();

const ownerOf = (lib: CogitaLibrary, media: MediaDoc): string => (media.file === undefined ? lib.libraryId : lib.fileOwner(media.file));

async function cachedHead(libraryId: string, fileId: string): Promise<{ bytes: Uint8Array; epoch: number | null } | null> {
  if (typeof caches === 'undefined') return null;
  const hit = await caches.open(mediaCacheName(libraryId)).then((c) => c.match(mediaCacheUrl(fileId, 'head'))).catch(() => undefined);
  if (hit === undefined) return null;
  const epoch = Number(hit.headers.get('X-Epoch'));
  return { bytes: new Uint8Array(await hit.arrayBuffer()), epoch: Number.isInteger(epoch) && epoch > 0 ? epoch : null };
}

/** Den Anfang holen — als Konto/Link, über einen Platz, sonst die Hülle einer öffentlichen Baza; ohne Netz aus dem Cache. */
async function fetchHead(seat: string | undefined, libraryId: string, fileId: string): Promise<{ url: string; headers: Record<string, string>; credentials: RequestCredentials; bytes: Uint8Array; epoch: number | null }> {
  const lid = encodeURIComponent(libraryId);
  const fid = encodeURIComponent(fileId);
  const tries: { url: string; headers: Record<string, string>; credentials: RequestCredentials }[] = [];
  if (seat !== undefined) tries.push({ url: `${API}/seat/${encodeURIComponent(seat)}/library/${lid}/file/${fid}`, headers: {}, credentials: 'include' });
  else {
    const links = await heldProofs().catch(() => [] as string[]);
    tries.push({ url: `${API}/workspace/library/${lid}/file/${fid}`, headers: links.length > 0 ? { [LINKS_HEADER]: links.join(',') } : {}, credentials: 'include' });
    tries.push({ url: `${API}/library/${lid}/file/${fid}/sealed`, headers: {}, credentials: 'omit' });
  }
  let reached = false;
  for (const one of tries) {
    const response = await fetch(one.url, { credentials: one.credentials, headers: { ...one.headers, Range: `bytes=0-${HEAD_MAX - 1}` } }).catch(() => null);
    if (response === null) continue;
    reached = true;
    if (!response.ok) continue;
    const epoch = Number(response.headers.get('X-Epoch'));
    const all = new Uint8Array(await response.arrayBuffer());
    return { ...one, bytes: all.subarray(0, Math.min(all.length, HEAD_MAX)), epoch: Number.isInteger(epoch) && epoch > 0 ? epoch : null };
  }
  const kept = await cachedHead(libraryId, fileId);
  if (kept !== null) return { ...tries[0]!, bytes: kept.bytes, epoch: kept.epoch };
  if (reached) throw new MissingMedia();
  throw new WorkspaceError(t('cogitaMedia.errors.offline'));
}

/** Woher die Schlüssel einer Epoche kommen. */
export type EpochKeys = (epoch: number) => Promise<Uint8Array | undefined>;

async function openHead(lib: CogitaLibrary, media: MediaDoc): Promise<OpenedMedia> {
  const ref = media.file;
  if (ref === undefined) throw new MissingMedia();
  const libraryId = ownerOf(lib, media);
  return openHeadWith(libraryId, ref, (epoch) => keyFor(lib, libraryId, epoch), access.get(lib)?.seat);
}

async function openHeadWith(libraryId: string, ref: MediaRef, keyOf: EpochKeys, seat?: string): Promise<OpenedMedia> {
  const got = await fetchHead(seat, libraryId, ref.file);
  if (!isPieced(got.bytes) || headEnd(got.bytes) > got.bytes.length) throw new Error('media: head');
  /* Die Epoche sagt der Dienst (`X-Epoch`); sagt er sie nicht, die gehaltenen der Reihe nach, die jüngste zuerst. */
  const epochs: number[] = [];
  if (got.epoch !== null) epochs.push(got.epoch);
  else for (let e = 32; e >= 1; e--) epochs.push(e);
  for (const epoch of epochs) {
    const epochKey = await keyOf(epoch).catch(() => undefined);
    if (epochKey === undefined) continue;
    const key = await fileKeyFor(epochKey, ref.file);
    const layout = await openMediaHead(key, got.bytes).catch(() => null);
    if (layout !== null) {
      return { libraryId, fileId: ref.file, url: got.url, headers: got.headers, credentials: got.credentials, key, layout, epoch, start: got.bytes.slice(0, layout.start) };
    }
  }
  throw new Error('media: key');
}

/** Den Kopf eines Mediums öffnen — einmal je Tab und Datei (ein Fehler wird nicht gemerkt). */
export function openMedia(lib: CogitaLibrary, media: MediaDoc): Promise<OpenedMedia> {
  return openOnce(`${ownerOf(lib, media)}:${media.file?.file ?? media.id}`, () => openHead(lib, media));
}

function openOnce(slot: string, make: () => Promise<OpenedMedia>): Promise<OpenedMedia> {
  let found = opened.get(slot);
  if (found === undefined) {
    found = make();
    opened.set(slot, found);
    found.catch(() => opened.delete(slot));
  }
  return found;
}

/** 2026-12-23 — eine Datei in Stücken einer Bibliothek ohne Baza (`LibraryStore`): ihr Kopf, mit den Schlüsseln, die der Speicher hält. */
export const openPieced = (libraryId: string, ref: MediaRef, keyOf: EpochKeys, seat?: string): Promise<OpenedMedia> =>
  openOnce(`${seat ?? ''}:${libraryId}:${ref.file}`, () => openHeadWith(libraryId, ref, keyOf, seat));

export { isPiecedRef } from './fileLimit';

/** Ein Stück, versiegelt: aus dem Cache des Geräts, sonst vom Dienst mit `Range`. */
export async function fetchSealedPiece(o: OpenedMedia, i: number, signal?: AbortSignal): Promise<Uint8Array> {
  if (typeof caches !== 'undefined') {
    const hit = await caches.open(mediaCacheName(o.libraryId)).then((c) => c.match(mediaCacheUrl(o.fileId, i))).catch(() => undefined);
    if (hit !== undefined) return new Uint8Array(await hit.arrayBuffer());
  }
  const span = pieceSpan(o.layout, i);
  let response: Response;
  try {
    response = await fetch(o.url, { credentials: o.credentials, headers: { ...o.headers, Range: `bytes=${span.from}-${span.from + span.length - 1}` }, ...(signal === undefined ? {} : { signal }) });
  } catch {
    throw new WorkspaceError(t('cogitaMedia.errors.offline'));
  }
  if (!response.ok) throw new WorkspaceError(t('cogitaMedia.errors.unreadable'));
  const bytes = new Uint8Array(await response.arrayBuffer());
  const piece = response.status === 206 ? bytes : bytes.subarray(span.from, span.from + span.length);
  if (piece.length !== span.length) throw new WorkspaceError(t('cogitaMedia.errors.unreadable'));
  return piece;
}

/** Die ganze Datei geöffnet, Stück für Stück (Export, Abspielen ohne Service Worker). */
export async function mediaBlob(lib: CogitaLibrary, media: MediaDoc, onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<Blob> {
  return blobOf(await openMedia(lib, media), onProgress, signal);
}

/** 2026-12-23 — dasselbe für eine Datei in Stücken einer Bibliothek (Kopieren, Veröffentlichen, Herunterladen). */
export async function piecedBlob(libraryId: string, ref: MediaRef, keyOf: EpochKeys, onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<Blob> {
  return blobOf(await openPieced(libraryId, ref, keyOf), onProgress, signal);
}

async function blobOf(o: OpenedMedia, onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<Blob> {
  const parts: BlobPart[] = [];
  for (let i = 0; i < o.layout.pieces; i++) {
    parts.push(await openMediaPiece(o.key, i, o.layout.pieces, await fetchSealedPiece(o, i, signal)) as BlobPart);
    onProgress?.(i + 1, o.layout.pieces);
  }
  return new Blob(parts, { type: o.layout.head.type });
}

/* -- Der Service Worker ---------------------------------------------------------------------------------------------------- */

interface StreamReg {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly credentials: RequestCredentials;
  readonly fileId: string;
  readonly key: Uint8Array;
  readonly layout: MediaLayout;
  readonly cache?: string;
}

const streams = new Map<string, StreamReg>();
let worker: Promise<ServiceWorker | null> | null = null;

const canWork = (): boolean =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && window.isSecureContext && typeof ReadableStream !== 'undefined';

/** Den Worker anmelden (einmal) und warten, bis er diese Seite steuert — `null`: es geht nicht. */
function mediaWorker(): Promise<ServiceWorker | null> {
  if (worker !== null) return worker;
  worker = (async () => {
    if (!canWork()) return null;
    const sw = navigator.serviceWorker;
    /* Ein geweckter Worker kennt einen Strom nicht mehr — er fragt die Seite, die ihn spielt. */
    sw.addEventListener('message', (e: MessageEvent) => {
      const data = e.data as { type?: unknown; stream?: unknown } | null;
      if (data?.type !== 'media-need' || typeof data.stream !== 'string') return;
      e.ports[0]?.postMessage({ reg: streams.get(data.stream) ?? null });
    });
    await sw.register(new URL('media-sw.js', document.baseURI).href, { scope: './' });
    await sw.ready;
    if (sw.controller === null) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 4000);
        sw.addEventListener('controllerchange', () => { clearTimeout(timer); resolve(); }, { once: true });
      });
    }
    return sw.controller;
  })().catch(() => null);
  return worker;
}

const talk = (to: ServiceWorker, message: unknown): Promise<boolean> => new Promise((resolve) => {
  const channel = new MessageChannel();
  const timer = setTimeout(() => resolve(false), 4000);
  channel.port1.onmessage = (m) => { clearTimeout(timer); channel.port1.close(); resolve((m.data as { ok?: unknown } | null)?.ok === true); };
  to.postMessage(message, [channel.port2]);
});

const streamId = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** 2026-12-13 — warum `mediaSource` nicht ging (der Ton einer Geschichte meldet es weiter); weiterhin ein `WorkspaceError`. */
export class MediaSourceError extends WorkspaceError {
  constructor(readonly reason: 'missing' | 'unreadable' | 'offline', message: string) {
    super(message);
  }
}

/** Eine Adresse, die `<audio>`/`<video>`/`<img>` abspielen/zeigen (über den Service Worker, sonst ein Blob); `release` gibt sie frei. */
export async function mediaSource(lib: CogitaLibrary, media: MediaDoc): Promise<{ readonly url: string; release(): void }> {
  if (media.file === undefined) throw new MediaSourceError('missing', t('cogitaMedia.errors.noFile'));
  let o: OpenedMedia;
  try {
    o = await openMedia(lib, media);
  } catch (error) {
    if (error instanceof WorkspaceError) throw new MediaSourceError('offline', error.message);
    throw new MediaSourceError(error instanceof MissingMedia ? 'missing' : 'unreadable', t(error instanceof MissingMedia ? 'cogitaMedia.errors.missing' : 'cogitaMedia.errors.unreadable'));
  }
  return sourceOf(o, () => mediaBlob(lib, media));
}

/** Wer eine Adresse aus `sourceOf` bekam, gibt sie hiermit frei (`releaseSource`). */
const releasers = new Map<string, () => void>();

/**
 * 2026-12-23 — EINE DATEI IN STÜCKEN EINER BIBLIOTHEK ABSPIELEN (`LibraryStore.openFile`, der Spieler eines Kazanie): über den
 * Service Worker in Bereichen — springen holt nur die Stücke an der Stelle —, ohne ihn bis 100 MB als Blob. Auch ohne Konto
 * (die Schlüssel, die der Speicher hält; die Hülle einer öffentlichen Bibliothek). `null`: sie lässt sich nicht öffnen.
 */
export async function piecedSource(libraryId: string, ref: MediaRef, keyOf: EpochKeys, seat?: string): Promise<{ readonly url: string; release(): void } | null> {
  const o = await openPieced(libraryId, ref, keyOf, seat).catch(() => null);
  if (o === null) return null;
  return sourceOf(o, () => blobOf(o)).catch(() => null);
}

/**
 * 2026-12-25 — run `run` the first time an `<audio>`/`<video>` with this address really plays (`LibraryStore.openFile`: the
 * recording then stays on this device, `keepFileOffline`), never only because a page opened it. Forgotten on release.
 */
export function keepOnFirstPlay(url: string, run: () => Promise<unknown>): void {
  keepOnPlay.set(url, () => run().then(() => undefined, () => undefined));
}

const keepOnPlay = new Map<string, () => Promise<void>>();
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  /* `play` does not bubble: listen while it goes down. */
  document.addEventListener('play', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLMediaElement)) return;
    const run = keepOnPlay.get(el.currentSrc) ?? keepOnPlay.get(el.src);
    if (run === undefined) return;
    keepOnPlay.delete(el.currentSrc);
    keepOnPlay.delete(el.src);
    void run();
  }, true);
}

/** Eine Adresse wieder freigeben (der Strom beim Service Worker, oder der Blob) — eine unbekannte: nichts. */
export function releaseSource(url: string): void {
  keepOnPlay.delete(url);
  const release = releasers.get(url);
  if (release !== undefined) release();
}

async function sourceOf(o: OpenedMedia, whole: () => Promise<Blob>): Promise<{ readonly url: string; release(): void }> {
  const sw = await mediaWorker();
  if (sw !== null) {
    const stream = streamId();
    const reg: StreamReg = {
      url: o.url, headers: o.headers, credentials: o.credentials, fileId: o.fileId, key: o.key.key, layout: o.layout,
      ...(typeof caches === 'undefined' ? {} : { cache: mediaCacheName(o.libraryId) })
    };
    streams.set(stream, reg);
    if (await talk(sw, { type: 'media-register', stream, reg })) {
      const url = new URL(`media-stream/${stream}`, document.baseURI).href;
      const release = () => { releasers.delete(url); keepOnPlay.delete(url); streams.delete(stream); void talk(sw, { type: 'media-release', stream }); };
      releasers.set(url, release);
      return { url, release };
    }
    streams.delete(stream);
  }
  if (o.layout.head.size > BLOB_MAX) throw new WorkspaceError(t('cogitaMedia.errors.needsWorker', { mb: BLOB_MAX / 1024 / 1024 }));
  const url = URL.createObjectURL(await whole());
  const release = () => { releasers.delete(url); keepOnPlay.delete(url); URL.revokeObjectURL(url); };
  releasers.set(url, release);
  return { url, release };
}

/** Ist die Datei da, und öffnet sich ihr Kopf? (Ohne Netz und ohne Abschrift: `unreadable` — nicht zu sagen.) */
export async function mediaReadable(lib: CogitaLibrary, media: MediaDoc): Promise<MediaState> {
  if (media.file === undefined) return 'missing';
  try {
    await openMedia(lib, media);
    return 'ok';
  } catch (error) {
    return error instanceof MissingMedia ? 'missing' : 'unreadable';
  }
}

/** Grösse eines Mediums in Worten („3,2 MB"). */
export function sizeLabel(bytes: number | null, locale?: string): string {
  if (bytes === null) return '';
  if (bytes >= 1024 * 1024) return t('cogitaMedia.size.mb', { n: (bytes / 1024 / 1024).toLocaleString(locale, { maximumFractionDigits: 1 }) });
  return t('cogitaMedia.size.kb', { n: Math.max(1, Math.round(bytes / 1024)).toLocaleString(locale) });
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  for (const release of [...releasers.values()]) release(); releasers.clear(); keepOnPlay.clear(); streams.clear(); opened.clear();
});
