/**
 * 2026-12-26 (documentation/COGITA-ORDER.md E) — IS THE LESSON READY? Pure: the facts are gathered in `prepFacts.ts`, here stands what they
 * mean and how much it weighs. Nothing here ever stops a teacher from starting.
 *
 * <code>
 *   must     something will be missing in class   no steps, nobody chosen, a question or slide without its entry
 *   should   better before the lesson             a picture or sound without its file, a long slide, an empty class, a class that sees no world
 *   info     good to know                         what the stories build on, steps without notes (only when others have some)
 * </code>
 */

import type { DeskKind } from '../desk/deskModel';

export interface ReadyStep {
  readonly key: string;
  readonly name: string;
  readonly kind: DeskKind;
  /** What it shows or asks is there (a step that shows nothing: true). */
  readonly entry: boolean;
  /** Its picture and sound have a file. */
  readonly media: boolean;
  /** Letters on the big screen. */
  readonly chars: number;
  readonly noted: boolean;
  readonly left: boolean;
}

export interface ReadyFacts {
  readonly steps: readonly ReadyStep[];
  /** Stories of the lesson that have no steps. */
  readonly empty: readonly string[];
  /** For whom; `null`: not chosen. `own`: with a code, without a class. `pupils`: `null` — not known (yet). `world`: the class sees something of the world. */
  readonly klass: { readonly own: boolean; readonly pupils: number | null; readonly world: boolean } | null;
  /** Towers the stories name as needed before. */
  readonly needs: readonly string[];
}

export type ReadyCode = 'noFlow' | 'question' | 'slide' | 'media' | 'long' | 'whom' | 'nobody' | 'noWorld' | 'needs' | 'noNotes';
export type ReadyWeight = 'must' | 'should' | 'info';
export interface ReadyLine {
  readonly code: ReadyCode;
  readonly weight: ReadyWeight;
  /** The steps it is about. */
  readonly steps?: readonly { readonly key: string; readonly name: string }[];
  /** The names it lists. */
  readonly names?: readonly string[];
}

/** So many letters still stand on one screen (1280×720) in a size one can read from the last row (`../LessonFit.tsx` goes down to 60 %). */
export const LONG_SLIDE = 900;

const ASKS: ReadonlySet<DeskKind> = new Set(['question', 'vote']);

export function lessonReady(facts: ReadyFacts): ReadyLine[] {
  const steps = facts.steps.filter((s) => !s.left);
  const { klass } = facts;
  const about = (code: ReadyCode, weight: ReadyWeight, which: readonly ReadyStep[]): ReadyLine[] =>
    (which.length === 0 ? [] : [{ code, weight, steps: which.map((s) => ({ key: s.key, name: s.name })) }]);
  const when = (yes: boolean, line: ReadyLine): ReadyLine[] => (yes ? [line] : []);
  return [
    ...when(facts.empty.length > 0 || steps.length === 0, { code: 'noFlow', weight: 'must', names: facts.empty }),
    ...when(klass === null, { code: 'whom', weight: 'must' }),
    ...about('question', 'must', steps.filter((s) => !s.entry && ASKS.has(s.kind))),
    ...about('slide', 'must', steps.filter((s) => !s.entry && !ASKS.has(s.kind))),
    ...about('media', 'should', steps.filter((s) => !s.media)),
    ...about('long', 'should', steps.filter((s) => s.kind === 'slide' && s.chars > LONG_SLIDE)),
    ...when(klass !== null && !klass.own && klass.pupils === 0, { code: 'nobody', weight: 'should' }),
    ...when(klass !== null && !klass.own && !klass.world, { code: 'noWorld', weight: 'should' }),
    ...when(facts.needs.length > 0, { code: 'needs', weight: 'info', names: facts.needs }),
    ...about('noNotes', 'info', steps.some((s) => s.noted) ? steps.filter((s) => !s.noted && s.kind !== 'other') : [])
  ];
}
