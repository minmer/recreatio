/**
 * 2026-12-26 — THE PACK AND THE ANSWERS, ON THE SIDE OF THE LOADED WORLD (`CogitaHome.tsx`): what was answered while it loaded is recorded
 * by its learner like any other answer (the right place, the same question asked by other cards, points, the reminder), with the time it
 * was given; and in quiet moments the questions for the next time are chosen and laid on this device.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { useEffect, useSyncExternalStore } from 'react';

import { ahead } from '../../core/ahead';
import { dropText, keepText, keptText } from '../../core/copies';
import { answerEvidence } from '../cards';
import type { Card } from '../cardBasics';
import { storedGiven } from '../CardFace';
import { dueAt } from '../knowness';
import { contentLangOf } from '../lang';
import { renamer, type Holder, type Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { groupMarks } from '../variants';
import { VIA } from '../worldmap/model/evidence';
import { reviewScopeFor } from '../worldmap/wmReview';
import { reviewable } from '../worldmap/wmState';
import { answersName, packName } from './earlyFind';
import { pickEarly, readAnswers, type EarlyAnswer, type EarlyPack } from './earlyPack';

/* -- The answers that wait ------------------------------------------------------------------------------------------------------ */

const waiting = new Map<string, EarlyAnswer[]>();
const read = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const tell = () => { version += 1; for (const one of [...listeners]) one(); };
const listen = (f: () => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** An answer given before the world was here: it waits in this window and, sealed, on this device (the tab may close). */
export function sayEarly(name: string, answer: EarlyAnswer): void {
  const list = [...(waiting.get(name) ?? []), answer];
  waiting.set(name, list);
  void keepText(name, JSON.stringify(list)).catch(() => undefined);
  tell();
}

/** What an earlier visit left behind (its tab closed before the world was here): once per window. */
export async function recallEarly(name: string): Promise<void> {
  if (read.has(name)) return;
  read.add(name);
  const kept = readAnswers(await keptText(name).catch(() => null));
  const have = new Set((waiting.get(name) ?? []).map((a) => a.id));
  const more = kept.filter((a) => !have.has(a.id));
  if (more.length === 0) return;
  waiting.set(name, [...more, ...(waiting.get(name) ?? [])]);
  tell();
}

type Records = Pick<Learner, 'record' | 'together' | 'progress' | 'flush'>;

/** Record them; a question the world no longer has is let go. How many were recorded. */
export function recordEarly(answers: readonly EarlyAnswer[], learner: Records, cards: readonly Card[]): number {
  const by = new Map(cards.map((c) => [c.key, c] as const));
  let n = 0;
  learner.together(() => {
    for (const a of answers) {
      const now = by.get(a.card.key);
      const via = VIA.repeat(`early-${a.id}`);
      /* Two tabs may have read the same kept answers. */
      if (now === undefined || [...learner.progress.answers.values()].some((x) => x.via === via)) continue;
      /* The question as it was asked: changed since, its answer says nothing about the new one. */
      const card = { ...now, fingerprint: a.card.fingerprint };
      const said = answerEvidence({ ...a.card, ...(now.facts === undefined ? {} : { facts: now.facts }) }, a.given, { correctness: a.correctness, ...(a.marks === undefined ? {} : { marks: a.marks }) }, cards);
      const main = learner.record(card, said[0]!.correctness, {
        given: storedGiven(a.card, a.given), ms: a.ms, via, ...(a.hints === undefined ? {} : { hints: a.hints }),
        ...(a.card.params === undefined ? {} : { params: a.card.params }), ...(a.card.seed === undefined ? {} : { seed: a.card.seed })
      }, a.at);
      for (const p of said.slice(1)) {
        if (a.card.group !== undefined && p.card.group === a.card.group) continue;
        learner.record(p.card, p.correctness, { ...(p.given === '' ? {} : { given: p.given }), via, lead: main.answer.id }, a.at);
      }
      n += 1;
    }
  });
  return n;
}

/* -- The pack ------------------------------------------------------------------------------------------------------------------- */

/** So long after the last change (an answer, the world itself) the pack is made again. */
const SETTLE_MS = 5_000;

export function packOf(lib: CogitaLibrary, learner: Learner, cards: readonly Card[], now: number): EarlyPack {
  const rename = renamer(lib.merges());
  const by = new Map(cards.map((c) => [c.key, c] as const));
  const marks = groupMarks(cards, (key) => learner.marks(key, by.get(key)?.fingerprint, rename));
  const scope = reviewScopeFor(lib, cards, learner, now);
  return { v: 1, lang: contentLangOf(lib), items: pickEarly(cards, (c) => marks(c.key), (m) => dueAt(m, learner.spacing), now, (c) => !learner.progress.suspended.has(c.key) && reviewable(c.key, scope)) };
}

export function useEarlyKeep(o: { readonly libraryId: string; readonly lib: CogitaLibrary; readonly learner: Learner | null; readonly cards: readonly Card[] | null; readonly holder: Holder | null }): void {
  const { libraryId, lib, learner, cards, holder } = o;
  const said = useSyncExternalStore(listen, () => version, () => 0);
  const own = holder !== null && holder.kind === 'role' ? holder : null;
  useEffect(() => { if (own !== null) void recallEarly(answersName(libraryId, own)); }, [libraryId, own]);
  useEffect(() => {
    if (own === null || learner === null || cards === null) return;
    const name = answersName(libraryId, own);
    const list = waiting.get(name) ?? [];
    if (list.length === 0) return;
    waiting.delete(name);
    recordEarly(list, learner, cards);
    /* The copy goes only once the answers are sealed for the service or lie in the outbox. */
    void learner.flush().then(() => (waiting.has(name) ? undefined : dropText(name)), () => undefined);
  }, [libraryId, own, learner, cards, said]);
  const answers = learner?.progress.answers;
  useEffect(() => {
    if (own === null || learner === null || cards === null || answers === undefined || answers.size === 0) return undefined;
    const stamp = `${lib.revision}:${answers.size}`;
    let off = () => undefined as void;
    const timer = window.setTimeout(() => {
      off = ahead([{ key: `early-pack:${libraryId}:${stamp}`, kind: 'work', when: 'soon', run: () => keepText(packName(libraryId, own), JSON.stringify(packOf(lib, learner, cards, Date.now()))) }]);
    }, SETTLE_MS);
    return () => { window.clearTimeout(timer); off(); };
  }, [libraryId, own, learner, cards, answers, lib, lib.revision]);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  waiting.clear(); read.clear(); tell();
});
