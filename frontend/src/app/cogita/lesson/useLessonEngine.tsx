/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F3) — WHAT LEADS A LESSON, WITHOUT ITS LOOKS: taken out of `LessonHost.tsx` with its
 * behaviour, so that two layouts lead in the same way — the computer's (`LessonHost.tsx`) and the desk on the teacher's phone
 * (`desk/LessonDesk.tsx`). The player that walks the story is a part of it (`player`): the computer shows it, the desk keeps it unseen.
 *
 * <code>
 *   the player reports a step   → `step` to the class; a question, a choice, chapters open a vote (`question` / `poll`)
 *   the class answers           → `close` counts and shows (`reveal` / `pollend`); `take` / `forward` lead on by its answer
 *   another device led on       → this player follows the stream (`hostSync.ts`); every device of the teacher can go on
 *   new (2026-12-26)            `goTo` any step, `back` to the step the class saw before, `resend` the step after the map,
 *                               steps left out (`config.skipped`) are walked past, `quiet`: the player makes no sound
 * </code>
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { holdSounds } from '../../ui/geo/placePause';
import { RichText } from '../CardFace';
import type { Card } from '../cardBasics';
import { lessonLookupCards } from '../classSession/sessionModel';
import { PromptText } from '../contest/ContestBits';
import { serverNow, useServerClock } from '../contest/clock';
import { follow as exitTo, type Flow } from '../flow';
import { contentOfLibrary, episodeScoped, FlowPlayer, type FlowContent } from '../FlowPlayer';
import { followNow } from '../follow/followModel';
import { chapterOrders, partOfStep, roundAtOf, shouldFollow, stepDecision, stepKeyOf, streamSteps, streamVotes, type StreamStep, type StreamVote } from '../hostSync';
import { setSessionState, stripCard, type SessionRow } from '../live';
import { skipExitsOf } from '../modes';
import { linesHeat } from '../reading/linesHeat';
import { bodies, lastOf, type Opened } from '../sessionEvents';
import { useAsync, useBusy, useCtx } from '../ui';
import { backOf, passSteps } from './desk/deskModel';
import {
  givenTextSafe, lessonNow, questionOf, votesOf, type LessonNow, type LessonPollEvent, type LessonQuestionEvent, type LessonRevealEvent, type LessonStepEvent, type PollEndEvent, type Send, type TallyEvent, type TallyLite
} from './lessonEvents';
import { smallEntity, type LessonDecision, type LessonLink, type LessonOption, type LessonStep } from './lessonStep';
import {
  adviceOf, isFlowPart, readLessonConfig, tallyPoll, tallyQuestion, type LessonConfig, type LessonPart, type LessonQuestionsPart, type ShowVotes, type Thresholds, type Vote
} from './lessonTally';
import { inVoteOrder, orderToSend } from './letters';
import { autoMove, closesIn, type Together } from './together';

const THRESHOLDS = 'recreatio:cogita:lesson-thresholds';
const keptThresholds = (fallback: Thresholds): Thresholds => {
  try { const v = JSON.parse(localStorage.getItem(THRESHOLDS) ?? 'null') as Thresholds | null; return v !== null && typeof v.high === 'number' && typeof v.low === 'number' ? v : fallback; } catch { return fallback; }
};

export interface OpenVote {
  readonly index: number;
  readonly round: number;
  readonly step: string;
  readonly kind: 'question' | 'choice' | 'chapters';
  readonly card?: Card;
  readonly data?: Readonly<Record<string, unknown>> | null;
  readonly options?: readonly LessonOption[];
  readonly title?: string | null;
  /** 2026-11-22 (I3) — eine Vorhersage (auch in der zweiten Runde). */
  readonly predict?: boolean;
  readonly deadline?: number;
  readonly closed: boolean;
}

/** Wie lange (ms) der Spieler nach einem Sprung zum Schritt der Klasse unterwegs sein darf, bevor er wieder selbst meldet. */
const FOLLOW_GRACE = 2500;
/** How long (ms) an own change of the settings stands before the stream has it. */
const DRAFT_FOR = 6000;

/** A step somewhere in the lesson; `exit`: straight into this way of a choice. */
export interface StepTarget { readonly flow: string; readonly step: string; readonly exit?: string }

export interface LessonEngine {
  /** The hidden or shown player that walks the story. */
  readonly player: ReactNode;
  readonly now: LessonNow;
  readonly config: LessonConfig | null;
  /** The base has been read: the lesson can be led. */
  readonly loaded: boolean;
  readonly content: FlowContent | null;
  readonly part: LessonPart | undefined;
  readonly partAt: number;
  readonly flow: Flow | undefined;
  readonly partName: (p: LessonPart | undefined) => string;
  readonly nextPart: () => void;
  readonly stepNow: LessonStep | null;
  readonly latestStep: StreamStep | null;
  readonly steps: readonly StreamStep[];
  /** The stream has been read once: from now on this device sends. */
  readonly synced: boolean;
  /** The vote that is open (or was closed last), whether it belongs to this step, its answers and what they say. */
  readonly open: OpenVote | null;
  readonly atStep: boolean;
  readonly given: readonly Vote[];
  readonly qTally: ReturnType<typeof tallyQuestion> | null;
  readonly pTally: ReturnType<typeof tallyPoll> | null;
  readonly advice: ReturnType<typeof adviceOf> | null;
  readonly lastShow: StreamStep | undefined;
  readonly nextByOrder: LessonOption | null;
  readonly close: () => void;
  readonly again: () => void;
  readonly take: () => void;
  readonly choose: (exit: string) => void;
  readonly forward: () => void;
  readonly goTo: (target: StepTarget) => void;
  readonly backStep: StreamStep | null;
  readonly back: () => void;
  readonly resend: () => void;
  readonly skipped: ReadonlySet<string>;
  readonly skip: (key: string, on: boolean) => void;
  readonly restart: () => void;
  readonly pause: () => void;
  readonly goOn: () => void;
  readonly together: Together | undefined;
  readonly held: boolean;
  readonly hold: (on: boolean) => void;
  readonly narrated: boolean;
  readonly moveAt: number | null;
  readonly thresholds: Thresholds;
  readonly showVotes: ShowVotes;
  readonly save: (next: Partial<Pick<LessonConfig, 'showVotes' | 'thresholds' | 'together' | 'skipped' | 'pupils'>>) => void;
  readonly busy: boolean;
  readonly failed: string | null;
  readonly run: ReturnType<typeof useBusy>['run'];
}

/**
 * 2026-12-06 — DER LEITER AUF JEDEM GERÄT: alles, was das Feld des Leiters zeigt, kommt aus dem Strom (`hostSync.ts`) — die offene
 * Abstimmung mit ihrer Runde, ob sie geschlossen ist, die Kapitelfolgen, die gezeigten Folien. Öffnet ein zweites Gerät (oder dasselbe
 * nach dem Neuladen) die Stunde, springt sein Spieler an den Schritt der Klasse, statt den eigenen Anfang zu senden; geht ein anderes
 * Gerät weiter, folgt es. So kann jedes Gerät des Kontos weiterführen — die jüngste Handlung gilt.
 */
export function useLessonEngine({ session, opened, send, parts, ready = true, leading = true, quiet = false }: {
  session: SessionRow;
  opened: readonly Opened[];
  send: Send;
  /** Statt der Einstellung der Sitzung: diese Teile (ein gemeinsamer Etap einer Einheit). */
  parts?: readonly LessonPart[];
  /** Der ganze Strom ist da und geöffnet (`useEvents`). */
  ready?: boolean;
  /** 2026-12-21 — dieser Tab macht die selbsttätigen Schritte (Uhr, von selbst weiter). */
  leading?: boolean;
  /** The player is not seen (the desk): it makes no sound either. */
  quiet?: boolean;
}): LessonEngine {
  const t = useT();
  const { lib } = useCtx();
  const now = lessonNow(opened);
  /*
    2026-12-26 — an own change of the settings holds at once, not only when it comes back with the stream (two steps left out one after
    the other: the second must not take the first one back).
  */
  const [draft, setDraft] = useState<LessonConfig | null>(null);
  const draftRef = useRef<LessonConfig | null>(null);
  draftRef.current = draft;
  const saidConfig = JSON.stringify(now.config);
  useEffect(() => {
    if (draft === null) return undefined;
    if (JSON.stringify(readLessonConfig(draft)) === saidConfig) { setDraft(null); return undefined; }
    const tm = window.setTimeout(() => setDraft(null), DRAFT_FOR);
    return () => window.clearTimeout(tm);
  }, [draft, saidConfig]);
  const config: LessonConfig | null = parts === undefined ? draft ?? now.config
    : { title: '', showVotes: 'after', thresholds: { high: 0.7, low: 0.3 }, ...(now.config ?? {}), parts };
  const [partAt, setPartAt] = useState(0);
  const part = config?.parts[partAt];
  const cardSet = useAsync(() => lib.cards('flow'), [lib, lib.revision]);
  const cards = cardSet?.cards;
  /* 2026-12-11 (P7, DECISIONS P4-5) — die Schlüssel der Fragen-Teile auch unter den Klassenfragen (`scope: "class"`) der Zajęcia; die Abläufe bekommen nur Basiskarten. */
  const roundCards = useMemo(() => (cardSet == null ? null : lessonLookupCards(cardSet)), [cardSet]);
  /*
    2026-12-26 — the questions BOUND to a story ("scope": "narrative") may be asked in the lesson of their story: its owner is named by the
    part (`episode`) or found by its flow. The player finds them itself; a vote read from the stream (another device, a reload) did not.
  */
  const owner = isFlowPart(part) ? part.episode : undefined;
  const flowId = isFlowPart(part) ? part.flow : undefined;
  const content = useMemo(() => {
    if (cards == null) return null;
    const base = contentOfLibrary(lib, cards, owner === undefined ? undefined : { owner });
    return flowId === undefined ? base : episodeScoped(base, lib, flowId);
  }, [lib, cards, owner, flowId]);
  const together = config?.together;
  useServerClock();
  /** Das Los dieser Abstimmung (auf jedem Gerät des Leiters dasselbe) — eine Stunde von früher: keines. */
  const seedOf = (index: number): string | undefined => (together === undefined ? undefined : `${session.sessionId}:${index}`);
  const deadlineNow = () => (together === undefined || together.seconds <= 0 ? {} : { deadline: Math.round(serverNow() + together.seconds * 1000), seconds: together.seconds });
  const [held, setHeld] = useState(false);
  const [narrated, setNarrated] = useState(false);
  /** 2026-12-21 — der Durchgang der Klasse: „Zacznij od początku" stellt einen neuen Spieler hin (nichts bleibt vom vorigen). */
  const [pass, setPass] = useState(0);
  const [decide, setDecide] = useState<LessonDecision | null>(null);
  const [jump, setJump] = useState<{ step: string; at: number; exit?: string } | null>(null);
  const [thresholds, setThresholds] = useState<Thresholds>(() => keptThresholds(config?.thresholds ?? { high: 0.7, low: 0.3 }));
  const [showVotes, setShowVotes] = useState<ShowVotes>(config?.showVotes ?? 'after');
  const [stepNow, showStep] = useState<LessonStep | null>(null);
  /** The step reported last: until it is drawn, `stepNow` still speaks of the one before. */
  const reported = useRef<LessonStep | null>(null);
  const setStepNow = (step: LessonStep | null) => { reported.current = step; showStep(step); };
  const { busy, failed, run } = useBusy();
  /** Every decision and every jump has its own moment (two within one millisecond would count as one). */
  const lastStamp = useRef(0);
  const stamp = (): number => { lastStamp.current = Math.max(Date.now(), lastStamp.current + 1); return lastStamp.current; };
  useEffect(() => { if (config !== null) setShowVotes(config.showVotes); }, [config?.showVotes]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-06 — eine neue Schwelle (von welchem Gerät auch) kommt mit der Einstellung; die erste bleibt die eigene gemerkte. */
  const thresholdsSeen = useRef(JSON.stringify(config?.thresholds ?? null));
  useEffect(() => {
    const now = JSON.stringify(config?.thresholds ?? null);
    if (now === thresholdsSeen.current) return;
    thresholdsSeen.current = now;
    if (config?.thresholds !== undefined) setThresholds(config.thresholds);
  }, [config?.thresholds]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
    Die Abstimmungen dieser Stunde (Index fortlaufend über Fragen und Wahlen): 2026-12-06 aus dem Strom, dazu die eben in diesem Tab
    geöffneten, bis sie im Strom stehen; geschlossen ist eine, sobald ihr Aufdecken im Strom steht (oder dieser Tab es eben schickt).
  */
  const votes = useRef<OpenVote[]>([]);
  const closing = useRef(new Set<number>());
  const [, setTick] = useState(0);
  const nextIndex = () => Math.max(-1, ...votes.current.map((v) => v.index), ...bodies<{ index: number }>(opened, 'question').map((q) => q.body.index), ...bodies<{ index: number }>(opened, 'poll').map((p) => p.body.index)) + 1;
  const fromStream = useMemo(() => streamVotes(opened), [opened]);
  const steps = useMemo(() => streamSteps(opened), [opened]);
  const orders = useMemo(() => chapterOrders(opened), [opened]);
  const latestStep: StreamStep | null = lastOf(steps) ?? null;
  const toOpen = (v: StreamVote): OpenVote => {
    const card = v.cardKey === null || content === null ? undefined : content.card(v.cardKey) ?? roundCards?.find((c) => c.key === v.cardKey)
      /* A question bound to a story is found by its entry, not by the key of its card. */
      ?? content.card(questionOf(opened, v.index)?.card.question ?? '') ?? undefined;
    return {
      index: v.index, round: v.round, step: v.step, kind: v.kind, closed: v.closed || closing.current.has(v.index),
      ...(card === undefined ? {} : { card, data: content?.questionData?.(card.question) ?? null }),
      ...(v.options === undefined ? {} : { options: v.options, title: v.title ?? null }),
      ...(v.predict === true ? { predict: true } : {}), ...(v.deadline === undefined ? {} : { deadline: v.deadline })
    };
  };
  const allVotes: OpenVote[] = [
    ...fromStream.map(toOpen),
    ...votes.current.filter((l) => !fromStream.some((s) => s.index === l.index)).map((l) => ({ ...l, closed: l.closed || closing.current.has(l.index) }))
  ].sort((a, b) => a.index - b.index);
  const open = lastOf(allVotes) ?? null;
  const answersOf = (index: number): Vote[] => votesOf(opened, index);
  const chapterOrder = useRef(new Map<string, readonly number[]>());

  /* 2026-12-26 — the SAME object as long as it is the same story: `content.flow` reads it anew each time, and the player takes a new object
     as a reason to jump again (`jumpTo`) — after a jump every "Next" came back to where one had jumped. */
  const flow = useMemo(() => (content === null || !isFlowPart(part) ? undefined : content.flow(part.flow)), [content, isFlowPart(part) ? part.flow : null]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-06 — ein Sprung zum Schritt der Klasse, der auf den Wechsel des Teils wartet (der neue Spieler nimmt ihn statt seines Anfangs). */
  const pendingJump = useRef<{ step: string; at: number; exit?: string } | null>(null);
  /* Beginnt die Erzählung nicht am Anfang (ein Weg ab einer Gabelung, ein Pfad): dorthin, sobald der Spieler steht. */
  useEffect(() => {
    if (pendingJump.current !== null) { setJump(pendingJump.current); pendingJump.current = null; return; }
    /* 2026-11-22 (I11) — der Anfang der Erzählung selbst ist kein Sprung (er käme sonst nach dem ersten „Dalej" zurück). */
    if (isFlowPart(part) && part.start !== undefined && (part.start.step !== flow?.start || part.start.exit !== undefined)) setJump({ step: part.start.step, at: stamp(), ...(part.start.exit === undefined ? {} : { exit: part.start.exit }) });
  }, [partAt, flow?.id, pass]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-11-22 (I11) — der Name eines Teils: die Erzählung, oder der Turm, dessen Fragen die Klasse gemeinsam beantwortet. */
  const partName = (p: LessonPart | undefined): string => {
    if (p === undefined) return '';
    if (isFlowPart(p)) return content?.flow(p.flow)?.name ?? '';
    const e = p.tower === undefined ? undefined : lib.entity(p.tower);
    return e === undefined ? t('cogitaLesson.round.questions', { count: p.questions.length }) : t('cogitaLesson.round.tower', { name: lib.label(e) });
  };

  const closeVote = async (v: OpenVote, silent = false) => {
    if (v.closed || closing.current.has(v.index)) return;
    closing.current.add(v.index);
    setTick((n) => n + 1);
    const given = answersOf(v.index);
    try {
      if (v.kind === 'question' && v.card !== undefined) {
        const tally = tallyQuestion(v.card, given, v.data ?? null, seedOf(v.index));
        const by = tally.answer?.by;
        const label = tally.answer === null || tally.answer.given === null ? '' : givenTextSafe(v.card, tally.answer.given);
        const heat = linesHeat(v.card, given.map((g) => g.given));
        const lite: TallyLite = { votes: tally.votes, correct: tally.correct, bars: tally.bars, tags: tally.tags, ...(heat.length === 0 ? {} : { heat }) };
        await send('reveal', { index: v.index, card: v.card, answered: tally.votes, correct: tally.correct, scores: [], teams: [], round: v.round, ...(by === undefined || silent ? {} : { picked: { label, by } }), ...(showVotes === 'never' || silent ? {} : { tally: lite }) } satisfies LessonRevealEvent);
      } else if (v.options !== undefined) {
        const pt = tallyPoll(v.options.length, given, v.options.flatMap((o, i) => (o.open ? [i] : [])), seedOf(v.index));
        if (v.kind === 'chapters') chapterOrder.current.set(v.step, pt.order);
        await send('pollend', { index: v.index, winner: pt.winner, order: pt.order, votes: pt.votes, ...(pt.by === undefined ? {} : { by: pt.by }), ...(showVotes === 'never' || silent ? {} : { counts: pt.counts }) } satisfies PollEndEvent);
      }
    } catch (e) {
      closing.current.delete(v.index);
      setTick((n) => n + 1);
      throw e;
    }
  };

  const openQuestion = async (step: string, card: Card, data: Readonly<Record<string, unknown>> | null, round: number, predict = false) => {
    const index = nextIndex();
    votes.current = [...votes.current, { index, round, step, kind: 'question', card, data, closed: false, ...(predict ? { predict: true } : {}) }];
    setTick((n) => n + 1);
    if (session.state === 'lobby') await setSessionState(session.sessionId, 'running');
    await send('question', { index, total: 0, card: stripCard(card), startedAt: Date.now(), deadline: null, ...deadlineNow(), round, step, lesson: true, ...(predict ? { predict: true as const } : {}), ...orderToSend(card) } satisfies LessonQuestionEvent,
      { kind: 'slot', body: { index, form: card.answer.form, count: card.answer.form === 'one' || card.answer.form === 'many' ? card.answer.options.length : card.answer.form === 'truefalse' ? 2 : 0 } });
  };
  const openPoll = async (step: string, kind: 'choice' | 'chapters', title: string | null, options: readonly LessonOption[], round: number, ask?: string | false) => {
    const index = nextIndex();
    votes.current = [...votes.current, { index, round, step, kind, options, title, closed: false, ...(ask === undefined ? {} : { ask }) }];
    setTick((n) => n + 1);
    if (session.state === 'lobby') await setSessionState(session.sessionId, 'running');
    await send('poll', { index, round, step, kind, title, options, ...(ask === undefined ? {} : { ask }), ...deadlineNow() } satisfies LessonPollEvent, { kind: 'slot', body: { index, form: 'poll', count: options.length } });
  };

  /** The step as the class gets it: its fields named one by one — whatever else stands in the story (the teacher's notes) stays here. */
  const eventOf = (step: LessonStep, at: number, again: boolean): LessonStepEvent => ({
    at, flow: step.flow, step: step.kind === 'end' ? '' : step.step, kind: step.kind,
    title: step.kind === 'show' || step.kind === 'choice' || step.kind === 'chapters' ? step.title : null,
    entity: step.kind === 'show' ? smallEntity(step.entity) : null,
    ...(step.kind === 'show' && step.scene !== undefined ? { scene: step.scene } : {}),
    ...(again ? { again: true as const } : {})
  });
  /** The step somebody jumped to by hand (the desk): the result of its vote is looked at again, no new vote opens. */
  const looking = useRef<string | null>(null);

  /* Ein neuer Schritt im Spieler: an die Klasse; eine Frage, eine Wahl, Kapitel öffnen eine Abstimmung. */
  const sendStep = (step: LessonStep, again = false) => {
    sentLast.current = stepKeyOf(step);
    const at = stamp();
    ownAts.current.add(at);
    const look = looking.current === stepKeyOf(step) && open !== null && open.closed && step.kind !== 'end' && open.step === step.step;
    looking.current = null;
    if (wanted.current !== stepKeyOf(step)) wanted.current = null;
    void run(async () => {
      const was = open;
      if (was !== null && !was.closed && (step.kind === 'end' || was.step !== step.step)) await closeVote(was, true);
      await send('step', eventOf(step, at, again));
      if (step.kind === 'end' || look) return;
      if (step.kind === 'question') await openQuestion(step.step, step.card, step.data, 1, step.predict === true);
      if ((step.kind === 'choice' || step.kind === 'chapters') && step.options.filter((o) => o.open).length >= 2) await openPoll(step.step, step.kind, step.title, step.options, 1, step.ask);
    });
  };

  /* -- 2026-12-26: steps left out --------------------------------------------------------------------------------------------------- */

  const skippedList = config?.skipped;
  const skipped = useMemo(() => new Set(skippedList ?? []), [skippedList]);
  /** A step the teacher went to by hand plays, also when it is left out. */
  const wanted = useRef<string | null>(null);
  /** Where a step leads when it is passed over: its own „skip", else as if it had been right or read. */
  const passExit = (step: LessonStep): string | null => {
    if (step.kind === 'end') return null;
    if (roundAtOf(step.step) !== null) return 'right';
    const f = content?.flow(step.flow);
    const node = f?.graph.nodes.find((n) => n.id === step.step);
    if (f === undefined || node === undefined) return null;
    const exits = skipExitsOf(node);
    return exits.find((x) => exitTo(f, node.id, x) !== null) ?? exits[0] ?? null;
  };
  /** A new step goes to the class — or, when it is left out, the player walks past it and nobody sees it. */
  const offer = (step: LessonStep, again = false) => {
    const key = stepKeyOf(step);
    const exit = step.kind !== 'end' && skipped.has(key) && wanted.current !== key ? passExit(step) : null;
    if (exit !== null && step.kind !== 'end') { setDecide({ step: step.step, at: stamp(), exit }); return false; }
    sendStep(step, again);
    return true;
  };

  /*
    2026-12-06 — DEM STROM FOLGEN. `synced`: der Strom war einmal ganz da (vorher geht nichts hinaus); `seenSeq`: der zuletzt gesehene
    Schritt; `ownAts`: die Zeitmarken der Schritte dieses Tabs (die eigenen sind kein Grund zu springen); `following`: wohin der Spieler
    eben springt (was er auf dem Weg meldet, geht nicht hinaus).
  */
  const synced = useRef(false);
  const seenSeq = useRef(-1);
  const ownAts = useRef(new Set<number>());
  const sentLast = useRef<string | null>(null);
  const waiting = useRef(false);
  /** Der nächste Schritt ist der Anfang eines neuen Durchgangs: er geht hinaus, auch wenn die Klasse schon auf ihm steht. */
  const restarting = useRef(false);
  const following = useRef<{ key: string; until: number } | null>(null);
  const stepRef = useRef<LessonStep | null>(null);
  const latestRef = useRef<StreamStep | null>(null);
  latestRef.current = latestStep;
  const [followAt, setFollowAt] = useState<{ part: number; at: number; stamp: number } | null>(null);

  const followTo = (s: StreamStep) => {
    sentLast.current = null;
    if (config === null) return;
    const p = partOfStep(config.parts, s.flow, partAt) ?? partAt;
    if (s.kind === 'end') {
      /* Das Ende eines Teils: die Fragen eines Turms gehen ans Ende (der Spieler einer Erzählung bleibt stehen, das Feld zeigt „weiter"). */
      following.current = { key: stepKeyOf(s), until: Date.now() + FOLLOW_GRACE };
      if (s.flow.startsWith('~questions:')) setFollowAt({ part: p, at: Number.MAX_SAFE_INTEGER, stamp: stamp() });
      if (p !== partAt) { setDecide(null); setPartAt(p); }
      setStepNow({ kind: 'end', flow: s.flow });
      return;
    }
    travel({ flow: s.flow, step: s.step }, p);
  };

  /** The player goes to a step; what it reports on the way does not go out. */
  const travel = (to: StepTarget, p: number) => {
    const f = to.exit === undefined ? undefined : content?.flow(to.flow);
    const first = to.exit === undefined || f === undefined ? to.step : exitTo(f, to.step, to.exit) ?? to.step;
    following.current = { key: stepKeyOf({ kind: 'show', flow: to.flow, step: first }), until: Date.now() + FOLLOW_GRACE };
    const q = roundAtOf(to.step);
    const target = { step: to.step, at: stamp(), ...(to.exit === undefined ? {} : { exit: to.exit }) };
    if (q !== null) setFollowAt({ part: p, at: q, stamp: target.at });
    if (p !== partAt) {
      setDecide(null);
      if (q === null) pendingJump.current = target;
      setPartAt(p);
    } else if (q === null) setJump(target);
  };

  const onStep = (step: LessonStep) => {
    setStepNow(step);
    stepRef.current = step;
    const key = stepKeyOf(step);
    if (restarting.current && synced.current) { if (offer(step, true)) restarting.current = false; return; }
    const f = following.current;
    if (f !== null && (key === f.key || Date.now() > f.until)) following.current = null;
    const d = stepDecision({ synced: synced.current, key, latest: latestRef.current === null ? null : stepKeyOf(latestRef.current), sentLast: sentLast.current, following: following.current?.key ?? null });
    if (d === 'wait') { waiting.current = true; return; }
    if (d === 'send') offer(step);
  };

  useEffect(() => {
    if (!ready || config === null || content === null) return;
    const here = stepRef.current === null ? null : stepKeyOf(stepRef.current);
    /* Nur Schritte der Teile dieser Stunde (ein Schritt in einer gerufenen Erzählung, ein anderer Punkt einer Einheit: kein Sprung). */
    const ours = latestStep !== null && partOfStep(config.parts, latestStep.flow, partAt) !== null;
    if (!synced.current) {
      synced.current = true;
      seenSeq.current = latestStep?.seq ?? -1;
      if (ours && here !== stepKeyOf(latestStep!)) { followTo(latestStep!); return; }
      /* Noch kein Schritt (eine neue Stunde), oder — in einer Einheit — der Schritt eines anderen Punkts: der eigene Anfang geht hinaus. */
      const fresh = latestStep === null || (!ours && (parts !== undefined || config.follow === true));
      if (fresh && waiting.current && stepRef.current !== null) { waiting.current = false; offer(stepRef.current); }
      return;
    }
    if (!ours || !shouldFollow(latestStep, seenSeq.current, ownAts.current, here)) { if (latestStep !== null) seenSeq.current = Math.max(seenSeq.current, latestStep.seq); return; }
    seenSeq.current = latestStep!.seq;
    followTo(latestStep!);
  }, [ready, latestStep?.seq, config === null, content === null]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Der Spieler bekommt eine feste Hand (`onStep` sieht immer den neuesten Stand: Einstellungen, Ereignisse). */
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const holds = together !== undefined && (!together.auto || held || !leading);
  const lesson = useMemo((): LessonLink => ({ onStep: (s: LessonStep) => onStepRef.current(s), decide, onNarrated: setNarrated, holds }), [decide, holds]);

  /* Live an die Klasse (wenn der Leiter es will): wie viele je Möglichkeit, höchstens alle 1,5 s. */
  const liveCount = open === null || open.closed ? -1 : answersOf(open.index).length;
  useEffect(() => {
    if (showVotes !== 'live' || open === null || open.closed || liveCount < 1) return undefined;
    const tm = window.setTimeout(() => {
      const given = answersOf(open.index);
      const counts = open.kind === 'question' && open.card !== undefined ? tallyQuestion(open.card, given, open.data ?? null).bars.map((b) => b.count) : tallyPoll(open.options?.length ?? 0, given).counts;
      const heat = open.kind === 'question' && open.card !== undefined ? linesHeat(open.card, given.map((g) => g.given)) : [];
      void send('tally', { index: open.index, votes: new Set(given.map((g) => g.participant)).size, counts, ...(heat.length === 0 ? {} : { heat }) } satisfies TallyEvent);
    }, 1500);
    return () => window.clearTimeout(tm);
  }, [liveCount, showVotes, open?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
    2026-12-21 — VON SELBST (`together.ts`), nur in dem Tab, der führt: die Uhr (oder die letzte Antwort) schliesst die Abstimmung; geht die
    Stunde von selbst weiter, folgt nach der gezeigten Antwort und nach jeder Folie der nächste Schritt. „Anhalten" hält nur das zweite an.
  */
  const doRef = useRef<{ close: () => void; move: () => void }>({ close: () => undefined, move: () => undefined });
  const votedNow = open === null || open.closed ? 0 : new Set(answersOf(open.index).map((a) => a.participant)).size;
  const voteNow = open === null ? null : { index: open.index, step: open.step, kind: open.kind, closed: open.closed, closesAt: open.deadline ?? null };
  const everyone = votedNow >= now.joined && now.joined > 0;
  useEffect(() => {
    if (!leading || !ready) return undefined;
    const ms = closesIn(together, voteNow, serverNow(), votedNow, now.joined);
    if (ms === null) return undefined;
    const tm = window.setTimeout(() => doRef.current.close(), ms);
    return () => window.clearTimeout(tm);
  }, [leading, ready, together?.auto, open?.index, open?.closed, open?.deadline, everyone]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = held || !leading || !ready || session.state === 'finished' ? null : autoMove(together, stepNow, voteNow, narrated, config !== null && partAt + 1 < config.parts.length);
  const [moveAt, setMoveAt] = useState<number | null>(null);
  useEffect(() => {
    if (move === null) { setMoveAt(null); return undefined; }
    setMoveAt(Date.now() + move.after * 1000);
    const tm = window.setTimeout(() => { setMoveAt(null); doRef.current.move(); }, move.after * 1000);
    return () => window.clearTimeout(tm);
  }, [move?.key, move?.after]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * 2026-12-21 (Eigentümer: „to start it from scratch, the story") — DIE GANZE STUNDE VON VORN: der erste Teil, ein neuer Spieler ohne
   * Stelle, Werte und Wege des vorigen Durchgangs; eine offene Abstimmung schliesst still. Der eigene Fortschritt des Leiters spielt in
   * einer Stunde nie mit (`learner={null}`); was die Schüler gelernt haben, bleibt ihnen.
   */
  const restart = () => {
    sentLast.current = null;
    following.current = null;
    pendingJump.current = null;
    wanted.current = null;
    looking.current = null;
    chapterOrder.current.clear();
    setDecide(null);
    setJump(null);
    setFollowAt(null);
    setHeld(false);
    setStepNow(null);
    void run(async () => {
      if (open !== null && !open.closed) await closeVote(open, true);
      restarting.current = true;
      setPartAt(0);
      setPass((n) => n + 1);
    });
  };

  const save: LessonEngine['save'] = (next) => {
    const from = parts === undefined ? draftRef.current ?? now.config : config;
    if (from === null) return;
    /*
      In the class: what the pupils' devices show was perhaps said after the last config — it goes on holding (`followNow`). Never said:
      it stays unsaid, and the big screen goes on deciding.
    */
    const pupils = from.follow === true ? followNow(opened).pupilsSaid : null;
    const merged: LessonConfig = { ...from, ...(pupils === null ? {} : { pupils }), ...next };
    if (next.showVotes !== undefined) setShowVotes(next.showVotes);
    if (next.thresholds !== undefined) { setThresholds(next.thresholds); try { localStorage.setItem(THRESHOLDS, JSON.stringify(next.thresholds)); } catch { /* nur jetzt */ } }
    if (parts !== undefined) return;
    draftRef.current = merged;
    setDraft(merged);
    void run(() => send('config', merged));
  };

  /* -- Was gerade dran ist: die laufende Abstimmung, ihre Verteilung, der Hinweis, die Entscheidung ---------------------- */
  const given = open === null ? [] : answersOf(open.index);
  const qTally = open !== null && open.kind === 'question' && open.card !== undefined ? tallyQuestion(open.card, given, open.data ?? null, seedOf(open.index)) : null;
  const pTally = open !== null && open.kind !== 'question' && open.options !== undefined ? tallyPoll(open.options.length, given, open.options.flatMap((o, i) => (o.open ? [i] : [])), seedOf(open.index)) : null;
  /** Die Antwort der Klasse nehmen (von Hand oder von selbst). */
  const take = () => {
    if (open === null || !open.closed) return;
    if (open.kind === 'question') { if (qTally?.answer != null) setDecide({ step: open.step, at: stamp(), given: qTally.answer.given }); return; }
    const exit = pTally?.winner == null ? undefined : open.options?.[pTally.winner]?.exit;
    if (exit !== undefined) setDecide({ step: open.step, at: stamp(), exit });
  };
  const nextPart = () => { setDecide(null); setPartAt((n) => n + 1); };
  const choose = (exit: string) => { if (stepNow !== null && stepNow.kind !== 'end') setDecide({ step: stepNow.step, at: stamp(), exit }); };
  const close = () => { if (open !== null && !open.closed) void run(() => closeVote(open)); };
  doRef.current = {
    close,
    move: () => {
      if (move === null || stepNow === null) return;
      if (move.do === 'part') { nextPart(); return; }
      if (move.do === 'take') { take(); return; }
      if (stepNow.kind === 'end') return;
      setDecide({ step: stepNow.step, at: stamp(), ...(move.do === 'exit' ? { exit: move.exit } : { next: true as const }) });
    }
  };
  /* Die Abstimmung gehört zum Schritt dieses Spielers — oder zu dem, an dem die Klasse steht (ein Gerät, das noch nicht dort ist). */
  const atStep = open !== null && ((stepNow !== null && stepNow.kind !== 'end' && open.step === stepNow.step) || (latestStep !== null && latestStep.kind !== 'end' && latestStep.step === open.step));
  const advice = qTally === null || qTally.votes === 0 ? null : adviceOf(qTally.share, thresholds);
  const lastShow = lastOf(steps.filter((s) => s.kind === 'show' && s.flow === flow?.id));
  const kept = stepNow !== null && stepNow.kind === 'chapters' ? orders.get(stepNow.step) ?? chapterOrder.current.get(stepNow.step) : undefined;
  const nextByOrder = kept === undefined || stepNow === null || stepNow.kind !== 'chapters' ? null : kept.map((i) => stepNow.options[i]).find((o) => o !== undefined && o.open) ?? null;

  /* -- 2026-12-26: led with one thumb (the desk) --------------------------------------------------------------------------------- */

  /**
   * NEXT, wherever the lesson stands: a slide turns; a vote is closed quietly and the story goes on by the answer of the class (nobody
   * answered: as after a right one); at a choice the way with the most votes, else the first open one; at the end the next story.
   */
  const forward = () => {
    if (stepNow === null || config === null) return;
    if (stepNow.kind === 'end') { if (partAt + 1 < config.parts.length) nextPart(); return; }
    const here = open !== null && open.step === stepNow.step ? open : null;
    const at = stamp();
    if (stepNow.kind === 'question') {
      const answer = here === null || qTally === null || qTally.votes === 0 ? null : qTally.answer;
      setDecide({ step: stepNow.step, at, ...(answer === null ? { exit: 'right' } : { given: answer.given }) });
      return;
    }
    if (stepNow.kind === 'choice' || stepNow.kind === 'chapters') {
      const voted = here !== null && pTally !== null && pTally.votes > 0 && pTally.winner !== null ? here.options?.[pTally.winner]?.exit : undefined;
      const exit = voted ?? nextByOrder?.exit ?? stepNow.options.find((o) => o.open)?.exit;
      setDecide({ step: stepNow.step, at, ...(exit === undefined ? { next: true as const } : { exit }) });
      return;
    }
    const exit = stepNow.kind === 'other' ? passExit(stepNow) : null;
    setDecide({ step: stepNow.step, at, ...(exit === null ? { next: true as const } : { exit }) });
  };

  /** The step the class stands on once more (after the map): no new vote. */
  const resend = () => {
    const step = stepNow;
    if (step === null || !synced.current) return;
    const at = stamp();
    ownAts.current.add(at);
    void run(() => send('step', eventOf(step, at, false)));
  };

  /*
    A device that has just opened the lesson (or gone on with it) is synced before its player has reached the step of the class: a tap in
    between spoke of the step the player still stood on, and nobody heard it. It is owed instead, and done on arrival.
  */
  const [owed, setOwed] = useState<'forward' | 'resend' | null>(null);
  const onTheWay = (): number => (following.current === null ? 0 : Math.max(0, following.current.until - Date.now()));
  const acts = { forward, resend };
  const actsRef = useRef(acts);
  actsRef.current = acts;
  const onArrival = (what: 'forward' | 'resend') => { if (onTheWay() > 0 || reported.current !== stepNow) setOwed(what); else acts[what](); };
  useEffect(() => {
    if (owed === null) return undefined;
    const pay = () => { setOwed(null); actsRef.current[owed](); };
    const left = onTheWay();
    /* Reported, not drawn yet: the next pass, with the new `stepNow`, pays. */
    if (left === 0) { if (reported.current === stepNow) pay(); return undefined; }
    const tm = window.setTimeout(pay, left + 20);
    return () => window.clearTimeout(tm);
  }, [owed, stepNow]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (target: StepTarget) => {
    if (config === null || !synced.current) return;
    setOwed(null);
    const key = stepKeyOf({ kind: 'show', flow: target.flow, step: target.step });
    if (target.exit === undefined && stepNow !== null && stepKeyOf(stepNow) === key) { resend(); return; }
    sentLast.current = null;
    wanted.current = target.exit === undefined ? key : null;
    looking.current = target.exit === undefined ? key : null;
    travel(target, partOfStep(config.parts, target.flow, partAt) ?? partAt);
    /* The player landed somewhere else (a step that leads on by itself): what it shows now goes to the class. */
    const aim = following.current;
    window.setTimeout(() => {
      if (aim === null || following.current !== aim) return;
      following.current = null;
      if (stepRef.current !== null) onStepRef.current(stepRef.current);
    }, FOLLOW_GRACE);
  };

  const backStep = useMemo(() => backOf(passSteps(opened)), [opened]);
  const back = () => { if (backStep !== null) goTo({ flow: backStep.flow, step: backStep.step }); };
  const skip = (key: string, on: boolean) => {
    const had = (parts === undefined ? draftRef.current ?? now.config : config)?.skipped ?? [];
    save({ skipped: on ? [...had.filter((k) => k !== key), key] : had.filter((k) => k !== key) });
  };
  const pause = () => { void run(async () => { if (open !== null && !open.closed) await closeVote(open, true); await setSessionState(session.sessionId, 'paused'); }); };
  const goOn = () => { void run(async () => { await setSessionState(session.sessionId, 'running'); }); };

  const playerKey = `${partAt}:${flow?.id ?? 'q'}:${pass}`;
  const player = config === null || content === null || cards === undefined ? null
    : part !== undefined && !isFlowPart(part)
      ? <QuestionsRound key={`${partAt}:q:${pass}`} part={part} index={partAt} cards={roundCards ?? []} name={partName(part)} lesson={lesson}
        order={open === null ? undefined : questionOf(opened, open.index)?.order} follow={followAt !== null && followAt.part === partAt ? followAt : null} />
      : flow === undefined ? <p className="wk-error">{t('cogitaViewsStats.sess.noFlow')}</p>
      : <FlowPlayer key={playerKey} flow={flow} content={content} learner={null} gate={false} onStoryRestart={restart} jumpTo={jump} lesson={lesson} />;

  return {
    /* `Hush` stands after the player: its effect runs when the sound of the story has just been set up. */
    player: quiet && player !== null ? <>{player}<Hush key={`hush:${playerKey}`} /></> : player,
    now, config, loaded: cards !== undefined && content !== null, content, part, partAt, flow, partName, nextPart, stepNow, latestStep, steps, synced: synced.current,
    open, atStep, given, qTally, pTally, advice, lastShow, nextByOrder,
    close, again: () => { if (open?.card !== undefined) void run(() => openQuestion(open.step, open.card!, open.data ?? null, open.round + 1, open.predict === true)); },
    take, choose, forward: () => onArrival('forward'), goTo, backStep, back, resend: () => onArrival('resend'), skipped, skip, restart, pause, goOn,
    together, held, hold: setHeld, narrated, moveAt, thresholds, showVotes, save, busy, failed, run
  };
}

/** The player is not seen: what it would play is not heard either (`ui/geo/placePause.ts`, as while a map lies over a story). */
function Hush() {
  useEffect(() => holdSounds(), []);
  return null;
}

/* -- Pfad und Turm: die Fragen eines Turms nacheinander (I11) -------------------------------------------------------------- */

/**
 * 2026-11-22 (I11) — DIE KLASSE BEANTWORTET DIE FRAGEN EINES TURMS GEMEINSAM: Frage für Frage dieselbe Abstimmung wie in einer
 * Erzählung (der Leiter sieht die Verteilung, schliesst, nimmt die Antwort der Klasse oder geht weiter). Der Teil meldet sich wie
 * der Spieler (`onStep`), so tragen Leinwand, Klasse und Fortschritt der Schüler ihn ohne eigene Wege.
 */
function QuestionsRound({ part, index, cards, name, lesson, order, follow }: {
  part: LessonQuestionsPart; index: number; cards: readonly Card[]; name: string; lesson: LessonLink;
  /** The order of the options in the vote that is open (it fits only its own question, `letters.ts`). */
  order: unknown;
  /** 2026-12-06 — die Frage, an der die Klasse steht (ein anderes Gerät des Leiters ging weiter): hierhin. */
  follow: { readonly at: number; readonly stamp: number } | null;
}) {
  const t = useT();
  const { lib } = useCtx();
  const list = useMemo(() => part.questions.map((k) => cards.find((c) => c.key === k)).filter((c): c is Card => c !== undefined), [part, cards]);
  const [at, setAt] = useState(Math.min(follow?.at ?? 0, list.length));
  useEffect(() => { if (follow !== null) setAt(Math.min(follow.at, list.length)); }, [follow?.stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  const flowId = `~questions:${index}`;
  const stepId = (i: number) => `~q${i}`;
  const card = list[at];
  /* Jede Frage wird angesagt (eine Abstimmung öffnet sich); nach der letzten das Ende des Teils. */
  useEffect(() => {
    if (card === undefined) { lesson.onStep({ kind: 'end', flow: flowId }); return; }
    lesson.onStep({ kind: 'question', flow: flowId, step: stepId(at), card, data: lib.entity(card.question)?.data ?? null });
  }, [at, card?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  /* „Antwort der Klasse übernehmen" führt hier zur nächsten Frage. */
  useEffect(() => {
    if (lesson.decide !== null && lesson.decide.step === stepId(at)) setAt((n) => n + 1);
  }, [lesson.decide]); // eslint-disable-line react-hooks/exhaustive-deps
  if (list.length === 0) return <p className="cg-muted" data-lesson-round="empty">{t('cogitaLesson.round.none', { name })}</p>;
  return (
    <section className="cg-lesson-round" data-lesson-round={index} data-lesson-round-at={at}>
      <p className="cg-muted">{card === undefined ? t('cogitaLesson.round.done', { name }) : t('cogitaLesson.round.of', { n: at + 1, all: list.length, name })}</p>
      {card !== undefined && (
        <>
          <div className="cg-prompt"><PromptText card={card} /></div>
          {(card.answer.form === 'one' || card.answer.form === 'many') && (
            <ol className="cg-lesson-options" type="A">
              {inVoteOrder(card, order, card.answer.options).map((o, i) => <li key={i}><RichText text={o} /></li>)}
              {card.answer.form === 'many' && <li className="is-none" data-lesson-none="">{t('cogitaLearn.choice.none')}</li>}
            </ol>
          )}
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" onClick={() => setAt((n) => n + 1)} data-lesson-round-next="">
              {at + 1 < list.length ? t('cogitaLesson.round.next') : t('cogitaLesson.round.finish')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
