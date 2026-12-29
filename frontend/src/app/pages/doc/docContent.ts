/**
 * 2026-12-29 — THE TYPED CONTENT OF THE COMMON KINDS, read straight from what is stored, without the catalogue of kinds (`parts/registry.ts`
 * brings all sixty). Same keys, same meaning as in `parts/`.
 */

import { record } from '../../core/jsonKit';
import { splitRow } from '../../core/weekday';
import { linkTo } from '../linkTo';
import { lines, readLink, text, type RawConfig } from '../part';
import type { DraftPart } from '../page';

const inner = (raw: RawConfig): Record<string, unknown> => {
  try { return record(JSON.parse(raw.json ?? '{}')); } catch { return {}; }
};
const list = (v: unknown): readonly Record<string, unknown>[] => (Array.isArray(v) ? v.map(record) : []);
const word = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export interface Shot { readonly url: string; readonly caption: string; readonly alt: string }
export const shotsOf = (raw: RawConfig): readonly Shot[] =>
  list(inner(raw).shots).map((s) => ({ url: word(s.url), caption: word(s.caption), alt: word(s.alt) })).filter((s) => s.url !== '');

export interface FileLine { readonly url: string; readonly label: string; readonly note: string; readonly size: string }
export const filesOf = (raw: RawConfig): readonly FileLine[] =>
  list(inner(raw).files).map((f) => ({ url: word(f.url), label: word(f.label), note: word(f.note), size: word(f.size) })).filter((f) => f.url !== '');

export const linksOf = (raw: RawConfig) => lines(raw, 'body').map(readLink).filter((l): l is { label: string; path: string } => l !== null)
  .map((l) => ({ label: l.label, ...linkTo(l.path) }));

/**
 * A line of these lists as the two fields of the editor, cut exactly where the reader cuts it: "Zapisy - rok 2027 — a/b" and
 * "Monday — 9:00 - 11:00" keep every dash that is not the one between the fields.
 */
export interface Pair { readonly a: string; readonly b: string }
export const hourPair = (row: string): Pair => { const { label, value } = splitRow(row); return { a: label, b: value ?? '' }; };
export const linkPair = (row: string): Pair => {
  const said = row.trim();
  const long = said.indexOf('—');
  const at = long >= 0 ? long : said.indexOf(' - ');
  return at < 0 ? { a: said, b: '' } : { a: said.slice(0, at).trim(), b: said.slice(at + (long >= 0 ? 1 : 3)).trim() };
};
export const pairLine = ({ a, b }: Pair): string => (b.trim() === '' ? a.trim() : `${a.trim()} — ${b.trim()}`.trim());

export const hoursOf = (raw: RawConfig) => lines(raw, 'body').map((row) => splitRow(row));

/** `true`/`false`: the kind is known here and has something to say, or not. `null`: its own view knows. */
export function typedContent(part: Pick<DraftPart, 'kind' | 'config'>): boolean | null {
  const raw = part.config;
  switch (part.kind) {
    case 'text': return text(raw, 'body') !== '';
    case 'notice': return text(raw, 'body') !== '';
    case 'links': return linksOf(raw).length > 0;
    case 'hours': return text(raw, 'body') !== '';
    case 'contact': return ['address', 'phone', 'email'].some((k) => text(raw, k) !== '');
    case 'image': return text(raw, 'url') !== '' || text(raw, 'video') !== '';
    case 'gallery': return shotsOf(raw).length > 0;
    case 'files': return filesOf(raw).length > 0;
    case 'writing': return (text(raw, 'scriptorium') || text(raw, 'library')) !== '' && text(raw, 'entry') !== '';
    default: return null;
  }
}

/** Consecutive lines "- …" or "1. …" are one list; everything else stays a line of its own. */
export type Piece = { readonly t: 'line'; readonly line: string } | { readonly t: 'list'; readonly ordered: boolean; readonly items: readonly string[] };
export function piecesOf(body: readonly string[]): readonly Piece[] {
  const out: Piece[] = [];
  let open: { ordered: boolean; items: string[]; source: string[] } | null = null;
  const close = () => {
    if (open === null) return;
    /* A single "3. Sunday of Lent" is a sentence, not a list. */
    if (open.ordered && open.items.length === 1) out.push({ t: 'line', line: open.source[0] });
    else out.push({ t: 'list', ordered: open.ordered, items: open.items });
    open = null;
  };
  for (const line of body) {
    const dot = /^\s*[-•*]\s+(.+)$/.exec(line);
    const found = dot ?? /^\s*\d{1,3}[.)]\s+(.+)$/.exec(line);
    if (found === null) { close(); out.push({ t: 'line', line }); continue; }
    const ordered = dot === null;
    const now = open as { ordered: boolean; items: string[]; source: string[] } | null;
    if (now !== null && now.ordered === ordered) { now.items.push(found[1]); now.source.push(line); }
    else { close(); open = { ordered, items: [found[1]], source: [line] }; }
  }
  close();
  return out;
}

export const bodyLines = (raw: RawConfig): readonly string[] => lines(raw, 'body');
