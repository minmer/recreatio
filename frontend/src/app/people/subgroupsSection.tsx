/**
 * §9 Gruppenfenster, Abschnitt 2 — DIE UNTERGRUPPEN: die Bereiche direkt darunter, die der Betrachter sieht. Was er
 * nicht sieht, steht nicht da, auch nicht als Zahl (R5: keine verborgenen Orte). Jede öffnet ihr eigenes Fenster.
 */

import { isPart, type AreaRow } from '../areas/area';
import { useT } from '../core/i18n';
import { GroupName } from './PersonName';
import { GROUP_ORDER, registerGroupSection, type SectionResult } from './sections';
import { areasNow } from './sheetData';

/** Rein — `app-people-check`: die Kinder einer Gruppe, nach Namen. */
export function subgroupsOf(areas: readonly AreaRow[], areaId: string): AreaRow[] {
  return areas.filter((a) => a.parentAreaId === areaId && a.personal !== true && !isPart(a))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function SubgroupsView({ data }: { data: AreaRow[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-group-subgroups="">
      {data.map((a) => (
        <li key={a.areaId}>
          <span className="wk-side-main"><GroupName areaId={a.areaId} name={a.name}>{a.name}</GroupName></span>
          {a.myLevel !== null && <span className="wk-side-quiet">{t(`people.groups.how.${a.myLevel}`)}</span>}
        </li>
      ))}
    </ul>
  );
}

registerGroupSection<AreaRow[]>({
  id: 'subgroups',
  order: GROUP_ORDER.subgroups,
  title: 'people.section.subgroups',
  load: async (input): Promise<SectionResult<AreaRow[]>> => {
    const data = subgroupsOf(await areasNow(), input.areaId);
    return data.length === 0 ? { state: 'none' } : { state: 'shown', data, locked: false };
  },
  View: SubgroupsView
});
