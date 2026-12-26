/**
 * 2026-12-13 — EIN ARBEITSRAUM MIT SEINEN KARTEN (documentation/cogita-workspaces/DESIGN.md §4) — rein: jede Frage des Inhalts
 * aufgelöst (`CardLookup` aus `worksheet/worksheetModel.ts`: die gebundenen des Raums zuerst, dann Basisfragen), was eine Aufgabe
 * lösbar macht, der Wert des Schlüssels je Befund (aus "value" oder der richtigen Antwort der Frage) und die Prüfungen, die Karten
 * brauchen. Für einen alten Arkusz: dieselben Stufen, dieselbe Lösbarkeit, dieselben Nummern wie `planSheet`.
 */

import { t } from '../../core/i18n';
import type { Card } from '../cardBasics';
import { takenValue, takeReadable } from '../interactive';
import type { CardLookup } from '../worksheet/worksheetModel';
import {
  DELIVERABLE, benchWork, deliverableItems, readFindingValue, taskItems, type ContentItem, type Finding, type FindingValue, type Workspace, type WsPhase, type WsTask
} from './workspace';
import { LEVEL_OF, type WorkspaceCode, type WorkspaceProblem } from './workspaceGraph';

/** Ein Stück des Inhalts, eine Frage mit ihrer Karte (`null`: gibt es nicht). */
export type PlannedItem = ContentItem & { readonly card?: Card | null };

export interface WsTaskPlan {
  /** Die Kennung (`~deliverable` für das Ergebnis). */
  readonly id: string;
  /** `null`: das Ergebnis. */
  readonly task: WsTask | null;
  readonly phase: WsPhase | null;
  /** Die Nummer im ganzen Raum (1…), wie im Druck; das Ergebnis hat 0. */
  readonly n: number;
  readonly items: readonly PlannedItem[];
  /** Fragen, zu denen es keine Karte gibt. */
  readonly missing: readonly string[];
  /** Kann man sie bearbeiten? Eine Frage mit Karte — oder (neu) nur Inhalt ohne Fragen (lesen, dann „erledigt"). */
  readonly answerable: boolean;
  readonly complete: 'answered' | 'correct';
  readonly weight: number;
}

export interface PlannedFinding {
  readonly finding: Finding;
  /** Die Karte der Frage, die ihn einreicht. */
  readonly card: Card | null;
  /** Der Wert des Schlüssels ("value", sonst die richtige Antwort) — `null`: keiner (dann gilt die eigene Antwort, `own`). */
  readonly key: FindingValue | null;
}

export interface WorkspacePlan {
  readonly ws: Workspace;
  /** Die Aufgaben der Reihe nach (ohne das Ergebnis). */
  readonly tasks: readonly WsTaskPlan[];
  readonly deliverable: WsTaskPlan | null;
  readonly findings: ReadonlyMap<string, PlannedFinding>;
}

const isQuestion = (c: ContentItem): c is Extract<ContentItem, { kind: 'question' }> => c.kind === 'question';

function planItems(items: readonly ContentItem[], look: CardLookup): { items: PlannedItem[]; missing: string[] } {
  const missing: string[] = [];
  const planned = items.map((c): PlannedItem => {
    if (!isQuestion(c)) return c;
    const card = look(c.question) ?? null;
    if (card === null) missing.push(c.question);
    return { ...c, card };
  });
  return { items: planned, missing };
}

const hasCard = (items: readonly PlannedItem[]) => items.some((c) => c.kind === 'question' && c.card != null);

/** DER PLAN: Aufgaben (mit `phase`: nur diese Phase — die Nummern bleiben die des ganzen Raums), Ergebnis, Befunde. */
export function planWorkspace(ws: Workspace, look: CardLookup, phase?: string): WorkspacePlan {
  let n = 0;
  const tasks: WsTaskPlan[] = [];
  for (const p of ws.phases) {
    for (const task of p.tasks) {
      n += 1;
      const { items, missing } = planItems(taskItems(ws, task), look);
      /* Wie bisher: lösbar, wenn eine Frage eine Karte hat; neu: ein Inhalt ganz ohne Fragen ist zum Lesen da. */
      /* 2026-12-23 (WORKSHEET §9.2) — a task on the bench is answered there: goal lines or constraints (work), a text to write (write). */
      const answerable = hasCard(items) || (task.content.length > 0 && !items.some(isQuestion)) || task.goal !== undefined || task.check !== undefined || task.write === true;
      if (phase === undefined || p.id === phase) tasks.push({ id: task.id, task, phase: p, n, items, missing, answerable, complete: task.complete, weight: task.weight });
    }
  }
  let deliverable: WsTaskPlan | null = null;
  if (ws.deliverable !== null) {
    const { items, missing } = planItems(deliverableItems(ws), look);
    const d = ws.deliverable;
    deliverable = { id: DELIVERABLE, task: null, phase: null, n: 0, items, missing, answerable: hasCard(items) || d.write || d.findings.length > 0 || (d.sections?.length ?? 0) > 0 || d.pick === true || (d.content.length > 0 && !items.some(isQuestion)), complete: 'answered', weight: 1 };
  }
  const findings = new Map<string, PlannedFinding>();
  for (const f of ws.findings) {
    const card = f.question === undefined ? null : look(f.question) ?? null;
    findings.set(f.id, { finding: f, card, key: keyValueOf(card, f) });
  }
  return { ws, tasks, deliverable, findings };
}

/** Die Aufgabe (oder das Ergebnis) im Plan. */
export const planOf = (plan: WorkspacePlan, id: string): WsTaskPlan | undefined => (id === DELIVERABLE ? plan.deliverable ?? undefined : plan.tasks.find((p) => p.id === id));

/** Die Fragen einer Aufgabe, die gestellt werden (mit Karte), der Reihe nach. */
export const askedItems = (p: WsTaskPlan): (Extract<PlannedItem, { kind: 'question' }> & { card: Card })[] =>
  p.items.filter((c): c is Extract<PlannedItem, { kind: 'question' }> & { card: Card } => c.kind === 'question' && c.card != null);

/* -- Der Wert des Schlüssels ------------------------------------------------------------------------------------------- */

/** Zeilen aus Spannen [von, bis] (`span`). */
const spanLines = (spans: readonly (readonly [number, number])[]): number[] => [...new Set(spans.flatMap(([a, b]) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i)))];

/** Was die richtige Antwort einer Karte sagt — roh, vor der Art des Befunds. */
function rawKey(card: Card): { text: string; choices?: string[]; number?: { value: number; unit: string }; evidence?: { work: string; locator: string; lines: number[] } } | null {
  const a = card.answer;
  switch (a.form) {
    case 'number': { const v = a.values[0]; return v === undefined ? null : { text: a.unit === '' ? String(v) : `${v} ${a.unit}`, number: { value: v, unit: a.unit } }; }
    case 'one': { const o = a.options[a.correct]; return o === undefined ? null : { text: o, choices: [o] }; }
    /* Die Karte mischt ihre Möglichkeiten je Same: sortiert, damit der Schlüssel überall derselbe ist. */
    case 'many': { const cs = a.correct.map((i) => a.options[i] ?? '').filter((x) => x !== '').sort((x, y) => x.localeCompare(y)); if (a.correct.length === 0) { const none = t('cogitaLearn.choice.none'); return { text: none, choices: [none] }; } return cs.length === 0 ? null : { text: cs.join(', '), choices: cs }; }
    case 'truefalse': { const s = a.value ? t('cogitaWorksheet.key.true') : t('cogitaWorksheet.key.false'); return { text: s, choices: [s] }; }
    case 'text': return a.accepted[0] === undefined ? null : { text: a.accepted[0] };
    case 'gap': return a.accepted.length === 0 ? null : { text: a.accepted.join(', ') };
    case 'order': return a.items.length === 0 ? null : { text: a.items.join(' → '), choices: [...a.items] };
    case 'date': return a.values[0] === undefined ? null : { text: a.values[0] };
    case 'build': return a.items.length === 0 ? null : { text: a.items.join(a.join === '' ? ' ' : a.join) };
    case 'match': return a.pairs.length === 0 ? null : { text: a.pairs.map(([l, r]) => `${a.left[l] ?? ''} — ${a.right[r] ?? ''}`).join('; ') };
    case 'lines': return { text: '', evidence: { ...a.passage, lines: [...a.correct] } };
    case 'label': return { text: '', evidence: { ...a.passage, lines: [...a.marked] } };
    case 'span': return { text: '', evidence: { ...a.passage, lines: spanLines(a.spans) } };
    default: return null;
  }
}

/**
 * DER GEPRÜFTE WERT LAUT SCHLÜSSEL: "value" des Befunds, sonst die richtige Antwort seiner Frage — in der Art des Befunds (eine Zahl
 * mit Einheit, ein Text, eine Wahl, ein Beleg mit Stelle und Zeilen, ein Schluss). `null`: weder noch (eine offene Frage).
 */
export function keyValueOf(card: Card | null, f?: Finding): FindingValue | null {
  if (f?.value !== undefined) return f.value.type === 'number' && f.value.unit === undefined && f.unit !== undefined ? { ...f.value, unit: f.unit } : f.value;
  if (card === null) return null;
  /* 2026-12-20 — what the author's solution of the scene gives (a measured value, what lies in a place). */
  if (f?.take !== undefined && card.answer.form === 'interactive') { const v = takenValue(card.answer, null, f.take); return v === null ? null : readFindingValue(f.type, v, f.unit) ?? null; }
  const raw = rawKey(card);
  if (raw === null) return null;
  const type = f?.type ?? (raw.number !== undefined ? 'number' : raw.evidence !== undefined ? 'evidence' : raw.choices !== undefined ? 'choice' : 'text');
  switch (type) {
    case 'number':
      if (raw.number !== undefined) return { type, value: raw.number.value, ...(raw.number.unit === '' && f?.unit === undefined ? {} : { unit: raw.number.unit || f!.unit! }), text: String(raw.number.value) };
      return readFindingValue('number', raw.text, f?.unit) ?? null;
    case 'choice': return { type, choices: raw.choices ?? [raw.text] };
    case 'evidence': return raw.evidence === undefined ? { type, text: raw.text } : { type, text: raw.text, passage: { work: raw.evidence.work, locator: raw.evidence.locator }, lines: raw.evidence.lines };
    default: return { type, text: raw.text };
  }
}

/* -- Prüfungen mit Karten ----------------------------------------------------------------------------------------------- */

/** Die Schlüssel der alten Stufen (`legacyItems`) — ihr Fehlen meldet schon `layer.linkGone`. */
const LEGACY_KEY = /^(formula|final|step\d+)$/;

/** Welche Formen der Frage zu welcher Art des Befunds passen (sonst `workspace.findingForm`, should). */
const FORMS_OF: Readonly<Record<Finding['type'], readonly string[] | null>> = {
  number: ['number'], choice: ['one', 'many', 'truefalse', 'order', 'match'], evidence: ['lines', 'label', 'span', 'one', 'many', 'text', 'gap'], text: null, conclusion: null
};

/**
 * WAS NUR MIT DEN KARTEN ZU SEHEN IST: eine neue Frage des Inhalts ohne Karte (`workspace.questionMissing`, must — die alten Stufen meldet
 * `layer.linkGone`), eine Frage, die nicht zur Art ihres Befunds passt (`workspace.findingForm`), eine Aufgabe eines neuen Raums ohne
 * jeden Inhalt (`workspace.taskEmpty`). Ein alter Arkusz ergibt hier nichts.
 */
export function planProblems(plan: WorkspacePlan): WorkspaceProblem[] {
  const forms = new Map<string, string | null>();
  for (const p of [...plan.tasks, ...(plan.deliverable === null ? [] : [plan.deliverable])]) {
    for (const c of p.items) if (c.kind === 'question') forms.set(c.question, c.card?.answer.form ?? null);
  }
  for (const pf of plan.findings.values()) if (pf.finding.question !== undefined) forms.set(pf.finding.question, pf.card?.answer.form ?? null);
  const cards = new Map([...plan.findings.values()].flatMap((pf) => (pf.finding.question === undefined || pf.card === null ? [] : [[pf.finding.question, pf.card] as const])));
  return contentProblems(plan.ws, (ref) => forms.get(ref) ?? null, (ref, take) => { const a = cards.get(ref)?.answer; return a?.form === 'interactive' && takeReadable(a, take); });
}

/**
 * DIESELBEN REGELN OHNE KARTEN — für Import, `check_import` und die Weltprüfung (`layers/layerChecks.ts` kennt nur die gespeicherten
 * Fragen): `formOf(ref)` = die Form der Frage ("number", "one" …), `null`: es gibt sie nicht.
 */
export function contentProblems(ws: Workspace, formOf: (ref: string) => string | null, takes: (ref: string, take: string) => boolean = () => true): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  const add = (code: WorkspaceCode, at: string, ids: readonly string[]) => out.push({ code, level: LEVEL_OF[code], at, ids });
  const tasks: { id: string; items: readonly ContentItem[]; isTask: boolean; work: boolean }[] = [
    ...ws.phases.flatMap((p) => p.tasks.map((k) => ({ id: k.id, items: taskItems(ws, k), isTask: true, work: benchWork(k) }))),
    ...(ws.deliverable === null ? [] : [{ id: DELIVERABLE, items: deliverableItems(ws), isTask: false, work: false }])
  ];
  for (const p of tasks) {
    const gone = p.items.flatMap((c) => (c.kind === 'question' && formOf(c.question) === null && !LEGACY_KEY.test(c.key) ? [c.question] : []));
    if (gone.length > 0) add('workspace.questionMissing', p.id, [...new Set(gone)]);
    /* 2026-12-23 (WORKSHEET §9.2) — work on the bench is content enough */
    if (ws.extended && p.isTask && p.items.length === 0 && !p.work) add('workspace.taskEmpty', p.id, []);
  }
  for (const f of ws.findings) {
    const allowed = FORMS_OF[f.type];
    const form = f.question === undefined ? null : formOf(f.question);
    /* 2026-12-20 — "take" reads a scene: only a question of the form interactive has one, and only names it knows. */
    if (f.take !== undefined && f.question !== undefined && form !== null) {
      if (form !== 'interactive' || !takes(f.question, f.take)) add('workspace.findingTake', f.id, [f.take]);
      continue;
    }
    if (form === null || allowed === null || f.value !== undefined) continue;
    if (!allowed.includes(form)) add('workspace.findingForm', f.id, [form]);
  }
  return out;
}
