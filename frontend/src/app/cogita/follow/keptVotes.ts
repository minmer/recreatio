/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F4) — A PUPIL'S ANSWERS IN A LESSON OF THE CLASS ARE NOT LOST: not when the network goes, not
 * when the page is loaded again, not when the lesson ends in between.
 *
 * <code>
 *   answered    the answer is sealed at once and lies on this device until the service has it (every 3 s, always under the same number:
 *               the service keeps an event only once)
 *   shown       the first round of a question that asks for a tower counts for the pupil, once — not a prediction, not a class question
 *               (no `about`), as in every other lesson
 *   the lesson ended while the phone was closed   `FollowGate` opens it once more in the background and counts what is still open
 * </code>
 * On the device lies nothing readable: what was answered is sealed under the key of the lesson, what still has to go out for the teacher.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { newId } from '../../core/ids';
import { WorkspaceError } from '../../core/session';
import { givenTextSafe, type LessonPollEvent, type LessonQuestionEvent, type LessonRevealEvent } from '../lesson/lessonEvents';
import { checkCard } from '../cards';
import type { Card } from '../cardBasics';
import { openEvent, postEvents, sealForIntake, sealForSession, type Credentials } from '../live';
import { bodies, type Opened } from '../sessionEvents';

interface Waiting { readonly eventId: string; readonly epoch: number; readonly sealed: string }
interface Kept {
  readonly at: number;
  /** Sealed under the key of the lesson: `{ sent: [[index, given]…], settled: [index…] }`. */
  readonly mine: { readonly id: string; readonly epoch: number; readonly sealed: string } | null;
  readonly waiting: readonly Waiting[];
  /** Answers whose vote has not been shown yet (a number, nothing else): is there anything to look after? */
  readonly open: number;
}

const PREFIX = 'recreatio:cogita:votes:';
const slotOf = (sessionId: string, participant: string): string => `${PREFIX}${sessionId}:${participant.toLowerCase()}`;
const KEEP_DAYS = 14;
const AGAIN = 3000;

function readKept(sessionId: string, participant: string): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(slotOf(sessionId, participant)) ?? 'null') as Partial<Kept> | null;
    return k === null ? null : { at: k.at ?? 0, mine: k.mine ?? null, waiting: Array.isArray(k.waiting) ? k.waiting : [], open: k.open ?? 0 };
  } catch { return null; }
}
function writeKept(sessionId: string, participant: string, k: Kept | null): void {
  try { if (k === null) localStorage.removeItem(slotOf(sessionId, participant)); else localStorage.setItem(slotOf(sessionId, participant), JSON.stringify(k)); } catch { /* only now */ }
}
/** Is an answer of this lesson still waiting for its end (sent, but not shown; or not even sent)? */
export function hasOpenVotes(sessionId: string, participant: string): boolean {
  const k = readKept(sessionId, participant);
  return k !== null && (k.open > 0 || k.waiting.length > 0);
}
function tidy(now: number): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue;
      const at = (JSON.parse(localStorage.getItem(key) ?? '{}') as { at?: number }).at ?? 0;
      if (now - at > KEEP_DAYS * 864e5) localStorage.removeItem(key);
    }
  } catch { /* nothing to tidy */ }
}

export interface Counted { readonly index: number; readonly card: Card; readonly given: unknown; /** When it was shown (clock of the service, ms). */ readonly at: number }

/**
 * WHAT IS TO BE DONE WITH THE OWN ANSWERS (pure): `count` — shown, and the first round of a question about a tower; `settled` — every answer
 * whose vote is over, counted or not.
 */
export function votesToCount(opened: readonly Opened[], sent: ReadonlyMap<number, unknown>, settled: ReadonlySet<number>): { readonly count: readonly Counted[]; readonly settled: readonly number[] } {
  const questions = new Map(bodies<LessonQuestionEvent>(opened, 'question').map((q) => [q.body.index, q.body] as const));
  const polls = new Set(bodies<LessonPollEvent>(opened, 'poll').map((p) => p.body.index));
  const over = new Set(bodies<{ index: number }>(opened, 'pollend').map((p) => p.body.index));
  const reveals = new Map(bodies<LessonRevealEvent>(opened, 'reveal').map((r) => [r.body.index, r] as const));
  const count: Counted[] = [];
  const done: number[] = [];
  for (const [index, given] of sent) {
    if (settled.has(index)) continue;
    const q = questions.get(index);
    const reveal = reveals.get(index);
    if (q !== undefined && reveal !== undefined) {
      done.push(index);
      if (q.round <= 1 && q.predict !== true && (reveal.body.card.about ?? []).length > 0) count.push({ index, card: reveal.body.card, given, at: Date.parse(reveal.event.createdAt) || 0 });
    } else if (polls.has(index) && over.has(index)) done.push(index);
  }
  return { count, settled: done };
}

/** The pupil's learner, as far as it is needed here (`../learn.ts` `Learner`). */
interface Learns {
  readonly progress: { readonly answers: ReadonlyMap<string, { readonly key: string; readonly via?: string; readonly at: number }> };
  record: (card: Card, correctness: number, extras?: { via?: string; given?: string }, at?: number) => unknown;
  flush: () => Promise<unknown>;
}

/** The same answer is known by its question, its lesson and the moment it was shown (two devices, two readings of the clock: a few seconds). */
const SAME_MOMENT = 5000;
export const countedBefore = (answers: Iterable<{ readonly key: string; readonly via?: string; readonly at: number }>, key: string, via: string, at: number): boolean => {
  for (const a of answers) if (a.key === key && a.via === via && Math.abs(a.at - at) < SAME_MOMENT) return true;
  return false;
};

/** A "no" of the service that stays a no; anything else (no network, a busy service) is tried again. */
export const refused = (e: unknown): boolean => {
  if (!(e instanceof WorkspaceError)) return false;
  const status = (e as { status?: unknown }).status;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
};
const correct = (card: Card, given: unknown): number => { try { return checkCard(card, given).correctness; } catch { return 0; } };

export interface KeptVotes {
  readonly sent: ReadonlyMap<number, unknown>;
  readonly vote: (index: number, given: unknown, letter?: boolean) => void;
  /** Answers that have not arrived yet. */
  readonly waiting: number;
}

export function useKeptVotes({ sessionId, epoch, sessionKey, participant, device, cred, intake, opened, ready, ended, learner, offset, poke }: {
  sessionId: string; epoch: number; sessionKey: Uint8Array; participant: string; device: string; cred: Credentials;
  /** `undefined`: not known yet; `null`: the class has none (then the key of the lesson). */
  intake: Uint8Array | null | undefined;
  opened: readonly Opened[];
  /** The whole stream is here. */
  ready: boolean;
  ended: boolean;
  learner: Learns | null;
  /** What the clock of the service is ahead. */
  offset: number;
  poke: () => void;
}): KeptVotes {
  const [sent, setSent] = useState<ReadonlyMap<number, unknown>>(new Map());
  const [settled, setSettled] = useState<ReadonlySet<number>>(new Set());
  const [waiting, setWaiting] = useState<readonly Waiting[]>(() => readKept(sessionId, participant)?.waiting ?? []);
  /* What lies on the device is opened first: only then is anything written over it, and only then counted. */
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    tidy(Date.now());
    const mine = readKept(sessionId, participant)?.mine ?? null;
    void (async () => {
      const body = mine === null ? null : await openEvent({ eventId: mine.id, epoch: mine.epoch, sealed: mine.sealed, plain: null } as Parameters<typeof openEvent>[0], { session: () => sessionKey }) as { sent?: unknown; settled?: unknown } | null;
      if (!alive) return;
      if (Array.isArray(body?.sent)) { const had = body.sent as readonly (readonly [number, unknown])[]; setSent((now) => new Map([...had, ...now])); }
      if (Array.isArray(body?.settled)) { const had = body.settled as readonly number[]; setSettled((now) => new Set([...had, ...now])); }
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [sessionId, participant]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Kept after every change, sealed; the newest writing wins. */
  const turn = useRef(0);
  useEffect(() => {
    if (!loaded) return;
    const mineTurn = turn.current += 1;
    const open = [...sent.keys()].filter((i) => !settled.has(i)).length;
    /* The lesson is over and everything is looked after: nothing stays. */
    if (sent.size === 0 || (ended && ready && open === 0 && waiting.length === 0)) { writeKept(sessionId, participant, null); return; }
    const id = newId();
    void sealForSession(sessionKey, id, { sent: [...sent], settled: [...settled] }).then((sealed) => {
      if (turn.current === mineTurn) writeKept(sessionId, participant, { at: Date.now(), mine: { id, epoch, sealed }, waiting, open });
    }, () => undefined);
  }, [loaded, sent, settled, waiting, ended, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Sent until it has arrived, one after the other. */
  const sending = useRef(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (waiting.length === 0 || sending.current) return undefined;
    /* A lesson that is over takes nothing more. */
    if (ended) { setWaiting([]); return undefined; }
    let timer = 0;
    sending.current = true;
    const first = waiting[0]!;
    void postEvents(sessionId, [{ eventId: first.eventId, kind: 'answer', epoch: first.epoch, sealed: first.sealed }], cred, 12_000).then(() => true, (e: unknown) => {
      console.warn('follow: an answer has not arrived yet', e);
      return refused(e);
    }).then((away) => {
      sending.current = false;
      if (away) { setWaiting((w) => w.filter((x) => x.eventId !== first.eventId)); poke(); } else timer = window.setTimeout(() => setRound((n) => n + 1), AGAIN);
    });
    return () => window.clearTimeout(timer);
  }, [waiting, round, ended]); // eslint-disable-line react-hooks/exhaustive-deps

  const intakeRef = useRef(intake);
  intakeRef.current = intake;
  const vote = useCallback((index: number, given: unknown, letter?: boolean) => {
    setSent((m) => new Map(m).set(index, given));
    const eventId = newId();
    const body = { participant, device, index, given, ...(letter === true ? { letter: true } : {}), at: Date.now() + offset };
    void (async () => {
      /* Quicker than the post box of the class: wait a little for it, then under the key of the lesson. */
      for (let i = 0; intakeRef.current === undefined && i < 40; i += 1) await new Promise((r) => setTimeout(r, 100));
      const box = intakeRef.current;
      const sealed = box != null ? await sealForIntake(box, eventId, body) : await sealForSession(sessionKey, eventId, body);
      setWaiting((w) => [...w, { eventId, epoch: box != null ? 0 : epoch, sealed }]);
    })();
  }, [participant, device, offset, sessionKey, epoch]);

  /*
    What was shown counts — once the pupil's learner is here. It is looked after only when the learner has put it away (`flush`: sent, or
    waiting in this browser): loaded again in between, it is counted then, and what was counted already is recognised.
  */
  const counting = useRef(new Set<number>());
  useEffect(() => {
    if (!loaded) return;
    const now = votesToCount(opened, sent, settled);
    const settle = (list: readonly number[]) => { if (list.length > 0) setSettled((was) => new Set([...was, ...list])); };
    settle(now.settled.filter((i) => !now.count.some((c) => c.index === i)));
    const fresh = now.count.filter((c) => !counting.current.has(c.index));
    if (learner === null || fresh.length === 0) return;
    for (const one of fresh) {
      counting.current.add(one.index);
      const at = one.at === 0 ? Date.now() : one.at - offset;
      if (!countedBefore(learner.progress.answers.values(), one.card.key, sessionId, at)) learner.record(one.card, correct(one.card, one.given), { via: sessionId, given: givenTextSafe(one.card, one.given) }, at);
    }
    void learner.flush().then(() => settle(fresh.map((c) => c.index)), (e: unknown) => { console.warn('follow: the answers of the lesson wait in this window', e); });
  }, [loaded, opened, sent, settled, learner, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* The lesson is over: a vote that was never shown stays uncounted, as in every lesson — nothing is waited for any longer. */
  useEffect(() => {
    if (!ended || !ready || !loaded) return;
    const shown = votesToCount(opened, sent, settled).count.length > 0;
    if (!shown && [...sent.keys()].some((i) => !settled.has(i))) setSettled(new Set(sent.keys()));
  }, [ended, ready, loaded, opened, sent, settled]);

  return { sent, vote, waiting: waiting.length };
}
