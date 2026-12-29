/**
 * REFERENCES — HOW ORBIS NAMES AN ENTRY OF ANOTHER PART: `shelf:entry`, where the shelf is one of `WorldEntry.shelves` of the layer or of one
 * beneath it, and the entry is said by its id, its key, its lasting name (`physics/inertia`), or the last piece of a lasting name if only one
 * entry has it. Pure.
 */

export interface NamedEntry { readonly id: string; readonly kind: string; readonly key?: string; readonly data: Readonly<Record<string, unknown>> }
export interface ShelfRef { readonly shelf: string; readonly entry: string }

const REF = /^([a-z0-9-]+):(?!\/\/)(\S+)$/i;
export function readShelfRef(ref: string): ShelfRef | null {
  const m = REF.exec(ref.trim());
  return m === null ? null : { shelf: m[1]!.toLowerCase(), entry: m[2]!.replace(/^@/, '') };
}

/** The references in the words of a slide: `[[word|lex:term]]`, `![quote|bib:entry, place]`. */
const QUOTE = /!\[(?:[^|\]\n]*\|)?@?([a-z][\w-]*:(?!\/\/)[^\],|\s]+)(?:\s*,\s*([^\]\n]*))?\]/gi;
const TERM = /\[\[[^\]|\n]+\|@?(?!map:|@)([a-z][\w-]*:(?!\/\/)[^\],|\s]+)\]\]/gi;
export const refsInWords = (text: string): { readonly ref: string; readonly place: string; readonly quote: boolean }[] =>
  [...[...text.matchAll(TERM)].map((m) => ({ ref: m[1]!, place: '', quote: false })), ...[...text.matchAll(QUOTE)].map((m) => ({ ref: m[1]!, place: (m[2] ?? '').trim(), quote: true }))];

const text = (v: unknown): string[] => (typeof v === 'string' && v.trim() !== '' ? [v.trim().toLowerCase()] : []);
const lastingNames = (e: NamedEntry): string[] => [...text(e.data._ref), ...(Array.isArray(e.data._refs) ? e.data._refs.flatMap(text) : [])];
/** Everything an entry is called in full: id, key, earlier keys, lasting names. */
export const namesOf = (e: NamedEntry): string[] => [e.id.toLowerCase(), ...text(e.key), ...(Array.isArray(e.data._aliases) ? e.data._aliases.flatMap(text) : []), ...lastingNames(e)];

/**
 * Entries that were joined with another one: the name something may still use → the id of the one that stayed. A library notes it at the one
 * that stayed (`_merged`), Cogita beside it (kind `merge`: from → to, also the names of cards and issues), a base that waits for a yes in its
 * proposal.
 */
export function joinedIds(entries: Iterable<NamedEntry>): ReadonlyMap<string, string> {
  const to = new Map<string, string>();
  const ids = new Map<string, string>();
  const note = (from: unknown, id: unknown): void => { for (const f of text(from)) for (const n of text(id)) if (f !== n && !to.has(f)) to.set(f, n); };
  for (const e of entries) {
    ids.set(e.id.toLowerCase(), e.id);
    if (Array.isArray(e.data._merged)) for (const from of e.data._merged) note(from, e.id);
    if (e.kind === 'merge') { note(e.data.from, e.data.to); if (Array.isArray(e.data.names)) for (const n of e.data.names) note(n, e.data.to); }
    if (e.kind === 'proposal' && e.data.no === true) {
      note(e.data.of, e.data.to);
      if (typeof e.data.data === 'object' && e.data.data !== null) note((e.data.data as { _ref?: unknown })._ref, e.data.to);
    }
  }
  const out = new Map<string, string>();
  for (const from of to.keys()) {
    let at = from;
    for (const seen = new Set<string>(); to.has(at) && !seen.has(at);) { seen.add(at); at = to.get(at)!; }
    if (at !== from) out.set(from, ids.get(at) ?? at);
  }
  return out;
}

/** The names of some entries of one collection → which one each means, in the order `resolveCross` looks: entries, stories, views; own names before carried ones. */
export function namesIn(mine: readonly NamedEntry[], joined: ReadonlyMap<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  const add = (names: readonly string[], id: string): void => { for (const n of names) if (!out.has(n)) out.set(n, id); };
  const rank = (e: NamedEntry): number => (e.kind === 'flow' ? 1 : e.kind === 'view' ? 2 : e.kind === 'entity' ? 0 : 3);
  for (const e of mine) add([e.id.toLowerCase()], e.id);
  for (const n of [0, 1, 2, 3]) {
    const some = mine.filter((e) => rank(e) === n);
    for (const e of some) add(text(e.data._ref), e.id);
    for (const e of some) add(namesOf(e), e.id);
  }
  const ids = new Set(mine.map((e) => e.id.toLowerCase()));
  for (const [from, id] of joined) if (ids.has(id.toLowerCase())) add([from], id);
  return out;
}

/* -- Names in another base: "@@physics:@x/inertia" --------------------------------------------------------------------------------------- */

const CROSS = /^@@([a-z0-9][a-z0-9_-]{0,39}):(\S.*)$/i;
export function readCross(token: string): { readonly handle: string; readonly name: string } | null {
  const m = CROSS.exec(token.trim());
  return m === null ? null : { handle: m[1]!.toLowerCase(), name: m[2]!.trim().replace(/^@/, '').toLowerCase() };
}
const CROSS_LINK = /\[\[[^\]|]*\|(@@[a-z0-9][a-z0-9_-]{0,39}:[^\]\s]+)\]\]/gi;
/** Every name in another base anywhere in the data of an entry, wherever it stands; most entries have none. */
export function crossNamesIn(data: unknown): { readonly token: string; readonly field: string }[] {
  const out: { token: string; field: string }[] = [];
  const walk = (v: unknown, field: string, depth: number): void => {
    if (typeof v === 'string') {
      if (!v.includes('@@')) return;
      if (readCross(v) !== null) out.push({ token: v, field });
      for (const m of v.matchAll(CROSS_LINK)) out.push({ token: m[1]!, field });
    } else if (depth > 12 || typeof v !== 'object' || v === null) return;
    else if (Array.isArray(v)) for (const x of v) walk(x, field, depth + 1);
    else for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) walk(x, field === '' ? k : field, depth + 1);
  };
  walk(data, '', 0);
  return out;
}
/** What a base calls the others in its own settings: name → collections. A name means nothing without the base that uses it. */
export function worldsNamed(entries: Iterable<NamedEntry>, self: string): ReadonlyMap<string, ReadonlySet<string>> {
  const out = new Map<string, Set<string>>();
  const add = (handle: unknown, id: unknown): void => { for (const h of text(handle)) for (const i of text(id)) out.set(h, (out.get(h) ?? new Set()).add(i)); };
  for (const e of entries) if (e.kind === 'settings') {
    add(e.data.handle, self);
    if (Array.isArray(e.data.worlds)) for (const w of e.data.worlds as readonly { readonly id?: unknown; readonly handle?: unknown }[]) add(w?.handle, w?.id);
  }
  return out;
}

/** Finds entries of one collection by any of their names. */
export function nameBook(all: Iterable<NamedEntry>): (name: string) => string | undefined {
  const full = new Map<string, string>();
  const short = new Map<string, string | null>();
  const entries = [...all];
  for (const e of entries) {
    for (const n of namesOf(e)) if (!full.has(n)) full.set(n, e.id);
    for (const n of lastingNames(e)) { const last = n.slice(n.lastIndexOf('/') + 1); if (last !== n) short.set(last, short.has(last) && short.get(last) !== e.id ? null : e.id); }
  }
  for (const [from, id] of joinedIds(entries)) if (!full.has(from)) full.set(from, id);
  return (name) => { const n = name.replace(/^@/, '').toLowerCase(); return full.get(n) ?? short.get(n) ?? undefined; };
}
