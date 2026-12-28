/**
 * 2026-11-03 — DIE VORSCHAU DES IMPORTS FRAGT DIE GENERATOREN (`generator.ts`): je Pytanie mit `params`/`let` und je
 * Szablon mit einem Knoten „Generator" — übersetzen die Ausdrücke, und gelingen Proben (mit den Einträgen, wie sie NACH
 * dem Import wären)? Was nicht gelingt, steht als Warnung da: so eine Aufgabe käme nach dem Import gar nicht als Karte.
 */

import { t } from '../core/i18n';
import { rngOf } from './cardBasics';
import { generatorProblem, questionCard } from './cards';
import { drawInstance, readParamsSpec, RESERVED_NAMES, shownNames, specErrors, type GenWorld, type ParamsSpec } from './generator';
import { readGraph } from './graph';
import type { DocKind } from './kinds';
import { readUse, stepEntryOf } from './modes';
import { planGraphicLookup, planWithKits } from './questionGraphic';
import { choicesOf, noneRight, questionProblems } from './questionTypes';
import type { Entity, KindDef, Lookup } from './schema';
import type { CogitaLibrary } from './store';

interface PlanPart {
  readonly kinds: readonly { readonly id: string; readonly def: KindDef; readonly marks?: Readonly<Record<string, unknown>> }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>> }[];
  readonly docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Readonly<Record<string, unknown>> }[];
}

/** So viele Proben je Generator. */
const PROBES = 20;

const clip = (text: string, n: number): string => { const flat = text.replace(/\s+/g, ' ').trim(); return flat.length > n ? `${flat.slice(0, n - 1)}…` : flat; };

/** Die Welt nach dem Import: geplante Arten und Einträge über dem, was schon in der Baza steht. */
function plannedWorld(lib: CogitaLibrary, plan: PlanPart): GenWorld {
  const kinds = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: e.kinds, data: e.data } as Entity]));
  const look: Lookup = { kind: (id) => kinds.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const pool = (kind: string): Entity[] => {
    const out = new Map<string, Entity>();
    for (const e of lib.material(kind)) out.set(e.id, planned.get(e.id) ?? e);
    for (const e of planned.values()) if (e.kinds.includes(kind)) out.set(e.id, e);
    return [...out.values()];
  };
  const kindOf = (ref: string): string | undefined => {
    const bare = ref.trim().replace(/^@/, '');
    if (kinds.has(bare)) return bare;
    const lower = bare.toLowerCase();
    const byRef = plan.kinds.find((k) => typeof k.marks?._ref === 'string' && (k.marks._ref as string).toLowerCase() === lower);
    if (byRef !== undefined) return byRef.id;
    const byName = plan.kinds.find((k) => k.def.name.toLocaleLowerCase('pl-PL') === bare.toLocaleLowerCase('pl-PL'));
    return byName?.id ?? lib.kindOf(ref);
  };
  return { look, pool, kindOf };
}

/**
 * 2026-12-06 — VERGEBENE NAMEN: `it`, `i`, `this` sind für Ausdrücke reserviert; ein Parameter, ein "let" oder "texts" mit einem davon wird
 * still übergangen (ein Generator nur mit `i` macht keine Karte) — die Vorschau (und damit `check_import`) sagt es.
 */
function reservedNames(d: Readonly<Record<string, unknown>>): string[] {
  const out = new Set<string>();
  for (const key of ['params', 'let', 'texts']) {
    const raw = d[key];
    const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? (() => { try { const v: unknown = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } })() : [];
    for (const one of list) if (typeof one === 'object' && one !== null && typeof (one as { name?: unknown }).name === 'string' && (RESERVED_NAMES as readonly string[]).includes((one as { name: string }).name.trim())) out.add((one as { name: string }).name.trim());
  }
  return [...out];
}

/** Proben: wie viele misslingen, und warum (der erste Grund). */
function probe(spec: ParamsSpec, world: GenWorld, salt: string): { failed: number; why: string | null } {
  let failed = 0;
  let why: string | null = null;
  for (let i = 0; i < PROBES; i += 1) {
    const made = drawInstance(spec, rngOf(`import:${salt}:${i}`), world);
    if (made.held) continue;
    failed += 1;
    why ??= made.problem;
  }
  return { failed, why };
}

/**
 * 2026-12-26 — „KILKA Z KILKU" OHNE RICHTIGE: fehlt "correct", gibt die Frage keine Karte — und das war still. Ist keine der Möglichkeiten
 * richtig, sagt es die leere Liste (`noneRight`). Nicht gemeint: Fragen für eine Abstimmung (`use: lesson`, eine Vorhersage im Ablauf)
 * und gebundene Fragen (`scope`: was für sie gilt, prüft `layers/layerChecks.ts`).
 * 2026-12-28 — a question that a story asks is not said here a second time: its step says it (`noCardReason`, `json.ts` `flowIssues`).
 */
function openMany(lib: CogitaLibrary, plan: PlanPart): string[] {
  const replaced = new Set(plan.docs.map((d) => d.id));
  const flows = [...plan.docs.filter((d) => d.kind === 'flow'), ...lib.docs('flow').filter((d) => !replaced.has(d.id))];
  const asked = new Set(flows.flatMap((d) => readGraph(d.data.graph).nodes.filter((n) => n.type === 'question').map(stepEntryOf)));
  return plan.entities.flatMap((e) => {
    const d = e.data;
    if (!e.kinds.includes('question') || d.form !== 'many' || d.scope !== undefined || readUse(d.use) === 'lesson' || asked.has(e.id)) return [];
    const { options, correct } = choicesOf(d);
    if (options.length < 2 || correct.length > 0 || noneRight(d)) return [];
    return [t('cogitaData.questionProblem.manyOpen', { name: t('cogitaData.generator.question', { name: clip(typeof d.prompt === 'string' ? d.prompt : e.id, 60) }) })];
  });
}

/**
 * 2026-12-28 — MAKES A QUESTION A CARD, asked the way a story asks it (`FlowPlayer` `contentOfLibrary`: seed 'flow', the entries, kits and
 * graphics as they stand after the import)? `null`: yes, or it is no question; otherwise why not, with what to do. Without a card the
 * learner reads that the question is not here, and the story goes on as if the answer were right — `flowIssues` names every such step.
 */
export function noCardReason(lib: CogitaLibrary, plan: PlanPart): (id: string) => string | null {
  const known = new Map<string, string | null>();
  let world: GenWorld | null = null;
  const worldNow = (): GenWorld => (world ??= {
    ...plannedWorld(lib, plan),
    graphic: planGraphicLookup(plan.docs, (ref) => lib.namedGraphic(ref, false), (name) => lib.kit(name)),
    withKits: planWithKits(plan.docs, (name) => lib.kit(name))
  });
  const why = (id: string): string | null => {
    const e = worldNow().look.entity(id);
    if (e === undefined || !e.kinds.includes('question')) return null;
    let made = false;
    try { made = questionCard(e, 'flow', worldNow()) !== null; } catch { /* a question the player cannot read either */ }
    if (made) return null;
    const d = e.data;
    if (d.form === 'one' || d.form === 'many') {
      const c = choicesOf(d);
      if (c.options.length >= 2 && c.correct.length === 0) return `${t('cogitaData.import.noCardOpinion')}${d.form === 'many' ? ` ${t('cogitaData.import.noCardNone')}` : ''}`;
    }
    return generatorProblem(e, 'flow', worldNow()) ?? questionProblems(d)[0] ?? t('cogitaData.import.noCardOther');
  };
  return (id) => {
    if (!known.has(id)) known.set(id, why(id));
    return known.get(id) ?? null;
  };
}

/** DIE WARNUNGEN der Generatoren eines geplanten Imports (und Fragen „kilka z kilku" ohne Antwort) — leer: alles gut. */
export function generatorImportWarnings(lib: CogitaLibrary, plan: PlanPart): string[] {
  const out: string[] = openMany(lib, plan);
  let world: GenWorld | null = null;
  const worldNow = (): GenWorld => (world ??= plannedWorld(lib, plan));
  for (const e of plan.entities) {
    if (!e.kinds.includes('question')) continue;
    const name = t('cogitaData.generator.question', { name: clip(typeof e.data.prompt === 'string' ? e.data.prompt : e.id, 60) });
    const reserved = reservedNames(e.data);
    if (reserved.length > 0) out.push(t('cogitaData.generator.reserved', { name, names: reserved.join(', '), list: RESERVED_NAMES.join(', ') }));
    const spec = readParamsSpec(e.data);
    if (spec === null) continue;
    const errors = specErrors(spec);
    if (errors.length > 0) { out.push(t('cogitaData.generator.questionErrors', { name, errors: errors.join(' ') })); continue; }
    /* 2026-12-10 — Parameter, die kein Platzhalter zeigt (oft: alte `params` blieben, weil der Import ohne den Schlüssel sie behält). */
    if (spec.params.length > 0) {
      const shown = shownNames(e.data, spec);
      if (!spec.params.some((p) => shown.has(p.name))) out.push(t('cogitaData.generator.paramsUnused', { name, names: spec.params.map((p) => p.name).join(', ') }));
    }
    const { failed, why } = probe(spec, worldNow(), e.id);
    if (failed > 0) out.push(t(failed === PROBES ? 'cogitaData.generator.neverDrawn' : 'cogitaData.generator.sometimesNotDrawn', { name, failed, probes: PROBES, why: why ?? t('cogitaData.generator.unmet') }));
  }
  for (const d of plan.docs) {
    if (d.kind !== 'template') continue;
    const graph = readGraph(d.data.graph);
    const nodes = graph.nodes.filter((n) => n.type === 'generate');
    if (nodes.length === 0) continue;
    const tkinds = Array.isArray(d.data.kinds) ? d.data.kinds.filter((k): k is string => typeof k === 'string') : [];
    const w = worldNow();
    const self = tkinds.flatMap((k) => w.pool(k))[0];
    for (const node of nodes) {
      const spec = readParamsSpec(node.config);
      const name = t('cogitaData.generator.template', { name: clip(typeof d.data.name === 'string' ? d.data.name : d.id, 60), node: node.id });
      const reserved = reservedNames(node.config);
      if (reserved.length > 0) out.push(t('cogitaData.generator.reserved', { name, names: reserved.join(', '), list: RESERVED_NAMES.join(', ') }));
      if (spec === null) { out.push(t('cogitaData.generator.nothing', { name })); continue; }
      const errors = specErrors(spec);
      if (errors.length > 0) { out.push(t('cogitaData.generator.templateErrors', { name, errors: errors.join(' ') })); continue; }
      if (self === undefined) continue;
      const { failed, why } = probe(spec, { ...w, self }, `${d.id}:${node.id}`);
      if (failed > 0) out.push(t('cogitaData.generator.templateNotDrawn', { name, entry: clip(w.look.entity(self.id) === undefined ? self.id : String(self.data.name ?? self.id), 40), failed, probes: PROBES, why: why ?? t('cogitaData.generator.unmet') }));
    }
  }
  return out;
}
