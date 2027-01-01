/**
 * 2026-11-24 (Eigentümer: „der Modus der Lehrerin: ihre Klassen, wer drin ist, der QR-Code, eine Teilwelt, die Stunden — und
 * wer seinen Link verliert, bekommt von ihr einen neuen") — DIE KONSOLE DER LEHRERIN. EINE Umsetzung für Nauka → „Klasy"
 * (`ClassesTab.tsx`) und für den Baustein „Nauczyciel — moje klasy" einer Seite (`pages/parts/classParts.tsx`).
 *
 * <code>
 *   die Klassen der Baza + „Nowa klasa" (2026-12-25: der Bauplan „Klasse" von People & Groups, dann `attachBase`) und
 *   „Użyj tej bazy w …" für Gruppen, die ich führe                  (eine Karte je Klasse, QR, Postępy, Plan, Jednostki)
 *   eine Klasse geöffnet: Reiter
 *     Uczniowie    jede Person mit Namen — Plätze (ohne Konto) und Konten, die beigetreten sind; ein Platz: „Pokaż link"
 *                  (wieder lesbar, 0046), „Nowy link" (der alte hört auf, die Fortschritte bleiben), „Usuń z klasy"
 *     Dołączanie   der QR-Code, wie viele drin sind, neuer Code, Beitreten schliessen
 *     Świat klasy  was die Klasse von der Welt sieht (die Teilwelt — `world` von aussen, `SubWorldEditor`)
 *     Lekcje       planen, Jednostki, laufende und angehaltene Stunden der Klasse
 *     Postępy      `OfficeProgress` des Bereichs der Klasse
 * </code>
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode } from '../../ui/QrCode';

import { loadAreas, myEpochKeys } from '../../areas/area';
import { loadAreaControllerState } from '../../areas/controllers';
import { areaKeys, loadAreaNames, openNames } from '../../chat/chat';
import { fmtDate, useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { loadLinks } from '../../links/linkAccess';
import { viewPath } from '../../routes';
import { openIntakePrivate } from '../../forms/intake';
import { loadSeats, mayManageLink, officeSeatKey, relinkSeat, revokeSeat, seatKeyMiss, type SeatRow } from '../../seats/seat';
import { CodeKind, OldCodes } from './ClassCode';
import { handLink, mayHandLink } from '../../seats/handLink';
import { openLink } from '../../seats/seatCheck';
import { pageLink } from '../../seats/seatKeep';
import { ask } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { MenuButton } from '../../ui/Menu';
import type { Card } from '../cardBasics';
import { loadSessions, SESSION_KIND_LABEL, type SessionRow } from '../live';
import { CLASS_SESSION_KINDS } from './classSessionModel';
import { useAsync, useCtx } from '../ui';
import { bareGuestName, classAim, classWorldEmpty, qrNextTab, type ClassOf } from './classModel';
import {
  attachBase, classDeletion, classJoinLink, classOpening, closeJoining, deleteClass, groupsToAttach, learnersOf, moveClassUnderBase, myClasses, renewJoinLink, studentsIn,
  type AttachStage, type GroupToAttach
} from './classes';
import { blockerLines } from '../../areas/areaDeletionText';
import { FollowBar } from '../follow/FollowBar';
import { startFollow, stopFollow, useFollowLive } from '../follow/followHost';
import { baseWorldViewOf, classOnly, setClassView } from './subWorld';
import { PersonName } from '../../people/PersonName';
import { refOfHolder } from '../../people/refs';
import './classes.css';

/* 2026-12-26 (COGITA-ORDER E) — „Beginnen" / „Weiter bei …" mit einem Tipp, und was früher geplant wurde (Pläne, Einheiten). */
const ClassStart = lazy(() => import('../lesson/prepare/ClassStart').then((m) => ({ default: m.ClassStart })));
const OfficeProgress = lazy(() => import('../Progress').then((m) => ({ default: m.OfficeProgress })));
const ClaimedNote = lazy(() => import('../../seats/ClaimedNote'));
const ShareDialog = lazy(() => import('../../links/Share').then((m) => ({ default: m.ShareDialog })));
/* 2026-12-25 (P5) — „Nowa grupa" von People & Groups, erst beim Klick geladen. */
const NewGroup = lazy(() => import('../../groups/NewGroup').then((m) => ({ default: m.NewGroup })));

/** Was die Konsole von aussen bekommt: der Reiter „Świat klasy" (die Teilwelt), wenn es ihn gibt. */
export interface ConsoleSlots {
  readonly world?: (klass: ClassOf) => ReactNode;
  /** 2026-11-24 — „Przegląd": alles zum Durchgehen (Folien, Fragen, Befunde, Uwagi, Polecenie für die KI), `explore/Explore.tsx`. */
  readonly explore?: (klass: ClassOf) => ReactNode;
}

/** Die ganze Adresse einer Seite mit dem Platz (zum Kopieren, für den QR-Code). */
const absolute = (hash: string): string => `${window.location.origin}${window.location.pathname}${hash}`;

/** 2026-12-06 — eine Klasse in einem Reiter öffnen (der nächste Schritt nach dem QR-Code, ein Weg von der Seite der Klasse). */
interface Aim { readonly areaId: string; readonly tab: Tab; readonly n: number }

export function TeacherConsole({ slots = {}, focus }: { slots?: ConsoleSlots; focus?: { readonly areaId: string; readonly tab: Tab } }) {
  const t = useT();
  const { lib, me, name } = useCtx();
  const [list, setList] = useState<readonly ClassOf[] | null>(null);
  const [opening, setOpening] = useState<'share' | 'public' | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const [shown, setShown] = useState<{ readonly klass: ClassOf; readonly url: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(focus?.areaId.toLowerCase() ?? null);
  const [aim, setAim] = useState<Aim | null>(focus === undefined ? null : { areaId: focus.areaId.toLowerCase(), tab: focus.tab, n: 0 });
  const base = { libraryId: lib.libraryId, areaId: lib.areaId, name };
  const hasWorld = slots.world !== undefined;
  const next = (klass: ClassOf, tab: Tab) => {
    setShown(null);
    setOpenId(klass.areaId);
    setAim({ areaId: klass.areaId.toLowerCase(), tab, n: Date.now() });
  };

  useEffect(() => {
    if (me === null) { setList([]); setOpening(null); return undefined; }
    let alive = true;
    void myClasses(true, lib.libraryId, tick > 0).then((found) => { if (alive) setList(found); }, () => { if (alive) setList([]); });
    void classOpening(me, base).then((o) => { if (alive) setOpening(o); }, () => { if (alive) setOpening(null); });
    return () => { alive = false; };
  }, [me, lib.libraryId, lib.areaId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me === null) return <p className="wk-lede">{t('cogitaClass.tab.needAccount')}</p>;

  return (
    <div className="cg cl-tab" data-class-tab="" data-class-console="">
      <p className="wk-lede">{t('cogitaClass.tab.lede')}</p>
      {opening === undefined ? null : opening === null
        ? <p className="wk-note">{t('cogitaClass.tab.cannot')}</p>
        : <NewClass onMade={(klass, url) => { setTick((n) => n + 1); setOpenId(klass.areaId); if (url !== null) setShown({ klass, url }); }} base={base} tick={tick} />}
      {list === null ? <Loading lines={2} />
        : list.length === 0 ? <p className="wk-empty">{t('cogitaClass.tab.empty')}</p>
        : (
          <ul className="cl-list">
            {list.map((klass) => (
              <ClassCard key={klass.areaId} klass={klass} open={openId?.toLowerCase() === klass.areaId.toLowerCase()} onOpen={(yes) => setOpenId(yes ? klass.areaId : null)}
                onShow={(url) => setShown({ klass, url })} onChanged={() => setTick((n) => n + 1)} slots={slots}
                aim={aim?.areaId === klass.areaId.toLowerCase() ? aim : null} />
            ))}
          </ul>
        )}
      {shown !== null && <ClassQr klass={shown.klass} url={shown.url} hasWorld={hasWorld} onClose={() => setShown(null)} onNext={(tab) => next(shown.klass, tab)} />}
    </div>
  );
}

/*
  2026-12-25 — Cogita-Auftrag, Paket 5 „EINE KLASSE IST EINE GRUPPE": Cogita legt keine Klasse mehr selbst an. „Nowa klasa" öffnet
  „Nowa grupa" von People & Groups mit dem Bauplan „Klasse" (unter dem Bereich der Baza, wenn ich dort führe); ist sie angelegt,
  hängt `attachBase` ihr die Baza an — ein Weg. Gruppen, die ich führe und die lernen können, bekommen die Baza mit EINEM Tipp.
  Der QR-Code kommt, wenn das Fenster der Gruppe zu ist (dort stehen noch die Links der Lehrkräfte und der Eltern).
*/
function NewClass({ base, onMade, tick }: { base: { libraryId: string; areaId: string; name: string }; onMade: (klass: ClassOf, url: string | null) => void; tick: number }) {
  const t = useT();
  const { me, who, lib, writes } = useCtx();
  const [groups, setGroups] = useState<readonly GroupToAttach[]>([]);
  /** Das Fenster „Nowa grupa": `undefined` zu; sonst unter welchem Bereich es beginnt. */
  const [making, setMaking] = useState<string | null | undefined>(undefined);
  const [stage, setStage] = useState<AttachStage | 'open' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /* Was angehängt ist, während das Fenster der Gruppe noch offen ist — gezeigt, wenn es zugeht. */
  const waiting = useRef<{ readonly klass: ClassOf; readonly url: string | null } | null>(null);
  const windowOpen = useRef(false);

  useEffect(() => {
    let alive = true;
    void groupsToAttach(lib.libraryId, tick > 0).then((found) => { if (alive) setGroups(found); }, () => { if (alive) setGroups([]); });
    return () => { alive = false; };
  }, [lib.libraryId, tick]);

  const done = (klass: ClassOf, url: string | null) => {
    setNote(url === null ? t('cogitaClass.tab.attachedNoCode', { name: klass.name }) : null);
    onMade(klass, url);
  };
  const attach = (areaId: string) => {
    if (me === null) return;
    setFailed(null);
    setNote(null);
    setStage('base');
    void attachBase(me, base, areaId, setStage).then(async (made) => {
      /*
        2026-11-25 (Eigentümer: „was ich nicht gewählt habe, gibt es für die Schüler nicht") — eine neue Klasse sieht zuerst NICHTS:
        ihr Widok ist „nur das Gewählte" ohne Wahl; die Lehrerin wählt unter „Świat klasy" auf der Karte.
      */
      if (writes) await setClassView(lib, made.klass, { tags: [], places: [], withBase: false, optIn: true, showPlaces: [], showSections: [] }, t('cogitaSubWorld.viewName', { name: made.klass.name }), baseWorldViewOf(lib)).catch(() => undefined);
      if (windowOpen.current) waiting.current = made;
      else done(made.klass, made.url);
    }, (err: unknown) => setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.err.failed'))).finally(() => setStage(null));
  };
  const open = () => {
    if (stage !== null) return;
    setStage('open');
    /* Unter dem Bereich der Baza, wenn ich ihn führe (dort steht, wer für die Daten geradesteht); sonst wählt die Lehrerin. */
    void loadAreas().then((r) => r.areas.find((a) => a.areaId.toLowerCase() === base.areaId.toLowerCase()), () => undefined).then((row) => {
      windowOpen.current = true;
      setMaking(row !== undefined && row.myLevel === 'admin' && row.personal !== true && (row.ownChat ?? null) === null ? row.areaId : null);
    }).finally(() => setStage((s) => (s === 'open' ? null : s)));
  };
  const close = () => {
    windowOpen.current = false;
    setMaking(undefined);
    const made = waiting.current;
    waiting.current = null;
    if (made !== null) done(made.klass, made.url);
  };

  const busy = stage !== null;
  return (
    <div className="cl-new" data-class-new="">
      <div className="cl-new-row">
        <button type="button" className="wk-btn" onClick={open} disabled={busy || who === null} data-class-create=""><Icon name="plus" />{t('cogitaClass.tab.newClass')}</button>
      </div>
      {groups.length > 0 && (
        <>
          <p className="wk-card-muted">{t('cogitaClass.tab.attachLede')}</p>
          <ul className="cl-new-groups">
            {groups.map((g) => (
              <li key={g.areaId}>
                <button type="button" className="wk-btn wk-btn-line" onClick={() => attach(g.areaId)} disabled={busy} data-class-attach={g.areaId}>{t('cogitaClass.tab.attach', { name: g.name })}</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {stage !== null && stage !== 'open' && <p className="cl-busy" role="status"><span className="cl-spin" aria-hidden="true" />{t(`cogitaClass.tab.attachStage.${stage}`)}</p>}
      {note !== null && <p className="wk-note" role="status">{note}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {making !== undefined && who !== null && (
        <Suspense fallback={null}>
          <NewGroup who={who} parentAreaId={making} preferred="class" onClose={close} onMade={attach} />
        </Suspense>
      )}
    </div>
  );
}

export type Tab = 'students' | 'join' | 'world' | 'explore' | 'lessons' | 'progress';
const TABS: readonly Tab[] = ['students', 'join', 'world', 'explore', 'lessons', 'progress'];

function ClassCard({ klass, open, onOpen, onShow, onChanged, slots, aim }: {
  klass: ClassOf; open: boolean; onOpen: (yes: boolean) => void; onShow: (url: string) => void; onChanged: () => void; slots: ConsoleSlots; aim: Aim | null;
}) {
  const t = useT();
  const { me, href, lib } = useCtx();
  const [count, setCount] = useState<number | null>(null);
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  /* 2026-12-23 — P0.5 (B6): der Code ist tot (abgelaufen oder zurückgenommen) — dann kein QR-Code, sondern „Nowy kod QR". */
  const [kind, setKind] = useState<'learning' | 'old' | null>(null);
  const [dead, setDead] = useState<{ readonly state: 'expired' | 'revoked' | 'used'; readonly until: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(aim?.tab ?? 'students');
  /* 2026-12-06 — der nächste Schritt nach dem QR-Code (oder ein Weg hierher): dieser Reiter, die Karte in den Blick. */
  const card = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (aim === null) return;
    setTab(aim.tab);
    card.current?.scrollIntoView({ block: 'start' });
  }, [aim]);
  /* Wie viele drin sind — alle 20 s neu (die Klasse tritt gerade bei). */
  const [again, setAgain] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setAgain((n) => n + 1), 20_000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    if (me === null) return undefined;
    let alive = true;
    void classJoinLink(me, klass).then(async (link) => {
      if (!alive) return;
      setUrl(link?.url ?? null);
      setKind(link !== null && link.state === 'active' ? link.kind : null);
      setDead(link === null || link.state === 'active' ? null : { state: link.state, until: link.row.expiresAt });
      const n = await studentsIn(klass, link?.row.redeemed.filter((r) => r.active).length ?? 0);
      if (alive) setCount(n);
    }, () => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [me, klass, again]);
  const act = (work: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(null);
    void work().then(onChanged, (err: unknown) => setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.err.failed'))).finally(() => setBusy(false));
  };
  /* 2026-12-30 — how long the new code works is asked in the one dialog for links. */
  const [renewing, setRenewing] = useState(false);
  const renew = () => setRenewing(true);
  const close = () => {
    void ask({ title: t('cogitaClass.card.closeAsk'), body: t('cogitaClass.card.closeSays'), confirm: t('cogitaClass.card.close'), danger: true }).then((yes) => { if (yes) act(() => closeJoining(klass)); });
  };
  /* 2026-12-06 — die Klasse löschen (Zugang weg, nicht mehr in der Liste). */
  const remove = () => {
    /*
      2026-12-06 — erst fragen, wie gelöscht würde: der Dienst löscht den Bereich der Klasse ganz (die Bestätigung nennt die
      Antworten der Schüler darin); ein älterer Dienst kennt das nicht (404) — dann nur auseinandernehmen, und das steht da.
      2026-12-23 — P0.5 (B16): ein Dienst, der den eigenen Fortschritt der Schüler mit Konto behält (Entscheidung 4), zählt ihn
      als `keptAnswers`; dann sagt die Frage das. Ohne die Zahl (ein älterer Dienst) bleibt der Satz, dass sie mitgehen.
    */
    setFailed(null);
    void classDeletion(klass).then((how) => {
      if (how.kind === 'delete' && !how.plan.mayDelete) { setFailed(blockerLines(t, how.plan).join(' ')); return; }
      const kept = how.kind === 'delete' ? how.plan.counts.keptAnswers : undefined;
      const body = how.kind !== 'delete' ? t('cogitaClass.card.deleteSaysOld', { count: count ?? 0 })
        : typeof kept === 'number' ? t('cogitaClass.card.deleteSaysKeeps', { count: count ?? 0, kept, answers: how.plan.counts.answers ?? 0 })
        : t('cogitaClass.card.deleteSays', { count: count ?? 0, answers: how.plan.counts.answers ?? 0 });
      void ask({ title: t('cogitaClass.card.deleteAsk', { name: klass.name }), body, confirm: t('cogitaClass.card.delete'), danger: true })
        .then((yes) => { if (yes) act(() => deleteClass(klass, lib.areaId, how)); });
    }, (err: unknown) => setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.err.failed')));
  };
  const { live: followLive } = useFollowLive();
  const tabs = TABS.filter((x) => (x !== 'world' || slots.world !== undefined) && (x !== 'explore' || slots.explore !== undefined));
  /*
    2026-11-24 (0129) — wer steht für die Daten der Klasse ein? Ohne Administrator danych (auch keinen geerbten) kann niemand beitreten:
    die Lehrerin sieht es hier, mit dem Weg zur Einstellung.
  */
  const [controller, setController] = useState<'yes' | 'none' | 'unknown'>('unknown');
  /* Hat der Bereich der Baza einen? Dann genügt es, die Klasse dorthin umzuhängen (alte Klassen einer öffentlichen Baza lagen aussen). */
  const [baseHas, setBaseHas] = useState(false);
  const [checked, setChecked] = useState(0);
  useEffect(() => {
    let alive = true;
    void loadAreaControllerState(klass.areaId).then((s) => { if (alive) setController(s.controller === null ? 'none' : 'yes'); }, () => undefined);
    void loadAreaControllerState(lib.areaId).then((s) => { if (alive) setBaseHas(s.controller !== null); }, () => undefined);
    return () => { alive = false; };
  }, [klass.areaId, lib.areaId, again, checked]);
  const moveUnder = () => act(async () => { await moveClassUnderBase(klass, lib.areaId); setChecked((n) => n + 1); });
  return (
    <li className={`cl-card${open ? ' is-open' : ''}`} ref={card} data-class-card={klass.areaId}>
      <div className="cl-card-head">
        <span className="cl-card-ic" aria-hidden="true"><Icon name="users" /></span>
        <span className="cl-card-text">
          <strong>{klass.name}</strong>
          <span>{count === null ? t('cogitaClass.card.counting') : t('cogitaClass.card.students', { count })}{klass.joinInvitationId === null ? ` · ${t('cogitaClass.card.closed')}` : dead !== null ? ` · ${t(`cogitaClass.card.deadTag.${dead.state}`)}` : ''}</span>
        </span>
        <MenuButton label={t('cogitaClass.card.more')} items={[
          { label: t('cogitaClass.card.renew'), icon: 'refresh', onSelect: renew },
          klass.joinInvitationId !== null && dead === null && { label: t('cogitaClass.card.close'), icon: 'lock', onSelect: close },
          { label: t('cogitaClass.card.asStudent'), icon: 'eye', onSelect: () => { window.location.hash = `/${classAim(klass.areaId, lib.libraryId)}`; } },
          { label: t('cogitaClass.card.area'), icon: 'area', onSelect: () => { window.location.hash = viewPath('areas', klass.areaId).slice(1); } },
          { label: t('cogitaClass.card.delete'), icon: 'trash', onSelect: remove, danger: true }
        ]} />
      </div>
      {controller === 'none' && (
        <div className="wk-warn cl-nocontroller" role="alert" data-class-no-controller={klass.areaId}>
          <p>{baseHas ? t('cogitaClass.console.noControllerMove') : t('cogitaClass.console.noController')}</p>
          <div className="wk-actions">
            {baseHas && <button type="button" className="wk-btn" disabled={busy} onClick={moveUnder} data-class-move-under="">{t('cogitaClass.console.moveUnder')}</button>}
            <a className="wk-btn wk-btn-line" href={viewPath('areas', klass.areaId, 'ustawienia')} data-class-set-controller="">{t('cogitaClass.console.setController')}</a>
          </div>
        </div>
      )}
      {followLive?.areaId === klass.areaId && <FollowBar me={me} />}
      <div className="wk-actions">
        <button type="button" className={open ? 'wk-btn' : 'wk-btn wk-btn-line'} aria-expanded={open} onClick={() => onOpen(!open)} data-class-manage={klass.areaId}>
          <Icon name="settings" />{open ? t('cogitaClass.console.hide') : t('cogitaClass.console.manage')}
        </button>
        {klass.joinInvitationId !== null && dead === null && (
          <button type="button" className="wk-btn wk-btn-line" disabled={url === undefined || url === null || busy} onClick={() => { if (url) onShow(url); }} data-class-qr={klass.areaId}>
            <Icon name="grid" />{t('cogitaClass.card.showQr')}
          </button>
        )}
        {klass.joinInvitationId !== null && dead !== null && (
          <button type="button" className="wk-btn" disabled={busy} onClick={renew} data-class-qr-renew={klass.areaId}><Icon name="refresh" />{t('cogitaClass.card.renew')}</button>
        )}
        {klass.joinInvitationId === null && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={renew}>{t('cogitaClass.card.open')}</button>}
        {/* 2026-11-24 (Tryb prowadzony) — die Klasse sieht, was ich zeige, bis ich es beende (der QR-Code hier wird nicht gezeigt). */}
        {me !== null && (followLive?.areaId === klass.areaId
          ? <button type="button" className="wk-btn" onClick={() => { void stopFollow(); }} data-follow-console-stop={klass.areaId}><Icon name="pause" />{t('cogitaFollow.console.stop')}</button>
          : <button type="button" className="wk-btn wk-btn-line" disabled={busy} title={t('cogitaFollow.console.startSays')} onClick={() => act(() => startFollow(lib, me, { areaId: klass.areaId, name: klass.name }))} data-follow-console-start={klass.areaId}><Icon name="eye" />{t('cogitaFollow.console.start')}</button>)}
        <a className="wk-btn wk-btn-line" href={href('postepy', klass.areaId)} data-class-progress={klass.areaId}><Icon name="list" />{t('cogitaClass.card.progress')}</a>
      </div>
      <OldCodes me={me} klass={klass} kind={kind} onReplaced={(made) => { onChanged(); if (made !== null) onShow(made); }} />
      <Suspense fallback={null}><ClassStart klass={klass} /></Suspense>
      {dead !== null && klass.joinInvitationId !== null && <DeadCode dead={dead} />}
      {url === null && dead === null && klass.joinInvitationId !== null && <p className="cl-note">{t('cogitaClass.card.notYours')}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
      {renewing && me !== null && (
        <Suspense fallback={null}>
          <ShareDialog target={{ title: klass.name, aim: null, areaIds: [klass.areaId] }} only={['group']} make={(terms) => renewJoinLink(me, klass, terms)}
            note={klass.joinInvitationId !== null && dead === null ? t('cogitaClass.card.renewSays') : undefined} onClose={() => setRenewing(false)}
            onMade={(made) => { setRenewing(false); setDead(null); onChanged(); onShow(made.url); }} />
        </Suspense>
      )}
      {open && (
        <div className="cl-console" data-class-console-of={klass.areaId}>
          <div className="cl-tabs" role="tablist" aria-label={klass.name}>
            {tabs.map((x) => (
              <button key={x} type="button" role="tab" aria-selected={tab === x} className={`cl-tabbtn${tab === x ? ' is-on' : ''}`} onClick={() => setTab(x)} data-class-console-tab={x}>
                {t(`cogitaClass.console.tab.${x}`)}
              </button>
            ))}
          </div>
          <div className="cl-tabbody" role="tabpanel" data-class-console-panel={tab}>
            {tab === 'students' && <ClassStudents klass={klass} onChanged={onChanged} />}
            {tab === 'join' && <ClassJoin klass={klass} url={url} dead={dead} kind={kind} count={count} busy={busy} onShow={onShow} onRenew={renew} onClose={close} />}
            {tab === 'world' && slots.world?.(klass)}
            {tab === 'explore' && slots.explore?.(klass)}
            {tab === 'lessons' && <ClassLessons klass={klass} />}
            {tab === 'progress' && <ClassProgress klass={klass} />}
          </div>
        </div>
      )}
      {!open && <p className="cl-note">{t('cogitaClass.card.lessonHint')}</p>}
    </li>
  );
}

/* -- Uczniowie ------------------------------------------------------------------------------------------------------- */

interface Student {
  readonly key: string;
  readonly kind: 'seat' | 'account';
  readonly name: string;
  readonly joined: string;
  readonly seat?: SeatRow;
}

/** Die Personen der Klasse: Plätze (ohne Konto) und Konten, die einen ihrer Codes eingelöst haben — mit Namen, wo lesbar. */
export function useStudents(klass: ClassOf, tick: number): { readonly list: readonly Student[] | null; readonly failed: string | null; /** 0171 — the links belong to the students. */ readonly theirs: boolean } {
  const t = useT();
  const { me, lib } = useCtx();
  const [list, setList] = useState<readonly Student[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [theirs, setTheirs] = useState(false);
  useEffect(() => {
    if (me === null) return undefined;
    let alive = true;
    void (async () => {
      try {
        const got = await loadSeats(klass.areaId), seats = got.seats.filter((s) => s.revokedAt === null);
        /*
          Konten: wer einen Code dieser Klasse eingelöst hat (auch einen älteren, erneuerten) und ihn noch hält — 2026-12-25
          (Paket 5) auch über einen anderen Link, der die lernende Rolle gibt (etwa einen der Gruppe ohne Ziel).
        */
        const aim = classAim(klass.areaId, lib.libraryId);
        const learns = (await learnersOf(klass).catch(() => klass.studentsRoleId))?.toLowerCase() ?? null;
        const redeemed = new Map<string, string>();
        for (const row of (await loadLinks().catch(() => ({ invites: [] }))).invites) {
          if ((row.aim ?? '').toLowerCase() !== aim && (learns === null || !row.roles.some((r) => r.toLowerCase() === learns))) continue;
          for (const r of row.redeemed) if (r.active && (!redeemed.has(r.roleId) || r.at < redeemed.get(r.roleId)!)) redeemed.set(r.roleId, r.at);
        }
        const names = new Map<string, string>();
        try { for (const [role, n] of await openNames(await areaKeys(me.ring, klass.areaId), klass.areaId, (await loadAreaNames(klass.areaId)).names)) names.set(role.toLowerCase(), n); } catch { /* ohne Namen */ }
        const out: Student[] = [
          /* 2026-12-23 — P0.5 (B14): ein alter Name trägt die Klasse in Klammern — die Liste IST die Klasse, gezeigt wird nur der Name. */
          ...seats.map((s): Student => ({ key: `s:${s.seatId}`, kind: 'seat', name: s.recipientName == null ? t('cogitaClass.roster.unnamed') : bareGuestName(s.recipientName), joined: s.createdAt, seat: s })),
          ...[...redeemed].map(([roleId, at]): Student => ({ key: `r:${roleId}`, kind: 'account', name: names.get(roleId.toLowerCase()) ?? t('cogitaClass.roster.account', { id: roleId.slice(-4) }), joined: at }))
        ].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
        if (alive) { setTheirs(got.links); setList(out); setFailed(null); }
      } catch (err) {
        if (alive) { setList([]); setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.err.failed')); }
      }
    })();
    return () => { alive = false; };
  }, [me, klass.areaId, lib.libraryId, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { list, failed, theirs };
}

function ClassStudents({ klass, onChanged }: { klass: ClassOf; onChanged: () => void }) {
  const t = useT();
  const { me, lib } = useCtx();
  const [tick, setTick] = useState(0);
  /* Wer gerade beitritt, erscheint ohne Neuladen (die Lehrerin zeigt den QR-Code, die Klasse tritt bei). */
  useEffect(() => { const timer = window.setInterval(() => setTick((n) => n + 1), 20_000); return () => window.clearInterval(timer); }, []);
  const { list, failed, theirs } = useStudents(klass, tick);
  const [shown, setShown] = useState<{ readonly key: string; readonly url: string; readonly fresh: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const aim = classAim(klass.areaId, lib.libraryId);

  /*
   * Der Platzschlüssel. 2026-12-23 (Phase 0, P0.3): zuerst über die Annahme der Klasse — die eigene Hülle oder die
   * zweite für die führende Rolle (`openIntakePrivate`), so öffnen auch Mitlehrende —, sonst mit dem Schlüssel des
   * Bereichs, den der Dienst nur noch dem gibt, der die Klasse führt.
   */
  const intake = useRef<{ readonly areaId: string; readonly key: Promise<Uint8Array | null> } | null>(null);
  const seatKey = useCallback(async (row: SeatRow): Promise<Uint8Array> => {
    if (me === null) throw new WorkspaceError(t('cogitaClass.roster.noKey'));
    if (intake.current?.areaId !== klass.areaId) intake.current = { areaId: klass.areaId, key: openIntakePrivate(klass.areaId, me.ring).catch(() => null) };
    const intakeKey = await intake.current.key;
    const epochs = await myEpochKeys(me.ring, klass.areaId).catch(() => new Map<number, Uint8Array>());
    const areaKey = epochs.get(row.epoch) ?? [...epochs.values()].pop() ?? null;
    const key = await officeSeatKey(row, areaKey, intakeKey);
    if (key === null) throw new WorkspaceError(seatKeyMiss(row) === 'onlyAdmin' ? t('forms.links.onlyAdmin') : t('cogitaClass.roster.noKey'));
    return key;
  }, [me, klass.areaId, t]);

  const run = (who: string, work: () => Promise<void>) => {
    setBusy(who);
    setProblem(null);
    void work().catch((err: unknown) => setProblem(err instanceof WorkspaceError ? err.message : t('cogitaClass.err.failed'))).finally(() => setBusy(null));
  };
  const reveal = (s: Student) => run(s.key, async () => {
    const row = s.seat!;
    if (row.linkSealed === null) throw new WorkspaceError(t('cogitaClass.roster.noOldLink'));
    const link = await openLink(row.seatId, await seatKey(row), row.linkSealed);
    if (link === null) throw new WorkspaceError(t('cogitaClass.roster.noOldLink'));
    setShown({ key: s.key, url: absolute(pageLink(aim, link.token, link.key)), fresh: false });
  });
  const relink = (s: Student) => {
    void ask({ title: t('cogitaClass.roster.relinkAsk', { name: s.name }), body: t(theirs ? 'cogitaClass.roster.relinkTheirs' : 'cogitaClass.roster.relinkSays'), confirm: t('cogitaClass.roster.relink') }).then((yes) => {
      if (!yes) return;
      run(s.key, async () => {
        const row = s.seat!;
        const link = theirs ? await handLink(row, await seatKey(row)) : await relinkSeat(row.seatId, await seatKey(row));
        setShown({ key: s.key, url: absolute(pageLink(aim, link.token, link.key)), fresh: true });
        setTick((n) => n + 1);
      });
    });
  };
  const remove = (s: Student) => {
    void ask({ title: t('cogitaClass.roster.removeAsk', { name: s.name }), body: t('cogitaClass.roster.removeSays'), confirm: t('cogitaClass.roster.remove'), danger: true }).then((yes) => {
      if (!yes) return;
      run(s.key, async () => {
        await revokeSeat(s.seat!.seatId);
        if (shown?.key === s.key) setShown(null);
        setTick((n) => n + 1);
        onChanged();
      });
    });
  };

  if (list === null) return <Loading lines={3} label={t('cogitaClass.roster.loading')} />;
  return (
    <div className="cl-students" data-class-students={list.length}>
      <p className="cl-note">{t(theirs ? 'cogitaClass.roster.ledeTheirs' : 'cogitaClass.roster.lede')}</p>
      {failed !== null && <p className="wk-error">{failed}</p>}
      {list.length === 0 ? <p className="wk-empty">{t('cogitaClass.roster.none')}</p> : (
        <ul className="cl-people">
          {list.map((s) => (
            <li key={s.key} className="cl-person" data-class-student={s.kind === 'seat' ? s.seat!.seatId : s.key.slice(2)} data-class-student-kind={s.kind} data-class-student-name={s.name}>
              <div className="cl-person-head">
                <span className="cl-person-ic" aria-hidden="true"><Icon name={s.kind === 'seat' ? 'link' : 'user'} /></span>
                <span className="cl-person-text">
                  <strong><PersonName refs={refOfHolder(s.key)} hint={{ name: s.name, areaId: klass.areaId }}>{s.name}</PersonName></strong>
                  <span>{s.kind === 'seat' && s.seat!.personHolds !== true ? t('cogitaClass.roster.kindSeat') : t('cogitaClass.roster.kindAccount')} · {t('cogitaClass.roster.joined', { date: fmtDate(new Date(s.joined), { dateStyle: 'medium' }, t.lang) })}</span>
                </span>
              </div>
              {s.kind === 'seat' && (
                <div className="wk-actions">
                  {/* 0171 — a student's link is read by nobody else. */}
                  {!theirs && <button type="button" className="wk-btn wk-btn-line" disabled={busy !== null} onClick={() => reveal(s)} data-class-student-link={s.seat!.seatId}><Icon name="eye" />{t('cogitaClass.roster.show')}</button>}
                  {/* 2026-12-23 (§14.3 A3): einen Link erneuern oder beenden darf nur, wer die Klasse führt. */}
                  {mayManageLink(s.seat!) && mayHandLink(s.seat!) && <button type="button" className="wk-btn wk-btn-line" disabled={busy !== null} onClick={() => relink(s)} data-class-student-relink={s.seat!.seatId}><Icon name="refresh" />{t('cogitaClass.roster.relink')}</button>}
                  {mayManageLink(s.seat!) && <button type="button" className="wk-btn wk-btn-line" disabled={busy !== null} onClick={() => remove(s)} data-class-student-remove={s.seat!.seatId}><Icon name="trash" />{t('cogitaClass.roster.remove')}</button>}
                </div>
              )}
              {theirs && s.kind === 'seat' && s.seat!.personHolds === true && s.seat!.claimedAt == null && <p className="cl-note" data-class-student-held="">{t('cogitaClass.roster.held')} {t('seats.noWay.lead')}</p>}
              {theirs && s.kind === 'seat' && s.seat!.claimedAt != null && <Suspense fallback={null}><ClaimedNote row={s.seat!} seatKey={() => seatKey(s.seat!)} /></Suspense>}
              {theirs && s.kind === 'seat' && s.seat!.handedAt != null && shown?.key !== s.key && (
                <p className="cl-note" data-class-student-waits="">{t('cogitaClass.roster.waits', { date: fmtDate(new Date(s.seat!.handedAt), { dateStyle: 'medium' }, t.lang) })}</p>
              )}
              {s.kind === 'account' && <p className="cl-note">{t('cogitaClass.roster.accountSays')}</p>}
              {shown?.key === s.key && <PersonalLink url={shown.url} fresh={shown.fresh} once={theirs} name={s.name} onClose={() => setShown(null)} />}
            </li>
          ))}
        </ul>
      )}
      {problem !== null && <p className="wk-error" role="alert">{problem}</p>}
    </div>
  );
}

/** Der Link einer Person — zum Kopieren und als QR-Code (sie scannt ihn auf einem neuen Gerät). */
function PersonalLink({ url, fresh, once, name, onClose }: { url: string; fresh: boolean; /** 0171 — for its first opening only. */ once: boolean; name: string; onClose: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="cl-own-link" data-class-student-url={url} data-class-student-fresh={fresh ? '1' : '0'}>
      <p className="cl-note">{fresh ? t(once ? 'cogitaClass.roster.onceSays' : 'cogitaClass.roster.freshSays', { name }) : t('cogitaClass.roster.showSays', { name })}</p>
      <div className="cl-own-qr"><QrCode value={url} size={200} marginSize={2} /></div>
      <div className="wk-actions">
        <button type="button" className="wk-btn" onClick={() => { void navigator.clipboard?.writeText(url).then(() => setCopied(true), () => undefined); }}><Icon name="copy" />{copied ? t('common.copied') : t('cogitaClass.roster.copy')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('common.close')}</button>
      </div>
    </div>
  );
}

/* -- Dołączanie, Lekcje, Postępy -------------------------------------------------------------------------------------- */

/** 2026-12-23 — P0.5 (B6): der Code dieser Klasse gilt nicht mehr — seit wann, und dass, wer drin ist, bleibt. */
function DeadCode({ dead }: { dead: { readonly state: 'expired' | 'revoked' | 'used'; readonly until: string } }) {
  const t = useT();
  return (
    <p className="wk-warn" role="status" data-class-code-dead={dead.state}>
      {dead.state === 'expired'
        ? t('cogitaClass.card.codeExpired', { date: fmtDate(new Date(dead.until), { dateStyle: 'medium' }, t.lang) })
        : t('cogitaClass.card.codeRevoked')}
    </p>
  );
}

function ClassJoin({ klass, url, dead, kind, count, busy, onShow, onRenew, onClose }: {
  klass: ClassOf; url: string | null | undefined; dead: { readonly state: 'expired' | 'revoked' | 'used'; readonly until: string } | null; kind: 'learning' | 'old' | null;
  count: number | null; busy: boolean; onShow: (url: string) => void; onRenew: () => void; onClose: () => void;
}) {
  const t = useT();
  return (
    <div className="cl-join" data-class-join-tab="">
      {dead !== null && klass.joinInvitationId !== null ? <DeadCode dead={dead} />
        : <p className="cl-note">{klass.joinInvitationId === null ? t('cogitaClass.console.joinClosed') : t('cogitaClass.console.joinOpen', { count: count ?? 0 })}</p>}
      {url !== null && url !== undefined && <div className="cl-own-qr"><QrCode value={url} size={180} marginSize={2} /></div>}
      {kind === 'learning' && <CodeKind kind={kind} />}
      <div className="wk-actions">
        {url !== null && url !== undefined && <button type="button" className="wk-btn" onClick={() => onShow(url)}><Icon name="fit" />{t('cogitaClass.card.showQr')}</button>}
        <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={onRenew}><Icon name="refresh" />{klass.joinInvitationId === null ? t('cogitaClass.card.open') : t('cogitaClass.card.renew')}</button>
        {klass.joinInvitationId !== null && dead === null && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={onClose}><Icon name="lock" />{t('cogitaClass.card.close')}</button>}
      </div>
    </div>
  );
}

function ClassLessons({ klass }: { klass: ClassOf }) {
  const t = useT();
  const { href, lib } = useCtx();
  /* 2026-12-06 — dazu die Sitzungen für die Klasse (live, async, story, Spiel, Zawody: `classSessionModel.ts`), ausser geschlossenen. */
  const sessions = useAsync(() => loadSessions(klass.areaId, lib.libraryId).then((r) => r.sessions.filter((s) => (s.kind === 'lesson' && s.joinCode !== null) || s.kind === 'task' || (CLASS_SESSION_KINDS.includes(s.kind) && s.state !== 'closed')), () => [] as readonly SessionRow[]), [klass.areaId, lib.libraryId]);
  return (
    <div className="cl-lessons" data-class-lessons="">
      <div className="wk-actions">
        {/* 2026-12-26 — beginnen, vorbereiten, die alten Pläne: oben auf der Karte der Klasse (`ClassStart`). */}
        <a className="wk-btn" href={href('lekcje')} data-class-lessons-page=""><Icon name="flow" />{t('cogitaLessons.card.prepare')}</a>
        {/* 2026-12-06 — eine Sitzung für die Klasse: das Formular der Sitzungen, die Klasse gewählt; ihre Schüler sind ohne Code dabei. */}
        <a className="wk-btn wk-btn-line" href={href('sesje', 'klasa', klass.areaId)} data-class-new-session={klass.areaId}><Icon name="plus" />{t('cogitaClass.session.newForClass')}</a>
      </div>
      {sessions == null ? <Loading lines={2} /> : sessions.length === 0 ? <p className="wk-empty">{t('cogitaClass.console.noLessons')}</p> : (
        <ul className="cl-people">
          {sessions.map((s) => (
            <li key={s.sessionId} className="cl-person" data-class-session={s.sessionId}>
              <a className="wk-link" href={s.kind === 'contest' ? href('zawody', s.sessionId) : href('sesje', s.sessionId)}>{CLASS_SESSION_KINDS.includes(s.kind)
                ? t('cogitaClass.session.listItem', { kind: SESSION_KIND_LABEL[s.kind], date: fmtDate(new Date(s.createdAt), { dateStyle: 'medium', timeStyle: 'short' }, t.lang) })
                : t(`cogitaClass.console.session.${s.kind === 'task' ? 'task' : 'lesson'}`, { date: fmtDate(new Date(s.createdAt), { dateStyle: 'medium' }, t.lang) })}</a>
              <span className="cl-note"> · {t(`cogitaClass.console.state.${s.state}`)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ClassProgress({ klass }: { klass: ClassOf }) {
  const t = useT();
  const { lib } = useCtx();
  const cards = useAsync(() => lib.cards().then((r) => r.cards as readonly Card[]), [lib, lib.revision]);
  return <Suspense fallback={<Loading />}><OfficeProgress cards={cards ?? null} area={klass.areaId} />{cards === undefined && <p className="cl-note">{t('cogitaClass.roster.loading')}</p>}</Suspense>;
}

/** So viele Namen stehen auf dem QR-Bildschirm, der Rest als „+N". */
const QR_NAMES = 40;

/**
 * DER QR-CODE FÜR DIE KLASSE — gross, zum Zeigen am Beamer: der Name, der Code, ein Satz, was zu tun ist, und wie viele schon
 * drin sind (alle paar Sekunden neu gezählt). Esc schliesst.
 *
 * 2026-12-06 (Eigentümer: „nach dem Anlegen einer Klasse passiert nichts — der QR-Code, und am Ende nichts") — daneben WER schon
 * drin ist (die Namen, die neuesten zuerst, alle 5 s) und DER NÄCHSTE SCHRITT: eine neue Klasse sieht zuerst nichts von der Welt,
 * also erst „Wybierz, czego uczy się klasa" (der Reiter „Świat klasy" der Karte), sonst „Gotowe" zu den Schülern.
 */
function ClassQr({ klass, url, hasWorld, onClose, onNext }: { klass: ClassOf; url: string; hasWorld: boolean; onClose: () => void; onNext: (tab: Tab) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const [tick, setTick] = useState(0);
  const { list } = useStudents(klass, tick);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  /* `onClose` kommt als frischer Pfeil bei jedem Bild der Konsole — er soll weder den Takt noch den Fokus neu setzen. */
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 5000);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', key);
    box.current?.focus();
    return () => { window.clearInterval(timer); window.removeEventListener('keydown', key); };
  }, []);
  const host = window.location.host;
  const count = list === null ? null : list.length;
  const newest = list === null ? [] : [...list].sort((a, b) => b.joined.localeCompare(a.joined));
  const more = Math.max(0, newest.length - QR_NAMES);
  const worldEmpty = classWorldEmpty(classOnly(lib, klass.areaId));
  const next = qrNextTab(worldEmpty, hasWorld);
  return (
    <div className="cl-qr-screen" role="dialog" aria-modal="true" aria-label={t('cogitaClass.qr.label', { name: klass.name })} ref={box} tabIndex={-1} data-class-qr-screen="" data-class-url={url}>
      <div className="cl-qr-top">
        <button type="button" className="wk-btn wk-btn-line" onClick={() => { void document.documentElement.requestFullscreen?.().catch(() => undefined); }}><Icon name="fit" />{t('cogitaClass.qr.fullscreen')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onClose} data-class-qr-close=""><Icon name="x" />{t('common.close')}</button>
      </div>
      <div className="cl-qr-body">
        <div className="cl-qr-main">
          <h2 className="cl-qr-name">{klass.name}</h2>
          <p className="cl-qr-say">{t('cogitaClass.qr.scan')}</p>
          <div className="cl-qr-code"><QRCodeSVG value={url} size={512} marginSize={2} data-class-qr-code="" /></div>
          <div className="cl-qr-foot">
            <span>{t('cogitaClass.qr.orOpen', { host })}</span>
            <button type="button" className="wk-link-btn" onClick={() => { void navigator.clipboard?.writeText(url).then(() => setCopied(true), () => undefined); }}>{copied ? t('common.copied') : t('cogitaClass.qr.copy')}</button>
          </div>
        </div>
        <aside className="cl-qr-side" aria-label={t('cogitaClass.qr.who')}>
          <p className="cl-qr-count" role="status" data-class-count={count ?? ''}>{count === null ? t('cogitaClass.card.counting') : t('cogitaClass.qr.joined', { count })}</p>
          {count === 0 && <p className="cl-qr-none">{t('cogitaClass.qr.nobody')}</p>}
          {count !== null && count > 0 && (
            <ul className="cl-qr-who" data-class-qr-who={count}>
              {newest.slice(0, QR_NAMES).map((s) => <li key={s.key} data-class-qr-name={s.name}>{s.name}</li>)}
              {more > 0 && <li className="cl-qr-more">{t('cogitaClass.qr.more', { count: more })}</li>}
            </ul>
          )}
          {worldEmpty && <p className="cl-qr-hint" data-class-qr-world-empty="">{t('cogitaClass.qr.worldEmpty')}</p>}
          <div className="cl-qr-next">
            <button type="button" className="wk-btn" onClick={() => onNext(next)} data-class-qr-next={next}>
              <Icon name={next === 'world' ? 'map' : 'check'} />{next === 'world' ? t('cogitaClass.qr.nextWorld') : t('cogitaClass.qr.nextDone')}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
