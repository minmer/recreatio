/**
 * 2026-12-04 — WAS „MITGEWUSST" BEIM IMPORT SAGT (`implied.ts`; die Vorschau, `json.ts` `planImport`, und damit MCP `check_import`):
 * <code>
 *   settings.implied            kein Objekt, ein fremder Schlüssel (fällt weg), keine Zahl / kein ja-nein, ein Wert ausserhalb 0–1
 *                               (begrenzt) — gespeichert wird nur, was bekannt ist (`impliedDoc`)
 *   settings.dependencies[]     "weight" keine Zahl oder ausserhalb 0–1 (begrenzt); "parent"/"child", die auf nichts zeigen (die
 *                               Kante fällt weg); eine Kante, die einen Kreis schlösse (sie gilt nicht — dieselbe Regel wie überall,
 *                               `prerequisiteGraph`: die frühere gewinnt)
 *   Fragen                      "evidence" nicht false/true, "alwaysAsk" nicht true/false; Gewichte oder Schalter je Frage, solange
 *                               "implied" nicht eingeschaltet ist (sie wirken erst dann)
 * </code>
 */

import { t } from '../core/i18n';
import { isObject, trimmed as str } from '../core/jsonKit';
import { impliedDoc, impliedIssues, readImplied, type ImpliedIssue } from './implied';
import type { Dependency } from './knowness';
import { fieldDependencies, prerequisiteGraph } from './prerequisites';
import { labelOf, type Entity, type KindDef, type Lookup } from './schema';
import { isCross } from './worlds/outerRefs';

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const issueText = (i: ImpliedIssue): string => {
  switch (i.kind) {
    case 'notObject': return t('cogitaData.import.implied.notObject');
    case 'unknownKey': return t('cogitaData.import.implied.unknownKey', { key: i.key });
    case 'notNumber': return t('cogitaData.import.implied.notNumber', { key: i.key });
    case 'notBool': return t('cogitaData.import.implied.notBool', { key: i.key });
    default: return t('cogitaData.import.implied.range', { key: i.key, value: i.value, to: i.to });
  }
};

/**
 * DIE USTAWIENIA EINES IMPORTS, wie sie gespeichert werden: `raw` wie im Dokument (mit `@namen`), `data` nach dem Auflösen der Namen
 * (gleiche Stellen). `known`: zeigt eine Kennung auf einen Eintrag (der Baza oder dieses Imports)?
 */
export function impliedSettingsIn(raw: Readonly<Record<string, unknown>>, data: Record<string, unknown>, known: (id: string) => boolean, warnings: string[]): Record<string, unknown> {
  let out = data;
  if ('implied' in raw) {
    warnings.push(...impliedIssues(raw.implied).map(issueText));
    const doc = impliedDoc(data.implied);
    const { implied: _drop, ...rest } = out;
    out = doc === undefined ? rest : { ...rest, implied: doc };
  }
  const rawDeps = Array.isArray(raw.dependencies) ? raw.dependencies : [];
  if (Array.isArray(out.dependencies)) {
    const deps = out.dependencies.map((one, i) => {
      if (!isObject(one)) return one;
      const before = isObject(rawDeps[i]) ? rawDeps[i] as Record<string, unknown> : one;
      const n = i + 1;
      const parent = str(one.parent);
      const child = str(one.child);
      const said = (k: 'parent' | 'child') => str(before[k]) || '—';
      if (parent === '' || child === '') warnings.push(t('cogitaData.import.implied.linkMissing', { n, parent: said('parent'), child: said('child') }));
      /* 2026-12-26 — a parent in another world binds (`worldmap/wmGraph.ts`). */
      else if ((!known(parent) && !isCross(parent)) || !known(child)) warnings.push(t('cogitaData.import.implied.linkNowhere', { n, parent: said('parent'), child: said('child') }));
      if (!('weight' in one)) return one;
      if (!finite(one.weight)) {
        warnings.push(t('cogitaData.import.implied.linkWeightNaN', { n, parent: said('parent'), child: said('child') }));
        const { weight: _w, ...rest } = one;
        return rest;
      }
      if (one.weight < 0 || one.weight > 1) {
        const to = Math.max(0, Math.min(1, one.weight));
        warnings.push(t('cogitaData.import.implied.linkWeightRange', { n, parent: said('parent'), child: said('child'), value: one.weight, to }));
        return { ...one, weight: to };
      }
      return one;
    });
    out = { ...out, dependencies: deps };
  }
  return out;
}

interface Planned {
  readonly kinds: readonly { readonly id: string; readonly def: KindDef }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Record<string, unknown> }[];
  readonly docs: readonly { readonly kind: string; readonly data: Record<string, unknown> }[];
}

interface BaseLike {
  kind(id: string): KindDef | undefined;
  entity(id: string): Entity | undefined;
  entities(): readonly Entity[];
  settings(): { readonly implied?: { readonly on: boolean } };
}

/** Kreise durch Kanten der Ustawienia, Schalter je Frage in falscher Gestalt, und was erst mit "implied" wirkt. */
export function impliedImportWarnings(lib: BaseLike, plan: Planned): string[] {
  const out: string[] = [];
  const kindDefs = new Map(plan.kinds.map((k) => [k.id, k.def] as const));
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: [...e.kinds], data: e.data } as Entity]));
  const look: Lookup = { kind: (id) => kindDefs.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const nameOf = (id: string): string => { const e = look.entity(id); return e === undefined ? id : labelOf(e, look); };
  const settings = plan.docs.find((d) => d.kind === 'settings');

  /* Kanten der Ustawienia, die einen Kreis schlössen (vor den Feldern, wie `CogitaLibrary.dependencies`). */
  if (settings !== undefined && Array.isArray(settings.data.dependencies)) {
    const links: Dependency[] = settings.data.dependencies.filter(isObject)
      .filter((d) => str(d.parent) !== '' && str(d.child) !== '' && d.proposed !== true && (d.kind === undefined || d.kind === 'prerequisite'))
      .map((d) => ({ parent: str(d.parent), child: str(d.child), kind: 'prerequisite', impact: 0.5 }));
    if (links.length > 0) {
      const all = [...planned.values(), ...lib.entities().filter((e) => !planned.has(e.id))];
      const every = [...links, ...fieldDependencies(all, look)];
      /* Nur, wenn es überhaupt einen Kreis gibt (Kahn in `prerequisiteGraph`); dann je Kante: führt vom Abhängigen ein Weg zurück? */
      if (prerequisiteGraph(every).circles.length > 0) {
        const next = new Map<string, string[]>();
        for (const d of every) { const l = next.get(d.parent); if (l === undefined) next.set(d.parent, [d.child]); else l.push(d.child); }
        const back = (from: string, to: string): boolean => {
          const seen = new Set<string>();
          const stack = [from];
          while (stack.length > 0) {
            const id = stack.pop()!;
            if (id === to) return true;
            if (seen.has(id)) continue;
            seen.add(id);
            for (const c of next.get(id) ?? []) stack.push(c);
          }
          return false;
        };
        for (const d of links.filter((l) => back(l.child, l.parent)).slice(0, 10)) {
          out.push(t('cogitaData.import.implied.cycle', { parent: nameOf(d.parent), child: nameOf(d.child) }));
        }
      }
    }
  }

  /* Die Schalter je Frage: nur false/true; und ob "implied" überhaupt gilt. */
  let flagged = 0;
  for (const e of plan.entities) {
    if (!e.kinds.includes('question')) continue;
    const d = e.data;
    if (d.evidence !== undefined && typeof d.evidence !== 'boolean') out.push(t('cogitaData.import.implied.flagType', { key: 'evidence', name: nameOf(e.id) }));
    if (d.alwaysAsk !== undefined && typeof d.alwaysAsk !== 'boolean') out.push(t('cogitaData.import.implied.flagType', { key: 'alwaysAsk', name: nameOf(e.id) }));
    if (d.evidence === false || d.alwaysAsk === true) flagged += 1;
  }
  const weighted = settings !== undefined && Array.isArray(settings.data.dependencies) && settings.data.dependencies.some((d) => isObject(d) && 'weight' in d);
  const on = settings !== undefined && 'implied' in settings.data ? readImplied(settings.data.implied)?.on === true : lib.settings().implied?.on === true;
  if ((flagged > 0 || weighted) && !on) out.push(t('cogitaData.import.implied.notOn', { count: flagged }));
  return out;
}
