/**
 * 2026-12-29 — WHAT A PERSON WITHOUT AN ACCOUNT STILL HAS TO DO: the steps and further forms of their own sign-ups, as things of the
 * entrance of a group. They are done on their own page (the seat); here one sees that they wait.
 */

import { areaReader } from '../areas/areaRead';
import { moduleNameAad, openWith } from '../core/names';
import { fmtDate, t } from '../core/i18n';
import { registerGroupThings, THING_ORDER, type ThingLine } from '../people/things';
import { linkTo } from '../seats/seatKeep';
import { filledNow, openSteps, stepsFor } from './steps';

registerGroupThings({
  id: 'steps',
  order: THING_ORDER.tasks,
  load: async (_areaId, { caller }) => {
    if (caller.kind !== 'seat') return [];
    const reader = areaReader();
    const href = linkTo(caller.token);
    const out: ThingLine[] = [];
    for (const form of caller.portal.forms ?? []) {
      const keys = new Map<string, Uint8Array>();
      for (const s of form.steps) {
        const key = await reader.key(s.areaId, s.epoch);
        if (key !== undefined) keys.set(`${s.areaId}:${s.epoch}`, key);
      }
      const steps = await openSteps(form.steps, (areaId, epoch) => keys.get(`${areaId}:${epoch}`));
      const extensions = await Promise.all(form.extensions.filter((x) => !x.closed).map(async (x) => {
        const key = x.nameSealed == null || x.nameEpoch == null || x.areaId == null ? undefined : await reader.key(x.areaId, x.nameEpoch);
        return { ...x, audience: 'person' as const, name: (key === undefined ? null : await openWith(key, moduleNameAad(x.moduleId), x.nameSealed!)) ?? t('seats.extension') };
      }));
      const states = stepsFor({
        hasSeat: true, confirmedAt: form.confirmedAt, extensions, filled: new Map(form.extensions.flatMap((e) => (e.registrationId === null || !filledNow(e.repeat, e) ? [] : [[e.moduleId, e.registrationId] as const]))),
        steps, marks: form.marks, tasks: form.tasks, forPerson: true
      });
      for (const s of states) {
        if (s.doneBy !== 'person' || !s.visibleToPerson) continue;
        /* Checked once is no news at the entrance; the own page still shows it. */
        if (s.key === 'confirm' && s.status === 'done') continue;
        out.push({
          key: `step:${form.registrationId}:${s.key}`, kind: 'task', icon: 'check', label: s.label, href,
          note: s.dueAt === null ? null : fmtDate(new Date(s.dueAt), { weekday: 'short', day: 'numeric', month: 'short' }),
          task: { done: s.status === 'done', due: s.dueAt, late: s.status === 'overdue', set: null }
        });
      }
    }
    return out.sort((a, b) => Number(a.task!.done) - Number(b.task!.done));
  }
});
