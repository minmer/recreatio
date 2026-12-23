/**
 * 2026-11-22 (Part B, class) — DIE STUNDE: eine Erzählung, die die Klasse zusammen geht.
 *
 * Der Leiter spielt sie mit dem Spieler eines Lernenden (`FlowPlayer`, ohne eigenen Fortschritt: seine Antworten zählen
 * nicht für ihn). Jeder Schritt geht versiegelt an die Klasse (`step`); eine Frage, eine Wahl (Gabelung) und Kapitel
 * (welches Thema zuerst) öffnen eine Abstimmung (`question` / `poll`), jede und jeder stimmt einzeln (`answer`, versiegelt
 * für die Przyjęcia des Bereichs — nur der Leiter öffnet sie). Der Leiter sieht die Verteilung sofort, mit den benannten
 * Fehlern (`tags` der Frage) und einem Hinweis (≥ 70 % weiter, 30–70 % Nachbarn und zweite Runde, < 30 % zurück zur Folie
 * — einstellbar). Schliessen deckt auf (`reveal` / `pollend`); die Antwort der Klasse führt die Erzählung weiter, wie die
 * eines Lernenden (sie wählt `wrong:<tag>`, sie steht im Lauf für „session"/„lastAnswer").
 *
 * Die Leinwand (`LessonScreen`, „…/ekran") folgt den Ereignissen: Folie, Frage, wie viele gestimmt haben, die Verteilung —
 * nie Namen. Wer die Verteilung sieht, stellt der Leiter ein (nur er · die Klasse nach dem Schliessen · live).
 *
 * 2026-12-21 — `config.together` (`together.ts`): eine Uhr je Frage, bei Gleichstand oder ohne Stimme das Los, und auf Wunsch geht die
 * Stunde von selbst weiter (nur in dem Tab, der führt).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { Loading } from '../../ui/Loading';
import { AnswerInput, answerText, givenText, RichText, Verdict } from '../CardFace';
import { CalcScope, CalcWay } from '../calc/calcHost';
import { PromptText } from '../contest/ContestBits';
import { checkCard } from '../cards';
import { inScreenOrder, type Card } from '../cardBasics';
import { contentOfLibrary, EntityView, FlowPlayer } from '../FlowPlayer';
import { setSessionState, stripCard, type SessionRow } from '../live';
import type { PublicEntity } from '../publish';
import { serverNow, useServerClock, useTick } from '../contest/clock';
import { MediaImage } from '../media/MediaImage';
import { bodies, lastOf, type Opened } from '../sessionEvents';
import { useAsync, useBusy, useCtx } from '../ui';
import { smallEntity, type LessonDecision, type LessonLink, type LessonOption, type LessonStep, type StepScene } from './lessonStep';
import { autoMove, closesIn } from './together';
import { TogetherFields, VoteClock } from './TogetherFields';
import {
  adviceOf, isFlowPart, readLessonConfig, tallyPoll, tallyQuestion, type Bar, type LessonConfig, type LessonPart, type LessonQuestionsPart, type PickedBy, type ShowVotes, type Thresholds, type Vote
} from './lessonTally';
import { linesHeat } from '../reading/linesHeat';
import { LinesHeat } from '../reading/LinesHeatView';
import { chapterOrders, partOfStep, roundAtOf, shouldFollow, stepDecision, stepKeyOf, streamSteps, streamVotes, type StreamStep, type StreamVote } from '../hostSync';
import { LessonFit } from './LessonFit';
import { lessonLookupCards } from '../classSession/sessionModel';
import './lesson.css';

/** 2026-11-22 (Homer-Einheit) — eine Lektüre-Frage, deren Antworten sich als Wärmekarte je Zeile zeigen lassen. */
const heatForm = (card: Card): boolean => card.answer.form === 'lines' || card.answer.form === 'span';

/* -- Die Ereignisse einer Stunde (dieselben Arten wie im Quiz, wo es geht: `question`, `answer`, `reveal`) --------------- */

interface LessonQuestionEvent {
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
}

interface LessonPollEvent {
  readonly index: number;
  readonly round: number;
  readonly step: string;
  readonly kind: 'choice' | 'chapters';
  readonly title: string | null;
  readonly options: readonly LessonOption[];
  readonly deadline?: number;
  readonly seconds?: number;
}

/** 2026-12-21 — womit die Geschichte weitergeht und warum (die meisten Stimmen, das Los). */
interface PickedEvent { readonly label: string; readonly by: PickedBy }

interface LessonStepEvent {
  readonly at: number;
  readonly flow: string;
  readonly step: string;
  readonly kind: LessonStep['kind'];
  readonly title: string | null;
  readonly entity: PublicEntity | null;
  readonly scene?: StepScene;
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

interface PollEndEvent {
  readonly index: number;
  readonly winner: number | null;
  readonly order: readonly number[];
  readonly counts?: readonly number[];
  readonly votes: number;
  readonly by?: PickedBy;
}

interface TallyEvent {
  readonly index: number;
  readonly votes: number;
  readonly counts: readonly number[];
  /** 2026-11-22 (Homer-Einheit) — Lektüre: die Wärmekarte je Zeile, live. */
  readonly heat?: readonly number[];
}

interface AnswerEvent { readonly participant: string; readonly index: number; readonly given: unknown; readonly at: number }

export type Send = (kind: string, body: unknown, plain?: { readonly kind: string; readonly body: unknown }) => Promise<void>;

const THRESHOLDS = 'recreatio:cogita:lesson-thresholds';
const keptThresholds = (fallback: Thresholds): Thresholds => {
  try { const v = JSON.parse(localStorage.getItem(THRESHOLDS) ?? 'null') as Thresholds | null; return v !== null && typeof v.high === 'number' && typeof v.low === 'number' ? v : fallback; } catch { return fallback; }
};

/* -- Die Balken (Leiter, Leinwand, Klasse): je Möglichkeit wie viele, richtig markiert, ohne Namen ------------------ */

export function TallyBars({ bars, votes, form, reveal, tags }: {
  bars: readonly Bar[];
  votes: number;
  form?: string;
  /** Die richtige Möglichkeit zeigen (nach dem Schliessen). */
  reveal: boolean;
  tags?: readonly { readonly tag: string; readonly count: number }[];
}) {
  const t = useT();
  const labelOf = (b: Bar, i: number): string => {
    if (b.key === 'rest') return t('cogitaLesson.bars.rest');
    if (form === 'truefalse') return b.key === 'true' ? t('cogitaViewsStats.sess.true') : t('cogitaViewsStats.sess.false');
    return b.label === '' ? String.fromCharCode(65 + i) : b.label;
  };
  return (
    <div className="cg-lesson-bars" data-lesson-bars={bars.length} data-lesson-votes={votes}>
      <ul>
        {bars.map((b, i) => {
          const pct = votes === 0 ? 0 : Math.round((b.count / votes) * 100);
          return (
            <li key={b.key} className={reveal ? (b.correct ? 'is-right' : 'is-wrong') : ''} data-lesson-bar={b.key} data-lesson-label={b.label} data-lesson-count={b.count}>
              <span className="cg-lesson-bar-label"><span className="cg-lesson-letter">{String.fromCharCode(65 + i)}</span> <TexText text={labelOf(b, i)} />{reveal && b.correct && <span className="cg-lesson-ok"> ✓</span>}</span>
              <svg className="cg-lesson-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width={pct} height="8" rx="1" /></svg>
              <span className="cg-lesson-bar-n">{t('cogitaLesson.bars.count', { count: b.count, pct })}</span>
              {reveal && b.tag !== undefined && <span className="cg-lesson-tag" data-lesson-tag={b.tag}>{t('cogitaLesson.bars.error', { tag: b.tag })}</span>}
            </li>
          );
        })}
      </ul>
      {tags !== undefined && tags.length > 0 && (
        <p className="cg-muted" data-lesson-tags="">{t('cogitaLesson.bars.errors', { list: tags.map((x) => t('cogitaLesson.bars.errorN', { tag: x.tag, count: x.count })).join(' · ') })}</p>
      )}
    </div>
  );
}

/** Die Balken einer Abstimmung über Wege oder Themen. */
function PollBars({ options, counts, votes, winner }: { options: readonly LessonOption[]; counts: readonly number[]; votes: number; winner: number | null }) {
  const bars: Bar[] = options.map((o, i) => ({ key: o.exit, label: o.label, count: counts[i] ?? 0, correct: winner === i }));
  return <TallyBars bars={bars} votes={votes} reveal={winner !== null} />;
}

/* -- Was gerade dran ist, aus den Ereignissen ------------------------------------------------------------------------ */

interface LessonNow {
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

/* -- Der Leiter ----------------------------------------------------------------------------------------------------- */

interface OpenVote {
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

/**
 * 2026-12-06 — DER LEITER AUF JEDEM GERÄT: alles, was das Feld des Leiters zeigt, kommt aus dem Strom (`hostSync.ts`) — die offene
 * Abstimmung mit ihrer Runde, ob sie geschlossen ist, die Kapitelfolgen, die gezeigten Folien. Öffnet ein zweites Gerät (oder dasselbe
 * nach dem Neuladen) die Stunde, springt sein Spieler an den Schritt der Klasse, statt den eigenen Anfang zu senden; geht ein anderes
 * Gerät weiter, folgt es. So kann jedes Gerät des Kontos weiterführen — die jüngste Handlung gilt.
 */
export function LessonHost({ session, opened, send, parts, onPartsDone, ready = true, leading = true, onLead }: {
  /** 2026-12-21 — dieser Tab macht die selbsttätigen Schritte (Uhr, von selbst weiter); sonst `onLead`: „Prowadź stąd". */
  leading?: boolean;
  onLead?: () => Promise<void>;
  session: SessionRow;
  opened: readonly Opened[];
  send: Send;
  /** Der ganze Strom ist da und geöffnet (`useEvents`). */
  ready?: boolean;
  /**
   * 2026-11-22 (Homer) — EIN GEMEINSAMER ETAP EINER EINHEIT (`unit/UnitHost.tsx`): diese Teile statt der Einstellung der Sitzung;
   * am Ende `onPartsDone` statt des Endes der Stunde; die Einstellungen ändern nur dieses Gerät (die Einstellung trägt die Einheit).
   */
  parts?: readonly LessonPart[];
  onPartsDone?: () => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const now = lessonNow(opened);
  const config: LessonConfig | null = parts === undefined ? now.config
    : { title: '', showVotes: 'after', thresholds: { high: 0.7, low: 0.3 }, ...(now.config ?? {}), parts };
  const cardSet = useAsync(() => lib.cards('flow'), [lib, lib.revision]);
  const cards = cardSet?.cards;
  /* 2026-12-11 (P7, DECISIONS P4-5) — die Schlüssel der Fragen-Teile auch unter den Klassenfragen (`scope: "class"`) der Zajęcia; die Abläufe bekommen nur Basiskarten. */
  const roundCards = useMemo(() => (cardSet == null ? null : lessonLookupCards(cardSet)), [cardSet]);
  const content = useMemo(() => (cards == null ? null : contentOfLibrary(lib, cards)), [lib, cards]);
  const together = config?.together;
  useServerClock();
  /** Das Los dieser Abstimmung (auf jedem Gerät des Leiters dasselbe) — eine Stunde von früher: keines. */
  const seedOf = (index: number): string | undefined => (together === undefined ? undefined : `${session.sessionId}:${index}`);
  const deadlineNow = () => (together === undefined || together.seconds <= 0 ? {} : { deadline: Math.round(serverNow() + together.seconds * 1000), seconds: together.seconds });
  const [held, setHeld] = useState(false);
  const [narrated, setNarrated] = useState(false);
  const [partAt, setPartAt] = useState(0);
  /** 2026-12-21 — der Durchgang der Klasse: „Zacznij od początku" stellt einen neuen Spieler hin (nichts bleibt vom vorigen). */
  const [pass, setPass] = useState(0);
  const [askRestart, setAskRestart] = useState(false);
  const [decide, setDecide] = useState<LessonDecision | null>(null);
  const [jump, setJump] = useState<{ step: string; at: number; exit?: string } | null>(null);
  const [thresholds, setThresholds] = useState<Thresholds>(() => keptThresholds(config?.thresholds ?? { high: 0.7, low: 0.3 }));
  const [showVotes, setShowVotes] = useState<ShowVotes>(config?.showVotes ?? 'after');
  const [panel, setPanel] = useState(true);
  const [stepNow, setStepNow] = useState<LessonStep | null>(null);
  const { busy, failed, run } = useBusy();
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
  const [tick, setTick] = useState(0);
  const nextIndex = () => Math.max(-1, ...votes.current.map((v) => v.index), ...bodies<{ index: number }>(opened, 'question').map((q) => q.body.index), ...bodies<{ index: number }>(opened, 'poll').map((p) => p.body.index)) + 1;
  const fromStream = useMemo(() => streamVotes(opened), [opened]);
  const steps = useMemo(() => streamSteps(opened), [opened]);
  const orders = useMemo(() => chapterOrders(opened), [opened]);
  const latestStep: StreamStep | null = lastOf(steps) ?? null;
  const toOpen = (v: StreamVote): OpenVote => {
    const card = v.cardKey === null || content === null ? undefined : content.card(v.cardKey) ?? roundCards?.find((c) => c.key === v.cardKey) ?? undefined;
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
  const answersOf = (index: number): Vote[] => bodies<AnswerEvent>(opened, 'answer').filter((a) => a.body.index === index).map((a) => ({ participant: a.body.participant, given: a.body.given, at: a.body.at }));
  const chapterOrder = useRef(new Map<string, readonly number[]>());

  const part = config?.parts[partAt];
  const flow = content === null || !isFlowPart(part) ? undefined : content.flow(part.flow);
  /* 2026-12-06 — ein Sprung zum Schritt der Klasse, der auf den Wechsel des Teils wartet (der neue Spieler nimmt ihn statt seines Anfangs). */
  const pendingJump = useRef<{ step: string; at: number } | null>(null);
  /* Beginnt die Erzählung nicht am Anfang (ein Weg ab einer Gabelung, ein Pfad): dorthin, sobald der Spieler steht. */
  useEffect(() => {
    if (pendingJump.current !== null) { setJump(pendingJump.current); pendingJump.current = null; return; }
    /* 2026-11-22 (I11) — der Anfang der Erzählung selbst ist kein Sprung (er käme sonst nach dem ersten „Dalej" zurück). */
    if (isFlowPart(part) && part.start !== undefined && (part.start.step !== flow?.start || part.start.exit !== undefined)) setJump({ step: part.start.step, at: Date.now(), ...(part.start.exit === undefined ? {} : { exit: part.start.exit }) });
  }, [partAt, flow?.id, pass]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-11-22 (I11) — der Name eines Teils: die Erzählung, oder der Turm, dessen Fragen die Klasse gemeinsam beantwortet. */
  const partName = (p: LessonPart | undefined): string => {
    if (p === undefined) return '';
    if (isFlowPart(p)) return content?.flow(p.flow)?.name ?? '';
    const e = p.tower === undefined ? undefined : lib.entity(p.tower);
    return e === undefined ? t('cogitaLesson.round.questions', { count: p.questions.length }) : t('cogitaLesson.round.tower', { name: lib.label(e) });
  };

  const closeVote = async (v: OpenVote, quiet = false) => {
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
        await send('reveal', { index: v.index, card: v.card, answered: tally.votes, correct: tally.correct, scores: [], teams: [], round: v.round, ...(by === undefined || quiet ? {} : { picked: { label, by } }), ...(showVotes === 'never' || quiet ? {} : { tally: lite }) } satisfies LessonRevealEvent);
      } else if (v.options !== undefined) {
        const pt = tallyPoll(v.options.length, given, v.options.flatMap((o, i) => (o.open ? [i] : [])), seedOf(v.index));
        if (v.kind === 'chapters') chapterOrder.current.set(v.step, pt.order);
        await send('pollend', { index: v.index, winner: pt.winner, order: pt.order, votes: pt.votes, ...(pt.by === undefined ? {} : { by: pt.by }), ...(showVotes === 'never' || quiet ? {} : { counts: pt.counts }) } satisfies PollEndEvent);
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
    await send('question', { index, total: 0, card: stripCard(card), startedAt: Date.now(), deadline: null, ...deadlineNow(), round, step, lesson: true, ...(predict ? { predict: true as const } : {}) } satisfies LessonQuestionEvent,
      { kind: 'slot', body: { index, form: card.answer.form, count: card.answer.form === 'one' || card.answer.form === 'many' ? card.answer.options.length : card.answer.form === 'truefalse' ? 2 : 0 } });
  };
  const openPoll = async (step: string, kind: 'choice' | 'chapters', title: string | null, options: readonly LessonOption[], round: number) => {
    const index = nextIndex();
    votes.current = [...votes.current, { index, round, step, kind, options, title, closed: false }];
    setTick((n) => n + 1);
    if (session.state === 'lobby') await setSessionState(session.sessionId, 'running');
    await send('poll', { index, round, step, kind, title, options, ...deadlineNow() } satisfies LessonPollEvent, { kind: 'slot', body: { index, form: 'poll', count: options.length } });
  };

  /* Ein neuer Schritt im Spieler: an die Klasse; eine Frage, eine Wahl, Kapitel öffnen eine Abstimmung. */
  const sendStep = (step: LessonStep) => {
    sentLast.current = stepKeyOf(step);
    const at = Date.now();
    ownAts.current.add(at);
    void run(async () => {
      const was = open;
      if (was !== null && !was.closed && (step.kind === 'end' || was.step !== step.step)) await closeVote(was, true);
      if (step.kind === 'end') { await send('step', { at, flow: step.flow, step: '', kind: 'end', title: null, entity: null } satisfies LessonStepEvent); return; }
      const title = step.kind === 'show' || step.kind === 'choice' || step.kind === 'chapters' ? step.title : null;
      await send('step', { at, flow: step.flow, step: step.step, kind: step.kind, title, entity: step.kind === 'show' ? smallEntity(step.entity) : null, ...(step.kind === 'show' && step.scene !== undefined ? { scene: step.scene } : {}) } satisfies LessonStepEvent);
      if (step.kind === 'question') await openQuestion(step.step, step.card, step.data, 1, step.predict === true);
      if ((step.kind === 'choice' || step.kind === 'chapters') && step.options.filter((o) => o.open).length >= 2) await openPoll(step.step, step.kind, step.title, step.options, 1);
    });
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
      if (s.flow.startsWith('~questions:')) setFollowAt({ part: p, at: Number.MAX_SAFE_INTEGER, stamp: Date.now() });
      if (p !== partAt) { setDecide(null); setPartAt(p); }
      setStepNow({ kind: 'end', flow: s.flow });
      return;
    }
    following.current = { key: stepKeyOf(s), until: Date.now() + FOLLOW_GRACE };
    const q = roundAtOf(s.step);
    const target = { step: s.step, at: Date.now() };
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
    if (restarting.current && synced.current) { restarting.current = false; sendStep(step); return; }
    const f = following.current;
    if (f !== null && (key === f.key || Date.now() > f.until)) following.current = null;
    const d = stepDecision({ synced: synced.current, key, latest: latestRef.current === null ? null : stepKeyOf(latestRef.current), sentLast: sentLast.current, following: following.current?.key ?? null });
    if (d === 'wait') { waiting.current = true; return; }
    if (d === 'send') sendStep(step);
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
      const fresh = latestStep === null || (!ours && parts !== undefined);
      if (fresh && waiting.current && stepRef.current !== null) { waiting.current = false; sendStep(stepRef.current); }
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
  const lesson = useMemo(() => ({ onStep: (s: LessonStep) => onStepRef.current(s), decide, onNarrated: setNarrated, holds }), [decide, holds]);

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
  const restartAll = () => {
    setAskRestart(false);
    sentLast.current = null;
    following.current = null;
    pendingJump.current = null;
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

  const saveSettings = (next: { showVotes?: ShowVotes; thresholds?: Thresholds; together?: LessonConfig['together'] }) => {
    if (config === null) return;
    const merged = { ...config, ...next };
    if (next.showVotes !== undefined) setShowVotes(next.showVotes);
    if (next.thresholds !== undefined) { setThresholds(next.thresholds); try { localStorage.setItem(THRESHOLDS, JSON.stringify(next.thresholds)); } catch { /* nur jetzt */ } }
    if (parts === undefined) void run(() => send('config', merged));
  };

  if (config === null) return <p className="wk-error">{t('cogitaLesson.host.noConfig')}</p>;
  if (cards === undefined || content === null) return <Loading label={t('cogitaLesson.host.loading')} />;

  /* -- Das Feld des Leiters: wer da ist, die laufende Abstimmung, ihre Verteilung, der Hinweis, die Entscheidung ------ */
  void tick;
  const given = open === null ? [] : answersOf(open.index);
  const qTally = open !== null && open.kind === 'question' && open.card !== undefined ? tallyQuestion(open.card, given, open.data ?? null, seedOf(open.index)) : null;
  const pTally = open !== null && open.kind !== 'question' && open.options !== undefined ? tallyPoll(open.options.length, given, open.options.flatMap((o, i) => (o.open ? [i] : [])), seedOf(open.index)) : null;
  /** Die Antwort der Klasse nehmen (von Hand oder von selbst). */
  const take = () => {
    if (open === null || !open.closed) return;
    if (open.kind === 'question') { if (qTally?.answer != null) setDecide({ step: open.step, at: Date.now(), given: qTally.answer.given }); return; }
    const exit = pTally?.winner == null ? undefined : open.options?.[pTally.winner]?.exit;
    if (exit !== undefined) setDecide({ step: open.step, at: Date.now(), exit });
  };
  doRef.current = {
    close: () => { if (open !== null && !open.closed) void run(() => closeVote(open)); },
    move: () => {
      if (move === null || stepNow === null) return;
      if (move.do === 'part') { setDecide(null); setPartAt((n) => n + 1); return; }
      if (move.do === 'take') { take(); return; }
      if (stepNow.kind === 'end') return;
      setDecide({ step: stepNow.step, at: Date.now(), ...(move.do === 'exit' ? { exit: move.exit } : { next: true as const }) });
    }
  };
  /* Die Abstimmung gehört zum Schritt dieses Spielers — oder zu dem, an dem die Klasse steht (ein Gerät, das noch nicht dort ist). */
  const atStep = open !== null && ((stepNow !== null && stepNow.kind !== 'end' && open.step === stepNow.step) || (latestStep !== null && latestStep.kind !== 'end' && latestStep.step === open.step));
  const advice = qTally === null || qTally.votes === 0 ? null : adviceOf(qTally.share, thresholds);
  const lastShow = lastOf(steps.filter((s) => s.kind === 'show' && s.flow === flow?.id));
  const kept = stepNow !== null && stepNow.kind === 'chapters' ? orders.get(stepNow.step) ?? chapterOrder.current.get(stepNow.step) : undefined;
  const nextByOrder = kept === undefined || stepNow === null || stepNow.kind !== 'chapters' ? null : kept.map((i) => stepNow.options[i]).find((o) => o !== undefined && o.open) ?? null;

  const side = (
    <aside className="cg-lesson-side" aria-label={t('cogitaLesson.host.panel')} data-lesson-panel="">
      <p className="cg-row-between"><strong>{t('cogitaLesson.host.joined', { count: now.joined })}</strong>
        <button type="button" className="wk-link-btn" onClick={() => setPanel(false)}>{t('cogitaLesson.host.hidePanel')}</button></p>
      {together?.auto === true && (
        <p className="cg-row-between" data-lesson-auto={held ? 'held' : moveAt === null ? 'waits' : 'runs'}>
          <span>{held ? t('cogitaLesson.together.held') : moveAt !== null ? <AutoClock at={moveAt} /> : narrated ? t('cogitaLesson.together.narrated') : t('cogitaLesson.together.waits')}</span>
          <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => setHeld(!held)} data-lesson-hold="">{held ? t('cogitaLesson.together.resume') : t('cogitaLesson.together.hold')}</button>
        </p>
      )}
      {!leading && onLead !== undefined && (together?.auto === true || (together?.seconds ?? 0) > 0) && (
        <p className="cg-muted">{t('cogitaViewsStats.sess.leadElsewhere')} <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(onLead)} data-lesson-lead="">{t('cogitaViewsStats.sess.leadTake')}</button></p>
      )}
      {open === null || !atStep ? <p className="cg-muted">{t('cogitaLesson.host.noVote')}</p> : (
        <div className="cg-lesson-vote" data-lesson-vote={open.index} data-lesson-round={open.round} data-lesson-closed={open.closed ? '1' : '0'}>
          <p className="cg-muted">{open.kind === 'question' ? t('cogitaLesson.host.voteQuestion', { round: open.round }) : open.kind === 'choice' ? t('cogitaLesson.host.voteWay') : t('cogitaLesson.host.voteOrder')}
            {' · '}{t('cogitaLesson.host.voted', { count: new Set(given.map((g) => g.participant)).size, total: now.joined })}</p>
          {!open.closed && open.deadline !== undefined && together !== undefined && <VoteClock closesAt={open.deadline} seconds={Math.max(1, together.seconds)} />}
          {qTally !== null && <TallyBars bars={qTally.bars} votes={qTally.votes} form={open.card?.answer.form} reveal={open.closed} tags={qTally.tags} />}
          {open.card !== undefined && heatForm(open.card) && <LinesHeat card={open.card} counts={linesHeat(open.card, given.map((g) => g.given))} reveal={open.closed} />}
          {pTally !== null && open.options !== undefined && <PollBars options={open.options} counts={pTally.counts} votes={pTally.votes} winner={open.closed ? pTally.winner : null} />}
          {qTally !== null && open.closed && open.card !== undefined && <p>{t('cogitaLesson.host.correctIs')} <TexText text={answerText(open.card)} /></p>}
          {qTally !== null && qTally.votes > 0 && (
            <p className="cg-lesson-share" data-lesson-share={Math.round(qTally.share * 100)}>{t('cogitaLesson.host.share', { pct: Math.round(qTally.share * 100) })}
              {qTally.answer !== null && <> · {qTally.answer.correct ? t('cogitaLesson.host.classRight') : t('cogitaLesson.host.classWrong')}</>}</p>
          )}
          {open.closed && <Picked picked={open.kind === 'question' ? (qTally?.answer?.by === undefined || open.card === undefined ? undefined : { by: qTally.answer.by, label: qTally.answer.given === null ? '' : givenTextSafe(open.card, qTally.answer.given) })
            : pTally?.by === undefined || pTally.winner === null ? undefined : { by: pTally.by, label: open.options?.[pTally.winner]?.label ?? '' }} />}
          {advice !== null && open.closed && <p className={`cg-lesson-advice is-${advice}`} data-lesson-advice={advice}>{t(`cogitaLesson.advice.${advice}`)}</p>}
          <div className="wk-actions">
            {!open.closed && <button type="button" className="wk-btn" disabled={busy} data-lesson-close="" onClick={() => void run(() => closeVote(open))}>{t('cogitaLesson.host.close')}</button>}
            {open.closed && open.kind === 'question' && open.card !== undefined && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-lesson-again="" onClick={() => void run(() => openQuestion(open.step, open.card!, open.data ?? null, open.round + 1, open.predict === true))}>{t('cogitaLesson.host.again')}</button>
            )}
            {open.closed && open.kind === 'question' && qTally?.answer != null && (
              <button type="button" className="wk-btn" disabled={busy} data-lesson-take="" onClick={take}>{t('cogitaLesson.host.takeAnswer')}</button>
            )}
            {open.closed && open.kind !== 'question' && pTally?.winner != null && open.options !== undefined && (
              <button type="button" className="wk-btn" disabled={busy} data-lesson-take="" onClick={take}>
                {t('cogitaLesson.host.takeChoice', { name: open.options[pTally.winner]!.label })}</button>
            )}
            {open.closed && advice === 'back' && lastShow !== undefined && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-lesson-back="" onClick={() => setJump({ step: lastShow.step, at: Date.now() })}>{t('cogitaLesson.host.backToSlide')}</button>
            )}
          </div>
        </div>
      )}
      {nextByOrder !== null && stepNow !== null && stepNow.kind === 'chapters' && (open === null || open.step !== stepNow.step || open.closed) && (
        <p><button type="button" className="wk-btn wk-btn-line" data-lesson-order="" onClick={() => setDecide({ step: stepNow.step, at: Date.now(), exit: nextByOrder.exit })}>{t('cogitaLesson.host.nextByOrder', { name: nextByOrder.label })}</button></p>
      )}
      {stepNow !== null && stepNow.kind === 'end' && (
        <div className="wk-actions">
          {partAt + 1 < config.parts.length
            ? <button type="button" className="wk-btn" data-lesson-next-part="" onClick={() => { setDecide(null); setPartAt((n) => n + 1); }}>{t('cogitaLesson.host.nextPart', { name: partName(config.parts[partAt + 1]) })}</button>
            : onPartsDone !== undefined ? <button type="button" className="wk-btn" data-lesson-parts-done="" onClick={onPartsDone}>{t('cogitaUnit.host.ledDone')}</button>
            : <button type="button" className="wk-btn" disabled={busy} data-lesson-finish="" onClick={() => void run(() => setSessionState(session.sessionId, 'finished'))}>{t('cogitaLesson.host.finish')}</button>}
        </div>
      )}
      {session.state !== 'finished' && (askRestart ? (
        <div data-lesson-restart-ask="">
          <p>{t('cogitaLesson.host.restartSays')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} onClick={restartAll} data-lesson-restart-yes="">{t('cogitaLesson.host.restartYes')}</button>
            <button type="button" className="wk-btn wk-btn-line" onClick={() => setAskRestart(false)}>{t('cogitaLesson.host.restartNo')}</button>
          </div>
        </div>
      ) : <p><button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setAskRestart(true)} data-lesson-restart="">{t('cogitaLesson.host.restart')}</button></p>)}
      <details className="cg-lesson-settings">
        <summary>{t('cogitaLesson.host.settings')}</summary>
        {parts === undefined && together !== undefined && <TogetherFields value={together} onChange={(next) => saveSettings({ together: next })} />}
        <label className="wk-field"><span>{t('cogitaLesson.host.showVotes')}</span>
          <select value={showVotes} data-lesson-show-votes="" onChange={(e) => saveSettings({ showVotes: e.target.value as ShowVotes })}>
            {(['after', 'live', 'never'] as const).map((v) => <option key={v} value={v}>{t(`cogitaLesson.showVotes.${v}`)}</option>)}
          </select>
        </label>
        <div className="cg-row">
          <label className="wk-field"><span>{t('cogitaLesson.host.high')}</span>
            <input type="number" min={0} max={100} value={Math.round(thresholds.high * 100)} onChange={(e) => saveSettings({ thresholds: { high: Math.min(1, Math.max(thresholds.low, Number(e.target.value) / 100)), low: thresholds.low } })} /></label>
          <label className="wk-field"><span>{t('cogitaLesson.host.low')}</span>
            <input type="number" min={0} max={100} value={Math.round(thresholds.low * 100)} onChange={(e) => saveSettings({ thresholds: { high: thresholds.high, low: Math.max(0, Math.min(thresholds.high, Number(e.target.value) / 100)) } })} /></label>
        </div>
        <p className="cg-muted">{t('cogitaLesson.host.thresholdsSay')}</p>
      </details>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </aside>
  );

  return (
    <div className={`cg-lesson${panel ? ' has-panel' : ''}`} data-lesson-host={session.sessionId} data-lesson-part={partAt}
      data-lesson-class-step={latestStep === null ? '' : stepKeyOf(latestStep)} data-lesson-here={stepNow === null ? '' : stepKeyOf(stepNow)} data-lesson-synced={synced.current ? '1' : '0'}>
      <div className="cg-lesson-main">
        {!panel && <button type="button" className="wk-link-btn cg-lesson-showpanel" onClick={() => setPanel(true)} data-lesson-show-panel="">{t('cogitaLesson.host.showPanel', { count: open !== null && !open.closed ? new Set(given.map((g) => g.participant)).size : 0 })}</button>}
        {part !== undefined && !isFlowPart(part)
          ? <QuestionsRound key={`${partAt}:q:${pass}`} part={part} index={partAt} cards={roundCards ?? []} name={partName(part)} lesson={lesson} follow={followAt !== null && followAt.part === partAt ? followAt : null} />
          : flow === undefined ? <p className="wk-error">{t('cogitaViewsStats.sess.noFlow')}</p>
          : <FlowPlayer key={`${partAt}:${flow.id}:${pass}`} flow={flow} content={content} learner={null} gate={false} onStoryRestart={restartAll} jumpTo={jump} lesson={lesson} />}
      </div>
      {panel && side}
    </div>
  );
}

/** „Weiter in 6 s". */
function AutoClock({ at }: { at: number }) {
  const t = useT();
  useTick(250);
  return <>{t('cogitaLesson.together.nextIn', { seconds: Math.max(0, Math.ceil((at - Date.now()) / 1000)) })}</>;
}

/** Womit die Geschichte weitergeht: die meisten Stimmen — oder das Los (gleich viele, keine). */
function Picked({ picked }: { picked: PickedEvent | undefined }) {
  const t = useT();
  if (picked === undefined || picked.label === '') return null;
  return <p className="cg-lesson-picked" data-lesson-picked={picked.by}>{t(`cogitaLesson.together.goes.${picked.by}`)} <strong><TexText text={picked.label} /></strong></p>;
}

/** Wer spricht und das Bild der Folie (wie im Spieler) — auf der Leinwand und auf jedem Gerät. */
function SceneTop({ scene }: { scene: StepScene | undefined }) {
  if (scene === undefined || (scene.image === undefined && scene.speaker === undefined)) return null;
  return (
    <>
      {scene.speaker !== undefined && <p className="cg-lesson-speaker"><strong>{scene.speaker}</strong></p>}
      {scene.image !== undefined && <figure className="cg-lesson-figure" data-lesson-image={scene.image.id}><MediaImage media={scene.image} alt={scene.alt ?? ''} zoom /></figure>}
    </>
  );
}

/* -- Pfad und Turm: die Fragen eines Turms nacheinander (I11) -------------------------------------------------------------- */

/**
 * 2026-11-22 (I11) — DIE KLASSE BEANTWORTET DIE FRAGEN EINES TURMS GEMEINSAM: Frage für Frage dieselbe Abstimmung wie in einer
 * Erzählung (der Leiter sieht die Verteilung, schliesst, nimmt die Antwort der Klasse oder geht weiter). Der Teil meldet sich wie
 * der Spieler (`onStep`), so tragen Leinwand, Klasse und Fortschritt der Schüler ihn ohne eigene Wege.
 */
function QuestionsRound({ part, index, cards, name, lesson, follow }: {
  part: LessonQuestionsPart; index: number; cards: readonly Card[]; name: string; lesson: LessonLink;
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
            <ol className="cg-lesson-options" type="A">{inScreenOrder(card, card.answer.options).map((o, i) => <li key={i}><RichText text={o} /></li>)}</ol>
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

/* -- Die Leinwand ---------------------------------------------------------------------------------------------------- */

export function LessonScreen({ opened, title }: { opened: readonly Opened[]; title: string }) {
  const t = useT();
  const now = lessonNow(opened);
  const v = now.vote;
  const step = now.step;
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    /* Kam die Sperre erst nach dem Aufräumen an, wird sie gleich wieder gelöst. */
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; if (gone) void l.release().catch(() => undefined); }).catch(() => undefined);
    return () => { gone = true; void lock?.release().catch(() => undefined); };
  }, []);
  const onStepVote = v !== null && step !== null && (v.kind === 'question' ? v.q.step : v.p.step) === step.step;
  /* 2026-11-25 — ohne Zwischenstand (die geführte Klasse schickt keinen): die Stimmen selbst gezählt, je Teilnehmer eine. */
  const voteIndex = v === null ? -1 : v.kind === 'question' ? v.q.index : v.p.index;
  const voted = now.tally?.votes ?? new Set(bodies<{ participant: string; index: number }>(opened, 'answer').filter((a) => a.body.index === voteIndex).map((a) => a.body.participant)).size;
  /*
   * 2026-11-25 (Eigentümer: „wie die normale Folie, die normale Karte — mit Rahmen, Frage und Antworten gleich gross") — die Leinwand
   * zeigt dieselbe Karte wie das Gerät: eine Folie im Rahmen, eine Frage als Karte mit ihren Möglichkeiten (A, B, … in Rahmen), alles
   * von einer Schriftgrösse aus, die zum Schirm passt (`LessonFit`).
   */
  const form = v?.kind === 'question' ? v.q.card.answer.form : null;
  const letters = (labels: readonly string[], off: (i: number) => boolean = () => false) => (
    <ol className="cg-options cg-lesson-letters">
      {labels.map((o, i) => (
        <li key={i} className={`cg-option${off(i) ? ' is-off' : ''}`}><span className="cg-lesson-letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span><span className="cg-option-text"><TexText text={o} /></span></li>
      ))}
    </ol>
  );
  return (
    <LessonFit className="cg-live-screen cg-lesson-screen" data={{ 'data-lesson-screen': step?.kind ?? 'none' }} watch={`${step?.step ?? ''}:${voteIndex}:${v?.kind === 'question' ? (v.reveal === null ? 0 : 1) : v?.kind === 'poll' ? (v.end === null ? 0 : 1) : 0}`}>
      {step === null || step.kind === 'end' ? (
        <section className="cg-face cg-lesson-card">
          <h1 className="cg-lesson-title">{now.config?.title || title}</h1>
          <p className="cg-muted">{t('cogitaViewsStats.sess.joined', { count: now.joined })}</p>
        </section>
      ) : step.kind === 'show' ? (
        <section className="cg-face cg-lesson-card cg-lesson-slide">
          {step.title !== null && <h2 className="cg-lesson-title"><TexText text={step.title} /></h2>}
          <SceneTop scene={step.scene} />
          {step.entity !== null && <EntityView entity={step.entity} />}
        </section>
      ) : v !== null && onStepVote && v.kind === 'question' ? (
        <>
          <span className="cg-muted cg-lesson-kicker">{v.q.round > 1 ? t('cogitaLesson.screen.round', { round: v.q.round }) : t('cogitaLesson.screen.vote')}</span>
          {v.q.predict === true && <p className="cg-flow-predict" role="note" data-lesson-predict="screen">{t('cogitaLearn.words.predictBefore')}</p>}
          <section className="cg-face cg-lesson-card">
            <div className="cg-prompt"><TexText text={v.q.card.prompt.map((p) => p.text).join(' ')} /></div>
            {v.reveal === null ? (
              <>
                {(form === 'one' || form === 'many') && letters(inScreenOrder(v.q.card, (v.q.card.answer as { options: readonly string[] }).options))}
                {form === 'truefalse' && letters([t('cogitaViewsStats.sess.true'), t('cogitaViewsStats.sess.false')])}
                {/* 2026-11-22 (Homer-Einheit) — Lektüre: der Abschnitt für alle, mit der Wärmekarte, sobald der Leiter Stimmen zeigt. */}
                {heatForm(v.q.card) && <LinesHeat card={v.q.card} counts={now.tally?.heat ?? []} />}
                {now.tally !== null && <TallyBars bars={inScreenOrder(v.q.card, now.tally.counts.map((n, i) => ({ key: String(i), label: form === 'one' || form === 'many' ? (v.q.card.answer as { options: readonly string[] }).options[i] ?? '' : '', count: n, correct: false })))} votes={now.tally.votes} form={v.q.card.answer.form} reveal={false} />}
              </>
            ) : (
              <>
                {v.reveal.tally?.heat !== undefined && <LinesHeat card={v.reveal.card} counts={v.reveal.tally.heat} reveal />}
                {v.reveal.tally !== undefined
                  ? <TallyBars bars={inScreenOrder(v.reveal.card, v.reveal.tally.bars)} votes={v.reveal.tally.votes} form={v.reveal.card.answer.form} reveal tags={v.reveal.tally.tags} />
                  : <p>{t('cogitaLesson.screen.answered', { count: v.reveal.answered })}</p>}
                <p className="cg-lesson-correct">{t('cogitaLesson.host.correctIs')} <strong><TexText text={answerText(v.reveal.card)} /></strong></p>
                <Picked picked={v.reveal.picked} />
              </>
            )}
          </section>
          {v.reveal === null && v.q.deadline != null && <VoteClock closesAt={v.q.deadline} seconds={v.q.seconds ?? 60} />}
          {v.reveal === null
            ? <span className="cg-timer" data-lesson-voted={v.q.index}>{t('cogitaLesson.screen.voted', { count: voted, total: now.joined })}</span>
            : <strong data-lesson-screen-share="">{t('cogitaLesson.screen.share', { pct: v.reveal.answered === 0 ? 0 : Math.round((v.reveal.correct / v.reveal.answered) * 100) })}</strong>}
        </>
      ) : v !== null && onStepVote && v.kind === 'poll' ? (
        <>
          <span className="cg-muted cg-lesson-kicker">{v.p.kind === 'choice' ? t('cogitaLesson.screen.pollWay') : t('cogitaLesson.screen.pollOrder')}</span>
          <section className="cg-face cg-lesson-card">
            {v.p.title !== null && <div className="cg-prompt"><TexText text={v.p.title} /></div>}
            {v.end === null
              ? letters(v.p.options.map((o) => o.label), (i) => v.p.options[i]?.open === false)
              : <>
                {v.end.counts !== undefined && <PollBars options={v.p.options} counts={v.end.counts} votes={v.end.votes} winner={v.end.winner} />}
                {v.end.winner !== null && <strong>{t('cogitaLesson.screen.chosen', { name: v.p.options[v.end.winner]?.label ?? '' })}</strong>}
              </>}
          </section>
          {v.end !== null && v.end.by !== undefined && v.end.by !== 'most' && <span className="cg-muted">{t(`cogitaLesson.together.lot.${v.end.by}`)}</span>}
          {v.end === null && v.p.deadline !== undefined && <VoteClock closesAt={v.p.deadline} seconds={v.p.seconds ?? 60} />}
          {v.end === null && <span className="cg-timer">{t('cogitaLesson.screen.voted', { count: voted, total: now.joined })}</span>}
        </>
      ) : (
        <section className="cg-face cg-lesson-card"><h2 className="cg-lesson-title">{step.title ?? now.config?.title ?? title}</h2></section>
      )}
    </LessonFit>
  );
}

/* -- Die Klasse: jede und jeder auf dem eigenen Gerät ---------------------------------------------------------------- */

/**
 * ALS SCHÜLERIN, ALS SCHÜLER: die Folie (zum Mitlesen), die Frage (einzeln abstimmen), die Wege oder Themen (wählen),
 * nach dem Schliessen das Ergebnis — und, wenn der Leiter es zulässt, die Verteilung. Die EIGENE Stimme der ersten Runde
 * geht in den eigenen Fortschritt (wie eine Antwort in einer Powtórka); die zweite Runde (nach dem Gespräch mit dem
 * Nachbarn) zählt für die Klasse, nicht noch einmal für einen selbst. Ohne Schlüssel (nur der Code) stehen Buchstaben da.
 */
export function LessonPlay({ sessionId, opened, slots, learner, sent, onVote }: {
  sessionId: string;
  opened: readonly Opened[];
  slots: readonly { readonly index: number; readonly form: string; readonly count: number }[];
  learner: { record: (card: Card, correctness: number, extras?: { via?: string; given?: string; tags?: readonly string[] }) => unknown } | null;
  sent: ReadonlyMap<number, unknown>;
  onVote: (index: number, given: unknown) => void;
}) {
  const t = useT();
  const now = lessonNow(opened);
  const v = now.vote;
  const step = now.step;
  const slot = lastOf(slots) ?? null;
  const index = v === null ? slot?.index ?? -1 : Math.max(v.kind === 'question' ? v.q.index : v.p.index, slot?.index ?? -1);
  const [typed, setTyped] = useState('');

  /* Die eigene Stimme der ersten Runde in den eigenen Fortschritt — einmal je Frage. */
  const recorded = useRef(new Set<number>());
  const reveal = v?.kind === 'question' ? v.reveal : null;
  useEffect(() => {
    /* 2026-11-22 (I3) — eine Vorhersage zählt für niemanden. */
    if (v?.kind !== 'question' || reveal === null || learner === null || v.q.round > 1 || v.q.predict === true || recorded.current.has(reveal.index) || !sent.has(reveal.index)) return;
    recorded.current.add(reveal.index);
    const given = sent.get(reveal.index);
    learner.record(reveal.card, checkCardSafe(reveal.card, given), { via: sessionId, given: givenTextSafe(reveal.card, given) });
  }, [reveal, learner, sent, sessionId, v]);

  const stepShown = step !== null && step.kind === 'show' && (v === null || (v.kind === 'question' ? v.q.step : v.p.step) !== step.step);
  if (stepShown || (v === null && slot === null)) {
    return (
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'slide' }} watch={`slide:${step?.step ?? ''}`}>
        {step === null ? <p className="cg-muted">{t('cogitaViewsStats.sess.soon')}</p> : (
          <section className="cg-face cg-lesson-card cg-lesson-slide">
            {step.title !== null && <h2 className="cg-lesson-title"><TexText text={step.title} /></h2>}
            <SceneTop scene={step.scene} />
            {step.entity !== null ? <EntityView entity={step.entity} /> : <p className="cg-muted">{t('cogitaLesson.student.board')}</p>}
          </section>
        )}
      </LessonFit>
    );
  }

  /* Eine Frage mit Schlüssel: die Karte zum Beantworten. */
  if (v !== null && v.kind === 'question' && v.q.index === index) {
    const mine = sent.get(index);
    /* 2026-12-22 (WORKBENCH-ORDER.md §10) — a number slot has the calculator; its lines stay for the whole lesson, on this device. */
    return (
      <CalcScope level="task" strip={`lesson:${sessionId}`}>
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'question', 'data-lesson-index': index }} watch={`q:${index}:${mine === undefined ? 0 : 1}:${v.reveal === null ? 0 : 1}`}>
        <span className="cg-muted cg-lesson-kicker">{v.q.round > 1 ? t('cogitaLesson.screen.round', { round: v.q.round }) : t('cogitaLesson.screen.vote')}</span>
        {v.q.predict === true && <p className="cg-flow-predict" role="note" data-lesson-predict="">{t('cogitaLearn.words.predictBefore')}</p>}
        {v.reveal === null && v.q.deadline != null && <VoteClock closesAt={v.q.deadline} seconds={v.q.seconds ?? 60} />}
        {/* 2026-11-25 (Eigentümer) — nach dem Abschicken bleibt alles stehen: die Frage, die Möglichkeiten, die eigene Wahl (gesperrt, ohne richtig/falsch). */}
        {v.reveal === null && (
          <section className="cg-face cg-lesson-card" data-lesson-answered={mine === undefined ? undefined : ''}>
            <div className="cg-prompt"><TexText text={v.q.card.prompt.map((p) => p.text).join(' ')} /></div>
            <AnswerInput card={v.q.card} disabled={mine !== undefined} chosen={mine} onSubmit={(given) => onVote(index, given)} />
          </section>
        )}
        {v.reveal === null && mine !== undefined && <p className="cg-muted" data-lesson-sent="">{t('cogitaLesson.student.sent')}</p>}
        {v.reveal === null && now.tally !== null && <TallyBars bars={inScreenOrder(v.q.card, now.tally.counts.map((n, i) => ({ key: String(i), label: v.q.card.answer.form === 'one' || v.q.card.answer.form === 'many' ? v.q.card.answer.options[i] ?? '' : '', count: n, correct: false })))} votes={now.tally.votes} form={v.q.card.answer.form} reveal={false} />}
        {/* Aufgedeckt: dieselbe Karte, wie nach dem Prüfen beim Lernen — richtig grün, die eigene falsche rot. */}
        {v.reveal !== null && (
          <section className="cg-face cg-lesson-card" data-lesson-revealed="">
            <div className="cg-prompt"><TexText text={v.reveal.card.prompt.map((p) => p.text).join(' ')} /></div>
            {mine !== undefined
              ? <AnswerInput card={v.reveal.card} reveal={{ outcome: checkCard(v.reveal.card, mine), given: mine }} onSubmit={() => undefined} autoFocus={false} />
              : <p>{t('cogitaLesson.host.correctIs')} <strong><TexText text={answerText(v.reveal.card)} /></strong></p>}
            {mine !== undefined && <Verdict card={v.reveal.card} outcome={checkCard(v.reveal.card, mine)} given={mine} extra={<CalcWay qkey={v.reveal.card.key} />} />}
            <Picked picked={v.reveal.picked} />
            {v.reveal.tally?.heat !== undefined && <LinesHeat card={v.reveal.card} counts={v.reveal.tally.heat} reveal />}
            {v.reveal.tally !== undefined && <TallyBars bars={inScreenOrder(v.reveal.card, v.reveal.tally.bars)} votes={v.reveal.tally.votes} form={v.reveal.card.answer.form} reveal tags={v.reveal.tally.tags} />}
          </section>
        )}
      </LessonFit>
      </CalcScope>
    );
  }

  /* Eine Wahl (Weg oder Thema) mit Schlüssel: die Möglichkeiten beim Namen. */
  if (v !== null && v.kind === 'poll' && v.p.index === index) {
    const mine = sent.get(index);
    return (
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'poll', 'data-lesson-index': index }} watch={`p:${index}:${mine === undefined ? 0 : 1}:${v.end === null ? 0 : 1}`}>
        <span className="cg-muted cg-lesson-kicker">{v.p.kind === 'choice' ? t('cogitaLesson.screen.pollWay') : t('cogitaLesson.screen.pollOrder')}</span>
        {v.end === null && v.p.deadline !== undefined && <VoteClock closesAt={v.p.deadline} seconds={v.p.seconds ?? 60} />}
        <section className="cg-face cg-lesson-card">
        {v.p.title !== null && <div className="cg-prompt"><TexText text={v.p.title} /></div>}
        {v.end === null ? (
          <div className="cg-options">
            {v.p.options.map((o, i) => (
              <button key={o.exit} type="button" className={`cg-option cg-choice-item${mine === i ? ' is-on' : ''}`} disabled={!o.open || mine !== undefined} data-lesson-option={i} onClick={() => onVote(index, i)}>
                <TexText text={o.label} />
              </button>
            ))}
          </div>
        ) : (
          <>
            {v.end.counts !== undefined && <PollBars options={v.p.options} counts={v.end.counts} votes={v.end.votes} winner={v.end.winner} />}
            {v.end.winner !== null && <strong>{t('cogitaLesson.screen.chosen', { name: v.p.options[v.end.winner]?.label ?? '' })}</strong>}
          </>
        )}
        </section>
        {v.end !== null && v.end.by !== undefined && v.end.by !== 'most' && <p className="cg-muted">{t(`cogitaLesson.together.lot.${v.end.by}`)}</p>}
        {v.end === null && mine !== undefined && <p className="cg-muted" data-lesson-sent="">{t('cogitaLesson.student.sent')}</p>}
      </LessonFit>
    );
  }

  /* Ohne Schlüssel (nur der Code): Buchstaben, wahr/falsch, ein Feld — die Frage steht an der Tafel. */
  if (slot !== null && slot.index === index) {
    const mine = sent.get(index);
    const letters = slot.form === 'one' || slot.form === 'poll' || slot.form === 'many' ? Math.max(1, slot.count) : slot.form === 'truefalse' ? 2 : 0;
    return (
      <LessonFit className="cg-live-screen cg-lesson-student" data={{ 'data-lesson-student': 'slot', 'data-lesson-index': index }} watch={`s:${index}:${mine === undefined ? 0 : 1}`}>
        <p className="cg-muted">{t('cogitaLesson.student.board')}</p>
        {mine !== undefined && <p className="cg-muted" data-lesson-sent="">{t('cogitaLesson.student.sent')}</p>}
        {letters > 0 ? (
            <div className="cg-live-buttons">
              {Array.from({ length: letters }, (_, i) => (
                <button key={i} type="button" data-lesson-option={i} disabled={mine !== undefined} className={mine !== undefined && JSON.stringify(mine) === JSON.stringify(slot.form === 'truefalse' ? i === 0 : slot.form === 'many' ? [i] : i) ? 'is-on' : undefined} onClick={() => onVote(index, slot.form === 'truefalse' ? i === 0 : slot.form === 'many' ? [i] : i)}>
                  {slot.form === 'truefalse' ? (i === 0 ? t('cogitaViewsStats.sess.true') : t('cogitaViewsStats.sess.false')) : String.fromCharCode(65 + i)}
                </button>
              ))}
            </div>
          ) : mine !== undefined ? <p data-lesson-mine="">{typeof mine === 'string' ? mine : JSON.stringify(mine)}</p>
          : slot.form === 'text' || slot.form === 'number' || slot.form === 'date' ? (
            <form className="cg-row" onSubmit={(e) => { e.preventDefault(); if (typed.trim() !== '') { onVote(index, typed.trim()); setTyped(''); } }}>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={t('cogitaLesson.student.typed')} maxLength={200} />
              <button type="submit" className="wk-btn">{t('cogitaLesson.student.send')}</button>
            </form>
          ) : <p className="cg-muted">{t('cogitaLesson.student.onlyBoard')}</p>}
      </LessonFit>
    );
  }
  return <div className="cg-live-screen cg-lesson-student"><p className="cg-muted">{t('cogitaLesson.student.board')}</p></div>;
}

const checkCardSafe = (card: Card, given: unknown): number => { try { return checkCard(card, given).correctness; } catch { return 0; } };
const givenTextSafe = (card: Card, given: unknown): string => { try { return givenText(card, given).slice(0, 400); } catch { return ''; } };
