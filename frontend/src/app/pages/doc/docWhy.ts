/**
 * 2026-12-29 — WHY "AHEAD OF US" IS EMPTY although something is planned. The list shows groups that are events (`area_event` with the kind
 * "event") and have a PUBLIC MAIN PAGE; a plain calendar entry is none, an event without a page neither (`AreaEvent.cs`, `CardsSql`).
 * The author sees which ones wait, and what is missing.
 */

import type { AreaRow } from '../../areas/area';
import { loadProfile, type ProfileKind, type ProfileState } from '../../areas/profile';
import { loadCalendars } from '../../calendar/calendar';
import { areasNow, deskNow, modulesNow } from '../../workspace/viewData';
import { flag, idsOf, text, type RawConfig } from '../part';
import { eventsType } from './docLive';

export type WhyNot = 'noPage' | 'pageClosed' | 'over' | 'otherWord';
export interface Waiting { readonly areaId: string; readonly name: string; readonly why: WhyNot }

/** Pure: what keeps this group out of the list. `null`: nothing that can be seen from here, or it is another kind. */
export function whyNot(state: Pick<ProfileState, 'profile'>, type: ProfileKind, category: string, when: string, closedPages: ReadonlySet<string>): WhyNot | null {
  const p = state.profile;
  if (p === null || p.kind !== type) return null;
  if (p.main === null || p.main.path === null) return 'noPage';
  if (closedPages.has(p.main.path)) return 'pageClosed';
  if (type === 'event' && p.ended && when !== 'past' && when !== 'all') return 'over';
  if (category !== '' && (p.category ?? '').toLowerCase() !== category.toLowerCase()) return 'otherWord';
  return null;
}

export function areasBelow(areas: readonly Pick<AreaRow, 'areaId' | 'parentAreaId'>[], from: readonly string[], deep: boolean): readonly string[] {
  const out = [...from];
  if (deep) for (let i = 0; i < out.length && out.length < 500; i += 1) for (const a of areas) if (a.parentAreaId === out[i] && !out.includes(a.areaId)) out.push(a.areaId);
  return out;
}

/** The name of a form as its author knows it; `''` without one. */
export const nameOfForm = async (formId: string): Promise<string> =>
  (await modulesNow().catch(() => [])).find((m) => m.moduleId.toLowerCase() === formId.toLowerCase())?.name.trim() ?? '';

export async function whyEmpty(config: RawConfig): Promise<{ readonly waiting: readonly Waiting[]; readonly calendars: readonly string[] }> {
  const [areas, desk, calendars] = await Promise.all([areasNow(), deskNow(), loadCalendars().then((c) => c.calendars, () => [])]);
  const ids = areasBelow(areas, idsOf(text(config, 'areas')), flag(config, 'deep', true));
  const closed = new Set(desk.pages.filter((p) => (p.accessAreaIds ?? []).length > 0 || p.seal != null).map((p) => p.path));
  const type = eventsType(config);
  const waiting: Waiting[] = [];
  for (let i = 0; i < Math.min(ids.length, 60); i += 6) {
    const found = await Promise.all(ids.slice(i, i + 6).map((areaId) => loadProfile(areaId).then((s) => ({ areaId, s }), () => null)));
    for (const one of found) {
      if (one === null) continue;
      const why = whyNot(one.s, type, text(config, 'kind'), text(config, 'when'), closed);
      if (why !== null) waiting.push({ areaId: one.areaId, name: areas.find((a) => a.areaId === one.areaId)?.name ?? '', why });
    }
  }
  return { waiting, calendars: type === 'event' ? calendars.filter((c) => c.archived !== true && ids.includes(c.areaId)).map((c) => c.calendarId) : [] };
}
