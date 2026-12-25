/**
 * 2026-12-25 — A SCORE FILE AS BYTES → THE SCORE MODEL (documentation/MUSIC.md). `.mxl` is compressed MusicXML: a zip whose
 * `META-INF/container.xml` names the root file; entries are stored or deflated. Deflate goes through
 * `DecompressionStream('deflate-raw')` (browsers, workers, Node ≥ 18); only where that is missing and the code runs in Node does it
 * fall back to Node's zlib, loaded by a dynamic import the app bundle never resolves. `.musicxml` / `.xml` text is UTF-8 (BOM or
 * not), UTF-16 with a BOM, or what its XML declaration names. The zip layout follows `cogita/media/zipRead.ts`, here on bytes so
 * it fits a worker. ZIP64 is not read. Errors are stable codes: `score.notZip`, `score.zip64`, `score.zipMethod`,
 * `score.zipBroken`, `score.mxlNoRoot`, `score.inflate`, and the reader's own (`musicxml.ts`).
 */

import { parseMusicXml } from './musicxml';
import type { Score } from './score';
import { child, childrenOf, parseXml } from './xml';

interface ZipEntry { readonly name: string; readonly method: number; readonly size: number; readonly packed: number; readonly offset: number }

/** The central directory of a zip held in memory. */
function zipEntries(zip: Uint8Array): ZipEntry[] {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65535 - 22); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('score.notZip');
  const count = dv.getUint16(end + 10, true);
  const size = dv.getUint32(end + 12, true);
  let p = dv.getUint32(end + 16, true);
  if (count === 0xffff || size === 0xffffffff || p === 0xffffffff) throw new Error('score.zip64');
  if (p + size > zip.length) throw new Error('score.zipBroken');
  const utf8 = new TextDecoder();
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (p + 46 > zip.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('score.zipBroken');
    const method = dv.getUint16(p + 10, true);
    const packed = dv.getUint32(p + 20, true);
    const plain = dv.getUint32(p + 24, true);
    const nameLength = dv.getUint16(p + 28, true);
    const extra = dv.getUint16(p + 30, true);
    const comment = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    if (packed === 0xffffffff || plain === 0xffffffff || offset === 0xffffffff) throw new Error('score.zip64');
    const name = utf8.decode(zip.subarray(p + 46, p + 46 + nameLength)).replace(/\\/g, '/');
    if (!name.endsWith('/')) out.push({ name, method, size: plain, packed, offset });
    p += 46 + nameLength + extra + comment;
  }
  return out;
}

interface NodeZlib { inflateRawSync(data: Uint8Array): Uint8Array }

/** Raw deflate → bytes. */
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  let stream: DecompressionStream | undefined;
  try { stream = typeof DecompressionStream === 'undefined' ? undefined : new DecompressionStream('deflate-raw' as CompressionFormat); } catch { stream = undefined; }
  if (stream !== undefined) {
    const writer = stream.writable.getWriter();
    const written = writer.write(new Uint8Array(data)).then(() => writer.close()).catch(() => undefined);
    const reader = stream.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.length;
      }
    } catch {
      throw new Error('score.zipBroken');
    }
    await written;
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out;
  }
  const proc = (globalThis as { process?: { versions?: { node?: string } } }).process;
  if (proc?.versions?.node !== undefined) {
    const name = 'node:zlib';
    const zlib = (await import(/* @vite-ignore */ name)) as NodeZlib;
    return zlib.inflateRawSync(data);
  }
  throw new Error('score.inflate');
}

/** The bytes of one entry, unpacked. */
async function entryData(zip: Uint8Array, e: ZipEntry): Promise<Uint8Array> {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  if (e.offset + 30 > zip.length || dv.getUint32(e.offset, true) !== 0x04034b50) throw new Error('score.zipBroken');
  const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  if (start + e.packed > zip.length) throw new Error('score.zipBroken');
  const raw = zip.subarray(start, start + e.packed);
  if (e.method === 0) return raw;
  if (e.method !== 8) throw new Error('score.zipMethod');
  const out = await inflateRaw(raw);
  if (out.length !== e.size) throw new Error('score.zipBroken');
  return out;
}

/** XML bytes → text: a BOM decides (UTF-8, UTF-16 LE/BE); without one, the declaration's encoding, else UTF-8. */
function xmlText(bytes: Uint8Array): string {
  const b0 = bytes[0];
  const b1 = bytes[1];
  if (b0 === 0xff && b1 === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (b0 === 0xfe && b1 === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  if (b0 === 0xef && b1 === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3));
  if (b0 === 0x3c && b1 === 0x00) return new TextDecoder('utf-16le').decode(bytes);
  if (b0 === 0x00 && b1 === 0x3c) return new TextDecoder('utf-16be').decode(bytes);
  const declEnd = bytes.indexOf(0x3e);
  const decl = new TextDecoder('latin1').decode(bytes.subarray(0, declEnd < 0 ? Math.min(bytes.length, 200) : Math.min(declEnd, 200)));
  const m = /encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(decl);
  const label = m?.[1]?.toLowerCase() ?? 'utf-8';
  try { return new TextDecoder(label).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

const isZip = (b: Uint8Array): boolean => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isXmlName = (n: string): boolean => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META-INF/');

/** The MusicXML text inside an `.mxl`: the container's first root file, else the first MusicXML entry outside META-INF. */
async function mxlText(zip: Uint8Array): Promise<string> {
  const entries = zipEntries(zip);
  const container = entries.find((e) => e.name === 'META-INF/container.xml');
  let rootPath: string | undefined;
  if (container !== undefined) {
    const doc = parseXml(xmlText(await entryData(zip, container)));
    const rootfiles = childrenOf(child(doc, 'rootfiles'), 'rootfile');
    const main = rootfiles.find((r) => (r.attrs['media-type'] ?? 'application/vnd.recordare.musicxml+xml').includes('musicxml')) ?? rootfiles[0];
    rootPath = main?.attrs['full-path'];
  }
  const entry = (rootPath !== undefined ? entries.find((e) => e.name === rootPath) : undefined) ?? entries.find((e) => isXmlName(e.name));
  if (entry === undefined) throw new Error('score.mxlNoRoot');
  return xmlText(await entryData(zip, entry));
}

/**
 * A score file as bytes: `.mxl` (compressed MusicXML) or `.musicxml` / `.xml`. The bytes decide (a zip is read as `.mxl` whatever
 * its name); `name` is only a hint.
 */
export async function readScoreFile(bytes: Uint8Array, name: string): Promise<Score> {
  if (isZip(bytes) || (/\.mxl$/i.test(name) && bytes.length > 0 && bytes[0] !== 0x3c)) return parseMusicXml(await mxlText(bytes));
  return parseMusicXml(xmlText(bytes));
}
