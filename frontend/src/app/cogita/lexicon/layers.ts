/**
 * LEXICON — LAYERS (2026-12-29, order section 5; ORBIS-DECISIONS D6). A Lexicon that names another one among its sources lies on it, that one
 * on the next, to any depth `sources.ts` follows. What an upper layer has to say about an entry beneath is an entry of its own, of the
 * ready-made kind `lexicon/addition` ("of" names the entry). So nothing beneath ever changes, whoever opens the base never loads what lies
 * above, and every older reader, copy and export sees ordinary entries.
 *
 * `layeredOf` gives an entry with everything the layers say about it, the base first. `lexiconProblems` names what does not fit any more;
 * nothing is ever thrown away for it. Pure: `CogitaLibrary` is a `LayerLib`.
 */

import type { Entity } from '../schema';
import { isLongDefinition, lexiconKindIn, SOURCE_ROLES, type KindsOf, type SourceRole } from './scheme';
import { languagesOf } from './languages';

export interface LayerOrigin { readonly libraryId: string; readonly name: string; readonly own: boolean }
export interface LayerLib extends KindsOf {
  entities(): readonly Entity[];
  entity(id: string): Entity | undefined;
  /** Follows an entry that was joined with another one. */
  entry(id: string): { readonly id: string; readonly data: Readonly<Record<string, unknown>>; readonly updatedAt?: string } | undefined;
  origin(id: string): LayerOrigin | undefined;
  /** The sources, the nearest first (`sources.ts`). */
  sourceList(): readonly { readonly store: { readonly libraryId: string } }[];
}

/** One source of a thought (or an addition to it): an entry of the Bibliotheca with its place. */
export interface ThoughtSource { readonly role: SourceRole; readonly target: string; readonly place: string; readonly from: LayerOrigin; readonly by: string }
export interface Addition { readonly entity: Entity; readonly of: string; readonly from: LayerOrigin }
export interface Layered { readonly entity: Entity; readonly additions: readonly Addition[]; readonly sources: readonly ThoughtSource[]; readonly names: readonly string[] }

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
/** A reference as fields hold it: the id, or `{ value, locator }`. */
export function refIn(v: unknown): { readonly target: string; readonly place: string } | null {
  if (typeof v === 'string') return v.trim() === '' ? null : { target: v.trim(), place: '' };
  if (typeof v !== 'object' || v === null) return null;
  const o = v as { value?: unknown; locator?: unknown };
  return str(o.value) === '' ? null : { target: str(o.value), place: str(o.locator) };
}

/** The sources an entry names itself, in the order of the roles. */
export const sourcesOf = (entity: Pick<Entity, 'data'>): { readonly role: SourceRole; readonly target: string; readonly place: string }[] =>
  SOURCE_ROLES.flatMap((role) => list(entity.data[role]).flatMap((v) => { const r = refIn(v); return r === null ? [] : [{ role, ...r }]; }));

const UNKNOWN: LayerOrigin = { libraryId: '', name: '', own: false };
const originOf = (lib: LayerLib, id: string): LayerOrigin => lib.origin(id) ?? UNKNOWN;
/** Where a reference leads today: the entry itself, or the one it was joined with. */
const nowOf = (lib: LayerLib, id: string): string => { if (lib.entity(id) !== undefined) return id; const to = lib.entry(id)?.id; return to !== undefined && lib.entity(to) !== undefined ? to : id; };

/** The lowest layer first, this Lexicon last. */
function depthIn(lib: LayerLib): (libraryId: string) => number {
  const near = lib.sourceList().map((s) => s.store.libraryId);
  return (id) => { const at = near.indexOf(id); return at < 0 ? near.length : near.length - 1 - at; };
}

export function additionsOf(lib: LayerLib): Addition[] {
  const depth = depthIn(lib);
  return lib.entities()
    .filter((e) => lexiconKindIn(lib, e.kinds) === 'addition')
    .map((entity) => ({ entity, of: nowOf(lib, refIn(list(entity.data.of)[0])?.target ?? ''), from: originOf(lib, entity.id) }))
    .sort((a, b) => depth(a.from.libraryId) - depth(b.from.libraryId) || (a.entity.id < b.entity.id ? -1 : 1));
}

/** An entry with all its layers. Additions to additions belong to what the first one belongs to. */
export function layeredOf(lib: LayerLib, id: string, all: readonly Addition[] = additionsOf(lib)): Layered | null {
  const entity = lib.entity(id);
  if (entity === undefined) return null;
  const mine: Addition[] = [];
  const targets = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const a of all) if (!targets.has(a.entity.id) && targets.has(a.of)) { targets.add(a.entity.id); mine.push(a); grew = true; }
  }
  const additions = all.filter((a) => mine.includes(a));
  /* A kind somebody made may have a field "supports" of its own: that is no source of a thought. */
  const sources = [entity, ...additions.map((a) => a.entity)].filter((e) => lexiconKindIn(lib, e.kinds) !== null).flatMap((e) => sourcesOf(e).map((s): ThoughtSource => ({ ...s, from: originOf(lib, e.id), by: e.id })));
  const names = [...new Set([...(lexiconKindIn(lib, entity.kinds) === null ? [] : list(entity.data.forms)), ...additions.flatMap((a) => list(a.entity.data.forms))].map(str).filter((n) => n !== ''))];
  return { entity, additions, sources, names };
}

/* -- What does not fit any more ---------------------------------------------------------------------------------------- */

export interface LexiconProblem {
  readonly code: 'missing-entry' | 'missing-source' | 'base-missing' | 'base-changed' | 'long-definition';
  /** The entry of this Lexicon it is about; empty for `base-missing`. */
  readonly at: string;
  /** What is gone, or what has changed. */
  readonly target?: string;
  /** The Lexicon beneath, by name. */
  readonly of?: string;
  readonly length?: number;
}

/** When somebody last looked at an addition beside its entry: its own saving, or „It still fits" (`_checked`). */
const lookedAt = (lib: LayerLib, addition: Addition): string => {
  const entry = lib.entry(addition.entity.id);
  const checked = entry?.data._checked;
  const at = typeof checked === 'object' && checked !== null ? str((checked as Record<string, unknown>)[addition.of]) : '';
  return [entry?.updatedAt ?? '', at].sort()[1]!;
};

/**
 * What the author of THIS Lexicon should look at. `missing`: the sources that could not be opened; while one is missing, an entry or a source
 * that is not found may lie there, so it is not called gone.
 */
export function lexiconProblems(lib: LayerLib, missing: readonly { readonly id: string; readonly name: string }[] = [], base = 'en'): LexiconProblem[] {
  const out: LexiconProblem[] = missing.map((m) => ({ code: 'base-missing', at: '', of: m.name, target: m.id }));
  const sure = missing.length === 0;
  for (const a of additionsOf(lib)) {
    if (!a.from.own) continue;
    const beneath = lib.entity(a.of);
    if (beneath === undefined) { if (sure) out.push({ code: 'missing-entry', at: a.entity.id, target: a.of }); continue; }
    const from = originOf(lib, a.of);
    const changed = lib.entry(a.of)?.updatedAt ?? '';
    if (!from.own && changed !== '' && changed > lookedAt(lib, a)) out.push({ code: 'base-changed', at: a.entity.id, target: a.of, of: from.name });
  }
  for (const e of lib.entities()) {
    const kind = lexiconKindIn(lib, e.kinds);
    if (kind === null || !originOf(lib, e.id).own) continue;
    if (sure) for (const s of sourcesOf(e)) if (lib.entity(nowOf(lib, s.target)) === undefined) out.push({ code: 'missing-source', at: e.id, target: s.target });
    const long = [...languagesOf(e.data, 'definition', base).values()].filter(isLongDefinition).sort((a, b) => b.length - a.length)[0];
    if (long !== undefined) out.push({ code: 'long-definition', at: e.id, length: long.trim().length });
  }
  return out;
}
