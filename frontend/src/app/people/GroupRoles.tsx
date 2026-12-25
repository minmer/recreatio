/**
 * P5 — WER WAS TUT: im Gruppenfenster die Rollen der Gruppe und die Menschen in ihnen, und sonst nichts auf diesem
 * Schirm. Wer eine Rolle führt (§14: die Handlung trägt seine Unterschrift), sieht, wer in ihr ist, und kann
 * „Od teraz prowadzi", „Dodaj do tej roli" (ein Link für eine Person) und „Odbierz tę rolę". Alle anderen sehen die
 * Rolle, nicht die Menschen in ihr.
 *
 * Eine Gruppe aus einem Bauplan nennt ihre Rollen mit den Worten des Bauplans und in seiner Reihenfolge
 * (`groupRoleRows`); jede andere mit den Namen, die ihr Bereich kennt.
 */

import { useCallback, useEffect, useState } from 'react';

import { loadMembers } from '../areas/area';
import { rightsLabel } from '../communities/community';
import { useT } from '../core/i18n';
import type { Ring, SealedRole } from '../core/keys';
import { forgetKeys, keysFor } from '../core/ringOf';
import { WorkspaceError, whoNow } from '../core/session';
import { readBlueprint, positionName } from '../groups/groupPlan';
import { loadGroupSetup } from '../groups/groupStore';
import { createLink } from '../links/linkAccess';
import { LinkShare } from '../links/AccessLinks';
import { mayAct } from '../roles/roleAct';
import { addHolder, dropHolder, loadHoldersOf, type HolderOfRole } from '../roles/roles';
import { ask } from '../ui/dialogs';
import { groupRoleRows, type GroupRoleRow } from './groupData';
import { namesFor } from './names';
import { PersonName } from './PersonName';
import type { OpenGroup } from './personStore';
import { personRef } from './refs';

const failure = (e: unknown, fallback: string): string => (e instanceof WorkspaceError || e instanceof Error ? e.message : fallback);

interface Loaded { rows: GroupRoleRow[]; ring: Ring | null; person: SealedRole | null }

async function freshKeys(): Promise<{ ring: Ring | null; person: SealedRole | null }> {
  const who = whoNow();
  if (who === null) return { ring: null, person: null };
  const held = await keysFor(who).catch(() => null);
  const ring = held?.ring ?? null;
  const person = ring === null ? null : held!.graph.roles.find((r) => r.kind === 'person' && ring.maySign(r.id)) ?? null;
  return { ring, person };
}

export function GroupRoles({ open }: { open: OpenGroup }) {
  const t = useT();
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      const { ring, person } = await freshKeys();
      const { members } = await loadMembers(open.areaId);
      const ids = members.map((m) => m.roleId.toLowerCase());
      const names = await namesFor(ids, [open.areaId]).catch(() => new Map<string, string>());
      const setup = await loadGroupSetup(ring, open.areaId).catch(() => null);
      const read = setup === null ? null : readBlueprint(setup.stored.blueprint, 'device');
      const positions = read !== null && 'blueprint' in read ? read.blueprint.positions : [];
      const rows = groupRoleRows(members, names, setup?.stored ?? null, positions.map((p) => ({ ...p, word: positionName(p, t.lang) })));
      if (live) setLoaded({ rows, ring, person });
    })().catch(() => { if (live) setLoaded('failed'); });
    return () => { live = false; };
  }, [open.areaId, round, t.lang]);

  const again = useCallback(() => { forgetKeys(); setRound((n) => n + 1); }, []);

  return (
    <div className="wk-side-body" data-group-roles={open.areaId}>
      <header className="wk-side-head">
        <h2 className="wk-h2">{t('groups.roles.title')}</h2>
        {open.name && <p className="wk-side-quiet">{open.name}</p>}
      </header>
      {loaded === null && <p className="wk-side-quiet">{t('people.person.loading')}</p>}
      {loaded === 'failed' && <p className="wk-side-locked">{t('people.person.failed')}</p>}
      {loaded !== null && loaded !== 'failed' && (
        loaded.rows.length === 0
          ? <p className="wk-side-quiet">{t('groups.roles.none')}</p>
          : (
            <ul className="wk-group-role-list">
              {loaded.rows.map((row) => (
                <RoleBlock key={row.roleId} row={row} areaId={open.areaId} ring={loaded.ring} person={loaded.person} onChanged={again} />
              ))}
            </ul>
          )
      )}
    </div>
  );
}

function RoleBlock({ row, areaId, ring, person, onChanged }: {
  row: GroupRoleRow; areaId: string; ring: Ring | null; person: SealedRole | null; onChanged: () => void;
}) {
  const t = useT();
  const leads = mayAct(ring, row.roleId);
  const [holders, setHolders] = useState<{ list: readonly HolderOfRole[]; names: Map<string, string> } | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    if (!leads || ring === null) return;
    let live = true;
    void loadHoldersOf(ring, row.roleId).then(async ({ holders: list }) => {
      const names = await namesFor(list.map((h) => h.roleId.toLowerCase()), [areaId]).catch(() => new Map<string, string>());
      if (live) setHolders({ list, names });
    }).catch(() => { if (live) setHolders('failed'); });
    return () => { live = false; };
  }, [leads, ring, row.roleId, areaId]);

  const run = async (todo: () => Promise<void>) => {
    setBusy(true);
    setFailed(null);
    try { await todo(); onChanged(); } catch (e) { setFailed(t('groups.roles.failed', { why: failure(e, t('groups.new.unknown')) })); } finally { setBusy(false); }
  };

  const who = (h: HolderOfRole, names: Map<string, string>): string =>
    h.link !== null ? t('people.group.holderLink', { label: h.link.label ?? t('people.group.linkNoLabel'), count: h.link.joined })
      : names.get(h.roleId.toLowerCase()) ?? (h.kind === 'person' || h.kind === 'account' ? t('people.group.accountNoName') : t('people.changes.hiddenRole'));

  const makeLead = (h: HolderOfRole) => void run(async () => {
    const { ring: fresh } = await freshKeys();
    const holder = fresh?.roleOf(h.roleId) ?? fresh?.roleOf(h.roleId.toLowerCase());
    if (fresh === null || holder === undefined) throw new WorkspaceError(t('groups.roles.notYours'));
    await dropHolder(fresh, row.roleId, h.roleId, 'holds');
    await addHolder(fresh, row.roleId, holder, 'holds', true);
  });

  const takeAway = (h: HolderOfRole, names: Map<string, string>) => void (async () => {
    const yes = await ask({ title: t('groups.roles.removeAsk', { role: row.name ?? t('people.changes.hiddenRole'), who: who(h, names) }), body: h.link !== null ? t('groups.roles.removeLink') : undefined, confirm: t('groups.roles.remove'), danger: true });
    if (!yes || ring === null) return;
    await run(() => dropHolder(ring, row.roleId, h.roleId).then(() => undefined));
  })();

  const addOne = () => void (async () => {
    if (ring === null || person === null) return;
    setBusy(true);
    setFailed(null);
    try {
      const made = await createLink(ring, person, { label: row.name ?? t('groups.roles.linkLabel'), roles: [{ roleId: row.roleId, lead: false }], once: true, expiresDays: 30, aim: null });
      setLink(made.url);
    } catch (e) {
      setFailed(t('groups.roles.failed', { why: failure(e, t('groups.new.unknown')) }));
    } finally {
      setBusy(false);
    }
  })();

  return (
    <li className="wk-group-role" data-group-role={row.roleId}>
      <h3 className="wk-h3">{row.name ?? t('people.changes.hiddenRole')}</h3>
      <p className="wk-side-quiet">
        {row.rights !== null ? rightsLabel(row.rights) : t(`people.groups.how.${row.how}`)}
        {row.learns && ` · ${t('groups.new.learns')}`}
      </p>
      {!leads && <p className="wk-side-quiet">{t('groups.roles.locked')}</p>}
      {leads && holders === null && <p className="wk-side-quiet">{t('people.person.loading')}</p>}
      {leads && holders === 'failed' && <p className="wk-side-locked">{t('people.person.failed')}</p>}
      {leads && holders !== null && holders !== 'failed' && (
        holders.list.length === 0
          ? <p className="wk-side-quiet">{t('people.group.noHolders')}</p>
          : (
            <ul className="wk-side-list">
              {holders.list.map((h) => {
                const id = h.roleId.toLowerCase();
                return (
                  <li key={`${id}:${h.edgeKind}`} data-holder={id}>
                    <span className="wk-side-main">
                      {h.link === null && (h.kind === 'person' || h.kind === 'account')
                        ? <PersonName refs={personRef('person', id)} hint={{ name: holders.names.get(id) ?? null, areaId }}>{who(h, holders.names)}</PersonName>
                        : who(h, holders.names)}
                      {h.lead && <span className="wk-side-quiet"> · {t('groups.roles.leads')}</span>}
                    </span>
                    <span className="wk-group-role-acts">
                      {!h.lead && h.yours && h.edgeKind === 'holds' && (
                        <button type="button" className="wk-link-btn" disabled={busy} onClick={() => makeLead(h)} data-make-lead={id}>{t('groups.roles.makeLead')}</button>
                      )}
                      <button type="button" className="wk-link-btn" disabled={busy} onClick={() => takeAway(h, holders.names)} data-take-away={id}>{t('groups.roles.remove')}</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )
      )}
      {leads && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || person === null} onClick={addOne} data-add-to-role={row.roleId}>{t('groups.roles.add')}</button>
        </div>
      )}
      {link !== null && (
        <div data-role-link="">
          <p className="wk-side-quiet">{t('groups.roles.addMade')}</p>
          <LinkShare url={link} />
        </div>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </li>
  );
}
