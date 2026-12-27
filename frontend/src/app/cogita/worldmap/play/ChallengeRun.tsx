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
 *              the verdict) and how right it was; the host's arena lets a dot of that colour fly from there to his life.
 *              2026-12-25 (owner: "the animation with the dot in the arena should be parallel to the appearing of the new card") —
 *              while the run goes on, the next question comes in the same tap: the old card leaves, the new one comes in (M9) while
 *              the spark flies; the moments play behind the card (`behind`), the next one steps to the centre after the reaction;
 *              only the run's end (all came over, no tries left) still waits for the reaction with the card held
 *   tries      the learner has as many tries as questions were missing at the start (`ChallengeState.tries`); every wrong answer takes
 *              one; with none left the run ends calmly after the reaction (end 'tries': what was won, the close ones, learn first)
 *   back       2026-12-25 (owner: "this sign should be removed entirely, and instead of that there should be a back button to the
 *              map") — the circle and its pause are gone: "‹ Map" (or Escape) ends the run as a retreat with nothing lost (an answer
 *              on the card is taken on) and the host's map comes back at once (`onClose`, no end page)
 *   pick       2026-12-25 (owner: "a double click on the guardian … should give a question from this guardian") — the host's
 *              `pick` (a double click / tap on a guardian in its arena, or his chip's button): he asks next (preferGuardian).
 *              2026-12-26 (owner: "double clicking … should give me the possibility to get a question from this specific guardian …
 *              always the same question of this guardian, even if switching to the 1st, the 2nd, the 3rd and returning") — he asks AT
 *              ONCE; the question left open waits at its guardian: everyone keeps his question (`kept`: the same card, the same order
 *              of its options) until it is answered, so a double click never swaps a question for another one. With an answer on the
 *              card he asks after "Dalej" (the host marks him meanwhile); the one asking now cannot be picked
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
import { useT, type Lang, type T } from '../../../core/i18n';
import { newId } from '../../../core/ids';
import { softEdges } from '../../../ui/softEdges';
import { useCardsAhead } from '../../ahead';
import type { Card } from '../../cardBasics';
import { storedGiven, type Arranged } from '../../CardFace';
import type { Outcome } from '../../check';
import { gradeOf } from '../../knowness';
import type { Learner } from '../../learn';
import type { CogitaLibrary } from '../../store';
import { ownLast, pickVariant } from '../../variants';
import { VIA, type ModelState, type ModelWorld } from '../model';
import {
  answerChallenge, chooseMode, flawlessRuns, gaveWayWrites, GROUP_MAX, guardianTone, lifeOf, nextAsk, preferGuardian, queueGroup, retreat, skipAsk,
  standingIn, startChallenge, stillAsks, takenOf, takeQueued, triesSpent,
  type AnswerEffect, type ChallengeGroup, type ChallengeMode, type ChallengeState, type ChallengeTarget, type ChallengeWorld
} from '../model/challenge';
import { brightOf, fmtTime } from './challengeBox';
import { QuestionScreen, type ScreenWho } from './QuestionScreen';
import './challenge.css';

/** What a run needs of the learner: `Learner` fits. */
export type RunLearner = Pick<Learner, 'record' | 'marks' | 'spacing' | 'holder' | 'keepRun'>;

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
  /**
   * 2026-12-25 (owner: "let the user make this decision … I can select which batch I want as the beginning") — the start's gathering
   * with more than GROUP_MAX guardians or more than one sector: the learner chooses all at once or in groups, and the first group. The
   * host shows the choice where the card stands and waits (no timer; a tap on the arena does not end it).
   */
  readonly choose?: ChoiceOffer;
  /**
   * 2026-12-25 (owner: "the animation with the dot in the arena should be parallel to the appearing of the new card") — the next
   * question is already up: the moment plays in the arena only, behind the card (its line not where the card stands, no keys: they
   * belong to the card). A pick or a group chosen meanwhile is one while a question is open (it waits for that question).
   */
  readonly behind?: boolean;
}

/** The choice at the start: how many stand, in how many sectors, the groups (each with its name and how many stand in it), the default. */
export interface ChoiceOffer {
  readonly count: number;
  readonly sectors: number;
  readonly groups: readonly { readonly index: number; readonly name: string; readonly count: number }[];
  readonly mode: ChallengeMode;
  /** The default comes from this device's last choice. */
  readonly kept: boolean;
  readonly group: number;
}

/**
 * How a moment ended: on (also after a tap that skips), the host closes the run (a retreat), a chosen guardian asks next, 2026-12-25
 * a group chosen in the group bar (`group`; with `mode`: the choice at the start), or the learner goes back to the map (`leave`).
 */
export type MomentEnd = 'continue' | 'retreat' | 'leave' | { readonly prefer: string } | { readonly group: number; readonly mode?: ChallengeMode };

/** 2026-12-25 — a group's name: its sub-region's (or the target's), a part of a split one with its number ("Powstanie 2"). */
export const groupName = (t: T, nameOf: (id: string) => string, g: ChallengeGroup): string =>
  (g.part > 0 ? t('cogitaChallenge.groups.part', { name: nameOf(g.key), n: g.part }) : nameOf(g.key));

/** This device's last choice (all at once / in groups): offered as the default, never forced. */
const KEPT_MODE = 'cg-ch-groups';
function keptMode(): ChallengeMode | null {
  try { const v = globalThis.localStorage?.getItem(KEPT_MODE); return v === 'all' || v === 'groups' ? v : null; } catch { return null; }
}
function keepMode(m: ChallengeMode): void {
  try { globalThis.localStorage?.setItem(KEPT_MODE, m); } catch { /* no storage: nothing kept */ }
}

/** The choice for this run, or null when there is nothing to choose (at most GROUP_MAX standing in one sector; a repetition: never). */
export function choiceOf(t: T, nameOf: (id: string) => string, s: ChallengeState): ChoiceOffer | null {
  if (s.done) return null;
  const count = standingIn(s);
  const sectors = s.sectors.filter((sec) => sec.towers.some((x) => { const g = s.guardians.get(x); return g !== undefined && !g.gaveWay && g.lights.length > 0; })).length;
  const groups = s.groups.map((g, index) => ({ index, name: groupName(t, nameOf, g), count: standingIn(s, index) })).filter((g) => g.count > 0);
  if (groups.length <= 1 || (count <= GROUP_MAX && sectors <= 1)) return null;
  const kept = keptMode();
  const group = groups.some((g) => g.index === s.active) ? s.active : groups[0]!.index;
  return { count, sectors, groups, mode: kept ?? (count > GROUP_MAX ? 'groups' : 'all'), kept: kept !== null, group };
}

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
   * 2026-12-25 (owner) — a guardian picked in the host's arena (a double click / tap, or his chip's button) asks now; `n` changes
   * with every pick (the same guardian twice counts twice).
   */
  readonly pick?: { readonly tower: string; readonly n: number };
  /**
   * 2026-12-25 — a group chosen in the host's group bar (`n` changes with every choice): it asks after the open question and "Dalej"
   * (the host marks it "next" meanwhile); during a moment the host ends the moment with { group } instead.
   */
  readonly group?: { readonly index: number; readonly n: number };
  readonly onMode?: (mode: PlayMode) => void;
  /** 2026-12-26 — the run is over; true: the host closes it at once and goes on (a step of a way), no end page. */
  readonly onFinish?: (how: 'done' | 'retreat' | 'tries') => boolean;
  /** Checks: the run's id and clock. */
  readonly id?: string;
  readonly now?: () => number;
}

type Ask = NonNullable<ReturnType<typeof nextAsk>>;
/** A question on the screen; `arranged`: the order its card showed its options in (kept while the question waits at its guardian). */
interface Shown { readonly n: number; readonly ask: Ask; readonly card: Card | null; readonly arranged: Arranged }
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
 * Who asks, for the screen: his lives now (held: red; known at the start or taken in this run: green), his growth, his colour. A guest (a tower of the foundation
 * outside the run asking an easier question) is not one of the run's guardians: he shows his own life as it stands.
 */
function guardianWho(w: ChallengeWorld, cs: ChallengeState, tower: string): ScreenWho & { readonly warm: number } {
  const g = cs.guardians.get(tower);
  const lights = g?.lights.length ?? lifeOf(w, cs.base, tower).length;
  return { kind: 'guardian', id: tower, lights, taken: takenOf(w, cs, tower), grown: g?.grown ?? 0, tone: toneIn(cs, tower), warm: g?.lights.filter((l) => l.warm).length ?? 0 };
}

/** Where the answer was given on the run's screen (the chosen option, else the verdict, else "Dalej", else the card): client px. Only
 *  on the screen itself (never on the still copy of a card leaving). */
function answerAt(run: HTMLElement | null): { readonly x: number; readonly y: number } | null {
  const root = run?.querySelector<HTMLElement>('[data-ch-screen]') ?? run ?? null;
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
  const finishRef = useRef(p.onFinish);
  finishRef.current = p.onFinish;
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
  /** 2026-12-26 — the question each guardian asked and that is not answered yet: he asks it again until it is. */
  const kept = useRef(new Map<string, Shown>());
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
    if (finishRef.current?.(how) === true) { setAway(true); return; }
    setEnd(e);
    setAway(false);
    onModeRef.current?.('result');
  };

  /** The next question (or the end). `atOnce` (2026-12-25, owner: the dot's animation parallel to the new card): it comes now, while
   *  the answer's reaction plays in the arena — he steps to the centre there after it (the host's arena keeps that order). */
  const goOn = async (s0: ChallengeState, atOnce = false): Promise<void> => {
    if (endRef.current !== null) return;
    /* 2026-12-25 — a group switched to meanwhile asks now (never while a question was open). */
    let s = s0;
    if (s.queued !== null) { s = takeQueued(s); setCs(s); }
    const a = s.done ? null : nextAsk(world, s);
    if (a === null) { finish('done', s); return; }
    const had = kept.current.get(a.tower);
    const next: Shown = had !== undefined && stillAsks(world, s, had.ask) ? { ...had, n: (shownRef.current?.n ?? 0) + 1 }
      : { n: (shownRef.current?.n ?? 0) + 1, ask: a, card: cardFor(a.group), arranged: {} };
    if (next.card !== null) kept.current.set(a.tower, next);
    /* He steps to the centre (the host's arena) before his question comes; the card is away meanwhile. */
    const step = askRef.current;
    if (step !== undefined && atCentre.current !== a.tower && atOnce) void step(a.tower, s).catch(() => undefined);
    else if (step !== undefined && atCentre.current !== a.tower) {
      busy.current = true;
      setAway(true);
      try { await step(a.tower, s); } catch { /* he asks anyway */ } finally { busy.current = false; }
      if (!alive.current || endRef.current !== null) return;
      /* 2026-12-26 — another one picked while he walked to the centre: that one asks. */
      const to = csRef.current!.prefer;
      if (to !== null && to !== a.tower) { atCentre.current = a.tower; return goOn(csRef.current!, true); }
    }
    atCentre.current = a.tower;
    shownRef.current = next;
    setShown(next);
    setAnswered(null);
    setComing(null);
    setAway(false);
  };

  /** A chosen guardian asks next, a chosen group after this question (with `mode`: the start's choice); a retreat ends the run, "‹ Map"
   *  leaves it. True: the run goes on. */
  const took = (e: MomentEnd | void): boolean => {
    if (e === 'retreat') { finish('retreat', latest()); return false; }
    if (e === 'leave') { leave(); return false; }
    if (typeof e !== 'object' || e === null) return true;
    const pd = pending.current;
    const apply = (f: (s: ChallengeState) => ChallengeState): void => { if (pd !== null) pending.current = { ...pd, next: f(pd.next) }; else setCs(f(csRef.current!)); };
    if ('prefer' in e) apply((s) => preferGuardian(s, e.prefer));
    else if (e.mode !== undefined) { const m = e.mode; keepMode(m); apply((s) => chooseMode(s, m, e.group)); }
    else apply((s) => queueGroup(s, e.group));
    return true;
  };

  const repeat = p.target.kind === 'repeat';
  /** The line when a group is over and the next one asks (groups mode). */
  const groupLine = (s: ChallengeState): string => {
    const g = s.groups[s.active];
    return g === undefined ? '' : t('cogitaChallenge.gather.group', { n: s.active + 1, all: s.groups.length, name: groupName(t, nameOf, g), count: standingIn(s, s.active) });
  };
  const gatherLine = (): string => {
    if (repeat) return t('cogitaChallenge.repeat.gather');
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
        if (!s.done && nextAsk(world, s) !== null) {
          /* 2026-12-25 — more than GROUP_MAX, or more than one sector: the learner chooses (all at once / in groups, the first group);
             else everybody at once (nothing to choose, nothing forced). A guardian picked meanwhile: the default, his group, he first. */
          const offer = choiceOf(t, nameOf, s);
          if (offer === null) setCs(chooseMode(s, 'all'));
          const e = await moment({ kind: 'gather', state: csRef.current!, line: gatherLine(), ...(offer === null ? {} : { choose: offer }) });
          if (offer !== null && typeof e === 'object' && e !== null && 'prefer' in e) setCs(chooseMode(csRef.current!, offer.mode, csRef.current!.groupOf.get(e.prefer) ?? offer.group));
          else if (offer !== null && (e === 'continue' || e === undefined)) setCs(chooseMode(csRef.current!, offer.mode, offer.group));
          if (took(e)) await goOn(csRef.current!);
        } else if (endRef.current === null) await goOn(csRef.current!);
      })();
    }
    return () => { alive.current = false; onModeRef.current?.('panel'); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the run starts once

  /** A moment behind the card (the next question is up): the host plays it in its arena; nothing here waits for it but its chain. */
  const behind = (m: MapMoment): Promise<MomentEnd | void> => {
    const show = showRef.current;
    if (show === undefined) return Promise.resolve(undefined);
    try { return show({ ...m, behind: true }).catch(() => undefined); } catch { return Promise.resolve(undefined); }
  };
  /** How a moment behind the card ended: the end of the run ends it; a guardian or a group picked meanwhile asks after the open
   *  question (the same as a pick while a question is open: the open one never changes). True: the chain goes on. */
  const tookBehind = (e: MomentEnd | void): boolean => {
    const go = took(e);
    const pd = pending.current;
    if (go && typeof e === 'object' && e !== null && pd !== null) setComing(pd.next.done ? null : nextAsk(world, takeQueued(pd.next)));
    return go;
  };
  /** Every "Dalej" starts a new chain of moments; an older one still playing stops at its next step (the host replaced its moment). */
  const chainN = useRef(0);

  /**
   * After "Dalej": the reaction (from `at`, where the answer was given: the spark), then the next question (or the end).
   * 2026-12-25 (owner: "the animation with the dot in the arena should be parallel to the appearing of the new card") — when the run
   * goes on, the next question comes AT ONCE, together with the reaction: the spark leaves the answer (measured on the old card before
   * anything changed) and flies to his dot while the new card comes in (QuestionScreen: the old one leaves, the new one comes, M9);
   * the reaction, those who came over and a new group's line play in the arena one after the other, behind the card; the next one steps
   * to the centre there after the reaction (the host's arena keeps that order). Only when the run ends (everybody came over, the tries
   * are spent) or without the host's map does the card wait for the reaction (held) as before — then the end comes.
   */
  const after = async (pd: Pending, at: { readonly x: number; readonly y: number } | null): Promise<void> => {
    const { right, ask, next, effect, ms, card } = pd;
    const spark = at === null ? {} : { spark: { x: at.x, y: at.y, score: pd.score } };
    const run = ++chainN.current;
    const s1 = csRef.current!;
    const goesOn = showRef.current !== undefined && !s1.done && (right || !triesSpent(s1)) && nextAsk(world, takeQueued(s1)) !== null;
    if (goesOn) {
      const plays: MapMoment[] = [];
      if (right) {
        const names = [...new Set([ask.tower, ...effect.putOut.map((x) => x.tower)])].map(nameOf);
        plays.push({ kind: 'right', state: next, effect, tower: ask.tower, line: names.join(' · '), bright: brightOf(ms, card.time), ...spark });
        if (effect.gaveWay.length > 0) {
          /* The guardians who came over: the asker steps back among them, so the next one steps forward. */
          if (effect.gaveWay.includes(ask.tower)) atCentre.current = null;
          plays.push({ kind: 'gaveWay', state: next, effect, line: t(repeat ? 'cogitaChallenge.repeat.done' : 'cogitaChallenge.moment.gaveWay', { count: effect.gaveWay.length, names: effect.gaveWay.map(nameOf).join(' · ') }) });
        }
        /* 2026-12-25 — the group is over: the next one (queued, else the next open one) asks now; its line in the arena. */
        if (effect.groupDone && s1.mode === 'groups') plays.push({ kind: 'gather', state: s1, line: groupLine(s1) });
      } else if (effect.grew !== null) {
        /* A guest's question (nobody of the run holds it) changes nobody here: no moment. */
        const who = effect.grew;
        plays.push({ kind: 'wrong', state: next, effect, tower: who, line: t('cogitaChallenge.moment.wrong', { name: nameOf(who), count: next.guardians.get(who)?.lights.length ?? 0 }), ...(who === ask.tower ? spark : {}) });
      }
      /* The reaction first (the host reads the picture before it from what it has now), then — in the same tap — the next question. */
      const first = plays.length === 0 ? null : behind(plays[0]!);
      void goOn(s1, true);
      let e = first === null ? undefined : await first;
      for (let i = 1; ; i += 1) {
        if (run !== chainN.current || !alive.current || endRef.current !== null || !tookBehind(e)) return;
        const m = plays[i];
        if (m === undefined) return;
        e = await behind(m);
      }
    }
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
      if (effect.groupDone && !s.done && s.mode === 'groups' && nextAsk(world, s) !== null) {
        /* 2026-12-25 — the group is over: the next one (queued, else the next open one) asks now; everybody stands where he stood. */
        if (!took(await moment({ kind: 'gather', state: s, line: groupLine(s) }))) return;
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
    kept.current.delete(q.ask.tower);
    const right = gradeOf(o.correctness) === 'correct';
    setAnswered(right ? 'right' : 'wrong');
    learner.record(card, o.correctness, { via: repeat ? VIA.repeat(s0.id) : VIA.challenge(s0.id), ms, given: storedGiven(card, given), ...(o.hints === undefined ? {} : { hints: o.hints }) });
    const now = clock.current();
    const { state: next, effect } = answerChallenge(world, s0, { tower: q.ask.tower, group: q.ask.group }, right, ms, now);
    /* A guardian who came over cannot go back: his tower is kept at once (the rest of the run cannot undo it). The picture waits. */
    if (effect.gaveWay.length > 0 && !repeat) void p.model.keep(gaveWayWrites(next, effect.gaveWay, now));
    /* 2026-12-27 — without a mistake at his tower: fully won, its star. */
    for (const r of flawlessRuns(world, next, effect.gaveWay, now, newId, learner.holder.kind === 'role' ? [learner.holder.roleId] : [])) void learner.keepRun(r).catch(() => undefined);
    pending.current = { right, ask: q.ask, next, effect, ms, card, score: Math.max(0, Math.min(1, Number.isFinite(o.correctness) ? o.correctness : right ? 1 : 0)) };
    setComing(next.done ? null : nextAsk(world, takeQueued(next)));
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
     change the question by double-clicking the guardian"), 2026-12-26 (owner: a double click gives his question; coming back to the
     first one gives the first one's same question) — a guardian picked in the host's arena asks at once; the open question waits at its
     guardian unanswered (`kept`: its card, its variant, its order of options) and comes back with him. With an answer on the card he
     asks after "Dalej" (the preference waits in the answer's state). A pick of the one who asks now does nothing. During a moment the
     host ends it with { prefer } instead. An answer just given reaches the run after its verdict is painted (CardFace `afterPaint`):
     the pick is decided after that picture too, so it lands in the answer's state. */
  const pickN = useRef(p.pick?.n ?? 0);
  useEffect(() => {
    const pk = p.pick;
    if (pk === undefined || pk.n === pickN.current) return;
    pickN.current = pk.n;
    afterPaint(() => {
      if (!alive.current || endRef.current !== null || leaving.current) return;
      if (!busy.current && shownRef.current?.ask.tower === pk.tower) return;
      if (!took({ prefer: pk.tower })) return;
      const pd = pending.current;
      if (pd !== null) setComing(pd.next.done ? null : nextAsk(world, takeQueued(pd.next)));
      else if (!busy.current && shownRef.current !== null) void goOn(csRef.current!, true);
    });
  }, [p.pick?.n]); // eslint-disable-line react-hooks/exhaustive-deps -- every pick once

  /* 2026-12-25 — a group chosen in the host's bar: the same rule as a pick — the open question stays; the group asks after its answer
     and "Dalej" (`queued`, the host marks it "next"); the asking group again takes a queued switch back. */
  const groupN = useRef(p.group?.n ?? 0);
  useEffect(() => {
    const gq = p.group;
    if (gq === undefined || gq.n === groupN.current) return;
    groupN.current = gq.n;
    afterPaint(() => {
      if (!alive.current || endRef.current !== null || leaving.current) return;
      took({ group: gq.index });
      const pd = pending.current;
      if (pd !== null) setComing(pd.next.done ? null : nextAsk(world, takeQueued(pd.next)));
    });
  }, [p.group?.n]); // eslint-disable-line react-hooks/exhaustive-deps -- every choice once

  /* What the next question needs loads while this one is read. */
  useCardsAhead(() => (coming === null ? [] : (cardsByGroup.get(coming.group) ?? []).slice(0, 4)), coming === null ? null : `${coming.tower}:${coming.group}`);

  /* Escape = the back button (a moment showing takes it first: it skips). */
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || underLesson() || endRef.current !== null || busy.current) return;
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
  /* 2026-12-26 — after a wrong answer another guardian may ask first: the line says why he is here and who comes back. */
  const from = shown.ask.easier;
  const easier = from === undefined ? '' : from === shown.ask.tower ? t('cogitaChallenge.ask.easierSame') : t('cogitaChallenge.ask.easier', { name: nameOf(from) });
  const whoLine = easier !== '' ? easier : [t('cogitaChallenge.ask.left', { count }), warm > 0 ? t('cogitaArena.chip.strength', { count: warm }) : ''].filter((x) => x !== '').join(' · ');
  return (
    <div className="cg-ch-run" ref={runEl} data-ch-run="ask" data-ch-answered={answered ?? undefined}>
      <QuestionScreen figure={figure} ask={`${runId}:${shown.n}`} card={shown.card} arranged={shown.arranged} away={away} hold={hold}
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
              <button type="button" className="wk-btn" data-ch="skip" onClick={() => { const a = shownRef.current?.ask; if (a !== undefined) { kept.current.delete(a.tower); const n = skipAsk(world, csRef.current!, a); setCs(n); void goOn(n); } }}>{t('cogitaChallenge.ask.skip')}</button>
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
 * 2026-12-25 — the start's gathering with a choice (`moment.choose`): the choice instead of the line (`ChoicePanel`); `onChoice` hears
 * it as the learner sets it (the host's arena shows the groups lit and dimmed before "Start").
 * 2026-12-25 — a moment behind the card (`moment.behind`, the next question is up): no keys (Enter, Space and Escape belong to the card
 * and the run) and out of the tab order; a tap on it still skips.
 */
export function ChallengeMoment(p: { readonly moment: MapMoment; readonly onEnd: (e: MomentEnd) => void; readonly quiet?: boolean; readonly onChoice?: (mode: ChallengeMode, group: number) => void }) {
  return p.moment.choose !== undefined ? <ChoicePanel offer={p.moment.choose} line={p.moment.line} onEnd={p.onEnd} {...(p.onChoice === undefined ? {} : { onChoice: p.onChoice })} />
    : <MomentLine moment={p.moment} onEnd={p.onEnd} quiet={p.quiet === true || p.moment.behind === true} />;
}

/** 2026-12-26 — a lesson lies over the whole page (`classes/stage.ts` useOverPage): its keys are not for the run under it. */
const underLesson = (): boolean => document.querySelector('.wk-stage-host[inert]') !== null;

function MomentLine({ moment, onEnd, quiet = false }: { readonly moment: MapMoment; readonly onEnd: (e: MomentEnd) => void; readonly quiet?: boolean }) {
  const t = useT();
  const keys = moment.behind !== true;
  useEffect(() => {
    if (!keys) return undefined;
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.defaultPrevented || underLesson()) return;
      if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onEnd('continue'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEnd, keys]);
  return (
    <div className="cg-ch-moment" data-ch-moment={moment.kind} data-ch-behind={keys ? undefined : ''}>
      <button type="button" className="cg-ch-moment-skip" aria-label={`${moment.line}. ${t('cogitaChallenge.moment.skip')}`} onClick={() => onEnd('continue')} tabIndex={quiet ? -1 : undefined}>
        <span className="cg-ch-moment-line" role="status">{moment.line}</span>
      </button>
    </div>
  );
}

/**
 * 2026-12-25 (owner: "there should be the possibility to batch them so that I don't have all the guardians at once, but let the user
 * make this decision … I can select which batch I want as the beginning") — THE CHOICE at the start, where the card stands: how many
 * guardians stand and in how many sectors; all at once (everybody may ask) or in groups (one group asks, the others wait dimmed in
 * their sectors) and, in groups, which group begins (each with its name and how many stand in it). The default is this device's last
 * choice ("your last choice"), never forced. "Start" ends the moment with the choice (it is kept); "Map" (and Escape) leaves the run.
 * Nothing here moves (a choice is a plain change).
 */
function ChoicePanel({ offer, line, onEnd, onChoice }: { readonly offer: ChoiceOffer; readonly line: string; readonly onEnd: (e: MomentEnd) => void; readonly onChoice?: (mode: ChallengeMode, group: number) => void }) {
  const t = useT();
  const [mode, setMode] = useState<ChallengeMode>(offer.mode);
  const [group, setGroup] = useState(offer.group);
  const hear = useRef(onChoice);
  hear.current = onChoice;
  useEffect(() => { hear.current?.(mode, group); }, [mode, group]);
  const head = useRef<HTMLHeadingElement | null>(null);
  const id = useMemo(() => `cg-ch-choice-${newId().slice(0, 8)}`, []);
  useEffect(() => { head.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.defaultPrevented || underLesson() || ev.key !== 'Escape') return;
      ev.preventDefault();
      onEnd('leave');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEnd]);
  const opt = (m: ChallengeMode, name: string, says: string) => (
    <label className={mode === m ? 'cg-ch-choice-opt is-on' : 'cg-ch-choice-opt'} data-ch-mode={m}>
      <input type="radio" name={`${id}-mode`} value={m} checked={mode === m} onChange={() => setMode(m)} />
      <span className="cg-ch-choice-text">
        <span className="cg-ch-choice-name">{name}</span>
        <span className="cg-ch-choice-says">{says}</span>
        {offer.kept && offer.mode === m && <span className="cg-ch-choice-kept">{t('cogitaChallenge.choice.kept')}</span>}
      </span>
    </label>
  );
  return (
    <form className="cg-ch-moment cg-ch-choice" data-ch-moment="gather" data-ch-choice={mode} aria-labelledby={`${id}-h`} onSubmit={(ev) => { ev.preventDefault(); onEnd({ mode, group }); }}>
      <p className="cg-ch-choice-line">{line}</p>
      <h2 className="cg-ch-title" id={`${id}-h`} tabIndex={-1} ref={head}>{t('cogitaChallenge.choice.title', { count: offer.count })}</h2>
      {offer.sectors > 1 && <p className="cg-ch-note">{t('cogitaChallenge.choice.sectors', { count: offer.sectors })}</p>}
      <fieldset className="cg-ch-choice-set">
        <legend className="cg-ch-choice-legend">{t('cogitaChallenge.choice.how')}</legend>
        {opt('all', t('cogitaChallenge.choice.all', { count: offer.count }), t('cogitaChallenge.choice.allSays'))}
        {opt('groups', t('cogitaChallenge.choice.groups', { count: offer.groups.length }), t('cogitaChallenge.choice.groupsSays', { count: GROUP_MAX }))}
      </fieldset>
      {mode === 'groups' && (
        <fieldset className="cg-ch-choice-set">
          <legend className="cg-ch-choice-legend">{t('cogitaChallenge.choice.first')}</legend>
          <div ref={softEdges} className="cg-ch-choice-groups wk-edges">
            {offer.groups.map((g) => (
              <label key={g.index} className={g.index === group ? 'cg-ch-choice-group is-on' : 'cg-ch-choice-group'} data-ch-group={g.index}>
                <input type="radio" name={`${id}-group`} value={g.index} checked={g.index === group} onChange={() => setGroup(g.index)} />
                <span className="cg-ch-choice-gname">{t('cogitaChallenge.groups.segment', { n: g.index + 1, name: g.name, count: g.count })}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="cg-ch-buttons">
        <button type="submit" className="wk-btn" data-ch-go="">{t('cogitaChallenge.choice.go')}</button>
        <button type="button" className="wk-btn wk-btn-line" data-ch="leave" aria-label={t('cogitaChallenge.ask.backLabel')} onClick={() => onEnd('leave')}>{t('cogitaChallenge.ask.back')}</button>
      </div>
    </form>
  );
}
