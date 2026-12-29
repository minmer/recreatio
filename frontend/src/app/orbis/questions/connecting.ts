/**
 * ORBIS — what can be computed about a good connecting question (ORBIS-ORDER.md 7, "Import"): warnings for the author,
 * as codes with values. Their words belong to whoever shows them.
 */

import { choicesOf } from '../../cogita/questionTypes';
import type { QuestionContent } from '../content/content';
import { towerOf } from '../core/ids';
import type { Cover } from '../core/types';
import { languagesOf, resolveAsk } from './card';

export type ConnectingCode = 'optionLengths' | 'rightLongest' | 'noMistake' | 'easyGuess' | 'manyTowers';
export interface ConnectingWarning {
  readonly code: ConnectingCode;
  readonly values: Readonly<Record<string, string | number>>;
}

/** "Very different": the longest option is at least twice the shortest and this many characters longer. */
export const LENGTH_GAP = 15;
/** The right option stands out when it is at least this many characters longer than every wrong one. */
export const RIGHT_GAP = 4;
/** Groups (direct or covered) from which a question is too influential to be easy to guess. */
export const MANY_GROUPS = 3;
/** Towers it stands in directly from which it can hardly ever be asked. */
export const MANY_TOWERS = 4;

/** `reach`: the finished covers across all levels, where known; else the covers as written. */
export function connectingWarnings(question: Pick<QuestionContent, 'ask' | 'direct' | 'covers' | 'mistakes'>, world: string, reach?: readonly Cover[]): ConnectingWarning[] {
  const out: ConnectingWarning[] = [];
  const data = resolveAsk(question.ask, world || (languagesOf(question.ask)[0] ?? ''));
  const form = data.form;
  if (form === 'one' || form === 'many') {
    const { options, correct } = choicesOf(data);
    const lengths = options.map((o) => o.length);
    const shortest = Math.min(...lengths);
    const longest = Math.max(...lengths);
    if (options.length > 1 && longest >= 2 * shortest && longest - shortest >= LENGTH_GAP) out.push({ code: 'optionLengths', values: { shortest, longest } });
    const right = lengths.filter((_, i) => correct.includes(i));
    const wrong = lengths.filter((_, i) => !correct.includes(i));
    if (right.length > 0 && wrong.length > 0 && Math.min(...right) - Math.max(...wrong) >= RIGHT_GAP) {
      out.push({ code: 'rightLongest', values: { length: Math.min(...right), next: Math.max(...wrong) } });
    }
    const named = new Set<string>();
    for (const m of question.mistakes) {
      const colon = m.answer.indexOf(':');
      const kind = m.answer.slice(0, colon);
      if (kind !== 'has' && kind !== 'set') continue;
      try { for (const x of [JSON.parse(m.answer.slice(colon + 1)) as unknown].flat()) named.add(String(x)); } catch { /* a broken key names nothing */ }
    }
    options.forEach((option, i) => { if (!correct.includes(i) && !named.has(option)) out.push({ code: 'noMistake', values: { option } }); });
  }
  const groups = new Set([...question.direct, ...(reach ?? question.covers.map(([group, share]) => ({ group, share }))).map((c) => c.group)]).size;
  const choices = form === 'truefalse' ? 2 : form === 'one' ? choicesOf(data).options.length : null;
  if (choices !== null && choices <= 2 && groups >= MANY_GROUPS) out.push({ code: 'easyGuess', values: { groups, choices } });
  const towers = new Set(question.direct.map(towerOf)).size;
  if (towers >= MANY_TOWERS) out.push({ code: 'manyTowers', values: { towers } });
  return out;
}
