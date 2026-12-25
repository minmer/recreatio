/**
 * 2026-12-24 (guardians order §4–§6) — A CHALLENGE OF THE GUARDIANS OF KNOWLEDGE. Replaces the attack, the battle, the prediction,
 * the self-rating and the page with the battle's size (AttackRun / RegionPlay / RegionPanel / SelfRating): one tap in the host's box
 * starts it (`challengeBox.ts` says there how much is new).
 * 2026-12-25 (owner: "we aren't fighting with the guardian", "I want to see the answer", "after clicking the Dalej button … the
 * guardian that had asked gets his reaction, and then the next guardian gives his question"; documentation/world-map/ARENA.md).
 * <code>
 *   start      startChallenge → the host shows its arena: the guardians step into it (showMap 'gather', one quiet line)
 *   ask        nextAsk (the model decides who asks and what) → the host lets him step to the centre (`onAsk`; meanwhile the card is
 *              away) → his question in front (QuestionScreen: the back button, who asks and how many of his questions wait, the
 *              ordinary CardFace, no clock); every answer is an ordinary answer, recorded with via = VIA.challenge(run id), its ms
 *   answer     right or wrong: the card shows it (CardFace's own verdict, the right answer and its explanation) and STAYS until
 *              "Dalej"; nothing else changes before that tap (the state after the answer waits: `pending`). Only a guardian who came
 *              over is kept at once (gaveWayWrites → model.keep: the rest of the run cannot undo it)
 *   Dalej      the reaction: right → showMap 'right' (his light goes out; the others' too) → whoever has no lights left comes over to
 *              the learner's side (showMap 'gaveWay') → a finished sub-region: the next one steps in (showMap 'gather'); wrong →
 *              showMap 'wrong' (his strength rises; a guest's question changes nobody here) → then the next one steps forward.
 *              2026-12-25 (owner) — right / wrong carry `spark`: where the answer was given on the screen (the chosen option, else
 *              the verdict) and how right it was; the host's arena lets a dot of that colour fly from there to his life
 *   tries      the learner has as many tries as questions were missing at the start (`ChallengeState.tries`); every wrong answer takes
 *              one; with none left the run ends calmly after the reaction (end 'tries': what was won, the close ones, learn first)
 *   back       2026-12-25 (owner: "this sign should be removed entirely, and instead of that there should be a back button to the
 *              map") — the circle and its pause are gone: "‹ Map" (or Escape) ends the run as a retreat with nothing lost (an answer
 *              on the card is taken on) and the host's map comes back at once (`onClose`, no end page)
 *   pick       2026-12-25 (owner: "a double click on the guardian … should give a question from this guardian") — the host's
 *              `pick` (a double click / tap on a guardian in its arena, or his chip's button): he asks next (preferGuardian).
 *              2026-12-25 (owner: "the question should be the same") — the open question never changes by a pick: he asks after
 *              its answer and "Dalej" (the host marks him meanwhile); the one asking now cannot be picked; during a moment at once
 *   end        all came over: calm, the learner's own time · a retreat from the host or tries spent: what is won, at most
 *              two close lines ("Isaak: only 1 question was missing."), the first button learns exactly what was missing, the time
 *   repeat     2026-12-25 (owner) — a repetition round (target `repeat`): the same screen and flow with only the guardians who have
 *              something due; answers are review answers (VIA.repeat), nothing is kept when one's lights are out (his tower is not
 *              won by it: everything due there is repeated); its own words (`cogitaChallenge.repeat.*`)
 * </code>
 * No visible text in code (`cogitaChallenge.*`); the logic is the model's (`model/challenge.ts`), the picture the host's.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { afterPaint } from '../../../core/afterPaint';
import { useT, type Lang } from '../../../core/i18n';
import { newId } from '../../../core/ids';
import { useCardsAhead } from '../../ahead';
import type { Card } from '../../cardBasics';
import { storedGiven } from '../../CardFace';
import type { Outcome } from '../../check';
import { gradeOf } from '../../knowness';
import type { Learner } from '../../learn';
import type { CogitaLibrary } from '../../store';
import { ownLast, pickVariant } from '../../variants';
import { VIA, type ModelState, type ModelWorld } from '../model';
import {
  answerChallenge, gaveWayWrites, guardianTone, lifeOf, nextAsk, preferGuardian, retreat, skipAsk, startChallenge, triesSpent,
  type AnswerEffect, type ChallengeState, type ChallengeTarget, type ChallengeWorld
} from '../model/challenge';
import { brightOf, fmtTime } from './challengeBox';
import { QuestionScreen, type ScreenWho } from './QuestionScreen';
import './challenge.css';

/** What a run needs of the learner: `Learner` fits. */
export type RunLearner = Pick<Learner, 'record' | 'marks' | 'spacing'>;

/** What the run reads of `useWorldModel` (once it is ready). */
export interface RunModel {
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly keep: (changes: Readonly<Record<string, number>>) => Promise<void>;
}

/** What of the run is showing (the host holds the model still while the questions cover the map: 'run'). */
export type PlayMode = 'panel' | 'run' | 'result';

/** What the host shows for a moment. */
export type MomentKind = 'gather' | 'right' | 'wrong' | 'gaveWay';

export interface MapMoment {
  readonly kind: MomentKind;
  /** The challenge now (the host draws the guardians from it). */
  readonly state: ChallengeState;
  /** The one quiet line (gather: what happens; right: only the names; wrong: his strength rises). */
  readonly line: string;
  /** right / wrong / gaveWay: what the answer did (the light runs from `tower` to each `putOut` tower). */
  readonly effect?: AnswerEffect;
  /** right / wrong: the guardian who asked. */
  readonly tower?: string;
  /** right: 0..1, a quick answer's slightly brighter light. */
  readonly bright?: number;
  /**
   * 2026-12-25 (owner) — right / wrong: where the answer was given (client px: the middle of the chosen option, else of the verdict)
   * and how right it was (0 wrong … 1 right): the spark of that colour flies from there to the asker's life. Absent: no spark.
   */
  readonly spark?: { readonly x: number; readonly y: number; readonly score: number };
}

/** How a moment ended: on (also after a tap that skips), the host closes the run (a retreat), or a chosen guardian asks next. */
export type MomentEnd = 'continue' | 'retreat' | { readonly prefer: string };

export interface ChallengeRunProps {
  readonly world: ChallengeWorld;
  readonly model: RunModel;
  readonly learner: RunLearner;
  /** Group → its cards (`groupCards(cards)`). */
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  /** A tower's or a region's name. */
  readonly nameOf: (id: string) => string;
  readonly target: ChallengeTarget;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  /**
   * The host shows a moment and resolves when it is over or tapped (or with a guardian picked meanwhile). It must keep this component
   * mounted meanwhile. Absent: every moment is over at once.
   */
  readonly showMap?: (moment: MapMoment) => Promise<MomentEnd | void>;
  /**
   * 2026-12-25 — the next guardian steps to the centre to ask (the host's arena); resolves when he stands there (or on a tap). The
   * card is away meanwhile. Absent: he asks at once.
   */
  readonly onAsk?: (tower: string, state: ChallengeState) => Promise<void>;
  /** Every change of the challenge (the host draws the guardians from it) — after an answer only with "Dalej". */
  readonly onState?: (state: ChallengeState) => void;
  /**
   * Learn exactly what was missing (`retreat`): the towers still missing something (the close ones first) and exactly their
   * question groups that were still lit or answered wrongly.
   */
  readonly onLearn: (towers: readonly string[], groups: readonly string[]) => void;
  /** Back to the map (the end page's button, and "‹ Map" / Escape during the questions). */
  readonly onClose: () => void;
  /**
   * 2026-12-25 (owner) — a guardian picked in the host's arena (a double click / tap, or his chip's button) asks next; `n` changes
   * with every pick (the same guardian twice counts twice).
   */
  readonly pick?: { readonly tower: string; readonly n: number };
  readonly onMode?: (mode: PlayMode) => void;
  /** Checks: the run's id and clock. */
  readonly id?: string;
  readonly now?: () => number;
}

type Ask = NonNullable<ReturnType<typeof nextAsk>>;
interface Shown { readonly n: number; readonly ask: Ask; readonly card: Card | null }
interface End {
  readonly how: 'done' | 'retreat' | 'tries';
  readonly won: readonly string[];
  readonly close: readonly { readonly tower: string; readonly missing: number }[];
  readonly learn: readonly string[];
  readonly groups: readonly string[];
  readonly ms: number;
  readonly waiting: number;
}
/** An answer shown on the card, waiting for "Dalej": the state after it, what it did and how right it was (0..1, the spark's colour). */
interface Pending { readonly right: boolean; readonly ask: Ask; readonly next: ChallengeState; readonly effect: AnswerEffect; readonly ms: number; readonly card: Card; readonly score: number }

/** A guardian's colour in this run: his tower as it stood at the start (white: never conquered; a faded one stays red). */
export const toneIn = (cs: ChallengeState, tower: string): number | null => guardianTone(cs.base.towers.get(tower), cs.base.now);

/**
 * Who asks, for the screen: his lives now (held, and taken in this run), his growth, his colour. A guest (a tower of the foundation
 * outside the run asking an easier question) is not one of the run's guardians: he shows his own life as it stands.
 */
function guardianWho(w: ChallengeWorld, cs: ChallengeState, tower: string): ScreenWho & { readonly warm: number } {
  const g = cs.guardians.get(tower);
  const lights = g?.lights.length ?? lifeOf(w, cs.base, tower).length;
  return { kind: 'guardian', id: tower, lights, taken: cs.outs.get(tower) ?? 0, grown: g?.grown ?? 0, tone: toneIn(cs, tower), warm: g?.lights.filter((l) => l.warm).length ?? 0 };
}

/** Where the answer was given on the run's screen (the chosen option, else the verdict, else "Dalej", else the card): client px. */
function answerAt(root: HTMLElement | null): { readonly x: number; readonly y: number } | null {
  if (root === null) return null;
  const el = root.querySelector('.cg-option.is-hit') ?? root.querySelector('.cg-verdict') ?? root.querySelector('[data-card-next]') ?? root.querySelector('.cg-ch-card');
  if (el === null) return null;
  const r = el.getBoundingClientRect();
  return r.width === 0 && r.height === 0 ? null : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** The lights of the current stage's guardians that have not come over. */
const lightsLeft = (cs: ChallengeState): number => [...cs.guardians.values()].reduce((n, g) => n + (g.gaveWay ? 0 : g.lights.length), 0);

export function ChallengeRun(p: ChallengeRunProps) {
  const t = useT();
  const { world, learner, cardsByGroup, nameOf } = p;
  const clock = useRef(p.now ?? Date.now);
  const runId = useMemo(() => p.id ?? newId(), []); // eslint-disable-line react-hooks/exhaustive-deps -- one run, one id
  const csRef = useRef<ChallengeState | null>(null);
  const [cs, setCsNow] = useState<ChallengeState>(() => {
    const s = startChallenge(world, p.model.state, p.target, clock.current(), runId);
    csRef.current = s;
    return s;
  });
  const onStateRef = useRef(p.onState);
  onStateRef.current = p.onState;
  const showRef = useRef(p.showMap);
  showRef.current = p.showMap;
  const askRef = useRef(p.onAsk);
  askRef.current = p.onAsk;
  const onModeRef = useRef(p.onMode);
  onModeRef.current = p.onMode;
  const closeRef = useRef(p.onClose);
  closeRef.current = p.onClose;
  const setCs = (s: ChallengeState): void => { csRef.current = s; setCsNow(s); onStateRef.current?.(s); };
  /** The answer on the card, not yet taken on with "Dalej". */
  const pending = useRef<Pending | null>(null);
  /** The newest state (an answer waiting for "Dalej" included): what a retreat or the end reads. */
  const latest = (): ChallengeState => pending.current?.next ?? csRef.current!;

  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<Shown | null>(null);
  const [answered, setAnsweredNow] = useState<null | 'right' | 'wrong'>(null);
  const answeredRef = useRef<null | 'right' | 'wrong'>(null);
  const setAnswered = (a: null | 'right' | 'wrong'): void => { answeredRef.current = a; setAnsweredNow(a); };
  const [away, setAway] = useState(false);
  /** 2026-12-25 — the answer's reaction (right / wrong) plays: the card stays seen, held (the spark starts on it). */
  const [hold, setHold] = useState(false);
  const busy = useRef(false);
  const [end, setEnd] = useState<End | null>(null);
  const endRef = useRef<End | null>(null);
  const [coming, setComing] = useState<Ask | null>(null);
  const variants = useRef(new Set<string>());
  const alive = useRef(true);
  const started = useRef(false);
  /** The guardian standing at the centre now (the host's arena): the same one asking again does not step again. */
  const atCentre = useRef<string | null>(null);
  /** The question screen (where an answer was given: the spark's start). */
  const runEl = useRef<HTMLDivElement | null>(null);

  const cardFor = (group: string): Card | null => {
    const members = cardsByGroup.get(group) ?? [];
    if (members.length === 0) return null;
    const byKey = new Map(members.map((c) => [c.key, c] as const));
    const key = members.length < 2 ? members[0]!.key
      : pickVariant(members.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint)), () => Math.random(), variants.current) ?? members[0]!.key;
    variants.current.add(key);
    return byKey.get(key) ?? null;
  };

  /* The host shows its moment; the question screen stays mounted but unseen. 2026-12-25 (owner: the spark starts at the answer) — the
     answer's own reaction (right / wrong) keeps the card seen and held: the spark leaves the answer on it; the rest (gather, gave way)
     shows its line where the card stood. */
  const moment = async (m: MapMoment): Promise<MomentEnd | void> => {
    const show = showRef.current;
    if (show === undefined) return undefined;
    busy.current = true;
    if (m.kind === 'right' || m.kind === 'wrong') setHold(true); else setAway(true);
    try { return await show(m); } catch { return undefined; } finally { busy.current = false; if (alive.current && endRef.current === null) { setAway(false); setHold(false); } }
  };

  const finish = (how: End['how'], s: ChallengeState): void => {
    if (endRef.current !== null) return;
    /* An answer still on the card belongs to the end (its guardian's change, the tries). */
    if (pending.current !== null) { const pd = pending.current; pending.current = null; setCs(pd.next); }
    const r = retreat(world, s);
    const e: End = { how, won: r.won, close: how === 'done' ? [] : r.close.slice(0, 2), learn: r.learn, groups: r.groups, ms: s.ms, waiting: how === 'done' ? 0 : lightsLeft(s) };
    endRef.current = e;
    setEnd(e);
    setAway(false);
    onModeRef.current?.('result');
  };

  const goOn = async (s: ChallengeState): Promise<void> => {
    if (endRef.current !== null) return;
    const a = s.done ? null : nextAsk(world, s);
    if (a === null) { finish('done', s); return; }
    const next: Shown = { n: (shownRef.current?.n ?? 0) + 1, ask: a, card: cardFor(a.group) };
    /* He steps to the centre (the host's arena) before his question comes; the card is away meanwhile. */
    const step = askRef.current;
    if (step !== undefined && atCentre.current !== a.tower) {
      busy.current = true;
      setAway(true);
      try { await step(a.tower, s); } catch { /* he asks anyway */ } finally { busy.current = false; }
      if (!alive.current || endRef.current !== null) return;
    }
    atCentre.current = a.tower;
    shownRef.current = next;
    setShown(next);
    setAnswered(null);
    setComing(null);
    setAway(false);
  };

  /** A chosen guardian asks next; a retreat ends the run. True: the run goes on. */
  const took = (e: MomentEnd | void): boolean => {
    if (e === 'retreat') { finish('retreat', latest()); return false; }
    if (typeof e === 'object' && e !== null && typeof e.prefer === 'string') {
      const pd = pending.current;
      if (pd !== null) pending.current = { ...pd, next: preferGuardian(pd.next, e.prefer) };
      else setCs(preferGuardian(csRef.current!, e.prefer));
    }
    return true;
  };

  const repeat = p.target.kind === 'repeat';
  const gatherLine = (s: ChallengeState): string => {
    if (repeat) return t('cogitaChallenge.repeat.gather');
    if (s.stage > 0) return t('cogitaChallenge.gather.next', { name: nameOf(s.gathering.key) });
    if (p.target.kind === 'tower') return t('cogitaChallenge.gather.tower', { name: nameOf(p.target.tower) });
    if (p.target.kind === 'foundation') return t('cogitaChallenge.gather.foundation', { name: nameOf(p.target.tower) });
    return t('cogitaChallenge.gather.region');
  };

  /* The start: they step into the arena, then the first question. Once (StrictMode mounts twice). */
  useEffect(() => {
    alive.current = true;
    onModeRef.current?.('run');
    if (!started.current) {
      started.current = true;
      onStateRef.current?.(csRef.current!);
      void (async () => {
        const s = csRef.current!;
        if (!s.done && nextAsk(world, s) !== null && took(await moment({ kind: 'gather', state: s, line: gatherLine(s) }))) await goOn(csRef.current!);
        else if (endRef.current === null) await goOn(csRef.current!);
      })();
    }
    return () => { alive.current = false; onModeRef.current?.('panel'); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the run starts once

  /** After "Dalej": the reaction (from `at`, where the answer was given: the spark), then the next question (or the end). */
  const after = async (pd: Pending, at: { readonly x: number; readonly y: number } | null): Promise<void> => {
    const { right, ask, next, effect, ms, card } = pd;
    const spark = at === null ? {} : { spark: { x: at.x, y: at.y, score: pd.score } };
    if (right) {
      const names = [...new Set([ask.tower, ...effect.putOut.map((x) => x.tower)])].map(nameOf);
      if (!took(await moment({ kind: 'right', state: next, effect, tower: ask.tower, line: names.join(' · '), bright: brightOf(ms, card.time), ...spark }))) return;
      if (effect.gaveWay.length > 0) {
        /* The guardians who came over: the asker steps back among them, so the next one steps forward. */
        if (effect.gaveWay.includes(ask.tower)) atCentre.current = null;
        const line = t(repeat ? 'cogitaChallenge.repeat.done' : 'cogitaChallenge.moment.gaveWay', { count: effect.gaveWay.length, names: effect.gaveWay.map(nameOf).join(' · ') });
        if (!took(await moment({ kind: 'gaveWay', state: csRef.current!, effect, line }))) return;
      }
      const s = csRef.current!;
      if (effect.stageDone && !s.done && nextAsk(world, s) !== null) {
        /* The next sub-region's guardians step into a new arena: nobody stands at its centre yet. */
        atCentre.current = null;
        if (!took(await moment({ kind: 'gather', state: s, line: gatherLine(s) }))) return;
      }
      await goOn(csRef.current!);
      return;
    }
    /* A guest's question (nobody of the run holds it) changes nobody here: no moment. */
    const who = effect.grew;
    if (who !== null) {
      const count = next.guardians.get(who)?.lights.length ?? 0;
      if (!took(await moment({ kind: 'wrong', state: next, effect, tower: who, line: t('cogitaChallenge.moment.wrong', { name: nameOf(who), count }), ...(who === ask.tower ? spark : {}) }))) return;
    }
    const s = csRef.current!;
    if (triesSpent(s)) { finish('tries', s); return; }
    await goOn(s);
  };

  const onAnswered = (o: Outcome, given: unknown, ms: number): void => {
    const q = shownRef.current;
    const s0 = csRef.current;
    if (q === null || s0 === null || q.card === null || answeredRef.current !== null || endRef.current !== null) return;
    const card = q.card;
    const right = gradeOf(o.correctness) === 'correct';
    setAnswered(right ? 'right' : 'wrong');
    learner.record(card, o.correctness, { via: repeat ? VIA.repeat(s0.id) : VIA.challenge(s0.id), ms, given: storedGiven(card, given), ...(o.hints === undefined ? {} : { hints: o.hints }) });
    const now = clock.current();
    const { state: next, effect } = answerChallenge(world, s0, { tower: q.ask.tower, group: q.ask.group }, right, ms, now);
    /* A guardian who came over cannot go back: his tower is kept at once (the rest of the run cannot undo it). The picture waits. */
    if (effect.gaveWay.length > 0 && !repeat) void p.model.keep(gaveWayWrites(next, effect.gaveWay, now));
    pending.current = { right, ask: q.ask, next, effect, ms, card, score: Math.max(0, Math.min(1, Number.isFinite(o.correctness) ? o.correctness : right ? 1 : 0)) };
    setComing(next.done ? null : nextAsk(world, next));
  };

  /** "Dalej": the answer is taken on; the reaction plays. */
  const onDalej = (): void => {
    if (busy.current || endRef.current !== null) return;
    const pd = pending.current;
    if (pd === null) { void goOn(csRef.current!); return; }
    /* Where the answer was given, measured while the card still stands (the spark's start). */
    const at = answerAt(runEl.current);
    pending.current = null;
    setCs(pd.next);
    void after(pd, at);
  };

  /**
   * "‹ Map" (and Escape): the run ends as a retreat, nothing lost — an answer on the card is taken on (its guardian's change, the
   * tries; it was recorded when given, a guardian who came over is kept at once) — and the map comes back at once (no end page).
   * An answer just given reaches the run only after its verdict is painted (CardFace `afterPaint`): leaving waits for that picture
   * (at most 250 ms), so the answer is recorded and taken on, never dropped.
   */
  const leaving = useRef(false);
  const leave = (): void => {
    if (leaving.current) return;
    leaving.current = true;
    afterPaint(() => {
      if (!alive.current) return;
      if (endRef.current === null) {
        const pd = pending.current;
        if (pd !== null) { pending.current = null; setCs(pd.next); }
        const s = csRef.current!;
        const r = retreat(world, s);
        endRef.current = { how: 'retreat', won: r.won, close: r.close.slice(0, 2), learn: r.learn, groups: r.groups, ms: s.ms, waiting: lightsLeft(s) };
      }
      closeRef.current();
    });
  };

  /* 2026-12-25 (owner: "after double-clicking of a guardian, the question should be the same, so that there's not the possibility to
     change the question by double-clicking the guardian") — a guardian picked in the host's arena only decides who asks NEXT: the
     open question (its card, its variant, its order of options) never changes; he asks after its answer and "Dalej" (the preference
     waits in the state, or in the answer's state when one is on the card). A pick of the one who asks now does nothing. During a
     moment the host ends it with { prefer } instead (he steps forward at once). An answer just given reaches the run after its verdict
     is painted (CardFace `afterPaint`): the pick is decided after that picture too, so it lands in the answer's state. */
  const pickN = useRef(p.pick?.n ?? 0);
  useEffect(() => {
    const pk = p.pick;
    if (pk === undefined || pk.n === pickN.current) return;
    pickN.current = pk.n;
    afterPaint(() => {
      if (!alive.current || endRef.current !== null || leaving.current) return;
      if (!busy.current && shownRef.current?.ask.tower === pk.tower) return;
      took({ prefer: pk.tower });
      const pd = pending.current;
      if (pd !== null) setComing(pd.next.done ? null : nextAsk(world, pd.next));
    });
  }, [p.pick?.n]); // eslint-disable-line react-hooks/exhaustive-deps -- every pick once

  /* What the next question needs loads while this one is read. */
  useCardsAhead(() => (coming === null ? [] : (cardsByGroup.get(coming.group) ?? []).slice(0, 4)), coming === null ? null : `${coming.tower}:${coming.group}`);

  /* Escape = the back button (a moment showing takes it first: it skips). */
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || endRef.current !== null || busy.current) return;
      ev.preventDefault();
      leave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* The end page takes the focus (keyboard and screen reader land on it). */
  const endHead = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { if (end !== null) endHead.current?.focus(); }, [end]);

  if (end !== null) {
    const single = p.target.kind === 'tower';
    const title = end.how === 'retreat' ? t('cogitaChallenge.end.retreatTitle') : end.how === 'tries' ? t('cogitaChallenge.end.triesTitle')
      : repeat ? t('cogitaChallenge.repeat.doneTitle')
        : single ? t('cogitaChallenge.moment.gaveWay', { count: 1, names: nameOf(p.target.kind === 'tower' ? p.target.tower : '') }) : t('cogitaChallenge.end.doneTitle');
    const open = end.how !== 'done';
    const learnFirst = open && end.learn.length > 0;
    return (
      <section className="cg-ch-panel" data-ch-end={end.how} data-ch-repeat={repeat ? '' : undefined} aria-labelledby={`cg-ch-end-${runId}`}>
        <h2 className="cg-ch-title" id={`cg-ch-end-${runId}`} tabIndex={-1} ref={endHead}>{title}</h2>
        {end.how === 'tries' && <p className="cg-ch-note" data-ch-tries-end="">{t('cogitaChallenge.end.triesSays')}</p>}
        {open && (end.won.length > 0
          ? <p className="cg-ch-note" data-ch-won={end.won.length}>{t(repeat ? 'cogitaChallenge.repeat.won' : 'cogitaChallenge.end.won', { count: end.won.length, names: end.won.map(nameOf).join(' · ') })}</p>
          : <p className="cg-ch-note" data-ch-won="0">{t(repeat ? 'cogitaChallenge.repeat.wonNone' : 'cogitaChallenge.end.wonNone')}</p>)}
        {end.close.length > 0 && (
          <ul className="cg-ch-close" data-ch-close-lines={end.close.length}>
            {end.close.map((c) => <li key={c.tower} data-ch-close={c.tower}>{t('cogitaChallenge.end.close', { name: nameOf(c.tower), count: c.missing })}</li>)}
          </ul>
        )}
        {open && end.waiting > 0 && <p className="cg-ch-note">{t('cogitaChallenge.end.waits')}</p>}
        <p className="cg-ch-time" data-ch-time={end.ms}>{t('cogitaChallenge.end.time', { time: fmtTime(t, end.ms) })}</p>
        <div className="cg-ch-buttons">
          {learnFirst && <button type="button" className="wk-btn" data-ch="learn" onClick={() => p.onLearn(end.learn, end.groups)}>{t('cogitaChallenge.end.learn')}</button>}
          <button type="button" className={learnFirst ? 'wk-btn wk-btn-line' : 'wk-btn'} data-ch="map" onClick={p.onClose}>{t('cogitaChallenge.end.map')}</button>
        </div>
      </section>
    );
  }

  if (shown === null) return <div className="cg-ch-screen is-away" data-ch-run="gather" aria-hidden="true" />;

  const name = nameOf(shown.ask.tower);
  const { warm, ...figure } = guardianWho(world, cs, shown.ask.tower);
  const count = figure.lights ?? 0;
  const whoLine = [t('cogitaChallenge.ask.left', { count }), warm > 0 ? t('cogitaArena.chip.strength', { count: warm }) : ''].filter((x) => x !== '').join(' · ');
  return (
    <div className="cg-ch-run" ref={runEl} data-ch-run="ask" data-ch-answered={answered ?? undefined}>
      <QuestionScreen figure={figure} ask={`${runId}:${shown.n}`} card={shown.card} away={away} hold={hold}
        back={{ word: t('cogitaChallenge.ask.back'), label: t('cogitaChallenge.ask.backLabel') }} onBack={leave}
        status={t('cogitaChallenge.ask.status', { name, count })}
        who={{ title: t('cogitaChallenge.ask.who', { name }), line: whoLine }}
        stats={shown.card === null ? null : { marks: () => learner.marks(shown.card!.key, shown.card!.fingerprint), ...(learner.spacing === undefined ? {} : { spacing: learner.spacing }) }}
        {...(p.lib === undefined ? {} : { lib: p.lib })} {...(p.lang === undefined ? {} : { lang: p.lang })}
        onAnswered={onAnswered}
        onNext={onDalej} nextLabel={t('cogitaChallenge.ask.next')}
        noCard={(
          <div className="cg-ch-panel" data-ch-nocard="">
            <p className="cg-ch-note">{t('cogitaChallenge.ask.noCard')}</p>
            <div className="cg-ch-buttons">
              <button type="button" className="wk-btn" data-ch="skip" onClick={() => { const a = shownRef.current?.ask; if (a !== undefined) { const n = skipAsk(world, csRef.current!, a); setCs(n); void goOn(n); } }}>{t('cogitaChallenge.ask.skip')}</button>
              <button type="button" className="wk-btn wk-btn-line" data-ch="retreat" onClick={() => finish('retreat', latest())}>{t('cogitaChallenge.pause.retreat')}</button>
            </div>
          </div>
        )} />
    </div>
  );
}

/**
 * The quiet line the host shows during a moment (a tap on it, Enter, Space or Escape skips). The host places it and resolves the
 * moment with `onEnd` (also on a tap on its arena, on its own timer, on a picked guardian). `quiet` (2026-12-25: the answer's own
 * reaction, the card stays seen): the host shows it to screen readers only, so its button leaves the tab order (the keys still skip).
 */
export function ChallengeMoment({ moment, onEnd, quiet = false }: { readonly moment: MapMoment; readonly onEnd: (e: MomentEnd) => void; readonly quiet?: boolean }) {
  const t = useT();
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.defaultPrevented) return;
      if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onEnd('continue'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEnd]);
  return (
    <div className="cg-ch-moment" data-ch-moment={moment.kind}>
      <button type="button" className="cg-ch-moment-skip" aria-label={`${moment.line}. ${t('cogitaChallenge.moment.skip')}`} onClick={() => onEnd('continue')} tabIndex={quiet ? -1 : undefined}>
        <span className="cg-ch-moment-line" role="status">{moment.line}</span>
      </button>
    </div>
  );
}
