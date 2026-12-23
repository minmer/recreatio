/**
 * 2026-12-21 (B2) — A COPY OF A KIT BESIDE THE APP'S KIT IT WAS MADE FROM (`"basedOn": { "kit", "version" }`): what differs, per kind
 * of part and key — its values (`props`), states, readouts, the other parts of the kind — and the kit's sources. Only the two as they
 * are now are compared (an older version of the app's kit is not kept): what only the app has, what both have but differently, what
 * only the copy has. Nothing is ever taken over by itself. Pure.
 */

import { isObject } from '../../../core/jsonKit';
import { original, versionText } from '../bench/originals';
import { inWords } from './kits';

type Raw = Record<string, unknown>;

export type KitArea = 'kind' | 'props' | 'states' | 'readouts' | 'sources' | 'kit';
/** `app`: only the app's kit has it · `both`: both, but not the same · `copy`: only the copy has it. */
export type KitSide = 'app' | 'both' | 'copy';

export interface KitChange {
  /** The kind of part (its name; '' for the kit itself). */
  readonly kind: string;
  readonly area: KitArea;
  /** What it is, in words (a value's name, a state's name, a readout's label, a source's "what"). */
  readonly key: string;
  readonly side: KitSide;
}

const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) as Raw[] : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const words = (v: unknown): string => { const w = inWords(v); return typeof w === 'string' ? w.trim() : ''; };
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Two lists of things with a key: what only one has, what both have differently. */
function compare(kind: string, area: KitArea, app: readonly Raw[], copy: readonly Raw[], keyOf: (x: Raw) => string, nameOf: (x: Raw) => string, out: KitChange[]): void {
  const mine = new Map(copy.map((x) => [keyOf(x), x] as const));
  const theirs = new Map(app.map((x) => [keyOf(x), x] as const));
  for (const [k, x] of theirs) {
    if (k === '') continue;
    const y = mine.get(k);
    if (y === undefined) out.push({ kind, area, key: nameOf(x) || k, side: 'app' });
    else if (!same(x, y)) out.push({ kind, area, key: nameOf(x) || k, side: 'both' });
  }
  for (const [k, y] of mine) if (k !== '' && !theirs.has(k)) out.push({ kind, area, key: nameOf(y) || k, side: 'copy' });
}

/**
 * 2026-12-22 (KITS) — THE BENCH PARTS OF A KIT (`"kits": [ … ]` inside a document: tools, marks, toolbox categories, checks, statements,
 * and the document's defaults, series and trials), each by its id, as changes of the kit itself (`area: 'kit'`, key "<kind>: <id>").
 */
function benchDiff(copy: Raw, app: Raw, out: KitChange[]): void {
  const partsOf = (d: Raw): Map<string, Raw[]> => {
    const m = new Map<string, Raw[]>();
    for (const p of [d, ...list(d.kits)]) { const kind = text(p.kind); if (kind === '' || kind === 'text') continue; m.set(kind, [...(m.get(kind) ?? []), p]); }
    return m;
  };
  const LISTS: Readonly<Record<string, string>> = { tools: 'tools', marks: 'marks', toolbox: 'categories', checks: 'checks', program: 'statements' };
  const mine = partsOf(copy);
  const theirs = partsOf(app);
  for (const kind of new Set([...mine.keys(), ...theirs.keys()])) {
    const key = LISTS[kind];
    if (key === undefined) {
      if (!same(mine.get(kind), theirs.get(kind))) out.push({ kind: '', area: 'kit', key: kind, side: !mine.has(kind) ? 'app' : !theirs.has(kind) ? 'copy' : 'both' });
      continue;
    }
    const entries = (parts: Raw[] | undefined) => (parts ?? []).flatMap((p) => list(p[key]));
    compare('', 'kit', entries(theirs.get(kind)), entries(mine.get(kind)), (x) => text(x.id) || text(x.name), (x) => `${kind}: ${text(x.id) || text(x.name)}`, out);
  }
  for (const k of ['defaults', 'series', 'trials', 'fallback']) {
    if (!same(app[k], copy[k])) out.push({ kind: '', area: 'kit', key: k, side: app[k] === undefined ? 'copy' : copy[k] === undefined ? 'app' : 'both' });
  }
}

/** What differs between a copy and the app's kit. */
export function kitDiff(copy: Raw, app: Raw): KitChange[] {
  const out: KitChange[] = [];
  const kindsOf = (k: Raw) => new Map(list(k.kinds).map((x) => [text(x.name), x] as const));
  const mine = kindsOf(copy);
  const theirs = kindsOf(app);
  const label = (x: Raw) => words(x.label) || text(x.name);
  for (const [name, a] of theirs) {
    if (name === '') continue;
    const c = mine.get(name);
    if (c === undefined) { out.push({ kind: name, area: 'kind', key: label(a), side: 'app' }); continue; }
    compare(name, 'props', list(a.props), list(c.props), (x) => text(x.name), (x) => words(x.label) || text(x.name), out);
    compare(name, 'states', list(a.states), list(c.states), (x) => text(x.name), (x) => words(x.label) || text(x.name), out);
    /* a readout is what it computes ("C*uc"), under whatever label */
    compare(name, 'readouts', list(a.readouts), list(c.readouts), (x) => text(x.value) || JSON.stringify(x.label ?? ''), (x) => words(x.label) || text(x.value), out);
    const rest = new Set([...Object.keys(a), ...Object.keys(c)].filter((k) => !['name', 'props', 'states', 'readouts'].includes(k)));
    for (const k of rest) if (!same(a[k], c[k])) out.push({ kind: name, area: 'kind', key: k, side: a[k] === undefined ? 'copy' : c[k] === undefined ? 'app' : 'both' });
  }
  for (const [name, c] of mine) if (name !== '' && !theirs.has(name)) out.push({ kind: name, area: 'kind', key: label(c), side: 'copy' });
  compare('', 'sources', list(app.sources), list(copy.sources), (x) => text(x.what), (x) => text(x.what), out);
  benchDiff(copy, app, out);
  for (const k of ['domains', 'constants', 'curves', 'functions', 'units', 'labels', 'look', 'time', 'parts']) {
    if (!same(app[k], copy[k])) out.push({ kind: '', area: 'kit', key: k, side: app[k] === undefined ? 'copy' : copy[k] === undefined ? 'app' : 'both' });
  }
  return out;
}

/** The lineage of a kit: the app's kit it was copied from, the version then and now. `null`: not a copy of a kit of the app. */
export function kitLineage(copy: Raw): { readonly kit: string; readonly was: string; readonly now: string; readonly app: Raw; readonly changed: boolean } | null {
  const based = isObject(copy.basedOn) ? copy.basedOn as Raw : null;
  const name = based === null ? '' : text(based.kit);
  /* 2026-12-22 (KITS) — the app's originals: the scene kits and the bench kits (`bench/originals.ts`). */
  const app = name === '' ? null : original(name);
  if (app === null) return null;
  const was = versionText(based!.version);
  const now = versionText(app.version);
  return { kit: name, was, now, app, changed: was !== now };
}
