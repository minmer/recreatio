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
  DELIVERABLE, RESERVED, deliverableItems, readPassageRef, resourcesOf, taskItems, tasksOf, type Finding, type Resource, type Workspace, type WsTask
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
  'workspace.findingUnused', 'workspace.deliverableEmpty', 'workspace.questionMissing', 'workspace.findingForm', 'workspace.taskEmpty'
] as const;
/** 2026-12-13 (P7-1) — die zwei Regeln des Materials (P3-2), gerechnet von `materialProblems` (brauchen die Rohdaten). */
export const MATERIAL_CODES = ['workspace.passageInvalid', 'workspace.resourceEmpty'] as const;
export type WorkspaceCode = (typeof WORKSPACE_CODES)[number] | (typeof MATERIAL_CODES)[number];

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
  'workspace.questionMissing': 'must', 'workspace.findingForm': 'should', 'workspace.taskEmpty': 'should',
  'workspace.passageInvalid': 'must', 'workspace.resourceEmpty': 'should'
};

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
  const all = [...tasks.map((k) => k.id), ...w.findings.map((f) => f.id), ...w.resources.map((r) => r.id), ...w.methods.map((m) => m.id)];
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
    const res = [...k.uses, ...items.flatMap((c) => (c.kind === 'resource' ? [c.resource] : []))].filter((r) => !resources.has(r));
    if (res.length > 0) add('workspace.unknownResource', k.id, [...new Set(res)]);
    const meth = k.methods.filter((m) => !methods.has(m));
    if (meth.length > 0) add('workspace.unknownMethod', k.id, meth);
    const named = items.flatMap((c) => (c.kind === 'question' && c.finding !== undefined ? [c.finding] : []));
    const gone = named.filter((f) => !findings.has(f));
    if (gone.length > 0) add('workspace.unknownFinding', k.id, gone);
    const elsewhere = named.filter((f) => findings.has(f) && findings.get(f)!.task !== k.id);
    if (elsewhere.length > 0) add('workspace.findingElsewhere', k.id, elsewhere);
  }
  for (const r of w.resources) { needsOk(r.id, r.needs); noteNeeds(r.needs); }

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
    const res = deliverableItems(w).flatMap((c) => (c.kind === 'resource' && !resources.has(c.resource) ? [c.resource] : []));
    if (res.length > 0) add('workspace.unknownResource', DELIVERABLE, res);
    if (d.content.length === 0 && !d.write && d.findings.length === 0) add('workspace.deliverableEmpty', DELIVERABLE, []);
  }
  const unused = w.findings.filter((f) => !usedFindings.has(f.id)).map((f) => f.id);
  if (unused.length > 0) add('workspace.findingUnused', '', unused);

  for (const c of workspaceGraph(w).cycles) add('workspace.cycle', c[0] ?? '', c);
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
