/**
 * 2026-11-22 (Part B, B7) — DIE ZADANIA EINER BAZA, die der Lernende lesen kann (ein Konto: seine Bereiche; ein Platz: was ihm gegeben
 * wurde). 2026-12-26 — ein eigenes Modul: die Karte (`MapClassTools.tsx`) und der nächste Schritt ohne Karte (`learnNext/`) fragen dasselbe.
 */

import { myEpochKeys } from '../../areas/area';
import type { Me } from '../../core/me';
import type { Learner } from '../learn';
import { loadEvents, loadSessions, openEvent, seatSessions, sessionKeyOf, unwrapForSeat, type SessionRow } from '../live';
import type { CogitaLibrary } from '../store';
import { assignmentState, readAssignConfig, type AssignFacts, type AssignState, type AssignTarget } from './lessonTally';

export interface Assignment {
  readonly sessionId: string;
  readonly title: string;
  readonly name: string;
  readonly target: AssignTarget;
  readonly at: number;
  readonly until: number | null;
  readonly state: AssignState;
}
/** Ob sie erledigt ist, wird nie gespeichert (`assignmentState`). */
export type StoredAssignment = Omit<Assignment, 'state'>;

export async function loadAssignments(lib: Pick<CogitaLibrary, 'libraryId'>, me: Me | null, holder: Learner['holder'] | null): Promise<StoredAssignment[]> {
  const found: StoredAssignment[] = [];
  const add = async (s: SessionRow, key: Uint8Array | undefined, cred: { seat?: string }) => {
    if (key === undefined) return;
    const { events } = await loadEvents(s.sessionId, 0, cred);
    const config = events.filter((e) => e.kind === 'config').pop();
    if (config === undefined) return;
    const a = readAssignConfig(await openEvent(config, { session: (e) => (e === s.epoch ? key : undefined) }));
    if (a !== null) found.push({ sessionId: s.sessionId, title: a.title, name: a.name, target: a.target, at: a.at, until: s.endsAt === null ? null : Date.parse(s.endsAt) });
  };
  try {
    if (holder?.kind === 'seat') {
      const { sessions } = await seatSessions(holder.token);
      for (const one of sessions) {
        if (one.session.kind !== 'task' || one.session.state === 'closed' || (one.session.libraryId ?? '').toLowerCase() !== lib.libraryId.toLowerCase()) continue;
        const sealed = one.keys.find((k) => k.epoch === one.session.epoch);
        const key = sealed === undefined ? undefined : await unwrapForSeat(one.session.sessionId, holder.seatId, one.session.epoch, holder.wrapPrivate, sealed.keySealed) ?? undefined;
        await add(one.session, key, { seat: holder.token }).catch(() => undefined);
      }
    } else if (me !== null) {
      const { sessions } = await loadSessions(undefined, lib.libraryId);
      const keysOf = new Map<string, Map<number, Uint8Array>>();
      for (const s of sessions.filter((x) => x.kind === 'task' && x.state !== 'closed').slice(0, 30)) {
        if (!keysOf.has(s.areaId)) keysOf.set(s.areaId, await myEpochKeys(me.ring, s.areaId).catch(() => new Map<number, Uint8Array>()));
        const areaKey = keysOf.get(s.areaId)!.get(s.epoch);
        await add(s, areaKey === undefined ? undefined : await sessionKeyOf(areaKey, s.sessionId, s.epoch), {}).catch(() => undefined);
      }
    }
  } catch { /* ohne Zadania */ }
  return found;
}

/** The towers of the open ones: the pennants of the map, and the first rule of the next step. */
export const openTaskTowers = (tasks: readonly StoredAssignment[], facts: AssignFacts, now: number): Set<string> =>
  new Set(tasks.filter((x) => x.target.kind !== 'trail' && assignmentState(x.target, facts, { at: x.at, until: x.until }, now) !== 'done').map((x) => x.target.id));
