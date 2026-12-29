/**
 * ORBIS — a question of Orbis as a `Card` of the app (`cogita/cards.ts` `questionCard`), outside any knowledge base.
 * Words inside `ask` may be given per language (`{ en: …, de: … }`); they are resolved before the card is built.
 */

import type { Card } from '../../cogita/cardBasics';
import { generatorProblem, questionCard } from '../../cogita/cards';
import { drawsEntries, readParamsSpec } from '../../cogita/generator';
import { questionGraphicRef } from '../../cogita/questionGraphic';
import { choicesOf, GAP, pairsOf, questionProblems, rawList, showOf, QUESTION_TYPES } from '../../cogita/questionTypes';
import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import type { QuestionContent } from '../content/content';

export type Ask = Readonly<Record<string, unknown>>;

/** The fields of a question that hold words a learner reads. Others (params, drawing, place …) are never taken as per-language. */
const WORD_KEYS = ['prompt', 'answers', 'options', 'feedback', 'hints', 'explanation', 'left', 'right', 'leftLabel', 'rightLabel',
  'items', 'extra', 'alternatives', 'back', 'choices', 'unit', 'goal', 'task'] as const;

const LANG_KEY = /^[a-z]{2}(-[A-Z]{2})?$/;

/** `{ en: …, de: … }` (values: a text or a list). */
export const isLangMap = (v: unknown): v is Readonly<Record<string, unknown>> =>
  isObject(v) && Object.keys(v).length > 0 && Object.entries(v).every(([k, x]) => LANG_KEY.test(k) && (typeof x === 'string' || Array.isArray(x)));

const resolved = (v: unknown, language: string, fallback: string): unknown => {
  if (Array.isArray(v)) return v.map((x) => resolved(x, language, fallback));
  if (!isLangMap(v)) return v;
  const hit = [v[language], v[fallback], ...Object.values(v)].find((x) => x !== undefined && x !== '');
  return resolved(hit ?? '', language, fallback);
};

/** The question with every per-language word resolved. A missing word falls back, so no option ever changes its place. */
export function resolveAsk(ask: Ask, language: string, fallback: string = language): Record<string, unknown> {
  const out: Record<string, unknown> = { ...ask };
  for (const key of WORD_KEYS) if (ask[key] !== undefined) out[key] = resolved(ask[key], language, fallback);
  return out;
}

/** The languages the words of a question are given in; empty: plain texts only. */
export function languagesOf(ask: Ask): string[] {
  const out = new Set<string>();
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (isLangMap(v)) for (const [k, x] of Object.entries(v)) { out.add(k); visit(x); }
  };
  for (const key of WORD_KEYS) visit(ask[key]);
  return [...out].sort();
}

const formOf = (ask: Ask): string => (typeof ask.form === 'string' && ask.form !== '' ? ask.form : 'text');

/** Why Orbis cannot ask this form, or nothing. */
function unsupported(ask: Ask): string | null {
  const form = formOf(ask);
  if (!QUESTION_TYPES.some((x) => x.form === form)) return t('orbisQuestions.fault.unknownForm', { form });
  if (form === 'flash') return t('orbisQuestions.fault.flash');
  if (form === 'code') return t('orbisQuestions.fault.code');
  if (form === 'lines' || form === 'label' || form === 'span') return t('orbisQuestions.fault.reading');
  if (questionGraphicRef(ask.drawing) !== null) return t('orbisQuestions.fault.graphicRef');
  if (form === 'interactive' && ask.sceneTask !== undefined) return t('orbisQuestions.fault.sceneTask');
  if (form === 'match') {
    const pairs = pairsOf(resolveAsk(ask, languagesOf(ask)[0] ?? ''));
    if (showOf(ask, pairs.length) !== null) return t('orbisQuestions.fault.show');
  }
  const spec = readParamsSpec(ask);
  if (spec !== null && drawsEntries(spec)) return t('orbisQuestions.fault.drawsEntries');
  return null;
}

/** The question as the card sees it. `question.name` seeds the order of the options. */
const entityOf = (question: Pick<QuestionContent, 'name' | 'n'>, data: Ask) =>
  ({ id: question.name !== '' ? question.name : `q${question.n}`, kinds: ['question'], data });

/** The card that asks this question in `language` (`fallback`: the world's), or `null` where Orbis cannot ask it. */
export function cardOf(question: Pick<QuestionContent, 'ask' | 'name' | 'n'>, seed: string, language: string, fallback: string = language): Card | null {
  if (unsupported(question.ask) !== null) return null;
  return questionCard(entityOf(question, resolveAsk(question.ask, language, fallback)), seed);
}

const twice = (list: readonly string[]): string | undefined => list.find((x, i) => list.indexOf(x) !== i);

/** What keeps each language from lining up with the others: the same number of entries in every list. */
function shapeOf(data: Ask): string {
  const count = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return JSON.stringify([count(data.options), count(data.items), count(data.extra), count(data.left), count(data.right), count(data.choices),
    typeof data.prompt === 'string' ? [...data.prompt.matchAll(GAP)].length : 0]);
}

/** Everything that stops a question from being imported: the app's own problems and what Orbis does not support. */
export function faultsOf(ask: Ask): string[] {
  const no = unsupported(ask);
  if (no !== null) return [no];
  const out = new Set<string>();
  const form = formOf(ask);
  const languages = languagesOf(ask);
  const all = languages.length === 0 ? [''] : languages;
  const shapes = new Set<string>();
  const params = readParamsSpec(ask) !== null;
  for (const language of all) {
    const data = resolveAsk(ask, language, all[0]);
    shapes.add(shapeOf(data));
    /* With parameters the written texts are templates: what counts is whether a draw gives a card. */
    /* The app reads a drawing as text here. */
    if (!params) for (const problem of questionProblems(isObject(data.drawing) ? { ...data, drawing: JSON.stringify(data.drawing) } : data)) out.add(problem);
    if (form === 'one' || form === 'many') {
      const same = twice(choicesOf(data).options);
      if (same !== undefined) out.add(t('orbisQuestions.fault.sameOption', { option: same }));
    }
    if (form === 'match') {
      const pairs = pairsOf(data);
      const same = twice(pairs.map((p) => p.left)) ?? twice(pairs.map((p) => p.right));
      if (same !== undefined) out.add(t('orbisQuestions.fault.sameSide', { text: same }));
    }
    if (form === 'interactive' && rawList(data.goals).length === 0 && !data.goal && !String(typeof data.drawing === 'string' ? data.drawing : JSON.stringify(data.drawing)).includes('"goal"')) {
      out.add(t('orbisQuestions.fault.noGoal'));
    }
    const entity = entityOf({ name: 'check', n: 0 }, data);
    if (questionCard(entity, 'check') === null && out.size === 0) out.add(generatorProblem(entity, 'check') ?? t('orbisQuestions.fault.noCard'));
  }
  if (shapes.size > 1) out.add(t('orbisQuestions.fault.languagesDiffer'));
  return [...out];
}
