/**
 * §9 Gruppenfenster, Abschnitt 1 — DIE MENSCHEN EINER GRUPPE: die Mitglieder (Zertifikate des Bereichs), die
 * persönlichen Links (Plätze) und wer gerade über den Link einer Sitzung da ist — diese nur als „N Personen über Link,
 * bis 18:40", nie als Mitglieder (§14.6).
 *
 * Hinter einer Rolle (einer Gruppe in der Gruppe) stehen Menschen. Wer sie sind, sieht nur, wer diese Rolle führt
 * (Entscheidung 3, §13.3): dann klappt die Zeile auf und fragt `/workspace/roles/{id}/holders` mit der Unterschrift
 * des Führenden. Für alle anderen bleibt es die Rolle.
 */

import { useEffect, useState } from 'react';

import { loadSessions } from '../cogita/live';
import { fmtDate, useT } from '../core/i18n';
import type { Ring } from '../core/keys';
import { mayAct } from '../roles/roleAct';
import { loadHoldersOf, type HolderOfRole } from '../roles/roles';
import { loadSeats } from '../seats/seat';
import { linkLines, memberLines, type LinkLine, type MemberLine } from './groupData';
import { namesFor } from './names';
import { PersonName } from './PersonName';
import { personRef } from './refs';
import { GROUP_ORDER, registerGroupSection, type GroupInput, type SectionResult } from './sections';
import { membersNow, ringNow } from './sheetData';

interface PeopleData {
  members: (MemberLine & { name: string | null; leads: boolean })[];
  seats: { seatId: string; name: string | null }[];
  byLink: LinkLine[];
  ring: Ring | null;
}

async function peopleOf(input: GroupInput): Promise<SectionResult<PeopleData>> {
  const [members, ring, seats, sessions] = await Promise.all([
    membersNow(input.areaId),
    ringNow(),
    loadSeats(input.areaId).then((r) => r.seats).catch(() => []),
    loadSessions(input.areaId).then((r) => r.sessions).catch(() => [])
  ]);
  if (members === null) return { state: 'none' };
  const lines = memberLines(members);
  const names = await namesFor(lines.map((l) => l.roleId), [input.areaId]).catch(() => new Map<string, string>());
  const data: PeopleData = {
    members: lines.map((l) => ({ ...l, name: names.get(l.roleId) ?? null, leads: !l.person && mayAct(ring, l.roleId) })),
    seats: seats.filter((s) => s.revokedAt === null).map((s) => ({ seatId: s.seatId.toLowerCase(), name: s.recipientName })),
    byLink: linkLines(sessions),
    ring
  };
  return data.members.length + data.seats.length + data.byLink.length === 0 ? { state: 'none' } : { state: 'shown', data, locked: false };
}

function PeopleView({ data, input }: { data: PeopleData; input: GroupInput }) {
  const t = useT();
  const clock = (d: Date) => fmtDate(d, { hour: '2-digit', minute: '2-digit' }, t.lang);
  return (
    <div data-group-people="">
      {data.members.length > 0 && (
        <ul className="wk-side-list">
          {data.members.map((m) => (
            <li key={m.roleId} data-member={m.roleId}>
              <span className="wk-side-main">
                {m.person
                  ? <PersonName refs={personRef('person', m.roleId)} hint={{ name: m.name, areaId: input.areaId }}>{m.name ?? t('people.changes.hiddenPerson')}</PersonName>
                  : <>{m.name ?? t('people.changes.hiddenRole')} <span className="wk-side-quiet">{t('people.group.aRole')}</span></>}
              </span>
              <span className="wk-side-quiet">{t(`people.groups.how.${m.how}`)}{m.certify && m.how !== 'admin' && m.how !== 'certify' ? ` · ${t('people.groups.how.certify')}` : ''}</span>
              {m.leads && data.ring !== null && <RoleHolders ring={data.ring} roleId={m.roleId} areaId={input.areaId} />}
            </li>
          ))}
        </ul>
      )}
      {data.seats.length > 0 && (
        <>
          <h4 className="wk-side-sub">{t('people.group.seats')}</h4>
          <ul className="wk-side-list">
            {data.seats.map((s) => (
              <li key={s.seatId} data-seat={s.seatId}>
                <span className="wk-side-main">
                  <PersonName refs={personRef('seat', s.seatId)} hint={{ name: s.name, areaId: input.areaId }}>{s.name ?? t('people.group.seatUnnamed')}</PersonName>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.byLink.map((l) => (
        <p key={l.sessionId} className="wk-side-quiet" data-by-link={l.sessionId}>
          {l.people === null
            ? t('people.group.byLinkOpen', { until: clock(l.until) })
            : t('people.group.byLink', { count: l.people, until: clock(l.until) })}
        </p>
      ))}
    </div>
  );
}

/** Wer hinter einer Rolle steht — nur für den, der sie führt, und erst auf Wunsch (es kostet eine Unterschrift). */
function RoleHolders({ ring, roleId, areaId }: { ring: Ring; roleId: string; areaId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ holders: readonly HolderOfRole[]; names: Map<string, string> } | 'failed' | null>(null);

  useEffect(() => {
    if (!open || found !== null) return;
    let live = true;
    void loadHoldersOf(ring, roleId).then(async ({ holders }) => {
      const names = await namesFor(holders.map((h) => h.roleId.toLowerCase()), [areaId]).catch(() => new Map<string, string>());
      if (live) setFound({ holders, names });
    }).catch(() => { if (live) setFound('failed'); });
    return () => { live = false; };
  }, [open, found, ring, roleId, areaId]);

  return (
    <details className="wk-fold wk-side-holders" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-role-holders={roleId}>
      <summary>{t('people.group.holders')}</summary>
      {found === null && open && <p className="wk-side-quiet">{t('people.person.loading')}</p>}
      {found === 'failed' && <p className="wk-side-locked">{t('people.person.failed')}</p>}
      {found !== null && found !== 'failed' && (
        found.holders.length === 0
          ? <p className="wk-side-quiet">{t('people.group.noHolders')}</p>
          : (
            <ul className="wk-side-list">
              {found.holders.map((h) => {
                const id = h.roleId.toLowerCase();
                const name = found.names.get(id) ?? null;
                return (
                  <li key={id}>
                    {h.link !== null
                      ? <span className="wk-side-main">{t('people.group.holderLink', { label: h.link.label ?? t('people.group.linkNoLabel'), count: h.link.joined })}</span>
                      : h.kind === 'person' || h.kind === 'account'
                        ? <span className="wk-side-main"><PersonName refs={personRef('person', id)} hint={{ name, areaId }}>{name ?? t('people.group.accountNoName')}</PersonName></span>
                        : <span className="wk-side-main">{name ?? t('people.changes.hiddenRole')}</span>}
                    {h.lead && <span className="wk-side-quiet">{t('people.groups.how.admin')}</span>}
                  </li>
                );
              })}
            </ul>
          )
      )}
    </details>
  );
}

registerGroupSection<PeopleData>({
  id: 'people',
  order: GROUP_ORDER.people,
  title: 'people.section.people',
  load: (input) => peopleOf(input),
  View: PeopleView
});
