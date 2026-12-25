/**
 * 2026-12-25 — MAKES `scripts/fixtures/music/cantorium-quartet.mxl` from `cantorium-quartet.musicxml` (documentation/MUSIC.md,
 * "Fixtures"): compressed MusicXML as the format describes it — a zip whose first entry is `mimetype` (stored), then
 * `META-INF/container.xml` naming the root file, then the score itself (deflated). The zip is written by hand (local headers,
 * central directory, end record; CRC-32 computed here; a fixed date so the file is the same on every run), deflate by Node's zlib.
 *
 *   node scripts/cantorium/make-mxl.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const DIR = fileURLToPath(new URL('../fixtures/music/', import.meta.url));
const SCORE = 'cantorium-quartet.musicxml';

const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c >>> 0;
}
const crc32 = (b) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** 2026-12-25 12:00:00 in MS-DOS form. */
const DOS_TIME = (12 << 11) | (0 << 5) | 0;
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 25;

const container = `<?xml version="1.0" encoding="UTF-8"?>
<container>
  <rootfiles>
    <rootfile full-path="${SCORE}" media-type="application/vnd.recordare.musicxml+xml"/>
  </rootfiles>
</container>
`;

const files = [
  { name: 'mimetype', data: Buffer.from('application/vnd.recordare.musicxml'), store: true },
  { name: 'META-INF/container.xml', data: Buffer.from(container), store: false },
  { name: SCORE, data: readFileSync(join(DIR, SCORE)), store: false }
];

const locals = [];
const centrals = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(f.name);
  const packed = f.store ? f.data : deflateRawSync(f.data, { level: 9 });
  const crc = crc32(f.data);
  const method = f.store ? 0 : 8;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(DOS_TIME, 10);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(f.data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);
  locals.push(local, name, packed);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt16LE(DOS_TIME, 12);
  central.writeUInt16LE(DOS_DATE, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(f.data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(offset, 42);
  centrals.push(central, name);
  offset += local.length + name.length + packed.length;
}
const dirSize = centrals.reduce((s, b) => s + b.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(dirSize, 12);
end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...locals, ...centrals, end]);
writeFileSync(join(DIR, 'cantorium-quartet.mxl'), zip);
console.log(`cantorium-quartet.mxl: ${zip.length} bytes (${files[2].data.length} bytes of MusicXML)`);
