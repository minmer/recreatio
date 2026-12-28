/**
 * A SCHEME WRITTEN IN A TEXT (2026-12-27) — the block ```board, read by the one markup reader (`library/visual.ts`), so it stands in every
 * text of the app: an explanation, a slide, a question, a page, a worksheet.
 *
 * <code>
 *   ```board poles True God and true man       the form, then the title
 *   left: true God                              place: words
 *   middle #one: one person                     #one names it, for a connection
 *   right: true man
 *   underLeft: forgives sins
 *   #one stands-for #l2: a word on the line     a connection (`relations.json`)
 *   ```
 *   ```board chain
 *   - first step                                "-": the first place of the form
 *   - second step
 *   ```
 *   ```board table
 *   |          | habit | decision |             a table: the first row names the columns, the first cell of a row its question
 *   | who acts | it    | I        |
 *   ```
 * </code>
 * Indented under a line: it belongs to that one ("under", "means", "note" …). `point @0.3: words` — where on a scale. `thing !: words` — weighs
 * most. `aside: words` — a quiet name beside the board, in every form. `| | a | + b | = c |`: a sign before a column. `up` alone: a stair
 * that rises. `short: …` — the thought in a sentence. The whole may also be the JSON of a scheme. Pure.
 */

import { isObject, trimmed as str } from '../../../../core/jsonKit';
import type { Axis, Scheme, SchemeItem, SchemeLink } from './scheme';
import { builtInBook, FALLBACK, RELATION, splitPlace } from './templates';

const LINK = /^#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)?)\s+([a-z][a-z-]*)\s+#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)?)\s*(?::\s*(.+))?$/u;
const ITEM = /^([A-Za-z][A-Za-z0-9-]*(?:\/[\p{L}\p{N}_-]+)?|-)((?:\s+(?:[#@~][^\s:]+|!))*)\s*(?::\s*|\s+)(.*)$/u;

export interface ReadScheme { readonly scheme: Scheme; /** Lines that could not be read (their number, from 1). */ readonly bad: readonly { readonly line: number; readonly text: string }[] }

export function readSchemeText(info: string, body: string): ReadScheme {
  const [first = '', ...rest] = info.trim().split(/\s+/);
  const named = builtInBook(first) !== undefined;
  const form = named ? first : '';
  const title = (named ? rest.join(' ') : info.trim());
  if (body.trim().startsWith('{')) { const made = fromJson(body, form, title); if (made !== null) return { scheme: made, bad: [] }; }
  const items: SchemeItem[] = [];
  const links: SchemeLink[] = [];
  const rows: Axis[] = [];
  const columns: Axis[] = [];
  const bad: { line: number; text: string }[] = [];
  let up = false;
  let short = '';
  let shown = form || FALLBACK;
  const above: { indent: number; id: string; place: string }[] = [];
  const lines = body.split('\n');
  const table = lines.filter((l) => l.trim().startsWith('|')).filter((l) => !/^[\s|:-]+$/.test(l));
  if (form === '' && table.length > 0) shown = 'table';
  const places = () => builtInBook(shown)?.places ?? [];
  for (const [i, raw] of lines.entries()) {
    const text = raw.trim();
    if (text === '' || text.startsWith('|')) continue;
    if (text === 'up') { up = true; continue; }
    const about = /^short\s*:\s*(.+)$/.exec(text);
    if (about !== null) { short = about[1]!; continue; }
    const link = LINK.exec(text);
    if (link !== null) { links.push({ id: `l${links.length + 1}`, from: link[1]!, to: link[3]!, kind: link[2]!, ...(link[4] === undefined ? {} : { label: link[4].trim() }) }); continue; }
    const m = ITEM.exec(text);
    if (m === null) { bad.push({ line: i + 1, text }); continue; }
    const indent = raw.length - raw.trimStart().length;
    while (above.length > 0 && above[above.length - 1]!.indent >= indent) above.pop();
    const over = above[above.length - 1];
    let id = `i${items.length + 1}`;
    let at: SchemeItem['at'];
    let level: number | undefined;
    let main = false;
    for (const extra of m[2]!.trim().split(/\s+/)) {
      if (extra === '!') main = true;
      else if (extra.startsWith('#')) id = extra.slice(1);
      else if (extra.startsWith('@')) { const n = extra.slice(1).split(',').map((x) => Number(x.replace('%', ''))); if (n.every(Number.isFinite)) at = n.length === 2 ? [n[0]!, n[1]!] : n[0]!; } else if (extra.startsWith('~')) { const n = Number(extra.slice(1)); if (Number.isFinite(n)) level = n; }
    }
    let place = m[1]!;
    const owner = over === undefined ? undefined : splitPlace(over.place).name;
    if (place === '-') place = (over === undefined ? places().find((p) => p.of === undefined) : places().find((p) => p.of === owner))?.name ?? places()[0]?.name ?? 'point';
    if (over !== undefined && !place.includes('/') && places().find((p) => p.name === place)?.of !== undefined) place = `${place}/${over.id}`;
    if (over !== undefined && shown === 'phrases' && level === undefined) level = above.length;
    items.push({ id, place, text: m[3]!.trim(), ...(at === undefined ? {} : { at }), ...(level === undefined ? {} : { level }), ...(main ? { weight: 'main' as const } : {}) });
    above.push({ indent, id, place });
  }
  if (table.length > 0) {
    const cells = table.map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
    cells[0]!.slice(1).forEach((head, j) => { const sign = j === 0 ? null : /^([+=])(?:\s+(.*))?$/.exec(head); columns.push(sign === null ? { id: `c${j + 1}`, name: head } : { id: `c${j + 1}`, name: sign[2] ?? '', sign: sign[1] as '+' | '=' }); });
    cells.slice(1).forEach((row, r) => {
      rows.push({ id: `r${r + 1}`, name: row[0] ?? '' });
      row.slice(1).forEach((text, j) => { if (text !== '' && j < columns.length) items.push({ id: `r${r + 1}c${j + 1}`, place: `r${r + 1}/c${j + 1}`, text }); });
    });
  }
  return { scheme: { id: 'text', name: title, ...(short === '' ? {} : { short }), form: shown, ...(up ? { up } : {}), columns, rows, items, links }, bad };
}

/** The JSON of a scheme (the keys of a board, with `text` instead of `card`). */
export function fromJson(body: string, form: string, title: string): Scheme | null {
  let d: unknown;
  try { d = JSON.parse(body); } catch { return null; }
  return isObject(d) ? schemeOf(d, form, title, 0) : null;
}
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
function schemeOf(d: Readonly<Record<string, unknown>>, form: string, title: string, deep: number): Scheme {
  const axis = (v: unknown): Axis[] => list(v).map((a, i) => ({ id: str(a.id) || `${i + 1}`, name: str(a.name), ...(a.sign === '+' || a.sign === '=' ? { sign: a.sign } : {}) }));
  const word = <K extends string>(key: K, v: unknown): Partial<Record<K, string>> => (str(v) === '' ? {} : { [key]: str(v) } as Record<K, string>);
  return {
    id: str(d.id) || 'text', name: str(d.name) || title, ...word('short', d.short), form: str(d.form) || form || FALLBACK, ...(d.up === true ? { up: true } : {}), ...(d.signs === false ? { signs: false as const } : {}), columns: axis(d.columns), rows: axis(d.rows),
    items: list(d.items).map((x, i): SchemeItem => ({
      id: str(x.id) || `i${i + 1}`, place: str(x.place), text: str(x.text) || str(x.label), ...word('role', x.role), ...word('joint', x.joint), ...word('source', x.source),
      ...(x.quoted === true ? { quoted: true } : {}), ...(typeof x.at === 'number' || (Array.isArray(x.at) && x.at.length === 2 && x.at.every((n) => typeof n === 'number')) ? { at: x.at as number | [number, number] } : {}),
      ...(typeof x.level === 'number' ? { level: x.level } : {}), ...(x.weight === 'main' ? { weight: 'main' as const } : {}), ...(deep === 0 && isObject(x.child) ? { ...(x.flat === true ? { flat: true } : {}), child: schemeOf(x.child, '', '', 1) } : {})
    })),
    links: list(d.links).map((l, i) => ({ id: str(l.id) || `l${i + 1}`, from: str(l.from), to: str(l.to), kind: str(l.kind) || 'belongs', ...word('label', l.label) }))
  };
}

/** The scheme in words, line by line: for a search, for paper without a drawing, for an AI. */
export function schemePlain(s: Scheme, relation: (kind: string) => string, deep = 0): string[] {
  const pad = '  '.repeat(deep);
  const name = (end: string): string => { const { name: id, of } = splitPlace(end); const x = s.items.find((i) => i.id === id); return (of === '' ? x?.text : x?.child?.items.find((i) => i.id === of)?.text) || x?.text || end; };
  const axisName = (list: readonly Axis[], id: string): string | undefined => list.find((a) => a.id === id)?.name;
  return [
    ...(deep === 0 && s.name !== '' ? [s.name] : []), ...(s.short !== undefined && s.short !== '' ? [`${pad}${s.short}`] : []),
    ...s.items.flatMap((x) => {
      const { name: row, of } = splitPlace(x.place);
      const cell = [axisName(s.rows, row), axisName(s.columns, of)].filter((v) => v !== undefined && v !== '').join(', ');
      return [`${pad}- ${cell === '' ? '' : `${cell}: `}${x.joint === undefined ? '' : `${x.joint} `}${x.text}${x.source === undefined ? '' : ` (${x.source})`}`, ...(x.child === undefined ? [] : schemePlain(x.child, relation, deep + 1))];
    }),
    ...s.links.map((l) => `${pad}${name(l.from)} — ${l.label ?? relation(RELATION.has(l.kind) ? l.kind : 'belongs')} — ${name(l.to)}`)
  ];
}
