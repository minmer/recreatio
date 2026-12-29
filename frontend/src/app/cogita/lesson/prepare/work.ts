/**
 * 2026-12-26 (documentation/COGITA-ORDER.md E, F7) — THE LESSONS OF MY CLASSES: what runs, what was stopped halfway, what is prepared, and
 * the plans of the old planner; and the one tap that starts or goes on. All of it are sessions of the class's area that exist already
 * (`../lessonApi.ts`, `../startClassLesson.ts`), sealed under its key: a lesson prepared on one device is there on every other.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useEffect, useState } from 'react';

import { t } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { ask } from '../../../ui/dialogs';
import { followLiveNow, releaseFollow } from '../../follow/followHost';
import { loadSessions, setSessionState, type SessionRow } from '../../live';
import type { CogitaLibrary } from '../../store';
import { createLesson, isOldPlan, loadPlans, type SavedPlan } from '../lessonApi';
import { classLessons, startClassLesson, type ClassLesson } from '../startClassLesson';
import { lessonOf, type Prep } from './prepModel';

/** For whom a lesson can be: a class I lead, or the base's own area (`own`: with a link and a code, without a class). */
export interface WhomArea { readonly areaId: string; readonly name: string; readonly own: boolean }

export interface ClassWork {
  /** Running or stopped halfway, the newest first. */
  readonly lessons: readonly ClassLesson[];
  /** Prepared, the newest first. */
  readonly prepared: readonly SavedPlan[];
  /** Plans of the old planner. */
  readonly old: readonly SavedPlan[];
}

const NOTHING: ClassWork = { lessons: [], prepared: [], old: [] };
/** The service names at most so many sessions at once; when it does, every class is asked for itself. */
const LIST_MAX = 200;
/** Several cards of classes ask within a moment: one list for all of them. */
const LIST_FOR = 4000;
let list: { readonly of: string; readonly at: number; readonly rows: Promise<readonly SessionRow[]> } | null = null;

const rowsOf = (libraryId: string): Promise<readonly SessionRow[]> => {
  if (list === null || list.of !== libraryId || Date.now() - list.at > LIST_FOR) list = { of: libraryId, at: Date.now(), rows: loadSessions(undefined, libraryId).then((r) => r.sessions) };
  return list.rows;
};
/** After something was saved, started or ended. */
export const forgetWork = (): void => { list = null; };

export async function loadClassWork(lib: CogitaLibrary, me: Me, areaId: string): Promise<ClassWork> {
  const all = await rowsOf(lib.libraryId);
  const rows = all.length >= LIST_MAX ? undefined : all.filter((s) => s.areaId.toLowerCase() === areaId.toLowerCase());
  const [lessons, plans] = await Promise.all([classLessons(lib, me, areaId, rows), loadPlans(lib, me, areaId, rows)]);
  return { lessons, prepared: plans.filter((p) => !isOldPlan(p)), old: plans.filter(isOldPlan) };
}

/** The work of these classes (by area, small letters); `null` while it loads for the first time. */
export function useClassWork(lib: CogitaLibrary, me: Me | null, areaIds: readonly string[] | null): { readonly work: ReadonlyMap<string, ClassWork> | null; readonly again: () => void } {
  const [work, setWork] = useState<ReadonlyMap<string, ClassWork> | null>(null);
  const [tick, setTick] = useState(0);
  const key = areaIds === null ? null : areaIds.join('|');
  useEffect(() => {
    if (me === null || areaIds === null) return undefined;
    let alive = true;
    void Promise.all(areaIds.map(async (id) => [id.toLowerCase(), await loadClassWork(lib, me, id).catch(() => NOTHING)] as const)).then((found) => { if (alive) setWork(new Map(found)); });
    return () => { alive = false; };
  }, [lib, me, key, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { work, again: () => { forgetWork(); setTick((n) => n + 1); } };
}

/** A lesson the devices of a class follow by themselves: one at a time. One with a code stands beside it and is never stopped by another. */
const withClass = (l: ClassLesson): boolean => l.config.follow === true;

/** Stop the lessons that run in a class where they stand (they are found again under "Go on at"), except one. */
async function stopOthers(lessons: readonly ClassLesson[], except: string | null): Promise<void> {
  for (const l of lessons) {
    if (!withClass(l) || l.session.state !== 'running' || l.session.sessionId === except) continue;
    if (followLiveNow()?.sessionId === l.session.sessionId) releaseFollow();
    await setSessionState(l.session.sessionId, 'paused');
  }
}

/**
 * START WITH ONE TAP: gives back the session to lead (`sesje/<id>`). When another lesson runs in the class, the teacher is asked, and that
 * one is stopped where it stands — nothing of it is lost. `null`: not started.
 */
export async function startPrepared(lib: CogitaLibrary, me: Me, whom: WhomArea, prep: Prep): Promise<string | null> {
  const lesson = lessonOf(prep);
  if (whom.own) { const id = await createLesson(lib, me, { ...lesson, areaId: whom.areaId }); forgetWork(); return id; }
  forgetWork();
  const { lessons } = await loadClassWork(lib, me, whom.areaId);
  const running = lessons.find((l) => withClass(l) && l.session.state === 'running');
  if (running !== undefined) {
    const yes = await ask({ title: t('cogitaLessons.runs.ask'), body: t('cogitaLessons.runs.says', { name: running.config.title, class: whom.name }), confirm: t('cogitaLessons.start') });
    if (!yes) return null;
    await stopOthers(lessons, null);
  }
  const id = await startClassLesson(lib, me, whom, lesson);
  forgetWork();
  return id;
}

/**
 * Go on with a lesson that was stopped (or look after one that runs): gives back its session. One with a code opens stopped: its pupils have
 * to join first, and the desk shows how (a new link, when the old one is over) beside "Go on at".
 */
export async function goOnWith(lib: CogitaLibrary, me: Me, lesson: ClassLesson): Promise<string> {
  const { sessionId, state, areaId } = lesson.session;
  if (state === 'paused' && withClass(lesson)) {
    forgetWork();
    await stopOthers((await loadClassWork(lib, me, areaId)).lessons, sessionId);
    await setSessionState(sessionId, 'running');
  }
  forgetWork();
  return sessionId;
}

export async function endLesson(lesson: ClassLesson): Promise<void> {
  if (followLiveNow()?.sessionId === lesson.session.sessionId) releaseFollow();
  await setSessionState(lesson.session.sessionId, 'finished');
  forgetWork();
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  list = null;
});
