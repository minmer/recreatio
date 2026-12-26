/**
 * 2026-12-13 — DER LAUF EINER AUFGABE IM ARBEITSRAUM (documentation/cogita-workspaces/DESIGN.md §8 P1) — rein, ohne React. Was die
 * Oberfläche (`WorkspaceShell`, `TaskRun`) zeigt, entscheidet hier eine Funktion über die Stelle des Lernenden:
 * <code>
 *   Weg         `arkusze/<id>[/<reiter>[/<aufgabe>]]` — der offene Reiter und die offene Aufgabe stehen im Weg (zurück, neu laden)
 *   Stücke      der Inhalt der Reihe nach (`taskItems`): Text, Folien, Material, ein Ablauf, Fragen; eine Rückmeldung ("feedback",
 *               "when") gehört zur Frage davor und steht erst nach deren Antwort; alles nach der offenen Frage wartet
 *   Antwort     sofort als Ereignisse in die Stelle (`ws:m` Bewertung, `ws:s` Eingabe eines Befunds) — wer mitten in der Aufgabe geht,
 *               verliert nichts und kommt an dieselbe Frage zurück; die letzte Antwort schliesst die Aufgabe (`ws:d`)
 *   "correct"   eine falsche Antwort wird wiederholt, bis sie stimmt (dann „mit Hilfe")
 *   Vortrag     `present` (Zajęcia): nichts geht in die Stelle des Lernenden — die Ereignisse bleiben im Fenster
 * </code>
 * Ein alter Arkusz läuft genau wie bisher: Formel → Zwischenwerte → Endwert, Selbstkontrolle = nur das Ergebnis (`stagesFor`).
 */

import { t } from '../../../core/i18n';
import { choseNone } from '../../check';
import { mergePosition, type FlowPosition } from '../../learn';
import { DELIVERABLE } from '../../workspace/workspace';
import { askedItems, planOf, type PlannedItem, type WorkspacePlan, type WsTaskPlan } from '../../workspace/workspacePlan';
import {
  gradeOf, markEvent, WORKSPACE_POSITION, nextPosition, readWorkspaceState, stageMark, submitEvent, textEvent, workspaceProgress, type Mark, type WorkspaceState
} from '../../workspace/workspaceState';
import { repeatEnds, tryEvent } from '../../workspace/taskLevels';
import { isRepeat } from './taskAgain';
import type { Card } from '../../cardBasics';
import { givenValuesText, takenValue } from '../../interactive';

/* -- Der Weg ----------------------------------------------------------------------------------------------------------- */

/** Die Reiter eines Arbeitsraums (Wörter im Weg, nie übersetzt): Auftrag, Aufgaben, Material, Methoden, Heft, Ergebnis. */
export const WS_TABS = ['zlecenie', 'zadania', 'materialy', 'metody', 'notatnik', 'wynik'] as const;
export type WsTab = (typeof WS_TABS)[number];

/** Diese Wörter nach `arkusze/<id>` gehören anderen (Druck, Editor, neuer Arkusz) — nie ein Reiter. */
export const RESERVED_TAIL: readonly string[] = ['druk', 'edytuj', 'nowy'];

export interface RunAt {
  readonly tab: WsTab;
  /** Die offene Aufgabe (`~deliverable` nie — das Ergebnis hat seinen Reiter). */
  readonly task: string | null;
}

export const HOME: RunAt = { tab: 'zadania', task: null };

/** Der Weg nach `arkusze/<id>` → Reiter und Aufgabe (Unbekanntes: die Aufgaben). */
export function readRunAt(tail: readonly string[]): RunAt {
  const tab = (WS_TABS as readonly string[]).includes(tail[0] ?? '') ? (tail[0] as WsTab) : 'zadania';
  const task = tab === 'zadania' && tail[1] !== undefined && tail[1] !== '' ? tail[1] : null;
  return { tab, task };
}

/** Umgekehrt: Reiter und Aufgabe → der Weg nach `arkusze/<id>` (die Aufgabenliste: leer). */
export function runAtTail(at: RunAt): string[] {
  if (at.tab === 'zadania') return at.task === null ? [] : ['zadania', at.task];
  return [at.tab];
}

/* -- Was in der Stelle steht, je Stück ---------------------------------------------------------------------------------- */

/** Die Antworten auf ein Stück (seit `since`): erste, letzte, beste Bewertung, wie oft, wann zuletzt. */
export interface ItemLog {
  readonly first: Mark;
  readonly last: Mark;
  readonly best: Mark;
  readonly tries: number;
  readonly at: number;
}

const MARK: Readonly<Record<string, Mark>> = { i: 'independent', a: 'assisted', w: 'wrong' };
const RANK: Readonly<Record<Mark, number>> = { wrong: 0, assisted: 1, independent: 2 };

/**
 * Je Stück einer Aufgabe die Antworten aus den Ereignissen `ws:m|<aufgabe>|<stück>|<ms>|<i|a|w>` (`workspaceState.ts`), nur die ab
 * `since` (ein neuer Durchgang „Noch einmal lösen" beginnt dort; die alten bleiben für die Bewertung).
 */
export function itemLog(position: FlowPosition | undefined, task: string, since = 0): Map<string, ItemLog> {
  const raw = new Map<string, { at: number; mark: Mark }[]>();
  for (const line of position?.chapters ?? []) {
    if (!line.startsWith('ws:m|')) continue;
    const parts = line.split('|');
    if (parts.length < 5 || parts[1] !== task) continue;
    const at = Number(parts[3]);
    const mark = MARK[parts[4]!];
    if (!Number.isFinite(at) || mark === undefined || at < since) continue;
    raw.set(parts[2]!, [...(raw.get(parts[2]!) ?? []), { at, mark }]);
  }
  const out = new Map<string, ItemLog>();
  for (const [key, list] of raw) {
    const s = list.slice().sort((a, b) => a.at - b.at);
    const best = s.reduce((b, x) => (RANK[x.mark] > RANK[b] ? x.mark : b), s[0]!.mark);
    out.set(key, { first: s[0]!.mark, last: s[s.length - 1]!.mark, best, tries: s.length, at: s[s.length - 1]!.at });
  }
  return out;
}

/* -- Die Stücke eines Laufs --------------------------------------------------------------------------------------------- */

export type RunMode = 'steps' | 'self';

type QuestionItem = Extract<PlannedItem, { kind: 'question' }>;
const isAsked = (c: PlannedItem): c is QuestionItem & { card: Card } => c.kind === 'question' && c.card != null;

/** Bietet die Aufgabe die Selbstkontrolle an (alter Schalter "selfCheck", und es gibt ein Ergebnis, das kein Wzór ist)? */
export const offersSelfCheck = (p: WsTaskPlan): boolean => p.task?.selfCheck === true && askedItems(p).some((c) => c.role !== 'formula');

/**
 * WAS EIN LAUF DER REIHE NACH ZEIGT. `steps`: jeder Inhalt; Fragen ohne Karte fallen weg (wie bisher Stufen ohne Frage).
 * `self` (Selbstkontrolle, D19 der Schichten): nur das Ergebnis — der Endwert, sonst die letzte Frage, die keine Formel ist.
 */
export function runItems(p: WsTaskPlan, mode: RunMode): PlannedItem[] {
  if (mode === 'self') {
    const result = askedItems(p).filter((c) => c.role !== 'formula');
    const last = result.find((c) => c.role === 'final') ?? result[result.length - 1];
    return last === undefined ? [] : [last];
  }
  return p.items.filter((c) => c.kind !== 'question' || c.card != null);
}

export type EntryState = 'shown' | 'answered' | 'held' | 'current';

export interface RunEntry {
  readonly item: PlannedItem;
  /** `shown` Text/Folie/Material/Ablauf · `answered` eine Frage mit Antwort · `held` eben beantwortet (bis „Dalej") · `current` die offene. */
  readonly state: EntryState;
  readonly log?: ItemLog;
  /** Die offene Frage wird wiederholt ("complete": "correct" nach einer falschen Antwort). */
  readonly retry?: boolean;
}

export interface RunView {
  readonly entries: readonly RunEntry[];
  /** Die offene Frage (ihr Schlüssel) — `null`: keine. */
  readonly current: string | null;
  /** Alle Fragen beantwortet (nach der Regel der Aufgabe) und keine wartet auf „Dalej". */
  readonly complete: boolean;
  readonly asked: number;
  readonly answered: number;
}

const whenFits = (when: 'right' | 'wrong' | undefined, log: ItemLog | undefined): boolean =>
  when === undefined || (log !== undefined && (when === 'right' ? log.last !== 'wrong' : log.last === 'wrong'));

/**
 * DER STAND DES LAUFS aus den Antworten: alles bis zur ersten offenen Frage steht da; eine Rückmeldung nur nach der Antwort ihrer Frage
 * (und nur, wenn "when" passt); die eben beantwortete Frage (`held`) bleibt mit ihren Rückmeldungen stehen, bis „Dalej" sie freigibt.
 * `correct`: eine Frage ist erst durch, wenn eine Antwort stimmte (die beste zählt).
 */
export function runView(items: readonly PlannedItem[], log: ReadonlyMap<string, ItemLog>, opts: { readonly held?: string | null; readonly complete: 'answered' | 'correct' }): RunView {
  const entries: RunEntry[] = [];
  let current: string | null = null;
  let lastQ: QuestionItem | null = null;
  let afterHeld = false;
  const asked = items.filter(isAsked).length;
  let answered = 0;
  const through = (l: ItemLog | undefined) => l !== undefined && (opts.complete === 'answered' || l.best !== 'wrong');
  for (const item of items) {
    if (item.kind === 'text' && item.role === 'feedback') {
      if (lastQ === null) { if (!afterHeld) entries.push({ item, state: 'shown' }); continue; }
      const l = log.get(lastQ.key);
      const reached = l !== undefined && (opts.held === lastQ.key || through(l));
      if (reached && whenFits(item.when, l)) entries.push({ item, state: 'shown' });
      continue;
    }
    if (afterHeld) break;
    if (isAsked(item)) {
      lastQ = item;
      const l = log.get(item.key);
      if (opts.held === item.key && l !== undefined) { entries.push({ item, state: 'held', log: l }); afterHeld = true; if (through(l)) answered += 1; continue; }
      if (through(l)) { entries.push({ item, state: 'answered', log: l! }); answered += 1; continue; }
      entries.push({ item, state: 'current', ...(l === undefined ? {} : { log: l, retry: true }) });
      current = item.key;
      break;
    }
    if (item.kind === 'question') continue;
    entries.push({ item, state: 'shown' });
  }
  return { entries, current, complete: current === null && !afterHeld && answered === asked, asked, answered };
}

/**
 * 2026-12-23 (WORKSHEET §9.2) — A GATE (`"pass": n`): open once n of its questions were answered right (the best answer of each counts,
 * with help too); more than it asks: all of them.
 */
export function gatePassed(items: readonly PlannedItem[], log: ReadonlyMap<string, ItemLog>, pass: number): boolean {
  const asked = items.filter(isAsked);
  const right = asked.filter((c) => { const l = log.get(c.key); return l !== undefined && l.best !== 'wrong'; }).length;
  return asked.length > 0 && right >= Math.min(Math.max(1, pass), asked.length);
}

/** Wie der Lauf ausging (über die letzte Antwort je Frage): alle richtig · einige · keine · nichts beantwortet. */
export function runVerdict(items: readonly PlannedItem[], log: ReadonlyMap<string, ItemLog>): 'right' | 'partly' | 'wrong' | 'open' {
  const got = items.filter(isAsked).map((c) => log.get(c.key)).filter((l): l is ItemLog => l !== undefined);
  if (got.length === 0) return 'open';
  if (got.every((l) => l.last !== 'wrong')) return 'right';
  return got.some((l) => l.last !== 'wrong') ? 'partly' : 'wrong';
}

/** Die erste Frage (ihr Schlüssel), deren letzte Antwort falsch war — dorthin zielt die Hilfe; `null`: keine. */
export function firstWrong(items: readonly PlannedItem[], log: ReadonlyMap<string, ItemLog>): string | null {
  return items.filter(isAsked).find((c) => log.get(c.key)?.last === 'wrong')?.key ?? null;
}

/* -- Ereignisse einer Antwort ------------------------------------------------------------------------------------------- */

export interface AnswerIn {
  readonly task: string;
  readonly item: PlannedItem;
  readonly outcome: { readonly correct: boolean; readonly correctness: number; readonly hints?: number };
  readonly given: unknown;
  readonly now: number;
  /** Alle bisherigen Antworten auf dieses Stück (alle Durchgänge): ein zweiter Versuch ist nie „selbständig". */
  readonly prior?: ItemLog;
  /** Aufgedeckte Hinweise der Aufgabe (jeder macht die Antwort „mit Hilfe"). */
  readonly taskHints: number;
  /** Hat die Frage keinen Schlüssel (eine offene Frage)? Dann ist die Eingabe „ohne Bewertung" (`o`). */
  readonly open?: boolean;
  /** Lösung oder Hilfe schon gesehen. */
  readonly helped?: boolean;
  /** 2026-12-20 — what the finding takes from the built scene (`Finding.take`). */
  readonly take?: string;
}

/** What goes into the notebook: the answer — or, from a scene, the value the finding takes of what the learner built. */
function submitted(a: AnswerIn): unknown {
  const answer = a.item.kind === 'question' ? a.item.card?.answer : undefined;
  /* 2026-12-26 — „nichts davon" steht im Heft als Wort, nicht als ihre Stelle. */
  if (answer?.form === 'many' && choseNone(a.given)) return t('cogitaLearn.choice.none');
  if (answer?.form !== 'interactive') return a.given;
  return a.take === undefined ? givenValuesText(answer, a.given) : takenValue(answer, a.given, a.take) ?? '';
}

/** Die Ereignisse einer Antwort: ihre Bewertung (selbständig / mit Hilfe / falsch) und, wenn die Frage einen Befund einreicht, die Eingabe. */
export function answerEvents(a: AnswerIn): string[] {
  const tries = (a.prior?.tries ?? 0) + 1;
  const mark = stageMark({ correct: a.outcome.correct, hints: (a.outcome.hints ?? 0) + a.taskHints, tries, helped: a.helped === true || tries > 1 });
  const out = [markEvent(a.task, a.item.key, a.now, mark)];
  if (a.item.kind === 'question' && a.item.finding !== undefined) out.push(submitEvent(a.item.finding, a.now, gradeOf(a.outcome, a.open === true), submitted(a)));
  /* 2026-12-26 — a hint of the question itself is help in this try (the mark alone cannot say it for a second answer). */
  if ((a.outcome.hints ?? 0) > 0) out.push(tryEvent(a.task, a.now, 'help'));
  return out;
}

/** Eine Stelle mit diesen Ereignissen dazu (nur gerechnet — gespeichert wird über `nextPosition`). */
export function withEvents(had: FlowPosition | undefined, flow: string, events: readonly string[], now: number): FlowPosition {
  return mergePosition(had, { flow, step: had?.step ?? '', visited: had?.visited ?? [], at: Math.max(now, (had?.at ?? 0) + 1), chapters: [...events] });
}

/**
 * DIE NEUE STELLE NACH EINER ANTWORT: die Ereignisse, und ist die Aufgabe damit nach ihrer Regel durch (im Selbstkontroll-Lauf: das
 * Ergebnis beantwortet), auch „erledigt". `whole` ist der GANZE Raum (eine Phase allein schliesst ihn nicht ab).
 */
export function positionAfterAnswer(whole: WorkspacePlan, had: FlowPosition | undefined, a: AnswerIn & { readonly items: readonly PlannedItem[]; readonly since: number; readonly ref?: string }): FlowPosition {
  const take = a.item.kind === 'question' && a.item.finding !== undefined ? whole.findings.get(a.item.finding)?.finding.take : undefined;
  const events = answerEvents(take === undefined ? a : { ...a, take });
  const p = planOf(whole, a.task);
  const after = withEvents(had, WORKSPACE_POSITION(whole.ws.id), events, a.now);
  const view = runView(a.items, itemLog(after, a.task, a.since), { complete: p?.complete ?? 'answered' });
  /* Das Ergebnis schliesst erst das Abgeben (`handIn`); eine Aufgabe schliesst ihre letzte Antwort. */
  /* 2026-12-23 (WORKSHEET §9.2) — a gate (`pass`) is open after so many right answers, over all its rounds. */
  const pass = p?.task?.pass;
  /* 2026-12-26 — a task done before and done again: only this round counts, and at its end the level it gives (`taskLevels.ts`) */
  const repeat = a.task !== DELIVERABLE && isRepeat(had, a.task, a.since);
  const finished = a.task !== DELIVERABLE && (pass === undefined ? view.complete : gatePassed(a.items, itemLog(after, a.task, repeat ? a.since : 0), pass));
  if (repeat && finished) events.push(...repeatEnds(after, { id: a.task }, a.since, a.now).events);
  return nextPosition(whole, had, { events, now: a.now, ...(finished ? { finished: a.task } : {}), ...(a.ref === undefined ? {} : { ref: a.ref }) });
}

/** Eine Aufgabe ohne Fragen ist gelesen („Przeczytane") — oder eine Selbstkontrolle verglichen: erledigt. */
export const positionDone = (whole: WorkspacePlan, had: FlowPosition | undefined, task: string, now: number, ref?: string): FlowPosition =>
  nextPosition(whole, had, { finished: task, now, ...(ref === undefined ? {} : { ref }) });

/** Ein aufgedeckter Hinweis der Aufgabe (gezählt, damit die Antworten danach „mit Hilfe" sind). */
export const positionHint = (whole: WorkspacePlan, had: FlowPosition | undefined, event: string, now: number, ref?: string): FlowPosition =>
  nextPosition(whole, had, { events: [event], now, ...(ref === undefined ? {} : { ref }) });

/** 2026-12-26 — was zu einem Versuch vermerkt wird (`workspace/taskLevels.ts`): Hilfe, die Stufe von früher. */
export const positionNote = (whole: WorkspacePlan, had: FlowPosition | undefined, events: readonly string[], now: number, ref?: string): FlowPosition =>
  nextPosition(whole, had, { events, now, ...(ref === undefined ? {} : { ref }) });

/** DAS ERGEBNIS ABGEBEN: der eigene Text (falls es einen gibt) und „erledigt" für `~deliverable`. */
export function handIn(whole: WorkspacePlan, had: FlowPosition | undefined, text: string | null, now: number, ref?: string): FlowPosition {
  return nextPosition(whole, had, { events: text === null ? [] : [textEvent(DELIVERABLE, now, text)], finished: DELIVERABLE, now, ...(ref === undefined ? {} : { ref }) });
}

/** Ein eigener Text als Entwurf (ohne abzugeben) — wer geht, findet ihn wieder. */
export const positionDraft = (whole: WorkspacePlan, had: FlowPosition | undefined, text: string, now: number, ref?: string): FlowPosition =>
  nextPosition(whole, had, { events: [textEvent(`${DELIVERABLE}:draft`, now, text)], now, ...(ref === undefined ? {} : { ref }) });

/** Kann das Ergebnis abgegeben werden? Seine Fragen durch (nach der Regel) und, wenn ein eigener Text verlangt ist, einer geschrieben. */
export function canHandIn(view: RunView, write: boolean, text: string): boolean {
  return view.complete && (!write || text.trim() !== '');
}

/* -- Wohin die Stelle geht ---------------------------------------------------------------------------------------------- */

/** `learner`: in die Stelle des Lernenden (er lernt, mit Konto); `local`: nur in diesem Fenster (Vortrag, ohne Konto). */
export const recordsTo = (mode: 'learn' | 'present' | 'preview', hasLearner: boolean): 'learner' | 'local' => (mode === 'learn' && hasLearner ? 'learner' : 'local');

/** Der Stand des Raums aus der Stelle (ein Kürzel für die Ansichten). */
export const stateOf = (position: FlowPosition | undefined): WorkspaceState => readWorkspaceState(position);

/**
 * Die nächste Aufgabe nach dieser: die erste offene (nicht zu, nicht erledigt) dahinter in der Reihenfolge des Dokuments, sonst die
 * erste offene überhaupt. Im Vortrag (`ignoreLocks`) auch eine, die für Lernende noch zu wäre.
 */
export function nextTaskAfter(whole: WorkspacePlan, shown: WorkspacePlan, state: WorkspaceState, after: string, ignoreLocks = false): WsTaskPlan | null {
  const progress = workspaceProgress(whole, state);
  const open = shown.tasks.filter((p) => p.answerable && !state.done.has(p.id) && p.id !== after && (ignoreLocks || progress.tasks.get(p.id)?.state !== 'locked'));
  const at = shown.tasks.findIndex((p) => p.id === after);
  return open.find((p) => shown.tasks.indexOf(p) > at) ?? open[0] ?? null;
}
