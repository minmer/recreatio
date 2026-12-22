/**
 * 2026-12-13 (X1–X4, documentation/cogita-workspaces/DECISIONS.md) — BELEGE, KRITERIEN, ZUSAMMENSTELLEN — rein, ohne React.
 * <code>
 *   Herkunft     `provenanceTree`: worauf ein Befund beruht, als Kette (Befunde → deren Herkunft …), Kreise abgeschnitten
 *   Kriterien    `evaluateCriteria`: je Kriterium erfüllt oder nicht, aus GEPRÜFTEN Befunden, den eigenen Eingaben, den Antworten und dem
 *                zusammengestellten Ergebnis; Zahlen und Wörter mit derselben Prüfung wie die Fragen (`check.ts`) — nie ein freies Urteil
 *   Ergebnis     `readAssembly` / `placeCard` / `moveCard` / `removeCard`: Karten (geprüfte Befunde, offenes Material) in Abschnitten;
 *                gemerkt als eigener Text `ws:x|~assembly|…` (der jüngste gilt, über Geräte wie jeder eigene Text)
 * </code>
 */

import { checkNumber, checkText, GAP_RULE } from '../check';
import { findUnit } from '../../core/quantities';
import { readNumber } from '../schema';
import type { FlowPosition } from '../learn';
import { DELIVERABLE, deliverableItems, statusOf, taskItems, tasksOf, type Condition, type Criteria, type Finding, type Workspace } from './workspace';
import { assemblyPool, assemblySections, conditionsOf, criteriaOwners, resolveFrom, resourceAvailability, type FromRef } from './workspaceGraph';
import type { WorkspacePlan } from './workspacePlan';
import { nextPosition, textEvent, verifiedValue, type WorkspaceState } from './workspaceState';
import { readVerdictRecord, verdictRecord, type Judgement, type VerdictRecord } from '../../pages/motion/bench/verdict';

/* -- Herkunft ----------------------------------------------------------------------------------------------------------- */

export interface ProvNode {
  readonly ref: FromRef;
  readonly note?: string;
  readonly children: readonly ProvNode[];
  /** Schon weiter oben in dieser Kette (ein Kreis) — nicht weiter verfolgt. */
  readonly loop?: true;
}

/** DIE KETTE DER HERKUNFT eines Befunds (Tiefe begrenzt; ein Befund, der schon oben steht, endet als `loop`). */
export function provenanceTree(w: Workspace, findingId: string, depth = 4): ProvNode[] {
  const walk = (id: string, path: readonly string[], left: number): ProvNode[] => {
    const f = w.findings.find((x) => x.id === id);
    return (f?.from ?? []).map((p): ProvNode => {
      const ref = resolveFrom(w, p);
      const base = { ref, ...(p.note === undefined ? {} : { note: p.note }) };
      if (ref.kind !== 'finding') return { ...base, children: [] };
      if (path.includes(ref.id)) return { ...base, children: [], loop: true };
      return { ...base, children: left <= 1 ? [] : walk(ref.id, [...path, ref.id], left - 1) };
    });
  };
  return walk(findingId, [findingId], depth);
}

/** Befunde, die diesem widersprechen (in beide Richtungen genannt). */
export const conflictsOf = (w: Workspace, id: string): string[] =>
  [...new Set([...(w.findings.find((f) => f.id === id)?.conflicts ?? []), ...w.findings.filter((f) => f.conflicts?.includes(id) === true).map((f) => f.id)])].filter((x) => x !== id);

/* -- Das zusammengestellte Ergebnis ------------------------------------------------------------------------------------- */

export const ASSEMBLY = '~assembly';
export type Assembly = ReadonlyMap<string, readonly string[]>;

/** Die gemerkte Zusammenstellung (nur bekannte Abschnitte und Karten, jede Karte einmal). */
export function readAssembly(w: Workspace, state: WorkspaceState): Map<string, string[]> {
  const sections = assemblySections(w);
  const pool = new Set(assemblyPool(w));
  const out = new Map<string, string[]>(sections.map((s) => [s.id, []]));
  const raw = state.texts.get(ASSEMBLY)?.text;
  if (raw === undefined || raw === '') return out;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return out; }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  const placed = new Set<string>();
  for (const s of sections) {
    const ids = (parsed as Record<string, unknown>)[s.id];
    if (!Array.isArray(ids)) continue;
    for (const id of ids) if (typeof id === 'string' && pool.has(id) && !placed.has(id)) { placed.add(id); out.get(s.id)!.push(id); }
  }
  return out;
}

export const assemblyText = (a: Assembly): string => JSON.stringify(Object.fromEntries([...a.entries()].map(([k, v]) => [k, [...v]])));

const copy = (a: Assembly): Map<string, string[]> => new Map([...a.entries()].map(([k, v]) => [k, [...v]]));

/** Eine Karte in einen Abschnitt (ans Ende; aus einem anderen Abschnitt wird sie herausgenommen). */
export function placeCard(a: Assembly, section: string, id: string): Map<string, string[]> {
  const out = copy(a);
  if (!out.has(section)) return out;
  for (const [k, v] of out) out.set(k, v.filter((x) => x !== id));
  out.get(section)!.push(id);
  return out;
}

export function removeCard(a: Assembly, id: string): Map<string, string[]> {
  const out = copy(a);
  for (const [k, v] of out) out.set(k, v.filter((x) => x !== id));
  return out;
}

/** ↑ (-1) / ↓ (+1) in seinem Abschnitt; am Rand in den Abschnitt davor/danach. */
export function moveCard(a: Assembly, id: string, by: -1 | 1): Map<string, string[]> {
  const out = copy(a);
  const keys = [...out.keys()];
  const si = keys.findIndex((k) => out.get(k)!.includes(id));
  if (si < 0) return out;
  const list = out.get(keys[si]!)!;
  const i = list.indexOf(id);
  const j = i + by;
  if (j >= 0 && j < list.length) { [list[i], list[j]] = [list[j]!, list[i]!]; return out; }
  const next = keys[si + by];
  if (next === undefined) return out;
  list.splice(i, 1);
  if (by < 0) out.get(next)!.push(id); else out.get(next)!.unshift(id);
  return out;
}

/** Passt eine Karte in einen Abschnitt ("accepts": Stände, Arten, "resource"; leer: alles)? */
export function fits(w: Workspace, accepts: readonly string[], id: string): boolean {
  if (accepts.length === 0) return true;
  const f = w.findings.find((x) => x.id === id);
  if (f === undefined) return accepts.includes('resource');
  const st = statusOf(f.status);
  return accepts.includes(f.type) || (st !== null && accepts.includes(st));
}

export interface PoolCard {
  readonly id: string;
  readonly kind: 'finding' | 'resource';
  /** Zu haben: ein Befund geprüft, Material offen. */
  readonly ready: boolean;
}

/** Die Karten zur Wahl, mit „schon zu haben". Nur geprüfte Befunde lassen sich legen (nie eine Eingabe, W5). */
export function poolCards(plan: WorkspacePlan, state: WorkspaceState, ignoreLocks = false): PoolCard[] {
  const res = resourceAvailability(plan.ws, state.done);
  return assemblyPool(plan.ws).flatMap((id): PoolCard[] => {
    if (plan.ws.findings.some((f) => f.id === id)) return [{ id, kind: 'finding', ready: ignoreLocks || verifiedValue(plan, state, id) !== null }];
    const r = res.get(id);
    return r === undefined ? [] : [{ id, kind: 'resource', ready: ignoreLocks || r.state === 'available' }];
  });
}

/** Ist die Zusammenstellung abgabebereit (jeder Abschnitt mit seinem "min", keiner über "max")? */
export function assemblyReady(w: Workspace, a: Assembly): boolean {
  return assemblySections(w).every((s) => { const n = a.get(s.id)?.length ?? 0; return n >= (s.min ?? 0) && (s.max === undefined || n <= s.max); });
}

/** Die neue Stelle mit der Zusammenstellung (gemerkt bei jeder Änderung). */
export const positionAssembly = (plan: WorkspacePlan, had: FlowPosition | undefined, a: Assembly, now: number, ref?: string): FlowPosition =>
  nextPosition(plan, had, { events: [textEvent(ASSEMBLY, now, assemblyText(a))], now, ...(ref === undefined ? {} : { ref }) });

/* -- Kriterien ---------------------------------------------------------------------------------------------------------- */

/** Wörter zum Vergleich: klein, ohne Zeichen über den Buchstaben, Satzzeichen als Leerraum. */
const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0142/g, 'l').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const KEYWORD_RULE = { ...GAP_RULE, threshold: 0.8 };

/** Nennt der Text das Wort (eine der Formen "a|b")? Genau, sonst ähnlich geschrieben wie bei einer Textfrage (`checkText`). */
export function mentions(textIn: string, keyword: string): boolean {
  const words = plain(textIn).split(' ').filter((x) => x !== '');
  const hay = ` ${words.join(' ')} `;
  return keyword.split('|').map(plain).filter((x) => x !== '').some((alt) => {
    if (hay.includes(` ${alt} `) || (alt.length >= 5 && hay.includes(alt))) return true;
    const n = alt.split(' ').length;
    if (alt.length < 5) return false;
    for (let i = 0; i + n <= words.length; i += 1) if (checkText([alt], words.slice(i, i + n).join(' '), KEYWORD_RULE).correct) return true;
    return false;
  });
}

/** Liegt die eingegebene Zahl im Bereich (mit Einheit wie eine Zahlfrage; einseitig offen mit `null`)? */
export function inRange(given: string, range: readonly [number | null, number | null], unit?: string): boolean {
  const [lo, hi] = range;
  if (lo !== null && hi !== null) {
    const kind = findUnit(unit)?.kinds[0];
    return checkNumber({ values: [(lo + hi) / 2], tolerance: (hi - lo) / 2, relative: false, ...(unit === undefined ? {} : { unit }), ...(kind === undefined ? {} : { quantity: kind }) }, given).correct;
  }
  const n = readNumber(given);
  return n !== null && (lo === null || n >= lo - 1e-9) && (hi === null || n <= hi + 1e-9);
}

export interface CriterionResult {
  readonly id: string;
  readonly name: string;
  readonly met: boolean;
  readonly weight: number;
  readonly required: boolean;
  /** Die Rückmeldung, die zu "erfüllt"/"nicht erfüllt" passt. */
  readonly feedback?: string;
}

export interface CriteriaResult {
  readonly owner: string;
  readonly results: readonly CriterionResult[];
  readonly met: number;
  readonly metWeight: number;
  readonly totalWeight: number;
  readonly passed: boolean;
  /** Ausgewertet: die Aufgabe ist erledigt / das Ergebnis abgegeben. */
  readonly evaluated: boolean;
}

interface EvalCtx {
  readonly plan: WorkspacePlan;
  readonly state: WorkspaceState;
  readonly owner: string;
  readonly assembly: Assembly;
  readonly text: string;
}

const ownValueText = (x: EvalCtx, f: Finding): string | null => {
  const sub = x.state.submissions.get(f.id);
  if (sub !== undefined) return sub.text;
  const v = verifiedValue(x.plan, x.state, f.id)?.value;
  if (v === undefined) return null;
  return v.type === 'number' ? (v.value === null ? v.text : `${v.value}${v.unit === undefined ? '' : ` ${v.unit}`}`) : v.type === 'choice' ? v.choices.join(', ') : v.text;
};

function holds(x: EvalCtx, c: Condition): boolean {
  const ws = x.plan.ws;
  if (c.finding !== undefined) {
    const f = ws.findings.find((y) => y.id === c.finding);
    if (f === undefined || verifiedValue(x.plan, x.state, f.id) === null) return false;
    if (c.grade === 'right' && x.state.submissions.get(f.id)?.grade !== 'right') return false;
    const own = ownValueText(x, f);
    if (c.range !== undefined && (own === null || !inRange(own, c.range, c.unit ?? f.unit))) return false;
    if (c.keywords !== undefined && !keywordsHold(own ?? '', c.keywords)) return false;
  } else if (c.keywords !== undefined && !keywordsHold(x.text, c.keywords)) return false;
  if (c.item !== undefined || c.question !== undefined) {
    const task = tasksOf(ws).find((k) => k.id === x.owner);
    const items = x.owner === DELIVERABLE ? deliverableItems(ws) : task === undefined ? [] : taskItems(ws, task);
    const key = c.item ?? items.find((i) => i.kind === 'question' && i.question === c.question)?.key;
    const m = key === undefined ? undefined : x.state.marks.get(`${x.owner}|${key}`);
    if (m === undefined || m.best === 'wrong' || (c.independent === true && m.first !== 'independent')) return false;
  }
  if (c.assembled !== undefined) {
    const placed = c.assembled.section === undefined ? [...x.assembly.values()].flat() : x.assembly.get(c.assembled.section) ?? [];
    if (c.assembled.ids.filter((id) => placed.includes(id)).length < c.assembled.min) return false;
  }
  if (c.before !== undefined) {
    const order = [...x.assembly.values()].flat();
    const [a, b] = c.before;
    if (!order.includes(a) || !order.includes(b) || order.indexOf(a) > order.indexOf(b)) return false;
  }
  if (c.any !== undefined && c.any.length > 0 && !c.any.some((alt) => holds(x, alt))) return false;
  if (c.goal !== undefined && !goalHolds(goalRecord(x.state, c.goal), c)) return false;
  return true;
}

/* -- 2026-12-22 (order §7.5): what was done on the bench reaches the criteria -------------------------------------------------------- */

/** Der eigene Text, unter dem das letzte „Prüfen“ einer Frage auf der Werkbank liegt (der jüngste gilt, über Geräte). */
export const goalKey = (question: string): string => `~goal:${question}`;

/** Was das „Prüfen“ einer Frage auf der Werkbank erreicht hat (`keptRecord`: erfüllt bleibt erfüllt) — `null`: noch keines. */
export const goalRecord = (state: WorkspaceState, question: string): VerdictRecord | null => readVerdictRecord(state.texts.get(goalKey(question))?.text);

/**
 * Das „Prüfen“ festhalten (die Werkbank ruft es; Punkte und Zeilen erreichen so `weight`, `required`, `minimum`, `score`). Mit dem Stand
 * `state` bleibt, was schon erfüllt war (`keptRecord`, order §9.1: done stays done).
 */
export const goalEvent = (question: string, judgement: Judgement, at: number, state?: WorkspaceState | null): string =>
  textEvent(goalKey(question), at, JSON.stringify(keptRecord(state == null ? null : goalRecord(state, question), verdictRecord(judgement))));

/**
 * ERFÜLLT BLEIBT ERFÜLLT (order §9.1): baut der Lernende weiter und gilt etwas von vorher nicht mehr, bleibt die Zeile richtig, die
 * Punkte fallen nicht, eine erfüllte Aufgabe bleibt erfüllt. Das Ganze sieht die letzte Aufgabe mit ihrer eigenen Frage an.
 */
export function keptRecord(before: VerdictRecord | null, now: VerdictRecord): VerdictRecord {
  if (before === null) return now;
  const lines: Record<string, VerdictRecord['lines'][string]> = { ...now.lines };
  for (const [k, v] of Object.entries(before.lines)) if (v === 'right' || (v === 'close' && now.lines[k] !== 'right')) lines[k] = v;
  return { lines, points: Math.max(before.points, now.points), of: now.of, bonus: Math.max(before.bonus, now.bonus), done: before.done || now.done, state: now.state };
}

/** Gilt eine Bedingung `goal` für das, was das „Prüfen“ erreicht hat: die Zeile richtig (oder fast, mit `verdict: close`), genug Punkte, sonst die Aufgabe erfüllt? */
export function goalHolds(record: VerdictRecord | null, c: Pick<Condition, 'line' | 'points' | 'verdict'>): boolean {
  if (record === null) return false;
  if (c.line !== undefined) {
    const v = record.lines[c.line];
    if (v !== 'right' && !(c.verdict === 'close' && v === 'close')) return false;
  }
  if (c.points !== undefined && record.points + record.bonus < c.points - 1e-9) return false;
  return c.line !== undefined || c.points !== undefined || record.done;
}

const keywordsHold = (textIn: string, k: { readonly words: readonly string[]; readonly min: number }): boolean =>
  k.words.filter((w) => mentions(textIn, w)).length >= Math.max(1, k.min);

/** Ist das Ergebnis nach seiner Regel bestanden (alle "required", "minimum" Stück, Anteil "score" der Gewichte; ohne Regel: alle)? */
export function criteriaPassed(c: Criteria, results: readonly CriterionResult[]): boolean {
  if (results.some((r) => r.required && !r.met)) return false;
  const met = results.filter((r) => r.met);
  const total = results.reduce((s, r) => s + r.weight, 0);
  const metWeight = met.reduce((s, r) => s + r.weight, 0);
  if (c.minimum === undefined && c.score === undefined) return met.length === results.length;
  return met.length >= (c.minimum ?? 0) && (c.score === undefined || (total > 0 && metWeight / total >= c.score - 1e-9));
}

/** DIE KRITERIEN EINES TEILS, ausgewertet (eine Aufgabe oder `~deliverable`); `null`: der Teil hat keine. */
export function evaluateCriteria(plan: WorkspacePlan, state: WorkspaceState, owner: string): CriteriaResult | null {
  const c = criteriaOwners(plan.ws).find((x) => x.owner === owner)?.criteria;
  if (c === undefined) return null;
  const x: EvalCtx = { plan, state, owner, assembly: readAssembly(plan.ws, state), text: state.texts.get(DELIVERABLE)?.text ?? state.texts.get(`${DELIVERABLE}:draft`)?.text ?? '' };
  const results = c.list.map((k): CriterionResult => {
    const met = holds(x, k.when);
    const feedback = met ? k.met : k.unmet;
    return { id: k.id, name: k.name, met, weight: k.weight, required: k.required, ...(feedback === undefined ? {} : { feedback }) };
  });
  const met = results.filter((r) => r.met);
  return {
    owner, results, met: met.length, metWeight: met.reduce((s, r) => s + r.weight, 0), totalWeight: results.reduce((s, r) => s + r.weight, 0),
    passed: criteriaPassed(c, results), evaluated: state.done.has(owner)
  };
}

/** Alle Kriterien des Raums (für die Bewertung), in der Reihenfolge der Teile. */
export const criteriaAssessment = (plan: WorkspacePlan, state: WorkspaceState): CriteriaResult[] =>
  criteriaOwners(plan.ws).map((o) => evaluateCriteria(plan, state, o.owner)!).filter((r) => r !== null);

/** Die Bedingungen eines Kriteriums flach (für Anzeigen im Schlüssel). */
export { conditionsOf };
