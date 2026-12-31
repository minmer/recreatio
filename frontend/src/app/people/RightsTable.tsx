/**
 * THE RIGHTS TABLE in the settings of a group (GROUP-RULES.md): every role, and in plain words what it may do in the group and in each of
 * its protected parts. Only whoever leads the group sees it and changes it, one role at a time and after a question; what is more than a new
 * group would give is marked and stays until somebody decides. In a narrow window each role is a block, its places stand below each other.
 */

import { useCallback, useEffect, useState } from 'react';

import type { AreaRow, Member } from '../areas/area';
import type { Rights } from '../communities/community';
import { useT } from '../core/i18n';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';
import { positionName, readBlueprint } from '../groups/groupPlan';
import { loadGroupSetup } from '../groups/groupStore';
import { ask } from '../ui/dialogs';
import { groupRoleRows } from './groupData';
import { namesFor } from './names';
import { PersonName } from './PersonName';
import { personRef } from './refs';
import { heldIn, isWide, leadsWithout, loadRights, RIGHTS_LEVELS, setLevel, signerFor, talksIn, type GroupRights, type RightsColumn, type RightsLevel, type RightsRow } from './rights';
import { areasNow, forgetMembers, ringNow } from './sheetData';
import { forgetWhoReads } from './whoReads';

interface Line { readonly row: RightsRow; readonly person: boolean; readonly name: string | null; readonly rights: Rights | null }
interface Table { readonly rights: GroupRights; readonly lines: readonly Line[]; readonly areas: readonly AreaRow[]; readonly ring: Ring | null }

/** Roles first, in the order and with the words of the group's template, then the people who are in it by themselves. */
async function gather(areaId: string, lang: string): Promise<Table> {
  const [rights, areas, ring] = await Promise.all([loadRights(areaId), areasNow(), ringNow()]);
  const names = await namesFor(rights.rows.map((r) => r.roleId), rights.columns.map((c) => c.areaId)).catch(() => new Map<string, string>());
  const setup = await loadGroupSetup(ring, areaId).catch(() => null);
  const read = setup === null ? null : readBlueprint(setup.stored.blueprint, 'device');
  const positions = read !== null && 'blueprint' in read ? read.blueprint.positions : [];
  const asMembers = rights.rows.map((r): Member => ({
    roleId: r.roleId, kind: r.kind as Member['kind'], wrapPublicKey: '', capabilities: Object.values(r.levels).flat()
  }));
  const byId = new Map(rights.rows.map((r) => [r.roleId, r]));
  const roles = groupRoleRows(asMembers, names, setup?.stored ?? null, positions.map((p) => ({ ...p, word: positionName(p, lang) })))
    .map((r): Line => ({ row: byId.get(r.roleId)!, person: false, name: r.name, rights: r.rights }));
  const known = new Set(roles.map((r) => r.row.roleId));
  const people = rights.rows.filter((r) => !known.has(r.roleId)).map((row): Line => ({ row, person: true, name: names.get(row.roleId) ?? null, rights: null }));
  return { rights, areas, ring, lines: [...roles, ...people] };
}

/** `onUnavailable`: the service does not know the table yet (or it cannot be loaded): the list from before stands there instead. */
export function RightsTable({ areaId, groupName, onUnavailable }: { areaId: string; groupName: string; onUnavailable: () => void }) {
  const t = useT();
  const [table, setTable] = useState<Table | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    gather(areaId, t.lang).then((found) => { if (live) setTable(found); }, () => { if (live) onUnavailable(); });
    return () => { live = false; };
  }, [areaId, t.lang, round, onUnavailable]);

  const place = useCallback((c: RightsColumn): string =>
    (c.part === 'extra' ? table?.areas.find((a) => a.areaId === c.areaId)?.name ?? t('groups.rights.place.extra') : t(`groups.rights.place.${c.part}`)), [table, t]);

  if (table === null) return <p className="wk-side-quiet">{t('people.person.loading')}</p>;
  const { rights, lines, ring } = table;
  const nameOf = (line: Line): string => line.name ?? t(line.person ? 'people.changes.hiddenPerson' : 'people.changes.hiddenRole');
  const levelWord = (level: RightsLevel, column: RightsColumn): string =>
    t(level === 'read' && !talksIn(rights, column) ? 'groups.rights.level.readOnly' : `groups.rights.level.${level}`);
  /* What a new group gives is a measure only for a group that is made like one. */
  const note = talksIn(rights, rights.columns[0]) ? 'wide' : 'plain';

  const change = async (line: Line, column: RightsColumn, to: RightsLevel) => {
    const held = heldIn(line.row, column.areaId);
    const issuer = ring === null ? null : signerFor(rights.rows, column.areaId, line.row.roleId, (id) => ring.maySign(id));
    if (ring === null || issuer === null) { setFailed(t('groups.rights.refused.key')); return; }
    const mine = (id: string) => ring.has(id);
    const says = [
      t(to === 'read' && !talksIn(rights, column) ? 'groups.rights.ask.readOnly' : `groups.rights.ask.${to}`),
      ...(held.certify && to !== 'admin' ? [t('groups.rights.ask.certify')] : []),
      ...(held.level === 'admin' && to !== 'admin' && mine(line.row.roleId) && !leadsWithout(rights.rows, column.areaId, line.row.roleId, mine) ? [t('groups.rights.ask.yours')] : [])
    ];
    const yes = await ask({
      title: t('groups.rights.ask.title', { who: nameOf(line), where: column.part === 'group' ? groupName : place(column), level: levelWord(to, column) }),
      body: <>{says.map((s) => <p key={s}>{s}</p>)}</>, confirm: t('groups.rights.ask.yes'), danger: to === 'admin' || held.level === 'admin'
    });
    if (!yes) return;
    setBusy(line.row.roleId);
    setFailed(null);
    try {
      await setLevel(ring, column.areaId, line.row.roleId, issuer, to);
      forgetMembers(column.areaId);
      forgetWhoReads(column.areaId);
    } catch (e) {
      const code = e instanceof WorkspaceError ? (e.detail as { code?: unknown } | null)?.code : undefined;
      setFailed(code === 'last' || code === 'outside' || code === 'part' ? t(`groups.rights.refused.${code}`)
        : t('groups.rights.refused.other', { why: e instanceof Error ? e.message : String(e) }));
    }
    setBusy(null);
    setRound((n) => n + 1);
  };

  const counts = (r: RightsRow): string => [
    r.persons > 0 && t('groups.rights.persons', { count: r.persons }), r.places > 0 && t('groups.rights.places', { count: r.places }), r.links > 0 && t('groups.rights.links', { count: r.links })
  ].filter(Boolean).join(' · ');

  return (
    <div className="wk-rights" data-rights={areaId}>
      <p className="wk-side-quiet">{t('groups.rights.about')}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <ul className="wk-rights-roles">
        {lines.map((line) => {
          const held = heldIn(line.row, areaId);
          const wide = isWide(held, line.rights);
          const has = line.person ? '' : counts(line.row);
          return (
            <li key={line.row.roleId} className="wk-rights-role" data-role={line.row.roleId} data-wide={wide || undefined}>
              <p className="wk-rights-name">
                {line.person ? <PersonName refs={personRef('person', line.row.roleId)} hint={{ name: line.name, areaId }}>{nameOf(line)}</PersonName> : nameOf(line)}
              </p>
              {has !== '' && <p className="wk-side-quiet">{has}</p>}
              <dl className="wk-rights-places">
                {rights.columns.map((column) => {
                  const here = heldIn(line.row, column.areaId);
                  const says = here.level === null ? t(here.certify ? 'groups.rights.level.certify' : 'groups.rights.level.none') : levelWord(here.level, column);
                  return (
                    <div key={column.areaId} data-place={column.part}>
                      <dt>{place(column)}</dt>
                      <dd>
                        {column.mayChange && here.level !== null ? (
                          <select value={here.level} disabled={busy !== null} aria-label={t('groups.rights.choose', { who: nameOf(line), where: place(column) })}
                            onChange={(e) => void change(line, column, e.target.value as RightsLevel)}>
                            {RIGHTS_LEVELS.map((l) => <option key={l} value={l}>{levelWord(l, column)}</option>)}
                          </select>
                        ) : <span className={here.level === null ? 'wk-side-quiet' : undefined}>{says}</span>}
                        {here.certify && here.level !== null && <span className="wk-side-quiet">{t('groups.rights.andCertify')}</span>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              {wide && (
                <div className="wk-rights-wide" data-wide-note="">
                  <p>{t(`groups.rights.${note}.${held.level === 'write' ? 'write' : 'certify'}`)}</p>
                  {rights.columns[0]?.mayChange === true && held.level !== null && (
                    <button type="button" className="wk-link-btn" disabled={busy !== null} data-narrow={line.row.roleId}
                      onClick={() => void change(line, rights.columns[0]!, 'read')}>{t(`groups.rights.${note}.narrow`)}</button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
