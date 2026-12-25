/**
 * 2026-12-25 — MODEL FILES KEPT IN THE ACCOUNT (documentation/CANTORIUM.md "Models and licences"). Each file of the registry — a
 * model's or ONNX Runtime's — may lie in a studio as a sealed file with one small entry (`store/model.ts` `MODEL`,
 * `ModelFileDoc`). Studios are one per area and whoever reads the area reads its studio, so the loader looks in EVERY studio the
 * person can open and takes the first copy whose SHA-256 is the registry's (`accountReader`, step 3 of `loader.ts`). A copy of a
 * non-commercial model is neither offered nor loaded while non-commercial models are off, and a phone is offered only what phones
 * use (`settings.ts` `fileAllowedHere`). One studio never holds the same file twice (`uploadFiles` skips what is there).
 *
 * Written against `ModelStudio` — the page passes studios over the service (`studioModels.ts`), the checks stand-ins. No DOM.
 */

import type { ModelFileDoc } from '../store/model';
import { ModelLoadError, type AccountCopy, type AccountReader, type Wanted } from './loader';
import { REGISTRY_FILES, REGISTRY_VERSION, type RegistryFile } from './registry';
import { fileAllowedHere, type ModelSettings } from './settings';
import { sealedBytes } from './sealedPieces';

/** One copy in a studio. */
export interface StudioCopy {
  readonly entryId: string;
  readonly doc: ModelFileDoc;
}

/** A studio as the model code sees it. */
export interface ModelStudio {
  readonly libraryId: string;
  readonly name: string;
  readonly writes: boolean;
  /** The copies it holds now, one per SHA-256. */
  copies(): readonly StudioCopy[];
  /** Up to date with the service. */
  refresh(): Promise<void>;
  /** Seal and upload the bytes of a registry file (in pieces, resuming an interrupted upload of the same file) and save its entry. */
  add(file: RegistryFile, blob: Blob, hooks: { readonly onProgress?: (done: number, total: number) => void; readonly signal?: AbortSignal }): Promise<StudioCopy>;
  /** The bytes of a copy, opened. */
  read(copy: StudioCopy, onProgress?: (loaded: number, total: number) => void): Promise<Uint8Array>;
  /** Every copy of these SHA-256 values out: their entries and their sealed files. */
  remove(sha256: ReadonlySet<string>): Promise<number>;
  /** Its files against its limit, when the service says (`null`: unknown). */
  space(): Promise<{ readonly used: number; readonly quota: number } | null>;
  /** Did an upload of this file stop half-way on this device (it goes on from there)? */
  halfway(sha256: string): boolean;
}

/** Where a device may use files from, decided per device. */
export interface DeviceRules {
  readonly settings: ModelSettings;
  readonly phone: boolean;
}

/** The first copy of a SHA-256 among the studios, in their order. */
export function copyIn(studios: readonly ModelStudio[], sha256: string): { readonly studio: ModelStudio; readonly copy: StudioCopy } | null {
  for (const studio of studios) {
    const copy = studio.copies().find((c) => c.doc.sha256 === sha256);
    if (copy !== undefined) return { studio, copy };
  }
  return null;
}

/** The registry file a wanted file is (by name and SHA-256), or undefined. */
const registered = (file: Wanted): RegistryFile | undefined => REGISTRY_FILES.find((f) => f.sha256 === file.sha256 && f.name === file.name);

/**
 * STEP 3 OF THE LOAD ORDER: the copies in the studios `studios()` gives (every studio the person can open). A file whose model may
 * not be used here (non-commercial models off, not offered on a phone) has no copy as far as the loader is concerned.
 */
export function accountReader(studios: () => Promise<readonly ModelStudio[]>, rules: () => DeviceRules): AccountReader {
  const found = new Map<string, { studio: ModelStudio; copy: StudioCopy }>();
  return {
    async find(file) {
      const reg = registered(file);
      const r = rules();
      if (reg === undefined || !fileAllowedHere(reg, r.settings, r.phone)) return null;
      const hit = copyIn(await studios(), file.sha256);
      if (hit === null || hit.copy.doc.bytes !== file.bytes) return null;
      const key = `${hit.studio.libraryId}:${hit.copy.entryId}`;
      found.set(key, hit);
      return { libraryId: hit.studio.libraryId, studio: hit.studio.name, entryId: hit.copy.entryId, sha256: hit.copy.doc.sha256, bytes: hit.copy.doc.bytes } satisfies AccountCopy;
    },
    async read(copy, onProgress) {
      const hit = found.get(`${copy.libraryId}:${copy.entryId}`);
      if (hit === undefined) throw new ModelLoadError('notInstalled', copy.sha256);
      return hit.studio.read(hit.copy, onProgress);
    }
  };
}

/** Which studios hold each registry file (by SHA-256), for the panel. */
export function whereInAccount(studios: readonly ModelStudio[]): ReadonlyMap<string, readonly ModelStudio[]> {
  const out = new Map<string, ModelStudio[]>();
  for (const studio of studios) {
    for (const c of studio.copies()) {
      const list = out.get(c.doc.sha256) ?? [];
      if (!list.includes(studio)) list.push(studio);
      out.set(c.doc.sha256, list);
    }
  }
  return out;
}

/** The studio has too little room: what it needs, has and may hold (bytes). */
export class AccountFull extends Error {
  constructor(readonly needed: number, readonly used: number, readonly quota: number) {
    super(`cantorium models: the studio needs ${needed} bytes more, holds ${used} of ${quota}`);
  }
}

/** One file to upload: its registry entry and where its bytes come from (the cache, a picked file). */
export interface UploadItem {
  readonly file: RegistryFile;
  readonly blob: () => Promise<Blob | null>;
}

export interface UploadProgress {
  /** The file being sent now. */
  readonly file: string;
  readonly done: number;
  readonly total: number;
  /** Bytes of every file of this run. */
  readonly allDone: number;
  readonly allTotal: number;
}

/** What an upload run did. */
export interface UploadResult {
  readonly uploaded: readonly RegistryFile[];
  /** Already in this studio — not stored twice. */
  readonly already: readonly RegistryFile[];
  /** No bytes for it here (not in the cache any more). */
  readonly unreadable: readonly RegistryFile[];
}

/**
 * UPLOAD into `target`: what it does not hold yet (by SHA-256), one file after the other, each resumable. Refused before anything
 * goes up when the studio's limit is known and too small (`AccountFull` names the bytes needed). A file whose model may not be used
 * here (non-commercial off, not on a phone) is not uploaded either.
 */
export async function uploadFiles(target: ModelStudio, items: readonly UploadItem[], rules: DeviceRules, onProgress?: (p: UploadProgress) => void, signal?: AbortSignal): Promise<UploadResult> {
  await target.refresh();
  const have = new Set(target.copies().map((c) => c.doc.sha256));
  const seen = new Set<string>();
  const todo: UploadItem[] = [];
  const already: RegistryFile[] = [];
  for (const item of items) {
    if (seen.has(item.file.sha256) || !fileAllowedHere(item.file, rules.settings, rules.phone)) continue;
    seen.add(item.file.sha256);
    if (have.has(item.file.sha256)) already.push(item.file);
    else todo.push(item);
  }
  const allTotal = todo.reduce((s, i) => s + i.file.bytes, 0);
  const space = await target.space().catch(() => null);
  const needed = todo.reduce((s, i) => s + sealedBytes(i.file.bytes), 0);
  if (space !== null && space.used + needed > space.quota) throw new AccountFull(needed, space.used, space.quota);
  const uploaded: RegistryFile[] = [];
  const unreadable: RegistryFile[] = [];
  let before = 0;
  for (const item of todo) {
    signal?.throwIfAborted();
    const blob = await item.blob().catch(() => null);
    if (blob === null || blob.size !== item.file.bytes) { unreadable.push(item.file); before += item.file.bytes; continue; }
    await target.add(item.file, blob, {
      onProgress: (done, total) => onProgress?.({ file: item.file.name, done, total, allDone: before + done, allTotal }),
      ...(signal === undefined ? {} : { signal })
    });
    before += item.file.bytes;
    uploaded.push(item.file);
  }
  return { uploaded, already, unreadable };
}

/** The entry of a new copy (pure). */
export const copyDoc = (file: RegistryFile, sealed: { readonly fileId: string; readonly epoch: number; readonly piece: number; readonly pieces: number }, libraryId: string, at: Date = new Date()): ModelFileDoc => ({
  v: 1, model: file.owner, name: file.name, bytes: file.bytes, sha256: file.sha256, registry: REGISTRY_VERSION, uploadedAt: at.toISOString(),
  file: { file: sealed.fileId, type: 'document', name: file.name.slice(file.name.lastIndexOf('/') + 1), mime: 'application/octet-stream', library: libraryId, pieced: true, piece: sealed.piece, pieces: sealed.pieces } as ModelFileDoc['file'],
  epoch: sealed.epoch
});

/** Take an owner's files (a model, or one runtime build) out of a studio. */
export function removeOwner(target: ModelStudio, files: readonly RegistryFile[]): Promise<number> {
  return target.remove(new Set(files.map((f) => f.sha256)));
}

/** The registry files of an owner that a studio holds / lacks. */
export function ownerIn(studio: ModelStudio, files: readonly RegistryFile[]): { readonly held: number; readonly all: boolean } {
  const have = new Set(studio.copies().map((c) => c.doc.sha256));
  const held = files.filter((f) => have.has(f.sha256)).length;
  return { held, all: files.length > 0 && held === files.length };
}
