/**
 * 2026-12-29 — THE LARGE STEPS OF A GROUP, only where they really exist: one appointment of its calendar that holds others on different
 * days (a course, a year of preparation). The programme of one day is no road, and neither is a row of ordinary meetings.
 */

import { loadPublic } from '../calendar/calendar';
import { loadProgram, openProgram } from '../calendar/program';
import { keyOf } from '../core/dayMath';
import type { ThingLine } from '../people/things';
import type { RoadStep } from '../ui/trail/Trail';
import type { Caller } from './caller';
import { titleOf } from './titles';

export const ROAD_MIN = 3;
export const ROAD_MAX = 9;

export interface Step { readonly key: string; readonly title: string; readonly start: Date; readonly end: Date; readonly cancelled: boolean }

/** Pure — the steps in their order; `null`: too few, too many, or all on one day. */
export function roadOf(steps: readonly Step[], now: Date, dayWord: (at: Date) => string): RoadStep[] | null {
  const live = steps.filter((s) => !s.cancelled).sort((a, b) => a.start.getTime() - b.start.getTime());
  if (live.length < ROAD_MIN || live.length > ROAD_MAX || new Set(live.map((s) => keyOf(s.start))).size < ROAD_MIN) return null;
  const at = live.findIndex((s) => s.end > now);
  return live.map((s, i): RoadStep => ({
    key: s.key, label: s.title, state: at === -1 || i < at ? 'done' : i === at ? 'now' : 'ahead',
    ...(i === at || i === live.length - 1 ? { note: dayWord(s.start) } : {})
  }));
}

/** The whole these dates belong to — the nearest one. */
export const wholeOf = (dates: readonly ThingLine[]): string | null => dates.find((d) => d.date?.partOf != null)?.date?.partOf ?? null;

export async function loadRoad(caller: Caller, dates: readonly ThingLine[], now: Date, dayWord: (at: Date) => string): Promise<RoadStep[] | null> {
  const whole = wholeOf(dates);
  if (whole === null) return null;
  if (caller.kind === 'seat') {
    /* A seat has no question for one programme: the points that are over come from its calendars, the others are here already. */
    const from = new Date(now.getTime() - 200 * 86_400_000);
    const past = (await Promise.all(caller.calendars.map((c) => loadPublic(c.calendarId, from, now, undefined, caller.token)))).flatMap((d) => d.occurrences);
    const known = new Map(dates.flatMap((d) => (d.date?.partOf === whole ? [[d.date.itemId, { key: d.date.itemId, title: d.label, start: new Date(d.date.start), end: new Date(d.date.end), cancelled: d.date.cancelled }] as const] : [])));
    for (const o of past) {
      if (o.parentItemId !== whole || known.has(o.itemId)) continue;
      known.set(o.itemId, { key: o.itemId, title: await titleOf(caller, o), start: new Date(o.startsAt), end: new Date(o.endsAt), cancelled: o.status === 'cancelled' });
    }
    return roadOf([...known.values()], now, dayWord);
  }
  const node = await openProgram((await loadProgram(whole)).items, caller.kind === 'account' ? caller.me.ring : null);
  return node === null ? null : roadOf(node.children.map((c) => ({ key: c.itemId, title: c.title, start: c.start, end: c.end, cancelled: c.cancelled })), now, dayWord);
}
