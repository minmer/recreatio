/**
 * ORBIS STORE — ONE CONTENT FILE: JSON text → SHA-256 → gzip → sealed exactly like every file of the store (`cogita/files.ts`) → sent once
 * under a new id. A file never changes under its id, so a copy on this device is never old. What comes back is compared with the
 * hash of the sealed index: other content is a fault, never used.
 */

import { openFileBytes, putFileBytes, removeFile } from '../../cogita/files';
import { sha256Bytes } from '../../core/crypto';
import { newId } from '../../core/ids';
import { dropFile, keepFile, keptFile } from '../../core/keptFiles';
import { call, Unreachable } from '../../core/session';
import type { FileRef } from '../content/content';
import type { Access } from './access';
import { several, type Fault, type FaultCode } from './faults';

/** Files on their way at once. */
export const AT_ONCE = 4;
/** Ids in one batch removal. */
const REMOVE_AT_ONCE = 500;
/** More than this never comes out of one file: a made-up archive must not fill the memory. */
const PLAIN_MAX = 128 * 1024 * 1024;

const utf8 = new TextEncoder();
const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const hashOf = async (text: string): Promise<string> => hex(await sha256Bytes(utf8.encode(text)));

export async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

/** `null`: no gzip, damaged, or larger than `max`. */
export async function gunzip(bytes: Uint8Array, max = PLAIN_MAX): Promise<Uint8Array | null> {
  try {
    const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { void reader.cancel().catch(() => undefined); return null; }
      parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.length; }
    return out;
  } catch {
    return null;
  }
}

/** Write one file. `hash`: when it is known already. Throws what the service says (`WorkspaceError`). */
export async function writeFile(library: string, newest: { readonly epoch: number; readonly key: Uint8Array }, text: string, hash?: string, id: string = newId()): Promise<FileRef> {
  const plain = utf8.encode(text);
  const bytes = await putFileBytes(library, newest, id, await gzip(plain));
  return { file: id, hash: hash ?? hex(await sha256Bytes(plain)), bytes };
}

export type FileRead = { readonly text: string } | { readonly fault: Fault };

/** The epochs to try when nobody says which: the one of the entry that names the file, then those around it. */
async function epochsOf(access: Access, said: number | null, hint: number): Promise<number[]> {
  if (said !== null) return [said];
  const out: number[] = [];
  for (const one of new Set([hint, access.nameEpoch, ...Array.from({ length: 32 }, (_, i) => i + 1)])) if (await access.key(one) !== undefined) out.push(one);
  return out;
}

type Tried = { readonly text: string } | { readonly code: FaultCode };
async function opened(access: Access, ref: FileRef, sealed: { readonly bytes: Uint8Array; readonly epoch: number | null }, hint: number): Promise<Tried> {
  for (const epoch of await epochsOf(access, sealed.epoch, hint)) {
    const key = await access.key(epoch);
    const packed = key === undefined ? null : await openFileBytes(key, ref.file, sealed.bytes);
    if (packed === null) continue;
    const plain = await gunzip(packed);
    if (plain === null) return { code: 'fileBroken' };
    if (hex(await sha256Bytes(plain)) !== ref.hash) return { code: 'fileHash' };
    return { text: new TextDecoder().decode(plain) };
  }
  return { code: 'fileLocked' };
}

/** Read one file: this device's copy, else the service. `hint`: the epoch of the entry that names it. */
export async function readFile(access: Access, ref: FileRef, hint = access.nameEpoch): Promise<FileRead> {
  const fault = (code: FaultCode, detail?: string): FileRead => ({ fault: { code, library: access.library, file: ref.file, ...(detail === undefined ? {} : { detail }) } });
  const had = await keptFile(ref.file).catch(() => null);
  if (had !== null) {
    const kept = await opened(access, ref, had, hint);
    if ('text' in kept) return kept;
    /* No key right now says nothing about the copy; everything else does. */
    if (kept.code !== 'fileLocked') await dropFile(ref.file).catch(() => undefined);
  }
  let came: Awaited<ReturnType<Access['file']>>;
  try { came = await access.file(ref.file); } catch (e) {
    return e instanceof Unreachable ? fault('offline') : fault('refused', e instanceof Error ? e.message : '');
  }
  if (typeof came === 'number') return came === 404 || came === 410 ? fault('fileMissing') : came >= 500 ? fault('offline') : fault(came === 401 ? 'signedOut' : 'noAccess');
  const read = await opened(access, ref, came, hint);
  if (!('text' in read)) return fault(read.code);
  void keepFile(ref.file, came.bytes, came.epoch).catch(() => undefined);
  return read;
}

/** Read and understand one file. `read`: the tolerant reader of its sort; `miss` names what it left out. */
export async function readJson<X>(access: Access, ref: FileRef, read: (data: unknown, miss: (part: string) => void) => X | null, hint?: number): Promise<{ readonly value: X; readonly faults: readonly Fault[]; readonly size: number } | { readonly fault: Fault }> {
  const got = await readFile(access, ref, hint);
  if ('fault' in got) return got;
  return understand(access.library, ref.file, got.text, read);
}

export function understand<X>(library: string, file: string, json: string, read: (data: unknown, miss: (part: string) => void) => X | null): { readonly value: X; readonly faults: readonly Fault[]; readonly size: number } | { readonly fault: Fault } {
  const faults: Fault[] = [];
  let value: X | null = null;
  try { value = read(JSON.parse(json), (detail) => faults.push({ code: 'part', library, file, detail })); } catch { /* not JSON: said below */ }
  return value === null ? { fault: { code: 'fileBroken', library, file } } : { value, faults, size: json.length };
}

/** Does the service know the batch removal? Asked by using it, remembered per tab. */
let batchKnown: boolean | null = null;

/**
 * Remove files; one that is gone already is no failure. Back: the ids that are still there because the service could not be reached or
 * refused (they are orphans then, `sweep` finds them). Never throws.
 */
export async function removeFiles(library: string, ids: readonly string[]): Promise<string[]> {
  const left: string[] = [];
  for (const id of ids) void dropFile(id).catch(() => undefined);
  for (let at = 0; at < ids.length; at += REMOVE_AT_ONCE) {
    const part = ids.slice(at, at + REMOVE_AT_ONCE);
    if (batchKnown !== false) {
      try {
        await call(`/workspace/library/${encodeURIComponent(library)}/files/remove`, { method: 'POST', body: JSON.stringify({ ids: part }) });
        batchKnown = true;
        continue;
      } catch (e) {
        const status = (e as { status?: unknown }).status;
        if (batchKnown === true || (status !== 400 && status !== 404 && status !== 405)) { left.push(...part); continue; }
        batchKnown = false;
      }
    }
    await several(part, AT_ONCE, (id) => removeFile(library, id).catch((e: unknown) => { if ((e as { status?: unknown }).status !== 404) left.push(id); }));
  }
  return left;
}
