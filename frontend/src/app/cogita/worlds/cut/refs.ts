/**
 * 2026-12-26 — EVERY REFERENCE IN THE DATA OF AN ENTRY (documentation/COGITA-WORLDS.md, 4d): cutting and joining worlds must find each place
 * where an entry names another one, whatever its kind — fields, steps of a path, scenes, conditions, hints of the map, text with links.
 *
 * <code>
 *   value     the whole string is an id, "@name" or "@@world:@name"                  { about: ['0190…'] }
 *   markup    a link in a text: [[words|0190…]], [[words|@name]], [[words|map:@name]], [[words|@@world:@name]]
 *   part      an id with something before or after it: 'tower:0190…', '0190…:reverse'
 * </code>
 * Free text (`FREE_TEXT`) holds only links; marks of the app (keys with "_") hold none. What JSON lies in a string is read, too. Pure.
 */

import { isObject } from '../../../core/jsonKit';
import type { DocKind } from '../../kinds';
import type { CogitaLibrary } from '../../store';

export interface RefAt {
  readonly token: string;
  readonly form: 'value' | 'markup' | 'part';
  /** The top-level key of the data. */
  readonly field: string;
  /** The nearest named key (never the "value" of an envelope). */
  readonly key: string;
  readonly path: readonly (string | number)[];
}
/** `undefined`: it stays · a text: that instead · `null`: it goes (out of a list, or with its key). */
export type RefTo = string | null | undefined;

/** Where a "@a/b" is a word, not a name (`json.ts` FREE_TEXT). */
const FREE_TEXT: ReadonlySet<string> = new Set(['name', 'query', 'says', 'note', 'label', 'text', 'title', 'summary', 'description', 'prompt', 'direction', 'hint', 'promise', 'why', 'poll', 'alt', 'syncFile']);
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const UUIDS = new RegExp(UUID, 'gi');
const IS_ID = new RegExp(`^${UUID}$`, 'i');
const PART = new RegExp(`^((?:[a-z~]+:)*)(${UUID})((?:[:#|].*)?)$`, 'i');
const NAME = /^@{1,2}[^@\s][^\s]{0,240}$/;
const LINK = /\[\[([^\]|]*)\|([^\]\s]+)\]\]/g;
const DEEP = 40;

export const isId = (v: unknown): v is string => typeof v === 'string' && IS_ID.test(v);
const GONE = Symbol('gone');

/** The same data with every reference asked for; the same object when nothing changed. */
export function mapRefs<T>(data: T, to: (r: RefAt) => RefTo): T {
  const text = (v: string, path: readonly (string | number)[], field: string, key: string): string | typeof GONE => {
    const ask = (token: string, form: RefAt['form']) => to({ token, form, field, key, path });
    if (IS_ID.test(v)) { const n = ask(v, 'value'); return n === undefined ? v : n === null ? GONE : n; }
    if (!FREE_TEXT.has(key) && NAME.test(v)) { const n = ask(v, 'value'); return n === undefined ? v : n === null ? GONE : n; }
    if (v.length < 6) return v;
    if (v.includes('[[')) {
      return v.replace(LINK, (all, words: string, target: string) => {
        const map = target.startsWith('map:') ? 'map:' : '';
        const n = ask(target.slice(map.length), 'markup');
        return n === undefined ? all : n === null ? words : `[[${words}|${map}${n}]]`;
      });
    }
    const part = PART.exec(v);
    if (part !== null) { const n = ask(part[2]!, 'part'); return n === undefined || n === null ? v : `${part[1]}${n}${part[3]}`; }
    if ((v[0] === '{' || v[0] === '[') && (v.includes('"@') || v.search(UUIDS) >= 0)) {
      try {
        const inside = JSON.parse(v) as unknown;
        const n = walk(inside, path, field, key);
        return n === inside ? v : n === GONE ? GONE : JSON.stringify(n);
      } catch { return v; }
    }
    return v;
  };
  const walk = (v: unknown, path: readonly (string | number)[], field: string, key: string): unknown => {
    if (path.length > DEEP) return v;
    if (typeof v === 'string') return text(v, path, field, key);
    if (Array.isArray(v)) {
      let changed = false;
      const out: unknown[] = [];
      v.forEach((x, i) => { const n = walk(x, [...path, i], field, key); if (n !== x) changed = true; if (n !== GONE) out.push(n); });
      return changed ? out : v;
    }
    if (!isObject(v)) return v;
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (k.startsWith('_')) { out[k] = x; continue; }
      const n = walk(x, [...path, k], path.length === 0 ? k : field, k === 'value' && path.length > 0 ? key : k);
      if (n === x) { out[k] = x; continue; }
      changed = true;
      if (n !== GONE) out[k] = n;
      /* An envelope ({ value, state, … }) without its value is nothing. */
      else if (k === 'value') return GONE;
    }
    return changed ? out : v;
  };
  const out = walk(data, [], '', '');
  return (out === GONE ? data : out) as T;
}

/** Only looked at. */
export function eachRef(data: unknown, see: (r: RefAt) => void): void {
  mapRefs(data, (r) => { see(r); return undefined; });
}

/** Every id anywhere in the data, also where no rule knows it (marks of the app left out) — to name what was not understood. */
export function idsAnywhere(data: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof data === 'string') { for (const m of data.matchAll(UUIDS)) out.add(m[0]); return out; }
  if (Array.isArray(data)) { for (const x of data) idsAnywhere(x, out); return out; }
  if (isObject(data)) for (const [k, x] of Object.entries(data)) { if (k.startsWith('_')) continue; for (const m of k.matchAll(UUIDS)) out.add(m[0]); idsAnywhere(x, out); }
  return out;
}

/** Ids replaced wherever they stand — also in the middle of a key ("template:entity", "~placed.<tower>"). */
export const swapIds = (text: string, to: (id: string) => string | undefined): string =>
  (text.length < 36 ? text : text.replace(UUIDS, (id) => to(id) ?? id));

/** Which sort of document a "@name" under this key means (`json.ts` PREFER); an entry of knowledge otherwise. */
const WANTS: Readonly<Record<string, DocKind>> = {
  board: 'board', collection: 'collection', collections: 'collection', view: 'view', views: 'view', revision: 'revision', flow: 'flow', template: 'template', templates: 'template',
  look: 'look', rules: 'rules', form: 'addform', addform: 'addform', next: 'revision', reward: 'reward', rewards: 'reward', graphic: 'graphic', drawing: 'graphic',
  kits: 'kit', kit: 'kit', media: 'media', episode: 'episode', worksheet: 'worksheet', audio: 'media', music: 'media', video: 'media', image: 'media'
};

/** The own entry of this base a token means — an id (also of an entry merged into it), "@name", a key of a text link. */
export function ownIdOf(lib: CogitaLibrary): (token: string, key?: string) => string | undefined {
  const named = new Map<string, string | undefined>();
  return (token, key = '') => {
    if (IS_ID.test(token)) {
      if (lib.store.own(token) !== undefined) return token;
      const kept = lib.store.get(token);
      return kept !== undefined && kept.libraryId === lib.libraryId ? kept.id : undefined;
    }
    if (token.startsWith('@@')) return undefined;
    if (!token.startsWith('@')) return lib.store.ownByKey(token)?.id;
    const want = WANTS[key];
    const memo = `${want ?? ''}|${token}`;
    if (named.has(memo)) return named.get(memo);
    const id = (want === undefined ? undefined : lib.byImportRef(token, want))?.id ?? lib.byImportRef(token, 'entity')?.id ?? lib.byImportRef(token)?.id;
    named.set(memo, id);
    return id;
  };
}
