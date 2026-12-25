/**
 * 2026-12-25 — READING THE ARCHIVES MODELS ARE PUBLISHED IN: some weights come only inside a ZIP (OpenVPI's `.oudep`) or a
 * `.tar.gz` (DeepFilterNet's ONNX export). The download script unpacks them, and "install from file" accepts the official download
 * as it is: the person picks the archive, the entries named in the registry are taken out and checked by SHA-256. Pure parsing on
 * bytes; the inflater is passed in (`DecompressionStream` in the browser, `zlib` in Node). ZIP: central directory, stored or
 * deflated entries (no ZIP64). TAR: ustar / GNU long names, regular files only.
 */

export const isZip = (d: Uint8Array): boolean => d.length > 4 && d[0] === 0x50 && d[1] === 0x4b && d[2] === 0x03 && d[3] === 0x04;
export const isGzip = (d: Uint8Array): boolean => d.length > 2 && d[0] === 0x1f && d[1] === 0x8b;

const u16 = (d: Uint8Array, at: number): number => d[at]! | (d[at + 1]! << 8);
const u32 = (d: Uint8Array, at: number): number => (d[at]! | (d[at + 1]! << 8) | (d[at + 2]! << 16) | (d[at + 3]! << 24)) >>> 0;
const text = (d: Uint8Array, from: number, len: number): string => new TextDecoder().decode(d.subarray(from, from + len));

/**
 * The entries of a ZIP whose names pass `wanted`, unpacked. `inflateRaw` undoes raw DEFLATE (method 8); stored entries (method 0)
 * are copied. Throws on a damaged directory or an unknown method.
 */
export async function readZip(data: Uint8Array, wanted: (name: string) => boolean, inflateRaw: (b: Uint8Array) => Promise<Uint8Array>): Promise<Map<string, Uint8Array>> {
  let eocd = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i -= 1) {
    if (u32(data, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip: no end of central directory');
  const count = u16(data, eocd + 10);
  let at = u32(data, eocd + 16);
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n += 1) {
    if (u32(data, at) !== 0x02014b50) throw new Error('zip: damaged central directory');
    const method = u16(data, at + 10);
    const compSize = u32(data, at + 20);
    const size = u32(data, at + 24);
    const nameLen = u16(data, at + 28);
    const extraLen = u16(data, at + 30);
    const commentLen = u16(data, at + 32);
    const local = u32(data, at + 42);
    const name = text(data, at + 46, nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    if (!wanted(name)) continue;
    if (u32(data, local) !== 0x04034b50) throw new Error('zip: damaged local header');
    const start = local + 30 + u16(data, local + 26) + u16(data, local + 28);
    const raw = data.subarray(start, start + compSize);
    if (method === 0) out.set(name, raw.slice());
    else if (method === 8) {
      const bytes = await inflateRaw(raw);
      if (bytes.length !== size) throw new Error(`zip: ${name} inflated to ${bytes.length}, expected ${size}`);
      out.set(name, bytes);
    } else throw new Error(`zip: method ${method} of ${name} is not supported`);
  }
  return out;
}

/** The regular files of an (already decompressed) TAR whose names pass `wanted`. */
export function readTar(data: Uint8Array, wanted: (name: string) => boolean): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  let at = 0;
  let longName: string | null = null;
  while (at + 512 <= data.length) {
    const head = data.subarray(at, at + 512);
    if (head.every((b) => b === 0)) break;
    const field = (from: number, len: number): string => text(head, from, len).replace(/\0[\s\S]*$/, '');
    const size = parseInt(field(124, 12).trim() || '0', 8);
    const type = String.fromCharCode(head[156]!);
    const prefix = field(257, 5) === 'ustar' ? field(345, 155) : '';
    const name = longName ?? (prefix === '' ? field(0, 100) : `${prefix}/${field(0, 100)}`);
    const body = at + 512;
    longName = null;
    if (type === 'L') longName = text(data, body, size).replace(/\0[\s\S]*$/, '');
    else if ((type === '0' || type === '\0') && wanted(name)) out.set(name, data.slice(body, body + size));
    at = body + Math.ceil(size / 512) * 512;
  }
  return out;
}
