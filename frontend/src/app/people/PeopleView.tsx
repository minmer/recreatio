/**
 * „OSOBY" (package 6) — the people of this account in one list (`peopleList.ts`): a name opens the person window.
 * What this device kept stands there at once; the fresh list replaces it. The search finds names, where someone comes
 * from, and the words of the own notes about people (when someone keeps them). The register keeps its own place.
 *
 * 2026-12-26 — above it the groups (`GroupPicks.tsx`), opened last first: each opens as a whole page with its people, their
 * forms, sub-forms, steps, dates and messages (`PeopleGroup.tsx`), and each person as one page (`PersonPage.tsx`).
 *
 * `#/workspace/people/<entry>` opens the window of that entry (Ctrl K leads here).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../core/i18n';
import type { Who } from '../core/session';
import { viewPath } from '../routes';
import { filterPeople, fromWords, keptPeople, lineOf, onPeople, peopleHere, peopleNow, personLines, type PeopleList, type PersonLines } from './peopleList';
import { PeopleGroupPage } from './PeopleGroup';
import { GroupPicks } from './GroupPicks';
import { GROUP, PERSON } from './peoplePaths';
import { later } from '../ui/later';
import { openPerson } from './personStore';
import { refKey } from './refs';

/** The list — or, further down the address, one group with everything (`group/…`) or one person's whole page. */
const PersonAlonePage = later(() => import('./PersonPage').then((m) => m.PersonAlonePage));

export function PeopleView({ who, trail }: { who: Who; trail: readonly string[] }) {
  if (trail[0] === GROUP && trail[1] !== undefined) return <PeopleGroupPage key={trail[1]} group={trail[1]} person={trail[2] ?? null} />;
  if (trail[0] === PERSON && trail[1] !== undefined) return <PersonAlonePage key={trail[1]} refs={trail[1]} />;
  return <Everyone who={who} trail={trail} />;
}

function Everyone({ who, trail }: { who: Who; trail: readonly string[] }) {
  const t = useT();
  const [list, setList] = useState<PeopleList | null>(() => peopleHere());
  const [fresh, setFresh] = useState(() => peopleHere() !== null);
  const [failed, setFailed] = useState(false);
  const [lines, setLines] = useState<PersonLines | null>(null);
  const [query, setQuery] = useState('');
  const opened = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    if (peopleHere() === null) void keptPeople().then((k) => { if (live && k !== null) setList((had) => had ?? k); });
    const take = () => { const here = peopleHere(); if (live && here !== null) { setList(here); setFresh(true); } };
    const off = onPeople(take);
    void peopleNow().then(() => take(), () => { if (live) setFailed(true); });
    /* The notes about people register their lines with the window's modules (`sectionsAll.ts`): load them first. */
    void import('./sectionsAll').then(() => personLines(), () => personLines()).then((l) => { if (live) setLines(l); });
    return () => { live = false; off(); };
  }, [who.accountId]);

  /* An address with an entry (from Ctrl K): its window opens once the row is there. */
  const wanted = trail[0] === undefined ? null : decodeURIComponent(trail[0]);
  useEffect(() => {
    if (wanted === null || list === null || opened.current === wanted) return;
    const row = list.rows.find((r) => r.key === wanted || r.refs.some((ref) => refKey(ref) === wanted));
    if (row === undefined) return;
    opened.current = wanted;
    openPerson(row.refs, { name: row.name, areaId: row.areaId });
  }, [wanted, list]);

  const shown = useMemo(() => (list === null ? [] : filterPeople(list.rows, query, lines?.words ?? new Map(), t.lang)), [list, query, lines, t.lang]);

  return (
    <div className="wk-people" data-people="">
      <GroupPicks />
      <h2 className="wk-h2">{t('peopleGroup.everyone')}</h2>
      <p className="wk-lede">{t('peopleList.lead')}</p>
      <label className="wk-field wk-people-find">
        <span>{t('peopleList.find')}</span>
        <input type="search" value={query} autoComplete="off" placeholder={t('peopleList.findPlaceholder')} onChange={(e) => setQuery(e.target.value)} data-people-find="" />
      </label>

      {list === null
        ? <p className="wk-side-quiet" role="status">{failed ? t('peopleList.failed') : t('peopleList.loading')}</p>
        : (
          <>
            <p className="wk-side-quiet" role="status" data-people-count={shown.length}>
              {query.trim() === '' ? t('peopleList.count', { count: list.rows.length }) : t('peopleList.found', { count: shown.length })}
              {!fresh && !failed ? ` · ${t('peopleList.refreshing')}` : ''}
            </p>
            {list.rows.length === 0 && <p className="wk-empty">{t('peopleList.empty')}</p>}
            {shown.length > 0 && (
              <ul className="wk-people-list">
                {shown.map((row) => {
                  const line = lineOf(row, lines?.lines ?? new Map());
                  return (
                    <li key={row.key} data-person-row={row.key}>
                      <button type="button" className="wk-people-row" onClick={() => openPerson(row.refs, { name: row.name, areaId: row.areaId })}>
                        <span className="wk-people-name">{row.name}</span>
                        <span className="wk-people-from">{fromWords(row.from)}</span>
                        {line !== null && <span className="wk-people-line" data-person-line="">{line}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {list.missing.length > 0 && <p className="wk-people-missing" role="note">{t('peopleList.missing', { count: list.missing.length, names: list.missing.slice(0, 5).join(', ') })}</p>}
          </>
        )}
      <p className="wk-side-quiet wk-people-register"><a href={viewPath('registry')}>{t('peopleList.register')}</a></p>
    </div>
  );
}

export default PeopleView;
