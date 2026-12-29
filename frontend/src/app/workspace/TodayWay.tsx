/**
 * 2026-12-29 — "NOW" IN THE LOOK "TRAIL" (documentation/recreatio/DECISIONS.md R4): the day is a path, and one sees where on it one stands.
 *
 *   TodayWay      today from now on, then tomorrow: stops in the colour of their group, "you are here" between them
 *   WaitingPosts  what waits for me: one signpost each, the group's mark on it
 *   GroupPosts    my groups, the one with the nearest date first
 *
 * The data and what may be seen are those of `ViewParts.tsx`; the look "as before" goes on showing its boxes (`WorkspaceHome.tsx`).
 */

import { useSyncExternalStore } from 'react';

import type { AreaRow } from '../areas/area';
import type { OpenedItem } from '../calendar/agenda';
import { hueOf } from '../calendar/calendarModel';
import { addDays, keyOf, startOfDay } from '../core/dayMath';
import { useT } from '../core/i18n';
import { useMe } from '../core/me';
import type { Who } from '../core/session';
import { useNow } from '../masses/MassParts';
import { current, markFormSeen, markLinksSeen, subscribe } from '../notify/notify';
import { path, viewPath } from '../routes';
import { Loading } from '../ui/Loading';
import { farWords } from '../ui/trail/far';
import { Part, Post, Posts, Quiet, Stop, Way } from '../ui/trail/Trail';
import { alertItems, alertLabel, useAlertSettings } from './alerts';
import { agendaNow, areasNow, useKept } from './viewData';

/** The stops of one day are few; more than this and the day has a page of its own. */
const MOST = 7;
/** How far ahead a group's next date is looked for. */
const AHEAD = 14;
const GROUPS = 6;
/** The next stops of one group: this many, looked for this many days ahead. */
const STOPS = 4;
const SEASON = 90;

const clock = (at: Date, locale: string) => at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
const starts = (one: OpenedItem) => new Date(one.occurrence.startsAt);
const ends = (one: OpenedItem) => new Date(one.occurrence.endsAt);

export function TodayWay({ who }: { readonly who: Who }) {
  const t = useT();
  const me = useMe(who);
  const now = useNow();
  const items = useKept(me ? (from) => agendaNow(me.ring, 2, from) : null, [me]);
  const areas = useKept(areasNow, []);

  if (me === undefined || (me !== null && items === undefined)) return <Loading label={t('workspace.parts.loadingAgenda')} lines={4} />;
  if (me === null) return <Quiet>{t('workspace.parts.locked')}</Quiet>;
  if (items === null || items === undefined) return <p className="wk-error">{t('workspace.parts.agendaFailed')}</p>;

  const morrow = addDays(startOfDay(now), 1);
  const today = items.filter((one) => starts(one) < morrow && ends(one) > now);
  const next = items.filter((one) => starts(one) >= morrow);
  const whole = today.filter((one) => one.occurrence.allDay);
  const running = today.filter((one) => !one.occurrence.allDay && starts(one) <= now);
  const coming = today.filter((one) => !one.occurrence.allDay && starts(one) > now);
  const nameOf = (id: string) => (areas ?? []).find((a) => a.areaId === id)?.name;
  const day = (at: Date) => viewPath('calendar', keyOf(at));

  const stop = (one: OpenedItem, until: boolean) => (
    <Stop key={`${one.occurrence.itemId}${one.occurrence.occurrenceAt}`} hue={hueOf(one.occurrence.areaId)} href={day(starts(one))}
      at={one.occurrence.allDay ? undefined : clock(starts(one), t.locale)} title={one.title}
      sub={[until && !one.occurrence.allDay ? t('workspace.way.until', { time: clock(ends(one), t.locale) }) : null, one.location, nameOf(one.occurrence.areaId)].filter(Boolean).join(', ')} />
  );

  const here = running.length > 0 ? t('workspace.way.running')
    : coming.length > 0 ? t('workspace.way.nextStop', { far: farWords(starts(coming[0]!), now, t.locale) })
    : t('workspace.way.restFree');

  return (
    <Way label={t('workspace.way.label')} hue={25}>
      {whole.map((one) => stop(one, false))}
      <Stop state="here" at={clock(now, t.locale)} title={t('workspace.way.here')} sub={here} />
      {running.map((one) => stop(one, true))}
      {coming.slice(0, MOST).map((one) => stop(one, true))}
      {coming.length > MOST && <Stop title={t('workspace.way.moreToday', { count: coming.length - MOST })} href={day(now)} />}
      <Stop title={t('workspace.parts.tomorrow')} href={day(morrow)}
        sub={next.length === 0 ? t('workspace.way.tomorrowFree')
          : <>{next.slice(0, 4).map((one) => <span key={`${one.occurrence.itemId}${one.occurrence.occurrenceAt}`} className="tw-line">{one.occurrence.allDay ? '' : `${clock(starts(one), t.locale)} `}{one.title}</span>)}
            {next.length > 4 && <span className="tw-line">{t('workspace.way.moreThen', { count: next.length - 4 })}</span>}</>} />
    </Way>
  );
}

/** The next stops of one group, however far off they are. */
export function AreaWay({ who, scope }: { readonly who: Who; readonly scope: ReadonlySet<string> }) {
  const t = useT();
  const me = useMe(who);
  const now = useNow();
  const items = useKept(me ? (from) => agendaNow(me.ring, SEASON, from) : null, [me]);
  if (me === undefined || (me !== null && items === undefined)) return <Loading label={t('workspace.parts.loadingAgenda')} lines={3} />;
  if (me === null) return <Quiet>{t('workspace.parts.locked')}</Quiet>;
  if (items === null || items === undefined) return <p className="wk-error">{t('workspace.parts.agendaFailed')}</p>;
  const coming = items.filter((one) => scope.has(one.occurrence.areaId) && ends(one) > now);
  if (coming.length === 0) return <Quiet>{t('workspace.way.noneAhead')}</Quiet>;
  return (
    <Way label={t('workspace.way.ahead')} hue={hueOf(coming[0]!.occurrence.areaId)}>
      {coming.slice(0, STOPS).map((one) => (
        <Stop key={`${one.occurrence.itemId}${one.occurrence.occurrenceAt}`} hue={hueOf(one.occurrence.areaId)} href={viewPath('calendar', keyOf(starts(one)))}
          title={one.title}
          sub={[farWords(starts(one), now, t.locale, one.occurrence.allDay), starts(one).toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' }), one.occurrence.allDay ? null : clock(starts(one), t.locale), one.location].filter(Boolean).join(', ')} />
      ))}
    </Way>
  );
}

export function WaitingPosts({ scope = null }: { readonly scope?: ReadonlySet<string> | null }) {
  const t = useT();
  const { digest } = useSyncExternalStore(subscribe, current);
  const [settings] = useAlertSettings();
  if (digest === null) return <Loading label={t('workspace.parts.checking')} lines={2} />;
  /* Today's dates stand on the path; here only what wants something from me. */
  const items = alertItems(digest, [], settings, scope);
  if (items.length === 0) return <Quiet>{t('workspace.parts.nothingWaits')}</Quiet>;
  return (
    <Posts>
      {items.map((one) => (
        <div key={one.key} className={one.seen === undefined ? 'tw-wait' : 'tw-wait has-seen'} data-alert={one.kind}>
          <Post plain href={one.href} title={one.label} sub={alertLabel(one.kind) === one.label ? undefined : alertLabel(one.kind)} far={one.detail} />
          {one.seen !== undefined && (
            <button type="button" className="wk-icon-btn tw-seen" title={t('workspace.alertList.seenTitle')} aria-label={t('workspace.alertList.seenAria', { name: one.label })}
              onClick={() => { if ('form' in one.seen!) void markFormSeen(one.seen.form); else markLinksSeen(); }}>✓</button>
          )}
        </div>
      ))}
    </Posts>
  );
}

export function GroupPosts({ who }: { readonly who: Who }) {
  const t = useT();
  const me = useMe(who);
  const now = useNow();
  const areas = useKept(areasNow, []);
  const items = useKept(me ? (from) => agendaNow(me.ring, AHEAD, from) : null, [me]);
  if (areas === undefined) return <Loading label={t('common.loading')} lines={3} />;
  const mine = (areas ?? []).filter((one) => one.myLevel !== null);
  if (mine.length === 0) return null;

  const nextOf = new Map<string, OpenedItem>();
  for (const one of items ?? []) if (starts(one) > now && !nextOf.has(one.occurrence.areaId)) nextOf.set(one.occurrence.areaId, one);
  const at = (one: AreaRow) => nextOf.get(one.areaId)?.occurrence.startsAt ?? '9';
  const shown = [...mine].sort((a, b) => at(a).localeCompare(at(b)) || a.name.localeCompare(b.name, t.locale)).slice(0, GROUPS);

  return (
    <Part title={t('workspace.way.groups')} more={shown.length < mine.length ? { label: t('workspace.home.all'), href: viewPath('areas') } : undefined}>
      <Posts>
        {shown.map((one) => {
          const next = nextOf.get(one.areaId);
          return (
            <Post key={one.areaId} hue={hueOf(one.areaId)} href={one.myLevel === 'admin' || one.personal === true || one.ownChat != null ? viewPath('areas', one.areaId) : path('moje', null, one.areaId)} title={one.name}
              sub={next?.title} far={next === undefined ? undefined : farWords(starts(next), now, t.locale, next.occurrence.allDay)} />
          );
        })}
      </Posts>
    </Part>
  );
}
