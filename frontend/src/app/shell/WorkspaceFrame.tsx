/**
 * DER RAHMEN DES ARBEITSPLATZES — links die Seitenleiste (am Telefon unten die
 * Leiste), oben eine schmale Kopfleiste mit Suche und Glocke, über dem Inhalt
 * der Weg (ab der zweiten Stufe). Siehe `Frame.tsx` für die beiden leichten
 * Rahmen.
 *
 * 2026-10-17 — eine eigene Datei, damit eine öffentliche Seite ihn nicht
 * mitlädt: er kommt mit dem Arbeitsplatz (`WorkspaceShell`, `lazy`).
 */

import { useT } from '../core/i18n';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';

import { Crumbs } from './Crumbs';
import { leadsNoPage } from '../workspace/desk';
import { HeaderSlotContext } from '../ui/headerSlot';
import { HeldLinkBar } from '../links/HeldLinkBar';
import { current as notifyNow, subscribe as notifySubscribe } from '../notify/notify';
import { NotifyBell } from '../notify/NotifyBell';
import { NowPlayingBar } from '../chat/NowPlayingBar';
import { PhoneBar } from './PhoneBar';
import { StudiumItems } from './StudiumItems';
import { UpdateBar } from './UpdateBar';
import { useUpdateSearch } from './updateSearch';
import { isPart, partPath, tilesPath, viewPath, type Spot, type View } from '../routes';
import { HeldBar } from '../importPage/HeldBar';
import { IMPORT_ADDRESS } from '../importPage/held';
import { useOrbisOn } from '../orbis/flag';
import { SEARCH_EVENT, SearchPalette } from './SearchPalette';
import type { Who } from '../core/session';
import { UiHosts } from '../ui/dialogs';
import { PersonSheetHost } from '../people/PersonSheetHost';
import { Icon, type IconName } from '../ui/icons';
import { MenuButton } from '../ui/Menu';
import { DESK_EVENT, deskNow, useKept } from '../workspace/viewData';
import { useWorkspaceAhead } from '../workspace/workspaceAhead';
import { ViewGuard } from './ViewGuard';
import { phoneHere, usePhoneShown } from '../phone/here';
import { parishName, useHas } from './navHas';

/* -- Die Orte ----------------------------------------------------------------------------- */

export type Place = View | 'home';

export interface NavEntry {
  readonly place: Place;
  readonly label: string;
  readonly icon: IconName;
  readonly href: string;
  readonly count?: number;
}

/**
 * 2026-12-25 (Paket 6, COMMON-GOAL §4.6 mit den Korrekturen von People & Groups) — FÜNF BLÖCKE: Heute, Menschen, der
 * Block der Pfarrei (nur, was jemand hat, und nach ihm benannt), Meine Arbeit, Einstellungen. „Grupy" ersetzt Obszary,
 * Wspólnoty und Role; deren Adressen öffnen weiter ihre Ansichten, und im Menü leuchtet dann „Grupy". Lampy und
 * Sprawy stehen bei Heute, das Konto unten am Konto.
 */
export interface Nav {
  /** Heute: Start, Kalender, Gespräche — und am Telefon SMS und Lampy; Sprawy, wenn etwas wartet. */
  readonly main: readonly NavEntry[];
  /** Menschen: Osoby, Grupy — am Telefon auch Kontakte. */
  readonly people: readonly NavEntry[];
  /** Messen, Reservierungen, Kartoteka, Formulare, Seiten — nur, was dieses Konto hat (`navHas.ts`). */
  readonly parish: readonly NavEntry[];
  /** Der Name dieses Blocks, aus dem, was darin steht — `null`: ohne Überschrift. */
  readonly parishName: string | null;
  /** The parts of Cogita, under its name: Bibliotheca, Lexicon (with the earlier worlds), Orbis, Scriptorium, Cantorium. */
  readonly knowledge: readonly NavEntry[];
  /** Für die, die bauen: alle Bausteine, Adressen. */
  readonly settings: readonly NavEntry[];
}

const entry = (place: Place, label: string, icon: IconName, count?: number): NavEntry => ({
  place, label, icon, count: count !== undefined && count > 0 ? count : undefined,
  href: place === 'home' ? tilesPath() : partPath(place)
});

/**
 * Was im Menü steht — und für wen.
 *
 * 0106: wer KEINE Seite führt (ein Animator, ein Kandydat mit Konto), arbeitet
 * auf Seiten, die jemand anderes vorbereitet hat; Formulare, Seiten und Werkzeuge
 * zum Bauen hätte er nur als leere Orte. Er sieht, was er braucht.
 */
export function useNav(): Nav {
  const t = useT();
  const { digest } = useSyncExternalStore(notifySubscribe, notifyNow);
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    const again = () => setStamp((n) => n + 1);
    window.addEventListener(DESK_EVENT, again);
    return () => window.removeEventListener(DESK_EVENT, again);
  }, []);
  const desk = useKept(deskNow, [stamp]);
  const basic = desk !== undefined && desk !== null && leadsNoPage(desk);

  const orbisShown = useOrbisOn();
  const lexicon = [entry('knowledge', t('app.view.knowledge'), 'branch'), entry('learn', t('app.view.learnEarlier'), 'cap')];
  const orbis = orbisShown ? [entry('orbis', t('app.view.orbis'), 'map')] : [];

  const chats = digest?.chats.unread ?? 0;
  const fresh = digest?.registrations.count ?? 0;
  const bookings = digest?.bookings?.count ?? 0;

  /* 0129–0131 — Sprawy: nur, wenn etwas wartet (oder für den Betreiber, der Meldungen entscheidet). */
  const duties = digest?.duties;
  const sprawy = duties !== undefined && (duties.count > 0 || duties.reports.isOperator || duties.takedowns.length > 0)
    ? [entry('sprawy', t('app.view.sprawy'), 'shield', duties.count)] : [];

  /* 2026-10-17 — SMS und Lampy (Ausgabe „sms") stehen bei Heute, die Kontakte bei den Menschen. Auf dem Telefon steht SMS unten in der Leiste. */
  const phoneShown = usePhoneShown();
  const phone = phoneShown ? [entry('sms', t('app.view.sms'), 'phone'), entry('lamps', t('app.view.lamps'), 'bulb')] : [];
  const contacts = phoneShown ? [entry('contacts', t('app.view.contacts'), 'phone')] : [];

  /* Der Block der Pfarrei: nur, was dieses Konto hat — bis es bekannt ist, steht er nicht da. */
  const has = useHas({ bookingsWaiting: bookings, formsNew: fresh }, stamp);
  const parish = [
    ...(has?.masses === true ? [entry('masses', t('app.view.masses'), 'cross')] : []),
    ...(has?.bookings === true ? [entry('bookings', t('app.view.bookings'), 'key', bookings)] : []),
    ...(has?.registry === true ? [entry('registry', t('app.view.registry'), 'place')] : []),
    ...(has?.forms === true ? [entry('forms', t('app.view.forms'), 'form', fresh)] : []),
    ...(has?.pages === true ? [entry('pages', t('app.view.pages'), 'globe')] : [])
  ];
  const named = parishName(parish);

  return {
    main: [entry('home', t('shell.nav.home'), 'home'), entry('calendar', t('app.view.calendar'), 'calendar'), entry('chat', t('app.view.chat'), 'chat', chats), ...phone, ...sprawy],
    people: [entry('people', t('app.view.people'), 'user'), entry('areas', t('app.view.areas'), 'users'), ...contacts],
    parish,
    parishName: named === null ? null : named.key === 'shell.nav.block.pair' ? t(named.key, { a: named.a, b: named.b }) : t(named.key),
    knowledge: basic
      ? [...lexicon, ...orbis]
      : [entry('library', t('app.view.library'), 'book'), ...lexicon, ...orbis, entry('scriptorium', t('app.view.scriptorium'), 'compose'), entry('cantorium', t('app.view.cantorium'), 'mic')],
    settings: basic ? [] : [entry('modules', t('app.view.modules'), 'blocks'), entry('addresses', t('app.view.addresses'), 'at')]
  };
}

/** Welcher Ort im Menü gerade offen ist. */
export function placeOf(spot: Spot): Place | null {
  if (spot.kind === 'tiles') return 'home';
  if (spot.kind !== 'view') return null;
  if (spot.view === 'tasks') return 'calendar';
  if (spot.view === 'widok') return 'home';
  /* „Grupy" ersetzt Obszary, Wspólnoty und Role im Menü: ihre Adressen bleiben, und „Grupy" leuchtet. */
  if (spot.view === 'wspolnoty' || spot.view === 'roles') return 'areas';
  return spot.view;
}

export const openSearch = (): void => { window.dispatchEvent(new Event(SEARCH_EVENT)); };

/** Die Buchstaben im Bild des Kontos. */
const initials = (login: string): string => {
  const words = login.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return '·';
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`).toUpperCase();
};

/* -- Die Seitenleiste ---------------------------------------------------------------------- */

function NavList({ entries, at, studium = false }: { entries: readonly NavEntry[]; at: Place | null; studium?: boolean }) {
  const t = useT();
  const renderItems = (items: readonly NavEntry[]) => items.map((one) => (
    <li key={one.place}>
      <a className="wk-nav-item" href={one.href} aria-current={at === one.place ? 'page' : undefined} data-nav={one.place}>
        <Icon name={one.icon} />
        <span>{one.label}</span>
        {one.count !== undefined && <span className="wk-count" aria-label={t('shell.nav.newCount', { count: one.count })}>{one.count > 99 ? '99+' : one.count}</span>}
      </a>
    </li>
  ));

  return (
    <ul className="wk-nav">
      {studium ? <StudiumItems entries={entries} renderItems={renderItems} /> : renderItems(entries)}
    </ul>
  );
}

function Sidebar({ nav, spot, who, onSignOut }: { nav: Nav; spot: Spot; who: Who; onSignOut?: () => void }) {
  const t = useT();
  const at = placeOf(spot);
  const inSettings = nav.settings.some((one) => one.place === at);

  return (
    <aside className="wk-side" aria-label={t('shell.frame.menu')}>
      <a className="wk-brandmark" href={tilesPath()}><b>RE</b>creatio</a>{/* i18n-ignore: Marke */}
      <nav aria-label={t('shell.account.workspace')}>
        <NavList entries={nav.main} at={at} />
        <NavList entries={nav.people} at={at} />
        {nav.parish.length > 0 && (
          <>
            {nav.parishName !== null && <p className="wk-nav-label">{nav.parishName}</p>}
            <NavList entries={nav.parish} at={at} />
          </>
        )}
        {/* The group carries its own name, Cogita (`StudiumItems`). */}
        {nav.knowledge.length > 0 && <NavList entries={nav.knowledge} at={at} studium />}
      </nav>

      <div className="wk-side-foot">
        {nav.settings.length > 0 && (
          <details className="wk-nav-more" open={inSettings}>
            <summary className="wk-nav-item">
              <Icon name="settings" />
              <span>{t('shell.nav.settings')}</span>
              <Icon name="next" className="wk-nav-chev" />
            </summary>
            <NavList entries={nav.settings} at={at} />
          </details>
        )}
        <AccountMenu who={who} onSignOut={onSignOut} />
      </div>
    </aside>
  );
}

/** Das Konto: wer angemeldet ist — und Konto, Powiadomienia, Wyloguj. */
function AccountMenu({ who, onSignOut }: { who: Who; onSignOut?: () => void }) {
  const t = useT();
  const searchUpdate = useUpdateSearch();
  return (
    <MenuButton
      label={t('shell.account.menu', { login: who.loginId })}
      className="wk-me"
      trigger={(
        <>
          <span className="wk-avatar" aria-hidden="true">{initials(who.loginId)}</span>
          <span className="wk-me-name">{who.loginId}</span>
          <Icon name="more" />
        </>
      )}
      items={[
        { label: t('shell.account.account'), icon: 'user', onSelect: () => { window.location.hash = viewPath('account').slice(1); } },
        { label: t('shell.account.notifications'), icon: 'bell', onSelect: () => { window.location.hash = viewPath('account', 'widok').slice(1); } },
        { label: t('i18n.title'), icon: 'globe', onSelect: () => { window.location.hash = viewPath('account', 'jezyk').slice(1); } },
        { label: t('appearance.title'), icon: 'eye', onSelect: () => { window.location.hash = viewPath('account', 'wyglad').slice(1); } },
        { label: t('shell.account.security'), icon: 'shield', onSelect: () => { window.location.hash = viewPath('account', 'bezpieczenstwo').slice(1); } },
        { label: t('shell.account.transfer'), icon: 'refresh', onSelect: () => { window.location.hash = viewPath('account', 'przeniesienie').slice(1); } },
        { label: t('shell.account.aiAccess'), icon: 'key', onSelect: () => { window.location.hash = viewPath('account', 'dostep-ai').slice(1); } },
        /* 2026-11-22 — nur die Nauka (die kleine Werkstatt der Klassen, `LearnerShell.tsx`); zurück über ihr Menü. */
        { label: t('cogitaClass.shell.onlyLearn'), icon: 'cap', onSelect: () => { void import('../cogita/classes/shellChoice').then((m) => m.chooseShell(who.accountId, 'learn')).then(() => { window.location.hash = viewPath('learn').slice(1); }); } },
        searchUpdate !== null && { label: t('device.update.search'), icon: 'refresh', onSelect: () => void searchUpdate() },
        onSignOut !== undefined && { label: t('shell.account.signOut'), icon: 'logout', onSelect: onSignOut }
      ]}
    />
  );
}

/* -- Der Arbeitsplatz ------------------------------------------------------------------------ */

export function WorkspaceFrame({ who, spot, onSignOut, cut = false, children }: {
  who: Who;
  spot: Spot;
  onSignOut?: () => void;
  /** 2026-10-28 — der Dienst antwortet gerade nicht: angemeldet bleibt man, und oben steht, was ohne Netz geht. */
  cut?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const nav = useNav();
  useWorkspaceAhead(who);

  /* Ausgabe „sms": kurz nach dem Start das Adressbuch des Telefons auffrischen und archivieren (eigenes Bündel). */
  useEffect(() => {
    if (phoneHere()) void import('../phone/phoneJobs').then((m) => m.startPhone(who));
  }, [who]);

  return (
    <div className="wk-root wk-app">
      <Sidebar nav={nav} spot={spot} who={who} onSignOut={onSignOut} />
      <div className="wk-frame">
        <header className="wk-bar" data-app-head="">
          <a className="wk-brandmark" href={tilesPath()}><b>RE</b>creatio</a>{/* i18n-ignore: Marke */}
          <button type="button" className="wk-find" data-search-open="" onClick={openSearch}>
            <Icon name="search" />
            <span>{t('shell.frame.find')}</span>
            <kbd>{t('shell.frame.findKey')}</kbd>
          </button>
          <span className="wk-bar-fill" />
          <div className="wk-top-menu" ref={setSlot} />
          <NowPlayingBar />
          {/* On the start page of every part: "More", with the one import page. */}
          {spot.kind === 'view' && isPart(spot.view) && spot.trail.length === 0 && (
            <MenuButton label={t('importPage.partMore')} className="wk-bar-btn" items={[{ label: t('importPage.title'), icon: 'upload', onSelect: () => { window.location.hash = IMPORT_ADDRESS.slice(1); } }]} />
          )}
          {cut && <a className="wk-bar-cut" role="status" href={viewPath('learn', 'bez-sieci')} title={t('shell.frame.cutTitle')}>{t('shell.alone.state.cut')}</a>}
          <button type="button" className="wk-bar-btn is-phone" aria-label={t('common.search')} onClick={openSearch}><Icon name="search" /></button>
          <NotifyBell who={who} />
        </header>
        <main className="wk-main">
          <HeaderSlotContext.Provider value={slot}>
            <UpdateBar />
            <HeldLinkBar who={who} />
            <HeldBar />
            <Crumbs spot={spot} />
            <ViewGuard>{children}</ViewGuard>
          </HeaderSlotContext.Provider>
        </main>
      </div>
      <SearchPalette />
      <PhoneBar spot={spot} nav={nav} who={who} onSignOut={onSignOut} />
      <UiHosts />
      <PersonSheetHost />
    </div>
  );
}

/* -- Angemeldet, ohne Arbeitsplatz: Glocke und Konto im leichten Rahmen ------------------------- */

/** Für `PlainFrame` (ein Link, eine Bestätigung) — nachgeladen, nur wenn jemand angemeldet ist. */
export function PlainAccount({ who, onSignOut }: { who: Who; onSignOut?: () => void }) {
  const t = useT();
  return (
    <>
      <NotifyBell who={who} />
      {onSignOut !== undefined && (
        <MenuButton label={t('shell.account.menu', { login: who.loginId })} icon="user" items={[
          { label: t('shell.account.workspace'), icon: 'home', onSelect: () => { window.location.hash = tilesPath().slice(1); } },
          { label: t('shell.account.signOut'), icon: 'logout', onSelect: onSignOut }
        ]} />
      )}
    </>
  );
}

export default PlainAccount;
