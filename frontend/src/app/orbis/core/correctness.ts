/** ORBIS — ONE ANSWER, A VALUE OF ITS OWN FOR EVERY DIRECT GROUP (order 4.2, "Correctness"). */

import { CORRECT_FROM } from '../../cogita/knowness';
import { EPS, UNKNOWN_LOSS, type Answer, type GroupId, type Question } from './types';

const clamp = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

export const isRight = (right: number): boolean => clamp(right) >= CORRECT_FROM - EPS;

/** What an unknown mistake costs each of `n` direct groups. */
export const unknownLoss = (n: number): number => Math.min(1, UNKNOWN_LOSS / Math.max(1, n));

/**
 * 1 − loss. A right answer costs nothing. A known mistake costs what its table says, an unknown one `min(1, 2/n)`.
 * Partly right without a table: that share of the unknown loss (DECISIONS D20), so that fully wrong and fully
 * right are its two ends.
 */
export function correctnessFor(question: Pick<Question, 'direct' | 'mistakes'>, answer: Pick<Answer, 'right' | 'key'>, group: GroupId): number {
  const right = clamp(answer.right);
  if (isRight(right)) return 1;
  const known = answer.key === undefined ? undefined : question.mistakes.find((m) => m.answer === answer.key);
  if (known !== undefined) return 1 - clamp(known.loss[group] ?? 0);
  return 1 - unknownLoss(question.direct.length) * (1 - right);
}

/**
 * RIGHT FOR WINNING (DECISIONS D72): for a round, the moment and what counts as shown. A known mistake counts as its table says; an unknown
 * one never, however many groups share its loss.
 */
export function winsBy(question: Pick<Question, 'mistakes'>, answer: Pick<Answer, 'right' | 'key'>, group: GroupId): boolean {
  if (isRight(answer.right)) return true;
  const known = answer.key === undefined ? undefined : question.mistakes.find((m) => m.answer === answer.key);
  return known !== undefined && isRight(1 - clamp(known.loss[group] ?? 0));
}

/** For the covers only the question itself counts: right is 1, partly right its share, wrong nothing. */
export const coverCorrectness = (answer: Pick<Answer, 'right'>): number => (isRight(answer.right) ? 1 : clamp(answer.right));
