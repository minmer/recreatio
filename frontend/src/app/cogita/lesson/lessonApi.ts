/**
 * 2026-11-22 (Part B) — EINE STUNDE UND EINE ZADANIE ANLEGEN. Beides ist eine Cogita-Sitzung (0109, 0144) im Bereich der
 * Klasse: keine neue Ablage, kein neuer Schlüssel — der Schlüssel kommt aus der Epoche des Bereichs (wie jede Sitzung),
 * Antworten gehen an seine Przyjęcia, Plätze (Menschen ohne Konto) bekommen den Schlüssel verpackt (`deliverSessionKeys`).
 *
 * <code>
 *   lesson   config: { title, parts: [{flow, start?}], showVotes, thresholds, together? }   + Code und Link zum Mitmachen
 *   task     config: { title, target: {kind, id}, name, at }; ends_at = Frist      keine Teilnahme, nur lesen
 *   plan     2026-11-22 (I11) — eine gespeicherte Planung: eine Stunde OHNE Code und Link, angehalten (paused), nie live;
 *            config wie eine Stunde, dazu `plan` (Anfang, Ziel, Teile — `lessonPlan.ts`). Starten legt eine neue Stunde mit
 *            derselben Einstellung an; der Plan bleibt für das nächste Mal.
 *   prepared 2026-12-26 (COGITA-ORDER F7, `prepare/`) — the same paused session WITHOUT `plan`: stories prepared for a class, with the
 *            steps left out (`skipped`) and what the pupils' devices show (`pupils`)
 * </code>
 */

import { myEpochKeys } from '../../areas/area';
import type { Me } from '../../core/me';
import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import { deleteSession, loadEvents, loadSession, loadSessions, openEvent, postEvents, sealForSession, sessionKeyOf, type SessionRow } from '../live';
import { createSessionFrom } from '../sessionCore';
import type { PupilsShow } from '../follow/followModel';
import type { CogitaLibrary } from '../store';
import { DEFAULT_THRESHOLDS, isFlowPart, readLessonConfig, type AssignTarget, type LessonConfig, type LessonPart, type ShowVotes, type Thresholds } from './lessonTally';
import { NEW_TOGETHER, type Together } from './together';
import { readPlanRun, type PlanRun } from './lessonPlan';

export interface NewLesson {
  readonly areaId: string;
  readonly title: string;
  readonly parts: readonly LessonPart[];
  readonly showVotes?: ShowVotes;
  readonly thresholds?: Thresholds;
  /** 2026-11-22 (I11) — der Plan, aus dem die Stunde entsteht (`lessonPlan.ts`), unverändert mitgenommen. */
  readonly plan?: unknown;
  /** 2026-12-21 — Uhr und Weitergehen (`together.ts`). */
  readonly together?: Together;
  /** 2026-12-23 (§14.6) — wie lange Link und Code der Stunde leben (15–240 Minuten); fehlt: 2 h. */
  readonly joinMinutes?: number;
  /** 2026-12-26 (F7) — what the pupils' devices show between questions, and the steps left out (`skipKey`). */
  readonly pupils?: PupilsShow;
  readonly skipped?: readonly string[];
}

const configOf = (input: NewLesson) => ({
  title: input.title, parts: input.parts, showVotes: input.showVotes ?? 'after', thresholds: input.thresholds ?? DEFAULT_THRESHOLDS,
  ...(input.plan === undefined ? {} : { plan: input.plan }),
  together: input.together ?? { ...NEW_TOGETHER, seconds: 0 },
  ...(input.pupils === undefined ? {} : { pupils: input.pupils }),
  ...(input.skipped === undefined || input.skipped.length === 0 ? {} : { skipped: input.skipped })
});

/** Eine Stunde anlegen — gibt ihre Kennung zurück (der Leiter öffnet sie gleich). */
export async function createLesson(lib: CogitaLibrary, me: Me, input: NewLesson): Promise<string> {
  const session = await createSessionFrom(lib, me, { areaId: input.areaId, kind: 'lesson', title: input.title, joinLink: true, joinCode: true, joinMinutes: input.joinMinutes }, configOf(input),
    { flow: input.parts.find(isFlowPart)?.flow ?? null, library: lib.libraryId, lesson: true });
  return session.sessionId;
}

/* -- Gespeicherte Planungen (I11) ----------------------------------------------------------------------------------------- */

/**
 * Ist diese Sitzung eine gespeicherte Planung? Eine Stunde ohne Code und ohne Link, nicht laufend — eine Stunde, die läuft, hat
 * immer einen Code (`createLesson`), darum verwechselt keine Liste die beiden.
 */
export const isPlanSession = (s: Pick<SessionRow, 'kind' | 'joinCode' | 'joinable' | 'state'>): boolean =>
  s.kind === 'lesson' && s.joinCode === null && !s.joinable && s.state !== 'running' && s.state !== 'lobby';

export interface SavedPlan {
  readonly sessionId: string;
  readonly areaId: string;
  readonly config: LessonConfig;
  readonly updatedAt: string;
  /** 2026-12-06 — die Stunde nach diesem Plan, die gerade läuft (oder lief): bei welchem Punkt, was dabei entstand (`plan-run`). */
  readonly run: PlanRun | null;
  readonly epoch: number;
}

/** Eine Planung speichern: neu (ohne `sessionId`) oder ihre Einstellung ersetzen. Gibt die Kennung zurück. */
export async function savePlan(lib: CogitaLibrary, me: Me, input: NewLesson, sessionId?: string | null): Promise<string> {
  const keys = await myEpochKeys(me.ring, input.areaId);
  if (keys.size === 0) throw new Error(t('cogitaViewsStats.sess.noAreaKey'));
  if (sessionId !== undefined && sessionId !== null) {
    const { session } = await loadSession(sessionId);
    const areaKey = keys.get(session.epoch);
    if (areaKey === undefined) throw new Error(t('cogitaViewsStats.sess.noAreaKey'));
    const eventId = newId();
    await postEvents(sessionId, [{ eventId, kind: 'config', epoch: session.epoch, sealed: await sealForSession(await sessionKeyOf(areaKey, sessionId, session.epoch), eventId, configOf(input)) }]);
    return sessionId;
  }
  /* Angehalten: keine Liste zeigt sie als laufende Stunde; eine neue Einstellung nimmt sie weiter an. */
  const made = await createSessionFrom(lib, me, { areaId: input.areaId, kind: 'lesson', title: input.title, joinLink: false, joinCode: false, deliver: false, state: 'paused' }, configOf(input),
    { library: lib.libraryId, lesson: true, plan: true });
  return made.sessionId;
}

/**
 * 2026-12-06 — DIE STUNDE NACH EINEM PLAN MIT PUNKTEN: wo sie steht, steht im Strom der Planung selbst (`plan-run`, versiegelt,
 * das neueste gilt) — so geht sie auf jedem Gerät der Lehrerin weiter, ohne neue Ablage.
 */
export async function savePlanRun(me: Me, plan: Pick<SavedPlan, 'sessionId' | 'areaId' | 'epoch'>, run: PlanRun): Promise<void> {
  const keys = await myEpochKeys(me.ring, plan.areaId);
  const areaKey = keys.get(plan.epoch);
  if (areaKey === undefined) throw new Error(t('cogitaViewsStats.sess.noAreaKey'));
  const eventId = newId();
  await postEvents(plan.sessionId, [{ eventId, kind: 'plan-run', epoch: plan.epoch, sealed: await sealForSession(await sessionKeyOf(areaKey, plan.sessionId, plan.epoch), eventId, run) }]);
}

/** 2026-12-26 — a plan of the old planner (its way, its points), not a prepared lesson: it stands under "Older". */
export const isOldPlan = (p: Pick<SavedPlan, 'config'>): boolean => p.config.plan !== undefined;

/** Die gespeicherten Planungen einer Klasse für diese Baza — die neuesten zuerst. `rows`: ihre Sitzungen, wenn sie schon da sind. */
export async function loadPlans(lib: CogitaLibrary, me: Me, areaId: string, rows?: readonly SessionRow[]): Promise<SavedPlan[]> {
  const sessions = rows ?? (await loadSessions(areaId, lib.libraryId)).sessions;
  const keys = await myEpochKeys(me.ring, areaId);
  const out: SavedPlan[] = [];
  for (const s of sessions.filter(isPlanSession).slice(0, 40)) {
    const areaKey = keys.get(s.epoch);
    if (areaKey === undefined) continue;
    try {
      const key = await sessionKeyOf(areaKey, s.sessionId, s.epoch);
      const { events } = await loadEvents(s.sessionId, 0);
      const last = events.filter((e) => e.kind === 'config').pop();
      const keyOf = { session: (e: number) => (e === s.epoch ? key : undefined) };
      const config = last === undefined ? null : readLessonConfig(await openEvent(last, keyOf));
      const lastRun = events.filter((e) => e.kind === 'plan-run').pop();
      const run = lastRun === undefined ? null : readPlanRun(await openEvent(lastRun, keyOf));
      /* 2026-12-26 — mit `follow`: eine Stunde, die halbwegs angehalten wurde (`startClassLesson.ts` `classLessons`), keine Planung. */
      if (config !== null && config.follow !== true) out.push({ sessionId: s.sessionId, areaId, config, updatedAt: s.updatedAt, run, epoch: s.epoch });
    } catch { /* eine Planung, die sich nicht öffnen lässt */ }
  }
  return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

/** Eine Planung löschen (die Stunden, die aus ihr entstanden, bleiben). */
export const deletePlan = (sessionId: string): Promise<unknown> => deleteSession(sessionId);

interface NewAssignment {
  readonly areaId: string;
  readonly title: string;
  readonly target: AssignTarget;
  readonly name: string;
  /** Die Frist (ISO) — oder keine. */
  readonly until: string | null;
}

/** Eine Zadanie anlegen: Ziel + Klasse + Frist, EIN Ding. */
export async function createAssignment(lib: CogitaLibrary, me: Me, input: NewAssignment): Promise<string> {
  const config = { title: input.title, target: input.target, name: input.name, at: Date.now() };
  const session = await createSessionFrom(lib, me, { areaId: input.areaId, kind: 'task', title: input.title, joinLink: false, joinCode: false, endsAt: input.until }, config,
    { library: lib.libraryId, task: input.target.kind });
  return session.sessionId;
}
