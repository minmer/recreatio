/**
 * 2026-12-11 — MEDIEN IN STÜCKEN, VERSIEGELT (documentation/cogita-layers/DESIGN.md §5, D5/D6) — rein, ohne Netz und ohne
 * Sitzung: die Seite (`mediaStore.ts`), der Service Worker (`src/mediaSw.ts`) und die Prüfung (`app-media-check.mjs`) bündeln
 * dieselbe Datei. Darum importiert sie nur den Kernel (`core/crypto.ts`) — keine Routen, keine Sitzung.
 *
 * Die Gestalt ist die der grossen Dateilinks (`phone/shareSeal.ts`, Fassung 2 „RCP2"), Stück für Stück übernommen:
 *
 *   "RCP2"  4 Bytes Länge (big-endian)  Kopf (versiegelt: {v:2,name,type,size,piece,pieces,duration})
 *   Stück 0  Stück 1  …  Stück n−1      je versiegelt (AES-256-GCM des Kernels); jedes ausser dem letzten gleich lang
 *
 * Kein zweites Verfahren: dieselben Hüllen (`seal`/`open`), dieselben Schlüssel des Bereichs (die jüngste Epoche, wie jede Datei
 * der Bibliothek), dieselbe Zeile `app.library_file`. Neu ist nur die Verengung je Datei —
 * `HKDF(Epochenschlüssel, "recreatio:v1:media-file:<fileId>")` —, damit der Service Worker einen Schlüssel hält, der genau EINE
 * Datei öffnet, nie den Bereich. Das Etikett (AAD) nennt die Datei und die Nummer des Stücks, das letzte eigens: kein Stück lässt
 * sich verschieben, tauschen oder abschneiden, ohne dass das Öffnen scheitert.
 */

import { aad, derive, Field, KEY_SIZE, open, seal } from '../../core/crypto';

/**
 * The smallest piece (unsealed). 2026-12-25: EVERY recording goes up in pieces, and a piece is small, so playing and jumping start
 * after about one piece (1 MiB ≈ 2 minutes of speech at 64 kb/s). Files stored before keep their piece size in their head.
 */
export const MEDIA_PIECE = 1024 * 1024;

/** The service takes a head and at most this many pieces (`MaxMediaParts` = 200 in `Library.Media.cs`). */
export const MEDIA_PIECES_MAX = 199;

const PIECE_STEP = 64 * 1024;

/**
 * The size of a piece for a file of `size` bytes: `max(1 MiB, size ÷ 199 rounded up to 64 KiB)`. 9 MB → nine pieces of 1 MiB;
 * 500 MB → 196 pieces of 2.56 MiB. The head carries it, so every reader (worker, device cache, checks) follows it.
 */
export const pieceFor = (size: number): number =>
  Math.max(MEDIA_PIECE, Math.ceil(Math.max(0, size) / MEDIA_PIECES_MAX / PIECE_STEP) * PIECE_STEP);

/** So gross darf ein Medium sein (unversiegelt, D7) — lange Filme gehören in Segmente. */
export const MEDIA_MAX = 500 * 1024 * 1024;

/** Was eine Hülle des Kernels zu ihrem Inhalt dazutut: Kopf (20), Nonce (12), Tag (16). */
export const SEAL_OVERHEAD = 48;

/** So lang darf der Anfang (Kennzeichen, Länge, versiegelter Kopf) höchstens sein. */
export const HEAD_MAX = 65536;

const PIECED = [0x52, 0x43, 0x50, 0x32];

/**
 * Der Cache des Geräts für Bazy, die ohne Netz gehalten werden (D23): versiegelte Stücke, nie offene Bytes. Die Adressen sind
 * nur Schlüssel des Caches (`<ursprung><fileId>/<stück>`, der Anfang als `head`) — kein Server liegt dahinter.
 */
export const MEDIA_CACHE_ORIGIN = 'https://media-cache.recreatio.invalid/';
export const mediaCacheName = (libraryId: string): string => `rc-media-${libraryId}`;
export const mediaCacheUrl = (fileId: string, i: number | 'head'): string => `${MEDIA_CACHE_ORIGIN}${fileId}/${i}`;

/** Was im versiegelten Kopf steht — und schon beim Hochladen gemessen wurde (Prüfungen brauchen nichts zu dekodieren). */
export interface MediaHead {
  readonly name: string;
  /** Die Art der Datei (`audio/mpeg`). */
  readonly type: string;
  /** Bytes der unversiegelten Datei. */
  readonly size: number;
  /** Sekunden; `null`, wenn der Browser sie nicht messen konnte. */
  readonly duration: number | null;
}

/** Wie eine versiegelte Datei aufgeteilt ist. */
export interface MediaLayout {
  readonly head: MediaHead;
  readonly piece: number;
  readonly pieces: number;
  /** Wo das erste Stück beginnt (= Länge des Anfangs). */
  readonly start: number;
}

/** Der Schlüssel EINER Datei, abgeleitet vom Epochenschlüssel des Bereichs. */
export interface FileKey {
  readonly fileId: string;
  readonly key: Uint8Array;
}

export async function fileKeyFor(epochKey: Uint8Array, fileId: string): Promise<FileKey> {
  if (epochKey.length !== KEY_SIZE) throw new Error('media: key size');
  return { fileId, key: await derive(epochKey, `recreatio:v1:media-file:${fileId}`, KEY_SIZE) };
}

const headAad = (fileId: string) => aad('library', 'media-head', fileId, Field.LibraryFile, 2);
const pieceAad = (fileId: string, i: number, last: boolean) => aad('library', last ? 'media-piece-last' : 'media-piece', `${fileId}.${i}`, Field.LibraryFile, 2);

export const piecesFor = (size: number, piece = pieceFor(size)): number => Math.max(1, Math.ceil(size / piece));

/** Beginnt hier eine Datei in Stücken? */
export const isPieced = (first: Uint8Array): boolean => first.length >= 8 && PIECED.every((b, i) => first[i] === b);

/** Wie lang der Anfang ist — aus den ersten 8 Bytes. */
export const headEnd = (first: Uint8Array): number => 8 + new DataView(first.buffer, first.byteOffset, first.byteLength).getUint32(4);

/** Wie lang die ganze versiegelte Datei wird. */
export function sealedSize(layout: Pick<MediaLayout, 'head' | 'piece' | 'pieces' | 'start'>): number {
  return layout.start + layout.head.size + layout.pieces * SEAL_OVERHEAD;
}

/** Der Anfang: Kennzeichen, Länge, der versiegelte Kopf. */
export async function sealMediaHead(k: FileKey, head: MediaHead, piece = pieceFor(head.size)): Promise<Uint8Array> {
  const json = new TextEncoder().encode(JSON.stringify({
    v: 2, name: head.name, type: head.type, size: head.size, piece, pieces: piecesFor(head.size, piece),
    ...(head.duration === null ? {} : { duration: head.duration })
  }));
  const sealed = await seal(k.key, headAad(k.fileId), json);
  const out = new Uint8Array(8 + sealed.length);
  out.set(PIECED, 0);
  new DataView(out.buffer).setUint32(4, sealed.length);
  out.set(sealed, 8);
  return out;
}

const cleanText = (v: unknown, fallback: string, max: number): string => {
  // eslint-disable-next-line no-control-regex
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  return (s === '' ? fallback : s).slice(0, max);
};

/** Den Anfang öffnen (mindestens die ersten `headEnd` Bytes) — wirft, wenn er nicht aufgeht oder nicht stimmt. */
export async function openMediaHead(k: FileKey, start: Uint8Array): Promise<MediaLayout> {
  if (!isPieced(start)) throw new Error('media: not pieced');
  const end = headEnd(start);
  if (end > HEAD_MAX || end > start.length) throw new Error('media: head');
  const o = JSON.parse(new TextDecoder().decode(await open(k.key, headAad(k.fileId), start.subarray(8, end)))) as Record<string, unknown>;
  const size = typeof o.size === 'number' && Number.isSafeInteger(o.size) && o.size >= 0 ? o.size : -1;
  const piece = typeof o.piece === 'number' && Number.isSafeInteger(o.piece) && o.piece >= 65536 && o.piece <= 16 * 1024 * 1024 ? o.piece : -1;
  if (o.v !== 2 || size < 0 || piece < 0 || o.pieces !== piecesFor(size, piece)) throw new Error('media: head');
  const duration = typeof o.duration === 'number' && Number.isFinite(o.duration) && o.duration >= 0 ? o.duration : null;
  return {
    head: { name: cleanText(o.name, 'media', 200), type: cleanText(o.type, 'application/octet-stream', 100), size, duration },
    piece,
    pieces: piecesFor(size, piece),
    start: end
  };
}

/** Wie lang Stück `i` unversiegelt ist. */
export const plainLength = (layout: Pick<MediaLayout, 'head' | 'piece' | 'pieces'>, i: number): number =>
  i < layout.pieces - 1 ? layout.piece : layout.head.size - layout.piece * (layout.pieces - 1);

/** Wo Stück `i` in der versiegelten Datei liegt. */
export function pieceSpan(layout: MediaLayout, i: number): { from: number; length: number } {
  return { from: layout.start + i * (layout.piece + SEAL_OVERHEAD), length: plainLength(layout, i) + SEAL_OVERHEAD };
}

export const sealMediaPiece = (k: FileKey, i: number, pieces: number, plain: Uint8Array): Promise<Uint8Array> =>
  seal(k.key, pieceAad(k.fileId, i, i === pieces - 1), plain);

export const openMediaPiece = (k: FileKey, i: number, pieces: number, sealed: Uint8Array): Promise<Uint8Array> =>
  open(k.key, pieceAad(k.fileId, i, i === pieces - 1), sealed);

/** Ein Teil der Datei (unversiegelte Bytes `from`…`to` einschliesslich) — welche Stücke, und was aus jedem. */
export interface PieceCut {
  readonly i: number;
  /** Ab hier im geöffneten Stück … */
  readonly from: number;
  /** … bis hier (ausschliesslich). */
  readonly to: number;
}

/** Welche Stücke einen Bereich decken (`from`…`to` einschliesslich, wie in `Range: bytes=from-to`). */
export function rangePieces(layout: Pick<MediaLayout, 'head' | 'piece' | 'pieces'>, from: number, to: number): PieceCut[] {
  const size = layout.head.size;
  if (size === 0 || from > to || from >= size) return [];
  const last = Math.min(to, size - 1);
  const out: PieceCut[] = [];
  for (let i = Math.floor(from / layout.piece); i <= Math.floor(last / layout.piece); i++) {
    const base = i * layout.piece;
    out.push({ i, from: Math.max(0, from - base), to: Math.min(plainLength(layout, i), last - base + 1) });
  }
  return out;
}

/** `Range: bytes=a-b` / `bytes=a-` / `bytes=-n` → einschliessliche Grenzen; `null`: kein (gültiger) Bereich = alles. */
export function readRange(header: string | null, size: number): { from: number; to: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec((header ?? '').trim());
  if (m === null || (m[1] === '' && m[2] === '') || size === 0) return null;
  if (m[1] === '') {
    const n = Number(m[2]);
    return n <= 0 ? null : { from: Math.max(0, size - n), to: size - 1 };
  }
  const from = Number(m[1]);
  const to = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  return from > to || from >= size ? null : { from, to };
}

/** Eine ganze Datei versiegeln — für die Prüfungen und kleine Dateien (das Hochladen geht Stück für Stück, `mediaStore.ts`). */
export async function sealMedia(k: FileKey, head: MediaHead, bytes: Uint8Array, piece = pieceFor(bytes.length)): Promise<Uint8Array> {
  const pieces = piecesFor(bytes.length, piece);
  const parts: Uint8Array[] = [await sealMediaHead(k, { ...head, size: bytes.length }, piece)];
  for (let i = 0; i < pieces; i++) parts.push(await sealMediaPiece(k, i, pieces, bytes.subarray(i * piece, Math.min(bytes.length, (i + 1) * piece))));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Einen Bereich aus einer ganzen versiegelten Datei im Speicher öffnen (Prüfungen; der Service Worker holt nur die Stücke). */
export async function openMediaRange(k: FileKey, sealed: Uint8Array, from: number, to: number): Promise<Uint8Array> {
  const layout = await openMediaHead(k, sealed.subarray(0, Math.min(sealed.length, HEAD_MAX)));
  const parts: Uint8Array[] = [];
  for (const cut of rangePieces(layout, from, to)) {
    const span = pieceSpan(layout, cut.i);
    const plain = await openMediaPiece(k, cut.i, layout.pieces, sealed.subarray(span.from, span.from + span.length));
    parts.push(plain.subarray(cut.from, cut.to));
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
