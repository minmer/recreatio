/**
 * STRANDS OF A BOOKLET (2026-12-23) — a booklet is a project with one node per day; each day's text is written with headings, and
 * each kind of section is a strand: `## Słowa Mszy Świętej {strand=slowa-mszy}`. The project names its strands
 * (`strands: [{ key, name, description }]`). Reading a strand through shows one strand across all days, with the day as heading.
 * Not stand-off `passages`: strands are the author's own sections, not claims to check. Pure.
 */

import { itemsOf, str, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { allNodes, type WorkModel, type WorkNode } from '../work/workModel';

export interface Strand { readonly key: string; readonly name: string; readonly description: string }

export const strandsOf = (project: EntryData): Strand[] =>
  itemsOf(project, 'strands').map((s) => ({ key: str(s, 'key').trim(), name: str(s, 'name').trim(), description: str(s, 'description').trim() })).filter((s) => s.key !== '');

/**
 * `{strand=slowa-mszy point=z3}` at the end of a heading (or the start of a paragraph): the words without it, and its attributes.
 * Only the keys the archive uses (strand, point) and plain values (letters, digits, - _ /) — `{x=1, y=2} jest …` stays words, as
 * in the markup reader (libraryMarkup.ts). Keys are read in lower case.
 */
const KEY = '(?:strand|point)';
const VALUE = '(?:"[^"]*"|[\\p{L}\\p{N}_\\-/]+)';
const ATTRS_END = new RegExp(`\\s*\\{((?:${KEY}=${VALUE}\\s*)+)\\}\\s*$`, 'iu');
const ATTRS_START = new RegExp(`^\\{((?:${KEY}=${VALUE}\\s*)+)\\}\\s*`, 'iu');
const PAIR = new RegExp(`(${KEY})=(?:"([^"]*)"|([\\p{L}\\p{N}_\\-/]+))`, 'giu');

export function attrsOf(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(PAIR)) out[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? '';
  return out;
}

/** A heading line's words and attributes: `Słowa Mszy {strand=slowa-mszy}` → { text: 'Słowa Mszy', attrs: { strand } }. */
export function headingAttrs(line: string): { readonly text: string; readonly attrs: Record<string, string> } {
  const m = ATTRS_END.exec(line);
  return m === null ? { text: line, attrs: {} } : { text: line.slice(0, m.index).trimEnd(), attrs: attrsOf(m[1]!) };
}

/** A paragraph's leading attributes: `{point=z3} Words…` → { text: 'Words…', attrs: { point: 'z3' } }. */
export function leadingAttrs(paragraph: string): { readonly text: string; readonly attrs: Record<string, string> } {
  const m = ATTRS_START.exec(paragraph);
  return m === null ? { text: paragraph, attrs: {} } : { text: paragraph.slice(m[0].length), attrs: attrsOf(m[1]!) };
}

export interface Section {
  readonly strand: string;
  readonly heading: string;
  readonly level: number;
  /** The markup under the heading, up to the next heading of the same or a higher level. */
  readonly markup: string;
}

/**
 * The sections of a text marked with a strand, in their order. A section runs to the next heading of the same or a higher
 * level; a deeper heading with its own strand is a section of its own and is left out of the outer one (so a read-through
 * never shows the same words twice). Headings inside a fenced block (``` or ~~~) are not headings.
 */
export function sectionsOf(markup: string): Section[] {
  const lines = markup.split('\n');
  type Open = { strand: string; heading: string; level: number; from: number; to: number; inner: [number, number][] };
  const done: Open[] = [];
  const stack: Open[] = [];
  let fence: string | null = null;
  const closeTo = (level: number, at: number) => {
    while (stack.length > 0 && stack[stack.length - 1]!.level >= level) {
      const s = stack.pop()!;
      s.to = at;
      done.push(s);
      if (stack.length > 0) stack[stack.length - 1]!.inner.push([s.from - 1, s.to]);
    }
  };
  lines.forEach((line, i) => {
    const f = /^\s*(```|~~~)/.exec(line);
    if (f !== null) { fence = fence === null ? f[1]! : fence === f[1] ? null : fence; return; }
    if (fence !== null) return;
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m === null) return;
    const level = m[1]!.length;
    closeTo(level, i);
    const { text, attrs } = headingAttrs(m[2]!);
    if (attrs.strand !== undefined && attrs.strand !== '') stack.push({ strand: attrs.strand, heading: text, level, from: i + 1, to: lines.length, inner: [] });
  });
  closeTo(0, lines.length);
  return done.sort((a, b) => a.from - b.from).map((s) => ({
    strand: s.strand, heading: s.heading, level: s.level,
    markup: lines.slice(s.from, s.to).filter((_l, k) => !s.inner.some(([x, y]) => s.from + k >= x && s.from + k < y)).join('\n').trim()
  }));
}

/** Every strand key used in a text's markup. */
export const strandKeysIn = (markup: string): string[] => [...new Set(sectionsOf(markup).map((s) => s.strand))];

export interface StrandDay {
  readonly node: WorkNode;
  readonly text: LibEntry;
  readonly sections: readonly Section[];
}

/** One strand through all days of a structure, in the order of the tree (days without that strand are left out). */
export function strandThrough(model: WorkModel, key: string, look: Lookup): StrandDay[] {
  const out: StrandDay[] = [];
  for (const node of allNodes(model)) {
    if (node.text === null) continue;
    const text = look.get(node.text);
    if (text === undefined) continue;
    const sections = sectionsOf(str(text.data, 'body')).filter((s) => s.strand === key);
    if (sections.length > 0) out.push({ node, text, sections });
  }
  return out;
}
