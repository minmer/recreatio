/**
 * 2026-12-06 — WAS DIE GRUPPEN VON FASSUNGEN BEIM IMPORT SAGEN (`variants.ts`; die Vorschau, `json.ts` `planImport`, und damit MCP
 * `check_import`). Gerechnet über die Baza NACH dem Import (Fragen des Imports ersetzen die gleichnamigen der Baza):
 * <code>
 *   "group" kein Text            die Frage ist in keiner Gruppe
 *   eine Fassung allein          eine Gruppe mit einer einzigen Frage (wohl ein Tippfehler im Namen)
 *   verschiedene Themen          Fassungen mit verschiedenem "about" (eine Gruppe prüft EIN Ding)
 *   verschiedenes "core"         eine Fassung Kernfrage, eine andere nicht
 *   verschiedenes "evidence" /   für Mitgewusst gilt die Gruppe als EIN Zeugnis: "evidence": false an einer Fassung nimmt der ganzen Gruppe
 *   "alwaysAsk"                  das Zeugnis, "alwaysAsk": true an einer lässt keine überspringen
 * </code>
 * Je Art höchstens `LIMIT` Zeilen, dann „und N weitere".
 */

import { t } from '../core/i18n';
import { readGroup, refList as refIds } from './variants';
import { labelOf, type Entity, type KindDef, type Lookup } from './schema';

const LIMIT = 10;


interface Planned {
  readonly kinds: readonly { readonly id: string; readonly def: KindDef }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Record<string, unknown> }[];
}

interface BaseLike {
  kind(id: string): KindDef | undefined;
  entity(id: string): Entity | undefined;
  entities(): readonly Entity[];
}

/** Die Fragen jeder Gruppe in der Baza nach dem Import (Kennung → Daten). */
export function plannedGroups(lib: BaseLike, plan: Planned): Map<string, { readonly id: string; readonly data: Readonly<Record<string, unknown>> }[]> {
  const planned = new Map(plan.entities.filter((e) => e.kinds.includes('question')).map((e) => [e.id, e.data] as const));
  const out = new Map<string, { id: string; data: Readonly<Record<string, unknown>> }[]>();
  const add = (id: string, data: Readonly<Record<string, unknown>>) => {
    const g = readGroup(data.group);
    if (g === undefined) return;
    const list = out.get(g);
    if (list === undefined) out.set(g, [{ id, data }]); else list.push({ id, data });
  };
  const inPlan = new Set(plan.entities.map((e) => e.id));
  for (const [id, data] of planned) add(id, data);
  for (const e of lib.entities()) if (e.kinds.includes('question') && !inPlan.has(e.id)) add(e.id, e.data);
  return out;
}

export function variantImportWarnings(lib: BaseLike, plan: Planned): string[] {
  const out: string[] = [];
  const kindDefs = new Map(plan.kinds.map((k) => [k.id, k.def] as const));
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: [...e.kinds], data: e.data } as Entity]));
  const look: Lookup = { kind: (id) => kindDefs.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const nameOf = (id: string): string => { const e = look.entity(id); return e === undefined ? id : labelOf(e, look); };
  const lines = new Map<string, string[]>();
  const push = (kind: string, text: string) => { const l = lines.get(kind); if (l === undefined) lines.set(kind, [text]); else l.push(text); };

  for (const e of plan.entities) {
    if (!e.kinds.includes('question') || e.data.group === undefined) continue;
    if (readGroup(e.data.group) === undefined) push('type', t('cogitaData.import.variants.notText', { name: nameOf(e.id) }));
  }
  const touched = new Set(plan.entities.map((e) => readGroup(e.data.group)).filter((g): g is string => g !== undefined));
  for (const [group, members] of plannedGroups(lib, plan)) {
    /* Nur Gruppen, die dieser Import berührt — die übrigen sagte die Vorschau, als sie kamen. */
    if (!touched.has(group)) continue;
    if (members.length === 1) { push('single', t('cogitaData.import.variants.single', { group, name: nameOf(members[0].id) })); continue; }
    const aboutOf = (d: Readonly<Record<string, unknown>>) => [...new Set(refIds(d.about))].sort().join('|');
    if (new Set(members.map((m) => aboutOf(m.data))).size > 1) {
      push('about', t('cogitaData.import.variants.about', { group, list: members.map((m) => `${nameOf(m.id)} (${refIds(m.data.about).map(nameOf).join(', ') || '—'})`).join('; ') }));
    }
    const differs = (key: string, on: (v: unknown) => boolean) => { const n = members.filter((m) => on(m.data[key])).length; return n > 0 && n < members.length; };
    if (differs('core', (v) => v === true || v === 'true')) push('core', t('cogitaData.import.variants.core', { group }));
    if (differs('evidence', (v) => v === false || v === 'false')) push('flags', t('cogitaData.import.variants.evidence', { group }));
    if (differs('alwaysAsk', (v) => v === true || v === 'true')) push('flags', t('cogitaData.import.variants.alwaysAsk', { group }));
  }
  for (const list of lines.values()) {
    out.push(...list.slice(0, LIMIT));
    if (list.length > LIMIT) out.push(t('cogitaData.import.variants.more', { count: list.length - LIMIT }));
  }
  return out;
}
