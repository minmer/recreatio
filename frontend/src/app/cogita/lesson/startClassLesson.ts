/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F1) — A LESSON WITH A CLASS: its running follow session, whose `config` also carries what is
 * taught (`parts`). One stream, no new kind of session, no code and no link: the pupils' devices open by themselves (`FollowGate`).
 *
 * <code>
 *   startClassLesson   the class's follow session (the running one, else a new one) gets the lesson and stands before its first step;
 *                      the desk (`desk/LessonDesk.tsx`) then sends that step. Started again it begins at the beginning
 *   classLessons       what runs or was stopped halfway in a class, with the step it stands on ("Go on at: …")
 * </code>
 * A PREPARED lesson (`savePlan`) carries no `follow`: that word belongs to a lesson that was started, and by it the two are told apart
 * (both are sessions without a code that do not run; `isPlanSession`, `loadPlans`).
 */

import { myEpochKeys } from '../../areas/area';
import { t } from '../../core/i18n';
import type { Me } from '../../core/me';
import { followLiveNow, followSend, startFollow } from '../follow/followHost';
import type { PupilsShow } from '../follow/followModel';
import { streamSteps } from '../hostSync';
import { loadEvents, loadSessions, openEvent, sessionKeyOf, type SessionRow } from '../live';
import { lastOf, type Opened } from '../sessionEvents';
import type { CogitaLibrary } from '../store';
import type { LessonStepEvent } from './lessonEvents';
import { DEFAULT_THRESHOLDS, readLessonConfig, type LessonConfig, type LessonPart, type ShowVotes, type Thresholds } from './lessonTally';
import { NEW_TOGETHER, type Together } from './together';

export interface PreparedLesson {
  readonly title: string;
  readonly parts: readonly LessonPart[];
  readonly showVotes?: ShowVotes;
  readonly thresholds?: Thresholds;
  readonly together?: Together;
  readonly pupils?: PupilsShow;
  /** '<flow>:<step>' left out (`skipKey`). */
  readonly skipped?: readonly string[];
}

/** The `config` of a lesson of a class (also read by `readLessonConfig` and `isFollowConfig` of a website from before). */
export const classLessonConfig = (prep: PreparedLesson, klass: { readonly areaId: string }, libraryId: string): LessonConfig => ({
  title: prep.title, parts: prep.parts, showVotes: prep.showVotes ?? 'after', thresholds: prep.thresholds ?? DEFAULT_THRESHOLDS,
  together: prep.together ?? { ...NEW_TOGETHER, seconds: 0 }, follow: true, classArea: klass.areaId, library: libraryId,
  ...(prep.pupils === undefined ? {} : { pupils: prep.pupils }),
  ...(prep.skipped === undefined || prep.skipped.length === 0 ? {} : { skipped: prep.skipped })
});

/** Before the first step: no step of a story (`flow` is empty), and what was shown earlier in this session counts no more (`again`). */
export const beforeFirstStep = (): LessonStepEvent => ({ at: Date.now(), flow: '', step: '', kind: 'other', title: null, entity: null, again: true });

/** Start a lesson with a class; gives back its session (the desk: `sesje/<id>`). */
export async function startClassLesson(lib: CogitaLibrary, me: Me, klass: { readonly areaId: string; readonly name: string }, prep: PreparedLesson): Promise<string> {
  await startFollow(lib, me, klass);
  const live = followLiveNow();
  if (live === null || live.areaId !== klass.areaId || live.displaced) throw new Error(t('cogitaViewsStats.sess.noAreaKey'));
  await followSend('step', beforeFirstStep());
  await followSend('config', classLessonConfig(prep, klass, lib.libraryId));
  return live.sessionId;
}

export interface ClassLesson {
  readonly session: SessionRow;
  readonly config: LessonConfig;
  /** Where the class stands (`null`: nothing was shown yet) — its name: `deskStepName` of that step. */
  readonly at: { readonly flow: string; readonly step: string } | null;
}

/** A lesson with a code that still counts as running so long after its last sign: older ones were often left open, not led. */
const CODE_RUNS = 12 * 3600_000;
/** With a code (without a class, or from before): stopped halfway, or led today. */
const withCode = (s: SessionRow): boolean => s.joinCode !== null && (s.state === 'paused' || Date.now() - Date.parse(s.updatedAt) < CODE_RUNS);

/** The lessons of a class that run or were stopped halfway — the newest first; also those with a code. `rows`: its sessions, when they are there already. */
export async function classLessons(lib: CogitaLibrary, me: Me, areaId: string, rows?: readonly SessionRow[]): Promise<ClassLesson[]> {
  const sessions = rows ?? (await loadSessions(areaId, lib.libraryId)).sessions;
  const keys = await myEpochKeys(me.ring, areaId);
  const out: ClassLesson[] = [];
  for (const s of sessions.filter((x) => x.kind === 'lesson' && x.host && (x.state === 'running' || x.state === 'paused')).slice(0, 40)) {
    const areaKey = keys.get(s.epoch);
    if (areaKey === undefined) continue;
    try {
      const key = await sessionKeyOf(areaKey, s.sessionId, s.epoch);
      const keyOf = { session: (e: number) => (e === s.epoch ? key : undefined) };
      const { events } = await loadEvents(s.sessionId, 0);
      const last = lastOf(events.filter((e) => e.kind === 'config'));
      const config = last === undefined ? null : readLessonConfig(await openEvent(last, keyOf));
      if (config === null || (config.follow !== true && !withCode(s))) continue;
      const opened: Opened[] = [];
      for (const e of events.filter((x) => x.kind === 'step').slice(-1)) opened.push({ event: e, body: await openEvent(e, keyOf) });
      const at = lastOf(streamSteps(opened));
      out.push({ session: s, config, at: at === undefined || at.kind === 'end' || at.step === undefined || at.step === '' ? null : { flow: at.flow, step: at.step } });
    } catch { /* a lesson that cannot be opened here */ }
  }
  return out.sort((a, b) => (a.session.updatedAt < b.session.updatedAt ? 1 : -1));
}
