/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1) — THE NEXT STEP IN A BASE WITHOUT A WORLD MAP (facts, no towers): its pages stay as they
 * are; only where a card says "what now" it says this. In this order: a story or a flow that was begun and not finished (the last one
 * first), the questions that are due (counted as everywhere: `reviewScopeFor`, one group once), the first story or flow not begun yet,
 * else nothing is due. Pure over an open base.
 */

import type { Card } from '../cardBasics';
import { dueAt } from '../knowness';
import { EPISODE_POSITION } from '../layers/layers';
import { positionFor, renamer, type Learner } from '../learn';
import { episodeBindingsOf, isEpisodeFlow } from '../story/storyCore';
import { flowsFor, storiesFor } from '../story/storyMode';
import type { CogitaLibrary } from '../store';
import { dueUnits, fpOf } from '../variants';
import { reviewScopeFor } from '../worldmap/wmReview';
import { reviewable } from '../worldmap/wmState';

interface Told { readonly id: string; readonly name: string; readonly begunAt: number | null; readonly done: boolean }

export type FactsStep =
  | { readonly kind: 'story' | 'flow'; readonly id: string; readonly name: string; readonly begun: boolean }
  | { readonly kind: 'due'; readonly count: number }
  | { readonly kind: 'none' };

/** How many questions are due now (LearnTab, the reviews and the start page count the same way); `among`: only of these (a review plan). */
export function dueNow(lib: CogitaLibrary, cards: readonly Card[], learner: Learner | null, now: number, among: readonly Card[] = cards): number {
  if (learner === null) return 0;
  const rename = renamer(lib.merges());
  const scope = reviewScopeFor(lib, cards, learner);
  return dueUnits(among, (key) => learner.marks(key, fpOf(cards, key), rename), (m) => dueAt(m, learner.spacing), now, (c) => reviewable(c.key, scope)).count;
}

/** The word of the page "Choose something else" leads to in a base of facts: never a list that is empty for this person. */
export const factsElse = (lib: CogitaLibrary, teaching: boolean): 'odcinki' | 'przebiegi' | 'nauka' =>
  (storiesFor(lib, teaching).length > 0 ? 'odcinki' : flowsFor(lib, teaching).length > 0 ? 'przebiegi' : 'nauka');

export function factsStepOf(lib: CogitaLibrary, cards: readonly Card[], learner: Learner | null, now: number, teaching: boolean): FactsStep {
  const positions = learner?.progress.positions;
  const told = (id: string, name: string, flow: { readonly id: string; readonly ref?: string }): Told => {
    const p = positionFor(positions, flow);
    return { id, name, begunAt: p === undefined ? null : p.at, done: p?.done === true };
  };
  const stories = storiesFor(lib, teaching).map((e) => told(e.id, e.name, { id: EPISODE_POSITION(e.id) }));
  const bound = episodeBindingsOf(lib);
  const flows = flowsFor(lib, teaching).filter((d) => !isEpisodeFlow(bound, d.id))
    .map((d) => told(d.id, String(d.data.name ?? ''), { id: d.id, ...(typeof d.data._ref === 'string' && d.data._ref !== '' ? { ref: d.data._ref } : {}) }));
  const all = [...stories.map((s) => ({ ...s, kind: 'story' as const })), ...flows.map((f) => ({ ...f, kind: 'flow' as const }))];
  const begun = all.filter((x) => x.begunAt !== null && !x.done).sort((a, b) => b.begunAt! - a.begunAt!)[0];
  if (begun !== undefined) return { kind: begun.kind, id: begun.id, name: begun.name, begun: true };
  const due = dueNow(lib, cards, learner, now);
  if (due > 0) return { kind: 'due', count: due };
  const fresh = all.find((x) => x.begunAt === null);
  return fresh === undefined ? { kind: 'none' } : { kind: fresh.kind, id: fresh.id, name: fresh.name, begun: false };
}
