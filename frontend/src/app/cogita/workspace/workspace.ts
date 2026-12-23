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
 *   Werkbank    2026-12-23 (WORKSHEET, WORKBENCH-ORDER.md §9) — "bench" (die Objekte, Kits, Werkzeugkasten, Schichten), "use" + "params"
 *               (ein Labor der Welt, ausgeschrieben von `expandWorksheet`), "requires" (Empfehlung), "targets", "calculator"; je Aufgabe
 *               "kind" (work / questions / write / mixed), "lay", "goal", "check", "targets", "alone", "pass", "help", "calculator", "write"
 * </code>
 * Ein alter Arkusz IST ein Arbeitsraum: `readWorkspace` liest ihn genau wie `readWorksheet` (dieselben Phasen, Aufgaben, Stufen), und
 * `workspaceJson` schreibt ihn genau wie `worksheetJson` — neue Schlüssel erscheinen nur, wenn sie gesetzt sind.
 */

import { isObject } from '../../core/jsonKit';
import { readWorksheet, worksheetJson, type Phase, type SharedValue, type Worksheet, type WorksheetTask } from '../layers/layers';
import type { KitSource } from '../../pages/motion/bench/benchKits';
import { expandWorksheet, usesLab, type LabNote } from '../../pages/motion/bench/labKits';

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

/**
 * 2026-12-13 (L5) — EIN BILD im Auftrag, in einer Aufgabe, in einem Stück Inhalt oder einer Methode: ein Medium (Doc `media`) oder eine
 * Grafik (Doc `graphic`) der Baza, als Kennung oder `@name`, mit Alternativtext und Bildunterschrift (wie das Material es zeigt).
 */
export interface Picture {
  readonly ref: string;
  readonly alt?: string;
  readonly caption?: string;
}

/** "image": "@foto" (+ "alt"/"caption" daneben) oder {"image"|"media"|"graphic"|"ref": …, "alt", "caption"}. */
export function readPicture(raw: unknown, alt?: unknown, caption?: unknown): Picture | undefined {
  if (isObject(raw)) {
    const ref = opt(raw.media) ?? opt(raw.graphic) ?? opt(raw.image) ?? opt(raw.ref);
    if (ref === undefined) return undefined;
    const a = opt(raw.alt) ?? opt(alt);
    const c = opt(raw.caption) ?? opt(caption);
    return { ref, ...(a === undefined ? {} : { alt: a }), ...(c === undefined ? {} : { caption: c }) };
  }
  const ref = opt(raw);
  if (ref === undefined) return undefined;
  const a = opt(alt);
  const c = opt(caption);
  return { ref, ...(a === undefined ? {} : { alt: a }), ...(c === undefined ? {} : { caption: c }) };
}

/** Wie ein Bild neben anderen Schlüsseln steht ("image", "alt", "caption"). */
export const pictureJson = (p: Picture | undefined): Record<string, unknown> => (p === undefined ? {}
  : { image: p.ref, ...(p.alt === undefined ? {} : { alt: p.alt }), ...(p.caption === undefined ? {} : { caption: p.caption }) });

const readPictures = (raw: unknown): Picture[] => (Array.isArray(raw) ? raw : []).flatMap((x) => {
  const p = isObject(x) ? readPicture(x) : readPicture(x);
  return p === undefined ? [] : [p];
});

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
  /** L5 — das Titelbild der Einführung. */
  readonly image?: Picture;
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
  /** L4 — ein Material eines anderen Arkusz (Kennung `@arkusz#material`), zur Laufzeit dazugeholt (`workspaceLab.ts` `withMaterials`; nie geschrieben). */
  readonly shared?: { readonly sheet: string; readonly title: string };
}

/**
 * L4 — EIN GEMEINSAMES MATERIAL: "@<dauerhafter Name des Arkusz>#<Kennung des Materials>" (auch "<Kennung des Doc>#<…>") in "uses",
 * in einem Stück {"resource": …} und als {{material:…}} im Markup. Das "#" hält den Import davon ab, es aufzulösen — der Name bleibt.
 */
export const MATERIAL_REF = /^(@?[^#\s|{}]+)#([^#\s|{}]+)$/;
export const isMaterialRef = (s: string): boolean => MATERIAL_REF.test(s.trim());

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
  /** L6 — Bilder der Erklärung (Abbildungen, Skizzen, Schemata). */
  readonly images: readonly Picture[];
  /** L6 — ein Hinweis für die Anzeige: was für eine Erklärung (frei, z. B. "technique", "concept", "tool", "safety"). */
  readonly kind?: string;
  /** L6 — ein Symbol aus der Symbolreihe der App (`ui/icons.tsx`), sonst eines nach "kind". */
  readonly icon?: string;
}

/* -- 2026-12-13 (X1–X4) Herkunft, Erkenntnisstand, Kriterien ------------------------------------------------------------ */

/** Der Erkenntnisstand eines Befunds (X2) — vom Autor gesetzt, unabhängig von „eingereicht / geprüft" (W5). */
export const FINDING_STATUSES = ['hypothesis', 'observation', 'fact', 'interpretation', 'conclusion'] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

const STATUS_ALIAS: Readonly<Record<string, FindingStatus>> = {
  hypothesis: 'hypothesis', assumption: 'hypothesis', conjecture: 'hypothesis',
  observation: 'observation', measurement: 'observation', datum: 'observation',
  fact: 'fact', verified: 'fact', established: 'fact',
  interpretation: 'interpretation', reading: 'interpretation', analysis: 'interpretation',
  conclusion: 'conclusion', claim: 'conclusion', thesis: 'conclusion'
};

/** Der Stand aus dem Geschriebenen (`null`: keiner oder unbekannt — unbekannt meldet `workspace.statusUnknown`). */
export const statusOf = (raw: string | undefined): FindingStatus | null => (raw === undefined ? null : STATUS_ALIAS[raw.trim().toLowerCase()] ?? null);

/** Wie sicher ein Befund ist: ein Wort oder ein Anteil 0–1. */
export type Confidence = 'low' | 'medium' | 'high' | number;

const readConfidence = (v: unknown): Confidence | undefined => {
  if (v === 'low' || v === 'medium' || v === 'high') return v;
  const n = finite(v);
  return n === null || n < 0 || n > 1 ? undefined : n;
};

/**
 * Eine HERKUNFT (X1): worauf ein Befund beruht — eine Kennung des Raums (Befund, Material, Aufgabe, Methode; "finding:"/"resource:"/
 * "task:"/"method:" davor ist erlaubt), ein Eintrag oder Werk als `@name` (eine Quelle ausserhalb), oder eine Stelle der Bibliothek.
 */
export interface Prov {
  readonly ref?: string;
  readonly passage?: PassageRef;
  readonly note?: string;
}

const PROV_KEYS = ['finding', 'resource', 'task', 'method'] as const;

export function readProv(raw: unknown): Prov | undefined {
  if (typeof raw === 'string') return text(raw) === '' ? undefined : { ref: text(raw) };
  if (!isObject(raw)) return undefined;
  const note = opt(raw.note);
  const withNote = (p: Prov): Prov => (note === undefined ? p : { ...p, note });
  if (raw.passage !== undefined || raw.work !== undefined) {
    const passage = readPassageRef(raw.passage ?? raw);
    return passage === undefined ? undefined : withNote({ passage });
  }
  for (const k of PROV_KEYS) if (opt(raw[k]) !== undefined) return withNote({ ref: `${k}:${opt(raw[k])!}` });
  return opt(raw.ref) === undefined ? undefined : withNote({ ref: opt(raw.ref)! });
}

export const provJson = (p: Prov): unknown => (p.note === undefined && p.ref !== undefined ? p.ref
  : { ...(p.ref === undefined ? {} : { ref: p.ref }), ...(p.passage === undefined ? {} : { passage: passageJson(p.passage) }), ...(p.note === undefined ? {} : { note: p.note }) });

/**
 * EINE BEDINGUNG eines Kriteriums (X3) — alles Gesetzte muss gelten, `any`: eine der Alternativen genügt.
 * <code>
 *   finding      der Befund ist geprüft; mit grade "right": die eigene Eingabe war richtig
 *   range        die eigene Zahl des Befunds (sonst der geprüfte Wert) liegt in [von, bis] (mit "unit": geprüft wie eine Zahlfrage)
 *   keywords     die eigene Eingabe des Befunds — ohne "finding": der eigene Text des Ergebnisses — nennt mindestens "min" Wörter
 *                ("a|b" = eines von beiden; ähnliche Schreibung zählt wie bei Textfragen)
 *   item/question  eine Frage dieses Teils richtig beantwortet ("independent": beim ersten Versuch selbständig)
 *   assembled    im zusammengestellten Ergebnis liegen mindestens "min" dieser Karten (in "section", wenn genannt)
 *   before       im Ergebnis steht die erste Karte vor der zweiten
 *   goal         2026-12-22 (order §7.5): eine Frage auf der Werkbank, wie ihr letztes „Prüfen“ ausging — mit `line`: diese Zeile ihres
 *                Ziels ist richtig (mit `verdict: close` genügt fast richtig); mit `points`: mindestens so viele Punkte (Bonus zählt mit)
 *                — ohne beide: die Aufgabe der Frage ist erfüllt
 * </code>
 */
export interface Condition {
  readonly finding?: string;
  readonly grade?: 'right';
  readonly range?: readonly [number | null, number | null];
  readonly unit?: string;
  readonly keywords?: { readonly words: readonly string[]; readonly min: number };
  readonly item?: string;
  readonly question?: string;
  readonly independent?: boolean;
  readonly assembled?: { readonly ids: readonly string[]; readonly min: number; readonly section?: string };
  readonly before?: readonly [string, string];
  readonly any?: readonly Condition[];
  /** 2026-12-22 — what was done on the bench: a question's goal, one of its lines, its points. */
  readonly goal?: string;
  readonly line?: string;
  readonly points?: number;
  readonly verdict?: 'close';
}

export interface Criterion {
  readonly id: string;
  readonly name: string;
  readonly weight: number;
  /** Muss erfüllt sein, gleich wie die übrigen ausgehen. */
  readonly required: boolean;
  readonly when: Condition;
  /** Rückmeldung (Markup), wenn erfüllt / nicht erfüllt. */
  readonly met?: string;
  readonly unmet?: string;
}

/** Die Kriterien eines Teils: bestanden, wenn alle "required" erfüllt sind und mindestens "minimum" bzw. der Anteil "score" der Gewichte (fehlen beide: alle). */
export interface Criteria {
  readonly list: readonly Criterion[];
  readonly minimum?: number;
  readonly score?: number;
}

/** Ein Abschnitt des zusammengestellten Ergebnisses (X4): was hineinpasst ("accepts": Stände, Arten, "resource"), wie viele Karten. */
export interface DeliverableSection {
  readonly id: string;
  readonly title: string;
  readonly text?: string;
  readonly accepts: readonly string[];
  readonly min?: number;
  readonly max?: number;
}

const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : finite(v) ?? (typeof v === 'string' ? parseDecimal(v) : null));
const count0 = (v: unknown): number | undefined => { const n = finite(v); return n === null ? undefined : Math.max(0, Math.round(n)); };

export function readCondition(o: Record<string, unknown>): Condition {
  let range: Condition['range'];
  if (Array.isArray(o.range)) range = [numOrNull(o.range[0]), numOrNull(o.range[1])];
  else if (isObject(o.range)) range = [numOrNull(o.range.min), numOrNull(o.range.max)];
  let keywords: Condition['keywords'];
  if (o.keywords !== undefined) {
    const raw = isObject(o.keywords) ? o.keywords.words : o.keywords;
    const words = strings(raw);
    const min = isObject(o.keywords) ? count0(o.keywords.min) : undefined;
    keywords = { words, min: Math.min(words.length, min ?? words.length) };
  }
  let assembled: Condition['assembled'];
  if (o.assembled !== undefined) {
    const raw = isObject(o.assembled) ? o.assembled.ids ?? o.assembled.findings : o.assembled;
    const ids = strings(raw);
    const min = isObject(o.assembled) ? count0(o.assembled.min) : undefined;
    const section = isObject(o.assembled) ? opt(o.assembled.section) : undefined;
    assembled = { ids, min: Math.min(ids.length, min ?? ids.length), ...(section === undefined ? {} : { section }) };
  }
  const before = Array.isArray(o.before) && o.before.length === 2 && opt(o.before[0]) !== undefined && opt(o.before[1]) !== undefined ? [opt(o.before[0])!, opt(o.before[1])!] as const : undefined;
  const any = Array.isArray(o.any) ? list(o.any).map(readCondition) : undefined;
  return {
    ...(opt(o.finding) === undefined ? {} : { finding: opt(o.finding)! }), ...(o.grade === 'right' ? { grade: 'right' as const } : {}),
    ...(range === undefined ? {} : { range }), ...(opt(o.unit) === undefined ? {} : { unit: opt(o.unit)! }), ...(keywords === undefined ? {} : { keywords }),
    ...(opt(o.item) === undefined ? {} : { item: opt(o.item)! }), ...(opt(o.question) === undefined ? {} : { question: opt(o.question)! }),
    ...(o.independent === true ? { independent: true } : {}), ...(assembled === undefined ? {} : { assembled }), ...(before === undefined ? {} : { before }),
    ...(any === undefined ? {} : { any }),
    ...(opt(o.goal) === undefined ? {} : { goal: opt(o.goal)! }), ...(opt(o.line) === undefined ? {} : { line: opt(o.line)! }),
    ...(finite(o.points) === null ? {} : { points: Math.max(0, finite(o.points)!) }), ...(o.verdict === 'close' ? { verdict: 'close' as const } : {})
  };
}

export function conditionJson(c: Condition): Record<string, unknown> {
  const k = c.keywords;
  const a = c.assembled;
  return {
    ...(c.finding === undefined ? {} : { finding: c.finding }), ...(c.grade === undefined ? {} : { grade: c.grade }), ...(c.range === undefined ? {} : { range: [...c.range] }),
    ...(c.unit === undefined ? {} : { unit: c.unit }),
    ...(k === undefined ? {} : { keywords: k.min === k.words.length ? [...k.words] : { words: [...k.words], min: k.min } }),
    ...(c.item === undefined ? {} : { item: c.item }), ...(c.question === undefined ? {} : { question: c.question }), ...(c.independent === true ? { independent: true } : {}),
    ...(a === undefined ? {} : { assembled: a.min === a.ids.length && a.section === undefined ? [...a.ids] : { ids: [...a.ids], min: a.min, ...(a.section === undefined ? {} : { section: a.section }) } }),
    ...(c.before === undefined ? {} : { before: [...c.before] }), ...(c.any === undefined ? {} : { any: c.any.map(conditionJson) }),
    ...(c.goal === undefined ? {} : { goal: c.goal }), ...(c.line === undefined ? {} : { line: c.line }), ...(c.points === undefined ? {} : { points: c.points }),
    ...(c.verdict === undefined ? {} : { verdict: c.verdict })
  };
}

export function readCriteria(raw: unknown): Criteria | undefined {
  const items = list(Array.isArray(raw) ? raw : isObject(raw) ? raw.items ?? raw.list ?? raw.criteria : undefined);
  if (items.length === 0) return undefined;
  const ids = idsFor(items, 'k');
  const criteria: Criterion[] = items.map((o, i) => {
    const weight = finite(o.weight);
    /* Die Bedingung steht wie dokumentiert unter "when"; bis 2026-12-14 lasen und schrieben wir sie flach im Kriterium — beides wird
       gelesen (flache Schlüssel als Vorgabe, "when" gewinnt), geschrieben wird nur "when". Ohne das kam jedes "when"-Kriterium leer an
       und galt als `criterionInvalid`. */
    const when = isObject(o.when) ? readCondition({ ...o, ...o.when }) : readCondition(o);
    return {
      id: ids[i]!, name: text(o.name) || ids[i]!, weight: weight === null ? 1 : Math.max(0, weight), required: o.required === true, when,
      ...(opt(o.met) === undefined ? {} : { met: text(o.met) }), ...(opt(o.unmet) === undefined ? {} : { unmet: text(o.unmet) })
    };
  });
  const minimum = isObject(raw) && !Array.isArray(raw) ? count0(raw.minimum) : undefined;
  const scoreRaw = isObject(raw) && !Array.isArray(raw) ? finite(raw.score) : null;
  return { list: criteria, ...(minimum === undefined ? {} : { minimum }), ...(scoreRaw === null ? {} : { score: Math.max(0, Math.min(1, scoreRaw)) }) };
}

export function criteriaJson(c: Criteria): unknown {
  const items = c.list.map((k) => ({
    id: k.id, name: k.name, ...(k.weight === 1 ? {} : { weight: k.weight }), ...(k.required ? { required: true } : {}), when: conditionJson(k.when),
    ...(k.met === undefined ? {} : { met: k.met }), ...(k.unmet === undefined ? {} : { unmet: k.unmet })
  }));
  return c.minimum === undefined && c.score === undefined ? items : { items, ...(c.minimum === undefined ? {} : { minimum: c.minimum }), ...(c.score === undefined ? {} : { score: c.score }) };
}

function readSections(raw: unknown): DeliverableSection[] | undefined {
  const items = list(raw);
  if (items.length === 0) return undefined;
  const ids = idsFor(items, 's');
  return items.map((o, i) => {
    const min = count0(o.min);
    const max = count0(o.max);
    return {
      id: ids[i]!, title: text(o.title ?? o.name), ...(opt(o.text) === undefined ? {} : { text: text(o.text) }), accepts: strings(o.accepts),
      ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max })
    };
  });
}

const sectionJson = (s: DeliverableSection) => ({
  id: s.id, title: s.title, ...(s.text === undefined ? {} : { text: s.text }), ...(s.accepts.length === 0 ? {} : { accepts: [...s.accepts] }),
  ...(s.min === undefined ? {} : { min: s.min }), ...(s.max === undefined ? {} : { max: s.max })
});

export interface Finding {
  readonly id: string;
  readonly name: string;
  readonly type: FindingType;
  /** Die Aufgabe, die ihn ergibt (Pflicht — `workspace.findingNoTask`). */
  readonly task: string;
  /** Die Frage, deren Antwort ihn einreicht (Kennung oder `@name`); fehlt sie, steht er nach der Aufgabe einfach fest. */
  readonly question?: string;
  /**
   * 2026-12-20 — WHAT OF A BUILT SCENE IT IS (a question of the form `interactive`): an expression asked after the run — a measured
   * value (`period(led1.i)`), a value of a part (`r1.R`), what lies in a place (`s1.content.text`), what is written in a field
   * (`w2.date`). The learner submits what HIS build gives; the key is what the author's `solved` gives.
   */
  readonly take?: string;
  /** Der Wert laut Autor (sonst die richtige Antwort der Frage). */
  readonly value?: FindingValue;
  readonly unit?: string;
  /** `key` (Vorgabe): weiter gilt der Wert des Schlüssels; `own`: die eigene Antwort, wenn sie richtig war (sonst der Schlüssel). */
  readonly verify: 'key' | 'own';
  readonly note?: string;
  /** X2 — Hypothese, Beobachtung, Tatsache, Deutung, Schluss (wie geschrieben; `statusOf` liest es). */
  readonly status?: string;
  readonly confidence?: Confidence;
  /** X2 — die Unsicherheit eines Zahlwerts (±, in seiner Einheit). */
  readonly uncertainty?: number;
  /** X1 — worauf er beruht (Material, Stellen, Aufgaben, andere Befunde, Quellen). */
  readonly from?: readonly Prov[];
  /** X2 — Befunde, die ihm widersprechen. */
  readonly conflicts?: readonly string[];
  /**
   * L3 — DIE AUSSAGE IM NOTIZBUCH: ein vollständiger, eingeordneter Satz statt der rohen Antwort (`{{value}}` = der geprüfte Wert,
   * `{{finding:id}}` = ein anderer Befund). Mit "statementIfRight"/"statementIfWrong" je nachdem, wie die eigene Antwort ausging —
   * es steht immer der RICHTIGE Schluss da, nur anders eingeordnet.
   */
  readonly statement?: string;
  readonly statementIfRight?: string;
  readonly statementIfWrong?: string;
}

export type TextRole = 'explain' | 'feedback' | 'conclusion';
export type QuestionRole = 'question' | 'formula' | 'step' | 'final';

/** Ein Stück des Inhalts einer Aufgabe (der Reihe nach). `key`: bleibt, solange das Stück bleibt (Stelle des Lernenden). */
export type ContentItem =
  | { readonly kind: 'text'; readonly key: string; readonly text: string; readonly role: TextRole; readonly when?: 'right' | 'wrong'; readonly image?: Picture }
  | { readonly kind: 'slide'; readonly key: string; readonly slides: readonly string[] }
  | { readonly kind: 'question'; readonly key: string; readonly question: string; readonly label: string; readonly role: QuestionRole; readonly finding?: string; /** L19 — Material zu dieser Frage (Kennungen aus den "uses" der Aufgabe): als Chips an der Karte. */ readonly uses?: readonly string[] }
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
  /** X3 — Kriterien, die mehrere richtige Lösungen zulassen (automatisch ausgewertet). */
  readonly criteria?: Criteria;
  /** T1 — wie „Zeig mir, wie man das löst" verfeinert wird (`teach.ts`); fehlt es: abgeleitet, ohne Verfeinerung. */
  readonly teach?: TeachSpec;
  /** L2 — die Orientierung vor der Aufgabe: was wir wissen, was wir herausfinden, warum (Markup; "known" fehlt: aus den Befunden abgeleitet). */
  readonly orient?: Orientation;
  /** L5 — ein Bild zur Einführung der Aufgabe. */
  readonly image?: Picture;
  /** 2026-12-21 — a lab task whose scene starts as written, not from the learner's own bench (`"fresh": true`). */
  readonly fresh?: boolean;
  /*
   * 2026-12-23 (WORKSHEET, order §9) — A TASK ON THE BENCH. Every key only when written (an old worksheet writes none of them).
   */
  /** What the learner does (§9.2); left out: as the task shows (`taskKind`). */
  readonly kind?: TaskKind;
  /** The objects of the bench this task lays out (their names in `bench.objects`); the first one is shown first. */
  readonly lay?: readonly string[];
  /** The goal lines of the task (a text joined by && or a list of { when, label, level, points }), as written. */
  readonly goal?: unknown;
  /** Constraints by name (`{ "use": …, "params": … }` or a list), as written. */
  readonly check?: unknown;
  /** The places the goal lines and checks speak of, as written (the worksheet's own `targets` stand under them). */
  readonly targets?: Readonly<Record<string, unknown>>;
  /** §9.4 — done alone: starts fresh, no help beyond the place. */
  readonly alone?: true;
  /** §9.2 — a gate: how many of its questions must be right (default all). */
  readonly pass?: number;
  /** §9.4 — the help of this task as written (`{ "find": "a word" }` opens Find with it). */
  readonly help?: Readonly<Record<string, unknown>>;
  /** §10.3 — the calculator of this task (true / false / a key set / { keys, also, constants }). */
  readonly calculator?: unknown;
  /** §9.2 — the learner writes an observation, a reason, a result into the notebook. */
  readonly write?: true;
}

/** §9.2 — the kinds of tasks. */
export const TASK_KINDS = ['work', 'questions', 'write', 'mixed'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export interface Orientation {
  readonly known?: string;
  readonly discover?: string;
  readonly why?: string;
}

function readOrient(raw: unknown): Orientation | undefined {
  if (!isObject(raw)) return undefined;
  const o: Orientation = {
    ...(opt(raw.known) === undefined ? {} : { known: text(raw.known) }), ...(opt(raw.discover) === undefined ? {} : { discover: text(raw.discover) }),
    ...(opt(raw.why) === undefined ? {} : { why: text(raw.why) })
  };
  return o.known === undefined && o.discover === undefined && o.why === undefined ? undefined : o;
}
const orientJson = (o: Orientation) => ({ ...(o.known === undefined ? {} : { known: o.known }), ...(o.discover === undefined ? {} : { discover: o.discover }), ...(o.why === undefined ? {} : { why: o.why }) });

/**
 * 2026-12-13 (T1) — DIE VERFEINERUNG DES LERNWEGS EINER AUFGABE ("teach"). Gebraucht wird, was die Aufgabe nennt (Türme und Gruppen der
 * Aufgabe und ihrer Methoden) und was ihre Fragen verlangen (Gruppe, „about"), mit den Voraussetzungen davor; hier nimmt der Autor
 * weg (`remove`: Türme als `@name`/Kennung, Gruppen als `group:<name>` oder Name — auch ihre Voraussetzungen fallen weg), schaltet die
 * Voraussetzungen ab (`basics: false`) oder begrenzt ihre Tiefe (`depth`), oder schaltet den Weg ganz ab (`off`, auch `"teach": false`).
 */
export interface TeachSpec {
  readonly remove: readonly string[];
  readonly basics: boolean;
  readonly depth?: number;
  readonly off?: true;
}

/** Der gespeicherte "teach" (`undefined`: nichts gesetzt). */
export function readTeach(raw: unknown): TeachSpec | undefined {
  if (raw === false) return { remove: [], basics: true, off: true };
  if (!isObject(raw)) return undefined;
  const depth = finite(raw.depth);
  return {
    remove: strings(raw.remove), basics: raw.basics !== false,
    ...(depth === null ? {} : { depth: Math.max(0, Math.round(depth)) }), ...(raw.off === true ? { off: true as const } : {})
  };
}

/** Wie "teach" gespeichert wird (nur, was gesetzt ist). */
export const teachJson = (s: TeachSpec): Record<string, unknown> => ({
  ...(s.remove.length === 0 ? {} : { remove: [...s.remove] }), ...(s.basics ? {} : { basics: false }),
  ...(s.depth === undefined ? {} : { depth: s.depth }), ...(s.off === true ? { off: true } : {})
});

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
  readonly criteria?: Criteria;
  /** X4 — Abschnitte, in die der Lernende geprüfte Befunde, Argumente und Belege legt (mit "pick": ein Abschnitt ohne Titel). */
  readonly sections?: readonly DeliverableSection[];
  readonly pick?: true;
  /** X4 — welche Karten zur Wahl stehen (Befunde, Material); fehlt: alle Befunde. */
  readonly pool?: readonly string[];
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
  /** 2026-12-23 (WORKSHEET F1) — the bench as written (objects, kits, toolbox, layers, defaults); a lab's bench when it uses one. */
  readonly bench?: Readonly<Record<string, unknown>>;
  /** S14 — worksheets recommended before this one ("@x/ark/other"): a recommendation with a link, never a wall. */
  readonly requires?: readonly string[];
  /** The places the checks speak of (`targets`), as written. */
  readonly targets?: Readonly<Record<string, unknown>>;
  /** §10.3 — the calculator of the worksheet. */
  readonly calculator?: unknown;
  /** The lab it uses: its name, the document as stored (written back unchanged), what the expansion said; `expanded`: written out. */
  readonly use?: { readonly lab: string; readonly stored: Readonly<Record<string, unknown>>; readonly notes: readonly LabNote[]; readonly expanded: boolean };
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
      const uses = strings(o.uses);
      return [{ kind: 'question', key, question: q, label: text(o.label), role, ...(opt(o.finding) === undefined ? {} : { finding: opt(o.finding)! }), ...(uses.length === 0 ? {} : { uses }) }];
    }
    const slides = strings(o.slides ?? o.slide);
    if (slides.length > 0) return [{ kind: 'slide', key, slides }];
    if (opt(o.flow) !== undefined) return [{ kind: 'flow', key, flow: opt(o.flow)! }];
    if (opt(o.resource) !== undefined) return [{ kind: 'resource', key, resource: opt(o.resource)! }];
    const body = text(o.text);
    const image = readPicture(o.image, o.alt, o.caption);
    if (body === '' && image === undefined) return [];
    const role = (TEXT_ROLES as readonly string[]).includes(text(o.role)) ? (text(o.role) as TextRole) : 'explain';
    const when = o.when === 'right' || o.when === 'wrong' ? o.when : undefined;
    return [{ kind: 'text', key, text: body, role, ...(when === undefined ? {} : { when }), ...(image === undefined ? {} : { image }) }];
  });
}

export function contentJson(items: readonly ContentItem[]): Record<string, unknown>[] {
  return items.map((c) => {
    switch (c.kind) {
      case 'question': return { id: c.key, question: c.question, ...(c.label === '' ? {} : { label: c.label }), ...(c.role === 'question' ? {} : { role: c.role }), ...(c.finding === undefined ? {} : { finding: c.finding }), ...(c.uses === undefined || c.uses.length === 0 ? {} : { uses: [...c.uses] }) };
      case 'slide': return { id: c.key, slides: [...c.slides] };
      case 'flow': return { id: c.key, flow: c.flow };
      case 'resource': return { id: c.key, resource: c.resource };
      default: return { id: c.key, ...(c.text === '' && c.image !== undefined ? {} : { text: c.text }), ...(c.role === 'explain' ? {} : { role: c.role }), ...(c.when === undefined ? {} : { when: c.when }), ...pictureJson(c.image) };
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
  const image = readPicture(raw.image, raw.alt, raw.caption);
  const b: Brief = {
    ...(opt(raw.role) === undefined ? {} : { role: text(raw.role) }), ...(opt(raw.objective) === undefined ? {} : { objective: text(raw.objective) }),
    ...(opt(raw.context) === undefined ? {} : { context: text(raw.context) }), constraints: strings(raw.constraints), success: strings(raw.success),
    ...(image === undefined ? {} : { image })
  };
  return b.role === undefined && b.objective === undefined && b.context === undefined && b.constraints.length === 0 && b.success.length === 0 && b.image === undefined ? null : b;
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
    sources: (Array.isArray(o.sources) ? o.sources : []).map(readPassageRef).filter((p): p is PassageRef => p !== undefined),
    images: [...(readPicture(o.image, o.alt, o.caption) === undefined ? [] : [readPicture(o.image, o.alt, o.caption)!]), ...readPictures(o.images)],
    ...(opt(o.kind) === undefined ? {} : { kind: opt(o.kind)! }), ...(opt(o.icon) === undefined ? {} : { icon: opt(o.icon)! })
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
      id: ids[i]!, name: text(o.name) || ids[i]!, type, task: text(o.task), ...(opt(o.question) === undefined ? {} : { question: opt(o.question)! }), ...(opt(o.take) === undefined ? {} : { take: text(o.take).slice(0, 400) }),
      ...(value === undefined ? {} : { value }), ...(unit === undefined ? {} : { unit }), verify: o.verify === 'own' ? 'own' : 'key', ...(opt(o.note) === undefined ? {} : { note: text(o.note) }),
      ...evidenceKeys(o),
      ...(opt(o.statement) === undefined ? {} : { statement: text(o.statement) }),
      ...(opt(o.statementIfRight) === undefined ? {} : { statementIfRight: text(o.statementIfRight) }),
      ...(opt(o.statementIfWrong) === undefined ? {} : { statementIfWrong: text(o.statementIfWrong) })
    };
  });
}

/** X1/X2 — Stand, Sicherheit, Unsicherheit, Herkunft, Widerspruch (nur, was gesetzt ist). */
function evidenceKeys(o: Record<string, unknown>): Partial<Pick<Finding, 'status' | 'confidence' | 'uncertainty' | 'from' | 'conflicts'>> {
  const confidence = readConfidence(o.confidence);
  const uncertainty = finite(o.uncertainty);
  const from = (Array.isArray(o.from) ? o.from : o.from === undefined ? [] : [o.from]).map(readProv).filter((p): p is Prov => p !== undefined);
  const conflicts = strings(o.conflicts);
  return {
    ...(opt(o.status) === undefined ? {} : { status: text(o.status) }), ...(confidence === undefined ? {} : { confidence }),
    ...(uncertainty === null ? {} : { uncertainty: Math.abs(uncertainty) }), ...(from.length === 0 ? {} : { from }), ...(conflicts.length === 0 ? {} : { conflicts })
  };
}

function readDeliverable(raw: unknown): Deliverable | null {
  if (!isObject(raw)) return null;
  const space = finite(raw.space);
  return {
    title: text(raw.title ?? raw.name), ...(opt(raw.text) === undefined ? {} : { text: text(raw.text) }), needs: strings(raw.needs), findings: strings(raw.findings),
    content: readContent(raw.content), write: raw.write === true, ...(opt(raw.model) === undefined ? {} : { model: text(raw.model) }),
    space: space === null ? 10 : Math.max(0, Math.min(60, Math.round(space))), ...deliverableExtras(raw)
  };
}

function deliverableExtras(raw: Record<string, unknown>): Partial<Pick<Deliverable, 'criteria' | 'sections' | 'pick' | 'pool'>> {
  const criteria = readCriteria(raw.criteria);
  const sections = readSections(raw.sections);
  const pool = strings(raw.pool);
  return { ...(criteria === undefined ? {} : { criteria }), ...(sections === undefined ? {} : { sections }), ...(raw.pick === true ? { pick: true as const } : {}), ...(pool.length === 0 ? {} : { pool }) };
}

const NEW_TOP = ['brief', 'resources', 'methods', 'findings', 'deliverable', 'bench', 'requires', 'targets', 'calculator', 'use'] as const;
const NEW_TASK = ['needs', 'uses', 'methods', 'content', 'complete', 'weight', 'criteria', 'orient', 'image', 'fresh',
  'kind', 'lay', 'goal', 'check', 'targets', 'alone', 'pass', 'help', 'calculator', 'write'] as const;

/** 2026-12-23 — the keys of a task on the bench, read (only what is written). */
function benchTaskKeys(o: Record<string, unknown>): Partial<Pick<WsTask, 'kind' | 'lay' | 'goal' | 'check' | 'targets' | 'alone' | 'pass' | 'help' | 'calculator' | 'write'>> {
  const kind = (TASK_KINDS as readonly string[]).includes(text(o.kind)) ? text(o.kind) as TaskKind : undefined;
  const lay = strings(o.lay);
  const pass = finite(o.pass);
  const goal = typeof o.goal === 'string' ? (o.goal.trim() === '' ? undefined : o.goal) : Array.isArray(o.goal) || isObject(o.goal) ? o.goal : undefined;
  return {
    ...(kind === undefined ? {} : { kind }), ...(lay.length === 0 ? {} : { lay }), ...(goal === undefined ? {} : { goal }),
    ...(o.check === undefined || o.check === null ? {} : { check: o.check }), ...(isObject(o.targets) ? { targets: o.targets } : {}),
    ...(o.alone === true ? { alone: true as const } : {}), ...(pass === null ? {} : { pass: Math.max(0, Math.round(pass)) }),
    ...(isObject(o.help) ? { help: o.help } : {}), ...(o.calculator === undefined || o.calculator === null ? {} : { calculator: o.calculator }),
    ...(o.write === true ? { write: true as const } : {})
  };
}

/** 2026-12-23 — the keys of a task on the bench, as they are stored (only what is set). */
const benchTaskJson = (k: WsTask): Record<string, unknown> => ({
  ...(k.kind === undefined ? {} : { kind: k.kind }), ...(k.lay === undefined ? {} : { lay: [...k.lay] }), ...(k.goal === undefined ? {} : { goal: k.goal }),
  ...(k.check === undefined ? {} : { check: k.check }), ...(k.targets === undefined ? {} : { targets: k.targets }), ...(k.alone === true ? { alone: true } : {}),
  ...(k.pass === undefined ? {} : { pass: k.pass }), ...(k.help === undefined ? {} : { help: k.help }), ...(k.calculator === undefined ? {} : { calculator: k.calculator }),
  ...(k.write === true ? { write: true } : {})
});

/**
 * 2026-12-23 (WORKSHEET, order §4.4) — A WORKSHEET THAT USES A LAB, WRITTEN OUT: the lab's tasks with the material put in, the bench, the
 * targets (`expandWorksheet`). `lookup`: the world's kits (`worldKitSource`); without it, or when the lab is not there, the worksheet is
 * read as it stands. For everyone who reads worksheets with the world at hand (the run, the map's laboratories, the checks).
 */
export function writtenOut(data: unknown, lookup?: KitSource): { readonly data: unknown; readonly notes: readonly LabNote[]; readonly expanded: boolean } {
  if (lookup === undefined || !usesLab(data)) return { data, notes: [], expanded: false };
  const x = expandWorksheet(data, lookup);
  return x.sheet === null ? { data, notes: x.notes, expanded: false } : { data: x.sheet, notes: x.notes, expanded: true };
}

/**
 * EIN ARBEITSRAUM AUS DEM GESPEICHERTEN — ein alter Arkusz genauso wie ein neuer. Was `readWorksheet` liest, bleibt Stück für Stück
 * dasselbe (Kennungen, Reihenfolge, Vorgaben); die neuen Schlüssel kommen dazu (fehlen sie: leer).
 */
export function readWorkspace(id: string, data: unknown, lookup?: KitSource): Workspace {
  const out = writtenOut(data, lookup);
  const d = isObject(out.data) ? out.data : {};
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
        const criteria = readCriteria(o.criteria);
        /* T1 — "teach" allein macht einen alten Arkusz nicht zum Arbeitsraum (seine Ansicht und sein Druck bleiben). */
        const teach = readTeach(o.teach);
        const orient = readOrient(o.orient);
        const image = readPicture(o.image, o.alt);
        return {
          ...task, needs: strings(o.needs), uses: strings(o.uses), methods: strings(o.methods), content: readContent(o.content),
          complete: o.complete === 'correct' ? 'correct' : 'answered', weight: weight === null ? 1 : Math.max(0, weight),
          ...(criteria === undefined ? {} : { criteria }), ...(teach === undefined ? {} : { teach }),
          ...(orient === undefined ? {} : { orient }), ...(image === undefined ? {} : { image }), ...(o.fresh === true ? { fresh: true } : {}),
          ...benchTaskKeys(o)
        };
      })
    };
  });
  const taken = new Set<string>();
  const resources = readResources(d.resources, taken);
  const methods = readMethods(d.methods, new Set());
  const findings = readFindings(d.findings, new Set());
  const requires = strings(d.requires);
  const stored = isObject(data) ? data : {};
  return {
    ...sheet, phases, brief: readBrief(d.brief), resources, methods, findings, deliverable: readDeliverable(d.deliverable), extended,
    ...(isObject(d.bench) ? { bench: d.bench } : {}), ...(requires.length === 0 ? {} : { requires }), ...(isObject(d.targets) ? { targets: d.targets } : {}),
    ...(d.calculator === undefined || d.calculator === null ? {} : { calculator: d.calculator }),
    ...(usesLab(stored) ? { use: { lab: text(stored.use), stored, notes: out.notes, expanded: out.expanded } } : {})
  };
}

/**
 * WIE EIN ARBEITSRAUM GESPEICHERT WIRD: `worksheetJson` (unverändert) + die neuen Schlüssel, wo gesetzt. Für einen alten Arkusz
 * also genau das, was er war; `readWorkspace(id, workspaceJson(w))` ergibt `w` (ohne `ref`, `authored`).
 */
export function workspaceJson(w: Workspace): Record<string, unknown> {
  /* 2026-12-23 — a worksheet that uses a lab is stored as it was written (`use`, `params`): the lab is named, never copied in */
  if (w.use !== undefined) return { ...w.use.stored };
  const base = worksheetJson(w);
  const phases = (base.phases as Record<string, unknown>[]).map((p, i) => ({
    ...p,
    tasks: (p.tasks as Record<string, unknown>[]).map((k, j) => {
      const task = w.phases[i]!.tasks[j]!;
      return {
        ...k, ...(task.needs.length === 0 ? {} : { needs: [...task.needs] }), ...(task.uses.length === 0 ? {} : { uses: [...task.uses] }),
        ...(task.methods.length === 0 ? {} : { methods: [...task.methods] }), ...(task.content.length === 0 ? {} : { content: contentJson(task.content) }),
        ...(task.complete === 'answered' ? {} : { complete: task.complete }), ...(task.weight === 1 ? {} : { weight: task.weight }), ...(task.fresh === true ? { fresh: true } : {}),
        ...(task.criteria === undefined ? {} : { criteria: criteriaJson(task.criteria) }),
        ...(task.teach === undefined ? {} : { teach: teachJson(task.teach) }),
        ...(task.orient === undefined ? {} : { orient: orientJson(task.orient) }),
        ...(task.image === undefined ? {} : { image: task.image.ref, ...(task.image.alt === undefined ? {} : { alt: task.image.alt }) }),
        ...benchTaskJson(task)
      };
    })
  }));
  const b = w.brief;
  const d = w.deliverable;
  return {
    ...base, phases,
    ...(b === null ? {} : { brief: {
      ...(b.role === undefined ? {} : { role: b.role }), ...(b.objective === undefined ? {} : { objective: b.objective }), ...(b.context === undefined ? {} : { context: b.context }),
      ...(b.constraints.length === 0 ? {} : { constraints: [...b.constraints] }), ...(b.success.length === 0 ? {} : { success: [...b.success] }),
      ...pictureJson(b.image)
    } }),
    ...(w.resources.filter((r) => r.shared === undefined).length === 0 ? {} : { resources: w.resources.filter((r) => r.legacy !== true && r.shared === undefined).map((r) => ({
      id: r.id, name: r.name, kind: r.kind, ...(r.text === undefined ? {} : { text: r.text }), ...(r.passage === undefined ? {} : { passage: passageJson(r.passage) }),
      ...(r.media === undefined ? {} : { media: r.media }), ...(r.slides.length === 0 ? {} : { slides: [...r.slides] }), ...(r.graphic === undefined ? {} : { graphic: r.graphic }),
      ...(r.table === undefined ? {} : { table: { columns: [...r.table.columns], rows: r.table.rows.map((x) => [...x]) } }),
      ...(r.values.length === 0 ? {} : { values: valuesJson(r.values) }), ...(r.needs.length === 0 ? {} : { needs: [...r.needs] })
    })) }),
    ...(w.methods.length === 0 ? {} : { methods: w.methods.map((m) => ({
      id: m.id, name: m.name, ...(m.text === undefined ? {} : { text: m.text }), ...(m.towers.length === 0 ? {} : { towers: [...m.towers] }),
      ...(m.groups.length === 0 ? {} : { groups: [...m.groups] }), ...(m.slides.length === 0 ? {} : { slides: [...m.slides] }), ...(m.flows.length === 0 ? {} : { flows: [...m.flows] }),
      ...(m.sources.length === 0 ? {} : { sources: m.sources.map(passageJson) }),
      ...(m.images.length === 0 ? {} : { images: m.images.map((p) => pictureJson(p)) }), ...(m.kind === undefined ? {} : { kind: m.kind }), ...(m.icon === undefined ? {} : { icon: m.icon })
    })) }),
    ...(w.findings.length === 0 ? {} : { findings: w.findings.map((f) => ({
      id: f.id, name: f.name, type: f.type, task: f.task, ...(f.question === undefined ? {} : { question: f.question }), ...(f.take === undefined ? {} : { take: f.take }),
      ...(f.value === undefined ? {} : { value: findingValueJson(f.value) }), ...(f.unit === undefined ? {} : { unit: f.unit }),
      ...(f.verify === 'key' ? {} : { verify: f.verify }), ...(f.note === undefined ? {} : { note: f.note }),
      ...(f.status === undefined ? {} : { status: f.status }), ...(f.confidence === undefined ? {} : { confidence: f.confidence }),
      ...(f.uncertainty === undefined ? {} : { uncertainty: f.uncertainty }), ...(f.from === undefined ? {} : { from: f.from.map(provJson) }),
      ...(f.conflicts === undefined ? {} : { conflicts: [...f.conflicts] }),
      ...(f.statement === undefined ? {} : { statement: f.statement }), ...(f.statementIfRight === undefined ? {} : { statementIfRight: f.statementIfRight }),
      ...(f.statementIfWrong === undefined ? {} : { statementIfWrong: f.statementIfWrong })
    })) }),
    ...(d === null ? {} : { deliverable: {
      title: d.title, ...(d.text === undefined ? {} : { text: d.text }), ...(d.needs.length === 0 ? {} : { needs: [...d.needs] }),
      ...(d.findings.length === 0 ? {} : { findings: [...d.findings] }), ...(d.content.length === 0 ? {} : { content: contentJson(d.content) }),
      ...(d.write ? { write: true } : {}), ...(d.model === undefined ? {} : { model: d.model }), ...(d.space === 10 ? {} : { space: d.space }),
      ...(d.criteria === undefined ? {} : { criteria: criteriaJson(d.criteria) }), ...(d.sections === undefined ? {} : { sections: d.sections.map(sectionJson) }),
      ...(d.pick === true ? { pick: true } : {}), ...(d.pool === undefined ? {} : { pool: [...d.pool] })
    } }),
    ...(w.bench === undefined ? {} : { bench: w.bench }), ...(w.requires === undefined ? {} : { requires: [...w.requires] }),
    ...(w.targets === undefined ? {} : { targets: w.targets }), ...(w.calculator === undefined ? {} : { calculator: w.calculator })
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

/**
 * 2026-12-23 (WORKSHEET §9.2) — IS THERE WORK ON THE BENCH IN THIS TASK without any content: goal lines, constraints, objects laid out, a
 * text to write. Such a task is done on the bench — never "empty" and never a dead end (`unreachableOf`, `workspace.taskEmpty`).
 */
export const benchWork = (task: WsTask): boolean => task.goal !== undefined || task.check !== undefined || (task.lay?.length ?? 0) > 0 || task.write === true;

/**
 * 2026-12-23 (WORKSHEET §9.2) — WHAT A TASK ASKS OF THE LEARNER: as written (`kind`), else from what it holds — goal lines, constraints,
 * objects laid out or a question answered with the hands (`labQuestion`: on the bench) are work; other questions are a questionnaire; a
 * text to write is write; several of them: mixed.
 */
export function taskKind(w: Workspace, task: WsTask, labQuestion?: (ref: string) => boolean): TaskKind {
  if (task.kind !== undefined) return task.kind;
  const asked = taskItems(w, task).flatMap((c) => (c.kind === 'question' ? [c.question] : []));
  const lab = asked.filter((q) => labQuestion?.(q) === true).length;
  const work = task.goal !== undefined || task.check !== undefined || (task.lay?.length ?? 0) > 0 || lab > 0;
  const questions = asked.length > lab;
  const write = task.write === true;
  const n = [work, questions, write].filter((x) => x).length;
  return n > 1 ? 'mixed' : work ? 'work' : write ? 'write' : 'questions';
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
export function linkRefsOf(w: Workspace): { towers: string[]; groups: string[]; slides: string[]; flows: string[]; media: string[]; graphics: string[]; passages: PassageRef[]; pictures: string[] } {
  const towers = new Set<string>();
  const groups = new Set<string>();
  const slides = new Set<string>();
  const flows = new Set<string>();
  const media = new Set<string>();
  const graphics = new Set<string>();
  const passages: PassageRef[] = [];
  const items = (cs: readonly ContentItem[]) => { for (const c of cs) { if (c.kind === 'slide') c.slides.forEach((s) => slides.add(s)); if (c.kind === 'flow') flows.add(c.flow); if (c.kind === 'text' && c.image !== undefined) pictures.add(c.image.ref); } };
  const pictures = new Set<string>();
  if (w.brief?.image !== undefined) pictures.add(w.brief.image.ref);
  for (const k of tasksOf(w)) if (k.image !== undefined) pictures.add(k.image.ref);
  for (const m of w.methods) for (const p of m.images) pictures.add(p.ref);
  for (const k of tasksOf(w)) { k.links.towers.forEach((x) => towers.add(x)); k.links.groups.forEach((x) => groups.add(x)); k.links.slides.forEach((x) => slides.add(x)); items(k.content); }
  items(deliverableItems(w));
  for (const r of w.resources) { r.slides.forEach((x) => slides.add(x)); if (r.media !== undefined) media.add(r.media); if (r.graphic !== undefined) graphics.add(r.graphic); if (r.passage !== undefined) passages.push(r.passage); }
  for (const f of w.findings) for (const p of f.from ?? []) if (p.passage !== undefined) passages.push(p.passage);
  for (const m of w.methods) { m.towers.forEach((x) => towers.add(x)); m.groups.forEach((x) => groups.add(x)); m.slides.forEach((x) => slides.add(x)); m.flows.forEach((x) => flows.add(x)); passages.push(...m.sources); }
  return { towers: [...towers], groups: [...groups], slides: [...slides], flows: [...flows], media: [...media], graphics: [...graphics], passages, pictures: [...pictures] };
}
