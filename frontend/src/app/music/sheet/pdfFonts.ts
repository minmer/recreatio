/**
 * 2026-12-28 — THE FONTS OF A PDF AS OUTLINES (documentation/MUSIC.md, „Sheet music as pages"). Notes, clefs and accidentals are glyphs of embedded fonts, and a browser
 * will not load half of them as web fonts (no name table, no usable character map). So the outlines are read here: TrueType, CFF (Type1C, CID), Type 1, and
 * Type 3, whose glyphs are small drawings. A glyph that is not there ends with `PdfUnsupported` — never with a gap.
 *
 * Pure — no DOM.
 */
import { EOF, Lexer, Name, Op, PdfUnsupported, Stream, isDict, isList, type Dict, type Obj, type PdfFile } from './pdfFile';

const no = (what: string): never => { throw new PdfUnsupported(what); };
/** Flat commands: 0 x y (move), 1 x y (line), 2 x1 y1 x2 y2 x y (curve), 3 (close). In the units of the font. */
export type Outline = readonly number[];
export interface Glyph {
  readonly code: number;
  /** How far the pen goes on, per 1 unit of font size; NaN = the drawing measures it (a system font without widths). */
  readonly width: number;
  readonly space: boolean;
  /** The glyph's outline and the matrix from its units to 1 unit of font size. */
  readonly outline?: Outline; readonly matrix?: readonly number[];
  /** Written with a font of the system (one of the 14 fonts every reader has). */
  readonly text?: string;
  /** Type 3: its own small drawing. */
  readonly drawing?: Stream;
}
export interface PdfFont { readonly key: string; readonly css: string | null; readonly resources: Dict | null; readonly matrix: readonly number[]; glyphs(b: Uint8Array): readonly Glyph[] }

/* -- Names of glyphs ------------------------------------------------------------------------------- */

const ASCII = 'space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde';
const REST = 'exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash dagger daggerdbl periodcentered paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex tilde macron breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ordfeminine Lslash Oslash OE ordmasculine ae dotlessi lslash oslash oe germandbls onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide brokenbar degree thorn threequarters twosuperior registered minus eth multiply threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring Atilde Ccedilla Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde Oacute Ocircumflex Odieresis Ograve Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde ccedilla eacute ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ocircumflex odieresis ograve otilde scaron uacute ucircumflex udieresis ugrave yacute ydieresis zcaron';
const EXPERT = 'exclamsmall Hungarumlautsmall dollaroldstyle dollarsuperior ampersandsmall Acutesmall parenleftsuperior parenrightsuperior twodotenleader onedotenleader zerooldstyle oneoldstyle twooldstyle threeoldstyle fouroldstyle fiveoldstyle sixoldstyle sevenoldstyle eightoldstyle nineoldstyle commasuperior threequartersemdash periodsuperior questionsmall asuperior bsuperior centsuperior dsuperior esuperior isuperior lsuperior msuperior nsuperior osuperior rsuperior ssuperior tsuperior ff ffi ffl parenleftinferior parenrightinferior Circumflexsmall hyphensuperior Gravesmall Asmall Bsmall Csmall Dsmall Esmall Fsmall Gsmall Hsmall Ismall Jsmall Ksmall Lsmall Msmall Nsmall Osmall Psmall Qsmall Rsmall Ssmall Tsmall Usmall Vsmall Wsmall Xsmall Ysmall Zsmall colonmonetary onefitted rupiah Tildesmall exclamdownsmall centoldstyle Lslashsmall Scaronsmall Zcaronsmall Dieresissmall Brevesmall Caronsmall Dotaccentsmall Macronsmall figuredash hypheninferior Ogoneksmall Ringsmall Cedillasmall questiondownsmall oneeighth threeeighths fiveeighths seveneighths onethird twothirds zerosuperior foursuperior fivesuperior sixsuperior sevensuperior eightsuperior ninesuperior zeroinferior oneinferior twoinferior threeinferior fourinferior fiveinferior sixinferior seveninferior eightinferior nineinferior centinferior dollarinferior periodinferior commainferior Agravesmall Aacutesmall Acircumflexsmall Atildesmall Adieresissmall Aringsmall AEsmall Ccedillasmall Egravesmall Eacutesmall Ecircumflexsmall Edieresissmall Igravesmall Iacutesmall Icircumflexsmall Idieresissmall Ethsmall Ntildesmall Ogravesmall Oacutesmall Ocircumflexsmall Otildesmall Odieresissmall OEsmall Oslashsmall Ugravesmall Uacutesmall Ucircumflexsmall Udieresissmall Yacutesmall Thornsmall Ydieresissmall 001.000 001.001 001.002 001.003 Black Bold Book Light Medium Regular Roman Semibold';
/** The 391 standard strings of CFF; the first 149 are also the order of the standard encoding. */
export const CFF_NAMES: readonly string[] = ['.notdef', ...ASCII.split(' '), ...REST.split(' '), ...EXPERT.split(' ')];
const STANDARD: readonly string[] = (() => {
  const out = new Array<string>(256).fill('');
  for (let i = 0; i < 95; i += 1) out[32 + i] = CFF_NAMES[1 + i];
  const codes = [161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 177, 178, 179, 180, 182, 183, 184, 185, 186, 187, 188, 189, 191, 193, 194, 195, 196, 197, 198, 199, 200, 202, 203, 205, 206, 207, 208, 225, 227, 232, 233, 234, 235, 241, 245, 248, 249, 250, 251];
  codes.forEach((c, i) => { out[c] = CFF_NAMES[96 + i]; });
  return out;
})();
const REST_CHARS = '¡¢£⁄¥ƒ§¤\'“«‹›ﬁﬂ–†‡·¶•‚„”»…‰¿`´ˆ˜¯˘˙¨˚¸˝˛ˇ—ÆªŁØŒºæıłøœß¹¬µ™Ð½±Þ¼÷¦°þ¾²®−ð×³©ÁÂÄÀÅÃÇÉÊËÈÍÎÏÌÑÓÔÖÒÕŠÚÛÜÙÝŸŽáâäàåãçéêëèíîïìñóôöòõšúûüùýÿž'; // i18n-ignore — characters, not words
const UNICODE = new Map<string, string>(), NAME_OF = new Map<string, string>();
ASCII.split(' ').forEach((n, i) => UNICODE.set(n, n === 'quoteright' ? '’' : n === 'quoteleft' ? '‘' : String.fromCharCode(32 + i)));
[...REST_CHARS].forEach((c, i) => UNICODE.set(REST.split(' ')[i], c));
for (const [n, c] of [['Euro', '€'], ['nbspace', '\u00a0'], ['sfthyphen', '\u00ad'], ['Dcroat', 'Đ'], ['dcroat', 'đ'], ['dotlessj', 'ȷ'], ['ff', 'ﬀ'], ['ffi', 'ﬃ'], ['ffl', 'ﬄ'], ['overscore', '¯'], ['middot', '·'], ['Lcaron', 'Ľ'], ['musicalnote', '♪'], ['musicalnotedbl', '♫']] as const) UNICODE.set(n, c);
for (const [n, c] of UNICODE) if (!NAME_OF.has(c)) NAME_OF.set(c, n);
NAME_OF.set('`', 'grave'); NAME_OF.set('\u00a0', 'space'); NAME_OF.set('\u00ad', 'hyphen');
const ACCENT: Readonly<Record<string, string>> = { acute: '\u0301', grave: '\u0300', circumflex: '\u0302', dieresis: '\u0308', tilde: '\u0303', ring: '\u030a', caron: '\u030c', cedilla: '\u0327', ogonek: '\u0328', breve: '\u0306', macron: '\u0304', dotaccent: '\u0307', hungarumlaut: '\u030b', commaaccent: '\u0326' };
/** The character a glyph's name stands for; '' = not known. */
export function charOf(name: string): string {
  const had = UNICODE.get(name);
  if (had !== undefined) return had;
  const u = /^(?:uni([0-9A-F]{4})|u([0-9A-F]{4,6}))(?:\.|$)/.exec(name);
  if (u !== null) return String.fromCodePoint(parseInt(u[1] ?? u[2], 16));
  const a = /^([A-Za-z])([a-z]+)$/.exec(name), mark = a === null ? undefined : ACCENT[a[2]];
  if (a !== null && mark !== undefined) { const c = (a[1] + mark).normalize('NFC'); if (c.length === 1) return c; }
  const dot = name.indexOf('.');
  return dot > 0 ? charOf(name.slice(0, dot)) : '';
}
const table = (label: string): readonly string[] => { const d = new TextDecoder(label); return Array.from({ length: 256 }, (_, i) => (i < 32 ? '' : nameOf(d.decode(Uint8Array.of(i))))); };
function nameOf(c: string): string {
  const had = NAME_OF.get(c);
  if (had !== undefined) return had;
  const d = c.normalize('NFD'), mark = Object.entries(ACCENT).find(([, m]) => m === d[1]);
  return d.length === 2 && mark !== undefined ? d[0] + mark[0] : c === '' ? '' : `uni${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
}
let win: readonly string[] | null = null, mac: readonly string[] | null = null;
const winAnsi = () => (win ??= table('windows-1252').map((n, i) => (n === '' || (n.startsWith('uni00') && i > 126 && i < 160) ? 'bullet' : n === 'quoteright' && i === 39 ? 'quotesingle' : n)));
const macRoman = () => (mac ??= table('macintosh'));

/* -- Outlines ---------------------------------------------------------------------------------------- */

/** What an embedded font file gives: a glyph by its number, and the ways to its number. */
interface Program { outline(gid: number): Outline; readonly matrix: readonly number[]; byName(name: string): number; readonly builtin: readonly string[]; cid(cid: number): number; code(code: number, name: string, symbolic: boolean): number; readonly count: number }

class View {
  readonly v: DataView;
  constructor(readonly b: Uint8Array) { this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  u8(at: number): number { return this.v.getUint8(at); }
  u16(at: number): number { return this.v.getUint16(at); }
  i16(at: number): number { return this.v.getInt16(at); }
  u32(at: number): number { return this.v.getUint32(at); }
}

function sfnt(b: Uint8Array): Map<string, Uint8Array> {
  const v = new View(b), out = new Map<string, Uint8Array>();
  let at = 0;
  if (v.u32(0) === 0x74746366) at = v.u32(12);
  for (let i = 0, n = v.u16(at + 4); i < n; i += 1) { const e = at + 12 + 16 * i, off = v.u32(e + 8); out.set(String.fromCharCode(...b.subarray(e, e + 4)), b.subarray(off, off + v.u32(e + 12))); }
  return out;
}

function trueType(b: Uint8Array): Program {
  const t = sfnt(b), need = (n: string) => new View(t.get(n) ?? no(`font table ${n}`));
  if (t.has('CFF ') && !t.has('glyf')) { const c = cff(t.get('CFF ')!), maps = t.has('cmap') ? charMaps(new View(t.get('cmap')!)) : []; return { ...c, code: (code, name, symbolic) => { const by = c.byName(name); return by > 0 ? by : throughMaps(maps, code, name, symbolic); } }; }
  const head = need('head'), glyf = need('glyf'), loca = need('loca'), long = head.i16(50) === 1, units = head.u16(18), count = t.has('maxp') ? need('maxp').u16(4) : loca.b.length / (long ? 4 : 2) - 1;
  const maps = t.has('cmap') ? charMaps(new View(t.get('cmap')!)) : [], names = t.has('post') ? postNames(new View(t.get('post')!)) : new Map<string, number>();
  const where = (g: number) => (long ? loca.u32(4 * g) : 2 * loca.u16(2 * g));
  const outline = (g: number, deep = 0): number[] => {
    if (deep > 8 || g < 0 || g >= count) return no('glyph');
    const from = where(g), to = where(g + 1), out: number[] = [];
    if (to <= from) return out;
    const n = glyf.i16(from);
    let at = from + 10;
    if (n < 0) {
      for (let more = true; more;) {
        const f = glyf.u16(at), sub = glyf.u16(at + 2);
        at += 4;
        let dx: number, dy: number;
        if (f & 1) { dx = glyf.i16(at); dy = glyf.i16(at + 2); at += 4; } else { dx = glyf.v.getInt8(at); dy = glyf.v.getInt8(at + 1); at += 2; }
        if (!(f & 2)) no('glyph parts');
        let m = [1, 0, 0, 1];
        const f2 = (x: number) => glyf.i16(x) / 16384;
        if (f & 8) { m = [f2(at), 0, 0, f2(at)]; at += 2; } else if (f & 64) { m = [f2(at), 0, 0, f2(at + 2)]; at += 4; } else if (f & 128) { m = [f2(at), f2(at + 2), f2(at + 4), f2(at + 6)]; at += 8; }
        mapped(outline(sub, deep + 1), [...m, dx, dy], out);
        more = (f & 32) !== 0;
      }
      return out;
    }
    const ends = Array.from({ length: n }, (_, i) => glyf.u16(at + 2 * i)), points = n === 0 ? 0 : ends[n - 1] + 1;
    at += 2 * n; at += 2 + glyf.u16(at);
    const flags: number[] = [];
    while (flags.length < points) { const f = glyf.u8(at++); flags.push(f); if (f & 8) for (let r = glyf.u8(at++); r > 0; r -= 1) flags.push(f); }
    const read = (short: number, same: number) => { let v = 0; return flags.map((f) => { if (f & short) v += f & same ? glyf.u8(at++) : -glyf.u8(at++); else if (!(f & same)) { v += glyf.i16(at); at += 2; } return v; }); };
    const xs = read(2, 16), ys = read(4, 32);
    let first = 0;
    for (const end of ends) {
      const p = Array.from({ length: end - first + 1 }, (_, i) => ({ x: xs[first + i], y: ys[first + i], on: (flags[first + i] & 1) === 1 }));
      first = end + 1;
      if (p.length < 2) continue;
      const mid = (a: { x: number; y: number }, c: { x: number; y: number }) => ({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, on: true });
      let k = p.findIndex((q) => q.on);
      const start = k < 0 ? mid(p[p.length - 1], p[0]) : p[k];
      if (k < 0) k = -1;
      out.push(0, start.x, start.y);
      let pen = start, ctl: { x: number; y: number } | null = null;
      const quad = (c: { x: number; y: number }, q: { x: number; y: number }) => { out.push(2, pen.x + (2 / 3) * (c.x - pen.x), pen.y + (2 / 3) * (c.y - pen.y), q.x + (2 / 3) * (c.x - q.x), q.y + (2 / 3) * (c.y - q.y), q.x, q.y); };
      for (let i = 1; i <= p.length; i += 1) {
        const q = i === p.length && k >= 0 ? start : p[(k + i + p.length) % p.length];
        if (q.on) { if (ctl !== null) quad(ctl, q); else out.push(1, q.x, q.y); pen = q; ctl = null; } else { if (ctl !== null) { const m = mid(ctl, q); quad(ctl, m); pen = m; } ctl = q; }
      }
      if (ctl !== null) quad(ctl, start);
      out.push(3);
    }
    return out;
  };
  return { outline, matrix: [1 / units, 0, 0, 1 / units, 0, 0], byName: (n) => names.get(n) ?? 0, builtin: [], cid: (c) => c, code: (code, name, symbolic) => { const g = throughMaps(maps, code, name, symbolic); return g > 0 ? g : names.get(name) ?? 0; }, count };
}
function mapped(from: readonly number[], m: readonly number[], to: number[]): void {
  for (let i = 0; i < from.length;) { const op = from[i]; to.push(op); i += 1; for (let k = op === 3 ? 0 : op === 2 ? 3 : 1; k > 0; k -= 1, i += 2) to.push(from[i] * m[0] + from[i + 1] * m[2] + m[4], from[i] * m[1] + from[i + 1] * m[3] + m[5]); }
}
interface CharMap { readonly platform: number; readonly encoding: number; get(code: number): number }
function charMaps(v: View): readonly CharMap[] {
  return Array.from({ length: v.u16(2) }, (_, i) => {
    const e = 4 + 8 * i, at = v.u32(e + 4), format = v.u16(at);
    const get = (c: number): number => {
      if (format === 0) return c < 256 ? v.u8(at + 6 + c) : 0;
      if (format === 6) { const first = v.u16(at + 6), n = v.u16(at + 8); return c >= first && c < first + n ? v.u16(at + 10 + 2 * (c - first)) : 0; }
      if (format === 4) {
        const n = v.u16(at + 6) / 2;
        for (let s = 0; s < n; s += 1) {
          if (c > v.u16(at + 14 + 2 * s)) continue;
          const start = v.u16(at + 16 + 2 * n + 2 * s), delta = v.u16(at + 16 + 4 * n + 2 * s), ro = at + 16 + 6 * n + 2 * s, off = v.u16(ro);
          if (c < start) return 0;
          if (off === 0) return (c + delta) & 0xffff;
          const g = v.u16(ro + off + 2 * (c - start));
          return g === 0 ? 0 : (g + delta) & 0xffff;
        }
        return 0;
      }
      if (format === 12) { for (let g = 0, n = v.u32(at + 12); g < n; g += 1) { const r = at + 16 + 12 * g; if (c >= v.u32(r) && c <= v.u32(r + 4)) return v.u32(r + 8) + c - v.u32(r); } return 0; }
      return 0;
    };
    return { platform: v.u16(e), encoding: v.u16(e + 2), get };
  });
}
/** `symbolic`: the font says that its codes are its own (every font of notes, and many cut-down ones) — then the names in the file mean nothing. */
function throughMaps(maps: readonly CharMap[], code: number, name: string, symbolic: boolean): number {
  const of = (p: number, e: number) => maps.find((m) => m.platform === p && m.encoding === e);
  const unicode = of(3, 1) ?? of(3, 10) ?? maps.find((m) => m.platform === 0), symbol = of(3, 0), old = of(1, 0);
  const own = () => { if (symbol !== undefined) for (const base of [0xf000, 0, 0xf100, 0xf200]) { const g = symbol.get(base + code); if (g > 0) return g; } return 0; };
  if (symbolic) { const g = own() || (old?.get(code) ?? 0); if (g > 0) return g; }
  const c = name === '' ? '' : charOf(name);
  if (c !== '' && unicode !== undefined) { const g = unicode.get(c.codePointAt(0)!); if (g > 0) return g; }
  if (name !== '' && old !== undefined) { const at = macRoman().indexOf(name); const g = at < 0 ? 0 : old.get(at); if (g > 0) return g; }
  { const g = own(); if (g > 0) return g; }
  if (name === '' && old !== undefined) { const g = old.get(code); if (g > 0) return g; }
  if (name === '' && unicode !== undefined) return unicode.get(code) || unicode.get(0xf000 + code);
  return 0;
}
function postNames(v: View): Map<string, number> {
  const out = new Map<string, number>();
  if (v.b.length < 34 || v.u32(0) !== 0x20000) return out;
  const n = v.u16(32), own: string[] = [];
  for (let at = 34 + 2 * n; at < v.b.length;) { const l = v.u8(at); own.push(String.fromCharCode(...v.b.subarray(at + 1, at + 1 + l))); at += 1 + l; }
  for (let g = 0; g < n; g += 1) { const i = v.u16(34 + 2 * g); if (i >= 258 && own[i - 258] !== undefined && !out.has(own[i - 258])) out.set(own[i - 258], g); }
  return out;
}

/* -- CFF ----------------------------------------------------------------------------------------------- */

function index(v: View, at: number): { readonly items: readonly Uint8Array[]; readonly end: number } {
  const n = v.u16(at);
  if (n === 0) return { items: [], end: at + 2 };
  const size = v.u8(at + 2), off = (i: number) => { let x = 0; for (let k = 0; k < size; k += 1) x = x * 256 + v.u8(at + 3 + i * size + k); return x; }, base = at + 2 + (n + 1) * size;
  return { items: Array.from({ length: n }, (_, i) => v.b.subarray(base + off(i), base + off(i + 1))), end: base + off(n) };
}
function cffDict(b: Uint8Array): Map<number, number[]> {
  const out = new Map<number, number[]>();
  let args: number[] = [];
  for (let i = 0; i < b.length;) {
    const c = b[i++];
    if (c <= 21) { out.set(c === 12 ? 1200 + b[i++] : c, args); args = []; }
    else if (c === 28) { args.push(((b[i] << 24) >> 16) | b[i + 1]); i += 2; } else if (c === 29) { args.push((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]); i += 4; }
    else if (c === 30) { let s = ''; for (let end = false; !end;) { const x = b[i++]; for (const q of [x >> 4, x & 15]) { if (q === 15) { end = true; break; } s += '0123456789.EE?-'[q]; if (q === 12) s += '-'; } } args.push(Number.parseFloat(s)); }
    else if (c <= 246) args.push(c - 139); else if (c <= 250) args.push((c - 247) * 256 + b[i++] + 108); else args.push(-(c - 251) * 256 - b[i++] - 108);
  }
  return out;
}
function cff(b: Uint8Array): Program {
  const v = new View(b), names = index(v, v.u8(2)), tops = index(v, names.end), strings = index(v, tops.end), globals = index(v, strings.end);
  const top = cffDict(tops.items[0] ?? no('cff')), one = (k: number, or: number) => top.get(k)?.[0] ?? or;
  const chars = index(v, one(17, 0) || no('cff')).items, count = chars.length, cidKeyed = top.has(1230);
  const sid = (s: number) => (s < 391 ? CFF_NAMES[s] : strings.items[s - 391] === undefined ? '' : String.fromCharCode(...strings.items[s - 391]));
  /* Which name (or CID) each glyph has. */
  const charset = new Array<number>(count).fill(0), at = one(15, 0);
  if (at <= 2) { if (at !== 0) no('expert charset'); for (let g = 0; g < count; g += 1) charset[g] = g; }
  else {
    const f = v.u8(at);
    let p = at + 1;
    for (let g = 1; g < count;) { const first = v.u16(p); p += 2; if (f === 0) { charset[g++] = first; continue; } const left = f === 1 ? v.u8(p) : v.u16(p); p += f === 1 ? 1 : 2; for (let k = 0; k <= left && g < count; k += 1) charset[g++] = first + k; }
  }
  const byName = new Map<string, number>(), byCid = new Map<number, number>();
  charset.forEach((s, g) => { if (cidKeyed) byCid.set(s, g); else if (!byName.has(sid(s))) byName.set(sid(s), g); });
  /* The font's own encoding. */
  let builtin: string[] = [...STANDARD];
  const enc = one(16, 0);
  if (enc === 1) no('expert encoding');
  if (enc > 1 && !cidKeyed) {
    builtin = new Array<string>(256).fill('');
    const f = v.u8(enc), n = v.u8(enc + 1);
    let p = enc + 2, g = 1;
    if ((f & 127) === 0) for (let i = 0; i < n; i += 1) builtin[v.u8(p++)] = sid(charset[g++] ?? 0);
    else for (let i = 0; i < n; i += 1) { const first = v.u8(p), left = v.u8(p + 1); p += 2; for (let k = 0; k <= left; k += 1) builtin[first + k] = sid(charset[g++] ?? 0); }
    if (f & 128) for (let i = v.u8(p++); i > 0; i -= 1) { builtin[v.u8(p)] = sid(v.u16(p + 1)); p += 3; }
  }
  const locals = (d: Map<number, number[]>): readonly Uint8Array[] => { const pr = d.get(18); if (pr === undefined) return []; const [size, off] = pr, sub = cffDict(b.subarray(off, off + size)).get(19)?.[0]; return sub === undefined ? [] : index(v, off + sub).items; };
  let part = (_: number): { subrs: readonly Uint8Array[]; matrix: readonly number[] | null } => ({ subrs: mine, matrix: null });
  const mine = locals(top);
  if (cidKeyed) {
    const parts = index(v, one(1236, 0)).items.map((x) => { const d = cffDict(x); return { subrs: locals(d), matrix: d.get(1207) ?? null }; }), sel = one(1237, 0), f = v.u8(sel);
    const which = (g: number): number => { if (f === 0) return v.u8(sel + 1 + g); if (f !== 3) return no('cff select'); const n = v.u16(sel + 1); for (let i = 0; i < n; i += 1) if (g >= v.u16(sel + 3 + 3 * i) && g < v.u16(sel + 6 + 3 * i)) return v.u8(sel + 5 + 3 * i); return 0; };
    part = (g) => parts[which(g)] ?? no('cff part');
  }
  const own = top.get(1207), matrix = own ?? [0.001, 0, 0, 0.001, 0, 0];
  const outline = (g: number): Outline => {
    if (g < 0 || g >= count) return no('glyph');
    const p = part(g), drawn = type2(chars[g], globals.items, p.subrs, (code) => chars[byName.get(STANDARD[code]) ?? no('accent')]);
    if (p.matrix === null || !cidKeyed) return drawn;
    /* The part has a matrix of its own: with the font's, or instead of it. */
    const out: number[] = [];
    mapped(drawn, own === undefined ? p.matrix.map((x) => x * 1000) : p.matrix, out);
    return out;
  };
  return { outline, matrix, byName: (n) => byName.get(n) ?? 0, builtin, cid: (c) => (cidKeyed ? byCid.get(c) ?? 0 : c), code: (_, n) => byName.get(n) ?? 0, count };
}

/** A glyph of CFF (Type 2 charstring). */
function type2(code: Uint8Array, globals: readonly Uint8Array[], locals: readonly Uint8Array[], accent: (code: number) => Uint8Array): number[] {
  const out: number[] = [], st: number[] = [];
  let x = 0, y = 0, hints = 0, open = false, done = false;
  const bias = (l: readonly unknown[]) => (l.length < 1240 ? 107 : l.length < 33900 ? 1131 : 32768);
  const move = (dx: number, dy: number) => { if (open) out.push(3); open = true; x += dx; y += dy; out.push(0, x, y); };
  const line = (dx: number, dy: number) => { x += dx; y += dy; out.push(1, x, y); };
  const curve = (a: number, b: number, c: number, d: number, e: number, f: number) => { const x1 = x + a, y1 = y + b, x2 = x1 + c, y2 = y1 + d; x = x2 + e; y = y2 + f; out.push(2, x1, y1, x2, y2, x, y); };
  const run = (b: Uint8Array | undefined, deep: number): void => {
    if (b === undefined || deep > 12) return no('charstring');
    for (let i = 0; i < b.length && !done;) {
      const c = b[i++];
      if (c >= 32) { if (c <= 246) st.push(c - 139); else if (c <= 250) st.push((c - 247) * 256 + b[i++] + 108); else if (c <= 254) st.push(-(c - 251) * 256 - b[i++] - 108); else { st.push(((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) / 65536); i += 4; } continue; }
      if (c === 28) { st.push(((b[i] << 24) >> 16) | b[i + 1]); i += 2; continue; }
      switch (c) {
        case 1: case 3: case 18: case 23: hints += st.length >> 1; st.length = 0; break;
        case 19: case 20: hints += st.length >> 1; st.length = 0; i += (hints + 7) >> 3; break;
        case 21: { const [dx, dy] = st.slice(-2); move(dx, dy); st.length = 0; break; }
        case 22: move(st[st.length - 1], 0); st.length = 0; break;
        case 4: move(0, st[st.length - 1]); st.length = 0; break;
        case 5: for (let k = 0; k + 1 < st.length; k += 2) line(st[k], st[k + 1]); st.length = 0; break;
        case 6: case 7: st.forEach((d, k) => ((c === 6) === (k % 2 === 0) ? line(d, 0) : line(0, d))); st.length = 0; break;
        case 8: for (let k = 0; k + 5 < st.length; k += 6) curve(st[k], st[k + 1], st[k + 2], st[k + 3], st[k + 4], st[k + 5]); st.length = 0; break;
        case 24: { let k = 0; for (; k + 7 < st.length; k += 6) curve(st[k], st[k + 1], st[k + 2], st[k + 3], st[k + 4], st[k + 5]); line(st[k], st[k + 1]); st.length = 0; break; }
        case 25: { let k = 0; for (; k + 7 < st.length; k += 2) line(st[k], st[k + 1]); curve(st[k], st[k + 1], st[k + 2], st[k + 3], st[k + 4], st[k + 5]); st.length = 0; break; }
        case 26: { let k = st.length % 4, d = k === 1 ? st[0] : 0; for (; k + 3 < st.length; k += 4) { curve(d, st[k], st[k + 1], st[k + 2], 0, st[k + 3]); d = 0; } st.length = 0; break; }
        case 27: { let k = st.length % 4, d = k === 1 ? st[0] : 0; for (; k + 3 < st.length; k += 4) { curve(st[k], d, st[k + 1], st[k + 2], st[k + 3], 0); d = 0; } st.length = 0; break; }
        case 30: case 31: {
          let flat = c === 31;
          for (let k = 0; k + 3 < st.length; k += 4) { const last = st.length - k === 5 ? st[k + 4] : 0; if (flat) curve(st[k], 0, st[k + 1], st[k + 2], last, st[k + 3]); else curve(0, st[k], st[k + 1], st[k + 2], st[k + 3], last); flat = !flat; }
          st.length = 0; break;
        }
        case 10: run(locals[st.pop()! + bias(locals)], deep + 1); break;
        case 29: run(globals[st.pop()! + bias(globals)], deep + 1); break;
        case 11: return;
        case 14:
          if (st.length >= 4) { const [adx, ady, base, acc] = st.slice(-4); st.length = 0; out.push(...type2(accent(base), globals, locals, accent)); mapped(type2(accent(acc), globals, locals, accent), [1, 0, 0, 1, adx, ady], out); }
          done = true; break;
        case 12: {
          const op = b[i++], s = st;
          if (op === 34) { curve(s[0], 0, s[1], s[2], s[3], 0); curve(s[4], 0, s[5], -s[2], s[6], 0); }
          else if (op === 35) { curve(s[0], s[1], s[2], s[3], s[4], s[5]); curve(s[6], s[7], s[8], s[9], s[10], s[11]); }
          else if (op === 36) { curve(s[0], s[1], s[2], s[3], s[4], 0); curve(s[5], 0, s[6], s[7], s[8], -(s[1] + s[3] + s[7])); }
          else if (op === 37) { const dx = s[0] + s[2] + s[4] + s[6] + s[8], dy = s[1] + s[3] + s[5] + s[7] + s[9], flat = Math.abs(dx) > Math.abs(dy); curve(s[0], s[1], s[2], s[3], s[4], s[5]); curve(s[6], s[7], s[8], s[9], flat ? s[10] : -dx, flat ? -dy : s[10]); }
          else no('charstring op');
          st.length = 0; break;
        }
        default: no('charstring op');
      }
    }
  };
  run(code, 0);
  if (open) out.push(3);
  if (out.some((n) => !Number.isFinite(n))) no('charstring');
  return out;
}

/* -- Type 1 --------------------------------------------------------------------------------------------- */

function decrypt(b: Uint8Array, key: number, skip: number): Uint8Array { let r = key; const out = new Uint8Array(b.length); for (let i = 0; i < b.length; i += 1) { out[i] = b[i] ^ (r >> 8); r = ((b[i] + r) * 52845 + 22719) & 0xffff; } return out.subarray(Math.max(0, skip)); }
const ascii = (b: Uint8Array) => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };
function type1(raw: Uint8Array): Program {
  let b = raw;
  if (b[0] === 128) { const parts: number[] = []; for (let at = 0; b[at] === 128 && b[at + 1] !== 3;) { const n = b[at + 2] | (b[at + 3] << 8) | (b[at + 4] << 16) | (b[at + 5] << 24); for (let i = 0; i < n; i += 1) parts.push(b[at + 6 + i]); at += 6 + n; } b = Uint8Array.from(parts); }
  const clear = ascii(b), e = clear.indexOf('eexec');
  if (e < 0) return no('type1');
  let from = e + 5;
  while (b[from] === 32 || b[from] === 10 || b[from] === 13 || b[from] === 9) from += 1;
  let sealed = b.subarray(from);
  if (/^[0-9a-fA-F\s]{8}/.test(clear.slice(from, from + 8))) sealed = Uint8Array.from(clear.slice(from).replace(/[^0-9a-fA-F]/g, '').match(/../g) ?? [], (x) => parseInt(x, 16));
  const priv = decrypt(sealed, 55665, 4), text = ascii(priv), lenIV = Number(/\/lenIV\s+(-?\d+)/.exec(text)?.[1] ?? 4);
  const open = (at: number, n: number) => (lenIV < 0 ? priv.subarray(at, at + n) : decrypt(priv.subarray(at, at + n), 4330, lenIV));
  const subrs: Uint8Array[] = [], chars: Uint8Array[] = [], names = new Map<string, number>(), cs = text.indexOf('/CharStrings');
  if (cs < 0) return no('type1');
  const sub = /dup\s+(\d+)\s+(\d+)\s+(?:RD|-\||\S+)\s/g;
  sub.lastIndex = Math.max(0, text.indexOf('/Subrs'));
  if (text.includes('/Subrs')) for (let m = sub.exec(text); m !== null && m.index < cs; m = sub.exec(text)) { subrs[Number(m[1])] = open(sub.lastIndex, Number(m[2])); sub.lastIndex += Number(m[2]); }
  const ch = /\/(\S+)\s+(\d+)\s+(?:RD|-\||\S+)\s/g;
  ch.lastIndex = cs + 12;
  const begin = text.indexOf('begin', cs);
  if (begin > 0) ch.lastIndex = begin;
  for (let m = ch.exec(text); m !== null; m = ch.exec(text)) { names.set(m[1], chars.length); chars.push(open(ch.lastIndex, Number(m[2]))); ch.lastIndex += Number(m[2]); }
  const matrix = /\/FontMatrix\s*\[([^\]]+)\]/.exec(clear)?.[1].trim().split(/\s+/).map(Number) ?? [0.001, 0, 0, 0.001, 0, 0];
  let builtin: string[] = [...STANDARD];
  if (!/\/Encoding\s+StandardEncoding/.test(clear)) { builtin = new Array<string>(256).fill(''); for (const m of clear.slice(0, e).matchAll(/dup\s+(\d+)\s*\/(\S+)\s+put/g)) builtin[Number(m[1])] = m[2]; }
  const draw = (name: string): number[] => { const at = names.get(name); return at === undefined ? no('accent') : type1Glyph(chars[at], subrs, (c) => draw(STANDARD[c])); };
  const list = [...names.keys()];
  /* Glyph 0 means „not there" everywhere else, so the numbers begin at 1. */
  const byName = (n: string) => (names.get(n) ?? -1) + 1;
  return { outline: (g) => (g < 1 || g > list.length ? no('glyph') : draw(list[g - 1])), matrix, byName, builtin, cid: (c) => c, code: (_, n) => byName(n), count: list.length + 1 };
}
function type1Glyph(code: Uint8Array, subrs: readonly Uint8Array[], accent: (code: number) => number[]): number[] {
  const out: number[] = [], st: number[] = [], ps: number[] = [];
  let x = 0, y = 0, side = 0, open = false, done = false, flex: number[] | null = null;
  const move = (dx: number, dy: number) => { x += dx; y += dy; if (flex !== null) { flex.push(x, y); return; } if (open) out.push(3); open = true; out.push(0, x, y); };
  const line = (dx: number, dy: number) => { x += dx; y += dy; out.push(1, x, y); };
  const curve = (a: number, b: number, c: number, d: number, e: number, f: number) => { const x1 = x + a, y1 = y + b, x2 = x1 + c, y2 = y1 + d; x = x2 + e; y = y2 + f; out.push(2, x1, y1, x2, y2, x, y); };
  const run = (b: Uint8Array | undefined, deep: number): void => {
    if (b === undefined || deep > 12) return no('charstring');
    for (let i = 0; i < b.length && !done;) {
      const c = b[i++], s = st;
      if (c >= 32) { if (c <= 246) s.push(c - 139); else if (c <= 250) s.push((c - 247) * 256 + b[i++] + 108); else if (c <= 254) s.push(-(c - 251) * 256 - b[i++] - 108); else { s.push((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]); i += 4; } continue; }
      if (c === 10) { run(subrs[s.pop()!], deep + 1); continue; }
      if (c === 11) return;
      if (c === 12) {
        const op = b[i++];
        if (op === 12) { const d = s.pop()!, n = s.pop()!; s.push(n / d); continue; }
        if (op === 16) {
          const which = s.pop()!, n = s.pop()!, args = s.splice(s.length - n, n);
          ps.length = 0;
          if (which === 1) flex = [];
          else if (which === 0) { const f = flex ?? no('flex'); if (f.length < 14) no('flex'); out.push(2, ...f.slice(2, 8), 2, ...f.slice(8, 14)); flex = null; ps.push(args[2], args[1]); }
          else if (which === 3) ps.push(3); else if (which !== 2) no('othersubr');
          continue;
        }
        if (op === 17) { s.push(ps.pop() ?? 0); continue; }
        if (op === 6) { const [asb, adx, ady, base, acc] = s; out.push(...accent(base)); mapped(accent(acc), [1, 0, 0, 1, side + adx - asb, ady], out); done = true; }
        else if (op === 7) { side = s[0]; x = s[0]; y = s[1]; } else if (op === 33) { [x, y] = s; } else if (op > 2) no('charstring op');
        s.length = 0; continue;
      }
      switch (c) {
        case 13: side = s[0]; x = s[0]; y = 0; break;
        case 21: move(s[0], s[1]); break; case 22: move(s[0], 0); break; case 4: move(0, s[0]); break;
        case 5: line(s[0], s[1]); break; case 6: line(s[0], 0); break; case 7: line(0, s[0]); break;
        case 8: curve(s[0], s[1], s[2], s[3], s[4], s[5]); break;
        case 30: curve(0, s[0], s[1], s[2], s[3], 0); break; case 31: curve(s[0], 0, s[1], s[2], 0, s[3]); break;
        case 9: if (open) { out.push(3); open = false; } break;
        case 14: done = true; break;
        case 1: case 3: break;
        default: no('charstring op');
      }
      s.length = 0;
    }
  };
  run(code, 0);
  if (open) out.push(3);
  if (out.some((n) => !Number.isFinite(n))) no('charstring');
  return out;
}

/* -- The font of a page ---------------------------------------------------------------------------------- */

/** The fonts every PDF reader has; for them (and only for them) the system's own letters are used. */
function systemFont(name: string): string | null {
  const n = name.replace(/^[A-Z]{6}\+/, '').toLowerCase(), look = `${/ital|obli/.test(n) ? 'italic ' : ''}${/bold|black/.test(n) ? 'bold ' : ''}`;
  if (/^(helvetica|arial)/.test(n)) return `${look}|Arial, Helvetica, sans-serif`;
  if (/^times/.test(n)) return `${look}|"Times New Roman", Times, serif`;
  if (/^courier/.test(n)) return `${look}|"Courier New", Courier, monospace`;
  return null;
}
let made = 0;

export function readFont(file: PdfFile, d: Dict): PdfFont {
  const kind = file.word(d.get('Subtype')), key = `f${made += 1}`, unit = [0.001, 0, 0, 0.001, 0, 0];
  const programOf = (desc: Dict): Program | null => {
    const f3 = file.get(desc.get('FontFile3')), f2 = file.get(desc.get('FontFile2')), f1 = file.get(desc.get('FontFile'));
    const s = [f3, f2, f1].find((x): x is Stream => x instanceof Stream);
    if (s === undefined) return null;
    const b = file.data(s), head = new View(b).u32(0);
    return head === 0x00010000 || head === 0x74727565 || head === 0x4f54544f || head === 0x74746366 ? trueType(b) : b[0] === 1 && b[1] === 0 ? cff(b) : type1(b);
  };
  const cache = new Map<number, Glyph>();
  const each = (b: Uint8Array, bytes: 1 | 2, make: (code: number) => Glyph): readonly Glyph[] => {
    const out: Glyph[] = [];
    for (let i = 0; i + bytes <= b.length; i += bytes) { const c = bytes === 1 ? b[i] : (b[i] << 8) | b[i + 1]; let g = cache.get(c); if (g === undefined) cache.set(c, g = make(c)); out.push(g); }
    return out;
  };

  if (kind === 'Type0') {
    if (file.word(d.get('Encoding')) !== 'Identity-H') return no('text encoding');
    const under = file.get(d.get('DescendantFonts')), cid = file.dict(isList(under) ? under[0] : undefined), program = programOf(file.dict(cid.get('FontDescriptor'))) ?? no('font not embedded');
    const map = file.get(cid.get('CIDToGIDMap')), gids = map instanceof Stream ? file.data(map) : null, dw = file.num(cid.get('DW'), 1000), widths = new Map<number, number>(), w = file.get(cid.get('W'));
    if (isList(w)) for (let i = 0; i < w.length;) { const first = file.num(w[i], 0), next = file.get(w[i + 1]); if (isList(next)) { next.forEach((x, k) => widths.set(first + k, file.num(x, dw))); i += 2; } else { for (let c = first; c <= Math.min(file.num(next, 0), first + 65535); c += 1) widths.set(c, file.num(w[i + 2], dw)); i += 3; } }
    const type2Font = file.word(cid.get('Subtype')) === 'CIDFontType2';
    return { key, css: null, resources: null, matrix: unit, glyphs: (b) => each(b, 2, (code) => {
      const gid = gids !== null ? (gids[2 * code] << 8) | gids[2 * code + 1] : type2Font ? code : program.cid(code);
      return { code, width: (widths.get(code) ?? dw) / 1000, space: false, outline: program.outline(gid), matrix: program.matrix };
    }) };
  }

  const first = file.num(d.get('FirstChar'), 0), list = file.get(d.get('Widths')), desc = file.dict(d.get('FontDescriptor')), missing = file.num(desc.get('MissingWidth'), 0);
  const width = (c: number, scale: number) => { const x = isList(list) ? file.get(list[c - first]) : undefined; return (typeof x === 'number' ? x : missing) * scale; };
  const enc = file.get(d.get('Encoding')), differences = new Map<number, string>();
  let base: readonly string[] | null = null;
  const named = (n: string): readonly string[] | null => (n === 'WinAnsiEncoding' ? winAnsi() : n === 'MacRomanEncoding' ? macRoman() : n === 'StandardEncoding' ? STANDARD : n === '' ? null : no('text encoding'));
  if (enc instanceof Name) base = named(enc.name);
  else if (isDict(enc)) { base = named(file.word(enc.get('BaseEncoding'))); const diff = file.get(enc.get('Differences')); if (isList(diff)) { let c = 0; for (const x of diff) { const o = file.get(x); if (typeof o === 'number') c = o; else if (o instanceof Name) { differences.set(c, o.name); c += 1; } } } }

  if (kind === 'Type3') {
    const matrix = file.list(d.get('FontMatrix')) ?? unit, procs = file.dict(d.get('CharProcs')), own = file.get(d.get('Resources'));
    return { key, css: null, resources: isDict(own) ? own : null, matrix, glyphs: (b) => each(b, 1, (code) => {
      const name = differences.get(code), proc = name === undefined ? undefined : file.get(procs.get(name));
      return { code, width: width(code, matrix[0]), space: code === 32, ...(proc instanceof Stream ? { drawing: proc } : name === undefined || name === '.notdef' || name === 'space' ? {} : no('glyph')) };
    }) };
  }

  const program = programOf(desc), symbolic = (file.num(desc.get('Flags'), 0) & 4) !== 0;
  if (program === null) {
    const css = systemFont(file.word(d.get('BaseFont'))) ?? no('font not embedded'), names = base ?? STANDARD, measured = !isList(list);
    return { key, css, resources: null, matrix: unit, glyphs: (b) => each(b, 1, (code) => {
      const name = differences.get(code) ?? names[code], c = charOf(name);
      if (c === '' && name !== '' && name !== '.notdef') return no('glyph');
      return { code, width: measured ? NaN : width(code, 0.001), space: code === 32, text: c };
    }) };
  }
  if (!isList(list)) return no('widths');
  const tt = kind === 'TrueType' || program.builtin.length === 0;
  return { key, css: null, resources: null, matrix: unit, glyphs: (b) => each(b, 1, (code) => {
    const name = differences.get(code) ?? (tt ? (symbolic && base === null ? '' : (base ?? STANDARD)[code]) : (base ?? program.builtin)[code]) ?? '';
    let gid = program.code(code, name, tt && symbolic);
    if (gid === 0 && tt && name !== '') gid = program.code(code, '', symbolic);
    const w = width(code, 0.001), empty = /^(space|nbspace|uni00A0|\.notdef|)$/.test(name) || code === 32 || code === 160 || code === 13;
    if (gid === 0) return empty || w === 0 ? { code, width: w, space: code === 32 } : no('glyph');
    return { code, width: w, space: code === 32, outline: program.outline(gid), matrix: program.matrix };
  }) };
}
/** Only so that the drawing does not have to know the reader. */
export type { Obj };
export { EOF, Lexer, Op };
