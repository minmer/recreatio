/** 2026-12-29 — looking at what exists round a group, and writing the page (`docStarts.ts` says what stands on it). */

import { openSubpage } from '../../areas/access';
import type { AreaRow } from '../../areas/area';
import { setPageController } from '../../areas/controllers';
import { loadProfile, openCard, saveProfile, type ProfileState } from '../../areas/profile';
import { loadCalendars } from '../../calendar/calendar';
import { loadProgram } from '../../calendar/program';
import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { keysFor } from '../../core/ringOf';
import { WorkspaceError, type Who } from '../../core/session';
import { selfOf } from '../../roles/roles';
import { setPageAreas } from '../../workspace/desk';
import { areasNow, invalidate, modulesNow, refreshDesk } from '../../workspace/viewData';
import { savePage, saveParts, type DraftPart } from '../page';
import { onlyMe } from './docDraft';
import { formsToShow } from './docMake';
import { aboutGroups, bearsName, partsOf, type Around, type Start } from './docStarts';
import { areasBelow } from './docWhy';

export async function lookAround(areaId: string, areas: readonly AreaRow[], profiles: ReadonlyMap<string, ProfileState>, ring: Ring | null): Promise<Around> {
  const state = profiles.get(areaId) ?? await loadProfile(areaId);
  const below = areasBelow(areas, [areaId], true);
  const [card, calendars, modules] = await Promise.all([
    state.profile?.card == null ? null : openCard(state.profile.card, areaId, ring).catch(() => null),
    loadCalendars().then((c) => c.calendars.filter((x) => x.archived !== true && below.includes(x.areaId)), () => []),
    modulesNow().catch(() => [])
  ]);
  const itemId = state.profile?.itemId ?? null;
  /* A program is worth its own place only when the date has parts; the date itself stands in the head. */
  const program = itemId === null ? null : await loadProgram(itemId).then((p) => (p.items.length > 1 ? { calendar: p.calendarId, item: itemId } : null), () => null);
  const kinds = below.filter((id) => id !== areaId).map((id) => profiles.get(id)?.profile).filter((p) => p != null && p.archivedAt === null);
  const own = calendars.filter((c) => c.areaId === areaId);
  const plain = calendars.filter((c) => c.itemKind !== 'mass');
  return {
    areaId,
    title: card?.title.trim() || areas.find((a) => a.areaId === areaId)?.name || '',
    lead: card?.lead.trim() ?? '',
    controller: state.controller,
    massCalendars: calendars.filter((c) => c.itemKind === 'mass').map((c) => c.calendarId),
    calendars: (own.some((c) => c.itemKind !== 'mass') ? own.filter((c) => c.itemKind !== 'mass') : plain).map((c) => c.calendarId),
    events: kinds.filter((p) => p!.kind === 'event' && !p!.ended).length,
    groups: kinds.filter((p) => p!.kind === 'group').length,
    forms: formsToShow(modules).filter((m) => m.areaId === areaId && !m.closed).map((m) => m.moduleId),
    program
  };
}

export interface StartInput {
  readonly start: Start;
  readonly around: Around | null;
  readonly title: string;
  readonly body: string;
  /** The page exists already (an empty one), or is made here. */
  readonly path: string;
  readonly make: boolean;
  /** `me`: not for anybody else yet; `group`: for the people of the group; `all`: the access stays as it is. */
  readonly seenBy: 'me' | 'group' | 'all';
}

/** `note`: the page stands, and one thing beside it did not work. */
export async function startPage(who: Who, input: StartInput, onStage: (what: string) => void): Promise<{ readonly note: string | null }> {
  const { graph, ring } = await keysFor(who);
  const me = selfOf(graph);
  if (me === null || ring === null) throw new WorkspaceError(t('pageDocEdit.needKeys'));
  onStage(t('pageDocEdit.start.making'));
  if (input.make) await openSubpage(input.path, me.id);
  const areaId = input.around?.areaId ?? null;
  /* First closed, then written. */
  if (input.seenBy === 'group' && areaId !== null) await setPageAreas(input.path, [areaId]);
  else if (input.seenBy !== 'all') await onlyMe(input.path, who);
  let note: string | null = null;
  if (areaId !== null && input.around!.controller !== null) {
    await setPageController(input.path, areaId).catch((e: unknown) => { note = e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed'); });
  }
  const lead = input.around?.lead ?? '';
  await savePage(input.path, { title: input.title.trim(), lead: lead === '' ? null : lead });
  await saveParts(input.path, partsOf(input.start, input.around, { news: t('pageDocEdit.start.news'), dates: t('pageDocEdit.start.dates'), about: t('pageDocEdit.start.about'), newsBody: input.body.trim() }, newId));
  /* The group gets its page, so that lists and links know where it is. One that has a page keeps it. A page only I see is taken when it is published. */
  if (areaId !== null && input.seenBy !== 'me') {
    const now = await loadProfile(areaId).catch(() => null);
    if (now?.admin === true && now.profile !== null && now.profile.main === null) {
      await saveProfile(areaId, { path: input.path }).catch((e: unknown) => { note = e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed'); });
    }
  }
  invalidate();
  refreshDesk();
  return { note };
}

/**
 * Everybody may read the page from now on. The group it is about gets it as its page, as it would have at the start: only one without a page,
 * and only when the page bears its name (an announcement with a card of an event on it is not the page of that event).
 */
export async function publishPage(who: Who, path: string, title: string, parts: readonly DraftPart[]): Promise<void> {
  await setPageAreas(path, []);
  try {
    const [{ ring }, areas] = await Promise.all([keysFor(who), areasNow()]);
    for (const areaId of aboutGroups(parts)) {
      const now = await loadProfile(areaId).catch(() => null);
      if (now?.admin !== true || now.profile === null || now.profile.main !== null) continue;
      const card = now.profile.card == null ? null : await openCard(now.profile.card, areaId, ring).catch(() => null);
      if (!bearsName(title, [card?.title, areas.find((a) => a.areaId === areaId)?.name])) continue;
      await saveProfile(areaId, { path });
      break;
    }
  } catch { /* The page is published; its group can still be told in its own settings. */ }
  invalidate();
  refreshDesk();
}
