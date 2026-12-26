/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — A LESSON WITHOUT A CLASS: one stream of events that lives only in this tab. The real
 * engine leads it (`../useLessonEngine.tsx`), the real big screen and the real pupil's device read it — so what the teacher sees beforehand
 * is what the class will see. Nothing is sent, nothing is stored, no answer counts for anybody.
 */

import { useCallback, useRef, useState } from 'react';

import type { SessionRow } from '../../live';
import type { Opened } from '../../sessionEvents';
import type { Send } from '../lessonEvents';
import type { LessonConfig } from '../lessonTally';
import { beforeFirstStep } from '../startClassLesson';

const SESSION = 'rehearsal';
/** The teacher, answering as a pupil would. */
const ONE = 'me';

interface Slot { readonly index: number; readonly form: string; readonly count: number }
interface Stream { readonly opened: readonly Opened[]; readonly slots: readonly Slot[]; readonly sent: ReadonlyMap<number, unknown> }

const event = (seq: number, kind: string, body: unknown): Opened => ({
  event: { sessionId: SESSION, seq, eventId: `e${seq}`, kind, authorRoleId: null, authorPersonId: null, authorSeatId: null, epoch: 1, sealed: null, plain: null, createdAt: new Date().toISOString() },
  /* As over the wire: what cannot be written as JSON does not arrive. */
  body: JSON.parse(JSON.stringify(body)) as unknown
});

const begin = (config: LessonConfig): Stream => ({
  opened: [...(config.follow === true ? [event(1, 'step', beforeFirstStep())] : []), event(2, 'config', config)], slots: [], sent: new Map()
});

export interface Rehearsal extends Stream {
  readonly session: SessionRow;
  readonly send: Send;
  /** Answer the open vote as a pupil. */
  readonly answer: (index: number, given: unknown, letter?: boolean) => void;
}

export function useRehearsal(config: LessonConfig, areaId: string, libraryId: string): Rehearsal {
  const [stream, setStream] = useState<Stream>(() => begin(config));
  const seq = useRef(2);
  const [session] = useState<SessionRow>(() => ({
    sessionId: SESSION, areaId, libraryId, kind: 'lesson', state: 'running', epoch: 1, titleSealed: null, hostRoleId: SESSION, pagePath: null, joinCode: null, joinable: false,
    endsAt: null, createdAt: '', updatedAt: '', startedAt: null, closedAt: null, host: true
  }));
  const send = useCallback<Send>(async (kind, body, plain) => {
    seq.current += 1;
    const made = event(seq.current, kind, body);
    setStream((s) => ({ ...s, opened: [...s.opened, made], slots: plain?.kind === 'slot' ? [...s.slots, plain.body as Slot] : s.slots }));
  }, []);
  const answer = useCallback((index: number, given: unknown, letter?: boolean) => {
    void send('answer', { participant: ONE, device: ONE, index, given, ...(letter === true ? { letter: true } : {}), at: Date.now() });
    setStream((s) => ({ ...s, sent: new Map(s.sent).set(index, given) }));
  }, [send]);
  return { ...stream, session, send, answer };
}
