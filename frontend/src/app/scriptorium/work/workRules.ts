/**
 * DAS REGELBUCH BLEIBT IM SKRYPTORIUM (2026-11-15). Eine Regel (Art `rule`) sagt, wie geschrieben wird — Stil,
 * Stimme, Zeit, Anrede, Zielgruppe, Zitierweise, Länge — und WARUM. Sie gilt, wo alles zutrifft, was sie nennt:
 *
 *   project     das Werk (leer: das eigene Regelbuch — jedes Projekt dieses Skryptorium erbt es)
 *   node        ein Teilbaum (der Knoten und alles darunter)
 *   role        Knoten dieser Rolle (etwa nur Zusammenfassungen)
 *   template    Einheiten aus dieser Vorlage (auch unter einem Knoten aus ihr)
 *   dimension + value   Wege, die diesen Wert wählen („für Kinder: kurze Sätze")
 *   entity      Stellen, an denen dieser Eintrag vorkommt (wie eine Person spricht, wie ein Begriff eingeführt wird)
 *
 * Was sich von selbst prüfen lässt (`check` + `param`), prüft `workChecks.ts` — eine Stelle für App und KI.
 */

import { ids, str, wordCount, type LibEntry } from '../../library/libraryKinds';
import { ancestors, chosenValue, type Placed, type WorkLook, type WorkModel, type WorkPath } from './workModel';

export interface WorkRule {
  readonly id: string;
  readonly key?: string;
  /** `null`: das eigene Regelbuch. */
  readonly project: string | null;
  readonly rule: string;
  readonly why: string;
  readonly weight: 'must' | 'should';
  readonly node: string | null;
  readonly role: string;
  readonly template: string | null;
  readonly dimension: string;
  readonly value: string;
  readonly entity: string | null;
  readonly good: string;
  readonly bad: string;
  readonly check: string;
  readonly param: string;
}

export function readRule(e: LibEntry): WorkRule {
  const d = e.data;
  return {
    id: e.id,
    ...(e.key === undefined ? {} : { key: e.key }),
    project: ids(d, 'project')[0] ?? null,
    rule: str(d, 'rule').trim(),
    why: str(d, 'why').trim(),
    weight: str(d, 'weight') === 'must' ? 'must' : 'should',
    node: ids(d, 'node')[0] ?? null,
    role: str(d, 'role').trim(),
    template: ids(d, 'template')[0] ?? null,
    dimension: str(d, 'dimension').trim(),
    value: str(d, 'value').trim(),
    entity: ids(d, 'entity')[0] ?? null,
    good: str(d, 'good').trim(),
    bad: str(d, 'bad').trim(),
    check: str(d, 'check'),
    param: str(d, 'param').trim()
  };
}

/** Die Regeln eines Werks: seine eigenen und das eigene Regelbuch (Regeln ohne Projekt). */
export function rulesOf(model: WorkModel, look: WorkLook): WorkRule[] {
  return look.all().filter((e) => e.kind === 'rule').map(readRule).filter((r) => r.project === null || r.project === model.project.id)
    .sort((a, b) => (a.project === null ? 0 : 1) - (b.project === null ? 0 : 1) || (a.weight === 'must' ? 0 : 1) - (b.weight === 'must' ? 0 : 1));
}

/**
 * Gilt die Regel an dieser Stelle des Weges? `entities`: was an der Stelle vorkommt (für Regeln zu einem Eintrag).
 */
function ruleApplies(model: WorkModel, rule: WorkRule, at: Placed, path: WorkPath, entities: ReadonlySet<string>): boolean {
  const chain = [at.node, ...ancestors(model, at.node)];
  if (rule.node !== null && !chain.some((n) => n.id === rule.node)) return false;
  if (rule.role !== '' && at.node.role !== rule.role) return false;
  if (rule.template !== null && !chain.some((n) => n.template === rule.template)) return false;
  if (rule.dimension !== '') {
    const chosen = at.through[rule.dimension] ?? chosenValue(model, path, rule.dimension);
    if (chosen === undefined || (rule.value !== '' && chosen !== rule.value)) return false;
  }
  if (rule.entity !== null && !entities.has(rule.entity)) return false;
  return true;
}

/** Die Regeln, die an einer Stelle gelten. */
export function rulesAt(model: WorkModel, rules: readonly WorkRule[], at: Placed, path: WorkPath, entities: ReadonlySet<string>): WorkRule[] {
  return rules.filter((r) => ruleApplies(model, r, at, path, entities));
}

/* -- Was sich am Wortlaut prüfen lässt ---------------------------------------------------------------- */

/** Die Sätze eines Textes (am Satzzeichen mit Leerraum dahinter; Zeilenwechsel trennen auch). */
export function sentencesOf(plain: string): string[] {
  return plain.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter((s) => wordCount(s) > 0);
}

/** Wörter oder Wendungen aus dem Parameter („a, b; c"). */
export const phrasesOf = (param: string): string[] => param.split(/[,;\n]/).map((s) => s.trim()).filter((s) => s !== '');

export const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Steht die Wendung als ganzes Wort (Gross/klein egal) im Text? */
export function hasPhrase(plain: string, phrase: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(phrase)}(?![\\p{L}\\p{N}])`, 'iu').test(plain);
}

/** Die Zahl im Parameter, oder `null`. */
export const numberParam = (param: string): number | null => {
  const n = Number(param.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/* -- 2026-12-06: aus einer Regel eine Prüfung machen ---------------------------------------------------------- */

const QUOTED = /[„"“«']([^„"”“«»']{2,60})[”"»']/gu;
const NEGATIVE = /(nie\s+u[żz]ywa|unikaj|unika[ćc]|bez\s+s[łl]ow|zakaz|avoid|do\s+not\s+use|don't\s+use|never\s+use|not\s+the\s+word|vermeide|nicht\s+verwenden|kein\w*\s+wort|nie\s+pisz)/iu;
const MAX_WORDS = /(najwy[żz]ej|maksymalnie|maks\.?|max(?:imum)?|at\s+most|no\s+more\s+than|h[öo]chstens|nicht\s+mehr\s+als)\s+(\d+)\s+(s[łl][óo]w|words?|w[öo]rter|w[öo]rtern)/iu;
const MIN_WORDS = /(co\s+najmniej|minimum|przynajmniej|at\s+least|mindestens)\s+(\d+)\s+(s[łl][óo]w|words?|w[öo]rter|w[öo]rtern)/iu;
const SENTENCE = /(zdani|sentence|satz|sätz)/iu;
const DEFINE_ALL = /((ka[żz]de|wszystkie)\s+poj[ęe]ci\w*\s+(\w+\s+)?zdefini|every\s+(term|concept)\s+(is\s+|must\s+be\s+)?defined|jeder\s+begriff\s+(wird\s+|muss\s+)?definiert)/iu;
const EXAMPLE_ALL = /((ka[żz]de|wszystkie)\s+poj[ęe]ci\w*.*przyk[łl]ad|every\s+(term|concept).*example|jeder\s+begriff.*beispiel)/iu;
const ONE_NEW = /(jedn[aąę]\s+(now[aąe]\s+)?my[śs]l|one\s+new\s+(thought|idea)|genau\s+ein\w*\s+neu)/iu;

/**
 * WAS SICH AN DIESER REGEL VON SELBST PRÜFEN LIESSE — aus ihrem Wortlaut (pl, de, en): „nie używaj słowa »X«" wird
 * „verbotene Wörter: X", „zdania najwyżej 12 słów" → Satzlänge 12, „najwyżej 700 słów" → höchstens 700 Wörter,
 * „co najmniej …", „każde pojęcie zdefiniowane", „jedna nowa myśl". `null`: nichts Erkennbares (oder schon eine Prüfung).
 */
export function suggestCheck(rule: Pick<WorkRule, 'rule' | 'check' | 'bad'>): { check: string; param: string } | null {
  if (rule.check !== '') return null;
  const text = rule.rule;
  const max = MAX_WORDS.exec(text);
  if (max !== null) return { check: SENTENCE.test(text) ? 'sentenceWords' : 'maxWords', param: max[2] };
  const min = MIN_WORDS.exec(text);
  if (min !== null) return { check: 'minWords', param: min[2] };
  if (NEGATIVE.test(text)) {
    const words = [...text.matchAll(QUOTED)].map((m) => m[1].trim()).filter((w) => w !== '');
    if (words.length > 0) return { check: 'forbid', param: [...new Set(words)].join(', ') };
  }
  if (DEFINE_ALL.test(text)) return { check: 'needsDefinition', param: '' };
  if (EXAMPLE_ALL.test(text)) return { check: 'needsExample', param: '' };
  if (ONE_NEW.test(text)) return { check: 'oneNew', param: '' };
  return null;
}
