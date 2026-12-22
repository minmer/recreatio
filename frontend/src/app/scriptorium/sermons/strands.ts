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

/** `{strand=slowa-mszy point=z3}` at the end of a heading (or the start of a paragraph): the words without it, and its attributes. */
const ATTRS_END = /\s*\{((?:[\p{L}\w-]+=(?:"[^"]*"|[^\s{}"]+)\s*)+)\}\s*$/u;
const ATTRS_START = /^\{((?:[\p{L}\w-]+=(?:"[^"]*"|[^\s{}"]+)\s*)+)\}\s*/u;
const PAIR = /([\p{L}\w-]+)=(?:"([^"]*)"|([^\s{}"]+))/gu;

export function attrsOf(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(PAIR)) out[m[1]!] = m[2] ?? m[3] ?? '';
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

/** The sections of a text marked with a strand, in their order. */
export function sectionsOf(markup: string): Section[] {
  const lines = markup.split('\n');
  const out: Section[] = [];
  let open: { strand: string; heading: string; level: number; from: number } | null = null;
  const close = (to: number) => { if (open !== null) out.push({ strand: open.strand, heading: open.heading, level: open.level, markup: lines.slice(open.from, to).join('\n').trim() }); open = null; };
  lines.forEach((line, i) => {
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m === null) return;
    const level = m[1]!.length;
    if (open !== null && level <= open.level) close(i);
    const { text, attrs } = headingAttrs(m[2]!);
    if (attrs.strand !== undefined && attrs.strand !== '') open = { strand: attrs.strand, heading: text, level, from: i + 1 };
  });
  close(lines.length);
  return out;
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
