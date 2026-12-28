/**
 * 2026-12-28 (documentation/MUSIC.md, „Sheet music as pages") — A PDF FILE, READ: its objects, its streams unpacked, its pages. Together with `pdfFonts.ts` and
 * `pdfDraw.ts` it turns sheet music into pictures of pages, so that a page can be shown to somebody else without the browser's own PDF viewer (which has a
 * download and a print button, cannot be turned by a leader and does not exist on many phones).
 *
 * It is STRICT: what it does not know for certain ends with `PdfUnsupported`, never with a page on which something is missing — a missing accidental would be
 * worse than no page. The objects are found by reading the file through (`12 0 obj …`, later ones win), so a broken table of contents does not matter.
 *
 * Pure — no DOM (`scripts/app-sheet-check.mjs`).
 */

/** Why a file cannot be drawn here: a stable code, `music.pdf.<code>`-free — the share window only says that it cannot. */
export class PdfUnsupported extends Error {
  constructor(readonly what: string) { super(`pdf: ${what}`); this.name = 'PdfUnsupported'; }
}
const no = (what: string): never => { throw new PdfUnsupported(what); };

export class Name { constructor(readonly name: string) {} }
export class Ref { constructor(readonly num: number) {} }
export class Op { constructor(readonly op: string) {} }
export type Dict = ReadonlyMap<string, Obj>;
export class Stream { constructor(readonly dict: Dict, readonly raw: Uint8Array) {} }
export type Obj = null | boolean | number | Uint8Array | Name | Ref | Op | Stream | readonly Obj[] | Dict;

export const isDict = (o: Obj | undefined): o is Dict => o instanceof Map;
export const isList = (o: Obj | undefined): o is readonly Obj[] => Array.isArray(o);
const latin = (b: Uint8Array): string => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };

/* -- Words of the file ---------------------------------------------------------------------------- */

const WHITE = new Set([0, 9, 10, 12, 13, 32]), DELIM = new Set([...'()<>[]{}/%'].map((c) => c.charCodeAt(0)));
const EOF = Symbol('end');
export class Lexer {
  constructor(readonly b: Uint8Array, public at = 0) {}
  private skip(): void {
    for (;;) {
      while (this.at < this.b.length && WHITE.has(this.b[this.at])) this.at += 1;
      if (this.b[this.at] !== 37) return;
      while (this.at < this.b.length && this.b[this.at] !== 10 && this.b[this.at] !== 13) this.at += 1;
    }
  }
  /** One object; in a content stream an operator is an `Op`. `EOF` at the end. */
  next(): Obj | typeof EOF {
    this.skip();
    const b = this.b, c = b[this.at];
    if (this.at >= b.length) return EOF;
    if (c === 47) { this.at += 1; return new Name(this.word().replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))); }
    if (c === 40) return this.text();
    if (c === 60) return b[this.at + 1] === 60 ? this.dict() : this.hex();
    if (c === 91) {
      this.at += 1;
      const out: Obj[] = [];
      for (;;) { this.skip(); if (this.at >= b.length) return no('array'); if (b[this.at] === 93) { this.at += 1; return out; } this.push(out); }
    }
    if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) { this.at += 1; return new Op(String.fromCharCode(c)); }
    const w = this.word();
    if (/^[+-]*\d*\.?\d*(?:-\d*)?$/.test(w) && /\d/.test(w)) { const n = Number.parseFloat(w.replace(/^[+-]*(?=[+-])/, '')); return Number.isFinite(n) ? n : 0; }
    return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : new Op(w);
  }
  /** Puts one object into a list; „12 0 R" becomes a reference. */
  private push(out: Obj[]): void {
    const o = this.next();
    if (o === EOF) return no('end');
    if (o instanceof Op) {
      const g = out[out.length - 1], n = out[out.length - 2];
      if (o.op === 'R' && typeof g === 'number' && typeof n === 'number') { out.length -= 2; out.push(new Ref(n)); return; }
      return no('object');
    }
    out.push(o);
  }
  private word(): string { const from = this.at; while (this.at < this.b.length && !WHITE.has(this.b[this.at]) && !DELIM.has(this.b[this.at])) this.at += 1; if (this.at === from) this.at += 1; return latin(this.b.subarray(from, this.at)); }
  private dict(): Dict {
    this.at += 2;
    const list: Obj[] = [];
    for (;;) { this.skip(); if (this.at >= this.b.length) return no('dictionary'); if (this.b[this.at] === 62) { this.at += this.b[this.at + 1] === 62 ? 2 : 1; break; } this.push(list); }
    const out = new Map<string, Obj>();
    for (let i = 0; i + 1 < list.length; i += 2) { const k = list[i]; if (!(k instanceof Name)) return no('dictionary'); out.set(k.name, list[i + 1]); }
    return out;
  }
  private hex(): Uint8Array {
    this.at += 1;
    let s = '';
    while (this.at < this.b.length && this.b[this.at] !== 62) { const c = String.fromCharCode(this.b[this.at]); if (/[0-9a-fA-F]/.test(c)) s += c; this.at += 1; }
    this.at += 1;
    if (s.length % 2 === 1) s += '0';
    return Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
  }
  private text(): Uint8Array {
    const out: number[] = [], b = this.b;
    let deep = 1;
    this.at += 1;
    for (; this.at < b.length; this.at += 1) {
      let c = b[this.at];
      if (c === 92) {
        c = b[this.at += 1];
        const plain = ({ 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 } as Record<number, number>)[c];
        if (plain !== undefined) out.push(plain);
        else if (c >= 48 && c <= 55) { let v = c - 48; for (let i = 0; i < 2 && b[this.at + 1] >= 48 && b[this.at + 1] <= 55; i += 1) v = v * 8 + b[this.at += 1] - 48; out.push(v & 255); }
        else if (c === 13) { if (b[this.at + 1] === 10) this.at += 1; } else if (c !== 10) out.push(c);
        continue;
      }
      if (c === 40) deep += 1; else if (c === 41 && (deep -= 1) === 0) { this.at += 1; break; }
      out.push(c);
    }
    return Uint8Array.from(out);
  }
}
export { EOF };

/* -- Unpacking ------------------------------------------------------------------------------------ */

const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LMORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
interface Huff { readonly count: Uint16Array; readonly symbol: Uint16Array }
function huff(lengths: readonly number[]): Huff {
  const count = new Uint16Array(16), symbol = new Uint16Array(lengths.length), offs = new Uint16Array(16);
  for (const l of lengths) count[l] += 1;
  count[0] = 0;
  for (let i = 1; i < 16; i += 1) offs[i] = offs[i - 1] + count[i - 1];
  lengths.forEach((l, s) => { if (l !== 0) symbol[offs[l]++] = s; });
  return { count, symbol };
}
let fixed: readonly [Huff, Huff] | null = null;
class Bytes {
  buf = new Uint8Array(65536); length = 0;
  room(n: number): void { if (this.length + n > this.buf.length) { if (this.length + n > 400e6) no('size'); const more = new Uint8Array(Math.max(this.buf.length * 2, this.length + n)); more.set(this.buf.subarray(0, this.length)); this.buf = more; } }
  push(c: number): void { this.room(1); this.buf[this.length++] = c; }
  done(): Uint8Array { return this.buf.slice(0, this.length); }
}
/** zlib (RFC 1950/1951). What stands after its end is ignored; what is broken is refused. */
export function inflate(b: Uint8Array): Uint8Array {
  let at = 2, bit = 0, held = 0;
  if ((b[0] & 15) !== 8 || ((b[0] << 8) | b[1]) % 31 !== 0) no('zlib');
  const out = new Bytes();
  const bits = (n: number): number => { while (bit < n) { if (at >= b.length) no('zlib end'); held |= b[at++] << bit; bit += 8; } const v = held & ((1 << n) - 1); held >>>= n; bit -= n; return v; };
  const read = (h: Huff): number => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l += 1) { code |= bits(1); const c = h.count[l]; if (code - c < first) return h.symbol[index + (code - first)]; index += c; first = (first + c) << 1; code <<= 1; } return no('zlib code'); };
  for (let last = false; !last;) {
    last = bits(1) === 1;
    const type = bits(2);
    if (type === 0) {
      held = 0; bit = 0;
      const n = b[at] | (b[at + 1] << 8);
      at += 4;
      if (at + n > b.length) no('zlib end');
      out.room(n); out.buf.set(b.subarray(at, at + n), out.length); out.length += n; at += n;
      continue;
    }
    if (type === 3) no('zlib type');
    let lit: Huff, dist: Huff;
    if (type === 1) { fixed ??= [huff(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))), huff(new Array<number>(30).fill(5))]; [lit, dist] = fixed; }
    else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array<number>(19).fill(0), all: number[] = [];
      for (let i = 0; i < nc; i += 1) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3);
      const h = huff(cl);
      while (all.length < nl + nd) { const s = read(h); if (s < 16) all.push(s); else { const v = s === 16 ? all[all.length - 1] ?? 0 : 0, n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); for (let i = 0; i < n; i += 1) all.push(v); } }
      lit = huff(all.slice(0, nl)); dist = huff(all.slice(nl, nl + nd));
    }
    for (;;) {
      const s = read(lit);
      if (s === 256) break;
      if (s < 256) { out.push(s); continue; }
      const n = LBASE[s - 257] + bits(LMORE[s - 257]), d = read(dist), back = DBASE[d] + bits(d < 4 ? 0 : (d >> 1) - 1);
      if (back > out.length) no('zlib distance');
      out.room(n);
      for (let i = 0; i < n; i += 1) { out.buf[out.length] = out.buf[out.length - back]; out.length += 1; }
    }
  }
  return out.done();
}
function lzw(b: Uint8Array, early: number): Uint8Array {
  const out = new Bytes();
  let table: Uint8Array[] = [], width = 9, held = 0, bit = 0, before: Uint8Array | null = null;
  const clear = () => { table = Array.from({ length: 258 }, (_, i) => Uint8Array.of(i)); width = 9; before = null; };
  clear();
  for (const c of b) {
    held = ((held << 8) | c) & 0xffffff; bit += 8;
    if (bit < width) continue;
    const code = (held >> (bit - width)) & ((1 << width) - 1);
    bit -= width;
    if (code === 256) { clear(); continue; }
    if (code === 257) return out.done();
    const entry: Uint8Array = table[code] ?? (before === null ? no('lzw') : Uint8Array.of(...before, before[0]));
    out.room(entry.length); out.buf.set(entry, out.length); out.length += entry.length;
    if (before !== null) table.push(Uint8Array.of(...before, entry[0]));
    before = entry;
    const n = table.length + early;
    width = n >= 2048 ? 12 : n >= 1024 ? 11 : n >= 512 ? 10 : 9;
  }
  return out.done();
}
function ascii85(b: Uint8Array): Uint8Array {
  const out: number[] = [];
  let group: number[] = [];
  for (const c of b) {
    if (c === 126) break;
    if (WHITE.has(c)) continue;
    if (c === 122 && group.length === 0) { out.push(0, 0, 0, 0); continue; }
    group.push(c - 33);
    if (group.length === 5) { const v = group.reduce((a, x) => a * 85 + x, 0); out.push((v / 16777216) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255); group = []; }
  }
  if (group.length > 1) { const n = group.length - 1; while (group.length < 5) group.push(84); const v = group.reduce((a, x) => a * 85 + x, 0); out.push(...[(v / 16777216) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255].slice(0, n)); }
  return Uint8Array.from(out);
}
function runs(b: Uint8Array): Uint8Array {
  const out = new Bytes();
  for (let i = 0; i < b.length && b[i] !== 128;) { const n = b[i]; if (n < 128) { for (let k = 0; k <= n; k += 1) out.push(b[i + 1 + k]); i += n + 2; } else { for (let k = 0; k < 257 - n; k += 1) out.push(b[i + 1]); i += 2; } }
  return out.done();
}
function unpredict(b: Uint8Array, p: Dict, num: (o: Obj | undefined, or: number) => number): Uint8Array {
  const kind = num(p.get('Predictor'), 1);
  if (kind === 1) return b;
  const colors = num(p.get('Colors'), 1), bpc = num(p.get('BitsPerComponent'), 8), columns = num(p.get('Columns'), 1);
  const step = Math.max(1, (colors * bpc) >> 3), row = (colors * bpc * columns + 7) >> 3;
  if (kind === 2) {
    if (bpc !== 8) return no('predictor');
    const out = b.slice();
    for (let y = 0; y < out.length; y += row) for (let x = step; x < row && y + x < out.length; x += 1) out[y + x] += out[y + x - step];
    return out;
  }
  const rows = Math.floor((b.length + row) / (row + 1)), out = new Uint8Array(rows * row);
  for (let y = 0; y < rows; y += 1) {
    const how = b[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
    for (let x = 0; x < row; x += 1) {
      const a = x >= step ? out[to + x - step] : 0, up = y > 0 ? out[to + x - row] : 0, c = x >= step && y > 0 ? out[to + x - row - step] : 0, v = b[from + x] ?? 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      out[to + x] = v + (how === 0 ? 0 : how === 1 ? a : how === 2 ? up : how === 3 ? (a + up) >> 1 : how === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : no('predictor'));
    }
  }
  return out;
}

/* -- The file -------------------------------------------------------------------------------------- */

export interface PdfPage { readonly width: number; readonly height: number; readonly rotate: number; readonly box: readonly [number, number, number, number]; readonly resources: Dict; readonly content: Uint8Array; readonly annots: readonly Obj[] }
const NOTHING: Dict = new Map();

export class PdfFile {
  private readonly objects = new Map<number, Obj>();
  private readonly unpacked = new WeakMap<Stream, { data: Uint8Array; image: string | null; parms: Dict }>();
  readonly pages: readonly PdfPage[] = [];

  constructor(b: Uint8Array) {
    if (!latin(b.subarray(0, 1024)).includes('%PDF-')) no('not a pdf');
    let root: Obj | undefined, locked = false;
    const trailer = (d: Dict) => { if (d.has('Encrypt')) locked = true; root = d.get('Root') ?? root; };
    const late: Stream[] = [];
    const isAt = (at: number, w: string) => { for (let i = 0; i < w.length; i += 1) if (b[at + i] !== w.charCodeAt(i)) return false; return true; };
    for (let at = 0; at < b.length; at += 1) {
      if (b[at] === 116 && isAt(at, 'trailer')) { const d = new Lexer(b, at + 7).next(); if (isDict(d as Obj)) trailer(d as Dict); at += 7; continue; }
      if (b[at] !== 111 || !isAt(at, 'obj') || b[at - 1] === 100) continue;
      /* „12 0 obj" read backwards. */
      const head = /(\d+)\s+(\d+)\s+$/.exec(latin(b.subarray(Math.max(0, at - 24), at)));
      if (head === null) continue;
      const lex = new Lexer(b, at + 3);
      let o: Obj | typeof EOF;
      try { o = lex.next(); } catch { continue; }
      if (o === EOF) continue;
      let end = lex.at;
      if (isDict(o)) {
        let s = end;
        while (WHITE.has(b[s])) s += 1;
        if (isAt(s, 'stream')) {
          s += 6;
          if (b[s] === 13) s += 1;
          if (b[s] === 10) s += 1;
          const said = o.get('Length');
          let to = typeof said === 'number' ? s + said : -1;
          const closes = (x: number) => { let y = x; while (y < b.length && y < x + 4 && WHITE.has(b[y])) y += 1; return isAt(y, 'endstream'); };
          if (to < 0 || !closes(to)) { to = s; while (to < b.length && !(b[to] === 101 && isAt(to, 'endstream'))) to += 1; if (said instanceof Ref) { /* its length stands elsewhere: only the line end before the word is not part of it */ if (b[to - 1] === 10) to -= 1; if (b[to - 1] === 13) to -= 1; } }
          const stream = new Stream(o, b.subarray(s, to));
          const type = o.get('Type');
          if (type instanceof Name && type.name === 'XRef') trailer(o);
          if (type instanceof Name && type.name === 'ObjStm') late.push(stream);
          o = stream; end = to;
        }
      }
      this.objects.set(Number(head[1]), o);
      at = Math.max(at, end - 1);
    }
    if (locked) no('encrypted');
    for (const s of late) {
      const data = this.data(s), n = this.num(s.dict.get('N'), 0), first = this.num(s.dict.get('First'), 0), lex = new Lexer(data), heads: number[] = [];
      for (let i = 0; i < 2 * n; i += 1) { const x = lex.next(); heads.push(typeof x === 'number' ? x : no('object stream')); }
      for (let i = 0; i < n; i += 1) { const o = new Lexer(data, first + heads[2 * i + 1]).next(); if (o !== EOF) this.objects.set(heads[2 * i], o); }
    }
    const catalog = this.get(root) ?? [...this.objects.values()].find((o) => isDict(o) && this.word(o.get('Type')) === 'Catalog');
    if (!isDict(catalog)) return no('no catalog');
    /* Layers that are switched off at the beginning: they would have to be left out. */
    const layers = this.get(this.dict(this.dict(catalog.get('OCProperties')).get('D')).get('OFF'));
    if (isList(layers) && layers.length > 0) no('layers');
    const pages: PdfPage[] = [], seen = new Set<Obj>();
    const walk = (node: Dict, from: Dict) => {
      if (seen.has(node)) return no('page tree');
      seen.add(node);
      const mine = new Map(from);
      for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) if (node.has(k)) mine.set(k, node.get(k)!);
      const kids = this.get(node.get('Kids'));
      if (isList(kids)) { for (const k of kids) { const kid = this.get(k); if (isDict(kid)) walk(kid, mine); } return; }
      pages.push(this.page(node, mine));
    };
    walk(this.dict(catalog.get('Pages')), NOTHING);
    if (pages.length === 0) no('no pages');
    this.pages = pages;
  }

  private page(node: Dict, from: Dict): PdfPage {
    const media = this.box(from.get('MediaBox')) ?? [0, 0, 612, 792], crop = this.box(from.get('CropBox')) ?? media;
    const box = [Math.max(media[0], crop[0]), Math.max(media[1], crop[1]), Math.min(media[2], crop[2]), Math.min(media[3], crop[3])] as const;
    const rotate = ((Math.round(this.num(from.get('Rotate'), 0) / 90) % 4) + 4) % 4, w = box[2] - box[0], h = box[3] - box[1];
    if (!(w > 1 && h > 1)) return no('page size');
    const c = this.get(node.get('Contents')), list = isList(c) ? c.map((x) => this.get(x)) : [c], parts = list.filter((x): x is Stream => x instanceof Stream).map((x) => this.data(x));
    const content = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0));
    let at = 0;
    for (const p of parts) { content.set(p, at); at += p.length; content[at++] = 10; }
    const annots = this.get(node.get('Annots'));
    return { width: rotate % 2 === 1 ? h : w, height: rotate % 2 === 1 ? w : h, rotate, box, resources: this.dict(from.get('Resources')), content, annots: isList(annots) ? annots : [] };
  }

  get(o: Obj | undefined): Obj | undefined { for (let i = 0; o instanceof Ref; i += 1) { if (i > 20) return no('reference'); o = this.objects.get(o.num); } return o; }
  dict(o: Obj | undefined): Dict { const d = this.get(o); return isDict(d) ? d : d instanceof Stream ? d.dict : NOTHING; }
  num(o: Obj | undefined, or: number): number { const n = this.get(o); return typeof n === 'number' ? n : or; }
  word(o: Obj | undefined): string { const n = this.get(o); return n instanceof Name ? n.name : ''; }
  list(o: Obj | undefined): readonly number[] | null { const l = this.get(o); if (!isList(l)) return null; const out = l.map((x) => this.get(x)); return out.every((x): x is number => typeof x === 'number') ? out : null; }
  box(o: Obj | undefined): readonly [number, number, number, number] | null { const l = this.list(o); return l === null || l.length < 4 ? null : [Math.min(l[0], l[2]), Math.min(l[1], l[3]), Math.max(l[0], l[2]), Math.max(l[1], l[3])]; }

  /** A stream unpacked. A picture packed as JPEG stays as it is (`image: 'DCTDecode'`). */
  open(s: Stream): { readonly data: Uint8Array; readonly image: string | null; readonly parms: Dict } {
    const had = this.unpacked.get(s);
    if (had !== undefined) return had;
    const f = this.get(s.dict.get('Filter') ?? s.dict.get('F')), p = this.get(s.dict.get('DecodeParms') ?? s.dict.get('DP'));
    const filters = (isList(f) ? f : f === undefined || f === null ? [] : [f]).map((x) => this.word(x)), parms = isList(p) ? p : [p ?? null];
    let data = s.raw, image: string | null = null, last: Dict = NOTHING;
    filters.forEach((name, i) => {
      const parm = this.dict(parms[i]), num = (o: Obj | undefined, or: number) => this.num(o, or);
      if (image !== null) no('filter order');
      switch (name) {
        case 'FlateDecode': case 'Fl': data = unpredict(inflate(data), parm, num); break;
        case 'LZWDecode': case 'LZW': data = unpredict(lzw(data, num(parm.get('EarlyChange'), 1)), parm, num); break;
        case 'ASCII85Decode': case 'A85': data = ascii85(data); break;
        case 'ASCIIHexDecode': case 'AHx': { const h = latin(data).replace(/>[^]*$/, '').replace(/[^0-9a-fA-F]/g, ''); data = Uint8Array.from((h.length % 2 === 1 ? `${h}0` : h).match(/../g) ?? [], (x) => parseInt(x, 16)); break; }
        case 'RunLengthDecode': case 'RL': data = runs(data); break;
        case 'DCTDecode': case 'DCT': image = 'DCTDecode'; last = parm; break;
        default: no(`filter ${name}`);
      }
    });
    const made = { data, image, parms: last };
    this.unpacked.set(s, made);
    return made;
  }
  data(s: Stream): Uint8Array { const o = this.open(s); return o.image === null ? o.data : no('picture as text'); }
}
