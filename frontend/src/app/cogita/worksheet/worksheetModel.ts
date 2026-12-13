/**
 * 2026-12-11 — EIN ARKUSZ, ZWEI FORMEN (documentation/cogita-layers/DESIGN.md §4.4, D15–D20) — rein (ohne React, ohne Speicher):
 * dieselbe Quelle ergibt den Druck (Blatt mit Antwortzeilen, getrennt der Antwortschlüssel) und den Lauf im Telefon.
 * <code>
 *   planSheet      Phasen und Aufgaben, ihre Fragen aufgelöst (`@name` oder Kennung → Karte): Formel, Zwischenwerte, Endwert
 *   stagesFor      was ein Lauf fragt: gelöst = Formel → Zwischenwerte → Endwert; Selbstkontrolle = nur der Endwert (D19)
 *   firstFailing   der erste Schritt, der nicht stimmte (dorthin zielt die Hilfe)
 *   sheetProgress  die Stelle beim Lernenden (`worksheet:<id>`): erledigte Aufgaben, die nächste, ob alles durch ist
 *   printSheet     das Blatt: gemeinsame Daten, Phasen mit Zweck (Farbe), Aufgaben mit Zeilen für die Antwort — NIE eine Lösung
 *   answerKey      der Schlüssel: je Aufgabe die Zwischenwerte, der Endwert, die Formel, die Musterlösung
 * </code>
 * Bewertet wird nicht hier: jede Stufe ist eine gewöhnliche Frage (`checkCard`, Zahl + Einheit mit `quantities.ts`, Toleranz,
 * gültige Ziffern); hier steht nur, welche und in welcher Reihenfolge.
 */

import { fmtNumber, t } from '../../core/i18n';
import type { Card } from '../cardBasics';
import type { FlowPosition } from '../learn';
import type { Phase, Purpose, SharedValue, Worksheet, WorksheetTask } from '../layers/layers';

/** Die Stelle eines Arkusz beim Lernenden (`FlowPosition.flow`) — wie `layerPosition('worksheet', id)` in `wmPaths.ts`. */
export const WORKSHEET_POSITION = (id: string): string => `worksheet:${id}`;

/* -- Auflösen ------------------------------------------------------------------------------------------------------------ */

/** Eine Karte zu einem Verweis einer Aufgabe (`@name` oder Kennung der Frage). */
export type CardLookup = (ref: string) => Card | undefined;

/** Was das Auflösen von der Baza braucht. */
export interface RefSource {
  byImportRef(ref: string, among?: 'entity'): { readonly id: string } | undefined;
  entity(id: string): unknown;
}

/**
 * Die Karten der Aufgaben: zuerst die gebundenen des Arkusz (`lib.contextCards(ws.id)`), dann Basisfragen (`lib.cards()`) —
 * eine Aufgabe darf auch eine Basisfrage nennen (`askableIn`). Fragen mit mehreren Karten: die erste.
 */
export function cardLookup(lib: RefSource, bound: readonly Card[], base: readonly Card[] = []): CardLookup {
  const byEntity = new Map<string, Card>();
  for (const c of [...bound, ...base]) if (c.entity !== undefined && !byEntity.has(c.entity)) byEntity.set(c.entity, c);
  return (ref) => {
    const r = ref.trim();
    if (r === '') return undefined;
    const direct = byEntity.get(r);
    if (direct !== undefined) return direct;
    const id = lib.byImportRef(r.replace(/^@/, ''), 'entity')?.id;
    return id === undefined ? undefined : byEntity.get(id);
  };
}

export type StageKind = 'formula' | 'step' | 'final';

/** Eine Stufe einer Aufgabe: eine Frage. */
export interface Stage {
  readonly kind: StageKind;
  /** Bei `step`: die Stelle unter den Zwischenwerten (0…). */
  readonly index: number;
  readonly label: string;
  readonly ref: string;
  readonly card: Card | null;
}

export interface TaskPlan {
  readonly task: WorksheetTask;
  readonly phase: Phase;
  /** Die Nummer der Aufgabe im ganzen Arkusz (1…), wie im Druck. */
  readonly n: number;
  /** Formel → Zwischenwerte → Endwert (was es gibt). */
  readonly stages: readonly Stage[];
  /** Verweise, zu denen es keine Frage gibt. */
  readonly missing: readonly string[];
}

export interface PhasePlan {
  readonly phase: Phase;
  readonly tasks: readonly TaskPlan[];
}

export interface SheetPlan {
  readonly sheet: Worksheet;
  readonly phases: readonly PhasePlan[];
  readonly tasks: readonly TaskPlan[];
}

/** Die Phasen und Aufgaben (mit `phase`: nur diese Phase — die Nummern bleiben die des ganzen Arkusz). */
export function planSheet(sheet: Worksheet, look: CardLookup, phase?: string): SheetPlan {
  let n = 0;
  const phases: PhasePlan[] = [];
  for (const p of sheet.phases) {
    const tasks = p.tasks.map((task): TaskPlan => {
      n += 1;
      const stages: Stage[] = [];
      const missing: string[] = [];
      const add = (kind: StageKind, index: number, label: string, ref: string) => {
        const card = look(ref) ?? null;
        if (card === null) missing.push(ref);
        stages.push({ kind, index, label, ref, card });
      };
      if (task.formula !== undefined) add('formula', 0, '', task.formula);
      task.steps.forEach((s, i) => add('step', i, s.label, s.question));
      if (task.final !== undefined) add('final', 0, '', task.final);
      return { task, phase: p, n, stages, missing };
    });
    if (phase === undefined || p.id === phase) phases.push({ phase: p, tasks });
  }
  return { sheet, phases, tasks: phases.flatMap((p) => p.tasks) };
}

/** Kann die Aufgabe im Lauf gelöst werden (hat sie eine Frage)? */
export const answerable = (plan: TaskPlan): boolean => plan.stages.some((s) => s.card !== null);

/** Hat die Aufgabe eine Selbstkontrolle (und etwas, womit verglichen wird)? */
export const canSelfCheck = (plan: TaskPlan): boolean => plan.task.selfCheck && plan.stages.some((s) => s.kind !== 'formula' && s.card !== null);

/**
 * WAS EIN LAUF FRAGT. Gelöst: die Formel (Bausteine), die Zwischenwerte der Reihe nach, der Endwert — jede Stufe einzeln.
 * Selbstkontrolle (D19): nur das Ergebnis (der Endwert, ohne ihn der letzte Zwischenwert); danach der Vergleich mit der Lösung.
 * Stufen ohne Frage fallen weg.
 */
export function stagesFor(plan: TaskPlan, selfCheck: boolean): Stage[] {
  const asked = plan.stages.filter((s) => s.card !== null);
  if (!selfCheck) return asked;
  const result = asked.filter((s) => s.kind !== 'formula');
  const last = result.find((s) => s.kind === 'final') ?? result[result.length - 1];
  return last === undefined ? [] : [last];
}

/* -- Ergebnisse --------------------------------------------------------------------------------------------------------- */

export interface StageResult {
  readonly correct: boolean;
  readonly correctness: number;
}

/** Der erste Schritt, der nicht stimmte (die Stelle in `stages`), sonst `null`. */
export function firstFailing(results: readonly (StageResult | null | undefined)[]): number | null {
  const i = results.findIndex((r) => r != null && !r.correct);
  return i < 0 ? null : i;
}

/** Wie eine Aufgabe ausging: alle Stufen richtig · einige · keine. */
export function taskVerdict(results: readonly (StageResult | null | undefined)[]): 'right' | 'partly' | 'wrong' | 'open' {
  const done = results.filter((r): r is StageResult => r != null);
  if (done.length === 0) return 'open';
  if (done.every((r) => r.correct)) return 'right';
  return done.some((r) => r.correct || r.correctness > 0) ? 'partly' : 'wrong';
}

/* -- Stand beim Lernenden ----------------------------------------------------------------------------------------------- */

export interface SheetProgress {
  /** Erledigte Aufgaben (Kennungen). */
  readonly done: ReadonlySet<string>;
  /** Die nächste offene Aufgabe (eine, die man lösen kann) — `null`: alle durch. */
  readonly next: string | null;
  /** Alles durch, was man lösen kann (bleibt, wie `done` einer Erzählung). */
  readonly finished: boolean;
}

/** Der Stand aus der Stelle `worksheet:<id>` (`visited` = erledigte Aufgaben, `step` = die zuletzt offene). */
export function sheetProgress(plan: SheetPlan, position: FlowPosition | undefined): SheetProgress {
  const done = new Set(position?.visited ?? []);
  const open = plan.tasks.filter((p) => answerable(p) && !done.has(p.task.id));
  return { done, next: open[0]?.task.id ?? null, finished: position?.done === true || (plan.tasks.some(answerable) && open.length === 0) };
}

/**
 * Die neue Stelle, nachdem eine Aufgabe erledigt ist (die Stellen wachsen nur — `mergePosition`). `done`, wenn jetzt jede lösbare
 * Aufgabe des GANZEN Arkusz erledigt ist (eine Phase allein schliesst ihn nicht ab).
 */
export function positionAfter(whole: SheetPlan, had: FlowPosition | undefined, task: string, now: number, ref?: string): FlowPosition {
  const visited = [...new Set([...(had?.visited ?? []), task])];
  const all = whole.tasks.filter(answerable).map((p) => p.task.id);
  const done = had?.done === true || (all.length > 0 && all.every((id) => visited.includes(id)));
  const next = all.find((id) => !visited.includes(id)) ?? task;
  return { flow: WORKSHEET_POSITION(whole.sheet.id), step: next, visited, at: now, ...(done ? { done: true } : {}), ...(ref === undefined ? {} : { ref }) };
}

/* -- Was eine Frage verlangt (Schlüssel, Vergleich) --------------------------------------------------------------------- */

const num = (v: number): string => fmtNumber(v, { maximumFractionDigits: 10 });

/** Die richtige Antwort einer Stufe, wie sie im Schlüssel steht („7,6 MN (± 2 %)"); leer, wenn die Form keine hat. */
export function answerText(card: Card | null): string {
  if (card === null) return '';
  const a = card.answer;
  switch (a.form) {
    case 'number': {
      const v = a.values[0];
      if (v === undefined) return '';
      const value = a.unit === '' ? num(v) : `${num(v)} ${a.unit}`;
      if (a.tolerance <= 0) return value;
      return t('cogitaWorksheet.key.tolerance', { value, tolerance: a.relative ? `${num(a.tolerance * 100)} %` : (a.unit === '' ? num(a.tolerance) : `${num(a.tolerance)} ${a.unit}`) });
    }
    case 'build': return a.items.join(a.join === '' ? ' ' : a.join);
    case 'text': return a.accepted[0] ?? '';
    case 'gap': return a.accepted.join(', ');
    case 'one': return a.options[a.correct] ?? '';
    case 'many': return a.correct.map((i) => a.options[i] ?? '').join(', ');
    case 'truefalse': return a.value ? t('cogitaWorksheet.key.true') : t('cogitaWorksheet.key.false');
    case 'order': return a.items.join(' → ');
    case 'date': return a.values[0] ?? '';
    default: return '';
  }
}

/** Die Einheit hinter der Antwortzeile (Zahl), sonst leer. */
export const unitOf = (card: Card | null): string => (card !== null && card.answer.form === 'number' ? card.answer.unit : '');

/** Die Frage in Worten (für Druck und Listen). */
export const promptOf = (card: Card | null): string => (card === null ? '' : card.prompt.map((p) => p.text).join(' ').trim());

/* -- Druck --------------------------------------------------------------------------------------------------------------- */

export interface PrintLine {
  readonly label: string;
  readonly prompt: string;
  readonly unit: string;
}

export interface PrintTask {
  readonly n: number;
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly hints: readonly string[];
  /** Freie Zeilen für die Rechnung. */
  readonly space: number;
  /** Eine Zeile „Wzór:" (die Formel wird auf Papier geschrieben). */
  readonly formula: boolean;
  readonly steps: readonly PrintLine[];
  readonly final: PrintLine | null;
}

export interface PrintPhase {
  readonly id: string;
  readonly name: string;
  readonly purpose: Purpose;
  readonly intro?: string;
  readonly tasks: readonly PrintTask[];
}

export interface PrintSheet {
  readonly name: string;
  readonly subject?: string;
  readonly story?: string;
  readonly data: readonly SharedValue[];
  readonly phases: readonly PrintPhase[];
}

const line = (s: Stage | undefined, label: string): PrintLine | null => (s === undefined ? null : { label, prompt: promptOf(s.card), unit: unitOf(s.card) });

/** DAS BLATT: was der Schüler liest und wo er schreibt — nie eine Lösung, kein Zwischenwert, keine Antwort. */
export function printSheet(plan: SheetPlan): PrintSheet {
  return {
    name: plan.sheet.name, ...(plan.sheet.subject === undefined ? {} : { subject: plan.sheet.subject }), ...(plan.sheet.story === undefined ? {} : { story: plan.sheet.story }),
    data: plan.sheet.data,
    phases: plan.phases.map((p) => ({
      id: p.phase.id, name: p.phase.name, purpose: p.phase.purpose, ...(p.phase.intro === undefined ? {} : { intro: p.phase.intro }),
      tasks: p.tasks.map((tp): PrintTask => ({
        n: tp.n, id: tp.task.id, title: tp.task.title, text: tp.task.text, hints: tp.task.hints, space: tp.task.space,
        formula: tp.task.formula !== undefined,
        steps: tp.stages.filter((s) => s.kind === 'step').map((s) => line(s, s.label)!),
        final: line(tp.stages.find((s) => s.kind === 'final'), '')
      }))
    }))
  };
}

export interface KeyTask {
  readonly n: number;
  readonly id: string;
  readonly title: string;
  readonly formula: string;
  readonly steps: readonly { readonly label: string; readonly answer: string }[];
  readonly final: string;
  readonly solution?: string;
}

export interface KeyPhase {
  readonly id: string;
  readonly name: string;
  readonly purpose: Purpose;
  readonly tasks: readonly KeyTask[];
}

/** DER ANTWORTSCHLÜSSEL (gedruckt getrennt, D20): je Aufgabe die Formel, die Zwischenwerte, der Endwert, die Musterlösung. */
export function answerKey(plan: SheetPlan): KeyPhase[] {
  return plan.phases.map((p) => ({
    id: p.phase.id, name: p.phase.name, purpose: p.phase.purpose,
    tasks: p.tasks.map((tp): KeyTask => ({
      n: tp.n, id: tp.task.id, title: tp.task.title,
      formula: answerText(tp.stages.find((s) => s.kind === 'formula')?.card ?? null),
      steps: tp.stages.filter((s) => s.kind === 'step').map((s) => ({ label: s.label, answer: answerText(s.card) })),
      final: answerText(tp.stages.find((s) => s.kind === 'final')?.card ?? null),
      ...(tp.task.solution === undefined ? {} : { solution: tp.task.solution })
    }))
  }));
}

/** Der Wert einer gemeinsamen Grösse in Worten („9,81 m/s²"). */
export const sharedValueText = (v: SharedValue): string => {
  const value = typeof v.value === 'number' ? num(v.value) : v.value;
  return v.unit === undefined || v.unit === '' ? value : `${value} ${v.unit}`;
};

/** Die Zwecke der Phasen in der Reihenfolge der Legende. */
export const PURPOSE_ORDER: readonly Purpose[] = ['review', 'core', 'application'];

/* -- Wo ein Arkusz in der Welt steht (D21) ------------------------------------------------------------------------------ */

/** Nennt dieser Verweis (`@name` oder Kennung) diesen Eintrag? */
export const refIs = (lib: RefSource, ref: string, id: string): boolean => ref === id || lib.byImportRef(ref.replace(/^@/, ''), 'entity')?.id === id;

/**
 * 2026-12-13 (Arbeitsräume) — die Methoden eines Arbeitsraums (`workspace/workspace.ts` `readWorkspace`) nennen auch Türme und Gruppen;
 * ein Arkusz aus `readWorksheet` hat keine (dann wie bisher).
 */
const methodsOf = (sheet: Worksheet): readonly { readonly towers: readonly string[]; readonly groups: readonly string[] }[] => {
  const m = (sheet as { readonly methods?: unknown }).methods;
  return Array.isArray(m) ? (m as { towers: readonly string[]; groups: readonly string[] }[]) : [];
};

/** Die Türme, die die Aufgaben eines Arkusz verlinken (in der Reihenfolge der Aufgaben), dann die seiner Methoden. */
export const sheetTowers = (sheet: Worksheet): string[] => [...new Set([...sheet.phases.flatMap((p) => p.tasks.flatMap((k) => k.links.towers)), ...methodsOf(sheet).flatMap((m) => m.towers)])];

/** Die Gruppen, die die Aufgaben eines Arkusz verlinken, dann die seiner Methoden. */
export const sheetGroups = (sheet: Worksheet): string[] => [...new Set([...sheet.phases.flatMap((p) => p.tasks.flatMap((k) => k.links.groups)), ...methodsOf(sheet).flatMap((m) => m.groups)])];
