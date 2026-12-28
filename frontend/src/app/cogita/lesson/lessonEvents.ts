/**
 * 2026-12-26 — WHAT STANDS IN THE STREAM OF A LESSON (taken out of `LessonHost.tsx` unchanged, so that the engine, the desk and the
 * computer's layout read the same): the shapes of the events and what holds now (`lessonNow`).
 */

import { givenText } from '../CardFace';
import type { Card } from '../cardBasics';
import type { PublicEntity } from '../publish';
import { bodies, lastOf, type Opened } from '../sessionEvents';
import type { LessonOption, LessonStep, StepScene } from './lessonStep';
import { readLessonConfig, type Bar, type LessonConfig, type PickedBy, type Vote } from './lessonTally';
import { optionOfLetter } from './letters';

/* -- Die Ereignisse einer Stunde (dieselben Arten wie im Quiz, wo es geht: `question`, `answer`, `reveal`) --------------- */

export interface LessonQuestionEvent {
  readonly index: number;
  readonly total: number;
  readonly card: Card;
  readonly startedAt: number;
  /** 2026-12-21 — wann die Uhr schliesst (Dienstzeit, ms) und wie lang sie war. */
  readonly deadline: number | null;
  readonly seconds?: number;
  readonly round: number;
  readonly step: string;
  readonly lesson: true;
  /** 2026-11-22 (I3) — eine Vorhersage: abgestimmt und verteilt, aber für niemanden im Fortschritt. */
  readonly predict?: true;
  /** 2026-12-26 — in welcher Folge die Möglichkeiten auf der Leinwand stehen (`letters.ts`). */
  readonly order?: readonly number[];
}

export interface LessonPollEvent {
  readonly index: number;
  readonly round: number;
  readonly step: string;
  readonly kind: 'choice' | 'chapters';
  readonly title: string | null;
  readonly options: readonly LessonOption[];
  /** 2026-12-28 — the author's own line over the options of a choice (`flow.ts` `choiceAsk`); `false`: none. */
  readonly ask?: string | false;
  readonly deadline?: number;
  readonly seconds?: number;
}

/** 2026-12-21 — womit die Geschichte weitergeht und warum (die meisten Stimmen, das Los). */
export interface PickedEvent { readonly label: string; readonly by: PickedBy }

export interface LessonStepEvent {
  readonly at: number;
  readonly flow: string;
  readonly step: string;
  readonly kind: LessonStep['kind'];
  readonly title: string | null;
  readonly entity: PublicEntity | null;
  readonly scene?: StepScene;
  /** 2026-12-26 — the lesson began again with this step: what was done before counts as still to come. */
  readonly again?: true;
}

/** Was die Klasse von einer Verteilung sieht: die Balken ohne Namen. */
export interface TallyLite {
  readonly votes: number;
  readonly correct: number;
  readonly bars: readonly Bar[];
  readonly tags: readonly { readonly tag: string; readonly count: number }[];
  /** 2026-11-22 (Homer-Einheit) — Lektüre (lines, span): wie oft jede Zeile gewählt wurde (Index 0 = Zeile 1), nie wer. */
  readonly heat?: readonly number[];
}

export interface LessonRevealEvent {
  readonly index: number;
  readonly card: Card;
  readonly answered: number;
  readonly correct: number;
  readonly scores: readonly never[];
  readonly teams: readonly never[];
  readonly round: number;
  readonly tally?: TallyLite;
  readonly picked?: PickedEvent;
}

export interface PollEndEvent {
  readonly index: number;
  readonly winner: number | null;
  readonly order: readonly number[];
  readonly counts?: readonly number[];
  readonly votes: number;
  readonly by?: PickedBy;
}

export interface TallyEvent {
  readonly index: number;
  readonly votes: number;
  readonly counts: readonly number[];
  /** 2026-11-22 (Homer-Einheit) — Lektüre: die Wärmekarte je Zeile, live. */
  readonly heat?: readonly number[];
}

/** `letter`: given by a device that sees only the letters of the big screen (`letters.ts`). */
interface AnswerEvent { readonly participant: string; readonly index: number; readonly given: unknown; readonly at: number; readonly letter?: true }

export type Send = (kind: string, body: unknown, plain?: { readonly kind: string; readonly body: unknown }) => Promise<void>;

/* -- Was gerade dran ist, aus den Ereignissen ------------------------------------------------------------------------ */

export interface LessonNow {
  readonly config: LessonConfig | null;
  readonly step: LessonStepEvent | null;
  /** Die laufende (oder zuletzt geschlossene) Abstimmung — die mit dem grössten Index. */
  readonly vote: { readonly kind: 'question'; readonly q: LessonQuestionEvent; readonly reveal: LessonRevealEvent | null } | { readonly kind: 'poll'; readonly p: LessonPollEvent; readonly end: PollEndEvent | null } | null;
  readonly tally: TallyEvent | null;
  readonly joined: number;
}

export function lessonNow(opened: readonly Opened[]): LessonNow {
  const config = readLessonConfig(lastOf(bodies<unknown>(opened, 'config'))?.body ?? null);
  const step = lastOf(bodies<LessonStepEvent>(opened, 'step'))?.body ?? null;
  const qs = bodies<LessonQuestionEvent>(opened, 'question').map((x) => x.body);
  const ps = bodies<LessonPollEvent>(opened, 'poll').map((x) => x.body);
  const q = lastOf(qs);
  const p = lastOf(ps);
  const reveals = bodies<LessonRevealEvent>(opened, 'reveal').map((x) => x.body);
  const ends = bodies<PollEndEvent>(opened, 'pollend').map((x) => x.body);
  const vote: LessonNow['vote'] = q === undefined && p === undefined ? null
    : p === undefined || (q !== undefined && q.index > p.index) ? { kind: 'question', q: q!, reveal: reveals.find((r) => r.index === q!.index) ?? null }
    : { kind: 'poll', p, end: ends.find((e) => e.index === p.index) ?? null };
  const index = vote === null ? -1 : vote.kind === 'question' ? vote.q.index : vote.p.index;
  const tally = lastOf(bodies<TallyEvent>(opened, 'tally').map((x) => x.body).filter((x) => x.index === index)) ?? null;
  const joined = new Set(bodies<{ participant: string }>(opened, 'join').map((j) => j.body.participant)).size;
  return { config, step, vote, tally, joined };
}

/** 2026-12-26 — is the class being asked right now: a question or a choice of the shown step, not closed yet. */
export function voteOpen({ vote, step }: Pick<LessonNow, 'vote' | 'step'>): boolean {
  if (vote === null || step === null) return false;
  return vote.kind === 'question' ? vote.reveal === null && vote.q.step === step.step : vote.end === null && vote.p.step === step.step;
}

/** The question event of a vote (its card without the answer, the order of its options). */
export const questionOf = (opened: readonly Opened[], index: number): LessonQuestionEvent | undefined =>
  lastOf(bodies<LessonQuestionEvent>(opened, 'question').filter((q) => q.body.index === index))?.body;

/** Die Stimmen einer Abstimmung — a letter already turned into its option. */
export function votesOf(opened: readonly Opened[], index: number): Vote[] {
  const q = questionOf(opened, index);
  return bodies<AnswerEvent>(opened, 'answer').filter((a) => a.body.index === index)
    .map((a) => ({ participant: a.body.participant, given: optionOfLetter(a.body.given, a.body.letter, q?.card, q?.order), at: a.body.at }));
}

export const givenTextSafe = (card: Card, given: unknown): string => { try { return givenText(card, given).slice(0, 400); } catch { return ''; } };
