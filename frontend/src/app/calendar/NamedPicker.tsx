/**
 * 0153 — WHOM AN APPOINTMENT NAMES, in the editor: anyone the writer knows — the own address book, the members of the
 * calendar's group, the people of its register. Always a person by id, never free text; the name is the one the writer
 * sees, sealed with the appointment (`namedPeople.ts`).
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { contactPeople, registerPeople } from '../people/knownPeople';
import { normalName, type Candidate } from '../people/notesDoc';
import { PersonName } from '../people/PersonName';
import { personRef, refKey } from '../people/refs';
import type { Candidate as Member } from './PeoplePicker';
import { NAMED_MAX, refOfNamed, type NamedPerson } from './namedPeople';

/** So many matches are offered at once. */
const OFFERED = 8;

/** The matches for a search: every word of it in the name; not one already named. Pure. */
export function namedMatches(all: readonly Candidate[], query: string, named: readonly NamedPerson[], atMost: number = OFFERED): Candidate[] {
  const words = normalName(query).split(' ').filter((w) => w !== '');
  if (words.length === 0) return [];
  const taken = new Set(named.map((n) => n.ref));
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of all) {
    const key = refKey(c.ref);
    if (taken.has(key) || seen.has(key)) continue;
    const name = normalName(c.name);
    if (!words.every((w) => name.includes(w))) continue;
    seen.add(key);
    out.push(c);
    if (out.length >= atMost) break;
  }
  return out;
}

export function NamedPicker({ value, onChange, areaId, members }: {
  value: readonly NamedPerson[];
  onChange: (next: readonly NamedPerson[]) => void;
  /** The area of the calendar — its register is offered too. */
  areaId: string | null;
  /** The members of the calendar's group, as the pin picker has them. */
  members: readonly Member[] | null;
}) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [known, setKnown] = useState<readonly Candidate[]>([]);

  useEffect(() => {
    let alive = true;
    void Promise.all([contactPeople().catch(() => null), areaId === null ? null : registerPeople(areaId).catch(() => null)])
      .then((lists) => { if (alive) setKnown(lists.flatMap((l) => l?.people ?? [])); });
    return () => { alive = false; };
  }, [areaId]);

  const all = useMemo<Candidate[]>(() => [
    ...(members ?? []).flatMap((m) => { const ref = personRef('person', m.roleId); return ref === null ? [] : [{ ref, name: m.name, areaId }]; }),
    ...known
  ], [members, known, areaId]);
  const matches = namedMatches(all, query, value);
  const add = (c: Candidate) => {
    if (value.length >= NAMED_MAX) return;
    onChange([...value, { ref: refKey(c.ref), name: c.name }]);
    setQuery('');
  };

  return (
    <div className="wk-people-pick" data-named-picker="">
      {value.length > 0 && (
        <ul className="wk-people-pinned">
          {value.map((one) => (
            <li key={one.ref} className="wk-people-chip">
              <strong><PersonName refs={refOfNamed(one)} hint={{ name: one.name, areaId }}>{one.name}</PersonName></strong>
              <button type="button" className="wk-chip-x" aria-label={t('calendarApp.named.remove', { name: one.name })}
                onClick={() => onChange(value.filter((v) => v.ref !== one.ref))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <input type="search" value={query} placeholder={t('calendarApp.named.search')} aria-label={t('calendarApp.named.search')}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && matches[0] !== undefined) { e.preventDefault(); add(matches[0]); } }} />
      {matches.length > 0 && (
        <ul className="wk-side-list" role="list">
          {matches.map((c) => (
            <li key={refKey(c.ref)}>
              <button type="button" className="wk-link-btn" onClick={() => add(c)}>{c.name}</button>
              {c.place !== undefined && c.place !== null && <span className="wk-side-quiet"> · {c.place}</span>}
            </li>
          ))}
        </ul>
      )}
      {query.trim() !== '' && matches.length === 0 && <p className="wk-empty">{t('calendarApp.named.nobody')}</p>}
    </div>
  );
}
