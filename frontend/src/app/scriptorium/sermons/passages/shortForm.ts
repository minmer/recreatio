/**
 * SHORT WRITING IN A FILE (2026-12-27): `"links": ["@tab/x#l1"]`, `"on": ["@tab/x#item"]`, `"boards": ["@tab/x"]`, `"issues": ["@zag/x"]` —
 * put into the full form before an import is planned (a reference is followed only where it is a whole value). In a text, a delivery, and the
 * items of an addition.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const cut = (s: string): readonly [string, string] => { const i = s.indexOf('#'); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]; };

const full = (list: unknown, one: (text: string, i: number) => Obj): unknown => (Array.isArray(list) && list.some((x) => typeof x === 'string') ? list.map((x, i) => (typeof x === 'string' ? one(x, i) : x)) : list);
const pointing = (key: 'item' | 'link') => (text: string): Obj => { const [board, what] = cut(text); return { board, ...(what === '' ? {} : { [key]: what }) }; };

function lists(d: Obj): Obj {
  const out: Obj = { ...d };
  if (Array.isArray(d.passages)) {
    out.passages = d.passages.map((p) => {
      if (!isObj(p) || (p.on === undefined && p.links === undefined && p.issues === undefined && p.hide === undefined && p.back === undefined)) return p;
      const next: Obj = { ...p };
      for (const k of ['on', 'hide', 'back']) if (p[k] !== undefined) next[k] = full(p[k], pointing('item'));
      if (p.links !== undefined) next.links = full(p.links, pointing('link'));
      if (p.issues !== undefined) next.issues = full(p.issues, (issue) => ({ issue, role: 'core' }));
      return next;
    });
  }
  if (d.boards !== undefined) out.boards = full(d.boards, (board, i) => ({ board, role: i === 0 ? 'main' : 'side' }));
  if (d.issues !== undefined) out.issues = full(d.issues, (issue, i) => ({ issue, role: i === 0 ? 'main' : 'side' }));
  return out;
}

/** One raw entry of a file with everything written in full; anything else comes back as it is. */
export function inFull(raw: unknown): unknown {
  if (!isObj(raw) || !isObj(raw.data)) return raw;
  if (raw.kind === 'text' || raw.kind === 'delivery') return { ...raw, data: lists(raw.data) };
  if (raw.kind === 'addition' && isObj(raw.data.items)) return { ...raw, data: { ...raw.data, items: lists(raw.data.items) } };
  return raw;
}
