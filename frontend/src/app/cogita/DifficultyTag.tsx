/**
 * 2026-12-21 — WHAT A QUESTION IS WORTH, as one small tag at the question: „1500 points" where points are counted (`rules`: those of this
 * question, `rules.ts` `questionRules`; `usual`: those of the session). An ordinary question shows nothing.
 * 2026-12-27 (owner: "the information about difficulty shouldn't be visible for the learner") — how hard it is, only for who leads (`leads`:
 * the leader's own panel „only you see this"); never while learning, on a player's device or on the big screen.
 */

import { fmtDecimal, useT, type T } from '../core/i18n';
import type { Card } from './cardBasics';
import type { LiveRules } from './rules';
import './selfCheck.css';

export function WorthTag({ card, rules, usual, leads = false, t: given }: { card: Pick<Card, 'difficulty'>; rules?: LiveRules; usual?: LiveRules; leads?: boolean; t?: T }) {
  const own = useT();
  const t = given ?? own;
  const points = rules !== undefined && usual !== undefined && rules.scoring.baseCorrect !== usual.scoring.baseCorrect ? rules.scoring.baseCorrect : null;
  const hard = leads ? card.difficulty : undefined;
  if (hard === undefined && points === null) return null;
  const words = [
    hard === undefined ? '' : t('contest.difficulty', { value: fmtDecimal(hard) }),
    points === null ? '' : t('contest.worth', { points })
  ].filter((x) => x !== '');
  return <span className="cg-worth" data-worth={points ?? ''} data-difficulty={hard}>{words.join(' · ')}</span>;
}
