/**
 * 2026-12-28 — ONE PAGE OF A PDF ON A CANVAS (documentation/MUSIC.md, „Sheet music as pages"). What a page of notes is made of: lines, areas, glyphs and scanned
 * pictures. What is not among it — shadings, patterns, soft masks, unknown filters — ends with `PdfUnsupported`, so no page ever comes out with something missing.
 */
import { unfax } from './fax';
import { EOF, Lexer, Name, Op, PdfUnsupported, Stream, isDict, isList, type Dict, type Obj, type PdfFile, type PdfPage } from './pdfFile';
import { readFont, type Outline, type PdfFont } from './pdfFonts';

const no = (what: string): never => { throw new PdfUnsupported(what); };
type Ctx = CanvasRenderingContext2D;
type M = readonly [number, number, number, number, number, number];
const times = (m: M, n: M): M => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const matrixOf = (l: readonly number[] | null): M => (l === null || l.length < 6 ? [1, 0, 0, 1, 0, 0] : [l[0], l[1], l[2], l[3], l[4], l[5]]);

/* -- Colours --------------------------------------------------------------------------------------------- */

interface Colours { readonly n: number; rgb(v: readonly number[]): readonly [number, number, number]; readonly first: readonly number[]; readonly indexed?: boolean }
const unit = (x: number | undefined) => Math.max(0, Math.min(1, x ?? 0));
const GRAY: Colours = { n: 1, rgb: ([g]) => [unit(g), unit(g), unit(g)], first: [0] };
const RGB: Colours = { n: 3, rgb: ([r, g, b]) => [unit(r), unit(g), unit(b)], first: [0, 0, 0] };
const CMYK: Colours = { n: 4, rgb: ([c, m, y, k]) => [(1 - unit(c)) * (1 - unit(k)), (1 - unit(m)) * (1 - unit(k)), (1 - unit(y)) * (1 - unit(k))], first: [0, 0, 0, 1] };
const css = (c: readonly [number, number, number]) => `rgb(${c.map((x) => Math.round(x * 255)).join(' ')})`;

/** The functions by which a special ink is told in ordinary colours (sampled, power, joined). */
function func(file: PdfFile, o: Obj | undefined): (x: number) => readonly number[] {
  const f = file.get(o), d = file.dict(f), type = file.num(d.get('FunctionType'), -1), [d0, d1] = file.list(d.get('Domain')) ?? [0, 1];
  const inside = (x: number) => Math.max(d0, Math.min(d1, x));
  if (type === 2) { const c0 = file.list(d.get('C0')) ?? [0], c1 = file.list(d.get('C1')) ?? [1], n = file.num(d.get('N'), 1); return (x) => c0.map((c, i) => c + inside(x) ** n * (c1[i] - c)); }
  if (type === 3) {
    const list = file.get(d.get('Functions')), parts = isList(list) ? list.map((x) => func(file, x)) : no('function'), bounds = file.list(d.get('Bounds')) ?? [], enc = file.list(d.get('Encode')) ?? [];
    return (v) => { const x = inside(v); let i = bounds.findIndex((b) => x < b); if (i < 0) i = parts.length - 1; const a = i === 0 ? d0 : bounds[i - 1], b = i < bounds.length ? bounds[i] : d1, e0 = enc[2 * i] ?? 0, e1 = enc[2 * i + 1] ?? 1; return parts[i](b === a ? e0 : e0 + ((x - a) / (b - a)) * (e1 - e0)); };
  }
  if (type === 0 && f instanceof Stream) {
    const [size] = file.list(d.get('Size')) ?? no('function'), bps = file.num(d.get('BitsPerSample'), 8), range = file.list(d.get('Range')) ?? no('function'), n = range.length / 2, data = file.data(f);
    if (bps !== 8 || (file.list(d.get('Size')) ?? []).length !== 1) return no('function');
    return (x) => { const at = ((inside(x) - d0) / (d1 - d0)) * (size - 1), lo = Math.floor(at), hi = Math.min(size - 1, lo + 1); return Array.from({ length: n }, (_, i) => { const v = (data[lo * n + i] + (at - lo) * (data[hi * n + i] - data[lo * n + i])) / 255; return range[2 * i] + v * (range[2 * i + 1] - range[2 * i]); }); };
  }
  return no('function');
}
function colours(file: PdfFile, o: Obj | undefined, resources: Dict): Colours {
  const s = file.get(o);
  if (s instanceof Name) {
    switch (s.name) {
      case 'DeviceGray': case 'G': case 'CalGray': return GRAY;
      case 'DeviceRGB': case 'RGB': case 'CalRGB': return RGB;
      case 'DeviceCMYK': case 'CMYK': return CMYK;
      default: { const own = file.dict(resources.get('ColorSpace')).get(s.name); return own === undefined ? no(`colour ${s.name}`) : colours(file, own, new Map()); }
    }
  }
  if (!isList(s)) return no('colour');
  const kind = file.word(s[0]);
  if (kind === 'ICCBased') { const n = file.num(file.dict(s[1]).get('N'), 0); return n === 1 ? GRAY : n === 3 ? RGB : n === 4 ? CMYK : no('colour'); }
  if (kind === 'Indexed' || kind === 'I') {
    const base = colours(file, s[1], resources), t = file.get(s[3]), table = t instanceof Stream ? file.data(t) : t instanceof Uint8Array ? t : no('colour');
    return { n: 1, indexed: true, first: [0], rgb: ([i]) => { const at = Math.max(0, Math.round(i ?? 0)) * base.n; return base.rgb(Array.from({ length: base.n }, (_, k) => (table[at + k] ?? 0) / 255)); } };
  }
  if (kind === 'Separation') { if (file.word(s[1]) === 'Black' || file.word(s[1]) === 'All') return { n: 1, first: [1], rgb: ([t]) => GRAY.rgb([1 - unit(t)]) }; const alt = colours(file, s[2], resources), f = func(file, s[3]); return { n: 1, first: [1], rgb: ([t]) => alt.rgb(f(unit(t))) }; }
  return s.length === 1 || kind === 'CalGray' || kind === 'CalRGB' ? colours(file, s[0], resources) : no(`colour ${kind}`);
}

/* -- Pictures --------------------------------------------------------------------------------------------- */

const canvasOf = (w: number, h: number): readonly [HTMLCanvasElement, Ctx] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d') ?? no('canvas')]; };
async function picture(file: PdfFile, s: Stream, resources: Dict, ink: string, deep = 0): Promise<HTMLCanvasElement> {
  const d = s.dict, w = file.num(d.get('Width'), 0), h = file.num(d.get('Height'), 0), mask = file.get(d.get('ImageMask')) === true;
  if (!(w > 0 && h > 0) || w * h > 80e6) return no('picture size');
  const [canvas, ctx] = canvasOf(w, h), filter = file.get(d.get('Filter')), last = file.word(isList(filter) ? filter[filter.length - 1] : filter), decode = file.list(d.get('Decode'));
  let pixels: ImageData | null = null;
  if (last === 'DCTDecode' || last === 'DCT') {
    const o = file.open(s);
    /* Four inks in a JPEG: some browsers show them turned round. */
    if (colours(file, d.get('ColorSpace'), resources).n === 4) no('four inks in a photograph');
    if (decode !== null && decode.some((x, i) => x !== i % 2)) no('picture decode');
    const bitmap = await createImageBitmap(new Blob([o.data as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })).catch(() => no('jpeg'));
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
  } else {
    let data: Uint8Array;
    const bpc = mask ? 1 : file.num(d.get('BitsPerComponent'), 1);
    if (last === 'CCITTFaxDecode' || last === 'CCF') {
      if (isList(filter) && filter.length > 1) no('filter order');
      const p0 = file.get(d.get('DecodeParms')), p = file.dict(isList(p0) ? p0[0] : p0);
      data = unfax(s.raw, { k: file.num(p.get('K'), 0), columns: file.num(p.get('Columns'), 1728), rows: h, align: file.get(p.get('EncodedByteAlign')) === true, black: file.get(p.get('BlackIs1')) === true }) ?? no('fax');
    } else data = file.data(s);
    const space = mask ? GRAY : colours(file, d.get('ColorSpace'), resources), n = space.n, row = (w * n * bpc + 7) >> 3, max = 2 ** bpc - 1;
    if (![1, 2, 4, 8, 16].includes(bpc) || data.length < row * h - row) return no('picture data');
    pixels = ctx.createImageData(w, h);
    const px = new Uint32Array(pixels.data.buffer), at = (y: number, i: number): number => (bpc === 8 ? data[y * row + i] : bpc === 16 ? data[y * row + 2 * i] * 256 + data[y * row + 2 * i + 1] : (data[y * row + ((i * bpc) >> 3)] >> (8 - bpc - ((i * bpc) & 7))) & max);
    const value = (v: number, i: number) => { const lo = decode?.[2 * i] ?? 0, hi = decode?.[2 * i + 1] ?? (space.indexed === true ? max : 1); return lo + (v / max) * (hi - lo); };
    const pack = (c: readonly number[], a = 255) => ((a << 24) | (Math.round(c[2] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[0] * 255)) >>> 0;
    if (mask) {
      ctx.fillStyle = ink; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data, on = pack([r / 255, g / 255, b / 255]), paint = decode?.[0] === 1 ? 1 : 0;
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) px[y * w + x] = at(y, x) === paint ? on : 0;
    } else if (n === 1 && bpc <= 8) {
      const table = Array.from({ length: max + 1 }, (_, v) => pack(space.rgb([value(v, 0)])));
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) px[y * w + x] = table[at(y, x)];
    } else { const v = new Array<number>(n); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { for (let k = 0; k < n; k += 1) v[k] = value(at(y, x * n + k), k); px[y * w + x] = pack(space.rgb(v)); } }
    ctx.putImageData(pixels, 0, 0);
  }
  const soft = file.get(d.get('SMask')), hard = file.get(d.get('Mask'));
  if (isList(hard)) return no('picture mask');
  const cover = soft instanceof Stream ? soft : hard instanceof Stream ? hard : null;
  if (cover !== null) {
    if (deep > 0) return no('picture mask');
    const m = await picture(file, cover, resources, '#000', 1), [c2, x2] = canvasOf(w, h);
    x2.drawImage(m, 0, 0, w, h);
    const a = x2.getImageData(0, 0, w, h), p = ctx.getImageData(0, 0, w, h);
    /* A soft mask covers by its lightness, a hard one where it was painted. */
    for (let i = 3; i < p.data.length; i += 4) p.data[i] = soft instanceof Stream ? a.data[i - 3] : a.data[i];
    ctx.putImageData(p, 0, 0);
    c2.width = 0; m.width = 0;
  }
  return canvas;
}

/* -- The page --------------------------------------------------------------------------------------------------- */

interface State { fill: string; stroke: string; fillSpace: Colours; strokeSpace: Colours; fillAlpha: number; strokeAlpha: number; width: number; font: PdfFont | null; size: number; charGap: number; wordGap: number; stretch: number; leading: number; rise: number; mode: number }
const START: State = { fill: '#000', stroke: '#000', fillSpace: GRAY, strokeSpace: GRAY, fillAlpha: 1, strokeAlpha: 1, width: 1, font: null, size: 1, charGap: 0, wordGap: 0, stretch: 1, leading: 0, rise: 0, mode: 0 };
const BLEND: Readonly<Record<string, GlobalCompositeOperation>> = { Normal: 'source-over', Compatible: 'source-over', Multiply: 'multiply', Darken: 'darken', Screen: 'screen', Overlay: 'overlay', Lighten: 'lighten' };
const LONG: Readonly<Record<string, string>> = { W: 'Width', H: 'Height', BPC: 'BitsPerComponent', CS: 'ColorSpace', F: 'Filter', DP: 'DecodeParms', D: 'Decode', IM: 'ImageMask', I: 'Interpolate' };

class Drawer {
  private readonly fonts = new Map<Obj, PdfFont>();
  private readonly paths = new WeakMap<Outline, Path2D>();
  private done = 0;
  constructor(private readonly file: PdfFile, private readonly ctx: Ctx, private readonly signal?: AbortSignal) {}

  async run(code: Uint8Array, resources: Dict, from: State, deep: number, uncoloured = false): Promise<void> {
    if (deep > 12) return no('depth');
    const { file, ctx } = this, lex = new Lexer(code), a: Obj[] = [], stack: State[] = [];
    let s = { ...from }, tm: M = [1, 0, 0, 1, 0, 0], line: M = tm, clip: CanvasFillRule | null = null, x = 0, y = 0;
    const n = (i: number): number => { const v = a[i]; return typeof v === 'number' ? v : no('operand'); };
    const nums = () => a.filter((v): v is number => typeof v === 'number');
    const res = (kind: string, i = 0) => { const k = a[i]; return k instanceof Name ? file.get(file.dict(resources.get(kind)).get(k.name)) : undefined; };
    const stroke = () => { ctx.globalAlpha = s.strokeAlpha; ctx.strokeStyle = s.stroke; const t = ctx.getTransform(), scale = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)) || 1; /* a staff line is never thinner than what can be seen */ ctx.lineWidth = Math.max(s.width, 1.1 / scale); ctx.stroke(); };
    const fill = (rule: CanvasFillRule) => { ctx.globalAlpha = s.fillAlpha; ctx.fillStyle = s.fill; ctx.fill(rule); };
    const end = () => { if (clip !== null) ctx.clip(clip); clip = null; ctx.beginPath(); };
    const text = async (b: Obj | undefined) => {
      if (!(b instanceof Uint8Array)) return no('text');
      const font = s.font ?? no('no font');
      if (s.mode > 3) return no('text as a clip');
      for (const g of font.glyphs(b)) {
        let width = g.width;
        const at = times([s.size * s.stretch, 0, 0, s.size, 0, s.rise], tm);
        if (g.text !== undefined && font.css !== null) {
          const [look, family] = font.css.split('|');
          ctx.save(); ctx.transform(...at); ctx.scale(0.01, -0.01); ctx.font = `${look}100px ${family}`;
          const real = ctx.measureText(g.text).width / 100;
          if (Number.isNaN(width)) width = real;
          if (s.mode !== 3 && g.text.trim() !== '') { if (real > 0 && width > 0) ctx.scale(width / real, 1); ctx.globalAlpha = s.fillAlpha; ctx.fillStyle = s.mode === 1 ? s.stroke : s.fill; ctx.fillText(g.text, 0, 0); }
          ctx.restore();
        } else if (g.outline !== undefined && g.outline.length > 0 && s.mode !== 3) {
          let p = this.paths.get(g.outline);
          if (p === undefined) { p = new Path2D(); const o = g.outline; for (let i = 0; i < o.length;) { const op = o[i++]; if (op === 0) { p.moveTo(o[i], o[i + 1]); i += 2; } else if (op === 1) { p.lineTo(o[i], o[i + 1]); i += 2; } else if (op === 2) { p.bezierCurveTo(o[i], o[i + 1], o[i + 2], o[i + 3], o[i + 4], o[i + 5]); i += 6; } else p.closePath(); } this.paths.set(g.outline, p); }
          const m = times(matrixOf(g.matrix ?? null), at);
          ctx.save(); ctx.transform(...m);
          if (s.mode !== 1) { ctx.globalAlpha = s.fillAlpha; ctx.fillStyle = s.fill; ctx.fill(p, 'nonzero'); }
          if (s.mode > 0) { const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1; ctx.globalAlpha = s.strokeAlpha; ctx.strokeStyle = s.stroke; ctx.lineWidth = s.width / k; ctx.stroke(p); }
          ctx.restore();
        } else if (g.drawing !== undefined && s.mode !== 3) {
          ctx.save(); ctx.transform(...times(matrixOf(font.matrix), at)); ctx.beginPath();
          await this.run(file.data(g.drawing), font.resources ?? resources, { ...START, fill: s.fill, stroke: s.fill, fillAlpha: s.fillAlpha, strokeAlpha: s.fillAlpha }, deep + 1);
          ctx.restore();
        }
        tm = times([1, 0, 0, 1, (width * s.size + s.charGap + (g.space ? s.wordGap : 0)) * s.stretch, 0], tm);
      }
    };
    const down = (tx: number, ty: number) => { line = times([1, 0, 0, 1, tx, ty], line); tm = line; };
    const paint = async (img: Stream) => { const c = await picture(file, img, resources, s.fill); ctx.save(); ctx.globalAlpha = s.fillAlpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.transform(1 / c.width, 0, 0, -1 / c.height, 0, 1); ctx.drawImage(c, 0, 0); ctx.restore(); c.width = 0; };
    const colour = (space: Colours, v: readonly number[], which: 'fill' | 'stroke') => { if (!uncoloured) s[which] = css(space.rgb(v)); };
    const space = (c: Colours, which: 'fill' | 'stroke') => { s[which === 'fill' ? 'fillSpace' : 'strokeSpace'] = c; colour(c, c.first, which); };

    ctx.beginPath();
    for (;;) {
      const o = lex.next();
      if (o === EOF) break;
      if (!(o instanceof Op)) { a.push(o); if (a.length > 5000) no('operand'); continue; }
      if ((this.done += 1) % 20000 === 0) { await new Promise((r) => setTimeout(r)); this.signal?.throwIfAborted(); }
      switch (o.op) {
        case 'q': stack.push({ ...s }); ctx.save(); break;
        case 'Q': { const p = stack.pop(); if (p !== undefined) { s = p; ctx.restore(); } break; }
        case 'cm': ctx.transform(n(0), n(1), n(2), n(3), n(4), n(5)); break;
        case 'w': s.width = n(0); break;
        case 'J': ctx.lineCap = (['butt', 'round', 'square'] as const)[n(0)] ?? 'butt'; break;
        case 'j': ctx.lineJoin = (['miter', 'round', 'bevel'] as const)[n(0)] ?? 'miter'; break;
        case 'M': ctx.miterLimit = n(0); break;
        case 'd': { const l = file.list(a[0]) ?? []; ctx.setLineDash(l.every((v) => v === 0) ? [] : [...l]); ctx.lineDashOffset = n(1); break; }
        case 'gs': {
          const g = file.dict(res('ExtGState'));
          for (const [k, v0] of g) {
            const v = file.get(v0);
            if (k === 'ca') s.fillAlpha = file.num(v, 1); else if (k === 'CA') s.strokeAlpha = file.num(v, 1); else if (k === 'LW') s.width = file.num(v, 1);
            else if (k === 'LC') ctx.lineCap = (['butt', 'round', 'square'] as const)[file.num(v, 0)] ?? 'butt'; else if (k === 'LJ') ctx.lineJoin = (['miter', 'round', 'bevel'] as const)[file.num(v, 0)] ?? 'miter';
            else if (k === 'BM') ctx.globalCompositeOperation = BLEND[file.word(isList(v) ? v[0] : v)] ?? no('blend'); else if (k === 'SMask' && file.word(v) !== 'None') no('soft mask');
            else if (k === 'Font' && isList(v)) { s.font = this.font(file.get(v[0])); s.size = file.num(v[1], 1); }
          }
          break;
        }
        case 'm': ctx.moveTo(x = n(0), y = n(1)); break;
        case 'l': ctx.lineTo(x = n(0), y = n(1)); break;
        case 'c': ctx.bezierCurveTo(n(0), n(1), n(2), n(3), x = n(4), y = n(5)); break;
        case 'v': ctx.bezierCurveTo(x, y, n(0), n(1), x = n(2), y = n(3)); break;
        case 'y': ctx.bezierCurveTo(n(0), n(1), n(2), n(3), x = n(2), y = n(3)); break;
        case 'h': ctx.closePath(); break;
        case 're': ctx.rect(x = n(0), y = n(1), n(2), n(3)); break;
        case 'S': stroke(); end(); break;
        case 's': ctx.closePath(); stroke(); end(); break;
        case 'f': case 'F': fill('nonzero'); end(); break;
        case 'f*': fill('evenodd'); end(); break;
        case 'b': case 'B': if (o.op === 'b') ctx.closePath(); fill('nonzero'); stroke(); end(); break;
        case 'b*': case 'B*': if (o.op === 'b*') ctx.closePath(); fill('evenodd'); stroke(); end(); break;
        case 'n': end(); break;
        case 'W': clip = 'nonzero'; break;
        case 'W*': clip = 'evenodd'; break;
        case 'BT': tm = line = [1, 0, 0, 1, 0, 0]; break;
        case 'Tc': s.charGap = n(0); break;
        case 'Tw': s.wordGap = n(0); break;
        case 'Tz': s.stretch = n(0) / 100; break;
        case 'TL': s.leading = n(0); break;
        case 'Ts': s.rise = n(0); break;
        case 'Tr': s.mode = n(0); break;
        case 'Tf': s.font = this.font(res('Font')); s.size = n(1); break;
        case 'Td': down(n(0), n(1)); break;
        case 'TD': s.leading = -n(1); down(n(0), n(1)); break;
        case 'Tm': tm = line = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
        case 'T*': down(0, -s.leading); break;
        case 'Tj': await text(a[0]); break;
        case "'": down(0, -s.leading); await text(a[0]); break;
        case '"': s.wordGap = n(0); s.charGap = n(1); down(0, -s.leading); await text(a[2]); break;
        case 'TJ': { const l = a[0]; if (!isList(l)) return no('text'); for (const p of l) { if (typeof p === 'number') tm = times([1, 0, 0, 1, (-p / 1000) * s.size * s.stretch, 0], tm); else await text(p); } break; }
        case 'g': case 'G': case 'rg': case 'RG': case 'k': case 'K': { const which = o.op === o.op.toLowerCase() ? 'fill' : 'stroke', c = o.op.length === 2 ? RGB : /g/i.test(o.op) ? GRAY : CMYK; space(c, which); colour(c, nums(), which); break; }
        case 'cs': case 'CS': if (file.word(a[0]) === 'Pattern') no('pattern'); space(colours(file, a[0], resources), o.op === 'cs' ? 'fill' : 'stroke'); break;
        case 'sc': case 'scn': if (a[a.length - 1] instanceof Name) no('pattern'); colour(s.fillSpace, nums(), 'fill'); break;
        case 'SC': case 'SCN': if (a[a.length - 1] instanceof Name) no('pattern'); colour(s.strokeSpace, nums(), 'stroke'); break;
        case 'sh': no('shading'); break;
        case 'Do': {
          const x0 = res('XObject');
          if (!(x0 instanceof Stream)) return no('object');
          const kind = file.word(x0.dict.get('Subtype'));
          if (kind === 'Image') await paint(x0); else if (kind === 'Form') await this.form(x0, resources, s, deep); else no(`object ${kind}`);
          ctx.beginPath(); break;
        }
        case 'BI': {
          const d = new Map<string, Obj>();
          for (;;) { const k = lex.next(); if (k instanceof Op && k.op === 'ID') break; const v = lex.next(); if (!(k instanceof Name) || v === EOF) return no('inline picture'); d.set(LONG[k.name] ?? k.name, v); }
          const b = lex.b, at = lex.at + 1, white = (c: number | undefined) => c === undefined || c === 32 || c === 10 || c === 13 || c === 9;
          let to = at;
          if (!d.has('Filter')) { const c = file.get(d.get('ImageMask')) === true ? GRAY : colours(file, d.get('ColorSpace'), resources); to = at + ((file.num(d.get('Width'), 0) * c.n * file.num(d.get('BitsPerComponent'), 1) + 7) >> 3) * file.num(d.get('Height'), 0); }
          while (to < b.length && !(b[to] === 69 && b[to + 1] === 73 && white(b[to + 2]) && (to === at || white(b[to - 1]) || !d.has('Filter')))) to += 1;
          await paint(new Stream(d, b.subarray(at, to)));
          lex.at = to + 2; ctx.beginPath(); break;
        }
        case 'd1': uncoloured = true; break;
        case 'd0': case 'ET': case 'ri': case 'i': case 'MP': case 'DP': case 'BMC': case 'BDC': case 'EMC': case 'BX': case 'EX': break;
        default: no(`operator ${o.op}`);
      }
      a.length = 0;
    }
    while (stack.pop() !== undefined) ctx.restore();
  }

  private async form(x: Stream, resources: Dict, s: State, deep: number): Promise<void> {
    const { file, ctx } = this, own = file.get(x.dict.get('Resources')), box = file.box(x.dict.get('BBox'));
    if (file.get(x.dict.get('Group')) !== undefined && (s.fillAlpha < 1 || s.strokeAlpha < 1)) no('see-through group');
    ctx.save();
    ctx.transform(...matrixOf(file.list(x.dict.get('Matrix'))));
    if (box !== null) { ctx.beginPath(); ctx.rect(box[0], box[1], box[2] - box[0], box[3] - box[1]); ctx.clip(); }
    await this.run(file.data(x), isDict(own) ? own : resources, s, deep + 1);
    ctx.restore();
  }
  private font(o: Obj | undefined): PdfFont { if (!isDict(o)) return no('font'); let f = this.fonts.get(o); if (f === undefined) this.fonts.set(o, f = readFont(this.file, o)); return f; }

  /** What was written onto the page afterwards: fingerings, bowings, a stamp. */
  async annotation(o: Obj): Promise<void> {
    const { file, ctx } = this, d = file.dict(o), kind = file.word(d.get('Subtype')), flags = file.num(d.get('F'), 0), rect = file.box(d.get('Rect'));
    if (kind === 'Popup' || kind === 'Link' || (flags & 2) !== 0 || (flags & 32) !== 0) return;
    let look = file.get(file.dict(d.get('AP')).get('N'));
    if (isDict(look)) look = file.get(look.get(file.word(d.get('AS'))));
    if (!(look instanceof Stream) || rect === null) { if (['Text', 'Widget', 'FileAttachment', 'Sound', 'Movie', 'Screen'].includes(kind)) return; return no(`note ${kind}`); }
    const m = matrixOf(file.list(look.dict.get('Matrix'))), b = file.box(look.dict.get('BBox')) ?? no('note');
    const corners = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]]), xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (!(w > 0 && h > 0)) return;
    const sx = (rect[2] - rect[0]) / w, sy = (rect[3] - rect[1]) / h;
    ctx.save(); ctx.transform(sx, 0, 0, sy, rect[0] - Math.min(...xs) * sx, rect[1] - Math.min(...ys) * sy);
    await this.form(look, new Map(), START, 0);
    ctx.restore();
  }
}

/** Draws one page with its long side at most `side` dots. White paper underneath. */
export async function drawPage(file: PdfFile, page: PdfPage, side: number, signal?: AbortSignal): Promise<HTMLCanvasElement> {
  const scale = side / Math.max(page.width, page.height), w = Math.max(1, Math.round(page.width * scale)), h = Math.max(1, Math.round(page.height * scale)), [canvas, ctx] = canvasOf(w, h);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  const [x0, y0, x1, y1] = page.box, k = scale;
  /* From the page's corner (bottom left, y upwards) to the picture's (top left), turned as the page says. */
  if (page.rotate === 0) ctx.setTransform(k, 0, 0, -k, -x0 * k, y1 * k);
  else if (page.rotate === 1) ctx.setTransform(0, k, k, 0, -y0 * k, -x0 * k);
  else if (page.rotate === 2) ctx.setTransform(-k, 0, 0, k, x1 * k, -y0 * k);
  else ctx.setTransform(0, -k, -k, 0, y1 * k, x1 * k);
  const drawer = new Drawer(file, ctx, signal);
  ctx.save();
  await drawer.run(page.content, page.resources, START, 0);
  ctx.restore();
  for (const a of page.annots) await drawer.annotation(a);
  return canvas;
}
