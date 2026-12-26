/**
 * 2026-12-13 (T1–T9, documentation/cogita-workspaces/DECISIONS.md) — „ZEIG MIR, WIE MAN DAS LÖST": der Lernweg einer Aufgabe aus der
 * Welt des Wissens — rein (ohne React, ohne Bibliothek; auch im Jint-Bündel des Dienstes). Was die Basis weiss, kommt über `TeachBase`
 * (die App baut sie aus der Bibliothek, `teachLib.ts`; die Prüfungen aus ihrem Stand, `layers/layerChecks.ts`) — EINE Regel für beide.
 * <code>
 *   gebraucht     Türme und Gruppen der Aufgabe (ihre alten "towers"/"groups"), ihrer Methoden, und was ihre Fragen verlangen
 *                 (Gruppe, „about"), dazu die Türme, über die die Basisfragen dieser Gruppen sind; "teach.remove" nimmt weg
 *   Weg           die gebrauchten Türme und — mit "basics" (Vorgabe) — ihre NICHT gekonnten Voraussetzungen aus dem Graphen der Basis
 *                 (ein gekonnter Turm hält den Abstieg an), Voraussetzungen zuerst (Tiefensuche, Nachordnung)
 *   Route         je Turm der kürzeste Weg durch das, was die Basis schon lehrt: der Hauptweg des Ablaufs, der die gebrauchten Gruppen
 *                 am meisten fragt — nur dessen Fragen dieser Gruppen und die Folien, die sie erklären oder direkt vor ihnen über
 *                 den Turm stehen, mit der Nachhilfe nach einem Fehler; dann je Gruppe, die er nicht fragte, eine Basisfrage. Ohne
 *                 Ablauf: die Erklärungsfolien und eine Basisfrage je Gruppe. Nie eine ganze Eroberung
 *   Wache         nie die Fragen der Aufgabe selbst, nie eine gebundene Frage, nie eine Basisfrage, deren richtige Antwort die einer
 *                 Frage der Aufgabe in derselben Gruppe ist, nie eine Folie mit `{{finding:…}}` — gelehrt wird die Methode, nicht die
 *                 Antwort (fallen gelassen, in `dropped` genannt; die Prüfung sagt `workspace.teachGivesAnswer`)
 *   Stand         die Stelle `teach:<arkusz>:<aufgabe>` (Ereignisse in `chapters`, je Schlüssel gilt das jüngste, `mergePosition`
 *                 vereinigt): tc:s gewählt, tc:k übersprungen, tc:l Lernweg zu Ende. Gekonnt kommt IMMER aus den Antworten
 *                 (`mastered`), nie aus „übersprungen" oder „gelernt"; die Stelle des Arbeitsraums bleibt unberührt
 * </code>
 */

import { isObject } from '../../core/jsonKit';
import type { FlowPosition } from '../learn';
import { noneRight } from '../questionTypes';
import { isBoundScope, readScope } from '../layers/layers';
import { taskItems, type Workspace, type WsTask } from './workspace';
import { LEVEL_OF, type WorkspaceCode, type WorkspaceProblem } from './workspaceGraph';

/* -- Was die Basis weiss ------------------------------------------------------------------------------------------------- */

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const bare = (g: string): string => (g.startsWith('group:') ? g.slice('group:'.length) : g).trim();

export interface TeachQuestion {
  readonly id: string;
  /** Die Gruppe, ohne `group:`. */
  readonly group?: string;
  readonly about: readonly string[];
  readonly explain: readonly string[];
  /** An ein Dokument gebunden (Odcinek, Arkusz, Zajęcia) — nie in einem Lernweg. */
  readonly bound: boolean;
  /** Die richtige Antwort als Fingerabdruck (`answerSig`; '' = keine). */
  readonly answer: string;
}

export interface TeachFlowNode { readonly id: string; readonly type: string; readonly config: Readonly<Record<string, unknown>> }
export interface TeachFlow {
  readonly id: string;
  readonly name: string;
  readonly unit?: string;
  readonly start: string | null;
  readonly nodes: readonly TeachFlowNode[];
  readonly edges: readonly { readonly from: string; readonly out: string; readonly to: string }[];
}

export interface TeachBase {
  /** `@name` oder Kennung → Kennung eines Eintrags (`null`: unbekannt). */
  resolve(ref: string): string | null;
  question(id: string): TeachQuestion | null;
  /** Die Basisfragen (nicht gebunden) einer Gruppe, in der Reihenfolge der Basis. */
  members(group: string): readonly string[];
  /** Die Basisfragen über einen Turm („about"). */
  asking(tower: string): readonly string[];
  /** Ein Turm: kein Pytanie, und eine Basisfrage ist über ihn. */
  isTower(id: string): boolean;
  /** Die nächsten Türme davor (ein Eintrag ohne Fragen steht für das, was vor IHM kommt — `nearestNeeds`). */
  needs(tower: string): readonly string[];
  /** Was einen Kreis der Voraussetzungen schlösse (fällt im Graphen weg): [davor, danach]. */
  readonly circles: readonly (readonly [string, string])[];
  label(id: string): string;
  description(id: string): string | undefined;
  /** Die Abläufe der Basis (ohne die eines Odcinek). */
  readonly flows: readonly TeachFlow[];
  /** Über welche Türme ein Eintrag (eine Folie) ist: seine Verweise auf Türme. */
  towersOf(entry: string): readonly string[];
  /** Die Folien (Einträge, die keine Fragen und keine Türme sind) über einen Turm. */
  slidesOf(tower: string): readonly string[];
  /** Der Text eines Eintrags (für die Wache `{{finding:…}}`). */
  text(entry: string): string;
}

/** Was `teachBaseOf` braucht — die App gibt es aus der Bibliothek (`teachLib.ts`), die Prüfungen aus ihrem Stand. */
export interface TeachBaseInput {
  readonly entries: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>> }[];
  /** `@name`/Kennung → Kennung (`null`: unbekannt). */
  readonly resolve: (ref: string) => string | null;
  readonly label: (id: string) => string;
  /** Was direkt vor einem Eintrag kommt (der Graph der Voraussetzungen, `prerequisites.ts`). */
  readonly needs: (id: string) => readonly string[];
  readonly circles: readonly (readonly [string, string])[];
  readonly flows: readonly TeachFlow[];
  readonly description?: (id: string) => string | undefined;
}

/** Ein Ablauf (`flow.ts` `Flow`, aufgelöst), wie die Route ihn liest. */
export const teachFlowOf = (f: { readonly id: string; readonly name: string; readonly unit?: string; readonly start: string | null; readonly graph: { readonly nodes: readonly TeachFlowNode[]; readonly edges: readonly { readonly from: string; readonly out: string; readonly to: string }[] } }): TeachFlow =>
  ({ id: f.id, name: f.name, ...(f.unit === undefined ? {} : { unit: f.unit }), start: f.start, nodes: f.graph.nodes, edges: f.graph.edges });

/** Alle Zeichenketten der Daten eines Eintrags (zwei Ebenen tief: Listen, `{value}`) — die Verweise einer Folie. */
function stringsIn(data: Readonly<Record<string, unknown>>): string[] {
  const out: string[] = [];
  const take = (v: unknown, depth: number) => {
    if (typeof v === 'string') { if (v.trim() !== '' && v.length < 200) out.push(v.trim()); return; }
    if (depth > 2) return;
    if (Array.isArray(v)) { for (const x of v) take(x, depth + 1); return; }
    if (isObject(v)) for (const x of Object.values(v)) take(x, depth + 1);
  };
  for (const [k, v] of Object.entries(data)) if (!k.startsWith('_')) take(v, 0);
  return out;
}

/** DIE BASIS FÜR DEN LERNWEG aus Einträgen, Graph und Abläufen — dieselbe Regel in der App und in den Prüfungen. */
export function teachBaseOf(input: TeachBaseInput): TeachBase {
  const entries = new Map(input.entries.map((e) => [e.id, e] as const));
  const questions = new Map<string, TeachQuestion>();
  const byGroup = new Map<string, string[]>();
  const byTower = new Map<string, string[]>();
  const ids = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
    .map((x) => str(isObject(x) ? x.value : x)).filter((x) => x !== '').map((r) => input.resolve(r) ?? r);
  for (const e of input.entries) {
    if (!e.kinds.includes('question')) continue;
    const group = bare(str(e.data.group));
    const q: TeachQuestion = {
      id: e.id, ...(group === '' ? {} : { group }), about: ids(e.data.about).filter((a) => a !== e.id), explain: ids(e.data.explain),
      bound: isBoundScope(readScope(e.data.scope)), answer: answerSig(e.data)
    };
    questions.set(e.id, q);
    if (q.bound) continue;
    if (group !== '') { const l = byGroup.get(group) ?? []; l.push(e.id); byGroup.set(group, l); }
    for (const a of q.about) { const l = byTower.get(a) ?? []; l.push(e.id); byTower.set(a, l); }
  }
  const isTower = (id: string): boolean => entries.has(id) && !questions.has(id) && (byTower.get(id)?.length ?? 0) > 0;
  const towersMemo = new Map<string, string[]>();
  const towersOf = (entry: string): string[] => {
    let t = towersMemo.get(entry);
    if (t === undefined) {
      const e = entries.get(entry);
      t = e === undefined ? [] : [...new Set(stringsIn(e.data).map((s) => input.resolve(s) ?? s).filter((s) => s !== entry && isTower(s)))];
      towersMemo.set(entry, t);
    }
    return t;
  };
  let slides: Map<string, string[]> | null = null;
  const needsMemo = new Map<string, string[]>();
  return {
    resolve: input.resolve,
    question: (id) => questions.get(id) ?? null,
    members: (group) => byGroup.get(bare(group)) ?? [],
    asking: (tower) => byTower.get(tower) ?? [],
    isTower,
    /* „to, co wcześniej" (`prerequisites.ts` `nearestNeeds`): ein Eintrag ohne Fragen steht für das, was vor IHM kommt. */
    needs: (tower) => {
      const had = needsMemo.get(tower);
      if (had !== undefined) return had;
      const out: string[] = [];
      const seen = new Set<string>([tower]);
      const stack = [...input.needs(tower)].reverse();
      while (stack.length > 0) {
        const p = stack.pop()!;
        if (seen.has(p)) continue;
        seen.add(p);
        if (isTower(p)) out.push(p); else stack.push(...[...input.needs(p)].reverse());
      }
      needsMemo.set(tower, out);
      return out;
    },
    circles: input.circles,
    label: input.label,
    description: (id) => input.description?.(id),
    flows: input.flows,
    towersOf,
    slidesOf: (tower) => {
      if (slides === null) {
        slides = new Map();
        for (const e of input.entries) {
          if (questions.has(e.id) || isTower(e.id)) continue;
          for (const t of towersOf(e.id)) { const l = slides.get(t) ?? []; l.push(e.id); slides.set(t, l); }
        }
      }
      return slides.get(tower) ?? [];
    },
    text: (entry) => { const e = entries.get(entry); return e === undefined ? '' : JSON.stringify(e.data); }
  };
}

/** Der Fingerabdruck der richtigen Antwort einer Frage aus ihren Daten: Form + normierte Antwort ('' = keine richtige Antwort). */
export function answerSig(d: Readonly<Record<string, unknown>>): string {
  const form = str(d.form) || 'text';
  const norm = (v: unknown): string => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/(\d),(\d)/g, '$1.$2');
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => norm(isObject(x) ? x.value : x)) : typeof v === 'string' ? v.split('\n').map(norm) : []).filter((x) => x !== '');
  if (form === 'one' || form === 'many') {
    const options = list(d.options);
    const correct = (Array.isArray(d.correct) ? d.correct : [d.correct]).map((c) => Number(c)).filter((n) => Number.isInteger(n) && n >= 0 && n < options.length);
    /* 2026-12-26 — keine ist richtig: die Möglichkeiten selbst sind die Antwort (zwei solche Fragen haben sonst dieselbe). */
    if (noneRight(d)) return `${form}:~none:${[...options].sort().join('|')}`;
    return correct.length === 0 ? '' : `${form}:${correct.map((i) => options[i]).sort().join('|')}`;
  }
  if (form === 'truefalse') return d.value === undefined ? '' : `${form}:${norm(d.value)}`;
  if (form === 'text' || form === 'number' || form === 'date') {
    const a = list(d.answers);
    return a.length === 0 ? '' : `${form}:${a.sort().join('|')}${form === 'number' ? `:${norm(d.unit)}` : ''}`;
  }
  if (form === 'flash') return '';
  const keys = ['items', 'order', 'pairs', 'answers', 'lines', 'spans', 'value', 'correct'].filter((k) => d[k] !== undefined);
  return keys.length === 0 ? '' : `${form}:${JSON.stringify(keys.map((k) => d[k]))}`;
}

/* -- Was eine Aufgabe braucht -------------------------------------------------------------------------------------------- */

export type TeachSource = 'task' | 'method' | 'question' | 'group';

export interface TeachNeeds {
  /** Die gebrauchten Türme (Kennungen), in der Reihenfolge der Ableitung. */
  readonly towers: readonly string[];
  /** Die gebrauchten Gruppen (ohne `group:`), die Basisfragen haben. */
  readonly groups: readonly string[];
  readonly via: ReadonlyMap<string, readonly TeachSource[]>;
  /** Was der Autor wegnahm (Türme: Kennungen, Gruppen: `group:<name>`). */
  readonly removed: readonly string[];
  /** Für das Lernen genannt, aber kein Turm dieser Basis (wie geschrieben). */
  readonly unknownTowers: readonly string[];
  /** Genannte oder verlangte Gruppen ohne Basisfrage. */
  readonly unknownGroups: readonly string[];
  /** Die Fragen der Aufgabe selbst (Kennungen) — nie in einem Lernweg. */
  readonly own: ReadonlySet<string>;
  /** Je Gruppe die Antworten der Fragen der Aufgabe (`answerSig`) — keine Basisfrage mit derselben Antwort (die Wache). */
  readonly answers: ReadonlyMap<string, ReadonlySet<string>>;
  readonly basics: boolean;
  readonly depth?: number;
  readonly off: boolean;
  /** Die Aufgabe hat Fragen oder nennt Gruppen/Türme (sonst ist ein leerer Weg kein Mangel). */
  readonly asks: boolean;
}

/**
 * WAS DIE AUFGABE BRAUCHT — abgeleitet, vom Autor verfeinert ("teach.remove"). Ohne Fach: dieselbe Regel für Physik, Chemie,
 * Geschichte, Literatur.
 */
export function teachNeeds(ws: Workspace, task: WsTask, base: TeachBase): TeachNeeds {
  const spec = task.teach;
  const removeT = new Set<string>();
  const removeG = new Set<string>();
  const unknownTowers: string[] = [];
  const unknownGroups: string[] = [];
  for (const r of spec?.remove ?? []) {
    if (r.startsWith('group:')) { removeG.add(bare(r)); continue; }
    const id = base.resolve(r);
    if (id !== null && base.isTower(id)) removeT.add(id);
    else if (base.members(bare(r)).length > 0) removeG.add(bare(r));
    else unknownTowers.push(r);
  }
  const towers: string[] = [];
  const via = new Map<string, TeachSource[]>();
  const groups: string[] = [];
  const groupVia = new Map<string, TeachSource[]>();
  const addTower = (id: string, src: TeachSource) => {
    if (removeT.has(id)) return;
    const l = via.get(id);
    if (l === undefined) { via.set(id, [src]); towers.push(id); } else if (!l.includes(src)) l.push(src);
  };
  const towerRef = (ref: string, src: TeachSource) => {
    const id = base.resolve(ref);
    if (id !== null && base.isTower(id)) addTower(id, src);
    else if (!unknownTowers.includes(ref)) unknownTowers.push(ref);
  };
  const addGroup = (raw: string, src: TeachSource) => {
    const g = bare(raw);
    if (g === '' || removeG.has(g)) return;
    const l = groupVia.get(g);
    if (l === undefined) { groupVia.set(g, [src]); groups.push(g); } else if (!l.includes(src)) l.push(src);
  };
  for (const ref of task.links.towers) towerRef(ref, 'task');
  for (const mid of task.methods) {
    const m = ws.methods.find((x) => x.id === mid);
    if (m === undefined) continue;
    for (const ref of m.towers) towerRef(ref, 'method');
    for (const g of m.groups) addGroup(g, 'method');
  }
  for (const g of task.links.groups) addGroup(g, 'task');
  const own = new Set<string>();
  const answers = new Map<string, Set<string>>();
  for (const item of taskItems(ws, task)) {
    if (item.kind !== 'question') continue;
    const id = base.resolve(item.question);
    if (id === null) continue;
    own.add(id);
    const q = base.question(id);
    if (q === null) continue;
    if (q.group !== undefined) {
      addGroup(q.group, 'question');
      if (q.answer !== '') { const s = answers.get(q.group) ?? new Set<string>(); s.add(q.answer); answers.set(q.group, s); }
    }
    for (const a of q.about) if (base.isTower(a)) addTower(a, 'question');
  }
  const kept: string[] = [];
  for (const g of groups) {
    const members = base.members(g);
    if (members.length === 0) { unknownGroups.push(g); continue; }
    kept.push(g);
    for (const m of members) for (const a of base.question(m)?.about ?? []) if (base.isTower(a)) addTower(a, 'group');
  }
  return {
    towers, groups: kept, via, removed: [...removeT, ...[...removeG].map((g) => `group:${g}`)], unknownTowers, unknownGroups, own, answers,
    basics: spec?.basics !== false, ...(spec?.depth === undefined ? {} : { depth: spec.depth }), off: spec?.off === true,
    asks: own.size > 0 || groups.length > 0 || towers.length > 0 || task.links.towers.length > 0
  };
}

/* -- Der Weg: Türme in der Reihenfolge der Voraussetzungen ----------------------------------------------------------------- */

export interface TeachTower {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  /** Von der Aufgabe gebraucht (sonst eine Voraussetzung). */
  readonly needed: boolean;
  /** 0: gebraucht; k: k Schritte unter einem gebrauchten Turm. */
  readonly level: number;
  /** Die gebrauchten Gruppen, deren Basisfragen über diesen Turm sind (die Route lehrt nur sie; leer: den Turm). */
  readonly groups: readonly string[];
  readonly via: readonly TeachSource[];
  /** Die Türme des Weges, die auf ihm aufbauen. */
  readonly for: readonly string[];
}

export interface TeachPathModel {
  readonly towers: readonly TeachTower[];
  /** Gebrauchte Gruppen, deren Fragen über keinen Turm des Weges sind (der Weg lehrt sie nicht). */
  readonly loose: readonly string[];
}

/**
 * DER LERNWEG EINER AUFGABE: die gebrauchten Türme und ihre nicht gekonnten Voraussetzungen, Voraussetzungen zuerst. `mastered`
 * (der Stand des Lernenden; fehlt es: niemand kann etwas — die Vorschau des Autors) hält den Abstieg an einem gekonnten Turm an; ein
 * gebrauchter Turm steht immer da (gekonnt markiert, wieder ansehbar).
 */
export function teachPath(needs: TeachNeeds, base: TeachBase, mastered: (tower: string) => boolean = () => false): TeachPathModel {
  if (needs.off) return { towers: [], loose: [] };
  const needed = new Set(needs.towers);
  const removed = new Set(needs.removed);
  const limit = needs.basics ? needs.depth ?? Number.POSITIVE_INFINITY : 0;
  const placed = new Map<string, { level: number; for: Set<string> }>();
  const order: string[] = [];
  const visiting = new Set<string>();
  const visit = (id: string, level: number, forId: string | null) => {
    const had = placed.get(id);
    if (had !== undefined) { if (forId !== null) had.for.add(forId); had.level = Math.min(had.level, level); return; }
    if (visiting.has(id)) return;
    visiting.add(id);
    /* Ein gekonnter Turm (auch ein gebrauchter): seine Voraussetzungen braucht dieser Lernende nicht mehr. */
    if (!mastered(id)) for (const p of base.needs(id)) {
      if (p === id || removed.has(p) || !base.isTower(p)) continue;
      if (needed.has(p)) visit(p, 0, id);
      else if (level < limit && !mastered(p)) visit(p, level + 1, id);
    }
    visiting.delete(id);
    placed.set(id, { level, for: new Set(forId === null ? [] : [forId]) });
    order.push(id);
  };
  for (const t of needs.towers) visit(t, 0, null);
  const inPath = new Set(order);
  const groupsOf = new Map<string, string[]>();
  const loose: string[] = [];
  for (const g of needs.groups) {
    const about = new Set(base.members(g).flatMap((m) => base.question(m)?.about ?? []).filter((a) => inPath.has(a)));
    if (about.size === 0) { loose.push(g); continue; }
    for (const a of about) { const l = groupsOf.get(a) ?? []; l.push(g); groupsOf.set(a, l); }
  }
  return {
    towers: order.map((id): TeachTower => {
      const p = placed.get(id)!;
      const description = base.description(id);
      return {
        id, label: base.label(id), ...(description === undefined ? {} : { description }), needed: needed.has(id), level: needed.has(id) ? 0 : p.level,
        groups: groupsOf.get(id) ?? [], via: needs.via.get(id) ?? [], for: [...p.for]
      };
    }),
    loose
  };
}

/* -- Die Route eines Turms ------------------------------------------------------------------------------------------------- */

export type RouteFrom = 'flow' | 'explain' | 'about' | 'check';

export interface RouteStep {
  readonly kind: 'slide' | 'question';
  readonly id: string;
  readonly from: RouteFrom;
  /** Nach einer falschen Antwort: die Nachhilfe-Folien des Ablaufs (nur Fragen). */
  readonly help?: readonly string[];
}

export type DropReason = 'owned' | 'answer' | 'finding';
export interface DroppedStep { readonly kind: 'slide' | 'question'; readonly id: string; readonly reason: DropReason }

export interface TeachRoute {
  readonly tower: string;
  readonly groups: readonly string[];
  /** Der Ablauf, dessen Hauptweg die Route trägt (`null`: ohne Ablauf — Erklärungen und Fragen der Basis). */
  readonly flow: string | null;
  readonly steps: readonly RouteStep[];
  readonly dropped: readonly DroppedStep[];
}

/** Die Wache einer Aufgabe: ihre eigenen Fragen und je Gruppe die Antworten, die sie fragt. */
export type TeachGuard = Pick<TeachNeeds, 'own' | 'answers'>;

const MAIN_EXITS = ['next', 'right', 'done', 'out', 'default', 'yes', 'in'];
const STEP_TYPES = new Set(['show', 'question']);
const STOP_TYPES = new Set(['end', 'return', 'handoff', 'restart']);
const MAX_HELP = 6;

const refsOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(str) : [str(v)]).filter((x) => x !== '');

/** Der Hauptweg eines Ablaufs: von `start` über die gewöhnlichen Ausgänge (nie die Nachhilfe), Abschnitte (`subflow`) an Ort und Stelle. */
function mainPath(base: TeachBase, flow: TeachFlow, depth = 0, seenFlows: Set<string> = new Set()): { node: TeachFlowNode; flow: TeachFlow }[] {
  seenFlows.add(flow.id);
  const byId = new Map(flow.nodes.map((n) => [n.id, n] as const));
  const out: { node: TeachFlowNode; flow: TeachFlow }[] = [];
  const seen = new Set<string>();
  let at: string | undefined = flow.start ?? flow.nodes[0]?.id;
  let guard = 0;
  while (at !== undefined && !seen.has(at) && guard < 600) {
    guard += 1;
    seen.add(at);
    const n = byId.get(at);
    if (n === undefined) break;
    if (STEP_TYPES.has(n.type) && n.config.remedial !== true) out.push({ node: n, flow });
    if ((n.type === 'subflow' || n.type === 'each') && depth < 3) {
      const ref = str(n.config.flow);
      const id = ref === '' ? null : base.resolve(ref) ?? ref;
      const inner = id === null ? undefined : base.flows.find((f) => f.id === id);
      if (inner !== undefined && !seenFlows.has(inner.id)) out.push(...mainPath(base, inner, depth + 1, seenFlows));
    }
    if (STOP_TYPES.has(n.type)) break;
    const edges = flow.edges.filter((e) => e.from === n.id && byId.has(e.to));
    const main = MAIN_EXITS.map((x) => edges.find((e) => e.out === x)).find((e) => e !== undefined)
      ?? edges.find((e) => !e.out.startsWith('wrong') && !e.out.startsWith('retry') && byId.get(e.to)?.config.remedial !== true);
    at = main?.to;
  }
  return out;
}

/** Die Nachhilfe nach einer falschen Antwort auf diesen Schritt: die Folien hinter „wrong" (bis zu einem anderen Schritt). */
function helpOf(base: TeachBase, flow: TeachFlow, node: TeachFlowNode): string[] {
  const out: string[] = [];
  /* Nur ein eigener Weg nach einem Fehler: führt „wrong" dorthin, wohin „right" führt, ist es keine Nachhilfe. */
  const right = flow.edges.find((e) => e.from === node.id && e.out === 'right')?.to;
  const seen = new Set<string>(right === undefined ? [] : [right]);
  let at = flow.edges.find((e) => e.from === node.id && e.out === 'wrong')?.to;
  while (at !== undefined && !seen.has(at) && out.length < MAX_HELP) {
    seen.add(at);
    const n = flow.nodes.find((x) => x.id === at);
    if (n === undefined || n.type !== 'show') break;
    for (const r of refsOf(n.config.of)) { const id = base.resolve(r); if (id !== null) out.push(id); }
    at = flow.edges.find((e) => e.from === n.id && e.out === 'next')?.to;
  }
  return [...new Set(out)];
}

/**
 * DIE KÜRZESTE ROUTE DURCH EINEN TURM für diese Gruppen (leer: der ganze Turm) — aus dem, was die Basis lehrt; nie eine Eroberung.
 * `guard`: die Wache der Aufgabe (ihre Fragen, ihre Antworten).
 */
export function teachRoute(base: TeachBase, tower: string, groups: readonly string[], guard: TeachGuard): TeachRoute {
  const dropped = new Map<string, DroppedStep>();
  const drop = (kind: 'slide' | 'question', id: string, reason: DropReason) => { if (!dropped.has(`${kind}:${id}`)) dropped.set(`${kind}:${id}`, { kind, id, reason }); };
  const qOk = (id: string): boolean => {
    const q = base.question(id);
    if (q === null) return false;
    if (guard.own.has(id) || q.bound) { drop('question', id, 'owned'); return false; }
    if (q.group !== undefined && q.answer !== '' && guard.answers.get(q.group)?.has(q.answer) === true) { drop('question', id, 'answer'); return false; }
    return true;
  };
  const sOk = (id: string): boolean => {
    if (base.question(id) !== null) return false;
    if (base.text(id).includes('{{finding:')) { drop('slide', id, 'finding'); return false; }
    return true;
  };
  const relevant = (id: string): boolean => {
    const q = base.question(id);
    if (q === null) return false;
    return groups.length > 0 ? q.group !== undefined && groups.includes(q.group) : q.about.includes(tower);
  };
  const aboutTower = (id: string): boolean => base.towersOf(id).includes(tower);
  const nodeRefs = (n: TeachFlowNode): string[] => refsOf(n.type === 'question' ? (str(n.config.of) !== '' ? n.config.of : n.config.card) : n.config.of)
    .map((r) => base.resolve(r)).filter((x): x is string => x !== null);

  /* Welcher Ablauf: der die gebrauchten Fragen am meisten fragt (seine Einheit ist der Turm: zuerst), sonst der mit den meisten Folien über ihn. */
  let best: { flow: TeachFlow; path: { node: TeachFlowNode; flow: TeachFlow }[]; score: number; slides: number; unit: boolean } | null = null;
  for (const f of base.flows) {
    const path = mainPath(base, f);
    let score = 0;
    let slides = 0;
    for (const { node } of path) for (const id of nodeRefs(node)) {
      if (node.type === 'question' && relevant(id) && base.question(id)?.bound !== true && !guard.own.has(id)) score += 1;
      if (node.type === 'show' && aboutTower(id)) slides += 1;
    }
    if (score === 0 && slides === 0) continue;
    const unit = f.unit !== undefined && (base.resolve(f.unit) ?? f.unit) === tower;
    const rank = (x: { score: number; slides: number; unit: boolean }): number[] => [x.score > 0 ? 1 : 0, x.unit ? 1 : 0, x.score, x.slides];
    const a = rank({ score, slides, unit });
    const b = best === null ? null : rank(best);
    const better = b === null || (() => { for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i]! > b[i]!; return false; })();
    if (better) best = { flow: f, path, score, slides, unit };
  }

  const steps: RouteStep[] = [];
  const have = new Set<string>();
  const push = (s: RouteStep) => { const k = `${s.kind}:${s.id}`; if (!have.has(k)) { have.add(k); steps.push(s); } };
  const explainOf = (qid: string): string[] => (base.question(qid)?.explain ?? []).map((r) => base.resolve(r) ?? r);

  if (best !== null) {
    const path = best.path;
    const kept = new Set<string>();
    for (const { node } of path) if (node.type === 'question') for (const id of nodeRefs(node)) if (relevant(id) && qOk(id)) kept.add(node.id);
    const explained = new Set<string>();
    for (const { node } of path) if (kept.has(node.id)) for (const id of nodeRefs(node)) for (const s of explainOf(id)) explained.add(s);
    const questionAt = path.map(({ node }) => node.type === 'question');
    const nextQuestion = (i: number): number => { for (let j = i + 1; j < path.length; j += 1) if (questionAt[j]) return j; return -1; };
    const prevQuestion = (i: number): number => { for (let j = i - 1; j >= 0; j -= 1) if (questionAt[j]) return j; return -1; };
    const slidesOnly = best.score === 0;
    path.forEach(({ node, flow }, i) => {
      if (node.type === 'question') {
        if (!kept.has(node.id)) return;
        for (const id of nodeRefs(node)) {
          for (const s of explainOf(id)) if (!have.has(`slide:${s}`) && sOk(s)) push({ kind: 'slide', id: s, from: 'explain' });
          const help = helpOf(base, flow, node).filter(sOk);
          push({ kind: 'question', id, from: 'flow', ...(help.length === 0 ? {} : { help }) });
        }
        return;
      }
      const nq = nextQuestion(i);
      const pq = prevQuestion(i);
      for (const id of nodeRefs(node)) {
        const before = nq >= 0 && kept.has(path[nq]!.node.id);
        const after = nq < 0 && pq >= 0 && kept.has(path[pq]!.node.id);
        const take = explained.has(id) || (aboutTower(id) && (before || after || slidesOnly));
        if (take && sOk(id)) push({ kind: 'slide', id, from: 'flow' });
      }
    });
  } else {
    /* Ohne Ablauf: die Erklärungen der gebrauchten Fragen, sonst die Folien über den Turm. */
    const pool = (groups.length > 0 ? groups.flatMap((g) => base.members(g)) : [...base.asking(tower)]).filter((id) => base.question(id) !== null);
    const slides = [...new Set(pool.flatMap(explainOf))];
    for (const s of (slides.length > 0 ? slides : [...base.slidesOf(tower)]).slice(0, 6)) if (sOk(s)) push({ kind: 'slide', id: s, from: slides.length > 0 ? 'explain' : 'about' });
  }

  /* Eine kurze Prüfung: je Gruppe, die die Route nicht fragte, eine Basisfrage (ohne Gruppen: bis zu zwei über den Turm, wenn sie nichts fragte). */
  const asked = new Set(steps.filter((s) => s.kind === 'question').map((s) => base.question(s.id)?.group).filter((g): g is string => g !== undefined));
  if (groups.length > 0) {
    for (const g of groups) {
      if (asked.has(g)) continue;
      const pick = base.members(g).find((id) => qOk(id));
      if (pick !== undefined) { for (const s of explainOf(pick)) if (best !== null && !have.has(`slide:${s}`) && sOk(s)) push({ kind: 'slide', id: s, from: 'explain' }); push({ kind: 'question', id: pick, from: 'check' }); }
    }
  } else if (!steps.some((s) => s.kind === 'question')) {
    for (const id of base.asking(tower).filter((x) => qOk(x)).slice(0, 2)) push({ kind: 'question', id, from: 'check' });
  }
  return { tower, groups: [...groups], flow: best?.flow.id ?? null, steps, dropped: [...dropped.values()] };
}

/** Der Ablauf einer Route (Daten wie ein gespeicherter Ablauf; der gewöhnliche Spieler spielt ihn): Schritte der Reihe nach, Nachhilfe hinter „wrong". */
export function routeFlowData(route: TeachRoute, name: string): Record<string, unknown> {
  const nodes: Record<string, unknown>[] = [];
  const edges: Record<string, unknown>[] = [];
  const edge = (from: string, out: string, to: string) => edges.push({ id: `e${edges.length + 1}`, from, out, to, in: 'in' });
  const ids = route.steps.map((_, i) => `t${i + 1}`);
  route.steps.forEach((s, i) => {
    const id = ids[i]!;
    const next = ids[i + 1] ?? 'end';
    nodes.push({ id, type: s.kind === 'slide' ? 'show' : 'question', x: i * 160, y: 0, config: { of: s.id } });
    if (s.kind === 'slide') { edge(id, 'next', next); return; }
    edge(id, 'right', next);
    const help = s.help ?? [];
    if (help.length === 0) { edge(id, 'wrong', next); return; }
    help.forEach((h, j) => {
      const hid = `${id}h${j + 1}`;
      nodes.push({ id: hid, type: 'show', x: i * 160, y: 120 * (j + 1), config: { of: h, remedial: true } });
      edge(j === 0 ? id : `${id}h${j}`, j === 0 ? 'wrong' : 'next', hid);
    });
    edge(`${id}h${help.length}`, 'next', next);
  });
  nodes.push({ id: 'end', type: 'end', x: route.steps.length * 160, y: 0, config: {} });
  return { name, start: ids[0] ?? 'end', graph: { nodes, edges } };
}

/* -- Der Stand des Lernenden ----------------------------------------------------------------------------------------------- */

/** Die Stelle der Wahl eines Lernwegs (neben `worksheet:<id>`, die sie nie berührt). */
export const TEACH_POSITION = (sheet: string, task: string): string => `teach:${sheet}:${task}`;
/** Die Stelle der Route eines Turms (der Spieler merkt sich dort, wo er steht). */
export const teachRouteId = (sheet: string, task: string, tower: string): string => `teach:${sheet}:${task}:${tower}`;

export const selectEvent = (tower: string, at: number, on: boolean): string => `tc:s|${tower}|${Math.round(at)}|${on ? 1 : 0}`;
export const skipEvent = (tower: string, at: number, on: boolean): string => `tc:k|${tower}|${Math.round(at)}|${on ? 1 : 0}`;
export const learnedEvent = (tower: string, at: number): string => `tc:l|${tower}|${Math.round(at)}`;

export interface TeachState {
  readonly selected: ReadonlyMap<string, { readonly on: boolean; readonly at: number }>;
  readonly skipped: ReadonlyMap<string, { readonly on: boolean; readonly at: number }>;
  /** Der Lernweg eines Turms zu Ende gegangen (der späteste Zeitpunkt). */
  readonly learned: ReadonlyMap<string, number>;
}

/** Der Stand aus der Stelle — je Schlüssel gilt die jüngste Zeile (zwei Geräte: vereinigt, dann die jüngste). */
export function readTeachState(position: FlowPosition | undefined): TeachState {
  const selected = new Map<string, { on: boolean; at: number }>();
  const skipped = new Map<string, { on: boolean; at: number }>();
  const learned = new Map<string, number>();
  for (const line of position?.chapters ?? []) {
    if (!line.startsWith('tc:')) continue;
    const [kind, tower, atRaw, onRaw] = line.slice(3).split('|');
    const at = Number(atRaw);
    if (tower === undefined || tower === '' || !Number.isFinite(at)) continue;
    if (kind === 'l') { learned.set(tower, Math.max(learned.get(tower) ?? 0, at)); continue; }
    const map = kind === 's' ? selected : kind === 'k' ? skipped : null;
    if (map === null) continue;
    const had = map.get(tower);
    if (had === undefined || at > had.at || (at === had.at && onRaw === '1')) map.set(tower, { on: onRaw === '1', at });
  }
  return { selected, skipped, learned };
}

export type TeachStatus = 'mastered' | 'learned' | 'skipped' | 'open';

/**
 * DER STAND EINES TURMS IM LERNWEG. `mastered` kommt aus den Antworten (die Regel der Welt: erobert); übersprungen und gelernt heben es
 * nie. Sonst gilt das jüngere von „übersprungen" und „gelernt"; nichts davon: offen.
 */
export function teachStatus(tower: string, mastered: boolean, st: TeachState): TeachStatus {
  if (mastered) return 'mastered';
  const sk = st.skipped.get(tower);
  const le = st.learned.get(tower);
  if (sk?.on === true && (le === undefined || sk.at > le)) return 'skipped';
  if (le !== undefined) return 'learned';
  return 'open';
}

/** Gewählt? Ausdrücklich gewählt oder abgewählt gilt; sonst: was noch offen ist. */
export function isSelected(tower: string, status: TeachStatus, st: TeachState): boolean {
  const s = st.selected.get(tower);
  return s !== undefined ? s.on : status === 'open';
}

/** Die neue Stelle der Wahl mit diesen Ereignissen (die alten bleiben; `mergePosition` vereinigt über Geräte). */
export function teachPosition(had: FlowPosition | undefined, id: string, events: readonly string[], now: number): FlowPosition {
  return { flow: id, step: '', visited: [], at: Math.round(now), chapters: [...new Set([...(had?.chapters ?? []), ...events])] };
}

/** Eine Zeile des Lernwegs für die Ansicht: der Turm, sein Stand, gewählt. */
export interface TeachRow { readonly tower: TeachTower; readonly status: TeachStatus; readonly selected: boolean }

export function teachRows(path: TeachPathModel, mastered: (tower: string) => boolean, st: TeachState): TeachRow[] {
  return path.towers.map((tower) => {
    const status = teachStatus(tower.id, mastered(tower.id), st);
    return { tower, status, selected: isSelected(tower.id, status, st) };
  });
}

/** Der geführte Weg: die gewählten Türme in der Reihenfolge der Voraussetzungen. */
export const guideOf = (rows: readonly TeachRow[]): string[] => rows.filter((r) => r.selected).map((r) => r.tower.id);

/** Am Ende: was gekonnt, gelernt, übersprungen, noch offen ist (über die gewählten Türme und alle, an denen etwas geschah). */
export function teachSummary(rows: readonly TeachRow[], guided: readonly string[]): Readonly<Record<TeachStatus, readonly TeachTower[]>> {
  const shown = rows.filter((r) => guided.includes(r.tower.id) || r.status !== 'open');
  const of = (s: TeachStatus) => shown.filter((r) => r.status === s).map((r) => r.tower);
  return { mastered: of('mastered'), learned: of('learned'), skipped: of('skipped'), open: of('open') };
}

export interface Prepared { readonly mastered: number; readonly total: number }

/** WIE VORBEREITET: wie viele der gebrauchten Türme gekonnt sind (für die Aufgabenliste). */
export function preparedOf(path: TeachPathModel, mastered: (tower: string) => boolean): Prepared {
  const needed = path.towers.filter((x) => x.needed);
  return { mastered: needed.filter((x) => mastered(x.id)).length, total: needed.length };
}

/* -- Die Prüfung (nur Aufgaben mit "teach") --------------------------------------------------------------------------------- */

/**
 * DIE REGELN DES LERNWEGS — für Import, `check_import`, die Kontrolle der Welt und den Editor (eine Umsetzung). Nur Aufgaben, die
 * "teach" setzen (und es nicht abschalten): ohne "teach" wird der Weg still abgeleitet, und die Wache hält die Antwort trotzdem fern.
 * `ids` sind hier Namen (für den Text).
 */
export function teachProblems(ws: Workspace, base: TeachBase): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  const add = (code: WorkspaceCode, at: string, ids: readonly string[]) => out.push({ code, level: LEVEL_OF[code], at, ids });
  for (const phase of ws.phases) for (const task of phase.tasks) {
    if (task.teach === undefined || task.teach.off === true) continue;
    const needs = teachNeeds(ws, task, base);
    if (needs.unknownTowers.length > 0) add('workspace.teachTowerUnknown', task.id, needs.unknownTowers);
    if (needs.unknownGroups.length > 0) add('workspace.teachGroupUnknown', task.id, needs.unknownGroups);
    const path = teachPath(needs, base);
    const inPath = new Set(path.towers.map((x) => x.id));
    const circles = base.circles.filter(([a, b]) => inPath.has(a) || inPath.has(b)).map(([a, b]) => `${base.label(a)} → ${base.label(b)}`);
    if (circles.length > 0) add('workspace.teachCycle', task.id, [...new Set(circles)]);
    if (path.towers.length === 0) { if (needs.asks) add('workspace.teachNothing', task.id, []); continue; }
    const empty: string[] = [];
    const gives = new Map<string, string>();
    for (const x of path.towers) {
      const route = teachRoute(base, x.id, x.groups, needs);
      if (route.steps.length === 0) empty.push(x.label);
      for (const d of route.dropped) if (d.reason !== 'owned') gives.set(`${d.kind}:${d.id}`, base.label(d.id));
    }
    if (empty.length > 0 || path.loose.length > 0) add('workspace.teachNothing', task.id, [...empty, ...path.loose]);
    if (gives.size > 0) add('workspace.teachGivesAnswer', task.id, [...new Set(gives.values())]);
  }
  return out;
}
