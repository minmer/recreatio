/**
 * 2026-12-25 — A SMALL XML READER for the score core (documentation/MUSIC.md): text → a light element tree, without the DOM, so
 * that MusicXML reads in a worker and in Node. It keeps element names, attributes (any order, either quote), text and CDATA, and
 * decodes the predefined entities and character references (`&amp;`, `&#x105;`, `&#261;`). Comments, processing instructions and
 * the DOCTYPE (with an internal subset) are skipped; entities declared in a DTD stay as written. Namespace prefixes are dropped
 * from element names. One pass over the text with `indexOf`; no regular expressions in the loop; no copies of layout whitespace.
 * Pure.
 */

export interface XmlElement {
  readonly name: string;
  readonly attrs: Readonly<Record<string, string>>;
  /** Read-only: elements without children share one frozen empty list. */
  readonly children: readonly XmlElement[];
  /** The element's text (entities decoded, CDATA included, not trimmed); blank text between tags is layout and not kept. */
  readonly text: string;
}

/** An element while it is built. */
interface Node { readonly name: string; readonly attrs: Readonly<Record<string, string>>; children: XmlElement[]; text: string }
const NO_ATTRS: Record<string, string> = Object.freeze({}) as Record<string, string>;
const NO_CHILDREN: XmlElement[] = Object.freeze([]) as unknown as XmlElement[];

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Decode character and predefined entity references; unknown entities stay as written. */
function decode(s: string): string {
  if (s.indexOf('&') < 0) return s;
  let out = '';
  let at = 0;
  for (;;) {
    const amp = s.indexOf('&', at);
    if (amp < 0) break;
    const semi = s.indexOf(';', amp + 1);
    if (semi < 0 || semi - amp > 12) { out += s.slice(at, amp + 1); at = amp + 1; continue; }
    const ref = s.slice(amp + 1, semi);
    let rep: string | undefined;
    if (ref.charCodeAt(0) === 35 /* # */) {
      const code = ref.charCodeAt(1) === 120 || ref.charCodeAt(1) === 88 ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) rep = String.fromCodePoint(code);
    } else rep = NAMED[ref];
    if (rep === undefined) { out += s.slice(at, semi + 1); at = semi + 1; continue; }
    out += s.slice(at, amp) + rep;
    at = semi + 1;
  }
  return out + s.slice(at);
}

const isSpace = (c: number): boolean => c === 32 || c === 10 || c === 13 || c === 9;
const localName = (name: string): string => { const colon = name.indexOf(':'); return colon < 0 ? name : name.slice(colon + 1); };

/** Skip a DOCTYPE starting at `at` (`<!DOCTYPE`), honouring an internal subset in brackets. Returns the index after its `>`. */
function skipDoctype(text: string, at: number): number {
  let depth = 0;
  for (let i = at + 9; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 91 /* [ */) depth++;
    else if (c === 93 /* ] */) depth--;
    else if (c === 34 || c === 39) { const end = text.indexOf(text[i]!, i + 1); if (end < 0) break; i = end; }
    else if (c === 62 /* > */ && depth <= 0) return i + 1;
  }
  throw new Error('score.badXml');
}

/**
 * Parse an XML document into its root element. Throws `Error('score.badXml')` when there is no root element or a tag is broken.
 * Mismatched end tags close up to the matching open element (lenient, like the files notation programs write).
 */
export function parseXml(text: string): XmlElement {
  const root: Node = { name: '#document', attrs: NO_ATTRS, children: [], text: '' };
  const stack: Node[] = [root];
  let pos = 0;
  const n = text.length;
  while (pos < n) {
    let lt = text.indexOf('<', pos);
    if (lt < 0) lt = n;
    const top = stack[stack.length - 1]!;
    // Blank text between tags is layout: skipped without a copy.
    if (lt > pos && stack.length > 1) {
      let k = pos;
      while (k < lt && isSpace(text.charCodeAt(k))) k++;
      if (k < lt) top.text += decode(text.slice(pos, lt));
    }
    if (lt >= n) break;
    const c1 = text.charCodeAt(lt + 1);
    if (c1 === 33 /* ! */) {
      if (text.startsWith('<!--', lt)) {
        const end = text.indexOf('-->', lt + 4);
        if (end < 0) throw new Error('score.badXml');
        pos = end + 3;
      } else if (text.startsWith('<![CDATA[', lt)) {
        const end = text.indexOf(']]>', lt + 9);
        if (end < 0) throw new Error('score.badXml');
        if (stack.length > 1) top.text += text.slice(lt + 9, end);
        pos = end + 3;
      } else pos = skipDoctype(text, lt);
      continue;
    }
    if (c1 === 63 /* ? */) {
      const end = text.indexOf('?>', lt + 2);
      if (end < 0) throw new Error('score.badXml');
      pos = end + 2;
      continue;
    }
    if (c1 === 47 /* / */) {
      const end = text.indexOf('>', lt + 2);
      if (end < 0) throw new Error('score.badXml');
      if (end - lt - 2 === top.name.length && text.startsWith(top.name, lt + 2)) stack.length--;
      else {
        const name = localName(text.slice(lt + 2, end).trim());
        for (let k = stack.length - 1; k > 0; k--) {
          if (stack[k]!.name === name) { stack.length = k; break; }
        }
      }
      pos = end + 1;
      continue;
    }
    // A start tag: name, attributes, `>` or `/>`.
    let i = lt + 1;
    while (i < n) { const c = text.charCodeAt(i); if (isSpace(c) || c === 62 || c === 47) break; i++; }
    const name = localName(text.slice(lt + 1, i));
    if (name === '') throw new Error('score.badXml');
    let attrs: Record<string, string> = NO_ATTRS;
    let selfClosing = false;
    for (;;) {
      while (i < n && isSpace(text.charCodeAt(i))) i++;
      if (i >= n) throw new Error('score.badXml');
      const c = text.charCodeAt(i);
      if (c === 62) { i++; break; }
      if (c === 47) { selfClosing = true; i = text.indexOf('>', i); if (i < 0) throw new Error('score.badXml'); i++; break; }
      const nameStart = i;
      while (i < n) { const d = text.charCodeAt(i); if (d === 61 || isSpace(d) || d === 62 || d === 47) break; i++; }
      const attrName = text.slice(nameStart, i);
      if (attrs === NO_ATTRS) attrs = {};
      while (i < n && isSpace(text.charCodeAt(i))) i++;
      if (text.charCodeAt(i) !== 61 /* = */) { if (attrName === '') throw new Error('score.badXml'); attrs[attrName] = ''; continue; }
      i++;
      while (i < n && isSpace(text.charCodeAt(i))) i++;
      const q = text.charCodeAt(i);
      if (q !== 34 && q !== 39) throw new Error('score.badXml');
      const end = text.indexOf(q === 34 ? '"' : "'", i + 1);
      if (end < 0) throw new Error('score.badXml');
      attrs[attrName] = decode(text.slice(i + 1, end));
      i = end + 1;
    }
    const el: Node = { name, attrs, children: NO_CHILDREN, text: '' };
    if (top.children === NO_CHILDREN) top.children = [el];
    else top.children.push(el);
    if (!selfClosing) stack.push(el);
    pos = i;
  }
  const first = root.children[0];
  if (first === undefined) throw new Error('score.badXml');
  return first;
}

/** The first child of that name. */
export function child(el: XmlElement | undefined, name: string): XmlElement | undefined {
  if (el === undefined) return undefined;
  for (const c of el.children) if (c.name === name) return c;
  return undefined;
}

/** Every child of that name. */
export function childrenOf(el: XmlElement | undefined, name: string): XmlElement[] {
  if (el === undefined) return [];
  const out: XmlElement[] = [];
  for (const c of el.children) if (c.name === name) out.push(c);
  return out;
}

/** The trimmed text of the first child of that name ('' when missing). */
export function textOf(el: XmlElement | undefined, name: string): string {
  const c = child(el, name);
  return c === undefined ? '' : c.text.trim();
}

/** The number in the first child of that name (NaN when missing or not a number). */
export function numberOf(el: XmlElement | undefined, name: string): number {
  const s = textOf(el, name);
  return s === '' ? NaN : Number(s);
}
