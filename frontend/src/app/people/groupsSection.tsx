/**
 * §9, Abschnitt 2 — IN WELCHEN GRUPPEN: wo die Person selbst Mitglied ist (`member`) und in welchem Bereich ein Platz
 * liegt (`seat`) — nur Bereiche, die der Betrachter liest (R3); einen verborgenen nennt der Dienst nicht einmal als
 * „hier ist etwas" (R5: keine verborgenen Orte). Jeder Name öffnet das Fenster der Gruppe (Teil 3).
 */

import { useEffect, useState } from 'react';

import { areaPath, type AreaRow } from '../areas/area';
import { fmtDate, useT } from '../core/i18n';
import { GroupName } from './PersonName';
import { PERSON_ORDER, registerPersonSection, type PersonInput, type SectionResult } from './sections';
import { areasNow, dateOf } from './sheetData';

export interface GroupLine {
  areaId: string;
  /** `read | write | admin | certify` — oder `seat` für den Bereich eines Platzes. */
  how: string;
  since: Date | null;
}

/** Rein — `app-people-check`: je Bereich eine Zeile, das höchste Recht zuerst genannt. */
export function groupsOf(input: PersonInput): GroupLine[] {
  const rank: Record<string, number> = { admin: 4, certify: 3, write: 2, read: 1, seat: 0 };
  const by = new Map<string, GroupLine>();
  for (const item of input.where) {
    if (item.locked || item.areaId === null || (item.thing !== 'member' && item.thing !== 'seat')) continue;
    const how = item.thing === 'seat' ? 'seat' : item.capability ?? 'read';
    const was = by.get(item.areaId);
    const since = dateOf(item.at);
    if (was === undefined) { by.set(item.areaId, { areaId: item.areaId, how, since }); continue; }
    if ((rank[how] ?? 0) > (rank[was.how] ?? 0)) was.how = how;
    if (since !== null && (was.since === null || since < was.since)) was.since = since;
  }
  return [...by.values()];
}

function GroupsView({ data }: { data: GroupLine[] }) {
  const t = useT();
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  useEffect(() => {
    let live = true;
    void areasNow().then((found) => { if (live) setAreas(found); });
    return () => { live = false; };
  }, []);

  return (
    <ul className="wk-side-list" data-person-groups="">
      {data.map((g) => {
        const known = areas.some((a) => a.areaId === g.areaId);
        const name = known ? areaPath(areas, g.areaId).short : t('people.groups.unnamed');
        return (
          <li key={g.areaId}>
            <span className="wk-side-main"><GroupName areaId={g.areaId} name={name}>{name}</GroupName></span>
            <span className="wk-side-quiet">{t(`people.groups.how.${g.how}`)}</span>
            {g.since !== null && <span className="wk-side-quiet">{t('people.groups.since', { when: fmtDate(g.since, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) })}</span>}
          </li>
        );
      })}
    </ul>
  );
}

registerPersonSection<GroupLine[]>({
  id: 'groups',
  order: PERSON_ORDER.groups,
  title: 'people.section.groups',
  load: async (input): Promise<SectionResult<GroupLine[]>> => {
    const data = groupsOf(input);
    return data.length === 0 ? { state: 'none' } : { state: 'shown', data, locked: false };
  },
  View: GroupsView
});
