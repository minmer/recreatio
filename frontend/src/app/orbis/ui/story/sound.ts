/** ORBIS — WHAT IS HEARD AT A STEP of a story. Pure: the rules of the player, apart from the browser (`useStorySound.tsx`). */

import { spansWithin, type SyncSpan } from '../../../cogita/story/sync';
import type { StoryFile, StoryMedia, StoryStep } from '../../content/content';
import { go, soon, stepOf, type StoryFacts, type Walk } from '../../content/story';

export interface Clip { readonly medium: StoryMedia; readonly from: number; readonly to: number | null }
type Medium = (name: string | null | undefined) => StoryMedia | undefined;

/** The voice of a step; `null`: none, or its file has not come yet. */
export function clipOf(step: StoryStep | undefined, medium: Medium): Clip | null {
  const voice = medium(step?.audio);
  return voice === undefined ? null : { medium: voice, from: step!.piece?.[0] ?? 0, to: step!.piece?.[1] ?? null };
}
/** The words with their times, counted from the beginning of what is played. */
export function syncOf(step: StoryStep | undefined): SyncSpan[] {
  const all = step?.sync ?? [], piece = step?.piece;
  return piece === undefined ? [...all] : spansWithin(all, piece[0], piece[1]).map((s) => ({ t: [Math.max(0, s.t[0] - piece[0]), Math.max(0, s.t[1] - piece[0])], text: s.text }));
}
/** A question and a choice wait for the learner, and so does a good place to stop. */
export const waits = (step: StoryStep): boolean => step.type === 'question' || step.type === 'choice' || step.rest !== undefined;
/** What comes for sure after this step; `null`: the learner decides, or it is the end. */
export function surely(file: StoryFile, walk: Walk, facts: StoryFacts): StoryStep | null {
  const step = stepOf(file, walk.at);
  return step === undefined || step.type === 'question' || step.type === 'choice' ? null : stepOf(file, go(file, walk, 'next', facts).at) ?? null;
}
/** The clips to load ahead: that of the sure next step ready to play; where the learner decides, all that may follow, only opened. */
export function ahead(file: StoryFile, walk: Walk, facts: StoryFacts, medium: Medium): { readonly clip: Clip; readonly ready: boolean }[] {
  if (stepOf(file, walk.at) === undefined) return [];
  const sure = surely(file, walk, facts), out: { clip: Clip; ready: boolean }[] = [];
  for (const step of sure !== null ? [sure] : soon(file, walk.at!).map((name) => stepOf(file, name))) {
    const clip = clipOf(step, medium);
    if (clip !== null && !out.some((o) => o.clip.medium.file === clip.medium.file)) out.push({ clip, ready: sure !== null });
  }
  return out.slice(0, 8);
}
/** Which exit an answer takes. */
export const exitOf = (right: number): 'right' | 'wrong' | 'partial' => (right >= 0.9 ? 'right' : right > 0 ? 'partial' : 'wrong');
/** The step one saw before this one, to be looked at again. `null`: there is none, or it was a question, which is answered once. */
export function stepBack(file: StoryFile, walk: Walk): number | null {
  for (let i = walk.way.length - 1; i >= 0; i -= 1) {
    const type = stepOf(file, walk.way[i]![0])?.type;
    if (type === 'question') return null;
    if (type === 'show' || type === 'line' || type === 'choice') return i;
  }
  return null;
}
