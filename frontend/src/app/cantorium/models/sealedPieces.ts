/**
 * 2026-12-25 — A MODEL FILE AS A SEALED FILE IN PIECES, UP AND DOWN (documentation/CANTORIUM.md "Models and licences"). The same
 * sealed layout as every recording of the Library (`cogita/media/mediaSeal.ts`: "RCP2", the sealed head, pieces of ≥ 1 MiB, each an
 * envelope under the file's own key from the area's epoch key) and the same service routes (`Library.Media.cs`: parts, finish,
 * `Range`). Two additions for files of a quarter of a gigabyte:
 *
 * - THE UPLOAD RESUMES. Where it stands (`UploadState`: the file id, the epoch, which parts went up) is handed to the caller after
 *   every part; the caller keeps it on the device, and the next attempt sends only the parts still missing — with the same file id
 *   and the same epoch's key. The service keeps parts a day and says at `finish` which ones it lacks; those go again.
 * - THE DOWNLOAD IS A BYTE ARRAY, opened piece by piece with progress (a model is used whole, never streamed).
 *
 * The network is a parameter (`PieceTransport`): the page passes the service (`studioModels.ts`), the checks a stand-in. Pure
 * otherwise.
 */

import { newId } from '../../core/ids';
import {
  fileKeyFor, HEAD_MAX, openMediaHead, openMediaPiece, pieceFor, pieceSpan, piecesFor, sealMediaHead, sealMediaPiece
} from '../../cogita/media/mediaSeal';

/** The service's side: parts up, join them, read a range of the joined file. */
export interface PieceTransport {
  /** Send part `n` of a file (0 = the head, n = piece n−1); the same part again replaces it. */
  putPart(fileId: string, n: number, sealed: Uint8Array, signal?: AbortSignal): Promise<void>;
  /** Join parts 0 … `parts`−1; `missing`: the parts the service lacks (sent again, then `finish` again). */
  finish(fileId: string, epoch: number, parts: number, signal?: AbortSignal): Promise<{ readonly missing: readonly number[] }>;
  /** Bytes `from` … `from + length − 1` of the joined sealed file (fewer at its end). */
  range(fileId: string, from: number, length: number, signal?: AbortSignal): Promise<Uint8Array>;
}

/** Where an upload stands. */
export interface UploadState {
  readonly fileId: string;
  readonly epoch: number;
  readonly size: number;
  readonly piece: number;
  readonly pieces: number;
  /** Parts that went up (0 = the head). */
  readonly sent: readonly number[];
}

export interface SealedFile {
  readonly fileId: string;
  readonly epoch: number;
  readonly piece: number;
  readonly pieces: number;
}

/**
 * Seal `blob` and send it in pieces. `resume`: the state of an earlier attempt of the same bytes (same size), whose epoch key
 * `keyOf` still gives — then only the rest is sent; otherwise a new file under the newest key. `onState` after every part (keep it
 * to resume), `onProgress(bytes, total)`.
 */
export async function putSealed(
  t: PieceTransport,
  keys: { readonly newest: { readonly epoch: number; readonly key: Uint8Array }; readonly keyOf: (epoch: number) => Promise<Uint8Array | undefined> },
  blob: Blob,
  head: { readonly name: string; readonly type: string },
  resume: UploadState | null,
  hooks: { readonly onState?: (s: UploadState) => void; readonly onProgress?: (done: number, total: number) => void; readonly signal?: AbortSignal } = {}
): Promise<SealedFile> {
  const size = blob.size;
  const piece = pieceFor(size);
  const pieces = piecesFor(size, piece);
  let fileId = newId(), epoch = keys.newest.epoch, epochKey: Uint8Array = keys.newest.key;
  const sent = new Set<number>();
  if (resume !== null && resume.size === size && resume.piece === piece && resume.pieces === pieces) {
    const old = await keys.keyOf(resume.epoch).catch(() => undefined);
    if (old !== undefined) {
      fileId = resume.fileId; epoch = resume.epoch; epochKey = old;
      for (const n of resume.sent) sent.add(n);
    }
  }
  const k = await fileKeyFor(epochKey, fileId);
  const state = (): UploadState => ({ fileId, epoch, size, piece, pieces, sent: [...sent].sort((a, b) => a - b) });
  const plainOf = async (i: number): Promise<Uint8Array> => new Uint8Array(await blob.slice(i * piece, Math.min(size, (i + 1) * piece)).arrayBuffer());
  const done = (): number => [...sent].filter((n) => n > 0).reduce((s, n) => s + Math.min(piece, size - (n - 1) * piece), 0);
  const send = async (n: number): Promise<void> => {
    hooks.signal?.throwIfAborted();
    const sealed = n === 0
      ? await sealMediaHead(k, { name: head.name, type: head.type, size, duration: null }, piece)
      : await sealMediaPiece(k, n - 1, pieces, await plainOf(n - 1));
    await t.putPart(fileId, n, sealed, hooks.signal);
    sent.add(n);
    hooks.onState?.(state());
    hooks.onProgress?.(done(), size);
  };
  hooks.onState?.(state());
  hooks.onProgress?.(done(), size);
  for (let n = 0; n <= pieces; n += 1) if (!sent.has(n)) await send(n);
  for (let round = 0; ; round += 1) {
    const { missing } = await t.finish(fileId, epoch, pieces + 1, hooks.signal);
    if (missing.length === 0) break;
    if (round >= 2) throw new Error('cantorium models: the service keeps losing parts');
    for (const n of missing) { sent.delete(n); await send(n); }
  }
  return { fileId, epoch, piece, pieces };
}

/** A sealed file opened again, whole; `onProgress(bytes, total)` per piece. */
export async function getSealed(
  t: PieceTransport,
  keyOf: (epoch: number) => Promise<Uint8Array | undefined>,
  file: { readonly fileId: string; readonly epoch: number },
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const epochKey = await keyOf(file.epoch);
  if (epochKey === undefined) throw new Error('cantorium models: no key for this copy');
  const k = await fileKeyFor(epochKey, file.fileId);
  const layout = await openMediaHead(k, await t.range(file.fileId, 0, HEAD_MAX, signal));
  const out = new Uint8Array(layout.head.size);
  let at = 0;
  for (let i = 0; i < layout.pieces; i += 1) {
    const span = pieceSpan(layout, i);
    const sealed = await t.range(file.fileId, span.from, span.length, signal);
    if (sealed.length !== span.length) throw new Error('cantorium models: a piece came short');
    const plain = await openMediaPiece(k, i, layout.pieces, sealed);
    out.set(plain, at);
    at += plain.length;
    onProgress?.(at, out.length);
  }
  if (at !== out.length) throw new Error('cantorium models: the copy came short');
  return out;
}

/** What the service holds for a sealed file of `size` bytes (head ≈ 200 bytes, 48 per piece), to compare with its limit. */
export const sealedBytes = (size: number): number => size + piecesFor(size) * 48 + 512;
