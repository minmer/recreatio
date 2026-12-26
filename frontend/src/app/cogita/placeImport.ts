/**
 * 2026-12-26 — THE PLACES IN THE TEXTS OF A KNOWLEDGE BASE, for its import (`json.ts`) and its checks (`worldChecks.ts`): slides,
 * explanations, steps of a flow, the spoken text of an episode. `[[Kock|map:@name]]` names an entry with coordinates (a field "geo"):
 * a name of this document only becomes the id of its entry (a lasting name, with "/", stays as it is written — and is exported so).
 */

import { t } from '../core/i18n';
import { mapPlaceKeys, pointOf } from '../library/placeLink';
import { placeKeys } from '../library/libraryMarkup';
import { placeWarnings, textsWithPlaces } from '../library/placeCheck';
import type { CogitaLibrary } from './store';

type Data = Readonly<Record<string, unknown>>;

interface Planned {
  readonly entities: readonly { readonly id: string; readonly data: Data; readonly marks?: Data }[];
  readonly docs: readonly { readonly id: string; readonly kind: string; readonly data: Data }[];
}

/** The same value with every `map:@name` put through `name` (the value itself, when nothing changes). */
export function withPlaceNames<T>(value: T, name: (key: string) => string): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return mapPlaceKeys(v, name);
    if (typeof v !== 'object' || v === null) return v;
    if (Array.isArray(v)) { const next = v.map(walk); return next.some((x, i) => x !== v[i]) ? next : v; }
    let changed = false;
    const next = Object.fromEntries(Object.entries(v).map(([k, x]) => { const y = walk(x); if (y !== x) changed = true; return [k, y]; }));
    return changed ? next : v;
  };
  return walk(value) as T;
}

const LIMIT = 12;
const NAMES = ['prompt', 'title', 'tytul', 'titel', 'name', 'nazwa'] as const;

export function placeImportWarnings(lib: CogitaLibrary, plan: Planned): string[] {
  const ids = new Map(plan.entities.map((e) => [e.id, e] as const));
  let names: Map<string, Data> | null = null;
  /* Only asked for a name with "/": the entries of the plan by their lasting names. */
  const named = (key: string): Data | undefined => {
    names ??= new Map(plan.entities.flatMap((e) => { const r = e.marks?._ref ?? e.data._ref; return typeof r === 'string' ? [[r.toLowerCase(), e.data] as const] : []; }));
    return names.get(key.toLowerCase());
  };
  const dataOf = (key: string): Data | undefined => ids.get(key)?.data ?? named(key) ?? lib.markupLook.get(key)?.data ?? lib.markupLook.byKey(key)?.data;
  const out: string[] = [];
  const look = (owner: string, data: Data) => {
    for (const { text, step } of textsWithPlaces(data)) {
      const name = step === null ? t('visuals.place.warn.in', { name: owner }) : t('visuals.place.warn.inStep', { name: owner, step });
      for (const w of placeWarnings(text)) out.push(`${name} ${w}`);
      for (const key of placeKeys(text)) {
        const found = dataOf(key);
        if (found === undefined) out.push(`${name} ${t('visuals.place.warn.unknown', { target: `@${key}` })}`);
        else if (pointOf(found) === null) out.push(`${name} ${t('visuals.place.warn.noPoint', { target: `@${key}` })}`);
      }
    }
  };
  const nameOf = (id: string, data: Data): string => {
    const said = NAMES.map((k) => data[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
    const s = (said ?? id).trim();
    return s.length > 60 ? `${s.slice(0, 59)}…` : s;
  };
  for (const e of plan.entities) look(nameOf(e.id, e.data), e.data);
  for (const d of plan.docs) look(nameOf(d.id, d.data), d.data);
  const said = [...new Set(out)];
  return said.length <= LIMIT ? said : [...said.slice(0, LIMIT), t('visuals.place.warn.more', { count: said.length - LIMIT })];
}
