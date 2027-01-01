/**
 * Ein Bereich: Przegląd · Osoby · Dostęp · Ustawienia, und seine Rozmowa.
 * 0133 — mit einer Art davor ein Reiter, der wie sie heisst (`AreaKindPanel`).
 */

import { useCallback, useEffect, useState, type CSSProperties } from 'react';

import { type ChatRow, areaKeys, loadAreaNames, loadChats, openNames, startAreaChat } from '../chat/chat';
import { hueOf } from '../calendar/calendarModel';
import type { Ring, SealedRole } from '../core/keys';
import { fmtDate, useT } from '../core/i18n';
import { type Who, WorkspaceError } from '../core/session';
import { AccessLinks } from '../links/AccessLinks';
import { ShareButton } from '../links/Share';
import { type Called, namesInArea } from '../roles/called';
import { personsOf, type RoleGraphData } from '../roles/roles';
import { viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { later } from '../ui/later';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';
import { Segment } from '../ui/Segment';
import { Marker } from '../ui/useMarker';
import type { Desk } from '../workspace/desk';
import { AreaOverview } from '../workspace/WorkspaceHome';
import { AddRole } from './AddRole';
import { type AreaRow, type Member, type MemberGuest, PUBLIC_LEVELS, type PublicLevel, SEAT_LEVELS, dropFromArea, loadMembers, myEpochKeys, setPublicLevel, setSeatLevel } from './area';
import { AreaControllerSettings } from './AreaController';
import { AreaDelete } from './AreaDelete';
import { AreaKindPanel, AreaKindSetting } from './AreaKindPanel';
import { AreaName } from './AreaName';
import { CONTROLLER_EVENT } from './controllers';
import { kindLabel, loadProfile, type Profile, type ProfileState } from './profile';
import { daysLeft, memberUntil, noteRenewal, RENEW_BEFORE_DAYS, renewalFailure, renewArea, WARN_BEFORE_DAYS } from './renew';
import { AREA_TABS, type AreaTab, KIND_NAME, LEVEL_NAME, OTHER_LEVEL } from './areaWords';
import { ManagedBy } from '../communities/ManagedBy';
import { PersonName } from '../people/PersonName';
import { personRef } from '../people/refs';
import { GroupButton } from '../people/GroupButton';
import { guestWords, wordsText } from '../people/whoReads';
import { WhoReads } from '../people/WhoReadsBox';

/* -- Ein Bereich, ganz ------------------------------------------------------ */

/** 0126 — Dostęp dla AI: erst geladen, wenn die Karte offen ist. */
const AiAccessPanel = later(() => import('../aiAccess/AiAccessPanel').then((m) => m.AiAccessPanel));
/* 2026-12-26 — when the last snapshot for AI was made, on the first tab of the area. */
const AreaAiTime = later(() => import('../aiAccess/AiMadeAgo').then((m) => m.AreaAiTime));
/* 0133 — der ganze Bereich als JSON (für eine KI): auch für einen Bereich, der noch keinen Rodzaj hat. */
const AreaJsonPanel = later(() => import('./AreaJsonPanel').then((m) => m.AreaJsonPanel));
/* 2026-12-26 — before the area is opened for everyone: what would become readable (`OpenArea.tsx`). */
const OpenArea = later(() => import('./OpenArea').then((m) => m.OpenArea));
/* 2026-12-23 — Phase 0, P0.3: die Schlüssel der persönlichen Links (Annahme, Plätze sichern, alte Links) — nur admin. */
const SeatSecurePanel = later(() => import('../seats/SeatSecurePanel').then((m) => m.SeatSecurePanel));

/** 2026-10-22 — bis wann eine Mitgliedschaft gilt; erneuert wird von selbst, ein Jahr vorher. */
function Until({ iso }: { iso: string | null }) {
  const t = useT();
  if (iso === null) return null;
  const left = daysLeft(iso);
  const date = fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang);
  return (
    <span className={left < WARN_BEFORE_DAYS ? 'wk-person-until is-soon' : 'wk-person-until'} title={t('areas.page.untilTitle')}>
      {t('areas.page.until', { date })}
    </span>
  );
}

/**
 * Ein Bereich mit allem, was an ihm hängt — aber jeweils nur EIN Abschnitt.
 *
 * <b>Warum nicht alles untereinander.</b> Die drei Abschnitte beantworten drei
 * verschiedene Fragen, und wer eine davon stellt, stellt die anderen gerade
 * nicht.
 *
 * <b>Und einer steht offen.</b> Vorher war beim Ankommen keiner offen, und die
 * Seite zeigte einen Namen, vier Angaben und drei Knöpfe — man musste erst
 * etwas tun, um überhaupt etwas zu sehen. „Wer ist hier" ist die Frage, mit der
 * fast jeder kommt.
 */
export function AreaPage({ who, desk, tab, area, areas, ring, graph, self, busy, onAct }: {
  who: Who;
  desk: Desk;
  tab: AreaTab;
  area: AreaRow;
  areas: readonly AreaRow[];
  ring: Ring | null;
  graph: RoleGraphData | null;
  self: SealedRole | null;
  busy: boolean;
  onAct: (what: string, todo: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useT();
  const [members, setMembers] = useState<readonly Member[] | null>(null);
  const [guests, setGuests] = useState<readonly MemberGuest[]>([]);
  const [names, setNames] = useState<ReadonlyMap<string, Called>>(new Map());
  const [note, setNote] = useState<string | null>(null);
  /* 2026-10-22 — was beim Erneuern nicht ging (hier oder zuletzt im Hintergrund). */
  const [renewError, setRenewError] = useState<string | null>(() => renewalFailure(area.areaId)?.message ?? null);

  /* 0133 — die Art des Bereichs (Profil): zu welchem Bereich sie gehört, damit beim Wechsel nichts Fremdes aufblitzt. */
  const [kind, setKind] = useState<{ readonly areaId: string; readonly state: ProfileState | 'failed' } | null>(null);
  const [kindRound, setKindRound] = useState(0);

  useEffect(() => {
    if (area.personal === true) return undefined;
    let alive = true;
    void loadProfile(area.areaId).then(
      (state) => { if (alive) setKind({ areaId: area.areaId, state }); },
      () => { if (alive) setKind({ areaId: area.areaId, state: 'failed' }); });
    return () => { alive = false; };
  }, [area.areaId, area.personal, kindRound]);

  /* Ändert sich der Administrator danych (in den Ustawienia), stimmt „was fehlt" nicht mehr. */
  useEffect(() => {
    const again = () => setKindRound((n) => n + 1);
    window.addEventListener(CONTROLLER_EVENT, again);
    return () => window.removeEventListener(CONTROLLER_EVENT, again);
  }, []);

  /** Neu laden — mit dem eben gespeicherten Profil gleich, damit der Reiter sofort da ist. */
  const kindChanged = useCallback((saved?: Profile | null) => {
    if (saved !== undefined) {
      setKind((was) => (was !== null && was.areaId === area.areaId && was.state !== 'failed'
        ? { areaId: was.areaId, state: { ...was.state, profile: saved } } : was));
    }
    setKindRound((n) => n + 1);
  }, [area.areaId]);

  const kindState = kind !== null && kind.areaId === area.areaId && kind.state !== 'failed' ? kind.state : null;
  const kindFailed = kind !== null && kind.areaId === area.areaId && kind.state === 'failed';
  const profile = kindState?.profile ?? null;

  /*
   * Ohne Rodzaj zeigt der Reiter den Import (das Dokument bringt die Art mit). Er bleibt an
   * seiner Stelle, wenn der Import das Profil anlegt — mit den Links, die nur einmal zu sehen sind.
   */
  const [jsonFirst, setJsonFirst] = useState<string | null>(null);
  useEffect(() => {
    if (tab === 'profil' && kindState !== null && kindState.profile === null) setJsonFirst(area.areaId);
  }, [tab, kindState, area.areaId]);
  const jsonHere = jsonFirst === area.areaId;
  const tabs = AREA_TABS
    .filter((one) => one.id !== 'profil' || profile !== null)
    .map((one) => (one.id === 'profil' && profile !== null ? { ...one, label: kindLabel(profile.kind) } : one));

  useEffect(() => {
    if (tab !== 'osoby') return;

    let dropped = false;

    void (async () => {
      let found: readonly Member[] = [], beside: readonly MemberGuest[] = [];
      try { const got = await loadMembers(area.areaId); found = got.members; beside = got.guests ?? []; } catch { /* leer */ }
      if (dropped) return;

      setMembers(found);
      setGuests(beside);

      /*
       * 2026-10-22 — FÄLLIGES GLEICH HIER ERNEUERN: wer aufnehmen darf und
       * einen Schlüsselbund hat, unterschreibt, was weniger als ein Jahr übrig
       * hat (dasselbe tut die Glocke im Hintergrund). Geht es nicht, steht es
       * unten als Warnung.
       */
      const due = found.some((m) => { const until = memberUntil(m.expires); return until !== null && daysLeft(until) < RENEW_BEFORE_DAYS; });
      if (due && area.mayCertify && ring !== null) {
        try {
          if (await renewArea(ring, area.areaId) > 0) {
            noteRenewal(area.areaId, null);
            if (!dropped) setRenewError(null);
            found = (await loadMembers(area.areaId)).members;
            if (!dropped) setMembers(found);
          }
        } catch (e) {
          const message = e instanceof WorkspaceError ? e.message : t('areas.page.renewFailed');
          noteRenewal(area.areaId, message);
          if (!dropped) setRenewError(message);
        }
      }
      if (dropped) return;

      /*
       * NAMEN STATT KENNUNGEN, wo es geht — und bei Menschen der echte Name:
       * der Spitzname oder Vor- und Nachname, nicht bloss die Bezeichnung der
       * Rolle (`called.ts`). Für wen nichts davon lesbar ist, bleibt die
       * Kennung, und DAS ist die ehrliche Antwort: „nicht für dich" und nicht
       * „namenlos".
       */
      if (ring === null || graph === null) return;

      const read = await namesInArea(ring, graph, area.areaId, found.map((m) => m.roleId));

      /*
       * UND DIE NAMEN, DIE MENSCHEN IN DIESEM BEREICH TRAGEN (0052) — auch
       * die aus anderen Konten, versiegelt unter dem Schlüssel des Bereichs.
       * Ohne sie stünde hier für jeden Fremden nur die halbe Kennung.
       */
      try {
        const sealed = (await loadAreaNames(area.areaId)).names;
        const open = await openNames(await areaKeys(ring, area.areaId), area.areaId, sealed);
        for (const [roleId, name] of open) if (!read.has(roleId)) read.set(roleId, { name, also: null });
      } catch {
        // Ohne Schlüssel oder ohne Namen — dann eben die Kennung.
      }

      if (!dropped) setNames(read);
    })().catch(() => undefined); // Ohne lesbare Namen bleibt die Kennung.

    return () => { dropped = true; };
  }, [tab, area.areaId, ring, graph]);

  const parent = area.parentAreaId === null
    ? null
    : areas.find((a) => a.areaId === area.parentAreaId) ?? null;

  /**
   * Den Bereich nach aussen öffnen oder schliessen.
   *
   * <b>Der Schlüssel kommt aus der EIGENEN Zuteilung</b> und liegt nirgends
   * zwischen. Beim Schliessen wird keiner gebraucht: es wird einer weggenommen.
   */
  const openTo = async (level: PublicLevel) => {
    if (level === 'none') {
      await setPublicLevel(area.areaId, level);
      return;
    }

    if (ring === null) throw new WorkspaceError(t('areas.page.openNeedsPassword'));

    const keys = await myEpochKeys(ring, area.areaId);
    const key = keys.get(area.currentEpoch);

    if (key === undefined) {
      throw new WorkspaceError(t('areas.page.noEpochKey'));
    }

    await setPublicLevel(area.areaId, level, key);
  };

  const mine = area.myLevel === 'admin';

  /* 2026-12-26 — opening a closed area first shows what would become readable; `'look'`: the same for an open one. */
  const [opening, setOpening] = useState<PublicLevel | 'look' | null>(null);
  useEffect(() => { setOpening(null); }, [area.areaId, area.publicLevel]);

  /*
   * 2026-12-23 — Phase 0 (§14.3 A2), dieselbe Regel wie `Area.MayDrop` im Dienst: einen ANDEREN nimmt nur hinaus,
   * wer den Bereich führt (admin) — wer nur aufnehmen darf (certify), lässt herein, nicht hinaus. Die EIGENE Person
   * (eine, die das Konto selbst hält: `personsOf`) kann jeder herausnehmen. Den letzten Führenden niemand.
   */
  const ownPersons = new Set(graph === null ? [] : personsOf(graph).map((p) => p.id));
  const leaders = (members ?? []).filter((m) => m.capabilities.includes('admin')).length;

  return (
    <>
      {/*
        2026-10-16 — EIN KOPF, VIER REITER. Vorher: ein Auswahlfeld „Sposób
        wyświetlania" zwischen einem Widok obszaru und den Einzelheiten, darüber
        eine Reihe Angaben (Epoka, Twoje klucze …). Jetzt: Name, eine Zeile, wer
        man hier ist, „Udostępnij" — und Przegląd · Osoby · Dostęp · Ustawienia.
      */}
      <div className={area.personal === true ? undefined : 'ar-head'} style={{ '--tr-h': hueOf(area.areaId) } as CSSProperties}>
      <PageHeader
        title={area.name}
        badge={area.personal === true ? <span className="wk-tag">{t('areas.page.private')}</span>
          : area.publicLevel !== 'none' ? <span className="wk-tag wk-tag-open">{area.publicLevel === 'read' ? t('areas.page.anyoneReads') : t('areas.page.anyoneWrites')}</span>
          : undefined}
        meta={<>
          {area.myLevel === null ? '' : t('areas.page.you', { level: LEVEL_NAME[area.myLevel] })}
          {parent !== null && <> · {t('areas.page.inside')} <a href={viewPath('areas', parent.areaId)}>{parent.name}</a></>}
        </>}
        actions={area.personal !== true && area.ownChat !== 'direct' ? (
          <>
            {/* 2026-12-25 — das Fenster der Gruppe: wer hier ist und was hier liegt, über dieser Seite. */}
            <GroupButton areaId={area.areaId} name={area.name} />
            {/* 2026-12-29 — the entrance of the group: the address everybody of it shares; there it is also shared. */}
            <a className="wk-btn wk-btn-line" href={`#/moje/${area.areaId}`} data-area-entrance="">{t('groupHome.areaButton')}</a>
            {area.mayCertify && (
              <ShareButton label={t('areas.page.share')} className="wk-btn"
                target={{ title: area.name, aim: null, areaIds: [area.areaId] }} />
            )}
          </>
        ) : undefined}
      />
      </div>

      {/* 0137 — ein Bereich einer Wspólnota sagt, wer ihn einstellt, und führt dorthin. */}
      {area.personal !== true && <ManagedBy areaId={area.areaId} ring={ring} />}

      {/*
        „TYLKO JA" (0054): der eigene Bereich nimmt niemanden auf und öffnet
        sich nicht — also stehen hier auch keine Reiter, die es versprächen.
      */}
      {area.personal === true ? (
        <p className="wk-note">
          {t('areas.page.privateNote')}
        </p>
      ) : null}

      {/* 0126 — auch der eigene Bereich hält Bibliothek und Skryptorium: sein Link für eine KI steht gleich hier. */}
      {area.personal === true && tab !== 'ustawienia' && <AiAccessPanel area={area} ring={ring} />}

      {area.personal === true ? null : (
        <nav className="wk-tabs mo-bar" aria-label={area.name}>
          {tabs.map((one) => (
            <a key={one.id} className={tab === one.id ? 'wk-tab wk-tab-on' : 'wk-tab'} aria-current={tab === one.id ? 'page' : undefined}
              href={one.id === 'przeglad' ? viewPath('areas', area.areaId) : viewPath('areas', area.areaId, one.id)} data-area-tab={one.id}>
              {one.label}
            </a>
          ))}
          <Marker on={tab} />
        </nav>
      )}

      {/* -- 0133: die Art — Wizytówka, was fehlt, Werkzeuge -- */}
      {area.personal !== true && tab === 'profil' && (
        <div className="wk-narrow ui-page">
          {kindFailed ? <p className="wk-error">{t('areas.page.kindFailed')}</p>
            : kindState === null ? <Loading lines={3} />
            : profile === null ? (
              <p className="wk-note">
                {t('areas.page.noKind')} <a className="wk-link" href={viewPath('areas', area.areaId, 'ustawienia')}>{t('areas.page.setKind')}</a>
                {kindState.admin ? t('areas.page.orImport') : '.'}
              </p>
            ) : (
              <AreaKindPanel who={who} area={area} areas={areas} ring={ring} state={kindState} profile={profile} onChanged={kindChanged} withJson={!jsonHere} />
            )}
          {jsonHere && kindState?.admin === true && (
            <section className="wk-kind-sec" aria-labelledby="area-json-h">
              <h2 className="wk-h2" id="area-json-h">{t('areas.page.jsonTitle')}</h2>
              <AreaJsonPanel area={area} ring={ring} who={who} onImported={() => kindChanged()} />
            </section>
          )}
        </div>
      )}

      {/* -- Przegląd: was neu ist, Termine, Rozmowy, Formulare, Menschen, Seiten, Zugang -- */}
      {area.personal !== true && tab === 'przeglad' && <AreaAiTime areaId={area.areaId} />}
      {area.personal !== true && tab === 'przeglad' && <AreaOverview who={who} desk={desk} area={area} />}

      {/* Paket 6, Gelenk 7 — wer liest, was in dieser Gruppe liegt, und auf Wunsch warum. 2026-12-29: after what the group itself has to say. */}
      {area.personal !== true && area.ownChat !== 'direct' && <WhoReads areaId={area.areaId} label={t('whoReads.here')} />}

      {/* -- Ustawienia: Administrator danych (2026-10-17: EINE Stelle für alle Formulare), Rozmowa, Klucze -- */}
      {tab === 'ustawienia' && (
        <div className="wk-narrow ui-page">
          <section aria-labelledby="area-controller-h">
            <h2 className="wk-h2" id="area-controller-h">{t('areas.page.controller')}</h2>
            <AreaControllerSettings areaId={area.areaId} areaName={area.name} editable={area.myLevel === 'admin'} ring={ring} />
          </section>

          {/* The name is changed here and nowhere else by itself: no import renames what exists. */}
          {area.personal !== true && mine && <AreaName key={area.areaId} area={area} busy={busy} onAct={onAct} />}

          {/* 0133 — die Art des Bereichs: Zwykły obszar, Wydarzenie, Grupa, Parafia, Kurs (ersetzt die Marke „Wydarzenie" von 0131). */}
          {area.personal !== true && (
            <section aria-labelledby="area-kind-h">
              <h2 className="wk-h2" id="area-kind-h">{t('areas.page.kind')}</h2>
              {kindFailed
                ? <p className="wk-error">{t('areas.page.kindFailed')}</p>
                : <AreaKindSetting area={area} areas={areas} state={kindState} onChanged={kindChanged} />}
            </section>
          )}

          <section aria-labelledby="area-chat-h">
            <h2 className="wk-h2" id="area-chat-h">{t('areas.page.chat')}</h2>
            <p className="wk-lede"><AreaChat area={area} ring={ring} busy={busy} onAct={onAct} /></p>
          </section>

          {area.personal !== true && area.myLevel === 'admin' && ring !== null && <SeatSecurePanel area={area} ring={ring} />}

          <details className="wk-fold">
            <summary>{t('areas.page.keys')}</summary>
            <dl className="wk-facts">
              <Fact label={t('areas.page.epoch')}>{area.currentEpoch}</Fact>
              <Fact label={t('areas.page.yourKeys')}>{area.heldEpochs}</Fact>
              <Fact label={t('areas.page.youFact')}>
                {area.myLevel === null ? '—' : LEVEL_NAME[area.myLevel]}
                {area.mayCertify && area.myLevel !== 'admin' && <span className="wk-tag">{t('areas.page.youLetIn')}</span>}
              </Fact>
            </dl>
            <p className="wk-hint">{t('areas.page.epochHint')}</p>
          </details>

          {/* 2026-12-06 — den Bereich löschen: wer ihn führt, am Ende, abgesetzt (nie der eigene). */}
          {area.personal !== true && mine && <AreaDelete who={who} area={area} onAct={onAct} />}
        </div>
      )}

      {/* -- 0065: Links mit Zugang ------------------------------------- */}

      {area.personal !== true && tab === 'dostep' && area.mayCertify && (
        <div className="wk-panel">
          <h2 className="wk-h2 wk-area-h">{t('areas.page.links')}</h2>
          <AccessLinks ring={ring} areas={areas} focusAreaId={area.areaId} busy={busy} onAct={onAct} />
        </div>
      )}

      {/* -- 0126: Dostęp dla AI — jedes Mitglied sieht, dass es ihn gibt ------ */}

      {area.personal !== true && tab === 'dostep' && <AiAccessPanel area={area} ring={ring} />}

      {/* -- Wer hier ist ---------------------------------------------- */}

      {area.personal !== true && tab === 'osoby' && (
        <div className="wk-panel">
          {members === null ? (
            <Loading label={t('common.loading')} />
          ) : members.length === 0 ? (
            <p className="wk-empty">{t('areas.page.nobody')}</p>
          ) : (
            <ul className="wk-people">
              {members.map((m) => (
                <li className="wk-person" key={m.roleId}>
                  <span className="wk-person-who">
                    <span className="wk-tag">{KIND_NAME[m.kind]}</span>
                    {names.has(m.roleId) ? (
                      <>
                        <strong><PersonName refs={m.kind === 'person' || m.kind === 'account' ? personRef('person', m.roleId) : null} hint={{ name: names.get(m.roleId)?.name ?? null, areaId: area.areaId }}>{names.get(m.roleId)?.name}</PersonName></strong>
                        {names.get(m.roleId)?.also != null && (
                          <span className="wk-person-also">{names.get(m.roleId)?.also}</span>
                        )}
                      </>
                    ) : (
                      <code className="wk-person-id"><PersonName refs={m.kind === 'person' || m.kind === 'account' ? personRef('person', m.roleId) : null} hint={{ areaId: area.areaId }}>{m.roleId.slice(0, 8)}</PersonName></code>
                    )}
                  </span>

                  <span className="wk-person-can">
                    {/* „prowadzi" schliesst „wpuszcza" ein — zweimal dasselbe
                        zu zeigen hiesse, es gäbe einen Unterschied. */}
                    {m.capabilities
                      .filter((c) => c !== 'certify' || !m.capabilities.includes('admin'))
                      .map((c) => (
                        <span className="wk-tag" key={c}>{OTHER_LEVEL[c] ?? c}</span>
                      ))}
                    <Until iso={memberUntil(m.expires)} />
                  </span>

                  {m.capabilities.includes('admin') && leaders <= 1 ? (
                    (mine || ownPersons.has(m.roleId)) && (
                      <span className="wk-tag" title={t('areas.page.lastLeaderTitle')}>{t('areas.page.lastLeader')}</span>
                    )
                  ) : ownPersons.has(m.roleId) ? (
                    <button
                      type="button" className="wk-link-btn" disabled={busy}
                      onClick={async () => {
                        if (!(await ask({ title: t('areas.page.leaveTitle', { name: area.name }), body: t('areas.page.leaveBody'),
                          confirm: t('areas.page.leave'), danger: true }))) return;
                        void onAct(t('areas.page.leaving'), async () => {
                          const out = await dropFromArea(area.areaId, m.roleId);
                          setNote(out.note);
                          setMembers((was) => (was ?? []).filter((x) => x.roleId !== m.roleId));
                        });
                      }}
                    >
                      {t('areas.page.leave')}
                    </button>
                  ) : mine && (
                    <button
                      type="button" className="wk-link-btn" disabled={busy}
                      onClick={() => void onAct(t('areas.page.removing'), async () => {
                        const out = await dropFromArea(area.areaId, m.roleId);
                        setNote(out.note);
                        setMembers((was) => (was ?? []).filter((x) => x.roleId !== m.roleId));
                      })}
                    >
                      {t('common.remove')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/* 2026-12-31 — who reads here without belonging: classes that learn with a world of this group. They get the attached worlds and nothing else. */}
          {members !== null && guests.length > 0 && (
            <ul className="wk-people" data-area-guests={guests.length}>
              {guests.map((one) => (
                <li className="wk-person" key={one.roleIds.join()}>
                  <span className="wk-person-who">
                    {guestWords(one.classes).map((w) => wordsText(w, t)).join(' ')}
                  </span>
                  <span className="wk-person-can"><span className="wk-tag">{t('areas.page.guestOnly')}</span></span>
                  {mine && (
                    <button
                      type="button" className="wk-link-btn" disabled={busy}
                      onClick={() => void onAct(t('areas.page.removing'), async () => {
                        for (const roleId of one.roleIds) setNote((await dropFromArea(area.areaId, roleId)).note);
                        setGuests((was) => was.filter((x) => x !== one));
                      })}
                    >
                      {t('common.remove')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/*
            HIER STAND DIE VORAUSSETZUNG DER VERSCHACHTELUNG — „wejść tu może
            tylko ktoś, kto jest już w …". Sie ist gefallen: jeder Bereich hat
            seine eigenen Rollen, und wer innen steht, muss aussen nicht stehen.
          */}
          {note !== null && <p className="wk-note">{note}</p>}

          {/* 2026-10-22 — Dostęp się przedłuża sam; gdy to nie wychodzi albo termin jest blisko, mówimy to wprost. */}
          {renewError !== null && (
            <p className="wk-warn">
              {t('areas.page.renewError', { error: renewError })}
              {area.mayCertify ? ` ${t('areas.page.renewRetry')}` : ''}
            </p>
          )}
          {members !== null && ring !== null && members.some((m) => ring.has(m.roleId) && (() => { const u = memberUntil(m.expires); return u !== null && daysLeft(u) < WARN_BEFORE_DAYS; })()) && (
            <p className="wk-warn">
              {t('areas.page.expiresSoon')}
            </p>
          )}

          {area.mayCertify && ring !== null && graph !== null && members !== null && (
            <AddRole
              area={area}
              ring={ring}
              graph={graph}
              self={self}
              members={members}
              names={names}
              busy={busy}
              onAct={onAct}
            />
          )}
        </div>
      )}

      {/* -- Wer über ein Formular hereinkommt -------------------------- */}

      {area.personal !== true && tab === 'dostep' && (
        <div className="wk-panel">
          <h2 className="wk-h2 wk-area-h">{t('areas.page.seats')}</h2>
          {mine ? (
            <Segment
              now={area.seatLevel}
              options={SEAT_LEVELS.map((level) => ({
                value: level,
                label: level === 'own' ? t('areas.page.seatOwn')
                  : level === 'read' ? t('areas.page.seatRead')
                  : t('areas.page.seatWrite')
              }))}
              busy={busy}
              onPick={(level) => void onAct(t('areas.page.changingAccess'), () => setSeatLevel(area.areaId, level))}
            />
          ) : (
            <p className="wk-empty">{t('areas.page.leaderControls')}</p>
          )}

          <p className="wk-hint">{t('areas.page.seatHint')}</p>

          {/*
            HIER STANDEN DIE PLÄTZE — und das Ausstellen von Hand.

            Es war dieselbe Sache zweimal: wer ein Formular führt, sieht
            jede Einsendung mitsamt Namen, Antworten und Link an einer
            Stelle (`FormOffice`). Der Knopf hier erzeugte daneben einen
            Platz OHNE Einsendung — einen, den danach nur eine zweite Liste
            wiederfand.

            Was an dieser Stelle bleibt, ist die Einstellung darüber: WIE
            VIEL so jemand ausser seinem Eigenen sieht. Das ist eine
            Eigenschaft des Bereichs und gehört nirgendwo sonst hin.
          */}
        </div>
      )}

      {/* -- Nach aussen ------------------------------------------------ */}

      {area.personal !== true && tab === 'dostep' && (
        <div className="wk-panel">
          <h2 className="wk-h2 wk-area-h">{t('areas.page.public')}</h2>
          {mine ? (
            <Segment
              now={area.publicLevel}
              options={PUBLIC_LEVELS.map((level) => ({
                value: level,
                label: level === 'none' ? t('areas.page.publicNone')
                  : level === 'read' ? t('areas.page.publicRead')
                  : t('areas.page.publicWrite')
              }))}
              busy={busy || ring === null}
              onPick={(level) => { if (level !== 'none' && area.publicLevel === 'none' && ring !== null) setOpening(level); else void onAct(t('areas.page.changingPublic'), () => openTo(level)); }}
            />
          ) : (
            <p className="wk-empty">{t('areas.page.leaderControls')}</p>
          )}

          {mine && ring !== null && opening !== null && (
            <OpenArea key={opening} areaId={area.areaId} ring={ring} level={opening === 'look' || opening === 'none' ? null : opening} busy={busy} onCancel={() => setOpening(null)}
              onOpen={() => { const level = opening; if (level !== 'look') void onAct(t('areas.page.changingPublic'), () => openTo(level)); }} />
          )}
          {mine && ring !== null && opening === null && area.publicLevel !== 'none' && (
            <p><button type="button" className="wk-link-btn" onClick={() => setOpening('look')} data-open-look="">{t('visitorSees.open.look')}</button></p>
          )}

          {/*
            DER EINE SATZ, DER BLEIBEN MUSS. Hier standen vier Zeilen über
            Epochenschlüssel; darin ging unter, was wirklich zählt — und das
            steht jetzt allein da, und nur dann, wenn es etwas zu verlieren gibt.
          */}
          {area.publicLevel !== 'none' && (
            <p className="wk-warn">
              {t('areas.page.closeWarn')}
            </p>
          )}
          {/* 2026-10-22 (Schritt 8) — was „jawny" für die Bibliotheken und Bazy wiedzy des Bereichs heisst. */}
          <p className="wk-note">
            {area.publicLevel === 'none' ? t('areas.page.publicNoteWhen') : t('areas.page.publicNoteNow')}
          </p>
        </div>
      )}
    </>
  );
}

/**
 * ROZMOWY TEGO OBSZARU (0052) — dieselben Menschen, dieselben Schlüssel. Wer
 * hier hineinkommt, ist in der Rozmowa; wer dort hinzugefügt wird, steht hier.
 *
 * 0080 — zwei nebeneinander: die Rozmowa, in der alle schreiben, und der
 * Kanał, in dem die Schreibenden schreiben und die anderen lesen. Die mit
 * einzelnen Menschen aus Formularen stehen in „Rozmowy", nicht hier.
 */
function AreaChat({ area, ring, busy, onAct }: {
  area: AreaRow;
  ring: Ring | null;
  busy: boolean;
  onAct: (what: string, todo: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useT();
  const [chats, setChats] = useState<readonly ChatRow[] | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    /* Auch eine für mich gelöschte Rozmowa zu zweit: der Bereich hat sie trotzdem (sonst böte er „Rozmowa beginnen" an, und das scheitert). */
    void loadChats('service', true)
      .then((found) => { if (alive) setChats(found.chats.filter((c) => c.areaId === area.areaId)); })
      .catch(() => { if (alive) setChats([]); });
    return () => { alive = false; };
  }, [area.areaId]);

  if (chats === undefined) return <>…</>;

  /* Ein eigener Bereich einer Gruppe, eines Gesprächs zu zweit, der Notatki: er IST die Rozmowa. */
  const own = chats.find((c) => c.kind === 'group' || c.kind === 'direct' || c.kind === 'self');
  if (own !== undefined) return <a className="wk-crumb-link" href={viewPath('chat', own.chatId)}>{t('common.open')}</a>;

  const mayStart = ring !== null && (area.myLevel === 'write' || area.myLevel === 'admin');
  const one = (kind: 'area' | 'channel', label: string) => {
    const had = chats.find((c) => c.kind === kind);
    if (had !== undefined) return <a key={kind} className="wk-crumb-link" href={viewPath('chat', had.chatId)}>{label}</a>;
    if (!mayStart || ring === null) return null;
    return (
      <button key={kind} type="button" className="wk-link-btn" disabled={busy}
        onClick={() => void onAct(kind === 'channel' ? t('areas.page.creatingChannel') : t('areas.page.creatingChat'), async () => {
          const { members } = await loadMembers(area.areaId);
          /* Welche MEINER Rollen hier schreibt — sie legt die Rozmowa an. */
          const writer = members.find((m) => ring.has(m.roleId) && (m.capabilities.includes('write') || m.capabilities.includes('admin')));
          if (writer === undefined) throw new WorkspaceError(t('areas.page.noWriter'));
          const made = await startAreaChat(area.areaId, writer.roleId, kind === 'channel');
          window.location.hash = viewPath('chat', made);
        })}>
        {kind === 'channel' ? t('areas.page.startChannel') : t('areas.page.startChat')}
      </button>
    );
  };

  const shown = [one('area', t('areas.page.chatLink')), one('channel', t('areas.page.channelLink'))].filter((x) => x !== null);
  if (shown.length === 0) return <>—</>;
  return <>{shown.map((x, i) => <span key={i}>{i > 0 ? ' · ' : ''}{x}</span>)}</>;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="wk-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
