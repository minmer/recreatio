/**
 * 2026-12-13 — DER ARBEITSRAUM (documentation/cogita-workspaces/DESIGN.md §2): ein Arkusz, verallgemeinert zu einem Raum für eine
 * Aufgabe aus einem beliebigen Fach — rein (ohne React, ohne Speicher), auch im Jint-Bündel des Dienstes.
 * <code>
 *   Auftrag     brief: Rolle, Ziel, Lage, Grenzen, woran der Erfolg zu erkennen ist        (fehlt er: "story" des alten Arkusz)
 *   Material    resources: Text, Stelle eines Werks der Bibliothek, Tabelle, Werte, Bild, Medium, Folien — "needs": erst später offen
 *               (die alten gemeinsamen Daten "data" sind das Material `~data`)
 *   Methoden    methods: Erklärung, Türme, Gruppen, Folien, Abläufe, Stellen in der Bibliothek
 *   Aufgaben    phases[].tasks[] wie bisher + "needs" (Aufgaben / Befunde), "uses" (Material), "methods", "content" (der Reihe nach:
 *               Text, Folien, Fragen, Rückmeldung, Schluss, ein Ablauf, ein Material), "complete", "weight"
 *   Befunde     findings: was eine Aufgabe ergibt (Zahl + Einheit, Text, Wahl, Beleg, Schluss) — geprüft wird mit der Frage, weiter
 *               gegeben wird der GEPRÜFTE Wert (`workspaceState.ts`), nie die Eingabe
 *   Ergebnis    deliverable: was am Ende steht (Fragen, Befunde, ein eigener Text, eine Musterlösung)
 * </code>
 * Ein alter Arkusz IST ein Arbeitsraum: `readWorkspace` liest ihn genau wie `readWorksheet` (dieselben Phasen, Aufgaben, Stufen), und
 * `workspaceJson` schreibt ihn genau wie `worksheetJson` — neue Schlüssel erscheinen nur, wenn sie gesetzt sind.
 */

import { isObject } from '../../core/jsonKit';
import { readWorksheet, worksheetJson, type Phase, type SharedValue, type Worksheet, type WorksheetTask } from '../layers/layers';

/* -- Bausteine ---------------------------------------------------------------------------------------------------------- */

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const opt = (v: unknown): string | undefined => { const s = text(v); return s === '' ? undefined : s; };
const strings = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map(text).filter((x) => x !== ''))];
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** Eine Kennung je Stück: die gegebene, sonst `<prefix><n>` — nie doppelt (wie `layers.ts`). */
const idsFor = (items: readonly Record<string, unknown>[], prefix: string, taken = new Set<string>()): string[] => items.map((o, i) => {
  let id = text(o.id);
  if (id === '' || taken.has(id)) { let n = i + 1; while (taken.has(`${prefix}${n}`)) n += 1; id = `${prefix}${n}`; }
  taken.add(id);
  return id;
});

/** Kennungen, die der Raum selbst vergibt, beginnen mit `~` — eine verfasste Kennung darf das nicht (`workspace.reservedId`). */
export const RESERVED = '~';
/** Das Ergebnis im Graphen und in der Stelle des Lernenden (`visited`). */
export const DELIVERABLE = '~deliverable';
/** Die alten gemeinsamen Daten ("data") als Material. */
export const DATA_RESOURCE = '~data';

/* -- Werte eines Befunds ------------------------------------------------------------------------------------------------ */

export const FINDING_TYPES = ['number', 'text', 'choice', 'evidence', 'conclusion'] as const;
export type FindingType = (typeof FINDING_TYPES)[number];

/** Andere Worte für dieselbe Art (ein Fach nennt sie anders; der Code kennt nur die fünf). */
const FINDING_ALIAS: Readonly<Record<string, FindingType>> = {
  number: 'number', quantity: 'number', measurement: 'number', value: 'number', calculation: 'number',
  text: 'text', fact: 'text', observation: 'text', date: 'text',
  choice: 'choice', classification: 'choice', category: 'choice', option: 'choice',
  evidence: 'evidence', source: 'evidence', quote: 'evidence', citation: 'evidence',
  conclusion: 'conclusion', claim: 'conclusion', interpretation: 'conclusion', argument: 'conclusion', thesis: 'conclusion'
};

/** Die Art eines Befunds aus dem Gespeicherten (unbekannt → `text`). */
export const readFindingType = (v: unknown): FindingType => FINDING_ALIAS[text(v).toLowerCase()] ?? 'text';

/** Eine Stelle in einem Werk der Bibliothek (dieselbe Gestalt wie `reading/readingSpec.ts` `PassageRef`). */
export interface PassageRef {
  readonly work: string;
  readonly locator: string;
}

export const readPassageRef = (raw: unknown): PassageRef | undefined => {
  if (typeof raw === 'string') return text(raw) === '' ? undefined : { work: text(raw), locator: '' };
  if (!isObject(raw)) return undefined;
  const work = text(raw.work ?? raw.value);
  return work === '' ? undefined : { work, locator: text(raw.locator) };
};
const passageJson = (p: PassageRef): Record<string, unknown> => ({ work: p.work, ...(p.locator === '' ? {} : { locator: p.locator }) });

/** Der Wert eines Befunds — geprüft (der Schlüssel oder die eigene, richtige Antwort) oder eingegeben. */
export type FindingValue =
  | { readonly type: 'number'; readonly value: number | null; readonly unit?: string; readonly text: string }
  | { readonly type: 'text' | 'conclusion'; readonly text: string }
  | { readonly type: 'choice'; readonly choices: readonly string[] }
  | { readonly type: 'evidence'; readonly text: string; readonly passage?: PassageRef; readonly lines?: readonly number[]; readonly resource?: string };

/** "7,6" / "7.6" / "7 600" / "1,2e3" → Zahl (ohne Einheit); sonst `null`. */
export function parseDecimal(v: string): number | null {
  const s = v.trim().replace(/[\s  ]/g, '').replace(/[·×]10\^?/g, 'e').replace(',', '.');
  const m = /^[-+−]?\d*\.?\d+(?:e[-+−]?\d+)?/i.exec(s);
  if (m === null) return null;
  const n = Number(m[0].replace(/−/g, '-'));
  return Number.isFinite(n) ? n : null;
}

/** Ein Wert, wie ihn das JSON nennt ("value" eines Befunds), in der Art des Befunds. */
export function readFindingValue(type: FindingType, raw: unknown, unit?: string): FindingValue | undefined {
  if (raw === undefined || raw === null) return undefined;
  switch (type) {
    case 'number': {
      const n = finite(raw) ?? (typeof raw === 'string' ? parseDecimal(raw) : null);
      if (n === null && text(raw) === '') return undefined;
      const shown = typeof raw === 'number' ? String(raw) : text(raw);
      return { type, value: n, ...(unit === undefined ? {} : { unit }), text: shown };
    }
    case 'choice': {
      const choices = strings(raw);
      return choices.length === 0 ? undefined : { type, choices };
    }
    case 'evidence': {
      if (typeof raw === 'string') return text(raw) === '' ? undefined : { type, text: text(raw) };
      if (!isObject(raw)) return undefined;
      const passage = readPassageRef(raw.passage);
      const lines = (Array.isArray(raw.lines) ? raw.lines : []).map(finite).filter((n): n is number => n !== null).map((n) => Math.round(n));
      const resource = opt(raw.resource);
      const t = text(raw.text);
      if (t === '' && passage === undefined && resource === undefined) return undefined;
      return { type, text: t, ...(passage === undefined ? {} : { passage }), ...(lines.length === 0 ? {} : { lines }), ...(resource === undefined ? {} : { resource }) };
    }
    default: {
      const t = typeof raw === 'number' ? String(raw) : text(raw);
      return t === '' ? undefined : { type, text: t };
    }
  }
}

/** Der Wert, wie er im JSON steht (die Umkehrung von `readFindingValue`). */
export function findingValueJson(v: FindingValue): unknown {
  switch (v.type) {
    case 'number': return v.value ?? v.text;
    case 'choice': return v.choices.length === 1 ? v.choices[0] : [...v.choices];
    case 'evidence': return v.passage === undefined && v.lines === undefined && v.resource === undefined ? v.text
      : { ...(v.text === '' ? {} : { text: v.text }), ...(v.passage === undefined ? {} : { passage: passageJson(v.passage) }), ...(v.lines === undefined ? {} : { lines: [...v.lines] }), ...(v.resource === undefined ? {} : { resource: v.resource }) };
    default: return v.text;
  }
}

/* -- Teile des Raums ---------------------------------------------------------------------------------------------------- */

export interface Brief {
  /** Wer der Lernende in dieser Aufgabe ist (Ingenieurin, Laborant, Archivar, Kritikerin …). */
  readonly role?: string;
  /** Was herauskommen soll. */
  readonly objective?: string;
  /** Die Lage (Markup). */
  readonly context?: string;
  readonly constraints: readonly string[];
  /** Woran man erkennt, dass es gelungen ist. */
  readonly success: readonly string[];
}

export const RESOURCE_KINDS = ['document', 'passage', 'dataset', 'measurement', 'image', 'diagram', 'reference', 'media'] as const;
/** Nur ein Hinweis für die Anzeige (Symbol, Wort) — was gezeigt wird, sagen die gesetzten Schlüssel. */
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export interface DataTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly (string | number)[])[];
}

export interface Resource {
  readonly id: string;
  readonly name: string;
  readonly kind: ResourceKind;
  /** Markup (auch ```chart, Tabellen, $…$). */
  readonly text?: string;
  /** Eine Stelle eines Werks der Bibliothek (gelesen wie eine Lektüre-Frage, `reading/PassageLines.tsx`). */
  readonly passage?: PassageRef;
  /** Ein Medium der Baza (Doc `media`: Bild, Ton, Film). */
  readonly media?: string;
  /** Folien der Baza. */
  readonly slides: readonly string[];
  /** Eine Grafik der Baza (Doc `graphic`). */
  readonly graphic?: string;
  readonly table?: DataTable;
  /** Werte wie die gemeinsamen Daten (Symbol, Name, Wert, Einheit). */
  readonly values: readonly SharedValue[];
  /** Erst offen, wenn diese Aufgaben erledigt / Befunde geprüft sind (leer: von Anfang an). */
  readonly needs: readonly string[];
  /** Das alte "data" eines Arkusz (wird nie als Material geschrieben). */
  readonly legacy?: true;
}

export interface Method {
  readonly id: string;
  readonly name: string;
  readonly text?: string;
  readonly towers: readonly string[];
  readonly groups: readonly string[];
  readonly slides: readonly string[];
  readonly flows: readonly string[];
  /** Stellen in Werken der Bibliothek. */
  readonly sources: readonly PassageRef[];
}

export interface Finding {
  readonly id: string;
  readonly name: string;
  readonly type: FindingType;
  /** Die Aufgabe, die ihn ergibt (Pflicht — `workspace.findingNoTask`). */
  readonly task: string;
  /** Die Frage, deren Antwort ihn einreicht (Kennung oder `@name`); fehlt sie, steht er nach der Aufgabe einfach fest. */
  readonly question?: string;
  /** Der Wert laut Autor (sonst die richtige Antwort der Frage). */
  readonly value?: FindingValue;
  readonly unit?: string;
  /** `key` (Vorgabe): weiter gilt der Wert des Schlüssels; `own`: die eigene Antwort, wenn sie richtig war (sonst der Schlüssel). */
  readonly verify: 'key' | 'own';
  readonly note?: string;
}

export type TextRole = 'explain' | 'feedback' | 'conclusion';
export type QuestionRole = 'question' | 'formula' | 'step' | 'final';

/** Ein Stück des Inhalts einer Aufgabe (der Reihe nach). `key`: bleibt, solange das Stück bleibt (Stelle des Lernenden). */
export type ContentItem =
  | { readonly kind: 'text'; readonly key: string; readonly text: string; readonly role: TextRole; readonly when?: 'right' | 'wrong' }
  | { readonly kind: 'slide'; readonly key: string; readonly slides: readonly string[] }
  | { readonly kind: 'question'; readonly key: string; readonly question: string; readonly label: string; readonly role: QuestionRole; readonly finding?: string }
  | { readonly kind: 'flow'; readonly key: string; readonly flow: string }
  | { readonly kind: 'resource'; readonly key: string; readonly resource: string };

export interface WsTask extends WorksheetTask {
  /** Aufgaben und Befunde, die vorher da sein müssen (Kennungen; "task:" / "finding:" davor ist erlaubt). */
  readonly needs: readonly string[];
  /** Material, mit dem die Aufgabe arbeitet (ist es noch zu, ist sie es auch). */
  readonly uses: readonly string[];
  readonly methods: readonly string[];
  /** Der verfasste Inhalt (ohne die Stufen formula/steps/final — die hängt `taskItems` an). */
  readonly content: readonly ContentItem[];
  /** `answered` (Vorgabe, wie bisher): erledigt, wenn jede Frage einmal beantwortet ist; `correct`: erst, wenn alle stimmen. */
  readonly complete: 'answered' | 'correct';
  /** Gewicht in der Bewertung (Vorgabe 1). */
  readonly weight: number;
}

export interface WsPhase extends Phase {
  readonly tasks: readonly WsTask[];
}

export interface Deliverable {
  readonly title: string;
  readonly text?: string;
  readonly needs: readonly string[];
  /** Die Befunde, die das Ergebnis zusammenstellt (in dieser Reihenfolge). */
  readonly findings: readonly string[];
  readonly content: readonly ContentItem[];
  /** Ein eigener Text des Lernenden (Bericht, Deutung, Entwurf) — gemerkt, nicht bewertet. */
  readonly write: boolean;
  /** Die Musterlösung (nach dem Abgeben, im Schlüssel). */
  readonly model?: string;
  readonly space: number;
}

export interface Workspace extends Worksheet {
  readonly phases: readonly WsPhase[];
  readonly brief: Brief | null;
  /** Das verfasste Material (das alte "data" steht in `data`; beides zusammen: `resourcesOf`). */
  readonly resources: readonly Resource[];
  readonly methods: readonly Method[];
  readonly findings: readonly Finding[];
  readonly deliverable: Deliverable | null;
  /** Trägt das Dokument einen der neuen Schlüssel? (Sonst ist es ein Arkusz wie bisher.) */
  readonly extended: boolean;
}

/* -- Lesen -------------------------------------------------------------------------------------------------------------- */

const TEXT_ROLES: readonly TextRole[] = ['explain', 'feedback', 'conclusion'];
const QUESTION_ROLES: readonly QuestionRole[] = ['question', 'formula', 'step', 'final'];

/** Der Inhalt einer Aufgabe (oder des Ergebnisses) aus dem JSON; Unbekanntes fällt weg. */
export function readContent(raw: unknown): ContentItem[] {
  const items = list(raw);
  const keys = idsFor(items, 'c');
  return items.flatMap((o, i): ContentItem[] => {
    const key = keys[i]!;
    const q = opt(o.question);
    if (q !== undefined) {
      const role = (QUESTION_ROLES as readonly string[]).includes(text(o.role)) ? (text(o.role) as QuestionRole) : 'question';
      return [{ kind: 'question', key, question: q, label: text(o.label), role, ...(opt(o.finding) === undefined ? {} : { finding: opt(o.finding)! }) }];
    }
    const slides = strings(o.slides ?? o.slide);
    if (slides.length > 0) return [{ kind: 'slide', key, slides }];
    if (opt(o.flow) !== undefined) return [{ kind: 'flow', key, flow: opt(o.flow)! }];
    if (opt(o.resource) !== undefined) return [{ kind: 'resource', key, resource: opt(o.resource)! }];
    const body = text(o.text);
    if (body === '') return [];
    const role = (TEXT_ROLES as readonly string[]).includes(text(o.role)) ? (text(o.role) as TextRole) : 'explain';
    const when = o.when === 'right' || o.when === 'wrong' ? o.when : undefined;
    return [{ kind: 'text', key, text: body, role, ...(when === undefined ? {} : { when }) }];
  });
}

export function contentJson(items: readonly ContentItem[]): Record<string, unknown>[] {
  return items.map((c) => {
    switch (c.kind) {
      case 'question': return { id: c.key, question: c.question, ...(c.label === '' ? {} : { label: c.label }), ...(c.role === 'question' ? {} : { role: c.role }), ...(c.finding === undefined ? {} : { finding: c.finding }) };
      case 'slide': return { id: c.key, slides: [...c.slides] };
      case 'flow': return { id: c.key, flow: c.flow };
      case 'resource': return { id: c.key, resource: c.resource };
      default: return { id: c.key, text: c.text, ...(c.role === 'explain' ? {} : { role: c.role }), ...(c.when === undefined ? {} : { when: c.when }) };
    }
  });
}

function readTable(raw: unknown): DataTable | undefined {
  if (!isObject(raw)) return undefined;
  const columns = (Array.isArray(raw.columns) ? raw.columns : []).map((c) => (typeof c === 'number' ? String(c) : text(c)));
  const rows = (Array.isArray(raw.rows) ? raw.rows : []).filter(Array.isArray).map((r) => (r as unknown[]).map((x) => (finite(x) ?? (typeof x === 'string' ? x.trim() : ''))));
  return columns.length === 0 && rows.length === 0 ? undefined : { columns, rows };
}

function readValues(raw: unknown): SharedValue[] {
  return list(raw).flatMap((o): SharedValue[] => {
    const symbol = text(o.symbol);
    const value = finite(o.value) ?? (typeof o.value === 'string' && o.value.trim() !== '' ? o.value.trim() : null);
    if (symbol === '' && text(o.name) === '') return [];
    return [{ symbol, name: text(o.name), value: value ?? '', ...(opt(o.unit) === undefined ? {} : { unit: opt(o.unit)! }), ...(opt(o.note) === undefined ? {} : { note: opt(o.note)! }) }];
  });
}
const valuesJson = (vs: readonly SharedValue[]) => vs.map((v) => ({ symbol: v.symbol, name: v.name, value: v.value, ...(v.unit === undefined ? {} : { unit: v.unit }), ...(v.note === undefined ? {} : { note: v.note }) }));

function readBrief(raw: unknown): Brief | null {
  if (typeof raw === 'string') return text(raw) === '' ? null : { objective: text(raw), constraints: [], success: [] };
  if (!isObject(raw)) return null;
  const b: Brief = {
    ...(opt(raw.role) === undefined ? {} : { role: text(raw.role) }), ...(opt(raw.objective) === undefined ? {} : { objective: text(raw.objective) }),
    ...(opt(raw.context) === undefined ? {} : { context: text(raw.context) }), constraints: strings(raw.constraints), success: strings(raw.success)
  };
  return b.role === undefined && b.objective === undefined && b.context === undefined && b.constraints.length === 0 && b.success.length === 0 ? null : b;
}

function readResources(raw: unknown, taken: Set<string>): Resource[] {
  const items = list(raw);
  const ids = idsFor(items, 'r', taken);
  return items.map((o, i): Resource => {
    const kind = (RESOURCE_KINDS as readonly string[]).includes(text(o.kind)) ? (text(o.kind) as ResourceKind) : 'document';
    const passage = readPassageRef(o.passage);
    const table = readTable(o.table);
    return {
      id: ids[i]!, name: text(o.name) || ids[i]!, kind, ...(opt(o.text) === undefined ? {} : { text: text(o.text) }), ...(passage === undefined ? {} : { passage }),
      ...(opt(o.media) === undefined ? {} : { media: opt(o.media)! }), slides: strings(o.slides), ...(opt(o.graphic) === undefined ? {} : { graphic: opt(o.graphic)! }),
      ...(table === undefined ? {} : { table }), values: readValues(o.values), needs: strings(o.needs)
    };
  });
}

function readMethods(raw: unknown, taken: Set<string>): Method[] {
  const items = list(raw);
  const ids = idsFor(items, 'm', taken);
  return items.map((o, i): Method => ({
    id: ids[i]!, name: text(o.name) || ids[i]!, ...(opt(o.text) === undefined ? {} : { text: text(o.text) }),
    towers: strings(o.towers), groups: strings(o.groups), slides: strings(o.slides), flows: strings(o.flows),
    sources: (Array.isArray(o.sources) ? o.sources : []).map(readPassageRef).filter((p): p is PassageRef => p !== undefined)
  }));
}

function readFindings(raw: unknown, taken: Set<string>): Finding[] {
  const items = list(raw);
  const ids = idsFor(items, 'f', taken);
  return items.map((o, i): Finding => {
    const type = readFindingType(o.type);
    const unit = opt(o.unit);
    const value = readFindingValue(type, o.value, unit);
    return {
      id: ids[i]!, name: text(o.name) || ids[i]!, type, task: text(o.task), ...(opt(o.question) === undefined ? {} : { question: opt(o.question)! }),
      ...(value === undefined ? {} : { value }), ...(unit === undefined ? {} : { unit }), verify: o.verify === 'own' ? 'own' : 'key', ...(opt(o.note) === undefined ? {} : { note: text(o.note) })
    };
  });
}

function readDeliverable(raw: unknown): Deliverable | null {
  if (!isObject(raw)) return null;
  const space = finite(raw.space);
  return {
    title: text(raw.title ?? raw.name), ...(opt(raw.text) === undefined ? {} : { text: text(raw.text) }), needs: strings(raw.needs), findings: strings(raw.findings),
    content: readContent(raw.content), write: raw.write === true, ...(opt(raw.model) === undefined ? {} : { model: text(raw.model) }),
    space: space === null ? 10 : Math.max(0, Math.min(60, Math.round(space)))
  };
}

const NEW_TOP = ['brief', 'resources', 'methods', 'findings', 'deliverable'] as const;
const NEW_TASK = ['needs', 'uses', 'methods', 'content', 'complete', 'weight'] as const;

/**
 * EIN ARBEITSRAUM AUS DEM GESPEICHERTEN — ein alter Arkusz genauso wie ein neuer. Was `readWorksheet` liest, bleibt Stück für Stück
 * dasselbe (Kennungen, Reihenfolge, Vorgaben); die neuen Schlüssel kommen dazu (fehlen sie: leer).
 */
export function readWorkspace(id: string, data: unknown): Workspace {
  const d = isObject(data) ? data : {};
  const sheet = readWorksheet(id, d);
  const rawPhases = list(d.phases);
  let extended = NEW_TOP.some((k) => d[k] !== undefined);
  const phases = sheet.phases.map((p, i): WsPhase => {
    const rawTasks = list(rawPhases[i]?.tasks);
    return {
      ...p,
      tasks: p.tasks.map((task, j): WsTask => {
        const o = rawTasks[j] ?? {};
        if (NEW_TASK.some((k) => o[k] !== undefined)) extended = true;
        const weight = finite(o.weight);
        return {
          ...task, needs: strings(o.needs), uses: strings(o.uses), methods: strings(o.methods), content: readContent(o.content),
          complete: o.complete === 'correct' ? 'correct' : 'answered', weight: weight === null ? 1 : Math.max(0, weight)
        };
      })
    };
  });
  const taken = new Set<string>();
  const resources = readResources(d.resources, taken);
  const methods = readMethods(d.methods, new Set());
  const findings = readFindings(d.findings, new Set());
  return { ...sheet, phases, brief: readBrief(d.brief), resources, methods, findings, deliverable: readDeliverable(d.deliverable), extended };
}

/**
 * WIE EIN ARBEITSRAUM GESPEICHERT WIRD: `worksheetJson` (unverändert) + die neuen Schlüssel, wo gesetzt. Für einen alten Arkusz
 * also genau das, was er war; `readWorkspace(id, workspaceJson(w))` ergibt `w` (ohne `ref`, `authored`).
 */
export function workspaceJson(w: Workspace): Record<string, unknown> {
  const base = worksheetJson(w);
  const phases = (base.phases as Record<string, unknown>[]).map((p, i) => ({
    ...p,
    tasks: (p.tasks as Record<string, unknown>[]).map((k, j) => {
      const task = w.phases[i]!.tasks[j]!;
      return {
        ...k, ...(task.needs.length === 0 ? {} : { needs: [...task.needs] }), ...(task.uses.length === 0 ? {} : { uses: [...task.uses] }),
        ...(task.methods.length === 0 ? {} : { methods: [...task.methods] }), ...(task.content.length === 0 ? {} : { content: contentJson(task.content) }),
        ...(task.complete === 'answered' ? {} : { complete: task.complete }), ...(task.weight === 1 ? {} : { weight: task.weight })
      };
    })
  }));
  const b = w.brief;
  const d = w.deliverable;
  return {
    ...base, phases,
    ...(b === null ? {} : { brief: {
      ...(b.role === undefined ? {} : { role: b.role }), ...(b.objective === undefined ? {} : { objective: b.objective }), ...(b.context === undefined ? {} : { context: b.context }),
      ...(b.constraints.length === 0 ? {} : { constraints: [...b.constraints] }), ...(b.success.length === 0 ? {} : { success: [...b.success] })
    } }),
    ...(w.resources.length === 0 ? {} : { resources: w.resources.filter((r) => r.legacy !== true).map((r) => ({
      id: r.id, name: r.name, kind: r.kind, ...(r.text === undefined ? {} : { text: r.text }), ...(r.passage === undefined ? {} : { passage: passageJson(r.passage) }),
      ...(r.media === undefined ? {} : { media: r.media }), ...(r.slides.length === 0 ? {} : { slides: [...r.slides] }), ...(r.graphic === undefined ? {} : { graphic: r.graphic }),
      ...(r.table === undefined ? {} : { table: { columns: [...r.table.columns], rows: r.table.rows.map((x) => [...x]) } }),
      ...(r.values.length === 0 ? {} : { values: valuesJson(r.values) }), ...(r.needs.length === 0 ? {} : { needs: [...r.needs] })
    })) }),
    ...(w.methods.length === 0 ? {} : { methods: w.methods.map((m) => ({
      id: m.id, name: m.name, ...(m.text === undefined ? {} : { text: m.text }), ...(m.towers.length === 0 ? {} : { towers: [...m.towers] }),
      ...(m.groups.length === 0 ? {} : { groups: [...m.groups] }), ...(m.slides.length === 0 ? {} : { slides: [...m.slides] }), ...(m.flows.length === 0 ? {} : { flows: [...m.flows] }),
      ...(m.sources.length === 0 ? {} : { sources: m.sources.map(passageJson) })
    })) }),
    ...(w.findings.length === 0 ? {} : { findings: w.findings.map((f) => ({
      id: f.id, name: f.name, type: f.type, task: f.task, ...(f.question === undefined ? {} : { question: f.question }),
      ...(f.value === undefined ? {} : { value: findingValueJson(f.value) }), ...(f.unit === undefined ? {} : { unit: f.unit }),
      ...(f.verify === 'key' ? {} : { verify: f.verify }), ...(f.note === undefined ? {} : { note: f.note })
    })) }),
    ...(d === null ? {} : { deliverable: {
      title: d.title, ...(d.text === undefined ? {} : { text: d.text }), ...(d.needs.length === 0 ? {} : { needs: [...d.needs] }),
      ...(d.findings.length === 0 ? {} : { findings: [...d.findings] }), ...(d.content.length === 0 ? {} : { content: contentJson(d.content) }),
      ...(d.write ? { write: true } : {}), ...(d.model === undefined ? {} : { model: d.model }), ...(d.space === 10 ? {} : { space: d.space })
    } })
  };
}

/* -- Sichten ------------------------------------------------------------------------------------------------------------ */

/** Alle Aufgaben der Reihe nach (über alle Phasen). */
export const tasksOf = (w: Workspace): WsTask[] => w.phases.flatMap((p) => p.tasks);

/** Die Phase einer Aufgabe. */
export const phaseOf = (w: Workspace, task: string): WsPhase | undefined => w.phases.find((p) => p.tasks.some((k) => k.id === task));

/** Der Auftrag, wie er gezeigt wird: "brief", sonst die alte "story" als Lage (`null`: nichts). */
export function briefOf(w: Workspace): Brief | null {
  if (w.brief !== null) return w.brief.context === undefined && w.story !== undefined ? { ...w.brief, context: w.story } : w.brief;
  return w.story === undefined ? null : { context: w.story, constraints: [], success: [] };
}

/** Das ganze Material: zuerst die alten gemeinsamen Daten (`~data`, falls es welche gibt), dann das verfasste. */
export function resourcesOf(w: Workspace): Resource[] {
  const legacy: Resource[] = w.data.length === 0 ? [] : [{ id: DATA_RESOURCE, name: '', kind: 'reference', slides: [], values: w.data, needs: [], legacy: true }];
  return [...legacy, ...w.resources];
}

/** Die Stufen eines alten Arkusz als Inhalt (Schlüssel wie `worksheetModel.ts` Stufen: `formula`, `step1`…, `final`). */
export function legacyItems(task: WorksheetTask): Extract<ContentItem, { kind: 'question' }>[] {
  return [
    ...(task.formula === undefined ? [] : [{ kind: 'question' as const, key: 'formula', question: task.formula, label: '', role: 'formula' as const }]),
    ...task.steps.map((s, i) => ({ kind: 'question' as const, key: `step${i + 1}`, question: s.question, label: s.label, role: 'step' as const })),
    ...(task.final === undefined ? [] : [{ kind: 'question' as const, key: 'final', question: task.final, label: '', role: 'final' as const }])
  ];
}

/**
 * WAS EINE AUFGABE DER REIHE NACH ZEIGT UND FRAGT: der verfasste Inhalt, dann die alten Stufen (Formel → Zwischenwerte → Endwert),
 * soweit der Inhalt ihre Frage nicht schon nennt, dann die Fragen der Befunde dieser Aufgabe, die noch nirgends stehen. Eine Frage,
 * die ein Befund nennt, trägt dessen Kennung (`finding`). Für einen alten Arkusz: genau die Stufen von `planSheet`.
 */
export function taskItems(w: Workspace, task: WsTask): ContentItem[] {
  const out: ContentItem[] = [...task.content];
  const asked = new Set(out.flatMap((c) => (c.kind === 'question' ? [c.question] : [])));
  for (const c of legacyItems(task)) if (!asked.has(c.question)) { out.push(c); asked.add(c.question); }
  const own = w.findings.filter((f) => f.task === task.id && f.question !== undefined);
  for (const f of own) if (!asked.has(f.question!)) { out.push({ kind: 'question', key: `~${f.id}`, question: f.question!, label: f.name, role: 'question', finding: f.id }); asked.add(f.question!); }
  return out.map((c) => {
    if (c.kind !== 'question' || c.finding !== undefined) return c;
    const f = own.find((x) => x.question === c.question);
    return f === undefined ? c : { ...c, finding: f.id };
  });
}

/** Der Inhalt des Ergebnisses (dieselbe Regel ohne alte Stufen). */
export function deliverableItems(w: Workspace): ContentItem[] {
  return w.deliverable === null ? [] : [...w.deliverable.content];
}

/** Jede Frage, die der Raum nennt (Inhalt, alte Stufen, Befunde, Ergebnis) — für Prüfungen und den Stempel. */
export function questionRefsOf(w: Workspace): string[] {
  const out: string[] = [];
  for (const k of tasksOf(w)) for (const c of taskItems(w, k)) if (c.kind === 'question') out.push(c.question);
  for (const c of deliverableItems(w)) if (c.kind === 'question') out.push(c.question);
  return [...new Set(out)];
}

/** Was der Raum sonst verlinkt (Türme, Gruppen, Folien, Abläufe, Medien, Grafiken, Stellen der Bibliothek). */
export function linkRefsOf(w: Workspace): { towers: string[]; groups: string[]; slides: string[]; flows: string[]; media: string[]; graphics: string[]; passages: PassageRef[] } {
  const towers = new Set<string>();
  const groups = new Set<string>();
  const slides = new Set<string>();
  const flows = new Set<string>();
  const media = new Set<string>();
  const graphics = new Set<string>();
  const passages: PassageRef[] = [];
  const items = (cs: readonly ContentItem[]) => { for (const c of cs) { if (c.kind === 'slide') c.slides.forEach((s) => slides.add(s)); if (c.kind === 'flow') flows.add(c.flow); } };
  for (const k of tasksOf(w)) { k.links.towers.forEach((x) => towers.add(x)); k.links.groups.forEach((x) => groups.add(x)); k.links.slides.forEach((x) => slides.add(x)); items(k.content); }
  items(deliverableItems(w));
  for (const r of w.resources) { r.slides.forEach((x) => slides.add(x)); if (r.media !== undefined) media.add(r.media); if (r.graphic !== undefined) graphics.add(r.graphic); if (r.passage !== undefined) passages.push(r.passage); }
  for (const m of w.methods) { m.towers.forEach((x) => towers.add(x)); m.groups.forEach((x) => groups.add(x)); m.slides.forEach((x) => slides.add(x)); m.flows.forEach((x) => flows.add(x)); passages.push(...m.sources); }
  return { towers: [...towers], groups: [...groups], slides: [...slides], flows: [...flows], media: [...media], graphics: [...graphics], passages };
}
