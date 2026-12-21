/**
 * 2026-12-06 — EINE STUNDE NACH EINEM PLAN MIT PUNKTEN FÜHREN (`lessonPlan.ts` Punkte, `PlanRunView` in `LessonPlanner.tsx`).
 *
 * <code>
 *   „Weiter"   1. den jetzigen Punkt verlassen: die Sitzung, die er anlegte, endet (finished — die Schüler sehen ihr Ergebnis);
 *                 eine im eigenen Tempo läuft bis zu ihrer Frist weiter
 *              2. den nächsten betreten:
 *                   explore   die Welt der Klasse wird, was der Punkt vorbereitet hat (die Teilwelt, `setClassView`)
 *                   session   die Sitzung entsteht JETZT (das gemeinsame Formular, `createFromDraft`) im Bereich der Klasse —
 *                             die Schüler sehen sie auf der Seite ihrer Klasse (`ClassSessions.tsx`)
 *                   lesson    die Teile des Plans als Stunde (`createLesson`), ebenso auf der Seite der Klasse
 *              3. der Stand geht in den Strom der Planung (`plan-run`) — jedes Gerät der Lehrerin führt weiter
 * </code>
 */

import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import type { Me } from '../../core/me';
import { setClassView, worldPresets } from '../classes/subWorld';
import { setSessionState, SESSION_KIND_LABEL } from '../live';
import { createFromDraft } from '../SessionForm';
import { pickClass } from '../sessionDraft';
import type { CogitaLibrary } from '../store';
import { createLesson, savePlanRun, type SavedPlan } from './lessonApi';
import { planJson, stepOf, type LessonPlanDoc, type PlanPoint, type PlanRun } from './lessonPlan';

interface Klass { readonly areaId: string; readonly name: string }

/** Was die Klasse beim Erkunden sieht — ein Zestaw in seinem jetzigen Stand, sonst die Abschrift; `null`: die ganze Welt. */
const worldOf = (lib: CogitaLibrary, p: Extract<PlanPoint, { kind: 'explore' }>) =>
  (p.world.preset === null ? null : worldPresets(lib).find((x) => x.id === p.world.preset)?.only) ?? p.world.only;

/** Einen Punkt betreten — gibt die Kennung der Sitzung zurück, die dabei entstand (oder null). */
async function enter(lib: CogitaLibrary, me: Me, klass: Klass, plan: SavedPlan, doc: LessonPlanDoc, p: PlanPoint): Promise<string | null> {
  if (p.kind === 'explore') {
    if (!lib.writes) throw new Error(t('cogitaLesson.run.noWrite'));
    await setClassView(lib, klass, worldOf(lib, p), t('cogitaSubWorld.viewName', { name: klass.name }));
    return null;
  }
  if (p.kind === 'session') {
    /* Immer im Bereich DIESER Klasse (eine Kopie des Plans in einer anderen Klasse legt sie dort an); Link und Code wie gewählt. */
    const draft = { ...pickClass(p.draft, klass.areaId), link: p.draft.link, code: p.draft.code };
    return createFromDraft(lib, me, draft, SESSION_KIND_LABEL[draft.kind],
      (problem) => (problem === 'noFlow' ? t('cogitaViewsStats.sess.noFlow') : t('cogitaViewsStats.sess.noAreaKey')));
  }
  /* Die Teile, wie sie beim Speichern aus dem Plan gerechnet wurden (`lessonPartsOf` mit den Karten der Welt). */
  if (plan.config.parts.length === 0) throw new Error(t('cogitaLesson.run.noParts'));
  return createLesson(lib, me, { areaId: klass.areaId, title: plan.config.title, parts: plan.config.parts, showVotes: plan.config.showVotes, thresholds: plan.config.thresholds, together: plan.config.together, plan: planJson(doc) });
}

/**
 * „WEITER" (oder „Beginnen", wenn noch nichts lief, oder „Noch einmal", wenn sie vorbei war): verlässt, betritt, schreibt den
 * Stand. Gibt den neuen Stand zurück.
 */
export async function advanceRun(lib: CogitaLibrary, me: Me, klass: Klass, plan: SavedPlan, doc: LessonPlanDoc, run: PlanRun | null): Promise<PlanRun> {
  const points = doc.points ?? [];
  const fresh = run === null || run.ended ? null : run;
  const step = stepOf(points, fresh);
  if (step.finish !== null) await setSessionState(step.finish, 'finished').catch(() => undefined);
  const made: Record<string, string> = { ...(fresh?.made ?? {}) };
  if (step.enter !== null) {
    const id = await enter(lib, me, klass, plan, doc, step.enter);
    if (id !== null) made[step.enter.key] = id;
  }
  const next: PlanRun = { run: fresh?.run ?? newId(), at: step.enter === null ? points.length : step.to, made, since: Date.now(), ended: step.enter === null };
  await savePlanRun(me, plan, next);
  return next;
}

/** „Beenden" mitten in der Stunde: der jetzige Punkt wird verlassen (seine Sitzung endet), die Stunde ist vorbei. */
export async function endRun(me: Me, plan: SavedPlan, doc: LessonPlanDoc, run: PlanRun): Promise<PlanRun> {
  const step = stepOf(doc.points ?? [], run);
  if (step.finish !== null) await setSessionState(step.finish, 'finished').catch(() => undefined);
  const next: PlanRun = { ...run, at: (doc.points ?? []).length, since: Date.now(), ended: true };
  await savePlanRun(me, plan, next);
  return next;
}
