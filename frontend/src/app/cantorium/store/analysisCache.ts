/**
 * 2026-12-25 — THE ANALYSIS CACHE (documentation/CANTORIUM.md "Data model"): what analysis found in a take (`TakeAnalysis`: the pitch
 * track, the frame features, notes, alignment, shapes, measures, suggestions) kept as one sealed file of the studio, named in
 * `TakeDoc.analysis` with the algorithm version that made it. On opening: the same version → the cache; another version, no cache
 * or a broken file → `recompute` (the caller runs the analysis worker and saves the new result, which replaces the old file).
 *
 * The file: `CTA1`, the length of a JSON header, the header (the analysis with every typed array replaced by a number into a table;
 * NaN and ±Infinity written out, which JSON cannot), then each typed array's bytes, 8-aligned and byte-shuffled (all first bytes of
 * the elements, then all second bytes … — a sung pitch track gzips about a third smaller so; Blosc's shuffle filter). The whole is
 * gzip'd with `CompressionStream` where there is one (browsers, Node ≥ 18), else stored plain (the first bytes tell which).
 * Lossless: every typed array comes back bit for bit, NaN included.
 */

import { forgetOnLeaving } from '../../core/leaving';
import type { LibraryStore } from '../../library/libraryStore';
import { isObject } from '../../core/jsonKit';
import type { TakeAnalysis } from '../dsp/types';
import { TAKE, type TakeDoc } from './model';
import { mustGet, refOf, saveOf, studioIndex, StudioError } from './docs';

/* -- Packing ------------------------------------------------------------------------------------------------------------------- */

type Typed = Float32Array | Float64Array | Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array;

const TYPES = ['f32', 'f64', 'i8', 'u8', 'i16', 'u16', 'i32', 'u32'] as const;
type TypeName = (typeof TYPES)[number];

const typeName = (a: Typed): TypeName =>
  a instanceof Float32Array ? 'f32' : a instanceof Float64Array ? 'f64' : a instanceof Int8Array ? 'i8' : a instanceof Uint8Array ? 'u8'
    : a instanceof Int16Array ? 'i16' : a instanceof Uint16Array ? 'u16' : a instanceof Int32Array ? 'i32' : 'u32';

function makeTyped(name: TypeName, buffer: ArrayBuffer): Typed {
  switch (name) {
    case 'f32': return new Float32Array(buffer);
    case 'f64': return new Float64Array(buffer);
    case 'i8': return new Int8Array(buffer);
    case 'u8': return new Uint8Array(buffer);
    case 'i16': return new Int16Array(buffer);
    case 'u16': return new Uint16Array(buffer);
    case 'i32': return new Int32Array(buffer);
    case 'u32': return new Uint32Array(buffer);
  }
}

const isTyped = (v: unknown): v is Typed => ArrayBuffer.isView(v) && !(v instanceof DataView) && !(typeof BigInt64Array !== 'undefined' && (v instanceof BigInt64Array || v instanceof BigUint64Array));

const MAGIC = [0x43, 0x54, 0x41, 0x31]; // "CTA1"

/** All first bytes of the elements, then all second bytes … (`size` bytes per element). */
function shuffle(bytes: Uint8Array, size: number, out: Uint8Array, at: number): void {
  const n = bytes.length / size;
  for (let k = 0; k < size; k++) {
    const base = at + k * n;
    for (let i = 0; i < n; i++) out[base + i] = bytes[i * size + k]!;
  }
}

function unshuffle(from: Uint8Array, at: number, length: number, size: number): Uint8Array {
  const out = new Uint8Array(length);
  const n = length / size;
  for (let k = 0; k < size; k++) {
    const base = at + k * n;
    for (let i = 0; i < n; i++) out[i * size + k] = from[base + i]!;
  }
  return out;
}

/**
 * JSON with typed arrays as `{ "$a": n }`, non-finite numbers as `{ "$n": "NaN" | "Inf" | "-Inf" | "-0" }`, and a stored object whose
 * own keys start with `$` wrapped as `{ "$o": … }` — so nothing in the data can be mistaken for a marker.
 */
function toPlain(value: unknown, arrays: Typed[]): unknown {
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return { $n: 'NaN' };
    if (value === Infinity) return { $n: 'Inf' };
    if (value === -Infinity) return { $n: '-Inf' };
    if (Object.is(value, -0)) return { $n: '-0' };
    return value;
  }
  if (value === null || typeof value !== 'object') return value;
  if (isTyped(value)) { arrays.push(value); return { $a: arrays.length - 1 }; }
  if (Array.isArray(value)) return value.map((v) => toPlain(v, arrays));
  const out: Record<string, unknown> = {};
  let marked = false;
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    if (k.startsWith('$')) marked = true;
    out[k] = toPlain(v, arrays);
  }
  return marked ? { $o: out } : out;
}

function fromPlain(value: unknown, arrays: readonly Typed[]): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => fromPlain(v, arrays));
  const o = value as Record<string, unknown>;
  if (typeof o.$a === 'number') { const a = arrays[o.$a]; if (a === undefined) throw new StudioError('brokenFile'); return a; }
  if (typeof o.$n === 'string') return o.$n === 'NaN' ? Number.NaN : o.$n === 'Inf' ? Infinity : o.$n === '-Inf' ? -Infinity : -0;
  const inner = isObject(o.$o) ? o.$o : o;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inner)) out[k] = fromPlain(v, arrays);
  return out;
}

const align8 = (n: number): number => (n + 7) & ~7;

/** An analysis as plain bytes (not yet compressed). Pure. */
function packAnalysis(analysis: TakeAnalysis): Uint8Array {
  const arrays: Typed[] = [];
  const value = toPlain(analysis, arrays);
  const head = new TextEncoder().encode(JSON.stringify({ v: 1, arrays: arrays.map((a) => [typeName(a), a.length]), value }));
  let size = align8(12 + head.length);
  const starts = arrays.map((a) => { const at = size; size = align8(size + a.byteLength); return at; });
  const out = new Uint8Array(size);
  out.set(MAGIC, 0);
  new DataView(out.buffer).setUint32(4, 1, true);
  new DataView(out.buffer).setUint32(8, head.length, true);
  out.set(head, 12);
  arrays.forEach((a, i) => {
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    if (a.BYTES_PER_ELEMENT === 1) out.set(bytes, starts[i]!); else shuffle(bytes, a.BYTES_PER_ELEMENT, out, starts[i]!);
  });
  return out;
}

/** … and back. Pure. */
function unpackAnalysis(bytes: Uint8Array): TakeAnalysis {
  if (bytes.length < 12 || MAGIC.some((b, i) => bytes[i] !== b)) throw new StudioError('brokenFile');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(4, true) !== 1) throw new StudioError('newerFormat');
  const headLength = view.getUint32(8, true);
  if (12 + headLength > bytes.length) throw new StudioError('brokenFile');
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + headLength))) as { v: number; arrays: [TypeName, number][]; value: unknown };
  let at = align8(12 + headLength);
  const arrays = head.arrays.map(([name, length]) => {
    if (!TYPES.includes(name) || !Number.isInteger(length) || length < 0) throw new StudioError('brokenFile');
    const size = makeTyped(name, new ArrayBuffer(0)).BYTES_PER_ELEMENT;
    const byteLength = length * size;
    if (at + byteLength > bytes.length) throw new StudioError('brokenFile');
    const plain = size === 1 ? bytes.slice(at, at + byteLength) : unshuffle(bytes, at, byteLength, size);
    at = align8(at + byteLength);
    return makeTyped(name, plain.buffer as ArrayBuffer);
  });
  return fromPlain(head.value, arrays) as TakeAnalysis;
}

/* -- Compression ----------------------------------------------------------------------------------------------------------------- */

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** The cache file's bytes: packed, gzip'd where possible. */
async function encodeAnalysis(analysis: TakeAnalysis): Promise<Uint8Array> {
  const packed = packAnalysis(analysis);
  return typeof CompressionStream === 'undefined' ? packed : through(packed, new CompressionStream('gzip'));
}

export async function decodeAnalysis(bytes: Uint8Array): Promise<TakeAnalysis> {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new StudioError('noGzip');
    return unpackAnalysis(await through(bytes, new DecompressionStream('gzip')));
  }
  return unpackAnalysis(bytes);
}

/* -- In the store ---------------------------------------------------------------------------------------------------------------- */

/** Opened caches of this tab (an analysis is opened again and again while editing): the last few, by file. */
const opened = new Map<string, TakeAnalysis>();
const OPENED_MAX = 8;
function remember(file: string, analysis: TakeAnalysis): void {
  opened.delete(file);
  opened.set(file, analysis);
  while (opened.size > OPENED_MAX) opened.delete(opened.keys().next().value!);
}

/**
 * KEEP AN ANALYSIS: one sealed file, named in the take with its version; the file before goes. Renders of the take go too: they were
 * made from the old analysis (the notes, the curve), and a render is only a cache.
 */
export async function saveAnalysis(store: LibraryStore, takeId: string, analysis: TakeAnalysis): Promise<TakeDoc> {
  mustGet(studioIndex(store).takes, takeId);
  const bytes = await encodeAnalysis(analysis);
  const ref = await store.upload(new File([bytes as BlobPart], 'analysis.bin', { type: 'application/octet-stream' }));
  const now = mustGet(studioIndex(store).takes, takeId);
  const gone = [refOf(now.doc.analysis?.file), ...(now.doc.renders ?? []).map((r) => refOf(r.file))].filter((r) => r !== null);
  const { renders: _renders, ...rest } = now.doc;
  void _renders;
  const doc: TakeDoc = { ...rest, analysis: { file: ref, v: analysis.v, ...((analysis.align.octave ?? 0) === 0 ? {} : { octave: analysis.align.octave! }) } };
  try {
    await store.save(saveOf(takeId, TAKE, doc));
  } catch (e) {
    await store.removeFiles([ref]).catch(() => undefined);
    throw e;
  }
  remember(ref.file, analysis);
  if (gone.length > 0) await store.removeFiles(gone).catch(() => undefined);
  return doc;
}

type CachedAnalysis =
  | { readonly state: 'ok'; readonly analysis: TakeAnalysis }
  | { readonly state: 'recompute'; readonly reason: 'missing' | 'version' | 'unreadable' };

/**
 * THE CACHE OF A TAKE, if it is of `version` — the caller's `ANALYSIS_VERSION` (`dsp/types.ts`, the version its analysis worker
 * writes; passed in, so that opening a cache does not load the analysis code on the page); otherwise what to do and why.
 */
export async function loadAnalysis(store: LibraryStore, take: TakeDoc, version: number): Promise<CachedAnalysis> {
  const ref = refOf(take.analysis?.file);
  if (ref === null || take.analysis === undefined) return { state: 'recompute', reason: 'missing' };
  if (take.analysis.v !== version) return { state: 'recompute', reason: 'version' };
  const known = opened.get(ref.file);
  if (known !== undefined) return { state: 'ok', analysis: known };
  try {
    const blob = await store.fileBlob(ref);
    if (blob === null) return { state: 'recompute', reason: 'unreadable' };
    const analysis = await decodeAnalysis(new Uint8Array(await blob.arrayBuffer()));
    if (analysis.v !== version) return { state: 'recompute', reason: 'version' };
    remember(ref.file, analysis);
    return { state: 'ok', analysis };
  } catch {
    return { state: 'recompute', reason: 'unreadable' };
  }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  opened.clear();
});
