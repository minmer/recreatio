/**
 * WHICH FILE BELONGS TO WHICH FIGURE. Pure: no file is opened here; checked in `scripts/app-figures-check.mjs`.
 *
 * <code>
 *   name      the file name stands in the figure (caption or description) — the surest sign
 *   caption   an e-book says itself which picture stands at which caption (`epubHints`)
 *   label     the file is called like the figure ("rys-6-4.png", "Fig. 6.4.jpg")
 * </code>
 *
 * Whatever fits twice fits not at all: two files for one figure, or one label on two figures, are left for a person. A picture in the wrong place is
 * worse than a missing one, because nobody notices it.
 */

import { fold } from '../../shell/search';
import { mimeOf } from '../../cogita/media/mime';
import { fileFits } from '../../cogita/media/fileLimit';
import { keyText, kindOfWord, labelKey } from '../textLabels';
import { baseOf, isMade, keyOfPlace, type FigurePlace, type NameInText } from './figures';

export interface PackFile { readonly path: string; readonly size: number }

/** What an e-book says about a picture in it. */
export interface Hint { readonly caption: string; readonly alt: string }

export type FitBy = 'name' | 'caption' | 'label';
export interface Fit { readonly place: FigurePlace; readonly path: string; readonly by: FitBy; /** further files that the same figure names */ readonly more?: readonly string[] }
/** A picture inside sentences: its file holds for every place that writes the name. */
export interface FitInText { readonly name: string; readonly path: string; readonly count: number }

export interface Matched {
  readonly fits: readonly Fit[];
  /** Figures that have no picture and got none. */
  readonly missing: readonly FigurePlace[];
  readonly inText: readonly FitInText[];
  readonly missingInText: readonly NameInText[];
  /** Figures that have their picture already. */
  readonly there: readonly FigurePlace[];
  /** Pictures that fit nowhere. */
  readonly loose: readonly PackFile[];
  readonly tooBig: readonly PackFile[];
  /** Files that are no pictures a browser can show (a TIFF, a text). */
  readonly others: readonly PackFile[];
}

const SHOWN = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml']);
export const isPicture = (path: string): boolean => SHOWN.has(mimeOf(path, ''));

const stemOf = (name: string): string => baseOf(name).replace(/\.[^.]+$/, '');
const partsOf = (path: string): string[] => { let p = path; try { p = decodeURIComponent(path); } catch { /* as it is */ } return p.replace(/\\/g, '/').toLowerCase().split('/').filter((x) => x !== '' && x !== '.' && x !== '..'); };

/** How many steps from the end two paths share: "images/a.png" is nearer to "OEBPS/images/a.png" than "cover/a.png". */
function shared(a: string, b: string): number {
  const x = partsOf(a).reverse(), y = partsOf(b).reverse();
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n += 1;
  return n;
}

/** The figure a file is called after: "rys-6-4.png" → figure 6.4. A bare number only when it is the whole name ("6.4.png"); "image12.png" says nothing. */
export function keyOfFile(path: string): string | null {
  const stem = fold(stemOf(path)).trim();
  const m = /^(?:(\p{L}+)[\s._-]*)?(\d+(?:[\s._-]+\d+)*)([a-z])?$/u.exec(stem);
  if (m === null) return null;
  const nums = m[2]!.split(/[\s._-]+/).map((n) => String(Number(n)));
  if (m[1] !== undefined ? kindOfWord(m[1]) !== 'figure' : nums.length < 2) return null;
  const key = labelKey(`Fig. ${nums.join('.')}${m[3] ?? ''}`, 'figure');
  return key === null ? null : keyText(key);
}

const normalKey = (key: string): string => key.replace(/[-–]/g, '.');

/** The one path of these that fits best, or `null` when two fit alike. */
function best(paths: readonly string[], name: string): string | null {
  if (paths.length === 0) return null;
  const ranked = paths.map((p) => ({ p, n: shared(p, name) })).sort((a, b) => b.n - a.n);
  return ranked.length > 1 && ranked[0]!.n === ranked[1]!.n ? null : ranked[0]!.p;
}

const words = (text: string): string => fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** `inText`: file names inside sentences; `known`: those of them that have their picture, or a formula instead. */
export function matchPictures(places: readonly FigurePlace[], files: readonly PackFile[], has: (p: FigurePlace) => boolean, hints: ReadonlyMap<string, Hint> = new Map(), inText: readonly NameInText[] = [], known: ReadonlySet<string> = new Set()): Matched {
  const pictures = files.filter((f) => isPicture(f.path));
  const others = files.filter((f) => !isPicture(f.path));
  const size = (f: PackFile) => fileFits({ name: f.path, type: '', size: f.size });
  const tooBig = pictures.filter((f) => !size(f));
  const good = pictures.filter(size);
  const by = new Map<FigurePlace, Fit>();
  const put = (place: FigurePlace, path: string | null, how: FitBy) => { if (path !== null && !by.has(place)) by.set(place, { place, path, by: how }); };

  /* 1. The name that stands in the figure. The same picture may stand at several figures. */
  const byBase = new Map<string, string[]>(), byStem = new Map<string, string[]>();
  for (const f of good) {
    byBase.set(baseOf(f.path), [...(byBase.get(baseOf(f.path)) ?? []), f.path]);
    byStem.set(stemOf(f.path), [...(byStem.get(stemOf(f.path)) ?? []), f.path]);
  }
  /* The same name with another ending: a converter wrote PNG, the publisher sends WEBP. */
  const byName = (name: string): string | null => best(byBase.get(baseOf(name)) ?? [], name) ?? (byBase.has(baseOf(name)) ? null : best(byStem.get(stemOf(name)) ?? [], name.replace(/\.[^.]+$/, '')));
  for (const p of places) {
    const paths = [...new Set(p.names.map(byName).filter((x): x is string => x !== null))];
    if (paths.length > 0) by.set(p, { place: p, path: paths[0]!, by: 'name', ...(paths.length === 1 ? {} : { more: paths.slice(1) }) });
  }
  const spokenOf = inText.flatMap((x): FitInText[] => { const path = byName(x.name); return path === null ? [] : [{ name: x.name, path, count: x.count }]; });
  const heard = new Set(spokenOf.map((x) => x.name));

  /* From here on one file for one figure, and only what is unmistakable. */
  const used = () => new Set([...[...by.values()].flatMap((x) => [x.path, ...(x.more ?? [])]), ...spokenOf.map((x) => x.path)]);
  const byKey = (list: readonly FigurePlace[]) => {
    const out = new Map<string, FigurePlace[]>();
    for (const p of list) { const k = keyOfPlace(p); if (k !== null) out.set(normalKey(k), [...(out.get(normalKey(k)) ?? []), p]); }
    return out;
  };
  const oneToOne = (keyOf: (path: string) => string | null, places1: ReadonlyMap<string, readonly FigurePlace[]>, how: FitBy) => {
    const taken = used();
    const byFile = new Map<string, string[]>();
    for (const f of good) { if (taken.has(f.path)) continue; const k = keyOf(f.path); if (k !== null) byFile.set(k, [...(byFile.get(k) ?? []), f.path]); }
    for (const [k, list] of places1) { const paths = byFile.get(k); if (list.length === 1 && paths?.length === 1) put(list[0]!, paths[0]!, how); }
  };
  /* A label that stands twice in the text (every chapter has its "Rys. 1") names nothing — also when one of the two has its picture already. */
  const labels = byKey(places);
  if (hints.size > 0) {
    oneToOne((path) => { const h = hints.get(path); const k = h === undefined ? null : figureLabelIn(h.caption); return k; }, labels, 'caption');
    const captions = new Map<string, FigurePlace[]>();
    for (const p of places) { const w = words(p.caption); if (w.length >= 12) captions.set(w, [...(captions.get(w) ?? []), p]); }
    oneToOne((path) => { const w = words(withoutLabel(hints.get(path)?.caption ?? '')); return w.length >= 12 ? w : null; }, captions, 'caption');
  }
  oneToOne((path) => { const k = keyOfFile(path); return k === null ? null : normalKey(k); }, labels, 'label');

  const there = places.filter(has);
  const already = new Set(there);
  const spoken = used();
  return {
    fits: places.flatMap((p) => { const f = by.get(p); return f === undefined || already.has(p) ? [] : [f]; }),
    missing: places.filter((p) => !already.has(p) && !by.has(p)), there,
    inText: spokenOf.filter((x) => !known.has(x.name)), missingInText: inText.filter((x) => !heard.has(x.name) && !known.has(x.name)),
    loose: good.filter((f) => !spoken.has(f.path)), tooBig, others
  };
}

const LABEL = /^\s*((?:\p{L}+\.?)\s*\d+(?:[.\-–]\d+)*\p{Ll}?)(?![\p{L}\p{N}])[\s.:–—-]*/u;
/** The label a caption begins with, when it is a figure's. */
export function figureLabelIn(caption: string): string | null {
  const m = LABEL.exec(caption);
  if (m === null || kindOfWord(m[1]!) !== 'figure' || isMade(caption.slice(0, 80))) return null;
  const key = labelKey(m[1]!, 'figure');
  return key === null ? null : normalKey(keyText(key));
}
const withoutLabel = (caption: string): string => { const m = LABEL.exec(caption); return m !== null && kindOfWord(m[1]!) === 'figure' ? caption.slice(m[0].length) : caption; };

/* -- What an e-book says itself ----------------------------------------------------------------- */

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s: string): string => s
  .replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => char(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, d: string) => char(Number(d)))
  .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();
const char = (n: number): string => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');

/** A path as a page of the book writes it, from the page's own folder. */
export function pathFrom(page: string, src: string): string | null {
  const clean = src.split(/[?#]/)[0]!.trim();
  if (clean === '' || /^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith('//')) return null;
  let to = clean;
  try { to = decodeURIComponent(clean); } catch { /* as written */ }
  const out = to.startsWith('/') ? [] : page.split('/').slice(0, -1);
  for (const step of to.split('/')) { if (step === '' || step === '.') continue; if (step === '..') out.pop(); else out.push(step); }
  return out.join('/');
}

type Token = { readonly t: 'words'; readonly v: string; readonly figure: number; readonly caption: boolean } | { readonly t: 'image'; readonly src: string; readonly alt: string; readonly figure: number };
const BLOCK = /^(?:p|div|figcaption|caption|h[1-6]|li|td|th|tr|table|section|article|aside|blockquote|figure|body|dt|dd|br)$/;

/**
 * The pictures of one page of an e-book, each with the caption that stands at it: that of its `<figure>`, else the next words after it (or before
 * it) that begin like the label of a figure. A small reader for tags instead of a DOM: the page is read as text and never becomes part of the app.
 */
export function hintsOfPage(page: string, html: string): Map<string, Hint> {
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/gi, '');
  const tokens: Token[] = [];
  let buffer = '', figure = 0, figures = 0, caption = 0;
  const open: number[] = [];
  const flush = () => { const v = plain(buffer); buffer = ''; if (v !== '') tokens.push({ t: 'words', v, figure, caption: caption > 0 }); };
  let at = 0;
  for (const m of src.matchAll(/<(\/?)([a-z][a-z0-9:]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    buffer += src.slice(at, m.index);
    at = m.index + m[0].length;
    const name = m[2]!.toLowerCase().replace(/^.*:/, '');
    const end = m[1] === '/';
    if (name === 'img' || name === 'image') {
      if (end) continue;
      flush();
      const attr = (keys: string) => { const a = new RegExp(`(?:^|\\s)(?:${keys})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(m[3]!); return a === null ? '' : plain(a[1] ?? a[2] ?? ''); };
      const to = pathFrom(page, attr('src|xlink:href|href'));
      if (to !== null) tokens.push({ t: 'image', src: to, alt: attr('alt'), figure });
      continue;
    }
    if (BLOCK.test(name)) flush(); else continue;
    if (name === 'figure') {
      if (end) { open.pop(); figure = open[open.length - 1] ?? 0; } else if (!m[3]!.trim().endsWith('/')) { figures += 1; open.push(figures); figure = figures; }
    }
    if (name === 'figcaption') caption = Math.max(0, caption + (end ? -1 : 1));
  }
  buffer += src.slice(at);
  flush();

  /* Without a <figure>: the caption stands after its picture in one book and before it in another. The pictures with a caption on one side only
     say which it is; a caption belongs to one picture, and where nothing decides, nothing is said. */
  const near = (i: number, step: 1 | -1): number => {
    for (let k = i + step, seen = 0; k >= 0 && k < tokens.length && seen < 2; k += step) {
      const y = tokens[k]!;
      if (y.t === 'image' || y.figure !== 0) return -1;
      seen += 1;
      if (figureLabelIn(y.v) !== null) return k;
    }
    return -1;
  };
  const bare = tokens.flatMap((x, i) => (x.t === 'image' && x.figure === 0 ? [{ i, after: near(i, 1), before: near(i, -1) }] : []));
  const only = (side: 'after' | 'before', other: 'after' | 'before') => bare.filter((x) => x[side] >= 0 && x[other] < 0).length;
  const lean = only('after', 'before') - only('before', 'after');
  const claimed = new Set<number>();
  const captionAt = new Map<number, number>();
  const claim = (i: number, at1: number) => { if (at1 >= 0 && !claimed.has(at1)) { claimed.add(at1); captionAt.set(i, at1); } };
  if (lean !== 0) for (const x of bare) claim(x.i, lean > 0 ? x.after : x.before);
  for (const x of bare) if (!captionAt.has(x.i) && (x.after < 0 || x.before < 0)) claim(x.i, Math.max(x.after, x.before));

  const out = new Map<string, Hint>();
  tokens.forEach((x, i) => {
    if (x.t !== 'image' || out.has(x.src)) return;
    const own = x.figure === 0 ? [] : tokens.filter((y): y is Extract<Token, { t: 'words' }> => y.t === 'words' && y.figure === x.figure);
    const at1 = captionAt.get(i);
    const near1 = at1 === undefined ? undefined : tokens[at1];
    const said = own.filter((y) => y.caption).map((y) => y.v).join(' ') || own.find((y) => figureLabelIn(y.v) !== null)?.v || (near1?.t === 'words' ? near1.v : '');
    out.set(x.src, { caption: said.slice(0, 600), alt: x.alt.slice(0, 600) });
  });
  return out;
}

/* -- How big a picture is ------------------------------------------------------------------------- */

/** Width and height out of the first bytes (PNG, JPEG, GIF, WEBP, SVG); `null`: they do not say. */
export function pictureSize(b: Uint8Array): { readonly w: number; readonly h: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  const good = (w: number, h: number) => (w > 0 && h > 0 ? { w, h } : null);
  if (b.length >= 24 && v.getUint32(0) === 0x89504e47) return good(v.getUint32(16), v.getUint32(20));
  if (b.length >= 10 && ascii(0, 3) === 'GIF') return good(v.getUint16(6, true), v.getUint16(8, true));
  if (b.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    const kind = ascii(12, 16);
    if (kind === 'VP8 ') return good(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
    if (kind === 'VP8L') { const n = v.getUint32(21, true); return good((n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1); }
    if (kind === 'VP8X') return good((b[24]! | (b[25]! << 8) | (b[26]! << 16)) + 1, (b[27]! | (b[28]! << 8) | (b[29]! << 16)) + 1);
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i += 1; continue; }
      const m = b[i + 1]!;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return good(v.getUint16(i + 7), v.getUint16(i + 5));
      if (m === 0xff || m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += m === 0xff ? 1 : 2; continue; }
      i += 2 + v.getUint16(i + 2);
    }
    return null;
  }
  const text = new TextDecoder().decode(b.subarray(0, 4096));
  const tag = /<svg\b([^>]*)>/i.exec(text)?.[1];
  if (tag === undefined) return null;
  const len = (k: string) => Number(new RegExp(`(?:^|\\s)${k}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, 'i').exec(tag)?.[1] ?? NaN);
  const box = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
  const w = len('width'), h = len('height');
  return good(Number.isFinite(w) ? w : Number(box?.[1] ?? 0), Number.isFinite(h) ? h : Number(box?.[2] ?? 0));
}

/**
 * Is this "picture" rather a piece of a formula — an index, a single line — that a converter could not write? Low, without a label of its own and
 * without a caption. Only a proposal to a person who sees the picture; nothing is changed by it.
 */
export const maybeFormula = (p: Pick<FigurePlace, 'key' | 'caption'>, size: { readonly w: number; readonly h: number } | null): boolean =>
  size !== null && size.h <= 60 && size.w <= 640 && p.key === null && p.caption === '';
/** The same for a picture inside a sentence: whatever stands on a line of words is hardly a drawing, so it may be higher (a fraction, a sum). */
export const maybeFormulaInText = (size: { readonly w: number; readonly h: number } | null): boolean => size !== null && size.h <= 160 && size.w <= 900;

/** Big scans: only these are offered to be made smaller. */
export const LONG_EDGE = 2400;
export const isBigScan = (path: string, bytes: number, size: { readonly w: number; readonly h: number } | null): boolean =>
  /^image\/(?:png|jpeg|webp)$/.test(mimeOf(path, '')) && ((size !== null && Math.max(size.w, size.h) > LONG_EDGE) || bytes > 3 * 1024 * 1024);

