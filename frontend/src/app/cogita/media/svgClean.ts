/**
 * 2026-12-13 — EIN SVG BEREINIGEN, BEVOR ES VERSIEGELT WIRD (documentation/cogita-stories/DESIGN.md §2.3, Paket P1).
 *
 * Ein Bild einer Geschichte darf ein SVG sein. Gezeigt wird es als `<img>` (dort laufen keine Skripte) — aber eine Datei, die
 * jemand herunterlädt oder in einem neuen Tab öffnet, ist ein Dokument. Darum wird sie VOR dem Versiegeln bereinigt
 * (`mediaStore.ts` `uploadMedia`, also auch beim Import eines Pakets):
 * <code>
 *   fort      script, foreignObject, iframe, embed, object, applet, meta, link, base, handler, listener, audio, video, canvas
 *             (mit ihrem Inhalt); Animationen, die "href" oder einen on…-Wert setzen; DOCTYPE (Entitäten), Verarbeitungsanweisungen
 *             ausser <?xml …?>, Kommentare
 *   Attribute on…; href / xlink:href / src / data / action, die nicht auf "#…" oder ein eingebettetes Rasterbild
 *             (data:image/png|jpeg|gif|webp;base64) zeigen; jeder Wert mit "javascript:" / "vbscript:"; url(…) nach draussen
 *   CSS       (<style> und style="…"): @import, url(…) nach draussen (→ none), expression(…), -moz-binding, behavior
 * </code>
 * Rein (kein DOM): ein kleiner, duldsamer Leser für XML, der neu schreibt, was er behält. Kein `<svg>` als erstes Element: `null`.
 */

export interface SvgClean {
  /** Das bereinigte SVG. */
  readonly svg: string;
  /** Was fortfiel (für die Prüfung: "element:script", "attr:onload", "href", "css:@import", "doctype" …), ohne Doppelte. */
  readonly removed: readonly string[];
}

/** Elemente, die mit ihrem ganzen Inhalt fortfallen. */
const DROPPED = new Set(['script', 'foreignobject', 'iframe', 'embed', 'object', 'applet', 'meta', 'link', 'base', 'handler', 'listener', 'audio', 'video', 'canvas', 'frame', 'frameset']);
/** Elemente, deren Inhalt roher Text ist (bis zum schliessenden Tag). */
const RAW = new Set(['script', 'style']);
const ANIMATIONS = new Set(['animate', 'set', 'animatetransform', 'animatemotion', 'animatecolor']);
/** Attribute, die auf etwas zeigen (nach dem Präfix). */
const POINTERS = new Set(['href', 'src', 'data', 'action', 'formaction', 'background', 'lowsrc', 'dynsrc']);

const SAFE_DATA = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]*$/i;

/* Steuerzeichen und Leerraum, wie ein Browser sie in einer Adresse überliest ("java\tscript:"). */
// eslint-disable-next-line no-control-regex
const squeeze = (s: string): string => s.replace(/[\u0000- \u007f]+/g, '').toLowerCase();

/** Zeigt ein Wert nur nach innen (ein Fragment) oder auf ein eingebettetes Rasterbild? */
export function safePointer(value: string): boolean {
  const v = value.trim();
  if (v.startsWith('#')) return true;
  return SAFE_DATA.test(v);
}

const localName = (name: string): string => { const lower = name.toLowerCase(); const i = lower.indexOf(':'); return i < 0 ? lower : lower.slice(i + 1); };

const decodeEntities = (s: string): string => s
  .replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16))))
  .replace(/&#(\d+);?/g, (_, d: string) => String.fromCodePoint(Math.min(0x10ffff, Number(d))))
  .replace(/&colon;/gi, ':').replace(/&tab;/gi, '\t').replace(/&newline;/gi, '\n');

const scripted = (value: string): boolean => { const v = squeeze(decodeEntities(value)); return v.includes('javascript:') || v.includes('vbscript:') || v.includes('data:text/html'); };

/** url(…) eines Werts, die nach draussen zeigen. */
const URL_RE = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
const outsideUrl = (value: string): boolean => { for (const m of value.matchAll(URL_RE)) if (!safePointer(decodeEntities(m[2] ?? ''))) return true; return false; };

/** CSS bereinigen; `removed` bekommt, was fortfiel. */
export function cleanCss(css: string, removed: Set<string>): string {
  let out = css;
  out = out.replace(/@import\b[^;]*(;|$)/gi, () => { removed.add('css:@import'); return ''; });
  out = out.replace(URL_RE, (whole: string, _q: string, target: string) => {
    if (safePointer(decodeEntities(target))) return whole;
    removed.add('css:url');
    return 'none';
  });
  out = out.replace(/expression\s*\(/gi, () => { removed.add('css:expression'); return '('; });
  out = out.replace(/-moz-binding\s*:[^;}]*/gi, () => { removed.add('css:binding'); return ''; });
  out = out.replace(/behavior\s*:[^;}]*/gi, () => { removed.add('css:binding'); return ''; });
  out = out.replace(/(java|vb)script\s*:/gi, () => { removed.add('css:script'); return ''; });
  return out;
}

interface Attr { readonly name: string; readonly value: string | null }

const NAME_START = /[A-Za-z_:]/;
const escapeAttr = (v: string): string => v.replace(/&(?!(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Die Attribute eines Tags lesen (duldsam: auch ohne Anführungszeichen, auch ohne Wert). */
function readAttrs(src: string): Attr[] {
  const out: Attr[] = [];
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
  for (const m of src.matchAll(re)) out.push({ name: m[1]!, value: m[2] ?? m[3] ?? m[4] ?? null });
  return out;
}

/** Die Attribute eines behaltenen Elements prüfen; `null` heisst: das ganze Element fällt fort (eine gefährliche Animation). */
function keepAttrs(tag: string, attrs: readonly Attr[], removed: Set<string>): Attr[] | null {
  if (ANIMATIONS.has(tag)) {
    const target = attrs.find((a) => a.name.toLowerCase() === 'attributename')?.value ?? '';
    const local = localName(target.trim());
    if (POINTERS.has(local) || local.startsWith('on')) { removed.add(`element:${tag}`); return null; }
  }
  const kept: Attr[] = [];
  for (const a of attrs) {
    const lower = a.name.toLowerCase();
    const local = localName(a.name);
    const value = a.value ?? '';
    if (local.startsWith('on')) { removed.add(`attr:${lower}`); continue; }
    if (POINTERS.has(local) && lower !== 'xmlns' && !lower.startsWith('xmlns:')) {
      if (!safePointer(decodeEntities(value))) { removed.add('href'); continue; }
    }
    if (scripted(value)) { removed.add('attr:script'); continue; }
    if (lower === 'style') {
      const css = cleanCss(value, removed).trim();
      if (css !== '') kept.push({ name: a.name, value: css });
      continue;
    }
    if (outsideUrl(value)) { removed.add('css:url'); continue; }
    kept.push(a);
  }
  return kept;
}

const writeTag = (name: string, attrs: readonly Attr[], selfClosing: boolean): string =>
  `<${name}${attrs.map((a) => (a.value === null ? ` ${a.name}` : ` ${a.name}="${escapeAttr(a.value)}"`)).join('')}${selfClosing ? '/>' : '>'}`;

/** Bereinigen. `null`: kein SVG (das erste Element ist nicht `<svg>`). */
export function cleanSvg(text: string): SvgClean | null {
  const src = text.replace(/^﻿/, '');
  const removed = new Set<string>();
  let out = '';
  let i = 0;
  /** Tiefe innerhalb eines fortfallenden Elements (0: wir behalten). */
  let drop = 0;
  const stack: { readonly tag: string; readonly name: string }[] = [];
  let root: string | null = null;
  const emit = (s: string) => { if (drop === 0) out += s; };

  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { emit(src.slice(i)); break; }
    if (lt > i) emit(src.slice(i, lt));
    i = lt;
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i + 9);
      const stop = end < 0 ? src.length : end + 3;
      emit(src.slice(i, stop));
      i = stop;
      continue;
    }
    if (src.startsWith('<!', i)) {
      /* DOCTYPE (mit einer inneren Teilmenge [ … ]) — Entitäten wären ein Weg nach draussen. */
      let j = i + 2;
      let depth = 0;
      while (j < src.length) {
        const c = src[j]!;
        if (c === '[') depth += 1;
        else if (c === ']') depth = Math.max(0, depth - 1);
        else if (c === '>' && depth === 0) break;
        j += 1;
      }
      removed.add('doctype');
      i = j + 1;
      continue;
    }
    if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      const stop = end < 0 ? src.length : end + 2;
      const pi = src.slice(i, stop);
      if (/^<\?xml\s/i.test(pi) && root === null && out.trim() === '') emit(pi);
      else removed.add('pi');
      i = stop;
      continue;
    }
    if (src.startsWith('</', i)) {
      const end = src.indexOf('>', i);
      const stop = end < 0 ? src.length : end + 1;
      const name = src.slice(i + 2, end < 0 ? src.length : end).trim();
      const tag = localName(name);
      /* Bis zum passenden offenen Element schliessen (duldsam). */
      let at = -1;
      for (let k = stack.length - 1; k >= 0; k--) if (stack[k]!.tag === tag) { at = k; break; }
      if (at >= 0) {
        while (stack.length > at) {
          const closed = stack.pop()!;
          if (drop > 0) drop -= 1;
          else out += `</${closed.name}>`;
        }
      }
      i = stop;
      continue;
    }
    if (!NAME_START.test(src[i + 1] ?? '')) { emit('&lt;'); i += 1; continue; }
    /* Ein öffnendes Tag: bis zum ">" ausserhalb von Anführungszeichen. */
    let j = i + 1;
    let quote: string | null = null;
    while (j < src.length) {
      const c = src[j]!;
      if (quote !== null) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j += 1;
    }
    const inner = src.slice(i + 1, j);
    i = Math.min(src.length, j + 1);
    const selfClosing = inner.endsWith('/');
    const body = selfClosing ? inner.slice(0, -1) : inner;
    const nameMatch = /^[^\s/>]+/.exec(body);
    const name = nameMatch?.[0] ?? '';
    const tag = localName(name);
    if (root === null && drop === 0) {
      if (tag !== 'svg') return null;
      root = tag;
    }
    const dropThis = drop > 0 || DROPPED.has(tag);
    let attrs: Attr[] | null = [];
    if (!dropThis) attrs = keepAttrs(tag, readAttrs(body.slice(name.length)), removed);
    else if (drop === 0) removed.add(`element:${tag}`);
    const gone = dropThis || attrs === null;
    if (RAW.has(tag) && !selfClosing) {
      /* Roher Inhalt bis zum schliessenden Tag (ein "<" im Skript ist kein Tag). */
      const close = new RegExp(`</\\s*(?:[^\\s>:]+:)?${tag}\\s*>`, 'i');
      const m = close.exec(src.slice(i));
      const content = m === null ? src.slice(i) : src.slice(i, i + m.index);
      const after = m === null ? src.length : i + m.index + m[0].length;
      if (!gone && drop === 0) out += writeTag(name, attrs ?? [], false) + (tag === 'style' ? cleanCss(content, removed) : '') + `</${name}>`;
      i = after;
      continue;
    }
    if (gone) {
      if (!selfClosing) { stack.push({ tag, name }); drop += 1; }
      continue;
    }
    emit(writeTag(name, attrs ?? [], selfClosing));
    if (!selfClosing) stack.push({ tag, name });
  }
  if (root === null) return null;
  /* Was offen blieb, schliessen (ein abgeschnittenes SVG soll wenigstens wohlgeformt enden). */
  while (stack.length > 0) { const open = stack.pop()!; if (drop > 0) drop -= 1; else out += `</${open.name}>`; }
  return { svg: out, removed: [...removed].sort() };
}

/** Eine SVG-Datei bereinigen (gleicher Name, Art image/svg+xml); `null`: es ist kein SVG. */
export async function cleanSvgFile(file: File): Promise<{ readonly file: File; readonly removed: readonly string[] } | null> {
  const cleaned = cleanSvg(await file.text());
  if (cleaned === null) return null;
  return { file: new File([cleaned.svg], file.name, { type: 'image/svg+xml' }), removed: cleaned.removed };
}
