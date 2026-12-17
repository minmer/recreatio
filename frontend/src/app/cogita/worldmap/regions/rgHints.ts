/**
 * 2026-12-17 — OPTIONAL HINTS FOR THE REGIONS VIEW (`settings.mapHints`, one key in the base's settings). Pure.
 *
 * Purely additive: a world without them renders in both views; the classic map never reads them. Imported like every other
 * settings key ("@name" references are resolved by the import), exported again by `get_knowledge_setup`.
 * <code>
 *   "mapHints": {
 *     "regions": [ { "name": "Budowa atomu", "towers": ["@atom", "@elektron"], "areas": ["@dzial-atom"] } ],
 *     "short":   [ { "of": "@wlasciwosci-substancji", "name": "Właściwości" } ],
 *     "at":      [ { "of": "@arkusz-ph", "tower": "@kwasy" } ]
 *   }
 * </code>
 *   regions  an explicit region per tower ("towers") and/or per area ("areas": a block entry — all its parts, also of nested
 *            blocks); the order of the list is the order hint (earlier = closer to Start when prerequisites do not decide)
 *   short    a short map name per tower (wins over the derived one, `rgShort.ts`)
 *   at       where a worksheet ("lab") or an episode stands on the map: at this tower (default: the first tower it links)
 */

export const HINT_KEYS = ['regions', 'short', 'at'] as const;
const REGION_KEYS = ['name', 'towers', 'areas'];
const SHORT_KEYS = ['of', 'name'];
const AT_KEYS = ['of', 'tower'];

export interface RegionHint {
  readonly name: string;
  readonly towers: readonly string[];
  readonly areas: readonly string[];
}

export interface MapHints {
  readonly regions: readonly RegionHint[];
  readonly short: ReadonlyMap<string, string>;
  readonly at: ReadonlyMap<string, string>;
}

export const NO_HINTS: MapHints = { regions: [], short: new Map(), at: new Map() };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter((x) => x !== '') : str(v) === '' ? [] : [str(v)]);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);

/** Reads `settings.mapHints` (anything else: no hints). Limits: 60 regions, names 60 characters. */
export function readMapHints(raw: unknown): MapHints {
  if (!isObject(raw)) return NO_HINTS;
  const regions = list(raw.regions).slice(0, 60).map((o, i): RegionHint => ({ name: str(o.name).slice(0, 60) || `#${i + 1}`, towers: strs(o.towers), areas: strs(o.areas) }))
    .filter((r) => r.towers.length > 0 || r.areas.length > 0);
  const short = new Map<string, string>();
  for (const o of list(raw.short)) { const of = str(o.of), name = str(o.name); if (of !== '' && name !== '' && !short.has(of)) short.set(of, name.slice(0, 40)); }
  const at = new Map<string, string>();
  for (const o of list(raw.at)) { const of = str(o.of), tower = str(o.tower); if (of !== '' && tower !== '' && !at.has(of)) at.set(of, tower); }
  return { regions, short, at };
}

/** What the import says about `mapHints` (unknown keys, empty entries) — the caller translates (`cogitaData.import.mapHints.*`). */
export type HintProblem =
  | { readonly kind: 'notObject' }
  | { readonly kind: 'unknownKey'; readonly key: string; readonly where: string };

export function mapHintsProblems(raw: unknown): HintProblem[] {
  if (raw === undefined) return [];
  if (!isObject(raw)) return [{ kind: 'notObject' }];
  const out: HintProblem[] = [];
  for (const k of Object.keys(raw)) if (!(HINT_KEYS as readonly string[]).includes(k)) out.push({ kind: 'unknownKey', key: k, where: 'mapHints' });
  const each = (name: string, keys: readonly string[]) => list(raw[name]).forEach((o, i) => { for (const k of Object.keys(o)) if (!keys.includes(k)) out.push({ kind: 'unknownKey', key: k, where: `mapHints.${name}[${i}]` }); });
  each('regions', REGION_KEYS);
  each('short', SHORT_KEYS);
  each('at', AT_KEYS);
  return out;
}
