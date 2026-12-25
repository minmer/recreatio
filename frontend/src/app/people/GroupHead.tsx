/**
 * Der Kopf des Gruppenfensters (PEOPLE-AND-GROUPS.md §9, Teil 3): der Weg der Eltern (jeder öffnet seine Gruppe), der
 * Name, was der Betrachter hier darf, wer sie führt — und das Zahnrad zu „Einstellungen → Zugang und Schlüssel"
 * (Teil 5). Im Alltag stehen hier keine Schlüssel.
 */

import { useEffect, useState } from 'react';

import { chainTo, type AreaRow } from '../areas/area';
import { useT } from '../core/i18n';
import { viewPath } from '../routes';
import { Icon } from '../ui/icons';
import { memberLines, type MemberLine } from './groupData';
import { namesFor } from './names';
import { GroupName, PersonName } from './PersonName';
import { closeSheet, openGroupRoles, openGroupSettings } from './personStore';
import { NewGroupLink, SaveBlueprintLink } from '../groups/NewGroupButton';
import { whoNow } from '../core/session';
import { personRef } from './refs';
import type { GroupInput } from './sections';
import { areasNow, membersNow } from './sheetData';
import { WhoReads } from './WhoReadsBox';

export function GroupHead({ input }: { input: GroupInput }) {
  const t = useT();
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [leaders, setLeaders] = useState<{ line: MemberLine; name: string | null }[]>([]);

  useEffect(() => {
    let live = true;
    void areasNow().then((found) => { if (live) setAreas(found); });
    void membersNow(input.areaId).then(async (members) => {
      const lines = memberLines(members ?? []).filter((m) => m.how === 'admin');
      const names = await namesFor(lines.map((l) => l.roleId), [input.areaId]).catch(() => new Map<string, string>());
      if (live) setLeaders(lines.map((line) => ({ line, name: names.get(line.roleId) ?? null })));
    });
    return () => { live = false; };
  }, [input.areaId]);

  const here = areas.find((a) => a.areaId === input.areaId) ?? null;
  const parents = here === null ? [] : chainTo(areas, input.areaId).slice(0, -1);
  const name = here?.name ?? input.name ?? t('people.group.unnamed');
  const who = whoNow();

  return (
    <header className="wk-side-head" data-group-head={input.areaId}>
      {parents.length > 0 && (
        <p className="wk-side-quiet wk-side-trail">
          {parents.map((p, i) => (
            <span key={p.areaId}>
              {i > 0 && ' › '}
              <GroupName areaId={p.areaId} name={p.name}>{p.name}</GroupName>
            </span>
          ))}
        </p>
      )}
      <div className="wk-side-title">
        <h2 className="wk-h2">{name}</h2>
        <button type="button" className="wk-side-btn" aria-label={t('people.group.settings')} title={t('people.group.settings')}
          onClick={() => openGroupSettings(input.areaId, name)} data-group-settings="">
          <Icon name="settings" />
        </button>
      </div>
      {here?.myLevel != null && (
        <p className="wk-side-quiet">
          {t(`people.group.you.${here.myLevel}`)}
          {here.mayCertify && here.myLevel !== 'admin' && ` · ${t('people.group.youLetIn')}`}
        </p>
      )}
      {leaders.length > 0 && (
        <p className="wk-side-quiet" data-group-leaders="">
          {t('people.group.leaders')}{' '}
          {leaders.map(({ line, name: called }, i) => (
            <span key={line.roleId}>
              {i > 0 && ', '}
              {line.person
                ? <PersonName refs={personRef('person', line.roleId)} hint={{ name: called, areaId: input.areaId }}>{called ?? t('people.changes.hiddenPerson')}</PersonName>
                : called ?? t('people.changes.hiddenRole')}
            </span>
          ))}
        </p>
      )}
      {/* Paket 6, Gelenk 7 — wer liest, was hier liegt; dahinter warum, und „Kann sie das lesen?". */}
      {here !== null && here.personal !== true && <WhoReads areaId={input.areaId} label={t('whoReads.here')} />}
      <p className="wk-side-actions" data-group-acts="">
        <a className="wk-link" href={viewPath('areas', input.areaId)} onClick={closeSheet}>{t('people.group.openPage')}</a>
        <button type="button" className="wk-link-btn" onClick={() => openGroupRoles(input.areaId, name)} data-group-roles-open="">{t('groups.roles.open')}</button>
        {here?.myLevel === 'admin' && <SaveBlueprintLink areaId={input.areaId} groupName={name} />}
        {here?.myLevel === 'admin' && who !== null && <NewGroupLink who={who} parentAreaId={input.areaId} />}
      </p>
    </header>
  );
}
