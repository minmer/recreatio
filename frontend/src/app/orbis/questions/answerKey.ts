/**
 * ORBIS — which known mistake was made (ORBIS-ORDER.md 4.2).
 *
 * The author names a wrong answer as is natural to the form; `mistakeKey` turns it into a canonical string (stored as
 * `Mistake.answer`), `matchMistake` finds the authored key that fits what a learner gave. Keys name options, items and
 * pairs by their TEXT in the world's language, so reordering them changes nothing. A key is `<kind>:<JSON>`.
 *
 *   form            authored                                                             key
 *   text, gap       a text, a list of texts or `{ en, de }`                              text
 *   several gaps    `{ gap: 0, answer: … }` (counted from 0)                             gap
 *   number, date    a number or a text                                                   number, date
 *   truefalse       true / false                                                         bool
 *   one             option text, or its index (counted from 0, as `correct`)             has
 *   many            list: exactly these ticked · one option: it is ticked ·              set · has
 *                   `{ missed: option }`: a right one left out · `[]`: "none of these"   miss · set
 *   order, build    list: this sequence · `{ first, then }`: put in this wrong order     seq · before
 *   build           `{ uses: tile }`: a wrong tile is used                               has
 *   match           `[left, right]` or `{ left, right }` (texts or indexes)              pair
 *   point           `{ lat, lon }`                                                       point
 */

import type { Card } from '../../cogita/cardBasics';
import { questionCard, typedAccepted } from '../../cogita/cards';
import { calculated } from '../../core/calculation';
import { checkDate, checkNumber, checkPoint, checkText, choseNone, metres, readDateAnswer, type Outcome, type TextRule } from '../../cogita/check';
import { readParamsSpec, withParams } from '../../cogita/generator';
import { choicesOf, pairsOf, rawList } from '../../cogita/questionTypes';
import { dateKey, readNumber } from '../../cogita/schema';
import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import type { Mistake } from '../core/types';
import { isLangMap, languagesOf, resolveAsk, type Ask } from './card';

export type MistakeKey = { readonly key: string } | { readonly fault: string };

/** What the matching needs besides the question: the card as shown, its language and the world's. */
export interface Shown {
  readonly card: Card;
  readonly language: string;
  readonly world: string;
}

const fault = (name: string, values?: Record<string, string | number>): MistakeKey => ({ fault: t(`orbisQuestions.mistake.${name}`, values) });
const keyOf = (kind: string, value: unknown): MistakeKey => ({ key: `${kind}:${JSON.stringify(value)}` });

const list = (v: unknown): string[] => rawList(v).map((x) => x.trim()).filter((x) => x !== '');
const optionsOf = (d: Ask): string[] => choicesOf(d).options;

/** A card of the resolved question, only to read how the app compares (rule, unit, tolerance, gaps). */
const probe = (data: Ask): Card | null => questionCard({ id: 'probe', kinds: ['question'], data }, 'probe');

/** The entry an author names by text (in any language of the question) or by index; its index, or -1. */
function indexIn(ask: Ask, world: string, pick: (d: Ask) => string[], named: unknown): number {
  const own = pick(resolveAsk(ask, world));
  if (typeof named === 'number') return Number.isInteger(named) && named >= 0 && named < own.length ? named : -1;
  const texts = isLangMap(named) ? Object.values(named).map(String) : [String(named ?? '')];
  for (const language of [world, ...languagesOf(ask)]) {
    const there = language === world ? own : pick(resolveAsk(ask, language, world));
    for (const text of texts) { const i = there.indexOf(text.trim()); if (i >= 0) return i; }
  }
  return -1;
}

/** The texts an author wrote for a typed wrong answer. */
const variantsOf = (authored: unknown): string[] => {
  if (typeof authored === 'string' || typeof authored === 'number') return [String(authored).trim()].filter((x) => x !== '');
  if (Array.isArray(authored)) return authored.flatMap(variantsOf);
  return isLangMap(authored) ? Object.values(authored).flatMap(variantsOf) : [];
};

const typedKey = (variants: readonly string[], rule: TextRule): string[] =>
  [...new Set(variants.map((v) => (rule.caseSensitive ? v : v.toLocaleLowerCase('pl-PL'))))].sort();

/** Accepted texts of a typed answer in every language of the question. */
function acceptedOf(ask: Ask, world: string, gap: number | null): { accepted: string[]; rule: TextRule } | null {
  const accepted: string[] = [];
  let rule: TextRule | null = null;
  for (const language of [world, ...languagesOf(ask)]) {
    const a = probe(resolveAsk(ask, language, world))?.answer;
    if (a === undefined || (a.form !== 'text' && a.form !== 'gap')) return null;
    rule = rule ?? a.rule;
    const here = gap === null ? a.accepted : a.form === 'gap' ? a.gaps?.[gap]?.accepted ?? [] : [];
    accepted.push(...typedAccepted(here));
  }
  return rule === null ? null : { accepted, rule };
}

function typedMistake(ask: Ask, authored: unknown, world: string): MistakeKey {
  const own = probe(resolveAsk(ask, world))?.answer;
  if (own === undefined || (own.form !== 'text' && own.form !== 'gap')) return fault('noAnswer');
  const gaps = own.form === 'gap' ? own.gaps : undefined;
  let gap: number | null = null;
  let said = authored;
  if (gaps !== undefined) {
    const named = isObject(authored) && 'gap' in authored;
    if (!named && gaps.length > 1) return fault('whichGap', { count: gaps.length });
    gap = named ? Number(authored.gap) : 0;
    said = named ? authored.answer : authored;
    if (!Number.isInteger(gap) || gap < 0 || gap >= gaps.length) return fault('whichGap', { count: gaps.length });
  }
  const choices = gap === null ? undefined : gaps?.[gap]?.choices;
  if (gap !== null && choices !== undefined) {
    const word = variantsOf(said).find((v) => choices.includes(v) || gaps![gap!]!.accepted.includes(v));
    if (word === undefined) return fault('notAChoice', { text: variantsOf(said).join(', ') });
    if (gaps![gap]!.accepted.includes(word)) return fault('isRight');
    return keyOf('gap', [gap, word]);
  }
  const variants = variantsOf(said);
  const right = acceptedOf(ask, world, gap);
  if (variants.length === 0 || right === null) return fault('wrongShape');
  if (variants.some((v) => checkText(right.accepted, v, right.rule).correct)) return fault('isRight');
  return gap === null ? keyOf('text', typedKey(variants, right.rule)) : keyOf('gap', [gap, typedKey(variants, right.rule)]);
}

/** The canonical key of a wrong answer as the author names it, or why it cannot be one. `world`: the world's language. */
export function mistakeKey(ask: Ask, authored: unknown, world: string): MistakeKey {
  const data = resolveAsk(ask, world);
  const form = typeof data.form === 'string' && data.form !== '' ? data.form : 'text';
  const varies = readParamsSpec(ask) !== null;
  if (varies && (form === 'text' || form === 'gap' || form === 'number' || form === 'date' || form === 'truefalse')) return fault('varies');
  switch (form) {
    case 'text': case 'gap': return typedMistake(ask, authored, world);
    case 'number': {
      const right = probe(data)?.answer;
      const said = probe({ ...data, answers: [String(authored)] })?.answer;
      if (right?.form !== 'number') return fault('noAnswer');
      if (said?.form !== 'number' || (typeof authored !== 'number' && typeof authored !== 'string')) return fault('wrongShape');
      const value = said.values[0]!;
      return checkNumber({ ...right, sigFigs: undefined }, value).correct || (typeof authored === 'string' && checkNumber(right, authored).correct)
        ? fault('isRight') : keyOf('number', value);
    }
    case 'date': {
      const right = probe(data)?.answer;
      const read = typeof authored === 'string' || typeof authored === 'number' ? readDateAnswer(String(authored)) : null;
      if (right?.form !== 'date') return fault('noAnswer');
      if (read === null) return fault('wrongShape');
      return checkDate(right, String(authored)).correct ? fault('isRight') : keyOf('date', dateKey(read));
    }
    case 'truefalse':
      if (typeof authored !== 'boolean') return fault('wrongShape');
      return authored === data.value ? fault('isRight') : keyOf('bool', authored);
    case 'one': case 'many': {
      const { options, correct } = choicesOf(data);
      const at = (named: unknown) => indexIn(ask, world, optionsOf, named);
      if (form === 'many' && isObject(authored) && 'missed' in authored) {
        const i = at(authored.missed);
        if (i < 0) return fault('noOption', { text: String(authored.missed) });
        return correct.includes(i) ? keyOf('miss', options[i]) : fault('notMissable', { text: options[i]! });
      }
      const named = Array.isArray(authored) ? authored : [authored];
      const places = named.map(at);
      const missing = places.findIndex((i) => i < 0);
      if (missing >= 0) return fault('noOption', { text: String(named[missing]) });
      if (form === 'many' && Array.isArray(authored)) {
        const set = [...new Set(places)];
        if (set.length === correct.length && set.every((i) => correct.includes(i))) return fault('isRight');
        return keyOf('set', set.map((i) => options[i]!).sort());
      }
      if (places.length !== 1) return fault('wrongShape');
      return correct.includes(places[0]!) ? fault('isRight') : keyOf('has', options[places[0]!]);
    }
    case 'order': case 'build': {
      const items = list(data.items);
      const tiles = [...items, ...list(data.extra)];
      const orders = [items, ...(Array.isArray(data.alternatives) ? data.alternatives.map(list) : [])];
      const tile = (named: unknown) => tiles[indexIn(ask, world, (d) => [...list(d.items), ...list(d.extra)], named)];
      if (Array.isArray(authored)) {
        const seq = authored.map(tile);
        if (seq.some((x) => x === undefined)) return fault('noItem', { text: authored.map(String).join(', ') });
        if (form === 'order' && JSON.stringify([...seq].sort()) !== JSON.stringify([...items].sort())) return fault('notAllItems');
        return orders.some((o) => JSON.stringify(o) === JSON.stringify(seq)) ? fault('isRight') : keyOf('seq', seq);
      }
      if (isObject(authored) && 'first' in authored && 'then' in authored) {
        const a = tile(authored.first);
        const b = tile(authored.then);
        if (a === undefined || b === undefined) return fault('noItem', { text: [authored.first, authored.then].map(String).join(', ') });
        return orders.some((o) => o.indexOf(a) >= 0 && o.indexOf(a) < o.lastIndexOf(b)) ? fault('isRight') : keyOf('before', [a, b]);
      }
      if (form === 'build' && isObject(authored) && 'uses' in authored) {
        const a = tile(authored.uses);
        if (a === undefined) return fault('noItem', { text: String(authored.uses) });
        return orders.some((o) => o.includes(a)) ? fault('isRight') : keyOf('has', a);
      }
      return fault('wrongShape');
    }
    case 'match': {
      const pair = Array.isArray(authored) && authored.length === 2 ? authored : isObject(authored) ? [authored.left, authored.right] : null;
      if (pair === null) return fault('wrongShape');
      const pairs = pairsOf(data);
      const l = indexIn(ask, world, (d) => pairsOf(d).map((p) => p.left), pair[0]);
      const r = indexIn(ask, world, (d) => pairsOf(d).map((p) => p.right), pair[1]);
      if (l < 0 || r < 0) return fault('noItem', { text: String(pair[l < 0 ? 0 : 1]) });
      return l === r ? fault('isRight') : keyOf('pair', [pairs[l]!.left, pairs[r]!.right]);
    }
    case 'point': {
      const right = probe(data)?.answer;
      if (right?.form !== 'point') return fault('noAnswer');
      const lat = isObject(authored) ? readNumber(authored.lat) : null;
      const lon = isObject(authored) ? readNumber(authored.lon) : null;
      if (lat === null || lon === null) return fault('wrongShape');
      return checkPoint(right.target, { lat, lon }).correct ? fault('isRight') : keyOf('point', [lat, lon]);
    }
    default: return fault('formHasNone');
  }
}

/** A fit of one authored mistake: the more specific `rank`, then the higher `score`, wins. */
interface Fit { readonly rank: number; readonly score: number }

/** The key of the authored mistake that fits what was given, the most specific first; `undefined`: an unknown mistake. */
export function matchMistake(ask: Ask, mistakes: readonly Mistake[], given: unknown, outcome: Pick<Outcome, 'correct'>, shown: Shown): string | undefined {
  if (outcome.correct) return undefined;
  const { card, language, world } = shown;
  const a = card.answer;
  const base = resolveAsk(ask, language, world);
  const here = card.params === undefined ? base : withParams(base, card.params);
  const own = resolveAsk(ask, world);
  /* A text as shown → the same entry as the author wrote it in the world's language. */
  const back = (pick: (d: Ask) => string[], text: string): string | undefined => {
    const i = pick(here).indexOf(text);
    return i < 0 ? undefined : pick(own)[i];
  };

  let fits: (kind: string, value: unknown) => Fit | null = () => null;
  const textFit = (variants: unknown, typed: string, rule: TextRule): Fit | null => {
    const result = checkText(list(variants), typed, rule);
    return result.correct ? { rank: 1, score: result.correctness } : null;
  };

  if (a.form === 'text' || (a.form === 'gap' && a.gaps === undefined)) {
    if (typeof given === 'string') fits = (kind, value) => (kind === 'text' ? textFit(value, given, a.rule) : null);
  } else if (a.form === 'gap') {
    const words = Array.isArray(given) ? given.map((x) => (typeof x === 'string' ? x.trim() : '')) : [];
    fits = (kind, value) => {
      if (kind !== 'gap' || !Array.isArray(value)) return null;
      const [gap, said] = value as [number, unknown];
      const typed = words[gap] ?? '';
      if (typed === '') return null;
      if (Array.isArray(said)) return textFit(said, typed, a.rule);
      /* A chosen word: its place among the choices of this gap is the same in every language. */
      const slot = (d: Ask): string[] => {
        const own = probe(d)?.answer;
        const g = own?.form === 'gap' ? own.gaps?.[gap] : undefined;
        return g === undefined ? [] : [...g.accepted, ...(g.choices ?? [])];
      };
      return back(slot, typed) === said ? { rank: 1, score: 1 } : null;
    };
  } else if (a.form === 'number') {
    fits = (kind, value) => {
      if (kind !== 'number' || typeof value !== 'number' || !checkNumber({ ...a, values: [value], sigFigs: undefined }, given).correct) return null;
      const read = readNumber(typeof given === 'string' ? calculated(given).text : given);
      return { rank: 1, score: read === null ? 0 : -Math.abs(read - value) };
    };
  } else if (a.form === 'date') {
    const typed = typeof given === 'string' ? given : '';
    fits = (kind, value) => {
      if (kind !== 'date' || typeof value !== 'string' || !checkDate({ ...a, values: [value] }, typed).correct) return null;
      return { rank: 1, score: checkDate({ ...a, values: [value], tolerance: 0 }, typed).correct ? 1 : 0 };
    };
  } else if (a.form === 'truefalse') {
    fits = (kind, value) => (kind === 'bool' && value === given ? { rank: 1, score: 1 } : null);
  } else if (a.form === 'one' || a.form === 'many') {
    const places: unknown[] = a.form === 'one' ? [given] : Array.isArray(given) ? given : [];
    const word = (i: number) => back(optionsOf, a.options[i] ?? '');
    const chosen = places.filter((i): i is number => typeof i === 'number' && i >= 0).map(word).filter((x): x is string => x !== undefined);
    const right = (a.form === 'one' ? [a.correct] : a.correct).map(word);
    const answered = chosen.length > 0 || choseNone(given);
    fits = (kind, value) => {
      if (!answered) return null;
      if (kind === 'set' && Array.isArray(value)) return JSON.stringify([...chosen].sort()) === JSON.stringify(value) ? { rank: 2, score: 0 } : null;
      if (kind === 'has') return chosen.includes(value as string) ? { rank: 1, score: 0 } : null;
      if (kind === 'miss') return right.includes(value as string) && !chosen.includes(value as string) ? { rank: 1, score: 0 } : null;
      return null;
    };
  } else if (a.form === 'order' || a.form === 'build') {
    const tiles = (d: Ask) => [...list(d.items), ...list(d.extra)];
    const seq = (Array.isArray(given) ? given : []).map((x) => back(tiles, String(x)) ?? String(x));
    fits = (kind, value) => {
      if (seq.length === 0) return null;
      if (kind === 'seq') return JSON.stringify(seq) === JSON.stringify(value) ? { rank: 3, score: 0 } : null;
      if (kind === 'has') return seq.includes(value as string) ? { rank: 2, score: 0 } : null;
      if (kind !== 'before' || !Array.isArray(value)) return null;
      const [first, then] = value as string[];
      const at = seq.indexOf(first!);
      return at >= 0 && seq.lastIndexOf(then!) > at ? { rank: 1, score: 0 } : null;
    };
  } else if (a.form === 'match') {
    const made = (Array.isArray(given) ? given : []).filter(Array.isArray).map((p) => JSON.stringify([
      back((d) => pairsOf(d).map((x) => x.left), a.left[(p as number[])[0]!] ?? ''),
      back((d) => pairsOf(d).map((x) => x.right), a.right[(p as number[])[1]!] ?? '')
    ]));
    fits = (kind, value) => (kind === 'pair' && made.includes(JSON.stringify(value)) ? { rank: 1, score: 0 } : null);
  } else if (a.form === 'point') {
    const at = isObject(given) && typeof given.lat === 'number' && typeof given.lon === 'number' ? { lat: given.lat, lon: given.lon } : null;
    fits = (kind, value) => {
      if (at === null || kind !== 'point' || !Array.isArray(value) || !('lat' in a.target)) return null;
      const d = metres(at, { lat: value[0] as number, lon: value[1] as number });
      return d <= a.target.r ? { rank: 1, score: -d } : null;
    };
  }

  let best: { key: string; rank: number; score: number; loss: number } | null = null;
  for (const mistake of mistakes) {
    const colon = mistake.answer.indexOf(':');
    let value: unknown;
    try { value = JSON.parse(mistake.answer.slice(colon + 1)); } catch { continue; }
    const fit = fits(mistake.answer.slice(0, colon), value);
    if (fit === null) continue;
    /* Equally specific: the one that costs more, then the first in the table. */
    const loss = Object.values(mistake.loss).reduce((sum, x) => sum + x, 0);
    if (best === null || fit.rank > best.rank || (fit.rank === best.rank && (fit.score > best.score || (fit.score === best.score && loss > best.loss)))) {
      best = { key: mistake.answer, ...fit, loss };
    }
  }
  return best?.key;
}
