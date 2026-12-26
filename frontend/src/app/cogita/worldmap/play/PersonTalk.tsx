/**
 * 2026-12-24 (guardians order §7) — A TALK WITH A PERSON WHO HAS A LOCK. Before the story, he asks only what it really needs and only
 * what is not known yet (the host gives `asks` = `personAsks(...)`); the host's box above him said his sentence (`challengeBox.ts`
 * `personBox`) and "2 Fragen beantworten" opened this.
 * <code>
 *   ask      the same question screen as a challenge (QuestionScreen): "‹ Map", his name and how many questions still wait;
 *            every answer is an ordinary answer (via `VIA.talk(episode, talk)`, source `helper`: it counts where it always does)
 *   right    this question is done, and every question it covers (`covers`: the rest may be unnecessary)
 *   wrong    no consequence: the right answer under the card, one line ("we will come back to this one"), "Weiter"; it is asked
 *            again later (at the end of the queue)
 *   back     2026-12-25 (owner: "instead of that there should be a back button to the map") — "‹ Map" (or Escape) is "Später":
 *            leaving keeps what was answered (the answers are stored as they are given); the circle and its pause are gone
 *   end      the lock turns into a speech bubble, he says a friendly sentence (`welcome`, else a general one), "Zuhören" (`onDone`)
 *            2026-12-26: his story still needs something of another world (`elsewhere`) → he keeps his lock and names it, with the way there
 * </code>
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT, type Lang } from '../../../core/i18n';
import type { Card } from '../../cardBasics';
import { storedGiven } from '../../CardFace';
import type { Outcome } from '../../check';
import { gradeOf } from '../../knowness';
import type { CogitaLibrary } from '../../store';
import { ownLast, pickVariant } from '../../variants';
import { newId } from '../../../core/ids';
import { VIA } from '../model';
import type { RunLearner } from './ChallengeRun';
import { FigureCircle, QuestionScreen, type CircleFigure } from './QuestionScreen';
import './challenge.css';

export interface PersonTalkProps {
  /** The episode (his story): the colour seed and the answers' `via`. */
  readonly id: string;
  /** His name (the story's person). */
  readonly name: string;
  /** The question groups he still asks (`personAsks`), in order. Empty: one can talk to him at once. */
  readonly asks: readonly string[];
  /** The challenge world's covers (`ChallengeWorld.covers`): a right answer also takes out what it covers. */
  readonly covers?: ReadonlyMap<string, readonly string[]>;
  /** The episode's own `welcome`; absent or empty: the general sentence. */
  readonly welcome?: string | null;
  /** The story's colour (people who tell stories are clearly different from the guardians). */
  readonly colour?: string;
  /** The answers' `via` (default `VIA.talk(id, talk)`: ordinary answers, source `helper`). */
  readonly via?: string;
  readonly learner: RunLearner;
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  /** "Zuhören": the host starts his story. */
  readonly onDone: () => void;
  /** Leave (what was answered stays). */
  readonly onClose: () => void;
  /** 2026-12-26 — what his story still needs in another world, with the way there (`OuterNeeds.tsx`); absent: nothing. He never asks it. */
  readonly elsewhere?: ReactNode;
  /** Every answer (the host may draw the lock / bubble anew). */
  readonly onAnswer?: (group: string, right: boolean) => void;
}

interface Shown { readonly n: number; readonly group: string; readonly card: Card | null }

/** After a right answer the verdict stays this long before the next question comes by itself. */
export const RIGHT_PAUSE_MS = 1200;

export function PersonTalk(p: PersonTalkProps) {
  const t = useT();
  const { learner, cardsByGroup } = p;
  const talkId = useMemo(() => newId(), []);
  const via = p.via ?? VIA.talk(p.id, talkId);
  const all = useMemo(() => [...new Set(p.asks)], []); // eslint-disable-line react-hooks/exhaustive-deps -- what he asks is fixed when the talk opens
  const queue = useRef<string[]>([...all]);
  const variants = useRef(new Set<string>());
  const cardFor = (group: string): Card | null => {
    const members = cardsByGroup.get(group) ?? [];
    if (members.length === 0) return null;
    const byKey = new Map(members.map((c) => [c.key, c] as const));
    const key = members.length < 2 ? members[0]!.key
      : pickVariant(members.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint)), () => Math.random(), variants.current) ?? members[0]!.key;
    variants.current.add(key);
    return byKey.get(key) ?? null;
  };
  /* A group without a card cannot be asked: it is left out (the story then waits for nothing he cannot ask). */
  const nextShown = (n: number): Shown | null => {
    while (queue.current.length > 0) {
      const group = queue.current[0]!;
      const card = cardFor(group);
      if (card !== null) return { n, group, card };
      queue.current.shift();
    }
    return null;
  };
  const [shown, setShown] = useState<Shown | null>(() => nextShown(1));
  const [answered, setAnswered] = useState<null | 'right' | 'wrong'>(null);
  const [left, setLeft] = useState(queue.current.length);

  const goOn = (): void => {
    setAnswered(null);
    setShown(nextShown((shown?.n ?? 0) + 1));
    setLeft(queue.current.length);
  };

  const onAnswered = (o: Outcome, given: unknown, ms: number): void => {
    if (shown === null || shown.card === null || answered !== null) return;
    const right = gradeOf(o.correctness) === 'correct';
    learner.record(shown.card, o.correctness, { via, ms, given: storedGiven(shown.card, given), ...(o.hints === undefined ? {} : { hints: o.hints }) });
    /* Right: this question is done, and every one it covers. Not right: no consequence — asked again later. */
    const [head, ...rest] = queue.current;
    const covered = new Set(right ? (p.covers?.get(head!) ?? []) : []);
    queue.current = right ? rest.filter((g) => !covered.has(g)) : rest.length === 0 ? [head!] : [...rest, head!];
    setLeft(queue.current.length);
    setAnswered(right ? 'right' : 'wrong');
    p.onAnswer?.(shown.group, right);
  };

  /* A right answer: the verdict stays a moment, then the next question by itself (or at once on "Weiter"). */
  useEffect(() => {
    if (answered !== 'right') return undefined;
    const id = window.setTimeout(goOn, RIGHT_PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [answered]); // eslint-disable-line react-hooks/exhaustive-deps -- once per answer

  /* Escape = the back button ("Später"). */
  const closeRef = useRef(p.onClose);
  closeRef.current = p.onClose;
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || shown === null) return;
      ev.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown]);

  const endHead = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { if (shown === null) endHead.current?.focus(); }, [shown]);

  const base: Pick<CircleFigure, 'kind' | 'id' | 'name' | 'colour'> = { kind: 'person', id: p.id, name: p.name, ...(p.colour === undefined ? {} : { colour: p.colour }) };

  if (shown === null) {
    const welcome = typeof p.welcome === 'string' && p.welcome.trim() !== '' ? p.welcome.trim() : t('cogitaChallenge.person.welcome');
    if (p.elsewhere != null) {
      return (
        <section className="cg-ch-panel" data-ch-talk-end="" data-ch-elsewhere="" aria-labelledby={`cg-ch-talk-${p.id}`}>
          <div className="cg-ch-panel-head">
            <FigureCircle figure={{ ...base, talk: 'lock' }} />
            <h2 className="cg-ch-title" id={`cg-ch-talk-${p.id}`} tabIndex={-1} ref={endHead}>{p.name}</h2>
          </div>
          <p className="cg-ch-say">{t('cogitaWorlds.needs.person')}</p>
          {p.elsewhere}
          <div className="cg-ch-buttons">
            <button type="button" className="wk-btn wk-btn-line" data-ch="later" onClick={p.onClose}>{t('cogitaChallenge.person.later')}</button>
          </div>
        </section>
      );
    }
    return (
      <section className="cg-ch-panel" data-ch-talk-end="" aria-labelledby={`cg-ch-talk-${p.id}`}>
        <div className="cg-ch-panel-head">
          <FigureCircle figure={{ ...base, talk: 'bubble' }} />
          <h2 className="cg-ch-title" id={`cg-ch-talk-${p.id}`} tabIndex={-1} ref={endHead}>{p.name}</h2>
        </div>
        <p className="cg-ch-say" data-ch-welcome="">{welcome}</p>
        <p className="cg-sr" role="status">{t('cogitaChallenge.person.ready', { name: p.name })}</p>
        <div className="cg-ch-buttons">
          <button type="button" className="wk-btn" data-ch="listen" onClick={p.onDone}>{t('cogitaChallenge.person.listen')}</button>
          <button type="button" className="wk-btn wk-btn-line" data-ch="later" onClick={p.onClose}>{t('cogitaChallenge.person.later')}</button>
        </div>
      </section>
    );
  }

  return (
    <div className="cg-ch-run" data-ch-run="talk">
      <QuestionScreen figure={{ kind: 'person', id: p.id, lights: left, taken: all.length - left }} ask={`${p.id}:${shown.n}`} card={shown.card}
        back={{ word: t('cogitaChallenge.ask.back'), label: t('cogitaChallenge.person.backLabel') }} onBack={p.onClose}
        status={t('cogitaChallenge.person.status', { name: p.name, count: left })}
        who={{ title: p.name, line: t('cogitaChallenge.ask.left', { count: left }) }}
        stats={shown.card === null ? null : { marks: () => learner.marks(shown.card!.key, shown.card!.fingerprint), ...(learner.spacing === undefined ? {} : { spacing: learner.spacing }) }}
        {...(p.lib === undefined ? {} : { lib: p.lib })} {...(p.lang === undefined ? {} : { lang: p.lang })}
        onAnswered={onAnswered}
        {...(answered === null ? {} : { onNext: goOn, nextLabel: t('cogitaChallenge.person.continue'), ...(answered === 'wrong' ? { line: t('cogitaChallenge.person.again') } : {}) })} />
    </div>
  );
}
