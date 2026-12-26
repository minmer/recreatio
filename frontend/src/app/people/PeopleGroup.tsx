/**
 * ONE GROUP, ALL OF ITS PEOPLE (2026-12-26) — e.g. everybody who came through one form: how far each one is, what is
 * missing, the chosen date, unread messages. Three ways to narrow it, each one line: how far they are (with numbers),
 * one step or sub-form, another form they did or did not fill in. The search looks into every answer.
 *
 * <code>
 *   Osoby › Sign-up 2027                                     [other groups]
 *   (All 87) (To do 41) (Overdue 6) (Complete 46) (Unread 3)
 *   [search in names, numbers, answers]  [step or sub-form ▾]  [another form ▾]
 *   Anna Nowak   600 700 800   7/9   missing: Goals, Date        ✉ 1
 * </code>
 * A name opens the person's whole page, with ◀ ▶ through exactly this list. The filter stands in the address.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAhead } from '../core/ahead';
import { useT } from '../core/i18n';
import { useRemembered } from '../core/prefs';
import { stepKindsIn } from '../forms/entryDesk';
import { useOfficeRing } from '../forms/entrySubject';
import { viewPath } from '../routes';
import { Unlock } from '../shell/Unlock';
import { bookingTagClass, bookingTags, progressOf } from '../steps/steps';
import { later } from '../ui/later';
import { Segment } from '../ui/Segment';
import { GroupCards } from './GroupPicks';
import { chatOf, deskTask, useDesks, useGroups, usePairs, useSeatChats, type SeatChat } from './groupLoad';
import {
  around, entriesOfPerson, filterGroup, formOfFilter, groupFiltered, groupFilterText, mainForms, NO_GROUP_FILTER, peopleOf, peopleOfArea,
  readGroupFilter, stateMatches, STATES, type GroupFilter, type GroupPerson, type PeopleGroup as Group
} from './peopleGroups';
import { groupPersonPath, groupPath } from './peoplePaths';

const PersonInGroup = later(() => import('./PersonPage').then((m) => m.PersonInGroup));

/** The filter from the address; a change replaces the address (no step in the browser's history). */
function useGroupFilter(): [GroupFilter, (next: GroupFilter) => void] {
  const [filter, setFilter] = useState(() => readGroupFilter(window.location.hash));
  useEffect(() => {
    const read = () => setFilter(readGroupFilter(window.location.hash));
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return [filter, useCallback((next: GroupFilter) => {
    setFilter(next);
    window.history.replaceState(window.history.state, '', `${window.location.hash.split('?')[0]}${groupFilterText(next)}`);
  }, [])];
}

export function PeopleGroupPage({ group, person }: { group: string; person: string | null }) {
  const t = useT();
  const all = useGroups();
  const g = all.groups?.find((one) => one.key === group);
  const [switching, setSwitching] = useState(false);

  /* Opening it puts it first — once per visit, and only when the kept order is there (else it would be written over). */
  const noted = useRef(false);
  useEffect(() => {
    if (noted.current || !all.ready || g === undefined) return;
    noted.current = true;
    all.note(group);
  });

  if (g === undefined) {
    const waiting = all.groups === undefined || (all.list === null && group.startsWith('area:'));
    return (
      <div className="wk-people">
        <p className="wk-side-quiet" role="status">{waiting ? t('common.loading') : t('peopleGroup.gone')}</p>
        <a className="wk-link" href={viewPath('people')}>{t('peopleGroup.back')}</a>
      </div>
    );
  }
  return (
    <div className="wk-people" data-people-group-page={group}>
      {person === null && (
        <header className="wk-group-top">
          <a className="wk-link" href={viewPath('people')}>{t('peopleGroup.back')}</a>
          <div className="wk-side-title">
            <h2 className="wk-h1">{g.name}</h2>
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" aria-expanded={switching} onClick={() => setSwitching(!switching)}>{t('peopleGroup.other')}</button>
          </div>
          {switching && <GroupCards all={all} now={group} />}
        </header>
      )}
      <GroupBody g={g} all={all} person={person} />
    </div>
  );
}

function GroupBody({ g, all, person }: { g: Group; all: ReturnType<typeof useGroups>; person: string | null }) {
  const t = useT();
  const { who, ring, retry } = useOfficeRing();
  const [filter, write] = useGroupFilter();
  const { desks, failed } = useDesks(g.forms.map((m) => m.moduleId), ring);
  const pairs = usePairs();
  const chats = useSeatChats();

  const others = useMemo(() => mainForms(all.modules).filter((m) => !g.forms.some((f) => f.moduleId === m.moduleId)), [all.modules, g.forms]);
  const wanted = formOfFilter(filter.form);
  const own = g.forms.some((m) => m.moduleId === wanted);
  /* 2026-12-26 — „alles" im Voraus (`core/preload.ts`): die anderen Formulare, für den Filter und die Seite eines Menschen. */
  useAhead(() => (ring == null || desks === null ? [] : others.map((m) => deskTask(m.moduleId, ring, 'full'))), [ring, desks === null, others]);
  const beside = useDesks(wanted === null || own ? [] : [wanted], ring);

  const people = useMemo(() => (g.kind === 'area' ? peopleOfArea(all.list?.rows ?? [], g.key.slice('area:'.length)) : desks === null ? null : peopleOf(desks, pairs, t.lang)), [g, all.list, desks, pairs, t.lang]);
  const unread = useCallback((p: GroupPerson) => chatOf(chats, p)?.unread ?? 0, [chats]);
  const inForm = useMemo(() => {
    if (wanted === null || people === null) return null;
    if (own) return (p: GroupPerson) => p.entries.some((e) => e.desk.formId === wanted);
    const desk = beside.desks?.[0];
    if (desk === undefined) return null;
    const there = new Set(people.filter((p) => entriesOfPerson(p, desk, pairs).length > 0).map((p) => p.key));
    return (p: GroupPerson) => there.has(p.key);
  }, [wanted, own, people, beside.desks, pairs]);
  const shown = useMemo(() => (people === null ? [] : filterGroup(people, filter, { unread, inForm })), [people, filter, unread, inForm]);

  if (ring === null && who != null) return <Unlock who={who} why={t('peopleGroup.unlock')} onDone={retry} />;
  if (people === null) return <p className="wk-side-quiet" role="status">{t('peopleGroup.reading', { count: g.count })}</p>;

  const chosen = person === null ? null : people.find((p) => p.key === person || p.entries.some((e) => e.row.s.registrationId === person)) ?? null;
  if (person !== null) {
    if (chosen === null) return <p className="wk-side-quiet">{t('peopleGroup.personGone')} <a className="wk-link" href={groupPath(g.key, filter)}>{g.name}</a></p>;
    const { prev, next, at } = around(people, shown, chosen.key);
    const to = (p: GroupPerson | null) => (p === null ? null : { name: p.name, href: groupPersonPath(g.key, p.key, filter) });
    return (
      <PersonInGroup key={chosen.key} person={chosen} modules={all.modules}
        nav={{ back: groupPath(g.key, filter), group: g.name, prev: to(prev), next: to(next), at, of: shown.length }} />
    );
  }

  const here = filter.away ? people : people.filter((p) => !p.away);
  const kinds = stepKindsIn(here.flatMap((p) => p.states));
  const away = people.length - people.filter((p) => !p.away).length;
  const set = (part: Partial<GroupFilter>) => write({ ...filter, ...part });
  const formName = (id: string) => all.modules.find((m) => m.moduleId === id)?.name ?? id;

  return (
    <>
      <div className="wk-people-filters" role="group" aria-label={t('peopleGroup.howFar')}>
        {STATES.map((state) => {
          const count = here.filter((p) => stateMatches(state, p, unread)).length;
          if (state !== '' && state !== filter.state && (count === 0 || (state !== 'unread' && kinds.length === 0))) return null;
          return (
            <button key={state} type="button" className="ui-filter" aria-pressed={filter.state === state} data-group-state={state} onClick={() => set({ state })}>
              {t(`peopleGroup.state.${state === '' ? 'all' : state}`, { count })}
            </button>
          );
        })}
      </div>
      <div className="wk-entry-filter" role="search">
        <input type="search" value={filter.q} placeholder={t('peopleGroup.search')} aria-label={t('peopleGroup.search')} onChange={(e) => set({ q: e.target.value })} data-group-find="" />
        {kinds.length > 0 && (
          <select value={filter.step} aria-label={t('peopleGroup.step')} data-group-step="" onChange={(e) => set({ step: e.target.value })}>
            <option value="">{t('peopleGroup.step')}</option>
            {kinds.map((k) => (
              <optgroup key={k.key} label={k.label}>
                {k.options.map(([value, short]) => <option key={value} value={value}>{t('peopleGroup.stepOption', { step: k.label, how: short })}</option>)}
              </optgroup>
            ))}
          </select>
        )}
        {(g.forms.length > 1 || others.length > 0) && (
          <select value={filter.form} aria-label={t('peopleGroup.form')} data-group-form="" onChange={(e) => set({ form: e.target.value })}>
            <option value="">{t('peopleGroup.form')}</option>
            {[...(g.forms.length > 1 ? g.forms : []), ...others].map((m) => (
              <optgroup key={m.moduleId} label={m.name}>
                <option value={`in:${m.moduleId}`}>{t('peopleGroup.inForm', { form: m.name })}</option>
                <option value={`out:${m.moduleId}`}>{t('peopleGroup.outForm', { form: m.name })}</option>
              </optgroup>
            ))}
          </select>
        )}
        {(away > 0 || filter.away) && (
          <label className="wk-inline"><input type="checkbox" checked={filter.away} onChange={(e) => set({ away: e.target.checked })} /><span>{t('peopleGroup.away', { count: away })}</span></label>
        )}
        {groupFiltered(filter) && <button type="button" className="wk-link-btn" onClick={() => write(NO_GROUP_FILTER)}>{t('peopleGroup.clear')}</button>}
      </div>
      {failed.length > 0 && <p className="wk-people-missing" role="note">{t('peopleGroup.formClosed', { forms: failed.map(formName).join(', ') })}</p>}
      {wanted !== null && inForm === null && (
        <p className="wk-people-missing" role="status">{beside.failed.length > 0 ? t('peopleGroup.formClosed', { forms: formName(wanted) }) : t('peopleGroup.readingForm', { form: formName(wanted) })}</p>
      )}
      {wanted !== null && !own && inForm !== null && <p className="wk-side-quiet">{t('peopleGroup.matchRule')}</p>}
      <PeopleRows g={g} shown={shown} of={here.length} filter={filter} chats={chats} kinds={kinds} />
    </>
  );
}

const MISSING_AT_MOST = 3;

function PeopleRows({ g, shown, of, filter, chats, kinds }: {
  g: Group; shown: readonly GroupPerson[]; of: number; filter: GroupFilter; chats: ReadonlyMap<string, SeatChat>; kinds: ReturnType<typeof stepKindsIn>;
}) {
  const t = useT();
  const [look, setLook] = useRemembered('people:group:look', 'list');
  const table = look === 'table' && kinds.length > 0;
  const name = (p: GroupPerson) => <a className="wk-link wk-people-name" href={groupPersonPath(g.key, p.key, filter)}>{p.name}</a>;
  const phones = (p: GroupPerson) => p.phones.map((n) => <a key={n.dial} className="wk-entry-phone" href={`tel:${n.dial}`}>{n.shown}</a>);
  const mail = (p: GroupPerson) => {
    const chat = chatOf(chats, p);
    return chat === null || chat.unread === 0 ? null : <a className="wk-tag wk-tag-new" href={viewPath('chat', chat.chatId)}>{t('peopleGroup.unread', { count: chat.unread })}</a>;
  };

  return (
    <>
      <div className="wk-group-count">
        <p className="wk-side-quiet" role="status" data-group-count={shown.length}>
          {shown.length === of ? t('peopleList.count', { count: of }) : t('peopleGroup.countOf', { count: shown.length, of })}
        </p>
        {kinds.length > 0 && (
          <Segment<'list' | 'table'> now={table ? 'table' : 'list'} busy={false} onPick={setLook}
            options={[{ value: 'list', label: t('peopleGroup.list') }, { value: 'table', label: t('peopleGroup.table') }]} />
        )}
      </div>
      {shown.length === 0 && <p className="wk-empty">{t(of === 0 ? 'peopleGroup.empty' : 'peopleGroup.noMatch')}</p>}
      {shown.length > 0 && table && (
        <div className="wk-entry-table-wrap">
          <table className="wk-entry-table" data-group-table="">
            <thead><tr><th scope="col">{t('common.name')}</th>{kinds.map((k) => <th key={k.key} scope="col">{k.label}</th>)}</tr></thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.key} className={p.away ? 'is-muted' : undefined}>
                  <th scope="row">{name(p)} {mail(p)}</th>
                  {kinds.map((k) => {
                    const st = p.states.find((s) => s.key === k.key);
                    if (st === undefined) return <td key={k.key} />;
                    const tag = bookingTags([st])[0];
                    if (tag !== undefined) return <td key={k.key}><span className={bookingTagClass(tag)} title={tag.title}>{tag.text}</span></td>;
                    return (
                      <td key={k.key}>
                        <span className={st.status === 'done' ? 'wk-tag wk-tag-open' : st.status === 'overdue' ? 'wk-tag wk-tag-warn' : 'wk-tag'}>
                          {st.status === 'done' ? t('peopleGroup.cell.done') : st.status === 'overdue' ? t('peopleGroup.cell.overdue') : t('peopleGroup.cell.open')}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > 0 && !table && (
        <ul className="wk-people-list">
          {shown.map((p) => {
            const open = p.states.filter((s) => s.status !== 'done' && s.booking === undefined).map((s) => s.label);
            const rest = open.length - MISSING_AT_MOST;
            const more = rest <= 0 ? '' : ` ${t('peopleGroup.andMore', { count: rest })}`;
            const progress = progressOf(p.states);
            return (
              <li key={p.key} className={p.away ? 'wk-group-row is-muted' : 'wk-group-row'} data-group-person={p.key}>
                <span className="wk-group-who">{name(p)}{phones(p)}</span>
                <span className="wk-tags">
                  {mail(p)}
                  {progress.total > 0 && (
                    <span className={progress.done === progress.total ? 'wk-tag wk-tag-open' : progress.overdue > 0 ? 'wk-tag wk-tag-warn' : 'wk-tag'}>
                      {t('peopleGroup.progress', { done: progress.done, total: progress.total })}
                    </span>
                  )}
                  {bookingTags(p.states).map((tag) => <span key={tag.key} className={bookingTagClass(tag)} title={tag.title}>{tag.text}</span>)}
                  {g.forms.length > 1 && p.entries.map((e) => <span key={e.row.s.registrationId} className="wk-tag">{e.desk.module?.name ?? ''}</span>)}
                </span>
                {open.length > 0 && (
                  <span className="wk-people-from">
                    {t('peopleGroup.missing', { names: open.slice(0, MISSING_AT_MOST).join(', ') })}{more}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
