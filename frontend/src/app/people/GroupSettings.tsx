/**
 * PEOPLE-AND-GROUPS.md §9, Teil 5 — EINSTELLUNGEN → ZUGANG UND SCHLÜSSEL, hinter dem Zahnrad im Kopf des
 * Gruppenfensters. Der Alltag (Menschen, Dinge, Verlauf) zeigt keine Schlüssel; hier stehen sie: wer was darf und bis
 * wann, welche Schlüssel dieser Browser hält, wer von aussen und über Formulare hineinsieht — und die Wege zu den
 * Stellen, an denen es geändert wird (Links, AI-Zugang, Administrator danych, JSON, Löschen). Geändert wird dort, nicht
 * hier: eine zweite Stelle für dieselbe Einstellung liefe auseinander. Hier geändert wird nur, was eine Rolle darf: dafür
 * gibt es keine andere Stelle (`RightsTable.tsx`, wer die Gruppe leitet).
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { AreaRow } from '../areas/area';
import { fmtDate, useT } from '../core/i18n';
import { entryFeatures, offersEntry } from '../groupspace/entry/model';
import { entrancePath } from '../groupspace/arrange';
import { viewPath } from '../routes';
import { Icon, type IconName } from '../ui/icons';
import { memberLines, type MemberLine } from './groupData';
import { namesFor } from './names';
import { PersonName } from './PersonName';
import { closeSheet, type OpenGroup } from './personStore';
import { personRef } from './refs';
import { RightsTable } from './RightsTable';
import { areasNow, membersNow } from './sheetData';

interface Roles {
  line: MemberLine;
  name: string | null;
  capabilities: readonly string[];
  until: Date | null;
}

export function GroupSettings({ open }: { open: OpenGroup }) {
  const t = useT();
  const [area, setArea] = useState<AreaRow | null | undefined>(undefined);
  const [roles, setRoles] = useState<Roles[] | null>(null);
  /* 2026-12-30 — whoever leads the group has the table; a service that does not know it yet: the list, as for everybody else. */
  const [noTable, setNoTable] = useState(false);
  const without = useCallback(() => setNoTable(true), []);
  /* 0170 — the two pages of the group about entering and about who sees what, where this service knows them. */
  const [entry, setEntry] = useState(false);
  useEffect(() => { let live = true; void entryFeatures().then((f) => { if (live) setEntry(offersEntry(f)); }); return () => { live = false; }; }, []);

  useEffect(() => {
    let live = true;
    void areasNow().then((areas) => { if (live) setArea(areas.find((a) => a.areaId === open.areaId) ?? null); });
    void membersNow(open.areaId).then(async (members) => {
      const list = members ?? [];
      const lines = memberLines(list);
      const names = await namesFor(lines.map((l) => l.roleId), [open.areaId]).catch(() => new Map<string, string>());
      const byId = new Map(list.map((m) => [m.roleId.toLowerCase(), m]));
      if (!live) return;
      setRoles(lines.map((line) => {
        const m = byId.get(line.roleId);
        const ends = Object.values(m?.expires ?? {}).map((at) => new Date(at)).filter((d) => !Number.isNaN(d.getTime()));
        return {
          line,
          name: names.get(line.roleId) ?? null,
          capabilities: m?.capabilities ?? [],
          until: ends.length === 0 ? null : new Date(Math.max(...ends.map((d) => d.getTime())))
        };
      }));
    });
    return () => { live = false; };
  }, [open.areaId]);

  const day = (d: Date) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang);
  const name = area?.name ?? open.name ?? t('people.group.unnamed');

  return (
    <div data-group-settings-view={open.areaId}>
      <header className="wk-side-head">
        <p className="wk-side-quiet">{t('people.settings.trail')}</p>
        <h2 className="wk-h2">{name}</h2>
      </header>

      <div className="wk-side-sections">
        {area === null && <p className="wk-side-locked">{t('people.person.locked')}</p>}

        {area != null && (
          <section className="wk-side-section" data-section="keys">
            <h3 className="wk-h3">{t('people.settings.keys')}</h3>
            <ul className="wk-side-list">
              <Fact label={t('people.settings.you')}>
                {area.myLevel === null ? '—' : t(`people.groups.how.${area.myLevel}`)}
                {area.mayCertify && area.myLevel !== 'admin' ? ` · ${t('people.group.youLetIn')}` : ''}
              </Fact>
              <Fact label={t('people.settings.held')}>{t('people.settings.heldOf', { held: area.heldEpochs, all: area.currentEpoch })}</Fact>
              {area.publishedEpochs > 0 && <Fact label={t('people.settings.published')}>{area.publishedEpochs}</Fact>}
              <Fact label={t('areas.page.public')}>{t(PUBLIC_WORD[area.publicLevel])}</Fact>
              <Fact label={t('areas.page.seats')}>{t(SEAT_WORD[area.seatLevel])}</Fact>
            </ul>
            <p className="wk-side-quiet">{t('areas.page.epochHint')}</p>
          </section>
        )}

        {area?.myLevel === 'admin' && !noTable && (
          <section className="wk-side-section" data-section="rights">
            <h3 className="wk-h3">{t('people.settings.roles')}</h3>
            <RightsTable areaId={open.areaId} groupName={name} onUnavailable={without} />
          </section>
        )}

        {(area?.myLevel !== 'admin' || noTable) && roles !== null && roles.length > 0 && (
          <section className="wk-side-section" data-section="roles">
            <h3 className="wk-h3">{t('people.settings.roles')}</h3>
            <ul className="wk-side-list">
              {roles.map((r) => (
                <li key={r.line.roleId}>
                  <span className="wk-side-main">
                    {r.line.person
                      ? <PersonName refs={personRef('person', r.line.roleId)} hint={{ name: r.name, areaId: open.areaId }}>{r.name ?? t('people.changes.hiddenPerson')}</PersonName>
                      : <>{r.name ?? t('people.changes.hiddenRole')} <span className="wk-side-quiet">{t('people.group.aRole')}</span></>}
                  </span>
                  <span className="wk-side-quiet">{r.capabilities.map((c) => t(`people.groups.how.${c}`)).join(', ')}</span>
                  {r.until !== null && <span className="wk-side-quiet">{t('people.settings.until', { when: day(r.until) })}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {area != null && (
          <section className="wk-side-section" data-section="where">
            <h3 className="wk-h3">{t('people.settings.where')}</h3>
            <ul className="wk-side-list">
              {entry && area.myLevel === 'admin' && area.personal !== true && area.ownChat == null && <Go icon="users" href={`${entrancePath(open.areaId)}/wejscie`} label={t('groupEntry.edit.title')} />}
              {entry && area.personal !== true && area.ownChat == null && <Go icon="eye" href={`${entrancePath(open.areaId)}/kto-widzi`} label={t('groupEntry.title')} />}
              <Go icon="link" href={viewPath('areas', open.areaId, 'dostep')} label={t('people.settings.goAccess')} />
              <Go icon="users" href={viewPath('areas', open.areaId, 'osoby')} label={t('people.settings.goPeople')} />
              <Go icon="shield" href={viewPath('areas', open.areaId, 'ustawienia')} label={t('people.settings.goSettings')} />
              <Go icon="braces" href={viewPath('areas', open.areaId, 'profil')} label={t('people.settings.goJson')} />
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

/* Dieselben Wörter wie auf der Seite des Bereichs (Zakładka Dostęp). */
const PUBLIC_WORD: Record<AreaRow['publicLevel'], string> = { none: 'areas.page.publicNone', read: 'areas.page.publicRead', write: 'areas.page.publicWrite' };
const SEAT_WORD: Record<AreaRow['seatLevel'], string> = { own: 'areas.page.seatOwn', read: 'areas.page.seatRead', write: 'areas.page.seatWrite' };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li>
      <span className="wk-side-main">{label}</span>
      <span>{children}</span>
    </li>
  );
}

function Go({ icon, href, label }: { icon: IconName; href: string; label: string }) {
  return (
    <li>
      <span className="wk-side-main"><Icon name={icon} /> <a className="wk-link" href={href} onClick={closeSheet}>{label}</a></span>
    </li>
  );
}
