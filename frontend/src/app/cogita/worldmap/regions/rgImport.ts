/**
 * 2026-12-18 — „SPRAWDZENIE WIDOKU" IN THE IMPORT (`json.ts` `planImport`): the checks of `rgChecks.ts` on the base as it will be
 * after the import — its entries and documents over what the base already has. No map is built here: a tower is any entry that is
 * not a question, its prerequisites come from the fields with "prerequisite", the towers of an area from the fields with "part".
 * Runs only when the base has `settings.mapHints` (after the import); reports everything when this import brings `mapHints`,
 * otherwise only what the import touches.
 */

import { readClassSession, readEpisode } from '../../layers/layers';
import { fieldDependencies } from '../../prerequisites';
import { fieldsOf, labelOf, valuesOf, type Entity, type KindDef, type Lookup } from '../../schema';
import { readWorkspace } from '../../workspace/workspace';
import { readPath } from '../wmPaths';
import { viewChecks } from './rgChecks';
import { readMapHints } from './rgHints';
import { episodeIn, labIn, lessonIn, pathIn, type LabIn } from './rgLayers';

interface Planned {
  readonly kinds: readonly { readonly id: string; readonly def: KindDef }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Record<string, unknown>; readonly marks?: Record<string, unknown> }[];
  readonly docs: readonly { readonly id: string; readonly kind: string; readonly data: Record<string, unknown> }[];
}

interface BaseLike {
  kind(id: string): KindDef | undefined;
  entity(id: string): Entity | undefined;
  entities(): readonly Entity[];
  docs(kind: never): readonly { readonly id: string; readonly data: Record<string, unknown> }[];
  settingsEntry(): { readonly data: Record<string, unknown> } | undefined;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function mapViewImportWarnings(lib: BaseLike, plan: Planned): string[] {
  const plannedSettings = plan.docs.find((d) => d.kind === 'settings');
  const brings = plannedSettings !== undefined && plannedSettings.data.mapHints !== undefined;
  const raw = brings ? plannedSettings!.data.mapHints : lib.settingsEntry()?.data.mapHints;
  if (!isObject(raw)) return [];

  const kindDefs = new Map(plan.kinds.map((k) => [k.id, k.def] as const));
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: [...e.kinds], data: e.data } as Entity]));
  const look: Lookup = { kind: (id) => kindDefs.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const all = [...planned.values(), ...lib.entities().filter((e) => !planned.has(e.id))];
  const byId = new Map(all.map((e) => [e.id, e] as const));
  const isTower = (id: string): boolean => { const e = byId.get(id); return e !== undefined && !e.kinds.includes('question'); };
  const needs = new Map<string, string[]>();
  for (const d of fieldDependencies(all, look)) needs.set(d.child, [...(needs.get(d.child) ?? []), d.parent]);
  /* Parts: "part": "up" names the whole, "part": "down" the part. */
  const parts = new Map<string, string[]>();
  for (const e of all) {
    for (const f of fieldsOf(e, look)) {
      if (f.part === undefined) continue;
      for (const v of valuesOf(e, f)) {
        if (typeof v.value !== 'string' || v.value === '') continue;
        const [whole, part] = f.part === 'up' ? [v.value, e.id] : [e.id, v.value];
        parts.set(whole, [...(parts.get(whole) ?? []), part]);
      }
    }
  }
  const areaTowers = (area: string): readonly string[] | undefined => {
    if (!parts.has(area)) return undefined;
    const out = new Set<string>();
    const stack = [area];
    while (stack.length > 0) for (const p of parts.get(stack.pop()!) ?? []) if (!out.has(p)) { out.add(p); stack.push(p); }
    return [...out];
  };
  const docsOf = (kind: string): { id: string; data: Record<string, unknown> }[] => {
    const mine = plan.docs.filter((d) => d.kind === kind);
    const ids = new Set(mine.map((d) => d.id));
    return [...mine.map((d) => ({ id: d.id, data: d.data })), ...lib.docs(kind as never).filter((d) => !ids.has(d.id))];
  };
  const tower = (ref: string): string | null => (isTower(ref) ? ref : null);
  const docName = new Map<string, string>();
  const named = (id: string, data: Record<string, unknown>) => { const r = typeof data._ref === 'string' ? data._ref : ''; docName.set(id, r === '' ? (typeof data.name === 'string' && data.name !== '' ? data.name : id) : `@${r}`); };
  const episodes = docsOf('episode').map((d) => { named(d.id, d.data); return episodeIn(readEpisode(d.id, d.data), tower); });
  const sheets = docsOf('worksheet').map((d) => { named(d.id, d.data); return readWorkspace(d.id, d.data); });
  const labs: LabIn[] = sheets.map((w) => labIn(w, tower));
  const paths = docsOf('qpath').map((d) => { named(d.id, d.data); return pathIn(readPath(d.id, d.data), tower); });
  /* A lesson item that plays an episode or a worksheet brings its towers (the view counts them the same way, `itemLinks`). */
  const episodeTowers = new Map(episodes.map((e) => [e.id, [...e.parts.flatMap((p) => p.towers), ...e.towers]] as const));
  const labTowers = new Map(labs.map((l) => [l.id, l.towers] as const));
  const lessons = docsOf('classsession').map((d) => {
    named(d.id, d.data);
    return lessonIn(readClassSession(d.id, d.data), tower, (it) => [
      ...it.links.towers, ...(it.kind === 'episode' ? episodeTowers.get(it.episode) ?? [] : []), ...(it.kind === 'worksheet' ? labTowers.get(it.worksheet) ?? [] : [])
    ]);
  });
  const label = (id: string): string => {
    const doc = docName.get(id);
    if (doc !== undefined) return doc;
    const e = byId.get(id);
    if (e === undefined) return id;
    const mark = plan.entities.find((x) => x.id === id)?.marks?._ref ?? e.data._ref;
    const r = typeof mark === 'string' ? mark : '';
    return r !== '' ? `@${r}` : labelOf(e, look) || id;
  };

  const found = viewChecks({ hints: readMapHints(raw), rawHints: raw, isTower, needs: (x) => needs.get(x) ?? [], areaTowers, label, episodes, labs, paths, lessons });
  if (brings) return found.map((w) => w.message);
  const touched = new Set([...plan.entities.map((e) => e.id), ...plan.docs.map((d) => d.id)]);
  return found.filter((w) => w.ids.some((id) => touched.has(id))).map((w) => w.message);
}
