/**
 * 2026-12-21 — HOW HARD A QUESTION IS AND WHAT IT IS WORTH, as one small tag at the question: „Difficulty 1.5" while learning,
 * „Difficulty 1.5 · 1500 points" where points are counted (`rules`: those of this question, `rules.ts` `questionRules`; `usual`: those of the session). An ordinary
 * question shows nothing.
 */

import { fmtDecimal, useT, type T } from '../core/i18n';
import type { Card } from './cardBasics';
import type { LiveRules } from './rules';
import './selfCheck.css';

export function WorthTag({ card, rules, usual, t: given }: { card: Pick<Card, 'difficulty'>; rules?: LiveRules; usual?: LiveRules; t?: T }) {
  const own = useT();
  const t = given ?? own;
  const points = rules !== undefined && usual !== undefined && rules.scoring.baseCorrect !== usual.scoring.baseCorrect ? rules.scoring.baseCorrect : null;
  if (card.difficulty === undefined && points === null) return null;
  const words = [
    card.difficulty === undefined ? '' : t('contest.difficulty', { value: fmtDecimal(card.difficulty) }),
    points === null ? '' : t('contest.worth', { points })
  ].filter((x) => x !== '');
  return <span className="cg-worth" data-worth={points ?? ''} data-difficulty={card.difficulty ?? 1}>{words.join(' · ')}</span>;
}
