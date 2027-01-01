/**
 * VERSIONS — TWO WORDINGS SIDE BY SIDE. In one language they are put beside each other by their words, never by numbers of chapters or verses:
 * two editions of one book may count differently. An original and its translation have no words in common; they are paired by their verses where
 * both have them, else unit by unit where there are equally many, else as they are. Pure.
 */
import { wordForm, wordSpans } from '../words';
import { diffWords } from './diff';
import { carryDivision, plainUnits } from './divide';
import { formsOf } from './revision';
import type { VUnit } from './types';

export interface Bit { readonly text: string; readonly differs: boolean }
export interface CompareRow { readonly label?: string; readonly a: readonly Bit[]; readonly b: readonly Bit[] }
export interface Compared { readonly how: 'words' | 'verses' | 'units' | 'whole'; readonly rows: readonly CompareRow[]; /** Words that only one of them has. */ readonly apart: number }
/** What is handed over; `counted`: its verse numbers only count strophes. */
export interface Side { readonly text: string; readonly units?: readonly VUnit[]; readonly counted?: boolean }

const plain = (text: string): Bit[] => (text === '' ? [] : [{ text, differs: false }]);
/** Lines and half verses go together until something ends: a row is a verse, a stanza, a paragraph. */
function groups(units: readonly VUnit[]): VUnit[] {
  const out: VUnit[] = [];
  let open: VUnit | null = null;
  units.forEach((u, i) => {
    const next = units[i + 1];
    open = open === null ? u : { ...(open as VUnit), to: u.to, ...(u.end === undefined ? {} : { end: u.end }) };
    const inside = u.end === 'mediant' || u.end === 'flex' || u.end === 'pause' || u.end === undefined || (u.end === 'line' && units.some((x) => x.end === 'stanza'));
    if (next === undefined || !inside || (next.verse !== undefined && next.verse !== (open as VUnit).verse)) { out.push({ ...(open as VUnit), id: `r${out.length + 1}` }); open = null; }
  });
  return out;
}
/** The pieces of one side, the words the other one does not have marked. Signs between two marked words are marked with them. */
function bits(text: string, from: number, to: number, marked: ReadonlySet<number>, spans: readonly (readonly [number, number])[]): Bit[] {
  const out: Bit[] = [];
  const add = (a: number, b: number, differs: boolean) => { if (b <= a) return; const last = out[out.length - 1]; if (last !== undefined && last.differs === differs) out[out.length - 1] = { text: last.text + text.slice(a, b), differs }; else out.push({ text: text.slice(a, b), differs }); };
  let at = from, before = false;
  spans.forEach(([a, b], i) => {
    if (a < from || b > to) return;
    const now = marked.has(i);
    add(at, a, before && now); add(a, b, now);
    at = b; before = now;
  });
  add(at, to, false);
  return out;
}

export function compareTexts(a: Side, b: Side): Compared {
  const forms = [formsOf(a.text), formsOf(b.text)] as const, diff = diffWords(...forms);
  const shared = diff.reduce((n, s) => n + (s.same ? s.a[1] - s.a[0] : 0), 0), alike = shared / Math.max(1, Math.min(forms[0].length, forms[1].length));
  const units = (s: Side): readonly VUnit[] => (s.units === undefined || s.units.length === 0 ? plainUnits(s.text) : s.units);
  const label = (u: VUnit, s: Side): { label?: string } => { const l = u.label ?? (s.counted === true || u.verse === undefined ? undefined : String(u.verse)); return l === undefined ? {} : { label: l }; };
  if (alike >= 0.34) {
    const marks = [new Set<number>(), new Set<number>()] as const;
    for (const s of diff) if (!s.same) { for (let i = s.a[0]; i < s.a[1]; i += 1) marks[0].add(i); for (let i = s.b[0]; i < s.b[1]; i += 1) marks[1].add(i); }
    const rows = groups(units(a)), there = new Map(carryDivision(a.text, b.text, rows, wordForm).units.map((u) => [u.id, u])), sa = wordSpans(a.text), sb = wordSpans(b.text);
    return { how: 'words', apart: Math.max(marks[0].size, marks[1].size), rows: rows.map((u) => { const o = there.get(u.id); return { ...label(u, a), a: bits(a.text, u.at, u.to, marks[0], sa), b: o === undefined ? [] : bits(b.text, o.at, o.to, marks[1], sb) }; }) };
  }
  const ga = groups(units(a)), gb = groups(units(b)), apart = Math.max(forms[0].length, forms[1].length);
  const verses = (g: readonly VUnit[], s: Side): Map<string, VUnit[]> => { const out = new Map<string, VUnit[]>(); if (s.counted !== true) for (const u of g) if (u.verse !== undefined) out.set(String(u.verse), [...(out.get(String(u.verse)) ?? []), u]); return out; };
  const va = verses(ga, a), vb = verses(gb, b), said = (s: Side, list: readonly VUnit[] | undefined): Bit[] => plain((list ?? []).map((u) => s.text.slice(u.at, u.to)).join(' '));
  if (va.size > 1 && vb.size > 1 && [...va.keys()].filter((k) => vb.has(k)).length * 2 >= Math.max(va.size, vb.size)) {
    const keys = [...new Set([...va.keys(), ...vb.keys()])].sort((x, y) => Number(x) - Number(y));
    return { how: 'verses', apart, rows: keys.map((k) => ({ label: k, a: said(a, va.get(k)), b: said(b, vb.get(k)) })) };
  }
  if (ga.length === gb.length) return { how: 'units', apart, rows: ga.map((u, i) => ({ ...label(u, a), a: said(a, [u]), b: said(b, [gb[i]!]) })) };
  return { how: 'whole', apart, rows: [{ a: plain(a.text), b: plain(b.text) }] };
}
