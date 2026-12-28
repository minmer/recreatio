/**
 * 2026-11-22 (Eigentümer, „Gute Welten", I2) — DIE KONTROLLE EINER WELT: was eine Welt nach dem Leitfaden „guide-good-world"
 * noch braucht — je Baza, Turm und Pfad ein Befund mit Code, Gewicht (`must` / `should` / `info`), dem Eintrag (mit seinem
 * bleibenden Namen) und einem Satz, was ihn behebt. Sie blockiert nie etwas: der Import geht trotzdem; die Befunde sind die
 * Arbeitsliste für den, der die Welt baut (die App: Wiedza → „Do zrobienia"; MCP `get_world_checks`, derselbe Code im Dienst,
 * `importCheck/server.ts`).
 *
 * <b>Eine Rechnung, wiederverwendet:</b> Türme, Pfade und Fahrkarten sind die der Weltkarte (`worldInputOf` → `readWorld` →
 * `linesOf`, die Arten der Orte aus dem Widok mit `"style": "world"`); Folien und Fragen je Teil eines Pfades die der Ścieżka
 * (`storyPath`, Nachhilfe zählt nie); die Meldungen der Vorschau des Imports (Abläufe samt Nachhilfe, Wege zu einer Frage,
 * Folien, Generatoren, Zeichnungen, Krajobraz, andere Welten) und die Meldungen der Karte für Autoren kommen unverändert mit.
 * Neu gerechnet wird nur, was der Leitfaden verlangt und es noch nicht gab: Fragen ohne Bewertung durch die App, Fragen ohne
 * Folie in ihrer Kette, Pfade über mehrere Türme, zu viele Folien oder Fragen hintereinander, lange Folien, die richtige Antwort
 * als längste und an derselben Stelle, Rückmeldungen je Möglichkeit, Schlüsselfragen, Fragen der Klasse in einem Turm, Fehler-Tags
 * ohne Nachhilfe, lange Namen und Hinweise an Gabelungen, Fahrkarten über den ersten Turm hinaus, die Stufen, offene Uwagi, Tags
 * (einmal benutzt, fast gleich). 2026-12-26: die richtige Möglichkeit als Mitte der anderen (`questionCentre.ts`), immer gleich viele
 * richtige, Felder einer anderen Art, Wahlen mit einer Möglichkeit, Gebiete ohne Frage (`rgChecks.ts`).
 *
 * <b>2026-12-26 — der Unterricht ist frei:</b> ein Ablauf mit `"use": "lesson"` (eine Geschichte mit Lehrer) kennt keine Regel für Pfade
 * (`path.*`, `line.ticket`, Hilfe nach einem Fehler), und er zählt nicht als der Pfad eines Turms.
 *
 * Rein: keine Anfrage, kein DOM. Die Texte kommen aus `locales/<sprache>/worldChecks.json`.
 */

import { t } from '../core/i18n';
import { remedialSteps } from './adaptive';
import type { Card } from './cardBasics';
import { feedbackOf, type Feedback } from './feedback';
import type { Flow } from './flow';
import type { GraphNode } from './graph';
import { generatorImportWarnings, noCardReason } from './generatorImport';
import { interactiveImportWarnings } from './interactiveCheck';
import { flowIssues, HINT_MAX, nameIn, OPTION_LABEL_MAX, type ImportPlan } from './json';
import { isBaseKind, type DocKind } from './kinds';
import { landscapeImportWarnings } from './landscapeImport';
import { isPredict, readUse, stepEntryOf } from './modes';
import { questionCentre } from './questionCentre';
import { choicesOf, formsOfField, noneRight, QUESTION_TYPES, showOf } from './questionTypes';
import { questionWeight } from './rules';
import { fieldsOf } from './schema';
import { slideImportWarnings } from './slideLint';
import { placeImportWarnings } from './placeImport';
import type { CogitaLibrary } from './store';
import { storyPath, type WorkOfStep } from './storyPath';
import { isClassView } from './views';
import { DIMENSIONS_FROM, worldDimensions } from './worldDimensions';
import { crossImportWarnings } from './worldsImport';
import { coversImportWarnings } from './coversImport';
import { readWorld } from './worldmap/wmGraph';
import { placeKindsOf, worldInputOf } from './worldmap/wmInput';
import { linesOf } from './worldmap/wmLines';
import { worldTags } from './worldmap/wmTags';
import { RECOMMENDED_LEVELS } from './worldmap/wmRuns';
import type { Lines, World, WmIssue } from './worldmap/wmTypes';
import { trimmed as str } from '../core/jsonKit';
import { unitOf } from './variants';
import { boundQuestionIds, hasCorrectAnswer, layerFindings, type LayerMedia } from './layers/layerChecks';
import { episodeTowerRefs, readClassSession, readEpisode } from './layers/layers';
import { readWorkspace, taskItems, tasksOf, type WsTask } from './workspace/workspace';
import { worldKitSource } from '../pages/motion/bench/worldKits';
import { readModelSettings } from './worldmap/model/settings';
import { regionBuilds, regionsWithoutQuestion } from './worldmap/regions/rgChecks';
import { rgInputOf } from './worldmap/regions/rgBuild';
import { readMapHints } from './worldmap/regions/rgHints';
import { episodeIn, lessonIn } from './worldmap/regions/rgLayers';
import { shippedKitsNamed } from '../pages/motion/scene/kitRefs';

/** From this many own questions on, a world without any "covers" gets the info `question.noCovers` (guardians order §11). */
export const COVERS_HINT_MIN = 12;

export type CheckWeight = 'must' | 'should' | 'info';

/** Ein Ding der Baza in einem Befund: seine Kennung, sein bleibender Name (`@…`, sonst die Kennung) und wie es heisst. */
interface CheckRef {
  readonly id: string;
  readonly name: string;
  readonly label: string;
}

export interface WorldFinding {
  /** Fest, englisch, für Filter und Bots: `question.flash`, `path.severalTowers`, `map.cycle`, `preview.slides` … */
  readonly code: string;
  readonly weight: CheckWeight;
  /** Was nicht stimmt — ein Satz in der Sprache der App. */
  readonly message: string;
  /** Was es behebt — ein Satz. */
  readonly fix: string;
  /** Was zu ändern ist (eine Frage, eine Folie, ein Turm, ein Ablauf, ein Tag). */
  readonly entity?: CheckRef;
  /** Der Turm, zu dem es gehört (wo bekannt). */
  readonly tower?: CheckRef;
  /** Der Pfad (Ablauf), in dem es steht (wo bekannt). */
  readonly path?: CheckRef;
  /** Der Schritt im Ablauf (wo bekannt). */
  readonly step?: string;
}

export interface WorldCheckReport {
  readonly findings: readonly WorldFinding[];
  readonly counts: { readonly must: number; readonly should: number; readonly info: number };
  /** Je Code, wie oft — in der Reihenfolge der Befunde. */
  readonly codes: readonly { readonly code: string; readonly weight: CheckWeight; readonly count: number }[];
  readonly size: { readonly towers: number; readonly paths: number; readonly questions: number; readonly slides: number; readonly feedbackOpen: number };
  /** Der Widok, der sagt, welche Einträge Türme sind (`"style": "world"`) — `null`: abgeleitet. */
  readonly view: string | null;
}

/* -- Grenzen des Leitfadens ------------------------------------------------------------------------------------------------ */

/** Höchstens so viele Wörter auf einer Folie (1.5: „usually 1–4 sentences, never more than about 130 words"). */
const SLIDE_WORDS = 130;
/**
 * Ab mehr als so vielen Folien oder Fragen hintereinander ein Hinweis auf den Rhythmus. 2026-12-26 (Eigentümer) — keine Regel: es gibt
 * keine Zahl, nach der eine Frage kommen muss (1.5); die Worte nennen keine Grenze, das Gewicht ist `info`. Am ENDE eines Pfades
 * bleiben mehr als QUESTIONS_IN_ROW Fragen ein Schlussblock (`path.repeatsAtEnd`, 1.6).
 */
const SLIDES_IN_ROW = 5;
const QUESTIONS_IN_ROW = 2;
/** 2026-12-20 (Eigentümer) — jede Wahl ist eine Frage an den Autor (info); über so vielen Möglichkeiten `should` (1.6). */
const ROADS_MAX = 3;
/** Die richtige Möglichkeit ist die längste in höchstens 3 von 10 Wahlfragen (1.4); erst ab so vielen Fragen beurteilt. */
const LONGEST_SHARE = 0.3;
const JUDGE_FROM = 4;
/** 2026-12-19 — ebenso nicht die einzige kürzeste in mehr als 3 von 10 (dieselbe Grenze, `tower.shortestCorrect`). */
const SHORTEST_SHARE = 0.3;
/** 2026-12-19 — die Längen der Möglichkeiten einer Frage weichen um mehr als 40 % von ihrem Mittel ab (mindestens so viele Zeichen,
 *  damit „5" neben „12" nicht zählt) — in höchstens 3 von 10 Fragen eines Turms (`tower.lengthSpread`). */
const SPREAD_RATIO = 0.4;
const SPREAD_MIN_CHARS = 3;
const SPREAD_SHARE = 0.3;
/** 2026-12-19 — die GESPEICHERTE Stelle der richtigen Möglichkeit: ab 8 Fragen eines Turms höchstens 45 % an einer Stelle
 *  (`tower.positionSkew`). Die App mischt beim Zeigen (`shownOrder`); die Prüfung zeigt die Gewohnheit des Autors. */
const POSITION_FROM = 8;
const POSITION_SHARE = 0.45;
/** 2026-12-26 (1.4) — ab so vielen Fragen „many" eines Turms: fast immer gleich viele richtige ist ein Muster (`tower.sameCount`). */
const COUNT_FROM = 4;
const COUNT_SHARE = 0.8;
/** Name einer Möglichkeit an einer Gabelung, ihr Hinweis (1.6) — dieselben Grenzen wie die Vorschau des Imports. */
const FORK_LABEL_MAX = OPTION_LABEL_MAX;
const FORK_HINT_MAX = HINT_MAX;
/** Die empfohlenen Stufen jeder Welt (1.3, I7) — dieselben wie für eine neue Baza (`RECOMMENDED_LEVELS`). */
const STANDARD_LEVELS = RECOMMENDED_LEVELS;

const WEIGHT_ORDER: Readonly<Record<CheckWeight, number>> = { must: 0, should: 1, info: 2 };

/* -- Hilfen ------------------------------------------------------------------------------------------------------------------ */

const strings = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
  .map((x) => (typeof x === 'string' ? x : typeof x === 'object' && x !== null && typeof (x as { value?: unknown }).value === 'string' ? (x as { value: string }).value : ''))
  .map((x) => x.trim()).filter((x) => x !== '');
const quoted = (s: string) => t('worldChecks.quoted', { name: s.length > 70 ? `${s.slice(0, 69)}…` : s });
const listOf = (names: readonly string[], max = 6): string => {
  const list = [...new Set(names)];
  return list.length > max ? t('worldChecks.listMore', { list: list.slice(0, max).join(', '), count: list.length - max }) : list.join(', ');
};

/** Die Texte eines Feldes „blocks" (Absätze, Listen, Tabellen, Zitate) — ohne eingezäunte Grafiken (```chart …```). */
function blockTexts(v: unknown): string[] {
  const out: string[] = [];
  const cell = (c: unknown): string => (Array.isArray(c) ? c.map((x) => (typeof x === 'object' && x !== null && typeof (x as { text?: unknown }).text === 'string' ? (x as { text: string }).text : '')).join(' ') : typeof c === 'string' ? c : '');
  for (const b of Array.isArray(v) ? v : typeof v === 'string' ? [{ text: v }] : []) {
    if (typeof b !== 'object' || b === null) continue;
    const o = b as Record<string, unknown>;
    if (typeof o.text === 'string') out.push(o.text);
    if (Array.isArray(o.items)) out.push(o.items.map(cell).join(' '));
    if (Array.isArray(o.rows)) for (const r of o.rows) if (Array.isArray(r)) out.push(r.map(cell).join(' '));
  }
  return out;
}

/** Wie viele Wörter ein Text hat — Verweise zählen mit ihrem sichtbaren Wort, Zitierschlüssel und Grafiken nicht. */
export function wordCount(text: string): number {
  const plain = text
    .replace(/(```|~~~)[\s\S]*?\1/g, ' ')
    .replace(/\[\[([^\]|]*)\|[^\]]*\]\]/g, '$1')
    .replace(/\[\^?@[^\]]*\]/g, ' ')
    .replace(/\[\^\d+\]/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' x ')
    .replace(/\$[^$\n]*\$/g, ' x ');
  return plain.split(/\s+/).filter((w) => /[0-9A-Za-zÀ-ɏͰ-ϿЀ-ӿ֐-׿]/.test(w)).length;
}

/** Ohne Akzente, klein, nur Buchstaben und Ziffern — für fast gleiche Tags. */
const folded = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const wordsOf = (s: string): string[] => folded(s).split(/[^a-z0-9]+/).filter((w) => w !== '');
const prefixLen = (a: string, b: string): number => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i += 1; return i; };
/** Dasselbe Wort in einer anderen Form („narrator" / „narratora", „myli-autora" / „myli-autor")? Gleiche Wörter zählen nicht. */
export function nearSame(a: string, b: string): boolean {
  if (folded(a) === folded(b)) return a !== b;
  const x = wordsOf(a);
  const y = wordsOf(b);
  if (x.length === 0 || x.length !== y.length) return false;
  let differs = false;
  for (let i = 0; i < x.length; i += 1) {
    const p = x[i]!;
    const q = y[i]!;
    if (p === q) continue;
    const short = Math.min(p.length, q.length);
    if (short < 4 || Math.abs(p.length - q.length) > 3 || prefixLen(p, q) < Math.max(3, short - 2)) return false;
    differs = true;
  }
  return differs;
}

/** Trägt das Feld etwas? Leeres, ein ausgeschalteter Schalter und eine Null sagen nichts (`value` einer Frage „truefalse" schon). */
const carries = (key: string, v: unknown): boolean => {
  if (v === undefined || v === null || v === '' || v === 0) return false;
  if (typeof v === 'boolean') return v || key === 'value';
  if (Array.isArray(v)) return v.some((x) => carries('', x) || typeof x === 'number');
  return typeof v !== 'object' || Object.keys(v).length > 0;
};

/**
 * 2026-12-26 — DIE FELDER EINER ANDEREN ART, die eine Frage noch trägt (`question.foreignFields`): ein Import ergänzt nur, wer eine Frage
 * unter demselben Namen umbaut, lässt die alten Felder stehen. Ein Bild (`drawing`) gehört zu jeder Art, eine Karteikarte ist ohnehin
 * umzubauen (`question.flash`), ein unbekanntes `form` sagt nicht, was ihr gehört.
 */
export function foreignFields(d: Readonly<Record<string, unknown>>): string[] {
  const form = str(d.form) || 'text';
  if (form === 'flash' || !QUESTION_TYPES.some((x) => x.form === form)) return [];
  return Object.keys(d).filter((key) => key !== 'drawing' && !(formsOfField(key)?.includes(form) ?? true) && carries(key, d[key]));
}

/** Der Name eines Ablaufs, wie `readFlow` ihn liest (die Vorschau nennt ihn so). */
const readName = (data: Readonly<Record<string, unknown>>, fallback: string): string => (typeof data.name === 'string' && data.name.trim() !== '' ? data.name : fallback);

/* -- Die Kontrolle ------------------------------------------------------------------------------------------------------------ */

interface WorldCheckInput {
  /** Die Karten der Baza (`lib.cards()`): woraus die Karte Türme und ihre Fragen liest. */
  readonly cards: readonly Card[];
  /**
   * 2026-12-11 (Schichten) — was der Aufrufer über die Medien weiss (je Kennung des Medium-Dokuments): die App prüft ihre Köpfe
   * (`mediaReadable`), der Dienst kennt nur, ob es die Datei gibt (D32). Fehlt es: mit Datei gilt ein Medium als da.
   */
  readonly media?: LayerMedia;
}

/** Der Widok, der die Türme nennt: der erste mit `"style": "world"`, sonst keiner (dann abgeleitet, wie die Karte). */
function worldView(lib: CogitaLibrary): { id: string; kinds: string[] } | null {
  for (const d of lib.docs('view')) {
    const data = d.data as { landscape?: { style?: unknown }; steps?: unknown };
    if (data.landscape?.style === 'world' && Array.isArray(data.steps) && !isClassView(data)) return { id: d.id, kinds: placeKindsOf(data as never) };
  }
  return null;
}

/**
 * 2026-12-26 (owner, guide-good-world 1.3) — a tower is measured in time, not in the number of its questions: every unit (a group of
 * variants, or a question without one) counts once with 30 seconds × "time" × "difficulty"; more than this many minutes is too long.
 */
const TOWER_MINUTES = 6;
const QUESTION_MINUTES = 0.5;

export function worldChecks(lib: CogitaLibrary, input: WorldCheckInput): WorldCheckReport {
  const findings: WorldFinding[] = [];
  const look = lib.look;
  const named = nameIn(lib);
  const own = lib.learningEntities().filter((e) => lib.isOwn(e.id));
  const byId = new Map(own.map((e) => [e.id, e] as const));
  /* 2026-12-26 — each name is worked out once per run (it was half of the time in a world of 10,000 entries). */
  const labels = new Map<string, string>();
  const labelOf = (id: string): string => {
    let l = labels.get(id);
    if (l === undefined) { const e = lib.entity(id); l = e === undefined ? id : lib.label(e) || id; labels.set(id, l); }
    return l;
  };
  const ref = (id: string): CheckRef => ({ id, name: `@${named(id)}`, label: labelOf(id) });
  const add = (f: WorldFinding) => { findings.push(f); };

  /* Die Welt, wie die Karte sie liest. */
  const view = worldView(lib);
  const winput = worldInputOf(lib, input.cards, view === null || view.kinds.length === 0 ? {} : { placeKinds: view.kinds });
  const world: World = readWorld(winput);
  const lines: Lines = linesOf(world, winput.flows);
  const flows = new Map(winput.flows.map((f) => [f.id, f] as const));
  const flowDoc = new Map(lib.docs('flow').map((d) => [d.id, d] as const));
  const flowRef = (id: string): CheckRef => {
    const f = flows.get(id);
    const lasting = str(flowDoc.get(id)?.data._ref);
    return { id, name: `@${lasting === '' ? id : lasting}`, label: f?.name || str(flowDoc.get(id)?.data.name) || id };
  };
  const isPlace = (id: string) => world.places.has(id);
  const questionKinds = new Set(winput.questionKinds ?? ['question']);
  const isQuestion = (id: string) => (byId.get(id)?.kinds ?? lib.entity(id)?.kinds ?? []).some((k) => questionKinds.has(k));
  const questions = own.filter((e) => e.kinds.some((k) => questionKinds.has(k)));
  /*
    Folien: was ein Schritt „show"/„scene" zeigt (wie die Karte sie zählt) und jeder Eintrag mit einem Feld „blocks" — keine Frage,
    kein Turm. Ihre Wörter: die Felder „blocks" und „markup".
  */
  const shown = new Set<string>();
  for (const f of winput.flows) for (const n of f.graph.nodes) if (n.type === 'show' || (n.type === 'scene' && n.config.question !== true)) for (const id of n.type === 'show' ? strings(n.config.of) : strings(n.config.about)) shown.add(id);
  const slides = own.filter((e) => !e.kinds.some((k) => questionKinds.has(k)) && !isPlace(e.id) && (shown.has(e.id) || fieldsOf(e, look).some((f) => f.type === 'blocks')));
  /* Präsentationen (`look: "scenes"`) haben ihre Szenen in ihrer Seite — die sieht diese Kontrolle nicht (der Dienst schon gar nicht). */
  const scenes = lib.docs('flow').some((d) => str(d.data.presentation) !== '' || str(d.data.look) === 'scenes');

  /* Wo eine Folie steht — wie `linesOf` (R1): sie selbst ein Turm, sonst ihr erster Verweis auf einen Turm, sonst über „explain". */
  const explainOf = new Map<string, string[]>();
  for (const c of world.cards.values()) for (const x of c.explain ?? []) explainOf.set(x, [...(explainOf.get(x) ?? []), c.key]);
  const towerOfSlide = (id: string): string | null => {
    if (isPlace(id)) return id;
    for (const r of world.entries.get(id)?.refs ?? []) if (r.prerequisite === undefined && r.part === undefined && isPlace(r.to)) return r.to;
    for (const k of explainOf.get(id) ?? []) { const p = world.cardPlaces.get(k)?.[0]; if (p !== undefined) return p; }
    return null;
  };
  const taught = new Set<string>();
  for (const s of slides) { const p = towerOfSlide(s.id); if (p !== null) taught.add(p); }
  /* 2026-12-26 — eine lange Liste mit "show" gibt je Satz oder Paar eine Karte (`<Frage>:<Fassung>`, `cards.ts`): sie alle sind die eine Frage. */
  const questionOfCard = (key: string): string | undefined => { const id = world.cards.get(key)?.question; return id === undefined || byId.has(id) ? id : id.split(':')[0]; };
  const cardsOfQuestion = new Map<string, string[]>();
  for (const key of world.cards.keys()) { const id = questionOfCard(key); if (id !== undefined) cardsOfQuestion.set(id, [...(cardsOfQuestion.get(id) ?? []), key]); }
  const towersOfQuestion = (id: string): string[] => [...new Set((cardsOfQuestion.get(id) ?? []).flatMap((k) => world.cardPlaces.get(k) ?? []))];

  /*
    2026-11-26 (Eigentümer: „Fragen, mit denen man einen Überblick über die Klasse bekommt, gehören nicht in die Türme") — eine
    Frage der Klasse: nur für den Unterricht (`"use": "lesson"`) oder als Vorhersage gefragt (`"predict": true`). Sie steht in
    Pfaden des Unterrichts, nie in einem Turm (die Karte nimmt eine Frage „lesson" ohnehin nicht in den Turm, `wmInput.ts`).
  */
  const predicted = new Set<string>();
  /* 2026-12-06 (Eigentümer) — eine Vorhersage auf einem Pfad zum Selbstlernen (`"use": "self"`) ist die angekündigte Aufgabe der Eröffnung, die nicht zählt: eine Frage des Turms, keine der Klasse. */
  for (const f of winput.flows) if (f.use !== 'self') for (const n of f.graph.nodes) if (isPredict(n)) { const e = stepEntryOf(n); if (e !== null) predicted.add(e); }

  /*
    -- Fragen -----------------------------------------------------------------------------------------------------------------
    2026-12-11 (Schichten, SPEC §7.1) — eine gebundene Frage (`scope` narrative / worksheet / class) steht absichtlich in keinem Turm und
    lehrt über ihre Gruppe: kein `question.noTower` / `untaught` / `flash` / `noExplainSlide` / `classInTower` / `noExplanation` (Hilfe
    nach einem Fehler kommt aus der Basis). Was für sie gilt, prüft `layerChecks.ts` (`layer.*`); ihre Rückmeldungen je Möglichkeit bleiben.
  */
  const bound = boundQuestionIds(lib);
  /* 2026-12-26 (1.4) — was für jede Frage gilt, gebunden oder nicht: die richtige ist nicht die Mitte der anderen, kein Rest einer anderen Art. */
  const wording = (id: string, d: Readonly<Record<string, unknown>>, at: Pick<WorldFinding, 'entity' | 'tower'>): void => {
    const centre = questionCentre(d);
    if (centre !== null) {
      const parts = centre.parts.map((p) => t('worldChecks.question.centre.part', { part: quoted(p.text), count: p.others }));
      add({ code: 'question.centre', weight: 'should', message: t('worldChecks.question.centre.message', { name: quoted(labelOf(id)), option: quoted(centre.option), list: listOf(parts) }), fix: t('worldChecks.question.centre.fix'), ...at });
    }
    const foreign = foreignFields(d);
    if (foreign.length > 0) add({ code: 'question.foreignFields', weight: 'should', message: t('worldChecks.question.foreignFields.message', { name: quoted(labelOf(id)), form: str(d.form) || 'text', count: foreign.length, list: listOf(foreign.map((k) => `"${k}"`), 12) }), fix: t('worldChecks.question.foreignFields.fix', { list: foreign.map((k) => `"${k}": null`).join(', ') }), ...at });
  };
  for (const q of questions) {
    const d = q.data;
    const form = str(d.form) || 'text';
    if (bound.has(q.id)) {
      if (form === 'one' || form === 'many') {
        const c = choicesOf(d);
        const without = c.feedback.filter((x) => x === '').length;
        /* Eine Abstimmung braucht keine; `"correct": []` ohne Gruppe kann eine sein (`layerChecks.ts`). */
        if (c.options.length > 0 && without > 0 && (c.correct.length > 0 || (noneRight(d) && str(d.group) !== ''))) add({ code: 'question.noFeedback', weight: 'should', message: t('worldChecks.question.noFeedback.message', { name: quoted(labelOf(q.id)), count: without, total: c.options.length }), fix: t('worldChecks.question.noFeedback.fix'), entity: ref(q.id) });
      }
      wording(q.id, d, { entity: ref(q.id) });
      continue;
    }
    const forClass = readUse(d.use) === 'lesson' || predicted.has(q.id);
    const towers = forClass ? [...new Set(strings(d.about).filter((x) => isPlace(x)))] : towersOfQuestion(q.id);
    const tower = towers[0] === undefined ? undefined : ref(towers[0]);
    const at = { entity: ref(q.id), ...(tower === undefined ? {} : { tower }) };
    if (form === 'flash') {
      add({ code: 'question.flash', weight: 'must', message: t('worldChecks.question.flash.message', { name: quoted(labelOf(q.id)) }), fix: t('worldChecks.question.flash.fix'), ...at });
    }
    if (forClass) {
      if (towers.length > 0) add({ code: 'question.classInTower', weight: 'should', message: t('worldChecks.question.classInTower.message', { name: quoted(labelOf(q.id)), tower: quoted(labelOf(towers[0]!)) }), fix: t('worldChecks.question.classInTower.fix'), ...at });
    } else if (towers.length === 0) {
      add({ code: 'question.noTower', weight: 'should', message: t('worldChecks.question.noTower.message', { name: quoted(labelOf(q.id)) }), fix: t('worldChecks.question.noTower.fix'), ...at });
    } else if (strings(d.explain).length === 0 && !towers.some((p) => taught.has(p) || [...world.base(p)].some((b) => taught.has(b)))) {
      const message = t('worldChecks.question.untaught.message', { name: quoted(labelOf(q.id)), tower: quoted(labelOf(towers[0]!)) });
      add({ code: 'question.untaught', weight: scenes ? 'info' : 'should', message: scenes ? `${message} ${t('worldChecks.question.untaught.scenes')}` : message, fix: t('worldChecks.question.untaught.fix'), ...at });
    }
    if (form === 'one' || form === 'many') {
      const c = choicesOf(d);
      const without = c.feedback.filter((x) => x === '').length;
      if (c.options.length > 0 && without > 0) {
        add({ code: 'question.noFeedback', weight: 'should', message: t('worldChecks.question.noFeedback.message', { name: quoted(labelOf(q.id)), count: without, total: c.options.length }), fix: t('worldChecks.question.noFeedback.fix'), ...at });
      }
    } else if (str(d.explanation) === '') {
      /* 2026-12-06 (guide-good-world 1.4) — jede Antwort bekommt eine Rückmeldung: die anderen Formen ihre Erklärung ("explanation"). */
      add({ code: 'question.noExplanation', weight: 'should', message: t('worldChecks.question.noExplanation.message', { name: quoted(labelOf(q.id)) }), fix: t('worldChecks.question.noExplanation.fix'), ...at });
    }
    /* 2026-12-06 (guide-good-world 1.4) — eine Frage des Turms zeigt nach der Antwort die Folie, die sie erklärt ("explain") — auch in Wiederholungen. */
    if (!forClass && towers.length > 0 && strings(d.explain).length === 0) {
      add({ code: 'question.noExplainSlide', weight: 'should', message: t('worldChecks.question.noExplainSlide.message', { name: quoted(labelOf(q.id)) }), fix: t('worldChecks.question.noExplainSlide.fix'), ...at });
    }
    wording(q.id, d, at);
  }

  /* -- Türme: Schlüsselfragen, die längste und die Stelle der richtigen Möglichkeit (Fragen für eine Abstimmung gehören nicht hierher) -- */
  const cardByKey = new Map(input.cards.map((c) => [c.key, c] as const));
  for (const place of world.places.values()) {
    const qs = [...new Set(place.cards.map(questionOfCard).filter((x): x is string => x !== undefined && byId.has(x) && isQuestion(x)))];
    if (qs.length === 0) continue;
    const tower = ref(place.id);
    const at = { entity: tower, tower };
    const core = place.cards.some((k) => world.cards.get(k)?.core === true);
    /* How long the tower takes: one question per unit (`variants.ts`), the mean of its variants. */
    const units = new Map<string, number[]>();
    for (const k of place.cards) {
      const card = cardByKey.get(k);
      const unit = card === undefined ? k : unitOf(card);
      units.set(unit, [...(units.get(unit) ?? []), questionWeight(card)]);
    }
    const minutes = [...units.values()].reduce((sum, w) => sum + w.reduce((a, b) => a + b, 0) / w.length, 0) * QUESTION_MINUTES;
    if (minutes > TOWER_MINUTES + 1e-6) {
      const values = { name: quoted(tower.label), minutes: Math.max(TOWER_MINUTES + 1, Math.round(minutes)), count: units.size, cards: place.cards.length, max: TOWER_MINUTES };
      add({ code: 'tower.longConquest', weight: 'should', message: t('worldChecks.tower.longConquest.message', values), fix: t('worldChecks.tower.longConquest.fix', { max: TOWER_MINUTES }), ...at });
    }
    if (!core) add({ code: 'tower.noCore', weight: 'should', message: t('worldChecks.tower.noCore.message', { name: quoted(tower.label) }), fix: t('worldChecks.tower.noCore.fix'), ...at });
    /*
      2026-12-26 (1.4) — „Kilka z kilku": wie viele richtig sind. Gezählt werden Fragen, die immer alle Sätze zeigen (mit "show" wechselt
      die Zahl von selbst); keine ist auch eine Zahl.
    */
    const rights: number[] = [];
    for (const id of qs) {
      const d = byId.get(id)!.data;
      if (str(d.form) !== 'many') continue;
      const c = choicesOf(d);
      if (c.options.length < 2 || (c.correct.length === 0 && !noneRight(d)) || showOf(d, c.options.length) !== null) continue;
      rights.push(c.correct.length);
    }
    if (rights.length >= COUNT_FROM) {
      const often = new Map<number, number>();
      for (const n of rights) often.set(n, (often.get(n) ?? 0) + 1);
      const [right, count] = [...often.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
      if (count / rights.length >= COUNT_SHARE) add({ code: 'tower.sameCount', weight: 'info', message: t('worldChecks.tower.sameCount.message', { name: quoted(tower.label), right, count, total: rights.length }), fix: t('worldChecks.tower.sameCount.fix'), ...at });
    }
    const ones: { correct: number; longest: number; shortest: number; spread: boolean; options: number }[] = [];
    for (const id of qs) {
      const d = byId.get(id)!.data;
      if (str(d.form) !== 'one') continue;
      const c = choicesOf(d);
      if (c.options.length < 2 || c.correct.length !== 1) continue;
      const right = c.correct[0]!;
      const lengths = c.options.map((o) => o.length);
      const max = Math.max(...lengths);
      const min = Math.min(...lengths);
      /* Gleichstand: keine einzige längste / kürzeste (-1) — zählt nicht. */
      const longest = lengths.filter((n) => n === max).length === 1 ? lengths.indexOf(max) : -1;
      const shortest = lengths.filter((n) => n === min).length === 1 ? lengths.indexOf(min) : -1;
      const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
      const spread = mean > 0 && lengths.some((n) => Math.abs(n - mean) > SPREAD_RATIO * mean && Math.abs(n - mean) >= SPREAD_MIN_CHARS);
      ones.push({ correct: right, longest, shortest, spread, options: c.options.length });
    }
    if (ones.length >= JUDGE_FROM) {
      const share = (n: number): number => Math.round((n / ones.length) * 100);
      const longest = ones.filter((o) => o.longest === o.correct).length;
      if (longest / ones.length > LONGEST_SHARE) {
        add({ code: 'tower.longestCorrect', weight: 'should', message: t('worldChecks.tower.longestCorrect.message', { name: quoted(tower.label), count: longest, total: ones.length, share: share(longest) }), fix: t('worldChecks.tower.longestCorrect.fix'), ...at });
      }
      const shortest = ones.filter((o) => o.shortest === o.correct).length;
      if (shortest / ones.length > SHORTEST_SHARE) {
        add({ code: 'tower.shortestCorrect', weight: 'should', message: t('worldChecks.tower.shortestCorrect.message', { name: quoted(tower.label), count: shortest, total: ones.length, share: share(shortest) }), fix: t('worldChecks.tower.shortestCorrect.fix'), ...at });
      }
      const spread = ones.filter((o) => o.spread).length;
      if (spread / ones.length > SPREAD_SHARE) {
        add({ code: 'tower.lengthSpread', weight: 'should', message: t('worldChecks.tower.lengthSpread.message', { name: quoted(tower.label), count: spread, total: ones.length, share: share(spread) }), fix: t('worldChecks.tower.lengthSpread.fix'), ...at });
      }
    }
    /* 2026-12-19 — die GESPEICHERTE Stelle der richtigen Möglichkeit (gezeigt wird gemischt, `shownOrder`): ab POSITION_FROM Fragen. */
    if (ones.length >= POSITION_FROM) {
      const byPosition = new Map<number, number>();
      for (const o of ones) byPosition.set(o.correct, (byPosition.get(o.correct) ?? 0) + 1);
      const [position, count] = [...byPosition.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
      if (count / ones.length > POSITION_SHARE) {
        add({ code: 'tower.positionSkew', weight: 'should', message: t('worldChecks.tower.positionSkew.message', { name: quoted(tower.label), position: position + 1, count, total: ones.length, share: Math.round((count / ones.length) * 100) }), fix: t('worldChecks.tower.positionSkew.fix'), ...at });
      }
    }
  }

  /* -- Folien: ein Gedanke ----------------------------------------------------------------------------------------------------- */
  for (const s of slides) {
    const fields = fieldsOf(s, look).filter((f) => f.type === 'blocks' || f.type === 'markup');
    const words = fields.reduce((n, f) => n + (f.type === 'blocks' ? blockTexts(s.data[f.key]) : [str(s.data[f.key])]).reduce((m, text) => m + wordCount(text), 0), 0);
    if (words > SLIDE_WORDS) {
      const p = towerOfSlide(s.id);
      /* 2026-12-06 (Eigentümer) — nur ein Hinweis: eine Folie, die erzählt oder einen Text bespricht, darf deutlich länger sein. */
      add({ code: 'slide.long', weight: 'info', message: t('worldChecks.slide.long.message', { name: quoted(labelOf(s.id)), count: words, max: SLIDE_WORDS }), fix: t('worldChecks.slide.long.fix'), entity: ref(s.id), ...(p === null ? {} : { tower: ref(p) }) });
    }
  }

  /*
    -- Pfade: ein Turm je Pfad, Fahrkarte, Folien und Fragen hintereinander, Gabelungen ----------------------------------------------
    2026-12-26 — nur Pfade: der Ablauf einer Stunde (`"use": "lesson"`) gehört dem Lehrer, für ihn gilt keine dieser Regeln.
  */
  const inLesson = (id: string): boolean => flows.get(id)?.use === 'lesson';
  const paths = [...lines.lines.values()].filter((line) => !inLesson(line.id));
  for (const line of paths) {
    const path = flowRef(line.id);
    for (const br of line.branches) {
      const towers: string[] = [];
      for (const sid of br.sections) {
        const s = lines.sections.get(sid);
        if (s === undefined || s.kind === 'return' || !isPlace(s.to)) continue;
        if (!towers.includes(s.to)) towers.push(s.to);
      }
      if (towers.length > 1) {
        add({ code: 'path.severalTowers', weight: 'should', message: t('worldChecks.path.severalTowers.message', { name: quoted(path.label), count: towers.length, list: listOf(towers.map(labelOf)) }), fix: t('worldChecks.path.severalTowers.fix'), entity: path, path, ...(br.fork === null ? {} : { step: br.fork.step }) });
      }
    }
    /* Eine Fahrkarte verlangt nie mehr als der erste Turm der Linie (1.6). */
    const first = line.stops.find(isPlace);
    if (line.unit !== undefined && first !== undefined) {
      const base = world.base(first);
      const extra = world.requires(line.unit).filter((r) => isPlace(r) && !base.has(r) && r !== line.unit);
      if (extra.length > 0) {
        add({ code: 'line.ticket', weight: 'should', message: t('worldChecks.line.ticket.message', { name: quoted(path.label), list: listOf(extra.map(labelOf)), tower: quoted(labelOf(first)) }), fix: t('worldChecks.line.ticket.fix'), entity: ref(line.unit), tower: ref(first), path });
      }
    }
  }
  const workOf: WorkOfStep = (node: GraphNode) => {
    switch (node.type) {
      case 'show': case 'expand': case 'opening': case 'line':
        return { slides: 1, questions: 0, shown: strings(node.config.of), asked: [] };
      case 'question':
        return { slides: 0, questions: 1, shown: [], asked: [str(node.config.of) || str(node.config.card)].filter(Boolean) };
      case 'scene':
        return node.config.question === true ? { slides: 0, questions: 1, shown: [], asked: strings(node.config.asks) } : { slides: 1, questions: 0, shown: strings(node.config.about), asked: [] };
      default:
        return { slides: 0, questions: 0, shown: [], asked: [] };
    }
  };
  /* Was die Vorschau zu Name und Hinweis einer Gabelung sagt, steht hier mit eigenem Code — ihr Satz fällt unten weg. */
  const coveredByFork = new Set<string>();
  for (const flow of winput.flows) {
    if (flow.graph.nodes.length === 0) continue;
    const path = flowRef(flow.id);
    const lesson = flow.use === 'lesson';
    const self = flow.unit !== undefined && !lesson;
    if (!lesson) {
      checkRuns(flow, path, workOf, labelOf, add, self ? (q) => str(lib.entity(q)?.data.group) : null);
      /* 2026-12-26 (1.6) — eine Wahl mit einer Möglichkeit ist keine: „Ruszamy?", „Dalej" als Knopf einer Gabelung. */
      for (const n of flow.graph.nodes) {
        const list = n.type === 'choice' ? n.config.options : n.type === 'chapters' ? n.config.chapters : null;
        if (list === null || (Array.isArray(list) && list.length > 1)) continue;
        add({ code: 'path.emptyChoice', weight: 'should', message: t(Array.isArray(list) && list.length === 1 ? 'worldChecks.path.emptyChoice.message' : 'worldChecks.path.emptyChoice.messageNone', { name: quoted(path.label), step: quoted(n.id) }), fix: t('worldChecks.path.emptyChoice.fix'), entity: path, path, step: n.id });
      }
    }
    /* 2026-12-20 — jede Gabelung eines Pfades ist eine Frage an den Autor (info), mehr als drei Möglichkeiten eher zu viel. */
    if (self) {
      const roads = flow.graph.nodes.filter((n) => n.type === 'choice').map((n) => ({ step: n.id, count: Array.isArray(n.config.options) ? n.config.options.length : 0 })).filter((x) => x.count > 1);
      const most = roads.reduce((a, b) => (b.count > a.count ? b : a), { step: '', count: 0 });
      if (most.count > 0) {
        add({
          code: 'path.roads', weight: most.count > ROADS_MAX ? 'should' : 'info',
          message: t('worldChecks.path.roads.message', { name: quoted(path.label), forks: roads.length, count: most.count, step: quoted(most.step) }),
          fix: t('worldChecks.path.roads.fix', { max: ROADS_MAX }), entity: path, path, step: most.step
        });
      }
    }
    for (const n of flow.graph.nodes) {
      if (n.type !== 'choice') continue;
      for (const o of Array.isArray(n.config.options) ? n.config.options : []) {
        if (typeof o !== 'object' || o === null) continue;
        const label = str((o as Record<string, unknown>).label);
        const hint = str((o as Record<string, unknown>).hint);
        const name = flowDoc.get(flow.id) === undefined ? flow.name : readName(flowDoc.get(flow.id)!.data, flow.name);
        if (hint.length > FORK_HINT_MAX) coveredByFork.add(t('cogitaData.import.flowIssue', { name, text: t('cogitaData.import.hintLong', { label, count: hint.length, max: FORK_HINT_MAX }) }));
        if (label.length > FORK_LABEL_MAX) coveredByFork.add(t('cogitaData.import.flowIssue', { name, text: t('cogitaData.import.labelLong', { label, count: label.length, max: FORK_LABEL_MAX }) }));
        if (label.length > FORK_LABEL_MAX) add({ code: 'fork.labelLong', weight: 'should', message: t('worldChecks.fork.labelLong.message', { name: quoted(path.label), label: quoted(label), count: label.length, max: FORK_LABEL_MAX }), fix: t('worldChecks.fork.labelLong.fix', { max: FORK_LABEL_MAX }), entity: path, path, step: n.id });
        if (hint.length > FORK_HINT_MAX) add({ code: 'fork.hintLong', weight: 'should', message: t('worldChecks.fork.hintLong.message', { name: quoted(path.label), label: quoted(label || n.id), count: hint.length, max: FORK_HINT_MAX }), fix: t('worldChecks.fork.hintLong.fix', { max: FORK_HINT_MAX }), entity: path, path, step: n.id });
      }
    }
  }

  /*
    -- Hilfe nach einem Fehler (2026-12-06, guide-good-world 1.6) ----------------------------------------------------------------------
    Jede falsche Antwort führt zu einer Folie, die erklärt: eine Frage, deren "wrong" dorthin führt, wohin "right" führt (ohne Hilfe aus
    "onWrong" oder "retry"), lässt den Fehler stehen; Hilfe, die eine Folie des Hauptweges zeigt, wiederholt nur, was schon dastand.
    In einer Stunde hilft der Lehrer: keine dieser Regeln (2026-12-26).
  */
  for (const flow of winput.flows) {
    if (flow.use === 'lesson') continue;
    const out = (from: string, name: string): string | null => flow.graph.edges.find((e) => e.from === from && e.out === name)?.to ?? null;
    const mainSlides = new Set(flow.graph.nodes.filter((n) => (n.type === 'show' || n.type === 'scene') && n.config.remedial !== true).map((n) => str(n.config.of)).filter((x) => x !== ''));
    const repeated = new Map<string, Set<string>>();
    for (const n of flow.graph.nodes) {
      if (n.type === 'show' && n.config.remedial === true && typeof n.config.for === 'string' && mainSlides.has(str(n.config.of))) {
        const set = repeated.get(n.config.for) ?? new Set<string>();
        set.add(str(n.config.of));
        repeated.set(n.config.for, set);
      }
      if (n.type !== 'question' || n.config.remedial === true) continue;
      const of = stepEntryOf(n);
      const qRef = of === null ? null : ref(of);
      const tower = of === null ? undefined : towersOfQuestion(of)[0];
      const at = { ...(qRef === null ? {} : { entity: qRef }), ...(tower === undefined ? {} : { tower: ref(tower) }), path: flowRef(flow.id), step: n.id };
      const ow = n.config.onWrong;
      const helps = typeof ow === 'object' && ow !== null || n.config.retry !== undefined;
      const right = out(n.id, 'right');
      if (!helps && right !== null && out(n.id, 'wrong') === right) {
        add({ code: 'path.wrongSameAsRight', weight: 'should', message: t('worldChecks.path.wrongSameAsRight.message', { name: quoted(of === null ? n.id : labelOf(of)), path: quoted(flowRef(flow.id).label) }), fix: t('worldChecks.path.wrongSameAsRight.fix'), ...at });
      }
    }
    for (const [step, set] of repeated) {
      const n = flow.graph.nodes.find((x) => x.id === step);
      const of = n === undefined ? null : stepEntryOf(n);
      const tower = of === null ? undefined : towersOfQuestion(of)[0];
      add({ code: 'path.helpRepeatsMain', weight: 'should', message: t('worldChecks.path.helpRepeatsMain.message', { name: quoted(of === null ? step : labelOf(of)), path: quoted(flowRef(flow.id).label), list: listOf([...set].map((x) => quoted(labelOf(x)))) }), fix: t('worldChecks.path.helpRepeatsMain.fix'), ...(of === null ? {} : { entity: ref(of) }), ...(tower === undefined ? {} : { tower: ref(tower) }), path: flowRef(flow.id), step });
    }
  }

  /*
    -- Fehler-Tags: Nachhilfe in den Pfaden, die die Frage stellen; einmal benutzt; fast gleich -------------------------------------
    2026-12-10 (Fizyka, Bericht Punkt 7) — Hilfe nach einem Fehler erwartet nur die HAUPTLINIE (`teachingSteps`): nicht die
    Eröffnungsaufgabe vor jeder Erklärung. Gezählt wird eine Frage, die an
    mindestens einem Schritt der Hauptlinie eines Pfades (keiner Stunde) steht; als Hilfe zählt jeder Weg zu ihren Tags, wo immer sie
    gefragt wird.
  */
  const helped = new Map<string, Set<string>>();
  const askedIn = new Map<string, string>();
  for (const flow of winput.flows) {
    const teaching = flow.use === 'lesson' ? new Set<string>() : teachingSteps(flow);
    for (const n of flow.graph.nodes) {
      if (n.type !== 'question') continue;
      const of = str(n.config.of) || str(n.config.card);
      if (of === '') continue;
      if (!askedIn.has(of) && teaching.has(n.id)) askedIn.set(of, flow.id);
      const set = helped.get(of) ?? new Set<string>();
      const ow = n.config.onWrong;
      if (typeof ow === 'object' && ow !== null && typeof (ow as { byTag?: unknown }).byTag === 'object' && (ow as { byTag?: unknown }).byTag !== null) for (const tag of Object.keys((ow as { byTag: Record<string, unknown> }).byTag)) set.add(tag);
      for (const e of flow.graph.edges) if (e.from === n.id && e.out.startsWith('wrong:')) set.add(e.out.slice(6));
      helped.set(of, set);
    }
  }
  const tagUse = new Map<string, number>();
  for (const q of questions) {
    const tags = [...new Set(strings(q.data.tags))];
    for (const tag of tags) tagUse.set(tag, (tagUse.get(tag) ?? 0) + 1);
    const flowId = askedIn.get(q.id);
    if (flowId === undefined || tags.length === 0) continue;
    const missing = tags.filter((tag) => !(helped.get(q.id)?.has(tag) ?? false));
    if (missing.length > 0) {
      const towers = towersOfQuestion(q.id);
      add({ code: 'mistakeTag.noHelp', weight: 'should', message: t('worldChecks.mistakeTag.noHelp.message', { name: quoted(labelOf(q.id)), list: listOf(missing.map(quoted)), path: quoted(flowRef(flowId).label), count: missing.length }), fix: t('worldChecks.mistakeTag.noHelp.fix'), entity: ref(q.id), path: flowRef(flowId), ...(towers[0] === undefined ? {} : { tower: ref(towers[0]) }) });
    }
  }
  const once = [...tagUse.entries()].filter(([, n]) => n === 1).map(([tag]) => tag);
  const tagList = [...tagUse.keys()].sort();
  for (let i = 0; i < tagList.length; i += 1) {
    for (let j = i + 1; j < tagList.length; j += 1) {
      const a = tagList[i]!;
      const b = tagList[j]!;
      if (nearSame(a, b)) add({ code: 'mistakeTag.nearDuplicate', weight: 'should', message: t('worldChecks.mistakeTag.nearDuplicate.message', { a: quoted(a), b: quoted(b), ca: tagUse.get(a) ?? 0, cb: tagUse.get(b) ?? 0 }), fix: t('worldChecks.mistakeTag.nearDuplicate.fix') });
    }
  }
  if (once.length > 0) add({ code: 'mistakeTag.usedOnce', weight: 'info', message: t('worldChecks.mistakeTag.usedOnce.message', { count: once.length, list: listOf(once.map(quoted), 12) }), fix: t('worldChecks.mistakeTag.usedOnce.fix') });

  /* Tags der Karte („tag": "up"): einmal benutzt, fast gleich. */
  const net = worldTags(world);
  for (const id of net.order) {
    const tag = net.tags.get(id)!;
    if (net.below(id).size === 1 && tag.children.length === 0) add({ code: 'tag.usedOnce', weight: 'info', message: t('worldChecks.tag.usedOnce.message', { name: quoted(tag.label), tower: quoted(labelOf([...net.below(id)][0]!)) }), fix: t('worldChecks.tag.usedOnce.fix'), entity: ref(id) });
  }
  const mapTags = net.order.map((id) => net.tags.get(id)!);
  for (let i = 0; i < mapTags.length; i += 1) {
    for (let j = i + 1; j < mapTags.length; j += 1) {
      const a = mapTags[i]!;
      const b = mapTags[j]!;
      if (nearSame(a.label, b.label)) add({ code: 'tag.nearDuplicate', weight: 'should', message: t('worldChecks.tag.nearDuplicate.message', { a: quoted(a.label), b: quoted(b.label) }), fix: t('worldChecks.tag.nearDuplicate.fix'), entity: ref(a.id) });
    }
  }

  /*
    -- 2026-11-22 (Eigentümer) — EINE WELT IST KEIN TEXT: neben der Folge der Quelle Ebenen der Ausführlichkeit und Fäden quer
    zur Folge (einer Figur folgen, einem Thema von Szene zu Szene) — über dieselben Türme (Leitfaden 1.2a, `worldDimensions.ts`).
  */
  /* 2026-12-20 — Dokumente der abgeschafften Fragenwege: die App zeigt sie nirgends mehr, der nächste Import der ganzen Welt löscht sie. */
  const retired = lib.docs('qpath').filter((d) => lib.isOwn(d.id)).length;
  if (retired > 0) add({ code: 'paths.retired', weight: 'info', message: t('worldChecks.paths.retired.message', { count: retired }), fix: t('worldChecks.paths.retired.fix') });
  /* 2026-12-26 (Eigentümer) — die Einstufung („Sprawdź, ile już umiesz") gibt es nicht mehr: die Arena in jeder Grösse ersetzt sie, ein alter Schritt wird übergangen. */
  const placement = lib.docs('flow').filter((d) => lib.isOwn(d.id)).map((d) => {
    const nodes = (d.data.graph as { nodes?: unknown } | undefined)?.nodes;
    return { id: d.id, step: (Array.isArray(nodes) ? nodes as { id?: unknown; type?: unknown }[] : []).find((n) => n?.type === 'explore') };
  }).filter((x) => x.step !== undefined);
  if (placement.length > 0) add({ code: 'explore.retired', weight: 'info', message: t('worldChecks.explore.retired.message', { count: placement.length, list: listOf(placement.map((x) => quoted(flowRef(x.id).label))) }), fix: t('worldChecks.explore.retired.fix'), entity: flowRef(placement[0]!.id), path: flowRef(placement[0]!.id), step: str(placement[0]!.step!.id) });
  const episodes = lib.docs('episode').filter((d) => lib.isOwn(d.id)).map((d) => readEpisode(d.id, d.data as Record<string, unknown>));
  const dims = worldDimensions(world, lines, net, episodes.map((e) => ({ id: e.id, towers: episodeTowerRefs(e) })));
  /* Die Gebiete der Karte (`settings.mapHints`), für ihre Bauform hier und ihre Fragen unten. */
  const hints = readMapHints(lib.settingsEntry()?.data.mapHints);
  const areas = new Map<string, string[]>();
  if (hints.regions.length > 0) for (const tw of rgInputOf(world, (id) => str(lib.entity(id)?.data._part) || undefined, hints).towers) for (const a of new Set([...(tw.part === undefined ? [] : [tw.part]), ...tw.areas])) areas.set(a, [...(areas.get(a) ?? []), tw.id]);
  const regionInput = { hints, isTower: isPlace, needs: (id: string) => world.places.get(id)?.needs ?? [], areaTowers: (a: string) => areas.get(a) };
  if (dims.towers >= DIMENSIONS_FROM) {
    const threads = dims.threads.stories.length + dims.threads.crossTags.length + dims.threads.joins.length;
    if (dims.linear) add({ code: 'world.linear', weight: 'should', message: t('worldChecks.world.linear.message', { count: dims.inChain, total: dims.towers }), fix: t('worldChecks.world.linear.fix') });
    if (dims.depth.levels === 1) add({ code: 'world.oneLevel', weight: 'should', message: t('worldChecks.world.oneLevel.message', { total: dims.towers }), fix: t('worldChecks.world.oneLevel.fix') });
    if (threads === 0) add({ code: 'world.noThreads', weight: 'should', message: t('worldChecks.world.noThreads.message', { total: dims.towers }), fix: t('worldChecks.world.noThreads.fix') });
    const builds = regionBuilds(regionInput);
    add({
      code: 'world.dimensions', weight: 'info',
      message: t('worldChecks.world.dimensions.message', {
        levels: dims.depth.levels, blocks: dims.depth.blocks, deepenings: dims.depth.deepenings, overviews: dims.depth.overviews.length,
        stories: dims.threads.stories.length, tags: dims.threads.crossTags.length, joins: dims.threads.joins.length,
        chain: dims.inChain, total: dims.towers
      }) + (builds.chain + builds.set === 0 ? '' : ` ${t('worldChecks.world.dimensions.regions', { chains: builds.chain, sets: builds.set })}`),
      fix: t('worldChecks.world.dimensions.fix')
    });
  }

  /*
    -- 2026-12-18 (Weltmodell, spec B9) — was das Modell braucht, damit es etwas zu zeigen hat ----------------------------------------
    helper.noTowers   eine Helfergruppe (`settings.helpers`), deren Geschichten keinen Turm der Karte verlinken (keine Route)
    laboratory.noCheck  ein Laboratorium, dessen Aufgaben der Computer nicht prüft: weder eine Frage mit richtiger Antwort noch ein Ziel.
                      2026-12-26 — bis dahin `fortress.noCheck` (alte Abschriften und Anfragen: `AiMcp.WorldChecks.cs` liest den alten Namen
                      als den neuen). Die Gruppe ist keine Bedingung mehr: eine Aufgabe ohne Gruppe zählt nur im Laboratorium, das sagt
                      `layer.boundNoGroup` (info).
    question.noPath   ein Turm mit Fragen, durch den kein Pfad führt (keine Erklärung — nur wo die Welt sonst Pfade hat; eine Stunde ist keiner)
    region.noQuestion  2026-12-26 — Gebiete der Karte (`mapHints.regions`) ohne Frage und ohne erste Geschichte, die eine stellt
  */
  const model = readModelSettings(lib.settingsEntry()?.data);
  const episodeDocs = new Map(lib.docs('episode').map((d) => [d.id, d] as const));
  model.value.helpers.forEach((h, i) => {
    const towers = new Set<string>();
    let found = 0;
    for (const sid of h.stories) {
      const id = episodeDocs.has(sid) ? sid : lib.byImportRef(sid.replace(/^@/, ''), 'episode')?.id ?? sid;
      const d = episodeDocs.get(id);
      if (d === undefined) continue;
      found += 1;
      const ep = readEpisode(d.id, d.data);
      for (const x of episodeTowerRefs(ep)) if (isPlace(x)) towers.add(x);
    }
    if (towers.size === 0) add({ code: 'helper.noTowers', weight: 'should', message: t('worldChecks.helper.noTowers.message', { name: quoted(h.name), count: h.stories.length, found }), fix: t('worldChecks.helper.noTowers.fix'), entity: { id: `helper:${i}`, name: `settings.helpers[${i}]`, label: h.name } });
  });
  /*
    2026-12-23 (Z6, GUIDES) — a laboratory is read with the world's kits (a worksheet that uses a kit has its tasks only then), and work
    on the bench the computer checks (a goal, constraints, criteria) counts as a checked question does (WB-WORKSHEET-22, weltkarte §12).
  */
  const kitsOfWorld = worldKitSource(lib.docs('kit').map((e) => ({ id: e.id, data: e.data as Record<string, unknown> })));
  const computerChecks = (k: WsTask): boolean => k.goal !== undefined || k.check !== undefined || k.criteria !== undefined;
  for (const d of lib.docs('worksheet')) {
    if (!lib.isOwn(d.id)) continue;
    const ws = readWorkspace(d.id, d.data, kitsOfWorld);
    const tasks = tasksOf(ws);
    const checked = (id: string): boolean => { const q = byId.get(id) ?? lib.entity(id); return q !== undefined && q.kinds.includes('question') && hasCorrectAnswer(q.data); };
    const loose = tasks.filter((k) => !computerChecks(k) && !taskItems(ws, k).some((c) => c.kind === 'question' && checked(c.question)));
    if (tasks.length > 0 && loose.length === 0) continue;
    const doc = lib.docs('worksheet').find((x) => x.id === d.id);
    const lasting = str(doc?.data._ref);
    add({
      code: 'laboratory.noCheck', weight: 'should',
      message: tasks.length === 0 ? t('worldChecks.laboratory.noCheck.messageNone', { name: quoted(ws.name) }) : t('worldChecks.laboratory.noCheck.message', { name: quoted(ws.name), count: loose.length, total: tasks.length, list: listOf(loose.map((k) => quoted(k.title || k.id))) }),
      fix: t('worldChecks.laboratory.noCheck.fix'), entity: { id: d.id, name: `@${lasting === '' ? d.id : lasting}`, label: ws.name }
    });
  }
  /* Dieselben Gebiete, Geschichten und Stunden wie auf der Karte (`useMapData.ts`), ohne sie zu zeichnen. */
  if (hints.regions.length > 0) {
    const towerOf = (r: string): string | null => { const id = r.startsWith('@') ? lib.byImportRef(r.slice(1), 'entity')?.id ?? '' : r; return isPlace(id) ? id : null; };
    const told = lib.docs('episode').map((d) => episodeIn(readEpisode(d.id, d.data), towerOf));
    const towersOfEpisode = new Map(told.map((e) => [e.id, [...e.parts.flatMap((p) => p.towers), ...e.towers]] as const));
    const quiet = regionsWithoutQuestion({
      ...regionInput, episodes: told,
      lessons: lib.docs('classsession').map((d) => lessonIn(readClassSession(d.id, d.data), towerOf, (it) => [...it.links.towers, ...(it.kind === 'episode' ? towersOfEpisode.get(it.episode) ?? [] : [])]))
    });
    if (quiet.length > 0) add({ code: 'region.noQuestion', weight: 'info', message: t('worldChecks.region.noQuestion.message', { count: quiet.length, list: listOf(quiet.map((r) => quoted(r.name)), 12) }), fix: t('worldChecks.region.noQuestion.fix', { path: quiet[0]!.path }) });
  }
  if (paths.length > 0) {
    const onPath = new Set<string>();
    for (const line of paths) for (const s of line.stops) onPath.add(s);
    for (const place of world.places.values()) {
      const asked = [...new Set(place.cards.map(questionOfCard).filter((x): x is string => x !== undefined && byId.has(x) && isQuestion(x) && !bound.has(x) && readUse(byId.get(x)!.data.use) !== 'lesson'))];
      if (asked.length === 0 || onPath.has(place.id)) continue;
      const tower = ref(place.id);
      add({ code: 'question.noPath', weight: scenes ? 'info' : 'should', message: t('worldChecks.question.noPath.message', { name: quoted(tower.label), count: asked.length }), fix: t('worldChecks.question.noPath.fix'), entity: tower, tower });
    }
  }

  /* -- Die Stufen (I7: die Empfehlung, keine Regel) ----------------------------------------------------------------------------------- */
  const setup = lib.settings().levelsSetup;
  const standard = setup !== undefined && setup.levels === STANDARD_LEVELS.levels
    && STANDARD_LEVELS.rules.every((r, i) => setup.rules[i]?.pct === r.pct && setup.rules[i]?.attempts === r.attempts)
    && setup.openAt === STANDARD_LEVELS.openAt;
  if (!standard && world.places.size > 0) {
    const now = setup === undefined || setup.levels === 0
      ? t('worldChecks.levels.none')
      : setup.rules.slice(0, setup.levels).map((r) => t('worldChecks.levels.rule', { pct: r.pct, attempts: t(`worldChecks.levels.attempts.${r.attempts}`) })).join(' · ') + (setup.openAt === undefined ? '' : ` · ${t('worldChecks.levels.openAt', { level: setup.openAt })}`);
    add({ code: 'levels.standard', weight: 'info', message: t('worldChecks.levels.standard.message', { now }), fix: t('worldChecks.levels.standard.fix') });
  }

  /* -- Offene Uwagi zu Einträgen dieser Baza ------------------------------------------------------------------------------------------ */
  const open = feedbackOf(lib).filter((f) => f.state === 'open');
  const byEntity = new Map<string, Feedback[]>();
  for (const f of open) {
    const key = f.target.entity ?? f.target.card ?? f.target.label;
    byEntity.set(key, [...(byEntity.get(key) ?? []), f]);
  }
  for (const [key, list] of byEntity) {
    const onlyGood = list.every((f) => f.category === 'good');
    const entity = list[0]!.target.entity;
    const name = entity !== undefined && lib.entity(entity) !== undefined ? labelOf(entity) : list[0]!.target.label || key;
    const cats = [...new Set(list.map((f) => t(`cogitaFeedback.kind.${f.category}`)))].join(', ');
    add({
      code: 'feedback.open', weight: onlyGood ? 'info' : 'should',
      message: t('worldChecks.feedback.open.message', { name: quoted(name), count: list.length, categories: cats, ids: list.map((f) => f.id).join(', ') }),
      fix: t('worldChecks.feedback.open.fix'),
      ...(entity !== undefined && lib.entity(entity) !== undefined ? { entity: ref(entity) } : {})
    });
  }

  /* -- Die Meldungen der Vorschau des Imports (für die ganze Baza) ---------------------------------------------------------------------- */
  const planKinds: ImportPlan['kinds'] = lib.kinds.filter((k) => !isBaseKind(k.id)).map((k) => ({ id: k.id, def: k, isNew: false }));
  const planEntities: ImportPlan['entities'] = own.map((e) => ({ id: e.id, kinds: [...e.kinds], data: e.data as Record<string, unknown>, isNew: false }));
  const docKinds: readonly DocKind[] = ['flow', 'view', 'template', 'revision', 'settings', 'reward', 'collection', 'anchor', 'addform', 'look', 'rules', 'values'];
  const planDocs: ImportPlan['docs'] = docKinds.flatMap((kind) => lib.docs(kind).filter((d) => lib.isOwn(d.id)).map((d) => ({ id: d.id, kind, data: d.data as Record<string, unknown>, isNew: false })));
  /* Ohne Einträge des Plans: alle stehen in der Baza (dort sucht die Prüfung über Kennungen, nicht durch eine Liste). */
  for (const issue of flowIssues(lib, planDocs, [], noCardReason(lib, { kinds: planKinds, entities: planEntities, docs: planDocs }))) {
    if (coveredByFork.has(issue.text)) continue;
    add({ code: 'flow.preview', weight: issue.level === 'error' ? 'must' : 'should', message: issue.text, fix: t('worldChecks.flow.preview.fix'), ...(issue.flow === undefined ? {} : { entity: flowRef(issue.flow), path: flowRef(issue.flow) }), ...(issue.step === undefined ? {} : { step: issue.step }) });
  }
  const preview = (code: string, list: readonly string[]) => { for (const text of list) add({ code, weight: 'should', message: text, fix: t(`worldChecks.${code}.fix`) }); };
  preview('preview.slides', slideImportWarnings(lib, { kinds: planKinds, entities: planEntities }));
  preview('preview.slides', placeImportWarnings(lib, { entities: planEntities, docs: planDocs }));
  preview('preview.generators', generatorImportWarnings(lib, { kinds: planKinds, entities: planEntities, docs: planDocs }));
  preview('preview.drawings', interactiveImportWarnings({ entities: planEntities, docs: planDocs, graphic: (ref) => lib.namedGraphic(ref, false), kit: (name) => lib.kit(name) }));
  preview('preview.landscape', landscapeImportWarnings(lib, { kinds: planKinds, entities: planEntities, docs: planDocs }));
  /* 2026-12-26 — that a reference binds is no defect; what is wrong with one is said in the app only (`worlds/outerFound.ts`), never here: this list also goes to AI readers. */
  preview('preview.worlds', crossImportWarnings(lib, { kinds: planKinds, entities: planEntities, docs: planDocs }, { binding: false }));
  /* 2026-12-24 (guardians order §5) — "covers" of every own question: unknown targets, targets that are not questions, itself, circles. */
  preview('preview.covers', coversImportWarnings(lib, { kinds: planKinds, entities: planEntities }, { unknown: true }));
  /* 2026-12-24 (guardians order §11) — no question names "covers" yet: a challenge asks every question. Info only, so the owner sees
     which worlds have none (from COVERS_HINT_MIN questions on: a tiny world needs none). */
  if (questions.length >= COVERS_HINT_MIN && !questions.some((e) => { const c = (e.data as Record<string, unknown>).covers; return Array.isArray(c) ? c.length > 0 : typeof c === 'string' && c.trim() !== ''; })) {
    add({ code: 'question.noCovers', weight: 'info', message: t('worldChecks.question.noCovers.message', { count: questions.length }), fix: t('worldChecks.question.noCovers.fix') });
  }

  /* -- Die Meldungen der Karte für Autoren (§11, wie unter der Karte) ------------------------------------------------------------------- */
  const nameOf = (id: string): string => (byId.has(id) || lib.entity(id) !== undefined ? labelOf(id) : flows.get(id)?.name ?? id);
  const mapIssue = (i: WmIssue) => {
    const names = listOf(i.ids.map(nameOf));
    const message = t(`cogitaWorld.issue.${i.code}`, { ...(i.data ?? {}), count: typeof i.data?.count === 'number' ? i.data.count : i.ids.length, names });
    const first = i.ids[0];
    const what = first === undefined ? undefined : flows.has(first) ? flowRef(first) : byId.has(first) ? ref(first) : undefined;
    add({ code: `map.${i.code}`, weight: i.level === 'error' ? 'must' : i.level === 'warning' ? 'should' : 'info', message, fix: t('worldChecks.map.fix'), ...(what === undefined ? {} : { entity: what }) });
  };
  for (const i of [...world.issues, ...lines.issues]) mapIssue(i);

  /* -- 2026-12-21 (B2) — a scene of the course that names a kit of the app directly: that kit may change with the app; a copy in the course
     stays as the course needs it (it remembers where it comes from, `basedOn`). -- */
  const direct = new Map<string, string[]>();
  const noteKits = (drawing: unknown, who: string) => { for (const k of shippedKitsNamed(drawing)) direct.set(k, [...(direct.get(k) ?? []), who]); };
  for (const e of questions) if (e.data.form === 'interactive') noteKits(e.data.drawing, labelOf(e.id));
  for (const d of lib.docs('graphic')) if (lib.isOwn(d.id)) noteKits(d.data.drawing, str(d.data.name) || d.id);
  for (const [kit, where] of direct) {
    add({ code: 'scene.shippedKit', weight: 'should', message: t('worldChecks.scene.shippedKit.message', { kit, count: where.length, names: listOf(where.map(quoted)) }), fix: t('worldChecks.scene.shippedKit.fix', { kit }) });
  }

  /* -- 2026-12-11 — Die Schichten: Odcinki, Arkusze, Zajęcia, Medien, gebundene Fragen (`layerChecks.ts`, derselbe Regelsatz wie der Import) -- */
  for (const i of layerFindings(lib, input.media)) add({ code: i.code, weight: i.weight, message: i.message, fix: i.fix, ...(i.entity === undefined ? {} : { entity: i.entity }) });

  return reportOf(findings, { towers: world.places.size, paths: lines.lines.size, questions: questions.length, slides: slides.length, feedbackOpen: open.length }, view?.id ?? null);
}

/** Der Bericht aus den Befunden. Ordnung: must, should, info; darin nach Code; je Code in der Reihenfolge der Welt. */
export function reportOf(findings: readonly WorldFinding[], size: WorldCheckReport['size'], view: string | null): WorldCheckReport {
  const sorted = findings.map((f, i) => ({ f, i })).sort((a, b) => WEIGHT_ORDER[a.f.weight] - WEIGHT_ORDER[b.f.weight] || a.f.code.localeCompare(b.f.code) || a.i - b.i).map((x) => x.f);
  const codes: { code: string; weight: CheckWeight; count: number }[] = [];
  for (const f of sorted) {
    const last = codes[codes.length - 1];
    if (last !== undefined && last.code === f.code && last.weight === f.weight) last.count += 1;
    else codes.push({ code: f.code, weight: f.weight, count: 1 });
  }
  return {
    findings: sorted,
    counts: { must: sorted.filter((f) => f.weight === 'must').length, should: sorted.filter((f) => f.weight === 'should').length, info: sorted.filter((f) => f.weight === 'info').length },
    codes, size, view
  };
}

/**
 * 2026-12-10 (Fizyka, Bericht Punkt 7) — DIE FRAGEN DER HAUPTLINIE eines Ablaufs: wo nach einem Fehler Hilfe erwartet wird
 * (`mistakeTag.noHelp`). Gerechnet auf dem aufgeklappten Graphen (`readFlow`, "onWrong"/"retry" schon als Schritte):
 * <code>
 *   Nachhilfe      Schritte aus `remedialSteps` (markiert oder nur über wrong:<tag>/partial/rightOnRetry/retry erreichbar) —
 *                  sie sind selbst Hilfe, keine Hauptlinie
 *   Lehrfolie      ein Schritt "show"/"scene", der keine Nachhilfe ist (das "of" einer Wahl zählt nicht: die Wahl ist keine Folie)
 *   Eröffnung      eine Frage, die man vom Anfang aus erreicht, ohne an einer Lehrfolie vorbeizukommen („Spróbuję bez pomocy":
 *                  wer sie falsch beantwortet, bekommt danach ohnehin die Erklärung)
 *   Hauptlinie     jede andere Frage — auch die letzte (2026-12-20: ein Pfad hat keinen Schlussblock, seine letzte Frage ist die seiner
 *                  letzten Portion)
 * </code>
 * Ein Ablauf ohne Lehrfolie (nur Übung) hat keine Eröffnung: jede Frage gehört zur Hauptlinie.
 */
export function teachingSteps(flow: Pick<Flow, 'graph' | 'start'>): Set<string> {
  const nodes = flow.graph.nodes;
  const help = remedialSteps(flow.graph, flow.start);
  const outOf = new Map<string, string[]>();
  for (const e of flow.graph.edges) { const l = outOf.get(e.from) ?? []; l.push(e.to); outOf.set(e.from, l); }
  const byId = new Map(nodes.map((n) => [n.id, n] as const));
  const questions = nodes.filter((n) => n.type === 'question' && !help.has(n.id)).map((n) => n.id);
  const slides = new Set(nodes.filter((n) => (n.type === 'show' || n.type === 'scene') && !help.has(n.id)).map((n) => n.id));
  if (slides.size === 0) return new Set(questions);
  const first = flow.start ?? nodes[0]?.id ?? null;
  if (first === null) return new Set(questions);
  /* Vom Anfang weiter bis zur ersten Lehrfolie (sie selbst nicht mehr weiter). */
  const opening = new Set<string>();
  const stack = [first];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (opening.has(id) || !byId.has(id)) continue;
    opening.add(id);
    if (!slides.has(id)) stack.push(...(outOf.get(id) ?? []));
  }
  return new Set(questions.filter((q) => !opening.has(q)));
}

/**
 * 2026-12-20 (Eigentümer: „a path does not end with a review or a block of questions that repeats the path") — was ein Pfad an seinem Ende
 * (`closing`: die Schritte seiner letzten Teile, die fragen) noch einmal fragt: Fragen, die auf dem Weg dorthin schon kamen, selbst oder
 * mit einer anderen Fassung ihrer Gruppe. Nachhilfe zählt nicht.
 */
function askedAgain(flow: Flow, closing: ReadonlySet<string>, groupOf: (question: string) => string): string[] {
  const help = remedialSteps(flow.graph, flow.start);
  const asks = flow.graph.nodes.filter((n) => n.type === 'question' && !help.has(n.id)).map((n) => ({ id: n.id, of: str(n.config.of) || str(n.config.card) })).filter((x) => x.of !== '');
  const reach = (from: string): Set<string> => {
    const seen = new Set<string>();
    const stack = [from];
    while (stack.length > 0) { const id = stack.pop()!; for (const e of flow.graph.edges) if (e.from === id && !seen.has(e.to)) { seen.add(e.to); stack.push(e.to); } }
    return seen;
  };
  const out = new Set<string>();
  for (const q of asks) {
    if (!closing.has(q.id)) continue;
    const group = groupOf(q.of);
    if (asks.some((p) => p.id !== q.id && (p.of === q.of || (group !== '' && groupOf(p.of) === group)) && reach(p.id).has(q.id) && !reach(q.id).has(p.id))) out.add(q.of);
  }
  return [...out];
}

/** Folien und Fragen hintereinander je Teil der Ścieżka (Nachhilfe zählt nie); `groupOf` (nur Pfade zum Selbstlernen): was sich am Ende wiederholt. */
function checkRuns(flow: Flow, path: CheckRef, workOf: WorkOfStep, label: (id: string) => string, add: (f: WorldFinding) => void, groupOf: ((question: string) => string) | null): void {
  let sp;
  try { sp = storyPath(flow, workOf, label); } catch { return; }
  const parts = sp.parts;
  if (parts.length === 0) return;
  const asks = (i: number) => parts[i]!.kind === 'learn' || parts[i]!.kind === 'mixed';
  /* Kommt nach diesem Teil noch einer, der fragt? (über die Wege der Ścieżka, ohne Schleifen) */
  const memo = new Map<number, boolean>();
  const asksAfter = (i: number, seen = new Set<number>()): boolean => {
    if (memo.has(i)) return memo.get(i)!;
    if (seen.has(i)) return false;
    seen.add(i);
    let any = false;
    for (const j of sp.model.nodes[i]?.builds ?? []) if (asks(j) || asksAfter(j, seen)) { any = true; break; }
    memo.set(i, any);
    return any;
  };
  const anyQuestion = parts.some((p, i) => asks(i) && p.questions > 0);
  parts.forEach((p, i) => {
    const step = p.steps[0];
    const at = { entity: path, path, ...(step === undefined ? {} : { step }) };
    const stepName = step === undefined ? p.label : p.label || step;
    if (p.kind === 'read' && p.slides > SLIDES_IN_ROW) {
      add({ code: 'path.slidesInRow', weight: 'info', message: t('worldChecks.path.slidesInRow.message', { name: quoted(path.label), count: p.slides, step: quoted(stepName) }), fix: t('worldChecks.path.slidesInRow.fix'), ...at });
    }
    if (p.kind === 'learn' && p.questions > QUESTIONS_IN_ROW) {
      /* Am Ende eines Pfades zum Selbstlernen ist ein Block Fragen die Wiederholung, die dort nicht hingehört (`path.repeatsAtEnd`). */
      if (groupOf === null || asksAfter(i)) add({ code: 'path.questionsInRow', weight: 'info', message: t('worldChecks.path.questionsInRow.message', { name: quoted(path.label), count: p.questions, step: quoted(stepName) }), fix: t('worldChecks.path.questionsInRow.fix'), ...at });
    }
  });
  if (groupOf !== null && anyQuestion) {
    const last = parts.filter((_, i) => asks(i) && !asksAfter(i));
    const block = last.reduce((n, p) => Math.max(n, p.questions), 0);
    const again = askedAgain(flow, new Set(last.flatMap((p) => p.steps)), groupOf);
    const review = flow.graph.nodes.some((n) => n.type === 'review');
    const what = [
      ...(block > QUESTIONS_IN_ROW ? [t('worldChecks.path.repeatsAtEnd.block', { count: block })] : []),
      ...(again.length > 0 ? [t('worldChecks.path.repeatsAtEnd.again', { list: listOf(again.map((x) => quoted(label(x)))) })] : []),
      ...(review ? [t('worldChecks.path.repeatsAtEnd.review')] : [])
    ];
    const step = last[last.length - 1]?.steps[0];
    if (what.length > 0) add({ code: 'path.repeatsAtEnd', weight: 'should', message: t('worldChecks.path.repeatsAtEnd.message', { name: quoted(path.label), list: what.join('; ') }), fix: t('worldChecks.path.repeatsAtEnd.fix'), entity: path, path, ...(step === undefined ? {} : { step }) });
  }
  if (!anyQuestion && parts.some((p) => p.kind === 'read')) {
    add({ code: 'path.noQuestions', weight: 'should', message: t('worldChecks.path.noQuestions.message', { name: quoted(path.label) }), fix: t('worldChecks.path.noQuestions.fix'), entity: path, path });
  }
}

