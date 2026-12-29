/**
 * §9 Gruppenfenster, Abschnitt 3 — DIE DINGE: was die Module in diesem Bereich haben (`things.ts`), je ein Klick
 * dorthin. Eine Quelle, die gerade nicht lädt, ist eine leise Zeile, kein Fehler.
 */

import { useT } from '../core/i18n';
import { accountCaller } from '../groupspace/caller';
import { Icon } from '../ui/icons';
import { closeSheet } from './personStore';
import { GROUP_ORDER, registerGroupSection, type SectionResult } from './sections';
import { thingsOf, type ThingLine } from './things';

interface ThingsData {
  lines: ThingLine[];
  failed: boolean;
}

function ThingsView({ data }: { data: ThingsData }) {
  const t = useT();
  return (
    <>
      <ul className="wk-side-list" data-group-things="">
        {data.lines.map((line) => (
          <li key={line.key} data-thing={line.key}>
            <span className="wk-side-main">
              <Icon name={line.icon} />{' '}
              {line.href === null ? line.label : <a className="wk-link" href={line.href} onClick={closeSheet}>{line.label}</a>}
            </span>
            {line.note != null && line.note !== '' && <span className="wk-side-quiet">{line.note}</span>}
          </li>
        ))}
      </ul>
      {data.failed && <p className="wk-side-quiet">{t('people.person.failed')}</p>}
    </>
  );
}

registerGroupSection<ThingsData>({
  id: 'things',
  order: GROUP_ORDER.things,
  title: 'people.section.things',
  load: async (input, signal): Promise<SectionResult<ThingsData>> => {
    const caller = await accountCaller(input.areaId);
    if (caller === null) return { state: 'none' };
    const data = await thingsOf(input.areaId, { signal, caller, whole: false });
    return data.lines.length === 0 && !data.failed ? { state: 'none' } : { state: 'shown', data, locked: false };
  },
  View: ThingsView
});
