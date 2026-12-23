/**
 * 2026-12-13 — DER GRAPH EINES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §3) — rein, auch im Jint-Bündel.
 * <code>
 *   Knoten     die Aufgaben (und das Ergebnis `~deliverable`)
 *   Kanten     "needs" einer Aufgabe: eine Aufgabe direkt, ein Befund über die Aufgabe, die ihn ergibt; "uses": ein Material über das,
 *              was es öffnet ("needs" des Materials) — so ist eine Aufgabe, deren Material noch zu ist, selbst zu
 *   Regeln     azyklisch (`workspace.cycle`), jede Kennung bekannt, keine doppelt, Befunde mit Aufgabe und Wert
 *   Zustand    zu / offen / erledigt; eine zu Aufgabe bleibt sichtbar und nennt, was fehlt (`LockReason`), und welche offenen
 *              Aufgaben dorthin führen (`unlockFrontier`)
 * </code>
 * Ein alter Arkusz hat keine Kanten: alles ist offen, wie bisher.
 */

import { isObject } from '../../core/jsonKit';
import {
  DELIVERABLE, FINDING_STATUSES, RESERVED, benchWork, deliverableItems, isMaterialRef, readPassageRef, resourcesOf, statusOf, taskItems, tasksOf,
  type Condition, type Criteria, type Finding, type Prov, type Resource, type Workspace, type WsTask
} from './workspace';

/* -- Verweise ----------------------------------------------------------------------------------------------------------- */

export type NeedRef =
  | { readonly kind: 'task'; readonly id: string }
  | { readonly kind: 'finding'; readonly id: string; readonly task: string }
  | { readonly kind: 'unknown'; readonly id: string };

/** "t1" / "task:t1" / "f-mass" / "finding:f-mass" → was gemeint ist (eine Aufgabe zuerst, dann ein Befund). */
export function resolveNeed(w: Workspace, raw: string): NeedRef {
  const m = /^(task|finding):(.+)$/.exec(raw.trim());
  const id = (m?.[2] ?? raw).trim();
  const want = m?.[1];
  if (want !== 'finding' && tasksOf(w).some((k) => k.id === id)) return { kind: 'task', id };
  const f = want === 'task' ? undefined : w.findings.find((x) => x.id === id);
  if (f !== undefined) return { kind: 'finding', id, task: f.task };
  return { kind: 'unknown', id };
}

/** Die Aufgaben, die vor dieser fertig sein müssen (direkt: "needs" und das Material von "uses"). */
function depsOf(w: Workspace, needs: readonly string[], uses: readonly string[], resources: ReadonlyMap<string, Resource>): string[] {
  const out = new Set<string>();
  const add = (list: readonly string[]) => {
    for (const n of list) {
      const r = resolveNeed(w, n);
      if (r.kind === 'task') out.add(r.id);
      else if (r.kind === 'finding' && r.task !== '') out.add(r.task);
    }
  };
  add(needs);
  for (const u of uses) { const r = resources.get(u); if (r !== undefined) add(r.needs); }
  return [...out];
}

export interface WorkspaceGraph {
  /** Aufgaben (und `~deliverable`, wenn es ein Ergebnis gibt) in der Reihenfolge des Dokuments. */
  readonly nodes: readonly string[];
  /** Je Knoten die Aufgaben, die vorher fertig sein müssen. */
  readonly deps: ReadonlyMap<string, readonly string[]>;
  /** Eine mögliche Reihenfolge (Kahn, bei Gleichstand die des Dokuments); ohne die Knoten auf Kreisen. */
  readonly order: readonly string[];
  /** Kreise (je einer als Liste von Kennungen, „a braucht b braucht a" = `[a, b, a]`). */
  readonly cycles: readonly (readonly string[])[];
}

/** Die Abhängigkeiten des Ergebnisses: seine "needs", sonst die Aufgaben der Befunde, die es zusammenstellt. */
function deliverableNeeds(w: Workspace): readonly string[] {
  const d = w.deliverable;
  if (d === null) return [];
  return d.needs.length > 0 ? d.needs : d.findings;
}

export function workspaceGraph(w: Workspace): WorkspaceGraph {
  const resources = new Map(resourcesOf(w).map((r) => [r.id, r] as const));
  const nodes = tasksOf(w).map((k) => k.id);
  const deps = new Map<string, string[]>();
  for (const k of tasksOf(w)) deps.set(k.id, depsOf(w, k.needs, k.uses, resources));
  if (w.deliverable !== null) { nodes.push(DELIVERABLE); deps.set(DELIVERABLE, depsOf(w, deliverableNeeds(w), [], resources)); }

  /* Kahn: was keine offenen Abhängigkeiten hat, der Reihe nach. */
  const left = new Map(nodes.map((n) => [n, (deps.get(n) ?? []).filter((x) => deps.has(x)).length] as const));
  const after = new Map<string, string[]>();
  for (const n of nodes) for (const x of deps.get(n) ?? []) if (deps.has(x)) after.set(x, [...(after.get(x) ?? []), n]);
  const order: string[] = [];
  const ready = nodes.filter((n) => left.get(n) === 0);
  while (ready.length > 0) {
    ready.sort((a, b) => nodes.indexOf(a) - nodes.indexOf(b));
    const n = ready.shift()!;
    order.push(n);
    for (const m of after.get(n) ?? []) { const c = left.get(m)! - 1; left.set(m, c); if (c === 0) ready.push(m); }
  }

  /* Kreise unter dem Rest (Tiefensuche, je Kreis einmal). */
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const inCycle = new Set<string>();
  const rest = nodes.filter((n) => !order.includes(n));
  for (const start of rest) {
    if (seen.has(start)) continue;
    const stack: string[] = [];
    const onStack = new Set<string>();
    const visit = (n: string) => {
      seen.add(n); stack.push(n); onStack.add(n);
      for (const x of deps.get(n) ?? []) {
        if (!deps.has(x)) continue;
        if (onStack.has(x)) {
          const cyc = stack.slice(stack.indexOf(x));
          /* Im Stapel braucht jedes Stück das nächste, das letzte das erste: „a braucht b braucht … braucht a". */
          if (!cyc.every((c) => inCycle.has(c))) { cycles.push([...cyc, cyc[0]!]); cyc.forEach((c) => inCycle.add(c)); }
        } else if (!seen.has(x)) visit(x);
      }
      stack.pop(); onStack.delete(n);
    };
    visit(start);
  }
  return { nodes, deps, order, cycles };
}

/* -- Prüfen (ohne Karten) ----------------------------------------------------------------------------------------------- */

export type WorkspaceLevel = 'must' | 'should' | 'info';

export const WORKSPACE_CODES = [
  'workspace.cycle', 'workspace.unknownNeed', 'workspace.unknownResource', 'workspace.unknownMethod', 'workspace.unknownFinding',
  'workspace.duplicateId', 'workspace.reservedId', 'workspace.findingNoTask', 'workspace.findingNoValue', 'workspace.findingElsewhere',
  'workspace.findingUnused', 'workspace.deliverableEmpty', 'workspace.questionMissing', 'workspace.findingForm', 'workspace.findingTake', 'workspace.taskEmpty'
] as const;
/** 2026-12-13 (P7-1) — die zwei Regeln des Materials (P3-2), gerechnet von `materialProblems` (brauchen die Rohdaten). */
export const MATERIAL_CODES = ['workspace.passageInvalid', 'workspace.resourceEmpty'] as const;
/** 2026-12-13 (X5) — Erreichbarkeit, Herkunft, Erkenntnisstand, Kriterien, Abschnitte des Ergebnisses (`evidenceRules`, ohne Karten). */
export const EVIDENCE_CODES = [
  'workspace.unreachable', 'workspace.fromUnknown', 'workspace.fromCycle', 'workspace.fromLater', 'workspace.fromMissing', 'workspace.statusUnknown',
  'workspace.restsOnHypotheses', 'workspace.conflictOpen', 'workspace.criterionUnknown', 'workspace.criterionInvalid', 'workspace.criteriaImpossible',
  'workspace.sectionInvalid'
] as const;
/** 2026-12-13 (T1) — der Lernweg einer Aufgabe („Zeig mir, wie man das löst“, `teach.ts` `teachProblems`; nur Aufgaben mit "teach"). */
export const TEACH_CODES = ['workspace.teachTowerUnknown', 'workspace.teachGroupUnknown', 'workspace.teachNothing', 'workspace.teachCycle', 'workspace.teachGivesAnswer'] as const;
/** 2026-12-13 (L1–L9) — Aussagen im Notizbuch, gemeinsames Material, Bilder (`workspaceLab.ts` `labProblems`). */
export const LAB_CODES = ['workspace.findingNoStatement', 'workspace.statementPlaceholder', 'workspace.materialUnknown', 'workspace.imageNoAlt'] as const;
/** 2026-12-23 (WORKSHEET §9) — the rules of a worksheet with a bench (`benchProblems`; words in `cogitaWorkspace.check.*`). */
export const BENCH_CODES = ['workspace.benchNoAlone', 'workspace.layUnknown', 'workspace.passTooMany', 'workspace.requiresUnknown'] as const;
export type WorkspaceCode = (typeof WORKSPACE_CODES)[number] | (typeof MATERIAL_CODES)[number] | (typeof EVIDENCE_CODES)[number] | (typeof TEACH_CODES)[number] | (typeof LAB_CODES)[number] | (typeof BENCH_CODES)[number];

/** Ein Befund der Prüfung (die Worte macht `layers/layerChecks.ts` daraus, `worldChecks.workspace.<code>`). */
export interface WorkspaceProblem {
  readonly code: WorkspaceCode;
  readonly level: WorkspaceLevel;
  /** Wo: eine Aufgabe, ein Befund, ein Material, eine Methode, `~deliverable` — oder `''` (der ganze Raum). */
  readonly at: string;
  /** Die genannten Kennungen (der Kreis, die unbekannten Verweise …). */
  readonly ids: readonly string[];
}

export const LEVEL_OF: Readonly<Record<WorkspaceCode, WorkspaceLevel>> = {
  'workspace.cycle': 'must', 'workspace.unknownNeed': 'must', 'workspace.unknownResource': 'must', 'workspace.unknownMethod': 'must',
  'workspace.unknownFinding': 'must', 'workspace.duplicateId': 'must', 'workspace.reservedId': 'must', 'workspace.findingNoTask': 'must',
  'workspace.findingNoValue': 'must', 'workspace.findingElsewhere': 'must', 'workspace.findingUnused': 'info', 'workspace.deliverableEmpty': 'should',
  'workspace.questionMissing': 'must', 'workspace.findingForm': 'should', 'workspace.findingTake': 'must', 'workspace.taskEmpty': 'should',
  'workspace.passageInvalid': 'must', 'workspace.resourceEmpty': 'should',
  'workspace.unreachable': 'must', 'workspace.fromUnknown': 'must', 'workspace.fromCycle': 'must', 'workspace.fromLater': 'should', 'workspace.fromMissing': 'should',
  'workspace.statusUnknown': 'should', 'workspace.restsOnHypotheses': 'should', 'workspace.conflictOpen': 'info', 'workspace.criterionUnknown': 'must',
  'workspace.criterionInvalid': 'must', 'workspace.criteriaImpossible': 'must', 'workspace.sectionInvalid': 'should',
  'workspace.teachTowerUnknown': 'should', 'workspace.teachGroupUnknown': 'should', 'workspace.teachNothing': 'info', 'workspace.teachCycle': 'info',
  'workspace.teachGivesAnswer': 'should',
  'workspace.findingNoStatement': 'should', 'workspace.statementPlaceholder': 'must', 'workspace.materialUnknown': 'must', 'workspace.imageNoAlt': 'should',
  'workspace.benchNoAlone': 'should', 'workspace.layUnknown': 'must', 'workspace.passTooMany': 'should', 'workspace.requiresUnknown': 'should'
};

/**
 * 2026-12-23 (WORKSHEET §9.2, §9.4) — THE RULES OF A BENCH, only for a worksheet that writes one (`bench`; an old laboratory never
 * meets them): the last task done alone exists (`alone`, else a warning), what a task lays out lies on the bench, a gate asks at least
 * as many questions as must be right, and what the worksheet recommends before it exists (`known`: is there such a worksheet; left out:
 * not asked).
 */
export function benchProblems(w: Workspace, known?: (ref: string) => boolean): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  const add = (code: WorkspaceCode, at: string, ids: readonly string[]) => out.push({ code, level: LEVEL_OF[code], at, ids });
  const tasks = tasksOf(w);
  if (w.bench !== undefined) {
    const objects = new Set((Array.isArray(w.bench.objects) ? w.bench.objects : []).flatMap((o) => (isObject(o) && typeof o.name === 'string' && o.name.trim() !== '' ? [o.name.trim()] : [])));
    if (tasks.length > 0 && !tasks.some((k) => k.alone === true)) add('workspace.benchNoAlone', '', []);
    for (const k of tasks) {
      const gone = (k.lay ?? []).filter((n) => !objects.has(n));
      if (gone.length > 0) add('workspace.layUnknown', k.id, gone);
    }
  }
  for (const k of tasks) {
    if (k.pass === undefined) continue;
    const asked = taskItems(w, k).filter((c) => c.kind === 'question').length;
    if (k.pass > asked) add('workspace.passTooMany', k.id, [String(k.pass), String(asked)]);
  }
  if (known !== undefined) {
    const gone = (w.requires ?? []).filter((r) => !known(r));
    if (gone.length > 0) add('workspace.requiresUnknown', '', gone);
  }
  return out;
}

/**
 * DIE REGELN DES GRAPHEN (ohne Karten — was die Fragen sagen, prüft `planProblems` in `workspacePlan.ts`). Ein alter Arkusz ergibt
 * hier nie etwas.
 */
export function validateWorkspace(w: Workspace): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  const add = (code: WorkspaceCode, at: string, ids: readonly string[]) => out.push({ code, level: LEVEL_OF[code], at, ids });
  const tasks = tasksOf(w);
  const resources = new Map(resourcesOf(w).map((r) => [r.id, r] as const));
  const methods = new Set(w.methods.map((m) => m.id));
  const findings = new Map(w.findings.map((f) => [f.id, f] as const));

  /* Kennungen: verfasste nie mit `~` oder `|` (die Stelle des Lernenden trennt damit), und keine zweimal über alle Arten. */
  const all = [...tasks.map((k) => k.id), ...w.findings.map((f) => f.id), ...w.resources.filter((r) => r.shared === undefined).map((r) => r.id), ...w.methods.map((m) => m.id)];
  const bad = all.filter((id) => id.startsWith(RESERVED) || id.includes('|'));
  if (bad.length > 0) add('workspace.reservedId', '', [...new Set(bad)]);
  const twice = all.filter((id, i) => all.indexOf(id) !== i);
  if (twice.length > 0) add('workspace.duplicateId', '', [...new Set(twice)]);

  const needsOk = (at: string, needs: readonly string[]) => {
    const unknown = needs.filter((n) => resolveNeed(w, n).kind === 'unknown');
    if (unknown.length > 0) add('workspace.unknownNeed', at, unknown);
  };
  const usedFindings = new Set<string>();
  const noteNeeds = (needs: readonly string[]) => { for (const n of needs) { const r = resolveNeed(w, n); if (r.kind === 'finding') usedFindings.add(r.id); } };

  for (const k of tasks) {
    needsOk(k.id, k.needs);
    noteNeeds(k.needs);
    const items = taskItems(w, k);
    /* L4 — "@arkusz#material" prüft `labProblems` (`workspace.materialUnknown`, mit dem Blick in die Baza). */
    const res = [...k.uses, ...items.flatMap((c) => (c.kind === 'resource' ? [c.resource] : []))].filter((r) => !resources.has(r) && !isMaterialRef(r));
    if (res.length > 0) add('workspace.unknownResource', k.id, [...new Set(res)]);
    const meth = k.methods.filter((m) => !methods.has(m));
    if (meth.length > 0) add('workspace.unknownMethod', k.id, meth);
    const named = items.flatMap((c) => (c.kind === 'question' && c.finding !== undefined ? [c.finding] : []));
    const gone = named.filter((f) => !findings.has(f));
    if (gone.length > 0) add('workspace.unknownFinding', k.id, gone);
    const elsewhere = named.filter((f) => findings.has(f) && findings.get(f)!.task !== k.id);
    if (elsewhere.length > 0) add('workspace.findingElsewhere', k.id, elsewhere);
  }
  for (const r of w.resources) if (r.shared === undefined) { needsOk(r.id, r.needs); noteNeeds(r.needs); }

  for (const f of w.findings) {
    if (f.task === '' || !tasks.some((k) => k.id === f.task)) add('workspace.findingNoTask', f.id, f.task === '' ? [] : [f.task]);
    else if (f.question === undefined && f.value === undefined && !taskItems(w, tasks.find((k) => k.id === f.task)!).some((c) => c.kind === 'question' && c.finding === f.id)) add('workspace.findingNoValue', f.id, []);
  }

  const d = w.deliverable;
  if (d !== null) {
    needsOk(DELIVERABLE, d.needs);
    noteNeeds(d.needs);
    const unknown = d.findings.filter((f) => !findings.has(f));
    if (unknown.length > 0) add('workspace.unknownFinding', DELIVERABLE, unknown);
    d.findings.forEach((f) => usedFindings.add(f));
    const res = deliverableItems(w).flatMap((c) => (c.kind === 'resource' && !resources.has(c.resource) && !isMaterialRef(c.resource) ? [c.resource] : []));
    if (res.length > 0) add('workspace.unknownResource', DELIVERABLE, res);
    if (d.content.length === 0 && !d.write && d.findings.length === 0 && assemblySections(w).length === 0) add('workspace.deliverableEmpty', DELIVERABLE, []);
  }
  /* X5 — wer auf einem Befund beruht, ihm widerspricht, ihn als Kriterium nennt oder ihn zur Wahl stellt, benutzt ihn auch. */
  for (const id of evidenceUses(w)) usedFindings.add(id);
  const unused = w.findings.filter((f) => !usedFindings.has(f.id)).map((f) => f.id);
  if (unused.length > 0) add('workspace.findingUnused', '', unused);

  for (const c of workspaceGraph(w).cycles) add('workspace.cycle', c[0] ?? '', c);
  out.push(...evidenceRules(w));
  return out;
}

/* -- 2026-12-13 (X1–X5) Herkunft, Erreichbarkeit, Kriterien ------------------------------------------------------------- */

export type FromRef =
  | { readonly kind: 'finding' | 'resource' | 'task' | 'method'; readonly id: string }
  | { readonly kind: 'source'; readonly ref: string }
  | { readonly kind: 'passage'; readonly work: string; readonly locator: string }
  | { readonly kind: 'unknown'; readonly id: string };

const EXTERNAL = /^@|^[0-9a-f]{8}-[0-9a-f]{4}-/i;

/** Was eine Herkunft meint: eine Kennung des Raums (Befund zuerst, dann Material, Aufgabe, Methode), eine Quelle (`@name`), eine Stelle. */
export function resolveFrom(w: Workspace, p: Prov): FromRef {
  if (p.passage !== undefined) return { kind: 'passage', work: p.passage.work, locator: p.passage.locator };
  const raw = (p.ref ?? '').trim();
  const m = /^(finding|resource|task|method):(.+)$/.exec(raw);
  const id = (m?.[2] ?? raw).trim();
  const want = m?.[1];
  const has = {
    finding: () => w.findings.some((f) => f.id === id), resource: () => resourcesOf(w).some((r) => r.id === id),
    task: () => tasksOf(w).some((k) => k.id === id), method: () => w.methods.some((x) => x.id === id)
  } as const;
  for (const kind of ['finding', 'resource', 'task', 'method'] as const) if ((want === undefined || want === kind) && has[kind]()) return { kind, id };
  if (want === undefined && EXTERNAL.test(id)) return { kind: 'source', ref: id };
  return { kind: 'unknown', id: raw };
}

/** Die Bedingungen eines Kriteriums, flach (mit den Alternativen von `any`). */
export function conditionsOf(c: Condition): Condition[] {
  return [c, ...(c.any ?? []).flatMap(conditionsOf)];
}

/** Die Kriterien des Raums: je Teil (Aufgabe oder `~deliverable`). */
export function criteriaOwners(w: Workspace): { owner: string; criteria: Criteria }[] {
  return [
    ...tasksOf(w).flatMap((k) => (k.criteria === undefined ? [] : [{ owner: k.id, criteria: k.criteria }])),
    ...(w.deliverable?.criteria === undefined ? [] : [{ owner: DELIVERABLE, criteria: w.deliverable.criteria }])
  ];
}

/** Die Abschnitte, in die der Lernende Karten legt (`pick` ohne Abschnitte: einer ohne Titel, `~main`); leer: nichts zusammenzustellen. */
export function assemblySections(w: Workspace): { id: string; title: string; text?: string; accepts: readonly string[]; min?: number; max?: number }[] {
  const d = w.deliverable;
  if (d === null) return [];
  if (d.sections !== undefined && d.sections.length > 0) return [...d.sections];
  return d.pick === true ? [{ id: '~main', title: '', accepts: [] }] : [];
}

/** Die Karten zur Wahl: "pool" (Befunde und Material), sonst alle Befunde. */
export function assemblyPool(w: Workspace): string[] {
  const d = w.deliverable;
  if (d === null || assemblySections(w).length === 0) return [];
  return d.pool !== undefined ? [...d.pool] : w.findings.map((f) => f.id);
}

/** Befunde, die durch Herkunft, Widerspruch, Kriterien oder die Wahl des Ergebnisses genannt sind. */
function evidenceUses(w: Workspace): string[] {
  const out: string[] = [];
  for (const f of w.findings) {
    for (const p of f.from ?? []) { const r = resolveFrom(w, p); if (r.kind === 'finding') out.push(r.id); }
    out.push(...(f.conflicts ?? []));
  }
  for (const { criteria } of criteriaOwners(w)) for (const k of criteria.list) for (const c of conditionsOf(k.when)) {
    if (c.finding !== undefined) out.push(c.finding);
    out.push(...(c.assembled?.ids ?? []), ...(c.before ?? []));
  }
  out.push(...assemblyPool(w));
  return out;
}

/** Die Vorfahren eines Knotens im Graphen (was vorher fertig sein muss, transitiv). */
function ancestors(g: WorkspaceGraph, id: string): Set<string> {
  const seen = new Set<string>();
  const walk = (n: string) => { for (const x of g.deps.get(n) ?? []) if (!seen.has(x)) { seen.add(x); walk(x); } };
  walk(id);
  return seen;
}

/**
 * NIE ERREICHBAR (X5): eine Aufgabe (ein Material, das Ergebnis), die nie offen wird, weil sie – direkt oder über andere – auf einen Kreis,
 * eine Aufgabe ohne Inhalt und ohne Frage (nie erledigt) oder einen Befund ohne bestehende Aufgabe wartet. Je Stelle die Ursachen.
 */
export function unreachableOf(w: Workspace): Map<string, string[]> {
  const g = workspaceGraph(w);
  const tasks = new Map(tasksOf(w).map((k) => [k.id, k] as const));
  const roots = new Map<string, string[]>();
  for (const c of g.cycles) for (const id of c) roots.set(id, [id]);
  /* 2026-12-23 (WORKSHEET §9.2) — a task with work on the bench and no content is done there: not a dead end */
  for (const k of tasks.values()) if (taskItems(w, k).length === 0 && !benchWork(k)) roots.set(k.id, [k.id]);
  const resources = new Map(resourcesOf(w).map((r) => [r.id, r] as const));
  const dead = new Map<string, Set<string>>(); // Knoten → Ursachen
  /* Ursachen eines Bedarfs: eine tote Aufgabe, ein Befund ohne Aufgabe. */
  const needCauses = (needs: readonly string[]): Set<string> => {
    const out = new Set<string>();
    for (const n of needs) {
      const r = resolveNeed(w, n);
      const task = r.kind === 'task' ? r.id : r.kind === 'finding' ? r.task : null;
      if (task === null) continue;
      if (r.kind === 'finding' && (task === '' || !tasks.has(task))) { out.add(r.id); continue; }
      for (const x of roots.get(task) ?? []) out.add(x);
      for (const x of dead.get(task) ?? []) out.add(x);
    }
    return out;
  };
  const resourceCauses = (id: string): Set<string> => { const r = resources.get(id); return r === undefined ? new Set() : needCauses(r.needs); };
  let changed = true;
  while (changed) {
    changed = false;
    const visit = (id: string, needs: readonly string[], uses: readonly string[]) => {
      const causes = needCauses(needs);
      for (const u of uses) for (const x of resourceCauses(u)) causes.add(x);
      for (const x of roots.get(id) ?? []) causes.delete(x);
      if (causes.size === 0) return;
      const had = dead.get(id);
      if (had === undefined || [...causes].some((x) => !had.has(x))) { dead.set(id, new Set([...(had ?? []), ...causes])); changed = true; }
    };
    for (const k of tasks.values()) visit(k.id, k.needs, k.uses);
    if (w.deliverable !== null) visit(DELIVERABLE, w.deliverable.needs.length > 0 ? w.deliverable.needs : w.deliverable.findings, []);
  }
  const out = new Map<string, string[]>();
  /* Was nur hinter einem Kreis wartet, sagt schon `workspace.cycle` (keine zweite Meldung — so bleiben die alten Befunde dieselben). */
  const cyclic = new Set(g.cycles.flat());
  const own = (c: Iterable<string>) => [...c].filter((x) => !cyclic.has(x));
  for (const [id, causes] of dead) if (!roots.has(id) && own(causes).length > 0) out.set(id, own(causes));
  for (const r of w.resources) { const c = own(resourceCauses(r.id)); if (c.length > 0) out.set(r.id, c); }
  return out;
}

/**
 * DIE REGELN DER BELEGE (X5) — eine Umsetzung für Import, `check_import`, Weltprüfung und Editor (über `validateWorkspace`):
 * unerreichbare Stellen, Herkunft ins Leere, im Kreis oder von später, Deutungen und Schlüsse ohne Herkunft, unbekannte Stände, ein
 * Schluss nur auf Hypothesen, offene Widersprüche, Kriterien mit unbekannten Verweisen, ohne Bedingung oder unerfüllbar, Abschnitte
 * des Ergebnisses, in die nie eine Karte passt. Ein Raum ohne diese Schlüssel ergibt nur `unreachable` (wenn überhaupt).
 */
export function evidenceRules(w: Workspace): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  const add = (code: WorkspaceCode, at: string, ids: readonly string[]) => out.push({ code, level: LEVEL_OF[code], at, ids });
  const g = workspaceGraph(w);
  const findings = new Map(w.findings.map((f) => [f.id, f] as const));
  const resources = new Map(resourcesOf(w).map((r) => [r.id, r] as const));

  for (const [id, causes] of unreachableOf(w)) add('workspace.unreachable', id, causes);

  /* Herkunft und Widerspruch. */
  for (const f of w.findings) {
    const refs = (f.from ?? []).map((p) => resolveFrom(w, p));
    const unknown = [...refs.flatMap((r) => (r.kind === 'unknown' ? [r.id] : [])), ...(f.conflicts ?? []).filter((c) => !findings.has(c))];
    if (unknown.length > 0) add('workspace.fromUnknown', f.id, [...new Set(unknown)]);
    /* Von später: ein Befund oder eine Aufgabe, die nicht vor der Aufgabe dieses Befunds fertig sein muss (und nicht sie selbst ist). */
    if (f.task !== '' && g.deps.has(f.task)) {
      const before = ancestors(g, f.task);
      const later = refs.flatMap((r) => {
        const task = r.kind === 'task' ? r.id : r.kind === 'finding' ? findings.get(r.id)?.task ?? '' : null;
        if (task === null || task === '' || task === f.task || before.has(task) || !g.deps.has(task)) return [];
        return [r.kind === 'task' || r.kind === 'finding' ? r.id : ''];
      });
      const res = refs.flatMap((r) => {
        if (r.kind !== 'resource') return [];
        const need = resources.get(r.id)?.needs ?? [];
        return need.some((n) => { const x = resolveNeed(w, n); const t = x.kind === 'task' ? x.id : x.kind === 'finding' ? x.task : ''; return t !== '' && t !== f.task && !before.has(t); }) ? [r.id] : [];
      });
      if (later.length + res.length > 0) add('workspace.fromLater', f.id, [...later, ...res]);
    }
    const st = statusOf(f.status);
    if (f.status !== undefined && st === null) add('workspace.statusUnknown', f.id, [f.status]);
    if ((st === 'interpretation' || st === 'conclusion') && refs.length === 0) add('workspace.fromMissing', f.id, []);
    if (st === 'conclusion' && refs.length > 0 && refs.every((r) => r.kind === 'finding' && statusOf(findings.get(r.id)?.status) === 'hypothesis')) {
      add('workspace.restsOnHypotheses', f.id, refs.map((r) => (r.kind === 'finding' ? r.id : '')));
    }
  }
  /* Kreise der Herkunft unter Befunden. */
  const seen = new Set<string>();
  const onCycle = new Set<string>();
  for (const start of w.findings.map((f) => f.id)) {
    const stack: string[] = [];
    const visit = (id: string) => {
      if (stack.includes(id)) { const cyc = stack.slice(stack.indexOf(id)); if (!cyc.every((c) => onCycle.has(c))) { cyc.forEach((c) => onCycle.add(c)); add('workspace.fromCycle', cyc[0]!, [...cyc, cyc[0]!]); } return; }
      if (seen.has(id)) return;
      stack.push(id);
      for (const p of findings.get(id)?.from ?? []) { const r = resolveFrom(w, p); if (r.kind === 'finding') visit(r.id); }
      stack.pop();
      seen.add(id);
    };
    visit(start);
  }
  /* Widersprüche, die keine Deutung und kein Schluss aufgreift (beide in "from" oder "conflicts"). */
  const pairs = new Set<string>();
  for (const f of w.findings) for (const c of f.conflicts ?? []) if (findings.has(c)) pairs.add([f.id, c].sort().join('|'));
  for (const pair of pairs) {
    const [a, b] = pair.split('|') as [string, string];
    const addressed = w.findings.some((x) => {
      const st = statusOf(x.status);
      if (st !== 'interpretation' && st !== 'conclusion') return false;
      const named = new Set([...(x.from ?? []).map((p) => resolveFrom(w, p)).flatMap((r) => (r.kind === 'finding' ? [r.id] : [])), ...(x.conflicts ?? []), x.id]);
      return named.has(a) && named.has(b);
    });
    if (!addressed) add('workspace.conflictOpen', a, [a, b]);
  }

  /* Kriterien. */
  const sections = assemblySections(w);
  for (const { owner, criteria } of criteriaOwners(w)) {
    const task = owner === DELIVERABLE ? undefined : tasksOf(w).find((k) => k.id === owner);
    const items = owner === DELIVERABLE ? deliverableItems(w) : task === undefined ? [] : taskItems(w, task);
    const itemKeys = new Set(items.map((c) => c.key));
    const questions = new Set(items.flatMap((c) => (c.kind === 'question' ? [c.question] : [])));
    const cards = new Set([...w.findings.map((f) => f.id), ...resourcesOf(w).map((r) => r.id)]);
    const unknown: string[] = [];
    const invalid: string[] = [];
    for (const k of criteria.list) {
      const conds = conditionsOf(k.when);
      const empty = (c: Condition) => c.finding === undefined && c.keywords === undefined && c.item === undefined && c.question === undefined && c.assembled === undefined && c.before === undefined && c.goal === undefined && (c.any === undefined || c.any.length === 0);
      let bad = empty(k.when);
      for (const c of conds) {
        if (c !== k.when && empty(c)) bad = true;
        if (c.finding !== undefined && !findings.has(c.finding)) unknown.push(c.finding);
        if (c.item !== undefined && !itemKeys.has(c.item)) unknown.push(c.item);
        if (c.question !== undefined && !questions.has(c.question)) unknown.push(c.question);
        /* 2026-12-22 (order §7.5) — a bench goal: its question must be a question of this part; line/points/verdict only with it. */
        if (c.goal !== undefined && !questions.has(c.goal)) unknown.push(c.goal);
        if (c.goal === undefined && (c.line !== undefined || c.points !== undefined || c.verdict !== undefined)) bad = true;
        if (c.points !== undefined && !(Number.isFinite(c.points) && c.points > 0)) bad = true;
        for (const x of [...(c.assembled?.ids ?? []), ...(c.before ?? [])]) if (!cards.has(x)) unknown.push(x);
        if (c.assembled?.section !== undefined && !sections.some((s) => s.id === c.assembled!.section)) unknown.push(c.assembled.section);
        if (c.range !== undefined && (c.finding === undefined || (c.range[0] === null && c.range[1] === null) || (c.range[0] !== null && c.range[1] !== null && c.range[0] > c.range[1]))) bad = true;
        if (c.grade !== undefined && c.finding === undefined) bad = true;
        if (c.keywords !== undefined && (c.keywords.words.length === 0 || (c.finding === undefined && (owner !== DELIVERABLE || w.deliverable?.write !== true)))) bad = true;
        if ((c.assembled !== undefined || c.before !== undefined) && (owner !== DELIVERABLE || sections.length === 0)) bad = true;
        if (c.assembled !== undefined && c.assembled.ids.length === 0) bad = true;
      }
      if (bad) invalid.push(k.id);
    }
    if (unknown.length > 0) add('workspace.criterionUnknown', owner, [...new Set(unknown)]);
    if (invalid.length > 0) add('workspace.criterionInvalid', owner, invalid.map((id) => criteria.list.find((k) => k.id === id)?.name ?? id));
    if ((criteria.minimum !== undefined && criteria.minimum > criteria.list.length) || (criteria.list.reduce((s, k) => s + k.weight, 0) === 0 && (criteria.score ?? 0) > 0)) {
      add('workspace.criteriaImpossible', owner, [String(criteria.minimum ?? criteria.score ?? '')]);
    }
  }

  /* Abschnitte des Ergebnisses: unbekannte Karten zur Wahl, "min" über "max", ein Abschnitt, in den keine Karte passt. */
  if (sections.length > 0) {
    const pool = assemblyPool(w);
    const unknownF = pool.filter((id) => !findings.has(id) && !resources.has(id));
    if (unknownF.length > 0) add('workspace.unknownFinding', DELIVERABLE, unknownF);
    const accepts = (s: { accepts: readonly string[] }, id: string): boolean => {
      if (s.accepts.length === 0) return true;
      const f = findings.get(id);
      if (f === undefined) return s.accepts.includes('resource');
      const st = statusOf(f.status);
      return s.accepts.includes(f.type) || (st !== null && s.accepts.includes(st));
    };
    const known = new Set<string>([...FINDING_STATUSES, 'number', 'text', 'choice', 'evidence', 'conclusion', 'resource']);
    const bad = sections.filter((s) => (s.min !== undefined && s.max !== undefined && s.min > s.max) || s.accepts.some((a) => !known.has(a))
      || ((s.min ?? 0) > 0 && pool.filter((id) => accepts(s, id)).length < (s.min ?? 0)));
    if (bad.length > 0) add('workspace.sectionInvalid', DELIVERABLE, bad.map((s) => s.title || s.id));
  }
  return out;
}

/**
 * 2026-12-13 (P7-1) — DIE REGELN DES MATERIALS (P3-2), für die Prüfungen (`layers/layerChecks.ts`) und den Editor gleich:
 * - `workspace.passageInvalid` (must), je Stelle ein Befund: eine Stelle der Bibliothek (Material, Quelle einer Methode, Beleg eines
 *   Befunds), die gegeben ist, aber kein "work" hat (`ids` leer) — oder deren "work" laut `notWork` kein Werk ist (`ids` = [work]);
 * - `workspace.resourceEmpty` (should), ein Befund: Material, das nichts zeigt (`ids`; eines mit kaputter Stelle ist schon oben genannt).
 * `raw` sind die Daten des Dokuments (der Leser lässt eine Stelle ohne Werk still weg).
 */
export function materialProblems(w: Workspace, raw: Record<string, unknown>, notWork: (work: string) => boolean): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  const flagged = new Set<string>();
  const objs = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
  const passage = (v: unknown, at: string) => {
    if (v === undefined || v === null) return;
    const p = readPassageRef(v);
    if (p === undefined) { out.push({ code: 'workspace.passageInvalid', level: LEVEL_OF['workspace.passageInvalid'], at, ids: [] }); flagged.add(at); return; }
    if (notWork(p.work)) { out.push({ code: 'workspace.passageInvalid', level: LEVEL_OF['workspace.passageInvalid'], at, ids: [p.work] }); flagged.add(at); }
  };
  objs(raw.resources).forEach((o, i) => { const r = w.resources[i]; if (r !== undefined) passage(o.passage, r.id); });
  objs(raw.methods).forEach((o, i) => { const m = w.methods[i]; if (m !== undefined && Array.isArray(o.sources)) for (const s of o.sources) passage(s, m.id); });
  objs(raw.findings).forEach((o, i) => { const f = w.findings[i]; if (f !== undefined && f.type === 'evidence' && isObject(o.value)) passage(o.value.passage, f.id); });
  /* X1 — Stellen der Herkunft eines Befunds: dieselbe Regel. */
  objs(raw.findings).forEach((o, i) => {
    const f = w.findings[i];
    if (f === undefined || !Array.isArray(o.from)) return;
    for (const p of o.from) if (isObject(p) && (p.passage !== undefined || p.work !== undefined)) passage(p.passage ?? p, f.id);
  });
  const empty = w.resources.filter((r) => !flagged.has(r.id) && r.text === undefined && r.passage === undefined && r.media === undefined && r.graphic === undefined
    && r.table === undefined && r.values.length === 0 && r.slides.length === 0).map((r) => r.id);
  if (empty.length > 0) out.push({ code: 'workspace.resourceEmpty', level: LEVEL_OF['workspace.resourceEmpty'], at: '', ids: empty });
  return out;
}

/* -- Zustand: zu, offen, erledigt --------------------------------------------------------------------------------------- */

/** Warum etwas noch zu ist — nur, was noch fehlt (das Material nennt seine eigenen Gründe darunter). */
export type LockReason =
  | { readonly kind: 'task'; readonly id: string }
  | { readonly kind: 'finding'; readonly id: string; readonly task: string }
  | { readonly kind: 'resource'; readonly id: string; readonly reasons: readonly LockReason[] };

export type NodeState = 'locked' | 'available' | 'done';

export interface Availability {
  readonly state: NodeState;
  /** Leer, wenn offen oder erledigt. */
  readonly reasons: readonly LockReason[];
}

/** Ein Befund ist geprüft und weiter zu haben, sobald seine Aufgabe erledigt ist (`workspaceState.ts` sagt, welcher Wert gilt). */
export const findingReady = (f: Finding, done: ReadonlySet<string>): boolean => f.task !== '' && done.has(f.task);

function missing(w: Workspace, needs: readonly string[], done: ReadonlySet<string>): LockReason[] {
  const out: LockReason[] = [];
  for (const n of needs) {
    const r = resolveNeed(w, n);
    if (r.kind === 'task' && !done.has(r.id)) out.push({ kind: 'task', id: r.id });
    if (r.kind === 'finding' && !done.has(r.task)) out.push({ kind: 'finding', id: r.id, task: r.task });
  }
  return out;
}

/** Ist ein Material offen (und wenn nicht: warum)? */
export function resourceAvailability(w: Workspace, done: ReadonlySet<string>): Map<string, Availability> {
  const out = new Map<string, Availability>();
  for (const r of resourcesOf(w)) {
    const reasons = missing(w, r.needs, done);
    out.set(r.id, { state: reasons.length === 0 ? 'available' : 'locked', reasons });
  }
  return out;
}

/**
 * JE AUFGABE (und `~deliverable`) DER ZUSTAND: erledigt (`done` nennt sie — die Stelle des Lernenden), offen, oder zu mit den Gründen:
 * fehlende Aufgaben, fehlende Befunde (mit ihrer Aufgabe), Material, das noch zu ist (mit dessen Gründen). Aufgaben auf einem Kreis
 * sind zu (der Kreis selbst ist ein `must` der Prüfung).
 */
export function taskAvailability(w: Workspace, done: ReadonlySet<string>): Map<string, Availability> {
  const res = resourceAvailability(w, done);
  const out = new Map<string, Availability>();
  const one = (id: string, needs: readonly string[], uses: readonly string[]) => {
    if (done.has(id)) { out.set(id, { state: 'done', reasons: [] }); return; }
    const reasons: LockReason[] = missing(w, needs, done);
    for (const u of uses) { const a = res.get(u); if (a !== undefined && a.state === 'locked') reasons.push({ kind: 'resource', id: u, reasons: a.reasons }); }
    out.set(id, { state: reasons.length === 0 ? 'available' : 'locked', reasons });
  };
  for (const k of tasksOf(w)) one(k.id, k.needs, k.uses);
  if (w.deliverable !== null) one(DELIVERABLE, deliverableNeeds(w), []);
  const g = workspaceGraph(w);
  for (const c of g.cycles) for (const id of c) { const a = out.get(id); if (a !== undefined && a.state === 'available') out.set(id, { state: 'locked', reasons: c.filter((x) => x !== id && x !== DELIVERABLE).map((x) => ({ kind: 'task' as const, id: x })) }); }
  return out;
}

/**
 * WAS ZUERST: die offenen (nicht erledigten, nicht zu) Aufgaben, die dorthin führen — die Vorfahren des Ziels im Graphen, die schon
 * gehen. Leer, wenn das Ziel offen oder erledigt ist.
 */
export function unlockFrontier(w: Workspace, done: ReadonlySet<string>, target: string): string[] {
  const g = workspaceGraph(w);
  const avail = taskAvailability(w, done);
  if (avail.get(target)?.state !== 'locked') return [];
  const seen = new Set<string>();
  const walk = (n: string) => { for (const x of g.deps.get(n) ?? []) if (!seen.has(x) && !done.has(x)) { seen.add(x); walk(x); } };
  walk(target);
  return g.nodes.filter((n) => seen.has(n) && avail.get(n)?.state === 'available');
}

/** Die Aufgabe zu einer Kennung (nicht `~deliverable`). */
export const taskById = (w: Workspace, id: string): WsTask | undefined => tasksOf(w).find((k) => k.id === id);
