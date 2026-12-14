/**
 * 2026-12-13 — DER ARBEITSRAUM AUF PAPIER (documentation/cogita-workspaces/DESIGN.md §8 P4) — rein (ohne React, ohne Speicher): das Blatt
 * und der Antwortschlüssel eines Arbeitsraums aus seinem Plan (`workspace/workspacePlan.ts`).
 * <code>
 *   Blatt        Auftrag · Material (Text, Werte, Tabellen; eine Stelle als Werk + Ort, Medien/Grafiken/Folien mit Namen; „offen nach …")
 *                · Methoden · je Aufgabe „braucht" / „mit" / „Methoden", die Erklärungen, Fragen mit Antwortzeilen, Platz zum Rechnen
 *                · ein leeres Heft der Befunde · das Ergebnis mit Zeilen
 *                — NIE ein Wert des Schlüssels, eine Rückmeldung, ein Schluss, eine Lösung oder die Musterlösung
 *   Schlüssel    je Aufgabe die richtigen Antworten der Reihe nach, Rückmeldungen und Schlüsse, die Schlüsselwerte ihrer Befunde, die
 *                Lösung; alle Befunde; das Ergebnis mit seinen Antworten und der Musterlösung
 * </code>
 * 2026-12-13 (X8) — der Erkenntnisstand steht im Heft (nur wenn gesetzt), die Abschnitte des Ergebnisses als Kästen mit Zeilen und
 * die Karten zur Wahl auf dem Blatt; die KRITERIEN stehen NUR im Schlüssel. Ohne diese Schlüssel bleibt alles wie zuvor.
 * EIN ALTER ARKUSZ (`extended: false`) wird nicht neu gesetzt: Blatt und Schlüssel sind genau `printSheet` / `answerKey` — der Druck bleibt
 * Zeichen für Zeichen derselbe.
 */

import { t } from '../../../core/i18n';
import type { Purpose, SharedValue } from '../../layers/layers';
import {
  briefOf, DELIVERABLE, statusOf, taskItems, tasksOf, type Brief, type Condition, type Criteria, type DataTable, type FindingStatus, type FindingType, type PassageRef,
  type Orientation, type Picture, type ResourceKind, type Workspace, resourcesOf
} from '../../workspace/workspace';
import { fillStatement, hasStatement, statementTemplate, viewMarkup } from '../../workspace/workspaceLab';
import { assemblyPool, assemblySections, resolveNeed } from '../../workspace/workspaceGraph';
import type { PlannedItem, WorkspacePlan, WsTaskPlan } from '../../workspace/workspacePlan';
import { findingText } from '../../workspace/workspaceState';
import { answerKey, answerText, printSheet, promptOf, unitOf, type KeyPhase, type PrintSheet, type SheetPlan } from '../worksheetModel';

/** Ein Verweis (`@name` oder Kennung einer Folie, eines Mediums, einer Grafik, eines Turms, eines Ablaufs) → ein lesbarer Name. */
export type NameOf = (ref: string) => string;
const plainName: NameOf = (ref) => ref.replace(/^@/, '');

/** Was eine Aufgabe (oder ein Material) vorher braucht — in Worten des Blatts. */
export type PrintNeed =
  | { readonly kind: 'task'; readonly n: number; readonly title: string }
  | { readonly kind: 'finding'; readonly name: string; readonly n: number };

/** Ein Stück einer Aufgabe auf dem Blatt. */
export type PaperItem =
  | { readonly kind: 'text'; readonly text: string; readonly image?: Picture }
  | { readonly kind: 'line'; readonly role: 'question' | 'formula' | 'step' | 'final'; readonly index: number; readonly label: string; readonly prompt: string; readonly unit: string }
  | { readonly kind: 'resource'; readonly name: string }
  | { readonly kind: 'slides'; readonly names: readonly string[] }
  | { readonly kind: 'flow'; readonly name: string }
  | { readonly kind: 'space'; readonly lines: number };

export interface WsPrintTask {
  readonly n: number;
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly hints: readonly string[];
  readonly needs: readonly PrintNeed[];
  /** Die Namen des benutzten Materials. */
  readonly uses: readonly string[];
  readonly methods: readonly string[];
  readonly items: readonly PaperItem[];
  /** L5 — das Bild der Aufgabe; L2 — ihre Orientierung (verfasst; auf Papier ohne abgeleitete Werte). */
  readonly image?: Picture;
  readonly orient?: Orientation;
}

export interface WsPrintPhase {
  readonly id: string;
  readonly name: string;
  readonly purpose: Purpose;
  readonly intro?: string;
  readonly tasks: readonly WsPrintTask[];
}

export interface WsPrintResource {
  readonly id: string;
  readonly name: string;
  readonly kind: ResourceKind;
  readonly text?: string;
  readonly values: readonly SharedValue[];
  readonly table?: DataTable;
  readonly passage?: PassageRef;
  readonly media?: string;
  readonly graphic?: string;
  readonly slides: readonly string[];
  /** Leer: von Anfang an offen. */
  readonly opensAfter: readonly PrintNeed[];
}

export interface WsPrintMethod {
  readonly id: string;
  readonly name: string;
  readonly text?: string;
  readonly towers: readonly string[];
  readonly slides: readonly string[];
  readonly flows: readonly string[];
  readonly sources: readonly PassageRef[];
  /** L6 — die Abbildungen der Methode. */
  readonly images?: readonly Picture[];
}

/** Eine Zeile im Heft der Befunde (leer zum Ausfüllen — außer ein gegebener Wert ohne Frage). */
export interface WsPrintFinding {
  readonly id: string;
  readonly name: string;
  readonly type: FindingType;
  readonly unit: string;
  /** Die Nummer der Aufgabe, die ihn ergibt (0: unbekannt). */
  readonly task: number;
  /** Ein vom Autor gegebener Wert OHNE Frage (ein übergebener Messwert) — kein Schlüssel, steht deshalb auf dem Blatt. */
  readonly given?: string;
  /** L3 — die Aussage zum Ergänzen ({{value}} = eine Lücke). */
  readonly statement?: string;
  /** X8 — der Erkenntnisstand, wenn der Autor ihn gesetzt hat. */
  readonly status?: FindingStatus;
}

/** X8 — ein Abschnitt des Ergebnisses auf dem Blatt: Titel, Hinweis, wie viele Karten, Zeilen. */
export interface WsPrintSection {
  readonly id: string;
  readonly title: string;
  readonly text?: string;
  readonly min?: number;
  readonly max?: number;
  readonly lines: number;
}

export interface WsPrintDeliverable {
  readonly title: string;
  readonly text?: string;
  readonly needs: readonly PrintNeed[];
  readonly findings: readonly string[];
  readonly items: readonly PaperItem[];
  /** Zeilen für den eigenen Text (0: keiner). */
  readonly write: number;
  /** X8 — die Abschnitte zum Zusammenstellen und die Karten zur Wahl (nur wenn es Abschnitte gibt oder "pick"). */
  readonly sections?: readonly WsPrintSection[];
  readonly cards?: readonly string[];
}

export type WorkspacePrint =
  | { readonly extended: false; readonly sheet: PrintSheet }
  | {
    readonly extended: true;
    readonly name: string;
    readonly subject?: string;
    readonly brief: Brief | null;
    readonly data: readonly SharedValue[];
    readonly resources: readonly WsPrintResource[];
    readonly methods: readonly WsPrintMethod[];
    readonly phases: readonly WsPrintPhase[];
    readonly notebook: readonly WsPrintFinding[];
    readonly deliverable: WsPrintDeliverable | null;
  };

/* -- Bausteine -------------------------------------------------------------------------------------------------------- */

const numberOf = (plan: WorkspacePlan, task: string): number => plan.tasks.find((p) => p.id === task)?.n ?? 0;

/** Die ganze Nummerierung kennt der Plan des GANZEN Raums; ein Plan einer Phase hat nur ihre Aufgaben (Nummern bleiben die ganzen). */
function needsOf(ws: Workspace, plan: WorkspacePlan, needs: readonly string[]): PrintNeed[] {
  const out: PrintNeed[] = [];
  for (const raw of needs) {
    const r = resolveNeed(ws, raw);
    if (r.kind === 'task') {
      const task = ws.phases.flatMap((p) => p.tasks).find((k) => k.id === r.id);
      out.push({ kind: 'task', n: numberOf(plan, r.id) || taskNumber(ws, r.id), title: task?.title ?? r.id });
    } else if (r.kind === 'finding') {
      out.push({ kind: 'finding', name: ws.findings.find((f) => f.id === r.id)?.name ?? r.id, n: numberOf(plan, r.task) || taskNumber(ws, r.task) });
    }
  }
  return out;
}

/** Die Nummer einer Aufgabe im ganzen Raum (wie `planWorkspace`: über alle Phasen, ab 1). */
function taskNumber(ws: Workspace, id: string): number {
  const i = ws.phases.flatMap((p) => p.tasks).findIndex((k) => k.id === id);
  return i < 0 ? 0 : i + 1;
}

/** `{{finding:<id>}}` auf dem Blatt: eine Lücke mit dem Namen des Befunds (der Wert steht im Heft des Schülers, nie hier). */
export function paperText(text: string, ws: Workspace): string {
  const filled = text.replace(/\{\{finding:([^}|]+)\}\}/g, (_, id: string) => t('cogitaWorkspacePrint.sheet.findingSlot', { name: ws.findings.find((f) => f.id === id.trim())?.name ?? id.trim() }));
  return viewMarkup(filled, (id) => resourcesOf(ws).find((r) => r.id === id)?.name ?? null, 'plain');
}

/** L14 — der Auftrag auf dem Blatt: Lage, Ziel, Grenzen und Erfolg mit dem Namen des Materials statt {{material:…}}. */
const paperBrief = (b: Brief | null, ws: Workspace): Brief | null => (b === null ? null : {
  ...b, ...(b.context === undefined ? {} : { context: paperText(b.context, ws) }), ...(b.objective === undefined ? {} : { objective: paperText(b.objective, ws) }),
  constraints: b.constraints.map((c) => paperText(c, ws)), success: b.success.map((c) => paperText(c, ws))
});

/** `{{finding:<id>}}` im Schlüssel: der Schlüsselwert. */
function keyText(text: string, plan: WorkspacePlan): string {
  const filled = text.replace(/\{\{finding:([^}|]+)\}\}/g, (all, id: string) => { const k = plan.findings.get(id.trim())?.key; return k == null ? all : findingText(k); });
  return viewMarkup(filled, (id) => resourcesOf(plan.ws).find((r) => r.id === id)?.name ?? null, 'plain');
}

const isExplain = (c: PlannedItem): boolean => c.kind === 'text' && c.role === 'explain' && c.when === undefined;

/** Die Zeile einer Frage: Beschriftung (verfasst, sonst der Name des Befunds), die Frage klein, die Einheit — nie die Antwort. */
function lineOf(ws: Workspace, c: Extract<PlannedItem, { kind: 'question' }>, stepIndex: number): PaperItem {
  const card = c.card ?? null;
  const finding = c.finding === undefined ? undefined : ws.findings.find((f) => f.id === c.finding);
  return { kind: 'line', role: c.role, index: stepIndex, label: c.label || finding?.name || '', prompt: promptOf(card), unit: unitOf(card) || (finding?.unit ?? '') };
}

/** Die Stücke einer Aufgabe auf Papier: Erklärungen, Material, Folien (mit Namen), Abläufe („in der App"), Zeilen; Platz vor dem Endwert. */
function paperItems(ws: Workspace, p: WsTaskPlan, space: number, nameOf: NameOf): PaperItem[] {
  const out: PaperItem[] = [];
  let step = 0;
  let spaced = false;
  for (const c of p.items) {
    if (c.kind === 'question') {
      if (c.card == null) continue;
      if (c.role === 'final' && !spaced && space > 0) { out.push({ kind: 'space', lines: space }); spaced = true; }
      if (c.role === 'step') step += 1;
      out.push(lineOf(ws, c, c.role === 'step' ? step : 0));
    } else if (isExplain(c) && c.kind === 'text') out.push({ kind: 'text', text: paperText(c.text, ws), ...(c.image === undefined ? {} : { image: c.image }) });
    else if (c.kind === 'resource') out.push({ kind: 'resource', name: ws.resources.find((r) => r.id === c.resource)?.name ?? c.resource });
    else if (c.kind === 'slide') out.push({ kind: 'slides', names: c.slides.map(nameOf) });
    else if (c.kind === 'flow') out.push({ kind: 'flow', name: nameOf(c.flow) });
  }
  if (!spaced && space > 0) out.push({ kind: 'space', lines: space });
  return out;
}

/* -- Das Blatt -------------------------------------------------------------------------------------------------------- */

/**
 * DAS BLATT eines Arbeitsraums. `sheet`: der alte Plan desselben Arkusz (`planSheet`) — für einen alten Arkusz ist das Blatt genau
 * `printSheet(sheet)`. `plan`: der Plan des Raums (mit `phase`: nur diese Phase, wie beim alten Druck).
 */
export function workspacePrint(sheet: SheetPlan, plan: WorkspacePlan, nameOf: NameOf = plainName): WorkspacePrint {
  const ws = plan.ws;
  if (!ws.extended) return { extended: false, sheet: printSheet(sheet) };
  const phases: WsPrintPhase[] = [];
  for (const phase of ws.phases) {
    const tasks = plan.tasks.filter((p) => p.phase?.id === phase.id);
    if (tasks.length === 0) continue;
    phases.push({
      id: phase.id, name: phase.name, purpose: phase.purpose, ...(phase.intro === undefined ? {} : { intro: phase.intro }),
      tasks: tasks.map((p): WsPrintTask => {
        const task = p.task!;
        return {
          n: p.n, id: p.id, title: task.title, text: paperText(task.text, ws), hints: task.hints,
          needs: needsOf(ws, plan, task.needs),
          uses: task.uses.map((id) => ws.resources.find((r) => r.id === id)?.name ?? id),
          methods: task.methods.map((id) => ws.methods.find((m) => m.id === id)?.name ?? id),
          items: paperItems(ws, p, task.space, nameOf),
          ...(task.image === undefined ? {} : { image: task.image }),
          ...(task.orient === undefined ? {} : { orient: {
            ...(task.orient.known === undefined ? {} : { known: paperText(task.orient.known, ws) }), ...(task.orient.discover === undefined ? {} : { discover: paperText(task.orient.discover, ws) }),
            ...(task.orient.why === undefined ? {} : { why: paperText(task.orient.why, ws) })
          } })
        };
      })
    });
  }
  const d = ws.deliverable;
  const dp = plan.deliverable;
  return {
    extended: true, name: ws.name, ...(ws.subject === undefined ? {} : { subject: ws.subject }), brief: paperBrief(briefOf(ws), ws), data: ws.data,
    resources: ws.resources.map((r): WsPrintResource => ({
      id: r.id, name: r.name, kind: r.kind, ...(r.text === undefined ? {} : { text: paperText(r.text, ws) }), values: r.values,
      ...(r.table === undefined ? {} : { table: r.table }), ...(r.passage === undefined ? {} : { passage: { work: plainName(r.passage.work), locator: r.passage.locator } }),
      ...(r.media === undefined ? {} : { media: nameOf(r.media) }), ...(r.graphic === undefined ? {} : { graphic: nameOf(r.graphic) }),
      slides: r.slides.map(nameOf), opensAfter: needsOf(ws, plan, r.needs)
    })),
    methods: ws.methods.map((m): WsPrintMethod => ({
      id: m.id, name: m.name, ...(m.text === undefined ? {} : { text: m.text }), towers: [...m.towers, ...m.groups].map(nameOf), slides: m.slides.map(nameOf),
      flows: m.flows.map(nameOf), sources: m.sources.map((s) => ({ work: plainName(s.work), locator: s.locator })),
      ...(m.images.length === 0 ? {} : { images: m.images })
    })),
    phases,
    notebook: ws.findings.map((f): WsPrintFinding => ({
      id: f.id, name: f.name, type: f.type, unit: f.unit ?? '', task: numberOf(plan, f.task) || taskNumber(ws, f.task),
      ...(f.question === undefined && f.value !== undefined ? { given: findingText(f.value) } : {}),
      ...(statusOf(f.status) === null ? {} : { status: statusOf(f.status)! }),
      ...(hasStatement(f) ? { statement: paperText(fillStatement(statementTemplate(f, null) ?? '', t('cogitaWorkspacePrint.sheet.valueSlot'), (id) => t('cogitaWorkspacePrint.sheet.findingSlot', { name: ws.findings.find((x) => x.id === id)?.name ?? id })), ws) } : {})
    })),
    deliverable: d === null || dp === null ? null : {
      title: d.title, ...(d.text === undefined ? {} : { text: paperText(d.text, ws) }), needs: needsOf(ws, plan, d.needs),
      findings: d.findings.map((id) => ws.findings.find((f) => f.id === id)?.name ?? id),
      items: paperItems(ws, dp, 0, nameOf), write: d.write ? d.space : 0,
      ...paperSections(ws)
    }
  };
}

/** X8 — Abschnitte und Karten des Ergebnisses für das Blatt (nichts, wenn der Raum sie nicht hat). */
function paperSections(ws: Workspace): { sections?: WsPrintSection[]; cards?: string[] } {
  const sections = assemblySections(ws);
  if (sections.length === 0) return {};
  const nameOfCard = (id: string) => ws.findings.find((f) => f.id === id)?.name ?? ws.resources.find((r) => r.id === id)?.name ?? id;
  return {
    sections: sections.map((s) => ({
      id: s.id, title: s.id === '~main' ? t('cogitaWorkspace.assembly.main') : s.title, ...(s.text === undefined ? {} : { text: paperText(s.text, ws) }),
      ...(s.min === undefined ? {} : { min: s.min }), ...(s.max === undefined ? {} : { max: s.max }), lines: Math.max(3, Math.min(12, (s.max ?? s.min ?? 2) * 2))
    })),
    cards: assemblyPool(ws).map(nameOfCard)
  };
}

/* -- Der Schlüssel ---------------------------------------------------------------------------------------------------- */

export type KeyItem =
  | { readonly kind: 'answer'; readonly role: 'question' | 'formula' | 'step' | 'final'; readonly index: number; readonly label: string; readonly prompt: string; readonly answer: string }
  | { readonly kind: 'feedback'; readonly text: string; readonly when?: 'right' | 'wrong' }
  | { readonly kind: 'conclusion'; readonly text: string };

export interface KeyFinding {
  readonly id: string;
  readonly name: string;
  /** Der Schlüsselwert in Worten (leer: keiner — die eigene Antwort gilt). */
  readonly value: string;
  readonly own: boolean;
  readonly task: number;
  /** L3 — die Aussage mit dem Schlüsselwert (und, wenn anders, die nach einer falschen Antwort). */
  readonly statement?: string;
  readonly statementIfWrong?: string;
}

/** X8 — ein Kriterium im Schlüssel: Name, Gewicht, Pflicht, was es prüft (in Worten), die Rückmeldungen. */
export interface KeyCriterion {
  readonly id: string;
  readonly name: string;
  readonly weight: number;
  readonly required: boolean;
  readonly says: string;
  readonly met?: string;
  readonly unmet?: string;
}

export interface KeyCriteria {
  /** Wann der Teil bestanden ist, in Worten. */
  readonly rule: string;
  readonly list: readonly KeyCriterion[];
}

export interface WsKeyTask {
  readonly n: number;
  readonly id: string;
  readonly title: string;
  readonly weight: number;
  readonly items: readonly KeyItem[];
  readonly findings: readonly KeyFinding[];
  readonly solution?: string;
  readonly criteria?: KeyCriteria;
}

export interface WsKeyPhase {
  readonly id: string;
  readonly name: string;
  readonly purpose: Purpose;
  readonly tasks: readonly WsKeyTask[];
}

export type WorkspaceKey =
  | { readonly extended: false; readonly phases: KeyPhase[] }
  | {
    readonly extended: true;
    readonly phases: readonly WsKeyPhase[];
    readonly findings: readonly KeyFinding[];
    readonly deliverable: { readonly title: string; readonly items: readonly KeyItem[]; readonly findings: readonly string[]; readonly model?: string; readonly criteria?: KeyCriteria } | null;
  };

function keyItems(plan: WorkspacePlan, p: WsTaskPlan): KeyItem[] {
  const out: KeyItem[] = [];
  let step = 0;
  for (const c of p.items) {
    if (c.kind === 'question') {
      if (c.card == null) continue;
      if (c.role === 'step') step += 1;
      const finding = c.finding === undefined ? undefined : plan.ws.findings.find((f) => f.id === c.finding);
      out.push({ kind: 'answer', role: c.role, index: c.role === 'step' ? step : 0, label: c.label || finding?.name || '', prompt: promptOf(c.card), answer: answerText(c.card) });
    } else if (c.kind === 'text' && c.role === 'conclusion') out.push({ kind: 'conclusion', text: keyText(c.text, plan) });
    else if (c.kind === 'text' && !isExplain(c)) out.push({ kind: 'feedback', text: keyText(c.text, plan), ...(c.when === undefined ? {} : { when: c.when }) });
  }
  return out;
}

const keyFinding = (plan: WorkspacePlan, id: string): KeyFinding | null => {
  const pf = plan.findings.get(id);
  if (pf === undefined) return null;
  const f = pf.finding;
  const valueOf = (x: string): string | null => { const k = plan.findings.get(x)?.key; return k == null ? null : findingText(k); };
  const say = (tpl: string | undefined): string | undefined => (tpl === undefined ? undefined : keyText(fillStatement(tpl, valueOf(f.id), valueOf), plan));
  const statement = hasStatement(f) ? say(statementTemplate(f, null)) : undefined;
  const ifWrong = hasStatement(f) ? say(statementTemplate(f, 'wrong')) : undefined;
  return {
    id: f.id, name: f.name, value: pf.key === null ? '' : findingText(pf.key), own: f.verify === 'own' || pf.key === null, task: numberOf(plan, f.task) || taskNumber(plan.ws, f.task),
    ...(statement === undefined ? {} : { statement }), ...(ifWrong === undefined || ifWrong === statement ? {} : { statementIfWrong: ifWrong })
  };
};

/** Eine Bedingung in Worten (Teile mit „und", Alternativen mit „oder"). */
function conditionText(ws: Workspace, owner: string, c: Condition): string {
  const name = (id: string) => ws.findings.find((f) => f.id === id)?.name ?? ws.resources.find((r) => r.id === id)?.name ?? id;
  const parts: string[] = [];
  if (c.finding !== undefined) parts.push(t(c.grade === 'right' ? 'cogitaWorkspacePrint.key.crit.findingRight' : 'cogitaWorkspacePrint.key.crit.finding', { name: name(c.finding) }));
  if (c.range !== undefined) {
    const [lo, hi] = c.range;
    const unit = c.unit ?? (c.finding === undefined ? undefined : ws.findings.find((f) => f.id === c.finding)?.unit) ?? '';
    parts.push(lo !== null && hi !== null ? t('cogitaWorkspacePrint.key.crit.range', { lo, hi, unit }) : lo !== null ? t('cogitaWorkspacePrint.key.crit.atLeast', { n: lo, unit }) : t('cogitaWorkspacePrint.key.crit.atMost', { n: hi ?? 0, unit }));
  }
  if (c.keywords !== undefined) parts.push(t('cogitaWorkspacePrint.key.crit.keywords', { min: c.keywords.min, list: c.keywords.words.map((w) => w.split('|').join(' / ')).join(', ') }));
  if (c.item !== undefined || c.question !== undefined) {
    const task = tasksOf(ws).find((k) => k.id === owner);
    const items = owner === DELIVERABLE ? [] : task === undefined ? [] : taskItems(ws, task);
    const hit = items.find((x) => x.key === c.item || (x.kind === 'question' && x.question === c.question));
    const label = (hit?.kind === 'question' ? hit.label : undefined) || c.item || c.question || '';
    parts.push(t(c.independent === true ? 'cogitaWorkspacePrint.key.crit.itemAlone' : 'cogitaWorkspacePrint.key.crit.item', { name: label }));
  }
  if (c.assembled !== undefined) {
    const section = c.assembled.section === undefined ? undefined : assemblySections(ws).find((s) => s.id === c.assembled!.section);
    parts.push(t(section === undefined ? 'cogitaWorkspacePrint.key.crit.assembled' : 'cogitaWorkspacePrint.key.crit.assembledIn', { min: c.assembled.min, list: c.assembled.ids.map(name).join(', '), section: section?.title ?? '' }));
  }
  if (c.before !== undefined) parts.push(t('cogitaWorkspacePrint.key.crit.before', { a: name(c.before[0]), b: name(c.before[1]) }));
  const own = parts.join(t('cogitaWorkspacePrint.key.crit.and'));
  const alts = (c.any ?? []).map((a) => conditionText(ws, owner, a)).filter((x) => x !== '');
  if (alts.length === 0) return own;
  const either = alts.join(t('cogitaWorkspacePrint.key.crit.or'));
  return own === '' ? either : `${own}${t('cogitaWorkspacePrint.key.crit.and')}(${either})`;
}

function keyCriteria(ws: Workspace, owner: string, c: Criteria | undefined): KeyCriteria | undefined {
  if (c === undefined || c.list.length === 0) return undefined;
  const rule = c.minimum !== undefined ? t('cogitaWorkspacePrint.key.crit.ruleMinimum', { n: c.minimum, count: c.list.length })
    : c.score !== undefined ? t('cogitaWorkspacePrint.key.crit.ruleScore', { n: Math.round(c.score * 100) }) : t('cogitaWorkspacePrint.key.crit.ruleAll');
  return {
    rule,
    list: c.list.map((k) => ({
      id: k.id, name: k.name, weight: k.weight, required: k.required, says: conditionText(ws, owner, k.when),
      ...(k.met === undefined ? {} : { met: k.met }), ...(k.unmet === undefined ? {} : { unmet: k.unmet })
    }))
  };
}

/** DER SCHLÜSSEL eines Arbeitsraums (ein alter Arkusz: genau `answerKey`). */
export function workspaceKey(sheet: SheetPlan, plan: WorkspacePlan): WorkspaceKey {
  const ws = plan.ws;
  if (!ws.extended) return { extended: false, phases: answerKey(sheet) };
  const phases: WsKeyPhase[] = [];
  for (const phase of ws.phases) {
    const tasks = plan.tasks.filter((p) => p.phase?.id === phase.id);
    if (tasks.length === 0) continue;
    phases.push({
      id: phase.id, name: phase.name, purpose: phase.purpose,
      tasks: tasks.map((p): WsKeyTask => ({
        n: p.n, id: p.id, title: p.task!.title, weight: p.weight, items: keyItems(plan, p),
        findings: ws.findings.filter((f) => f.task === p.id).flatMap((f) => { const k = keyFinding(plan, f.id); return k === null ? [] : [k]; }),
        ...(p.task!.solution === undefined ? {} : { solution: keyText(p.task!.solution, plan) }),
        ...(keyCriteria(ws, p.id, p.task!.criteria) === undefined ? {} : { criteria: keyCriteria(ws, p.id, p.task!.criteria)! })
      }))
    });
  }
  const d = ws.deliverable;
  const dp = plan.deliverable;
  return {
    extended: true, phases,
    findings: ws.findings.flatMap((f) => { const k = keyFinding(plan, f.id); return k === null ? [] : [k]; }),
    deliverable: d === null || dp === null ? null : {
      title: d.title, items: keyItems(plan, dp), findings: d.findings.map((id) => ws.findings.find((f) => f.id === id)?.name ?? id),
      ...(d.model === undefined ? {} : { model: keyText(d.model, plan) }),
      ...(keyCriteria(ws, DELIVERABLE, d.criteria) === undefined ? {} : { criteria: keyCriteria(ws, DELIVERABLE, d.criteria)! })
    }
  };
}
