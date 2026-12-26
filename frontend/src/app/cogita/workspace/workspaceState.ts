/**
 * 2026-12-13 — WAS EIN LERNENDER IM ARBEITSRAUM HINTERLÄSST (documentation/cogita-workspaces/DESIGN.md §5) — rein. Kein neuer Speicher:
 * die Stelle `worksheet:<id>` (wie bisher) trägt alles, und `mergePosition` vereinigt sie über Geräte (nur wachsend):
 * <code>
 *   visited    erledigte Aufgaben (wie bisher) und `~deliverable`
 *   step       die nächste offene Aufgabe (wie bisher)
 *   done       alles Lösbare erledigt — und das Ergebnis, wenn es eines gibt
 *   chapters   Ereignisse, je eine Zeile (nur wachsend, je Schlüssel gilt die jüngste):
 *                ws:s|<befund>|<ms>|<r|w|p|o>|<eingabe>     eingereicht (r richtig, w falsch, p teils, o ohne Schlüssel)
 *                ws:m|<aufgabe>|<stück>|<ms>|<i|a|w>         eine Frage beantwortet: selbständig / mit Hilfe / falsch
 *                ws:h|<aufgabe>|<n>                          so viele Hinweise der Aufgabe aufgedeckt
 *                ws:x|<schlüssel>|<ms>|<text>                ein eigener Text (das Ergebnis `~deliverable`, Notizen); `~goal:<frage>`, was
 *                                                            ein „Prüfen“ auf der Werkbank erreichte: alle Abschriften vereinigt, nie schwächer
 *                ws:d|<aufgabe>                              erledigt — wie `visited`, aber vereinigt (`visited` nimmt beim Zusammenführen
 *                                                            die jüngere Stelle; zwei Geräte ohne Netz verlören sonst eine Aufgabe)
 *                ws:l|… und ws:e|…                           (2026-12-26) die Stufe eines Versuchs und was darin geschah: `taskLevels.ts`
 * </code>
 * EINGEREICHT ≠ GEPRÜFT: eine Eingabe steht nur im Heft (mit ihrer Bewertung); weiter gegeben wird der geprüfte Wert — der Schlüssel,
 * oder bei `verify: "own"` die eigene Antwort, wenn sie richtig war. Ein Fehler in Aufgabe 1 läuft so nie in Aufgabe 2 weiter.
 */

import { sigText } from '../../pages/motion/scene/numbers';
import { mergedRecord, type RecordCopy } from '../../pages/motion/bench/verdict';
import type { FlowPosition } from '../learn';
import { DELIVERABLE, readFindingValue, type Finding, type FindingValue } from './workspace';
import { findingReady, resolveNeed, taskAvailability, type Availability } from './workspaceGraph';
import { askedItems, planOf, type WorkspacePlan } from './workspacePlan';
import { levelEvent, levelOfTry, tryEvidence } from './taskLevels';

/** Die Stelle eines Arbeitsraums beim Lernenden — dieselbe wie `worksheet/worksheetModel.ts` `WORKSHEET_POSITION`. */
export const WORKSPACE_POSITION = (id: string): string => `worksheet:${id}`;

/* -- Ereignisse --------------------------------------------------------------------------------------------------------- */

export type Grade = 'right' | 'wrong' | 'partly' | 'open';
export type Mark = 'independent' | 'assisted' | 'wrong';

const GRADE_CODE: Readonly<Record<Grade, string>> = { right: 'r', wrong: 'w', partly: 'p', open: 'o' };
const GRADE_OF: Readonly<Record<string, Grade>> = { r: 'right', w: 'wrong', p: 'partly', o: 'open' };
const MARK_CODE: Readonly<Record<Mark, string>> = { independent: 'i', assisted: 'a', wrong: 'w' };
const MARK_OF: Readonly<Record<string, Mark>> = { i: 'independent', a: 'assisted', w: 'wrong' };

/** So lang darf eine Eingabe im Heft sein (wie `AnswerRecord.given`), ein eigener Text (Bericht). */
export const SUBMIT_MAX = 400;
export const TEXT_MAX = 4000;
/** 2026-12-23 (WB-VERDICT-15) — the own texts under which a Check on the bench keeps its record (`workspaceEvidence.ts` `goalKey`). */
export const GOAL_TEXT = '~goal:';

const clean = (s: string, max: number): string => s.replace(/\r\n?/g, '\n').slice(0, max);

/** Was gegeben wurde, als Text (eine Liste mit Kommas, ein Objekt als JSON). */
export function givenText(given: unknown): string {
  if (typeof given === 'string') return given;
  if (typeof given === 'number' || typeof given === 'boolean') return String(given);
  if (Array.isArray(given)) return given.map(givenText).join(', ');
  if (given === undefined || given === null) return '';
  try { return JSON.stringify(given); } catch { return ''; }
}

/** Die Bewertung aus einem Ergebnis von `checkCard` (`open`: eine Frage ohne richtige Antwort). */
export const gradeOf = (o: { readonly correct: boolean; readonly correctness: number }, open = false): Grade =>
  (open ? 'open' : o.correct ? 'right' : o.correctness > 0 ? 'partly' : 'wrong');

export const submitEvent = (finding: string, at: number, grade: Grade, given: unknown): string => `ws:s|${finding}|${Math.round(at)}|${GRADE_CODE[grade]}|${clean(givenText(given), SUBMIT_MAX)}`;
export const markEvent = (task: string, item: string, at: number, mark: Mark): string => `ws:m|${task}|${item}|${Math.round(at)}|${MARK_CODE[mark]}`;
export const hintEvent = (task: string, n: number): string => `ws:h|${task}|${Math.max(0, Math.round(n))}`;
export const doneEvent = (task: string): string => `ws:d|${task}`;
export const textEvent = (key: string, at: number, text: string): string => `ws:x|${key}|${Math.round(at)}|${clean(text, TEXT_MAX)}`;

/**
 * WIE EINE FRAGE AUSGING. Selbständig: richtig beim ersten Versuch, ohne Hinweis der Frage (`hints`), ohne Hinweis der Aufgabe, ohne
 * Hilfe nach einem Fehler, ohne Lösung (`helped`). Mit Hilfe: richtig, aber nicht so. Sonst falsch.
 */
export function stageMark(x: { readonly correct: boolean; readonly hints?: number; readonly tries?: number; readonly helped?: boolean }): Mark {
  if (!x.correct) return 'wrong';
  return (x.tries ?? 1) <= 1 && (x.hints ?? 0) === 0 && x.helped !== true ? 'independent' : 'assisted';
}

/* -- Der Stand ---------------------------------------------------------------------------------------------------------- */

export interface Submission {
  readonly finding: string;
  readonly at: number;
  readonly grade: Grade;
  readonly text: string;
  /** Wie oft eingereicht (alle Geräte). */
  readonly count: number;
}

export interface ItemMarks {
  /** Der erste Versuch (zählt für „selbständig"). */
  readonly first: Mark;
  /** Der beste (zählt für „richtig, mit Hilfe"). */
  readonly best: Mark;
  readonly tries: number;
  readonly at: number;
}

export interface WorkspaceState {
  readonly done: ReadonlySet<string>;
  readonly finished: boolean;
  readonly step: string | null;
  readonly at: number;
  /** Je Befund die jüngste Eingabe. */
  readonly submissions: ReadonlyMap<string, Submission>;
  /** Je `<aufgabe>|<stück>`. */
  readonly marks: ReadonlyMap<string, ItemMarks>;
  readonly hints: ReadonlyMap<string, number>;
  readonly texts: ReadonlyMap<string, { readonly text: string; readonly at: number }>;
}

const RANK: Readonly<Record<Mark, number>> = { wrong: 0, assisted: 1, independent: 2 };

/** Der Stand aus der Stelle (fehlt sie: nichts getan). Unbekannte Zeilen in `chapters` bleiben unbeachtet. */
export function readWorkspaceState(position: FlowPosition | undefined): WorkspaceState {
  const submissions = new Map<string, Submission>();
  const marks = new Map<string, ItemMarks>();
  const hints = new Map<string, number>();
  const texts = new Map<string, { text: string; at: number }>();
  const records = new Map<string, RecordCopy[]>();
  const tries = new Map<string, { at: number; mark: Mark }[]>();
  const done = new Set(position?.visited ?? []);
  for (const line of position?.chapters ?? []) {
    if (!line.startsWith('ws:')) continue;
    const parts = line.slice(3).split('|');
    const kind = parts[0];
    if (kind === 's' && parts.length >= 5) {
      const at = Number(parts[2]);
      const grade = GRADE_OF[parts[3]!];
      if (!Number.isFinite(at) || grade === undefined) continue;
      const had = submissions.get(parts[1]!);
      const one: Submission = { finding: parts[1]!, at, grade, text: parts.slice(4).join('|'), count: (had?.count ?? 0) + 1 };
      submissions.set(one.finding, had === undefined || had.at <= at ? one : { ...had, count: one.count });
    } else if (kind === 'm' && parts.length >= 5) {
      const at = Number(parts[3]);
      const mark = MARK_OF[parts[4]!];
      if (!Number.isFinite(at) || mark === undefined) continue;
      const key = `${parts[1]}|${parts[2]}`;
      tries.set(key, [...(tries.get(key) ?? []), { at, mark }]);
    } else if (kind === 'h' && parts.length >= 3) {
      const n = Number(parts[2]);
      if (Number.isFinite(n)) hints.set(parts[1]!, Math.max(hints.get(parts[1]!) ?? 0, n));
    } else if (kind === 'd' && parts.length >= 2) {
      done.add(parts.slice(1).join('|'));
    } else if (kind === 'x' && parts.length >= 4) {
      const at = Number(parts[2]);
      if (!Number.isFinite(at)) continue;
      const key = parts[1]!;
      const text = parts.slice(3).join('|');
      if (key.startsWith(GOAL_TEXT)) {
        const copies = records.get(key);
        if (copies === undefined) records.set(key, [{ text, at }]); else copies.push({ text, at });
        continue;
      }
      const had = texts.get(key);
      if (had === undefined || had.at <= at) texts.set(key, { text, at });
    }
  }
  /* 2026-12-23 (WB-VERDICT-15) — the records of a Check meet here from every device and every Check: merged (`mergedRecord`), never
     the youngest alone, so a stale device's weaker Check cannot undo what another one reached; a copy that cannot be read never
     replaces a readable one (none readable: the youngest, which reads as no record). */
  for (const [key, copies] of records) {
    const merged = mergedRecord(copies);
    texts.set(key, merged === null ? copies.reduce((a, b) => (b.at >= a.at ? b : a)) : { text: JSON.stringify(merged.record), at: merged.at });
  }
  for (const [key, list] of tries) {
    const sorted = list.slice().sort((a, b) => a.at - b.at);
    const best = sorted.reduce((b, x) => (RANK[x.mark] > RANK[b] ? x.mark : b), sorted[0]!.mark);
    marks.set(key, { first: sorted[0]!.mark, best, tries: sorted.length, at: sorted[sorted.length - 1]!.at });
  }
  return {
    done, finished: position?.done === true, step: position?.step ?? null, at: position?.at ?? 0,
    submissions, marks, hints, texts
  };
}

/** Was nötig ist, damit der Raum fertig ist: jede lösbare Aufgabe, und das Ergebnis, wenn es eines gibt, das man abgeben kann. */
export function requiredOf(plan: WorkspacePlan): string[] {
  return [...plan.tasks.filter((p) => p.answerable).map((p) => p.id), ...(plan.deliverable?.answerable === true ? [DELIVERABLE] : [])];
}

/**
 * DIE NEUE STELLE (die Stellen wachsen nur — `mergePosition`): `finished` kommt zu den erledigten; `events` gehen als `chapters` mit
 * (nur die neuen — die alten vereinigt `mergePosition`). `done`, wenn alles aus `requiredOf` erledigt ist. Die nächste Aufgabe: die erste
 * offene (nicht zu) in der Reihenfolge des Dokuments, sonst die erste unerledigte. Für einen alten Arkusz: genau `positionAfter`.
 * `plan` ist der GANZE Raum (eine Phase allein schliesst ihn nicht ab).
 */
export function nextPosition(plan: WorkspacePlan, had: FlowPosition | undefined, change: { readonly finished?: string; readonly events?: readonly string[]; readonly now: number; readonly ref?: string }): FlowPosition {
  const known = readWorkspaceState(had).done;
  const visited = [...new Set([...(had?.visited ?? []), ...known, ...(change.finished === undefined ? [] : [change.finished])])];
  const required = requiredOf(plan);
  const done = had?.done === true || (required.length > 0 && required.every((id) => visited.includes(id)));
  const doneSet = new Set(visited);
  const avail = taskAvailability(plan.ws, doneSet);
  const open = required.filter((id) => !doneSet.has(id));
  const next = open.find((id) => avail.get(id)?.state === 'available') ?? open[0] ?? change.finished ?? had?.step ?? required[0] ?? '';
  /* Ein alter Arkusz ohne eigene Ereignisse bekommt keine (seine Stelle bleibt genau die von `positionAfter`). */
  const noted = change.finished !== undefined && (plan.ws.extended || (change.events?.length ?? 0) > 0);
  /* 2026-12-26 — the first time a task is done is its first counted try: its level is kept with it (`taskLevels.ts`). */
  const first = noted && change.finished !== DELIVERABLE && !known.has(change.finished!)
    ? [levelEvent(change.finished!, change.now, levelOfTry(tryEvidence({ chapters: [...(had?.chapters ?? []), ...(change.events ?? [])] }, change.finished!)))] : [];
  const events = [...new Set([...(change.events ?? []), ...(noted ? [doneEvent(change.finished!)] : []), ...first])];
  return {
    flow: WORKSPACE_POSITION(plan.ws.id), step: next, visited, at: change.now, ...(done ? { done: true } : {}), ...(change.ref === undefined ? {} : { ref: change.ref }),
    ...(events.length === 0 ? {} : { chapters: events })
  };
}

export interface WorkspaceProgress {
  readonly done: ReadonlySet<string>;
  readonly next: string | null;
  readonly finished: boolean;
  /** Je Aufgabe (und `~deliverable`) zu / offen / erledigt mit den Gründen. */
  readonly tasks: ReadonlyMap<string, Availability>;
}

/** Der Überblick (wie `sheetProgress`, dazu die Zustände des Graphen). */
export function workspaceProgress(plan: WorkspacePlan, state: WorkspaceState): WorkspaceProgress {
  const required = requiredOf(plan);
  const tasks = taskAvailability(plan.ws, state.done);
  const open = required.filter((id) => !state.done.has(id));
  return {
    done: state.done, tasks, next: open.find((id) => tasks.get(id)?.state === 'available') ?? null,
    finished: state.finished || (required.length > 0 && open.length === 0)
  };
}

/* -- Das Heft: eingereicht und geprüft ---------------------------------------------------------------------------------- */

export interface Verified {
  readonly value: FindingValue;
  /** `key`: der Wert des Schlüssels; `own`: die eigene, richtige Antwort (oder eine offene Frage ohne Schlüssel). */
  readonly source: 'key' | 'own';
}

export interface NotebookEntry {
  readonly finding: Finding;
  /** zu (die Aufgabe ist noch zu) · offen · eingereicht (Aufgabe nicht fertig) · geprüft (Aufgabe erledigt). */
  readonly state: 'locked' | 'open' | 'submitted' | 'verified';
  readonly submitted?: Submission;
  readonly verified?: Verified;
}

/**
 * DER GEPRÜFTE WERT — was nachfolgende Aufgaben sehen. Erst, wenn die Aufgabe des Befunds erledigt ist. `verify: "key"`: der Schlüssel;
 * `own`: die eigene Eingabe, wenn sie richtig war, sonst der Schlüssel. Ohne Schlüssel (eine offene Frage): die eigene Eingabe.
 */
export function verifiedValue(plan: WorkspacePlan, state: WorkspaceState, findingId: string): Verified | null {
  const pf = plan.findings.get(findingId);
  if (pf === undefined || !findingReady(pf.finding, state.done)) return null;
  const sub = state.submissions.get(findingId);
  const own = sub === undefined ? undefined : readFindingValue(pf.finding.type, sub.text, pf.finding.unit ?? (pf.key?.type === 'number' ? pf.key.unit : undefined));
  if (pf.key === null) return own === undefined ? null : { value: own, source: 'own' };
  if (pf.finding.verify === 'own' && sub?.grade === 'right' && own !== undefined) return { value: own, source: 'own' };
  return { value: pf.key, source: 'key' };
}

/** Das ganze Heft in der Reihenfolge der Befunde. */
export function notebook(plan: WorkspacePlan, state: WorkspaceState): NotebookEntry[] {
  const avail = taskAvailability(plan.ws, state.done);
  return plan.ws.findings.map((f): NotebookEntry => {
    const submitted = state.submissions.get(f.id);
    const verified = verifiedValue(plan, state, f.id);
    const st = verified !== null || findingReady(f, state.done) ? 'verified' : submitted !== undefined ? 'submitted' : avail.get(f.task)?.state === 'locked' ? 'locked' : 'open';
    return { finding: f, state: st, ...(submitted === undefined ? {} : { submitted }), ...(verified === null ? {} : { verified }) };
  });
}

/**
 * WAS EINE AUFGABE BEKOMMT: die Befunde, die sie braucht (direkt in "needs", und die der Aufgaben in "needs"), jeweils mit dem
 * GEPRÜFTEN Wert — nie die Eingabe.
 */
export function inputsFor(plan: WorkspacePlan, state: WorkspaceState, taskId: string): { finding: Finding; verified: Verified | null }[] {
  const needs = taskId === DELIVERABLE ? [...(plan.ws.deliverable?.needs ?? []), ...(plan.ws.deliverable?.findings ?? [])] : (plan.ws.phases.flatMap((p) => p.tasks).find((k) => k.id === taskId)?.needs ?? []);
  const ids: string[] = [];
  for (const n of needs) {
    const r = resolveNeed(plan.ws, n);
    if (r.kind === 'finding') ids.push(r.id);
    if (r.kind === 'task') ids.push(...plan.ws.findings.filter((f) => f.task === r.id).map((f) => f.id));
  }
  return [...new Set(ids)].map((id) => ({ finding: plan.findings.get(id)!.finding, verified: verifiedValue(plan, state, id) }));
}

/** 2026-12-21 (A5) — three significant digits, never more than four, the decimal sign of the language (notebook, statements, deliverable). */
const num = (v: number): string => sigText(v);

/** 2026-12-21 (A5) — an answer as it is shown: a plain number (a value taken from a scene) as `num` says it, any other text as it is. */
export const shownText = (text: string): string => (/^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(text) ? num(Number(text)) : text);

/** Ein Wert in Worten („9,81 m/s²", „kwas, zasada", „s. 23, w. 4–6"). */
export function findingText(v: FindingValue): string {
  switch (v.type) {
    case 'number': { const n = v.value === null ? v.text : num(v.value); return v.unit === undefined || v.unit === '' ? n : `${n} ${v.unit}`; }
    case 'choice': return v.choices.join(', ');
    case 'evidence': {
      const where = v.passage === undefined ? '' : [v.passage.locator, v.lines === undefined || v.lines.length === 0 ? '' : v.lines.join(', ')].filter((x) => x !== '').join(' · ');
      return [v.text, where].filter((x) => x !== '').join(' — ');
    }
    default: return v.text;
  }
}

/** `{{finding:<id>}}` im Text einer Aufgabe → der geprüfte Wert (noch keiner: `pending`). */
export function withFindings(text: string, plan: WorkspacePlan, state: WorkspaceState, pending = '…'): string {
  return text.replace(/\{\{finding:([^}|]+)\}\}/g, (_, id: string) => { const v = verifiedValue(plan, state, id.trim()); return v === null ? pending : findingText(v.value); });
}

/* -- Bewertung: selbständig und mit Hilfe ------------------------------------------------------------------------------- */

export type TaskResult = 'open' | 'unrated' | 'independent' | 'assisted' | 'partly' | 'wrong';

/** Wo eine Aufgabe weitergeht: die erste Frage ohne Antwort (`complete: "correct"`: ohne richtige) — `null`: alle durch. */
export function resumeAt(plan: WorkspacePlan, state: WorkspaceState, taskId: string): string | null {
  const p = planOf(plan, taskId);
  if (p === undefined) return null;
  for (const c of askedItems(p)) {
    const m = state.marks.get(`${taskId}|${c.key}`);
    if (m === undefined || (p.complete === 'correct' && m.best === 'wrong')) return c.key;
  }
  return null;
}

/** Ist die Aufgabe nach ihrer Regel fertig (jede Frage beantwortet / jede richtig)? Inhalt ohne Fragen: ja. */
export const taskComplete = (plan: WorkspacePlan, state: WorkspaceState, taskId: string): boolean => resumeAt(plan, state, taskId) === null;

/** Wie eine Aufgabe ausging (über ihre Fragen mit Karte; ohne gemerkte Antworten: offen, oder `unrated`, wenn sie erledigt ist). */
export function taskResult(plan: WorkspacePlan, state: WorkspaceState, taskId: string): TaskResult {
  const p = planOf(plan, taskId);
  if (p === undefined) return 'open';
  const marks = askedItems(p).map((c) => state.marks.get(`${taskId}|${c.key}`));
  const got = marks.filter((m): m is ItemMarks => m !== undefined);
  if (got.length === 0) return state.done.has(taskId) ? 'unrated' : 'open';
  if (got.length < marks.length && !state.done.has(taskId)) return 'open';
  if (got.every((m) => m.first === 'independent') && got.length === marks.length) return 'independent';
  if (got.every((m) => m.best !== 'wrong') && got.length === marks.length) return 'assisted';
  return got.some((m) => m.best !== 'wrong') ? 'partly' : 'wrong';
}

export interface Assessment {
  readonly results: ReadonlyMap<string, TaskResult>;
  /** Summe der Gewichte der bewerteten Aufgaben (mit Fragen). */
  readonly total: number;
  readonly independent: number;
  readonly assisted: number;
  readonly partly: number;
  readonly wrong: number;
  readonly open: number;
  /** Anteil selbständig gelöst (0–1); `null`: nichts zu bewerten. */
  readonly independentShare: number | null;
  /** Anteil gelöst, selbständig oder mit Hilfe. */
  readonly solvedShare: number | null;
}

/** DIE BEWERTUNG des ganzen Raums: getrennt, was selbständig und was mit Hilfe gelang (nach Gewicht der Aufgaben). */
export function assessment(plan: WorkspacePlan, state: WorkspaceState): Assessment {
  const results = new Map<string, TaskResult>();
  let total = 0; let independent = 0; let assisted = 0; let partly = 0; let wrong = 0; let open = 0;
  for (const p of [...plan.tasks, ...(plan.deliverable === null ? [] : [plan.deliverable])]) {
    if (askedItems(p).length === 0) continue;
    const r = taskResult(plan, state, p.id);
    results.set(p.id, r);
    const w = p.weight;
    total += w;
    if (r === 'independent') independent += w;
    else if (r === 'assisted') assisted += w;
    else if (r === 'partly') partly += w;
    else if (r === 'wrong') wrong += w;
    else open += w;
  }
  return {
    results, total, independent, assisted, partly, wrong, open,
    independentShare: total === 0 ? null : independent / total, solvedShare: total === 0 ? null : (independent + assisted) / total
  };
}
