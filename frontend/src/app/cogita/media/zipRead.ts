/**
 * 2026-12-11 — EIN ZIP LESEN (documentation/cogita-layers/DESIGN.md §5, D29): das Gegenstück zu `phone/zipStore.ts` für das Paket
 * einer Baza (`course.json` + `media/…`). Gelesen wird nur das Verzeichnis am Ende; jede Datei bleibt ein Ausschnitt der
 * gewählten Datei (`Blob.slice`) — ein Paket mit Filmen kommt nie ganz in den Speicher. Gepackte Einträge (Deflate, wie sie die
 * meisten Werkzeuge schreiben) öffnet `DecompressionStream`, wo der Browser es kann. ZIP64 (über 4 GB) nicht.
 */

export interface ZipEntry {
  readonly name: string;
  /** 0 = gespeichert, 8 = Deflate. */
  readonly method: number;
  readonly size: number;
  readonly packed: number;
  readonly crc: number;
  /** Wo der lokale Kopf beginnt. */
  readonly offset: number;
}

export class ZipError extends Error {
  constructor(readonly code: 'notZip' | 'zip64' | 'method' | 'broken') {
    super(`zip: ${code}`);
  }
}

const bytesOf = async (blob: Blob, from: number, to: number): Promise<Uint8Array> => new Uint8Array(await blob.slice(from, to).arrayBuffer());

/** Das Verzeichnis eines ZIP. */
export async function zipEntries(zip: Blob): Promise<ZipEntry[]> {
  const tailFrom = Math.max(0, zip.size - (65535 + 22));
  const tail = await bytesOf(zip, tailFrom, zip.size);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new ZipError('notZip');
  const count = tv.getUint16(end + 10, true);
  const size = tv.getUint32(end + 12, true);
  const at = tv.getUint32(end + 16, true);
  if (count === 0xffff || size === 0xffffffff || at === 0xffffffff) throw new ZipError('zip64');
  if (at + size > zip.size) throw new ZipError('broken');
  const dir = await bytesOf(zip, at, at + size);
  const dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const out: ZipEntry[] = [];
  const utf8 = new TextDecoder();
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > dir.length || dv.getUint32(p, true) !== 0x02014b50) throw new ZipError('broken');
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    const packed = dv.getUint32(p + 20, true);
    const plain = dv.getUint32(p + 24, true);
    const nameLength = dv.getUint16(p + 28, true);
    const extra = dv.getUint16(p + 30, true);
    const comment = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    if (packed === 0xffffffff || plain === 0xffffffff || offset === 0xffffffff) throw new ZipError('zip64');
    const name = utf8.decode(dir.subarray(p + 46, p + 46 + nameLength)).replace(/\\/g, '/');
    if (!name.endsWith('/')) out.push({ name, method, size: plain, packed, crc, offset });
    p += 46 + nameLength + extra + comment;
  }
  return out;
}

/** Die Daten eines Eintrags — als Ausschnitt (gespeichert) oder entpackt (Deflate). */
export async function zipData(zip: Blob, e: ZipEntry, type = ''): Promise<Blob> {
  const local = await bytesOf(zip, e.offset, e.offset + 30);
  const lv = new DataView(local.buffer, local.byteOffset, local.byteLength);
  if (local.length < 30 || lv.getUint32(0, true) !== 0x04034b50) throw new ZipError('broken');
  const start = e.offset + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
  if (start + e.packed > zip.size) throw new ZipError('broken');
  const raw = zip.slice(start, start + e.packed, type);
  if (e.method === 0) return raw;
  if (e.method !== 8 || typeof DecompressionStream === 'undefined') throw new ZipError('method');
  const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat));
  const blob = await new Response(stream).blob();
  if (blob.size !== e.size) throw new ZipError('broken');
  return type === '' ? blob : new Blob([blob], { type });
}

/** Alle Dateien eines ZIP als `File`s (Name = Pfad im Paket). */
export async function readZip(zip: Blob, typeOf: (name: string) => string = () => ''): Promise<Map<string, File>> {
  const files = new Map<string, File>();
  for (const e of await zipEntries(zip)) {
    const type = typeOf(e.name);
    files.set(e.name, new File([await zipData(zip, e, type)], e.name.split('/').pop() ?? e.name, { type }));
  }
  return files;
}
