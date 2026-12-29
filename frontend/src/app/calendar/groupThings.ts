/**
 * §9 Gruppenfenster, Dinge — DIE KALENDER, DIE NÄCHSTEN TREFFEN und DIE AUFGABEN DIESER GRUPPE.
 *
 * 2026-12-29 — for whoever stands at the entrance of the group (`groupspace/caller.ts`): an account and an access link read the agenda
 * and the tasks of their roles, a seat reads the calendars its place opens. Every text is opened here with the key the caller holds.
 */

import { fmtDate, t } from '../core/i18n';
import { fromBase64Url, openText } from '../core/crypto';
import type { Caller } from '../groupspace/caller';
import { registerGroupThings, THING_ORDER, type DateThing, type TaskThing, type ThingLine } from '../people/things';
import { viewPath } from '../routes';
import { kindWord, loadAgenda, type AgendaOccurrence } from './agenda';
import { emptyTexts, itemFieldAad, loadCalendars, loadPublic, putText, type ItemTexts, type Occurrence } from './calendar';
import { afterState, loadTasks, markDone, markUndone, openTasks, windowState, type OpenTask, type TaskOccurrence } from './tasks';
import { keyOf } from '../core/dayMath';

const DAY = 86_400_000;
/** The window of a group: a few dates of the next weeks. The entrance: what lies ahead for half a year. */
const DAYS = 30;
const SHOWN = 3;
const DAYS_WHOLE = 190;
const SHOWN_WHOLE = 80;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function textsOf(caller: Caller, one: Pick<Occurrence, 'itemId' | 'fields'>): Promise<ItemTexts> {
  const out = emptyTexts();
  await Promise.all(one.fields.map(async (f) => {
    try {
      const key = await caller.key(f.areaId, f.epoch);
      if (key !== undefined) putText(out, f.field, await openText(key, itemFieldAad(one.itemId, f.field), fromBase64Url(f.sealed)));
    } catch { /* not for this reader: the open title or the word of the kind stands there */ }
  }));
  return out;
}

async function occurrencesOf(caller: Caller, areaId: string, from: Date, to: Date): Promise<readonly (Occurrence | AgendaOccurrence)[]> {
  if (caller.kind !== 'seat') return (await loadAgenda(from, to)).occurrences.filter((o) => same(o.areaId, areaId));
  const all = await Promise.all(caller.calendars.map((c) => loadPublic(c.calendarId, from, to, undefined, caller.token)));
  return all.flatMap((d) => d.occurrences);
}

/**
 * Pure — what stands in the row of dates: nothing cancelled long ago, nothing past; a point of the programme of one day belongs under its
 * whole, a meeting of a course (its whole lasts for weeks, or lies outside) is a date of its own.
 */
export function datesAhead<T extends Pick<Occurrence, 'itemId' | 'startsAt' | 'endsAt' | 'parentItemId'>>(all: readonly T[], now: Date): T[] {
  const whole = new Map(all.map((o) => [o.itemId, o]));
  const pointOfDay = (o: T): boolean => {
    const parent = o.parentItemId == null ? undefined : whole.get(o.parentItemId);
    return parent !== undefined && Date.parse(parent.endsAt) - Date.parse(parent.startsAt) <= 4 * DAY;
  };
  return all.filter((o) => new Date(o.endsAt) > now && !pointOfDay(o)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

const wordsOf = (d: Pick<DateThing, 'start' | 'allDay'>): string => fmtDate(new Date(d.start), d.allDay
  ? { weekday: 'short', day: 'numeric', month: 'short' }
  : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

registerGroupThings({
  id: 'meetings',
  order: THING_ORDER.meetings,
  load: async (areaId, { caller, whole }) => {
    const now = new Date();
    const found = datesAhead(await occurrencesOf(caller, areaId, now, new Date(now.getTime() + (whole ? DAYS_WHOLE : DAYS) * DAY)), now)
      .filter((o) => whole || o.status !== 'cancelled')
      .slice(0, whole ? SHOWN_WHOLE : SHOWN);
    return Promise.all(found.map(async (o): Promise<ThingLine> => {
      const texts = await textsOf(caller, o);
      const date: DateThing = {
        itemId: o.itemId, start: o.startsAt, end: o.endsAt, allDay: o.allDay, place: texts.location, cancelled: o.status === 'cancelled', partOf: o.parentItemId ?? null
      };
      return {
        key: `meeting:${o.itemId}:${o.occurrenceAt}`, kind: 'date', icon: 'clock', label: texts.title ?? o.titlePublic ?? kindWord(o.kind),
        /* The day in the calendar; a seat has no calendar of its own. */
        href: caller.kind === 'seat' ? null : viewPath('calendar', keyOf(new Date(o.startsAt))),
        note: wordsOf(date), date
      };
    }));
  }
});

registerGroupThings({
  id: 'calendar',
  order: THING_ORDER.calendar,
  load: async (areaId, { caller }) => {
    const found = caller.kind === 'seat' ? caller.calendars : (await loadCalendars()).calendars.filter((c) => same(c.areaId, areaId));
    return found.map((c): ThingLine => ({
      key: `calendar:${c.calendarId}`, kind: 'calendar', icon: 'calendar', label: c.title, href: caller.kind === 'seat' ? null : viewPath('calendar'), note: t('people.things.calendar')
    }));
  }
});

/** Pure — the one occurrence of a task somebody has to know about now: what is late, what is open, what comes, what was just done. */
export function taskNow(task: Pick<OpenTask, 'occurrences' | 'overdue'>, now: Date): { one: TaskOccurrence; late: boolean; done: boolean } | null {
  const late = [...task.overdue ?? []].sort((a, b) => b.at.localeCompare(a.at))[0];
  if (late !== undefined) return { one: late, late: true, done: false };
  const by = (state: string) => task.occurrences.filter((o) => windowState(o, now) === state).sort((a, b) => a.at.localeCompare(b.at));
  const missed = by('missed').slice(-1)[0];
  if (missed !== undefined) return { one: missed, late: true, done: false };
  const open = by('open')[0] ?? null;
  if (open !== null) return { one: open, late: false, done: false };
  const done = by('done').slice(-1)[0];
  const next = by('upcoming')[0];
  /* Ticked a moment ago: it stays, ticked, for the day. Otherwise the next one. */
  if (done !== undefined && (next === undefined || keyOf(new Date(done.doneAt!)) === keyOf(now))) return { one: done, late: false, done: true };
  return next === undefined ? null : { one: next, late: false, done: false };
}

registerGroupThings({
  id: 'tasks',
  order: THING_ORDER.tasks,
  load: async (areaId, { caller, whole }) => {
    /* A seat has no tasks of the group; what its forms still want from it comes from `steps/groupThings.ts`. */
    if (caller.kind === 'seat') return [];
    const now = new Date();
    const { tasks } = await loadTasks(new Date(now.getTime() - DAY), new Date(now.getTime() + 21 * DAY));
    const may = caller.kind === 'account' && caller.level !== 'read';
    /*
     * A task here belongs to whoever it stands under (`ownerRoleId`); it knows no other person. Whoever only reads sees theirs, and not the
     * work of those who lead ("book the coach"): it is not even opened for them.
     */
    const works = caller.level !== 'read' || (caller.kind === 'account' && caller.area.mayCertify === true);
    const mine = new Set((caller.kind === 'link' ? caller.held.roles.map((r) => r.roleId) : caller.me.roles.map((r) => r.id)).map((id) => id.toLowerCase()));
    const opened = await openTasks(caller.me.ring, tasks.filter((x) => same(x.areaId, areaId) && (works || mine.has(x.ownerRoleId.toLowerCase()))));
    const by = caller.me.person.id;
    const lines = opened.flatMap((task): ThingLine[] => {
      let state: TaskThing | null = null;
      if (task.kind === 'after') {
        const after = afterState(task, now);
        const today = task.lastDoneAt !== null && keyOf(new Date(task.lastDoneAt)) === keyOf(now);
        state = {
          done: today, due: after.due.toISOString(), late: after.late,
          set: !may ? null : (done) => (done ? markDone(task.taskId, by) : task.lastSettledAt === null ? Promise.resolve() : markUndone(task.taskId, task.lastSettledAt))
        };
      } else {
        const found = taskNow(task, now);
        if (found !== null) {
          const { one } = found;
          state = { done: found.done, due: one.endsAt, late: found.late, set: !may ? null : (done) => (done ? markDone(task.taskId, by, one.at) : markUndone(task.taskId, one.at)) };
        }
      }
      if (state === null || (!whole && state.done)) return [];
      return [{
        key: `task:${task.taskId}`, kind: 'task', icon: 'check', label: task.title, href: may ? viewPath('calendar') : null,
        note: state.due === null ? t('people.things.task') : fmtDate(new Date(state.due), { weekday: 'short', day: 'numeric', month: 'short' }), task: state
      }];
    });
    lines.sort((a, b) => Number(a.task!.done) - Number(b.task!.done) || (a.task!.due ?? '9').localeCompare(b.task!.due ?? '9'));
    return whole ? lines : lines.slice(0, SHOWN);
  }
});
