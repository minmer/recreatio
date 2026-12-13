/**
 * 2026-12-13 — WAS DER EDITOR EINES ARBEITSRAUMS RECHNET (documentation/cogita-workspaces/DESIGN.md §8 P2) — rein, ohne React.
 * <code>
 *   Kennungen   neue nie doppelt (über Aufgaben, Befunde, Material, Methoden), nie mit `~`, nie mit `|`
 *   Umbenennen  jede Stelle, die die Kennung nennt, folgt ("needs" mit und ohne "task:"/"finding:", "uses", "methods", "task" eines
 *               Befunds, "finding" eines Inhaltsstücks, "findings" des Ergebnisses, `{{finding:<id>}}` im Markup, der Beleg eines Werts)
 *   Löschen     das Stück und jeder Verweis darauf (ein Befund einer gelöschten Aufgabe bleibt, ohne Aufgabe — die Prüfung sagt es)
 *   Inhalt      neue Schlüssel der Stücke, ↑/↓
 *   Speichern   `workspaceJson` des neu gelesenen Entwurfs — ein alter Arkusz ohne Änderung ergibt genau `worksheetJson`
 *   Graph       Stufen nach `workspaceGraph().order`, Kanten nach Art (Aufgabe, Befund, Material), was eine Aufgabe sperrt
 * </code>
 */

import {
  DELIVERABLE, RESERVED, readWorkspace, tasksOf, workspaceJson, type Condition, type ContentItem, type Criteria, type Deliverable, type Finding, type Method, type Prov,
  type Resource, type Workspace, type WsPhase, type WsTask
} from '../../workspace/workspace';
import { resolveFrom, resolveNeed, taskAvailability, workspaceGraph, type LockReason, type WorkspaceLevel, type WorkspaceProblem } from '../../workspace/workspaceGraph';

export type IdKind = 'task' | 'finding' | 'resource' | 'method';

const PREFIX: Readonly<Record<Exclude<IdKind, 'task'>, string>> = { finding: 'f', resource: 'r', method: 'm' };

/* -- Kennungen ---------------------------------------------------------------------------------------------------------- */

/** Jede verfasste Kennung des Raums (Aufgaben, Befunde, Material, Methoden). */
export const idsOf = (w: Workspace): string[] => [...tasksOf(w).map((k) => k.id), ...w.findings.map((f) => f.id), ...w.resources.map((r) => r.id), ...w.methods.map((m) => m.id)];

/** Eine Kennung, wie sie eingetippt wurde, ohne das, was der Raum sich vorbehält (`~` vorn, `|`, Leerraum). */
export const cleanId = (raw: string): string => raw.trim().replace(/\|/g, '').replace(/\s+/g, '-').replace(/^~+/, '');

/** Eine neue Kennung `<prefix><n>`, die es noch nicht gibt (Aufgaben: `<phase>t<n>` wie bisher). */
export function freshId(w: Workspace, kind: IdKind, phase?: string): string {
  const taken = new Set([...idsOf(w), ...w.phases.map((p) => p.id), DELIVERABLE]);
  const prefix = kind === 'task' ? `${phase ?? 'p1'}t` : PREFIX[kind];
  const count = kind === 'task' ? tasksOf(w).length : kind === 'finding' ? w.findings.length : kind === 'resource' ? w.resources.length : w.methods.length;
  let n = count + 1;
  while (taken.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

export type IdVerdict = 'ok' | 'same' | 'empty' | 'reserved' | 'taken';

/** Darf `from` (eine Kennung der Art `kind`) `to` heissen? */
export function idVerdict(w: Workspace, from: string, to: string): IdVerdict {
  const raw = to.trim();
  if (raw === from) return 'same';
  if (raw === '') return 'empty';
  if (raw.startsWith(RESERVED) || raw.includes('|') || /\s/.test(raw)) return 'reserved';
  if (idsOf(w).includes(raw) || w.phases.some((p) => p.id === raw)) return 'taken';
  return 'ok';
}

/* -- Bausteine zum Ändern ----------------------------------------------------------------------------------------------- */

const mapTasks = (w: Workspace, fn: (k: WsTask) => WsTask): Workspace => ({ ...w, phases: w.phases.map((p): WsPhase => ({ ...p, tasks: p.tasks.map(fn) })) });

/** Eine Aufgabe ändern (nach Kennung). */
export const patchTask = (w: Workspace, id: string, patch: Partial<WsTask>): Workspace => mapTasks(w, (k) => (k.id === id ? { ...k, ...patch } : k));

/** Ein Stück einer Liste ersetzen (nach Stelle). */
export const replaceIn = <T,>(xs: readonly T[], i: number, x: T): T[] => xs.map((y, j) => (j === i ? x : y));

/** Ein Stück der Liste ändern (nach Kennung). */
export const patchById = <T extends { readonly id: string },>(xs: readonly T[], id: string, patch: Partial<T>): T[] => xs.map((x) => (x.id === id ? { ...x, ...patch } : x));

/** Ein Stück um eins nach oben (-1) oder unten (+1). */
export function moveItem<T>(xs: readonly T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (i < 0 || i >= xs.length || j < 0 || j >= xs.length) return [...xs];
  const out = [...xs];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

/** Ein neuer Schlüssel eines Inhaltsstücks (`c<n>`) — nie einer der alten Stufen (`formula`, `step<n>`, `final`) oder `~…`. */
export function newItemKey(items: readonly ContentItem[]): string {
  const taken = new Set(items.map((c) => c.key));
  let n = items.length + 1;
  while (taken.has(`c${n}`)) n += 1;
  return `c${n}`;
}

/** Ein leeres Stück einer Art (am Ende anzuhängen). */
export function newItem(kind: ContentItem['kind'], items: readonly ContentItem[], first?: string): ContentItem {
  const key = newItemKey(items);
  switch (kind) {
    case 'question': return { kind, key, question: first ?? '', label: '', role: 'question' };
    case 'slide': return { kind, key, slides: first === undefined ? [] : [first] };
    case 'flow': return { kind, key, flow: first ?? '' };
    case 'resource': return { kind, key, resource: first ?? '' };
    default: return { kind: 'text', key, text: '', role: 'explain' };
  }
}

/* -- Umbenennen --------------------------------------------------------------------------------------------------------- */

/** Ein "needs"-Eintrag mit neuer Kennung, wenn er `kind`/`from` meint ("task:"/"finding:" bleibt stehen). */
function needRenamed(w: Workspace, raw: string, kind: 'task' | 'finding', from: string, to: string): string {
  const r = resolveNeed(w, raw);
  if (r.kind !== kind || r.id !== from) return raw;
  const m = /^(task|finding):/.exec(raw.trim());
  return m === null ? to : `${m[1]}:${to}`;
}

const findingMark = (id: string) => new RegExp(`\\{\\{\\s*finding:\\s*${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g');

/** Jeder Markup-Text des Raums, durch `fn` geschickt (Aufgaben, Inhalt, Material, Methoden, Auftrag, Ergebnis). */
function mapTexts(w: Workspace, fn: (s: string) => string): Workspace {
  const opt = (s: string | undefined) => (s === undefined ? undefined : fn(s));
  const items = (cs: readonly ContentItem[]): ContentItem[] => cs.map((c) => (c.kind === 'text' ? { ...c, text: fn(c.text) } : c));
  const out = mapTasks(w, (k) => ({
    ...k, text: fn(k.text), hints: k.hints.map(fn), content: items(k.content),
    ...(k.solution === undefined ? {} : { solution: fn(k.solution) })
  }));
  const b = out.brief;
  const d = out.deliverable;
  return {
    ...out,
    ...(out.story === undefined ? {} : { story: fn(out.story) }),
    brief: b === null ? null : { ...b, ...(b.context === undefined ? {} : { context: opt(b.context)! }) },
    resources: out.resources.map((r) => (r.text === undefined ? r : { ...r, text: fn(r.text) })),
    methods: out.methods.map((m) => (m.text === undefined ? m : { ...m, text: fn(m.text) })),
    deliverable: d === null ? null : { ...d, content: items(d.content), ...(d.text === undefined ? {} : { text: fn(d.text) }), ...(d.model === undefined ? {} : { model: fn(d.model) }) }
  };
}

/**
 * EINE KENNUNG UMBENENNEN — jede Stelle folgt. Prüft nicht, ob `to` frei ist (`idVerdict`); gibt `w` unverändert zurück, wenn es
 * `from` nicht gibt oder `from === to`.
 */
export function renameId(w: Workspace, kind: IdKind, from: string, to: string): Workspace {
  if (from === to || to === '') return w;
  const exists = kind === 'task' ? tasksOf(w).some((k) => k.id === from) : kind === 'finding' ? w.findings.some((f) => f.id === from) : kind === 'resource' ? w.resources.some((r) => r.id === from) : w.methods.some((m) => m.id === from);
  if (!exists) return w;
  /* X1–X4: Herkunft, Widerspruch, Kriterien und Auswahl zuerst (solange die alte Kennung noch auflösbar ist). */
  return renameCore(mapEvidence(w, kind, (id) => (id === from ? to : id)), kind, from, to);
}

function renameCore(w: Workspace, kind: IdKind, from: string, to: string): Workspace {
  switch (kind) {
    case 'task': {
      if (!tasksOf(w).some((k) => k.id === from)) return w;
      const needs = (xs: readonly string[]) => xs.map((n) => needRenamed(w, n, 'task', from, to));
      const out = mapTasks(w, (k) => ({ ...k, id: k.id === from ? to : k.id, needs: needs(k.needs) }));
      return {
        ...out,
        resources: out.resources.map((r) => ({ ...r, needs: needs(r.needs) })),
        findings: out.findings.map((f) => (f.task === from ? { ...f, task: to } : f)),
        deliverable: out.deliverable === null ? null : { ...out.deliverable, needs: needs(out.deliverable.needs) }
      };
    }
    case 'finding': {
      if (!w.findings.some((f) => f.id === from)) return w;
      const needs = (xs: readonly string[]) => xs.map((n) => needRenamed(w, n, 'finding', from, to));
      const items = (cs: readonly ContentItem[]): ContentItem[] => cs.map((c) => (c.kind === 'question' && c.finding === from ? { ...c, finding: to } : c));
      const out = mapTasks(w, (k) => ({ ...k, needs: needs(k.needs), content: items(k.content) }));
      const d = out.deliverable;
      const renamed: Workspace = {
        ...out,
        findings: out.findings.map((f) => (f.id === from ? { ...f, id: to } : f)),
        resources: out.resources.map((r) => ({ ...r, needs: needs(r.needs) })),
        deliverable: d === null ? null : { ...d, needs: needs(d.needs), findings: d.findings.map((f) => (f === from ? to : f)), content: items(d.content) }
      };
      const mark = findingMark(from);
      return mapTexts(renamed, (s) => s.replace(mark, `{{finding:${to}}}`));
    }
    case 'resource': {
      if (!w.resources.some((r) => r.id === from)) return w;
      const items = (cs: readonly ContentItem[]): ContentItem[] => cs.map((c) => (c.kind === 'resource' && c.resource === from ? { ...c, resource: to } : c));
      const out = mapTasks(w, (k) => ({ ...k, uses: k.uses.map((u) => (u === from ? to : u)), content: items(k.content) }));
      return {
        ...out,
        resources: out.resources.map((r) => (r.id === from ? { ...r, id: to } : r)),
        findings: out.findings.map((f) => (f.value?.type === 'evidence' && f.value.resource === from ? { ...f, value: { ...f.value, resource: to } } : f)),
        deliverable: out.deliverable === null ? null : { ...out.deliverable, content: items(out.deliverable.content) }
      };
    }
    default: {
      if (!w.methods.some((m) => m.id === from)) return w;
      const out = mapTasks(w, (k) => ({ ...k, methods: k.methods.map((m) => (m === from ? to : m)) }));
      return { ...out, methods: out.methods.map((m) => (m.id === from ? { ...m, id: to } : m)) };
    }
  }
}

/* -- 2026-12-13 (X1–X4) Herkunft, Widerspruch, Kriterien, Auswahl des Ergebnisses ---------------------------------------- */

/** Jede Herkunft, jeder Widerspruch, jede Bedingung, die Auswahl: `fn` bekommt eine Kennung samt Art und gibt die neue (`null`: weg). */
function mapEvidence(w: Workspace, kind: IdKind, fn: (id: string) => string | null): Workspace {
  const prov = (ps: readonly Prov[] | undefined): readonly Prov[] | undefined => {
    if (ps === undefined) return undefined;
    const out = ps.flatMap((p): Prov[] => {
      if (p.ref === undefined) return [p];
      const r = resolveFrom(w, p);
      if (r.kind !== kind) return [p];
      const to = fn(r.id);
      if (to === null) return [];
      const m = /^(finding|resource|task|method):/.exec(p.ref);
      return [{ ...p, ref: m === null ? to : `${m[1]}:${to}` }];
    });
    return out.length === 0 ? undefined : out;
  };
  const ids = (xs: readonly string[]): string[] => xs.flatMap((x) => { const to = fn(x); return to === null ? [] : [to]; });
  const isCard = kind === 'finding' || kind === 'resource';
  const cond = (c: Condition): Condition => {
    const out: Record<string, unknown> = { ...c };
    if (kind === 'finding' && c.finding !== undefined) { const to = fn(c.finding); if (to === null) delete out.finding; else out.finding = to; }
    if (isCard && c.assembled !== undefined) out.assembled = { ...c.assembled, ids: ids(c.assembled.ids) };
    if (isCard && c.before !== undefined) { const b = ids(c.before); if (b.length === 2) out.before = [b[0], b[1]]; else delete out.before; }
    if (c.any !== undefined) out.any = c.any.map(cond);
    return out as Condition;
  };
  const crit = (c: Criteria | undefined): Criteria | undefined => (c === undefined ? undefined : { ...c, list: c.list.map((k) => ({ ...k, when: cond(k.when) })) });
  const findings = w.findings.map((f): Finding => {
    const from = prov(f.from);
    const conflicts = kind === 'finding' && f.conflicts !== undefined ? ids(f.conflicts) : f.conflicts;
    const { from: _f, conflicts: _c, ...rest } = f;
    return { ...rest, ...(from === undefined ? {} : { from }), ...(conflicts === undefined || conflicts.length === 0 ? {} : { conflicts }) };
  });
  const d = w.deliverable;
  return {
    ...mapTasks({ ...w, findings }, (k) => (k.criteria === undefined ? k : { ...k, criteria: crit(k.criteria)! })),
    deliverable: d === null ? null : {
      ...d, ...(d.criteria === undefined ? {} : { criteria: crit(d.criteria)! }),
      ...(d.pool === undefined || !isCard ? {} : { pool: ids(d.pool) })
    }
  };
}

/* -- Löschen ------------------------------------------------------------------------------------------------------------ */

/**
 * EIN STÜCK LÖSCHEN — und jeden Verweis darauf. Eine gelöschte Aufgabe: aus "needs" (Aufgaben, Material, Ergebnis); ihre Befunde
 * bleiben, ohne Aufgabe (`workspace.findingNoTask` sagt es — der Autor gibt ihnen eine andere). Ein gelöschter Befund: aus "needs",
 * aus den "findings" des Ergebnisses, aus dem "finding" der Inhaltsstücke (die Frage bleibt). Material: aus "uses", die Stücke, die
 * es zeigen, fallen weg, der Beleg eines Werts verliert den Verweis. Eine Methode: aus "methods".
 */
export function removeId(w0: Workspace, kind: IdKind, id: string): Workspace {
  const w = mapEvidence(w0, kind, (x) => (x === id ? null : x));
  switch (kind) {
    case 'task': {
      const needs = (xs: readonly string[]) => xs.filter((n) => { const r = resolveNeed(w, n); return !(r.kind === 'task' && r.id === id); });
      const phases = w.phases.map((p): WsPhase => ({ ...p, tasks: p.tasks.filter((k) => k.id !== id).map((k) => ({ ...k, needs: needs(k.needs) })) }));
      return {
        ...w, phases,
        resources: w.resources.map((r) => ({ ...r, needs: needs(r.needs) })),
        findings: w.findings.map((f) => (f.task === id ? { ...f, task: '' } : f)),
        deliverable: w.deliverable === null ? null : { ...w.deliverable, needs: needs(w.deliverable.needs) }
      };
    }
    case 'finding': {
      const needs = (xs: readonly string[]) => xs.filter((n) => { const r = resolveNeed(w, n); return !(r.kind === 'finding' && r.id === id); });
      const items = (cs: readonly ContentItem[]): ContentItem[] => cs.map((c) => {
        if (c.kind !== 'question' || c.finding !== id) return c;
        const { finding: _f, ...rest } = c;
        return rest;
      });
      const out = mapTasks(w, (k) => ({ ...k, needs: needs(k.needs), content: items(k.content) }));
      const d = out.deliverable;
      return {
        ...out,
        findings: out.findings.filter((f) => f.id !== id),
        resources: out.resources.map((r) => ({ ...r, needs: needs(r.needs) })),
        deliverable: d === null ? null : { ...d, needs: needs(d.needs), findings: d.findings.filter((f) => f !== id), content: items(d.content) }
      };
    }
    case 'resource': {
      const items = (cs: readonly ContentItem[]): ContentItem[] => cs.filter((c) => !(c.kind === 'resource' && c.resource === id));
      const out = mapTasks(w, (k) => ({ ...k, uses: k.uses.filter((u) => u !== id), content: items(k.content) }));
      return {
        ...out,
        resources: out.resources.filter((r) => r.id !== id),
        findings: out.findings.map((f) => {
          if (f.value?.type !== 'evidence' || f.value.resource !== id) return f;
          const { resource: _r, ...value } = f.value;
          return { ...f, value };
        }),
        deliverable: out.deliverable === null ? null : { ...out.deliverable, content: items(out.deliverable.content) }
      };
    }
    default: {
      const out = mapTasks(w, (k) => ({ ...k, methods: k.methods.filter((m) => m !== id) }));
      return { ...out, methods: out.methods.filter((m) => m.id !== id) };
    }
  }
}

/* -- Neu ---------------------------------------------------------------------------------------------------------------- */

export const emptyResource = (id: string, name: string): Resource => ({ id, name, kind: 'document', slides: [], values: [], needs: [] });
export const emptyMethod = (id: string, name: string): Method => ({ id, name, towers: [], groups: [], slides: [], flows: [], sources: [], images: [] });
export const emptyFinding = (id: string, name: string, task: string): Finding => ({ id, name, type: 'number', task, verify: 'key' });
export const emptyDeliverable = (title: string): Deliverable => ({ title, needs: [], findings: [], content: [], write: false, space: 10 });
export const emptyTask = (id: string): WsTask => ({
  id, title: '', text: '', links: { towers: [], groups: [], slides: [] }, steps: [], hints: [], selfCheck: false, space: 4,
  needs: [], uses: [], methods: [], content: [], complete: 'answered', weight: 1
});

/** Ein neuer, leerer Raum (eine Phase, eine Aufgabe). */
export const emptyWorkspace = (name: string, phaseName: string): Workspace => ({
  id: '', name, data: [], phases: [{ id: 'p1', name: phaseName, purpose: 'core', tasks: [emptyTask('p1t1')] }],
  brief: null, resources: [], methods: [], findings: [], deliverable: null, extended: false
});

/* -- Lesen und Speichern ------------------------------------------------------------------------------------------------ */

/** Der Entwurf, wie er gespeichert und wieder gelesen würde (leere Felder fallen weg, `extended` stimmt). */
export const normalized = (w: Workspace, id = w.id): Workspace => readWorkspace(id, workspaceJson(w));

/**
 * WAS GESPEICHERT WIRD — `workspaceJson` des neu gelesenen Entwurfs. Für einen alten Arkusz, an dem nichts geändert wurde, ist das
 * genau `worksheetJson(readWorksheet(…))` (P0 W3) — neue Schlüssel erscheinen nur, wo gesetzt.
 */
export const saveData = (w: Workspace, id = w.id): Record<string, unknown> => workspaceJson(normalized(w, id));

/** Die Probleme des Graphen am Entwurf (mit dem richtigen `extended`, damit `taskEmpty` wie beim Speichern gilt). */
export const forChecks = (w: Workspace): Workspace => ({ ...w, extended: normalized(w).extended });

/* -- Probleme je Stelle ------------------------------------------------------------------------------------------------- */

const RANK: Readonly<Record<WorkspaceLevel, number>> = { must: 0, should: 1, info: 2 };

/** Die Probleme, die eine Stelle betreffen: `at` ist sie, oder sie steht unter den Kennungen (Kreis, doppelt, reserviert, unbenutzt). */
export const problemsAt = (problems: readonly WorkspaceProblem[], id: string): WorkspaceProblem[] =>
  problems.filter((p) => p.at === id || ((p.code === 'workspace.cycle' || p.code === 'workspace.duplicateId' || p.code === 'workspace.reservedId' || p.code === 'workspace.findingUnused' || p.code === 'workspace.resourceEmpty' || p.code === 'workspace.fromCycle' || p.code === 'workspace.conflictOpen') && p.ids.includes(id)));

/** Die schwerste Stufe unter Problemen (`null`: keine). */
export const worstLevel = (problems: readonly WorkspaceProblem[]): WorkspaceLevel | null =>
  problems.reduce<WorkspaceLevel | null>((worst, p) => (worst === null || RANK[p.level] < RANK[worst] ? p.level : worst), null);

/** Probleme der Reihe nach: must → should → info, dann wie gefunden. */
export const sortedProblems = (problems: readonly WorkspaceProblem[]): WorkspaceProblem[] =>
  problems.map((p, i) => [p, i] as const).sort(([a, i], [b, j]) => RANK[a.level] - RANK[b.level] || i - j).map(([p]) => p);

/* -- Der Graph zum Zeichnen --------------------------------------------------------------------------------------------- */

export type EdgeKind = 'task' | 'finding' | 'resource';

export interface GraphEdge {
  /** Die Aufgabe, die vorher fertig sein muss. */
  readonly from: string;
  readonly to: string;
  readonly kind: EdgeKind;
  /** Der Befund oder das Material, über das die Kante läuft. */
  readonly via?: string;
}

export interface GraphNode {
  readonly id: string;
  /** Stufe (0: braucht nichts); Knoten auf einem Kreis stehen in der letzten Stufe + 1. */
  readonly level: number;
  /** Platz in der Stufe (0…). */
  readonly row: number;
  readonly cyclic: boolean;
  /** Was die Aufgabe sperrt, solange nichts erledigt ist (`taskAvailability` mit leerer Menge). */
  readonly reasons: readonly LockReason[];
}

export interface GraphLayout {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly levels: number;
  /** Die meisten Knoten in einer Stufe. */
  readonly rows: number;
}

/**
 * DER GRAPH IN STUFEN: jede Aufgabe eine Stufe hinter der spätesten, die sie braucht (in `workspaceGraph().order`), in der Stufe
 * der Reihe des Dokuments nach; die Kanten nach Art — eine Aufgabe direkt, ein Befund (über seine Aufgabe), ein Material (über das,
 * was es öffnet). Doppelte Kanten derselben Art fallen weg.
 */
export function graphLayout(w: Workspace): GraphLayout {
  const g = workspaceGraph(w);
  const tasks = new Map(tasksOf(w).map((k) => [k.id, k] as const));
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  const edge = (from: string, to: string, kind: EdgeKind, via?: string) => {
    const key = `${from}>${to}>${kind}>${via ?? ''}`;
    if (from === '' || seen.has(key) || !g.deps.has(from)) return;
    seen.add(key);
    edges.push({ from, to, kind, ...(via === undefined ? {} : { via }) });
  };
  const needEdges = (to: string, needs: readonly string[], kind?: EdgeKind, via?: string) => {
    for (const n of needs) {
      const r = resolveNeed(w, n);
      if (r.kind === 'task') edge(r.id, to, kind ?? 'task', via);
      if (r.kind === 'finding') edge(r.task, to, kind ?? 'finding', via ?? r.id);
    }
  };
  const resources = new Map(w.resources.map((r) => [r.id, r] as const));
  for (const k of tasks.values()) {
    needEdges(k.id, k.needs);
    for (const u of k.uses) { const r = resources.get(u); if (r !== undefined) needEdges(k.id, r.needs, 'resource', r.id); }
  }
  if (w.deliverable !== null) needEdges(DELIVERABLE, w.deliverable.needs.length > 0 ? w.deliverable.needs : w.deliverable.findings);

  const level = new Map<string, number>();
  for (const n of g.order) level.set(n, Math.max(-1, ...(g.deps.get(n) ?? []).filter((x) => level.has(x)).map((x) => level.get(x)!)) + 1);
  const cyclic = new Set(g.nodes.filter((n) => !level.has(n)));
  const last = Math.max(-1, ...level.values());
  for (const n of cyclic) level.set(n, last + 1);
  const avail = taskAvailability(w, new Set());
  const rowOf = new Map<number, number>();
  const nodes = g.nodes.map((id): GraphNode => {
    const l = level.get(id)!;
    const row = rowOf.get(l) ?? 0;
    rowOf.set(l, row + 1);
    return { id, level: l, row, cyclic: cyclic.has(id), reasons: avail.get(id)?.reasons ?? [] };
  });
  return { nodes, edges, levels: nodes.length === 0 ? 0 : Math.max(...nodes.map((n) => n.level)) + 1, rows: Math.max(0, ...rowOf.values()) };
}

/* -- Tabelle als Text --------------------------------------------------------------------------------------------------- */

/** Spalten: durch Kommas; Zeilen: eine je Zeile, Zellen durch `;` — Zahlen ("7,6" / "7.6") werden Zahlen. */
export function tableFrom(columns: string, rows: string): { columns: string[]; rows: (string | number)[][] } | undefined {
  const cols = columns.split(',').map((c) => c.trim()).filter((c) => c !== '');
  const cell = (s: string): string | number => { const x = s.trim(); const n = Number(x.replace(',', '.')); return x !== '' && /^[-+]?[\d.,]+(e[-+]?\d+)?$/i.test(x) && Number.isFinite(n) ? n : x; };
  const body = rows.split('\n').filter((l) => l.trim() !== '').map((l) => l.split(';').map(cell));
  return cols.length === 0 && body.length === 0 ? undefined : { columns: cols, rows: body };
}

/** Die Zeilen einer Tabelle als Text (die Umkehrung von `tableFrom`). */
export const tableRowsText = (rows: readonly (readonly (string | number)[])[]): string => rows.map((r) => r.map(String).join('; ')).join('\n');

/* -- Eine neue Frage zu einem Befund ------------------------------------------------------------------------------------ */

/**
 * DIE DATEN EINER NEUEN, GEBUNDENEN FRAGE in der Form, die zur Art des Befunds passt (`FORMS_OF` in `workspacePlan.ts`): Zahl →
 * `number` (mit Einheit), Wahl → `one`, Beleg → `lines` auf der Stelle des ersten Materials der Aufgabe mit einer Stelle (sonst
 * `text`), Text und Schluss → `text` (ohne Antwort: eine offene Frage, die eigene Antwort gilt). `scope: "worksheet"`, `owner` =
 * der Raum, `group` = die erste Gruppe der Aufgabe oder ihrer Methoden (W9: der Autor gibt der Gruppe noch eine Basisfassung).
 */
export function questionDataFor(w: Workspace, owner: string, finding: Pick<Finding, 'type' | 'unit' | 'task' | 'name'>, prompt: string): Record<string, unknown> {
  const task = tasksOf(w).find((k) => k.id === finding.task);
  const methods = task === undefined ? [] : w.methods.filter((m) => task.methods.includes(m.id));
  const group = task?.links.groups[0] ?? methods.flatMap((m) => m.groups)[0];
  const passage = task === undefined ? undefined : w.resources.find((r) => task.uses.includes(r.id) && r.passage !== undefined)?.passage;
  const common = { prompt, scope: 'worksheet', owner, ...(group === undefined ? {} : { group }) };
  switch (finding.type) {
    case 'number': return { form: 'number', ...common, answers: [], unit: finding.unit ?? '', tolerance: 0.02, relative: true };
    case 'choice': return { form: 'one', ...common, options: [], correct: [] };
    case 'evidence': return passage === undefined ? { form: 'text', ...common, answers: [] } : { form: 'lines', ...common, passage: { work: passage.work, ...(passage.locator === '' ? {} : { locator: passage.locator }) }, lines: '' };
    default: return { form: 'text', ...common, answers: [] };
  }
}

