/**
 * §9 Gruppenfenster, Abschnitt 4 — DER VERLAUF: wer wann kam und ging, die unterschriebenen Handlungen an den Rollen
 * der Gruppe und an ihr selbst (Umbenennen und Weiterzählen kommen in Phase 3 als `area-rename` hinzu). Nur für den,
 * der die Gruppe führt (`Area.History.cs`); ein Leser sieht „hier ist etwas — nicht für Dich geöffnet". Was vor dem
 * Beginn des Verlaufs geschah: „przed początkiem zapisu".
 */

import { useEffect, useState } from 'react';

import { fmtDate, rich, useT } from '../core/i18n';
import { historyOf, type GroupHistory, type HistoryItem } from './groupData';
import { namesFor } from './names';
import { PersonName } from './PersonName';
import { personRef } from './refs';
import { GROUP_ORDER, registerGroupSection, type GroupInput, type SectionResult } from './sections';

/** Die Handlungen mit eigenem Wort; jede andere heisst „Änderung". */
export const HISTORY_ACTS: readonly string[] = [
  'rename', 'retype', 'revoke', 'add-holder', 'drop-holder', 'make-link', 'revoke-link',
  'address-open', 'address-owner', 'address-alias', 'address-domain', 'address-audience', 'address-bin',
  'person-forget', 'person-release', 'person-withdraw', 'area-rename'
];

/** Rein — `app-people-check`: der Schlüssel des Wortes einer Handlung (`add-holder` → `addHolder`). */
export const actKey = (act: string | null | undefined): string =>
  act != null && HISTORY_ACTS.includes(act) ? act.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()) : 'other';

const SHOWN = 12;

function HistoryView({ data, input }: { data: GroupHistory; input: GroupInput }) {
  const t = useT();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    const ids = [...new Set(data.items.flatMap((i) => [i.roleId, i.personId ?? null, i.thingId ?? null]).filter((id): id is string => id !== null))];
    void namesFor(ids, [input.areaId]).then((found) => { if (live) setNames(found); }).catch(() => undefined);
    return () => { live = false; };
  }, [data, input.areaId]);

  const day = (at: string) => fmtDate(new Date(at), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang);
  const isPerson = (kind?: string | null) => kind == null || kind === 'person' || kind === 'account';
  const nameOf = (id: string | null | undefined, kind?: string | null): string =>
    id == null ? t('people.changes.noPerson') : names.get(id) ?? (isPerson(kind) ? t('people.changes.hiddenPerson') : t('people.changes.hiddenRole'));
  const who = (id: string | null | undefined, kind?: string | null, text: string = nameOf(id, kind)) =>
    id == null || !isPerson(kind) ? text
      : <PersonName refs={personRef('person', id)} hint={{ name: names.get(id) ?? null, areaId: input.areaId }}>{text}</PersonName>;
  const line = (i: HistoryItem) => {
    if (i.kind === 'joined' || i.kind === 'left') {
      return rich(t(i.kind === 'joined' ? 'people.history.joined' : 'people.history.left', { name: nameOf(i.roleId, i.roleKind) }),
        { who: (text) => who(i.roleId, i.roleKind, text) });
    }
    const what = t(`people.history.act.${actKey(i.act)}`);
    const of = i.thing === 'role' && i.thingId != null ? <> · {who(i.thingId, 'role')}</> : null;
    return <>{what}{of} · {i.personId != null ? who(i.personId) : who(i.roleId, 'role')}</>;
  };

  const shown = all ? data.items : data.items.slice(0, SHOWN);
  return (
    <div data-group-history="">
      <ul className="wk-side-list">
        {shown.map((i, n) => (
          <li key={`${i.kind}:${i.at}:${n}`} data-history={i.kind}>
            <span className="wk-side-main">{line(i)}</span>
            <span className="wk-side-quiet">{day(i.at)}</span>
          </li>
        ))}
      </ul>
      {!all && data.items.length > SHOWN && (
        <button type="button" className="wk-link-btn" onClick={() => setAll(true)}>{t('people.history.more', { count: data.items.length - SHOWN })}</button>
      )}
      {data.before && <p className="wk-side-quiet">{t('people.changes.before')}</p>}
    </div>
  );
}

registerGroupSection<GroupHistory>({
  id: 'history',
  order: GROUP_ORDER.history,
  title: 'people.section.history',
  load: async (input): Promise<SectionResult<GroupHistory>> => {
    const found = await historyOf(input.areaId);
    if (found === 'locked') return { state: 'locked' };
    if (found === null || (found.items.length === 0 && !found.before)) return { state: 'none' };
    return { state: 'shown', data: found, locked: false };
  },
  View: HistoryView
});
