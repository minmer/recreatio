/** The groups above „Osoby": opened last first, with the day; a tap opens the group's own page. */

import { useState } from 'react';

import { useAhead } from '../core/ahead';
import { fmtDate, useT } from '../core/i18n';
import { useOfficeRing } from '../forms/entrySubject';
import { deskTask, useGroups, type Groups } from './groupLoad';
import type { PeopleGroup } from './peopleGroups';
import { groupPath } from './peoplePaths';

const AT_FIRST = 6;

/** „today", „yesterday", else the date. */
export function useOpenedWords(): (iso: string | undefined) => string {
  const t = useT();
  return (iso) => {
    if (iso === undefined) return t('peopleGroup.neverOpened');
    const at = new Date(iso);
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
    if (days <= 0) return t('peopleGroup.openedToday', { time: fmtDate(at, { hour: '2-digit', minute: '2-digit' }, t.lang) });
    if (days === 1) return t('peopleGroup.openedYesterday');
    return t('peopleGroup.openedOn', { date: fmtDate(at, { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) });
  };
}

export function GroupCards({ all, now = null }: { all: Groups; now?: string | null }) {
  const t = useT();
  const words = useOpenedWords();
  const [more, setMore] = useState(false);
  const groups = all.groups;
  if (groups === undefined) return <p className="wk-side-quiet" role="status">{t('common.loading')}</p>;
  if (groups.length === 0) return <p className="wk-side-quiet">{all.list === null ? t('common.loading') : t('peopleGroup.none')}</p>;
  const about = (g: PeopleGroup) => (g.kind === 'area' ? t('peopleGroup.about.area', { count: g.count })
    : g.kind === 'folder' ? t('peopleGroup.about.folder', { count: g.count, forms: t('peopleGroup.forms', { count: g.forms.length }) })
      : t('peopleGroup.about.form', { count: g.count }));
  return (
    <>
      <ul className="wk-group-cards" data-people-groups="">
        {(more ? groups : groups.slice(0, AT_FIRST)).map((g) => (
          <li key={g.key}>
            <a className="wk-group-card" href={groupPath(g.key)} aria-current={g.key === now ? 'page' : undefined} data-people-group={g.key}>
              <strong>{g.name}</strong>
              <span>{about(g)}</span>
              <span>{words(all.opened.get(g.key))}</span>
            </a>
          </li>
        ))}
      </ul>
      {groups.length > AT_FIRST && (
        <button type="button" className="wk-link-btn wk-group-cards-more" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? t('common.showLess') : t('peopleGroup.allGroups', { count: groups.length })}
        </button>
      )}
    </>
  );
}

/** 2026-12-26 — the people of the groups opened last, ready before the tap (`core/preload.ts`): the last one, with „everything" three. */
function useGroupsAhead({ groups, opened }: Groups): void {
  const { ring } = useOfficeRing();
  const last = (groups ?? []).filter((g) => opened.has(g.key)).slice(0, 3);
  useAhead(() => (ring == null ? [] : last.flatMap((g, i) => g.forms.map((m) => deskTask(m.moduleId, ring, i === 0 ? 'light' : 'full')))), [ring, last.map((g) => g.key).join(',')]);
}

export function GroupPicks() {
  const t = useT();
  const all = useGroups();
  useGroupsAhead(all);
  return (
    <section className="wk-group-picks" aria-label={t('peopleGroup.groups')}>
      <h2 className="wk-h2">{t('peopleGroup.groups')}</h2>
      <GroupCards all={all} />
    </section>
  );
}
