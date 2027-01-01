/**
 * Konto — die eigenen Angaben, die eigenen Plätze, das Löschen. Wie das Konto
 * es mit dem Schlüssel hält, steht seit 2026-10-17 auf einer eigenen Seite
 * (`#/workspace/account/bezpieczenstwo`, „Bezpieczeństwo i klucze"): dort ist
 * auch die EINE Erklärung, wie die Schlüssel arbeiten — statt grauer Absätze
 * auf jeder Seite.
 *
 * <b>Die Wahl ist echt und hat zwei Seiten.</b> Sie wird deshalb ausgeschrieben
 * und nicht als Häkchen mit dem Wort „sicher" daneben angeboten: ein Häkchen
 * lässt offen, wovor es schützt und was es kostet, und beides ist hier konkret.
 *
 * <b>Was der Dienst in keinem Fall bekommt.</b> Auch in der bequemen Fassung
 * liegt beim Dienst nur die HÜLLE — der PasswordKey, versiegelt unter einem
 * Zufallsschlüssel, der dieses Gerät nie verlässt. Die Datenbank allein ergibt
 * nichts, das Gerät allein ergibt nichts.
 *
 * <b>Umschalten auf „nur w pamięci" wirft weg.</b> Nicht „ab jetzt nicht mehr",
 * sondern: die vorhandenen Hüllen sind fort, auf allen Geräten. Das steht am
 * Knopf, bevor er gedrückt wird.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

import { forgetKept, loadKept, setKeyKeeping, type KeptDevice } from '../core/keeping';
import { knownDevice } from '../core/kept';
import type { Ring, SealedRole } from '../core/keys';
import { Modal } from '../ui/Modal';
import { PersonCard, type PersonSummary } from './PersonCard';
import { Avatar } from '../chat/ChatKit';
import { useHeld } from '../importPage/held';
import { PERSON_FIELDS } from './person';
import { PersonsJsonPanel } from './PersonsJsonPanel';
import { loadMe } from '../core/me';
import { useTrial } from '../core/trials';
import { TRANSFER, TransferPage } from './TransferPage';
import { AppVersionLine } from './AppVersionLine';
import { Choice } from './Choice';
import { LANGUAGE, LanguagePage } from './LanguagePage';
import { RulesPage } from './RulesPage';
import { Trials } from './Trials';
import { RULES_PAGE, rulesPath } from '../chat/RuleWay';
import { viewPath } from '../routes';
import { HELPERS_PAGE, helpersPath } from '../recovery/paths';
import { linesOf, useContactRules } from '../chat/contactRules';
import { APPEARANCE, AppearancePage } from './AppearancePage';
import { appearance } from '../core/theme';
import { forget as forgetState } from '../core/prefs';
import { keysFor } from '../core/ringOf';
import { myRoleNames } from '../roles/roleNames';
import { selfOf } from '../roles/roles';
import { returnable } from '../seats/goneHere';
import { loadMySeats, type GoneSeat, type MySeat } from '../seats/seat';
import { PasswordInput } from '../ui/PasswordInput';
import { useCrumbs } from '../shell/crumbTrail';
import { WorkspaceLook } from '../notify/WorkspaceLook';
import { ACCOUNT_ENTRIES, TOOLS, type AccountEntry, type AccountEntryId } from '../shell/accountEntries';
import { toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { PageHeader } from '../ui/PageHeader';
import {
  call, deleteAccount, deletionPreview, keepHeldKey, WorkspaceError,
  type DeletionPreview, type KeyKeeping, type Who
} from '../core/session';
import { Loading } from '../ui/Loading';
import { forgetAway } from '../core/away';
import { forgetCopies } from '../core/copies';
import { LANG_NAME, rich, useT, type T } from '../core/i18n';
import { AgreedLine } from '../agreement/AgreedLine';
import { LegalLinks } from '../agreement/LegalLinks';

/** <b>…</b> fett, <em>…</em> betont — für Sätze mit Auszeichnung. */
const marks = {
  b: (s: string, key: number) => <strong key={key}>{s}</strong>,
  em: (s: string, key: number) => <em key={key}>{s}</em>
};

/** `#/workspace/account/widok` (und `…/powiadomienia`): Powiadomienia; `…/bezpieczenstwo`: Bezpieczeństwo i klucze; `…/przeniesienie`: Przeniesienie danych; sonst das Konto. */
export function Account({ who, trail = [] }: { who: Who; trail?: readonly string[] }) {
  if (trail[0] === 'widok' || trail[0] === 'powiadomienia') return <LookPage who={who} />;
  if (trail[0] === TOOLS) return <Suspense fallback={<Loading />}><MoreTools who={who} /></Suspense>;
  if (trail[0] === SECURITY) return <SecurityPage who={who} />;
  if (trail[0] === HELPERS_PAGE) return <HelpersOf who={who} digits={/^\d{16}$/.test(trail[1] ?? '') ? trail[1] : ''} />;
  if (trail[0] === TRANSFER) return <TransferPage who={who} />;
  if (trail[0] === LANGUAGE) return <LanguagePage />;
  if (trail[0] === APPEARANCE) return <AppearancePage />;
  if (trail[0] === RULES_PAGE) return <RulesPage />;
  if (trail[0] === STORAGE) return <Suspense fallback={<Loading />}><StoragePage who={who} /></Suspense>;
  if (trail[0] === AI_ACCESS) return <Suspense fallback={<Loading />}><AiConnectionsPage who={who} /></Suspense>;
  return <AccountPage who={who} />;
}

const MoreTools = lazy(() => import('./MoreTools'));

/** 2026-12-20 — was dieses Gerät behält: Abschriften, Dateien, ganze Welten (`StoragePage.tsx`). */
const STORAGE = 'urzadzenie';
const StoragePage = lazy(() => import('./StoragePage'));
const HelpersPage = lazy(() => import('../recovery/Helpers'));
const NewPassword = lazy(() => import('../recovery/NewPassword').then((m) => ({ default: m.NewPassword })));
const PlaceAccess = lazy(() => import('../seats/PlaceAccess'));
const ComeBack = lazy(() => import('../seats/ComeBack').then((m) => ({ default: m.ComeBack })));

/** 0138 — Dostęp dla AI: die MCP-Verbindungen und ihre Bereiche (`aiAccess/AiConnections.tsx`). */
const AI_ACCESS = 'dostep-ai';
const AiConnectionsPage = lazy(() => import('../aiAccess/AiConnections').then((m) => ({ default: m.AiConnectionsPage })));

/** Die Adresse der Seite über Schlüssel und Geräte (Menü des Kontos, Suche). */
const SECURITY = 'bezpieczenstwo';

function LookPage({ who }: { who: Who }) {
  const t = useT();
  useCrumbs([{ label: t('account.look.crumb'), href: null }]);
  return <WorkspaceLook who={who} />;
}

/**
 * Wie dieses Konto es mit dem Schlüssel hält, und welche Geräte ihn verwahren —
 * ganz auf „Bezpieczeństwo i klucze", als eine Zeile im Konto.
 */
function useKeeping(who: Who) {
  const [mode, setMode] = useState<KeyKeeping | null>(null);
  const [devices, setDevices] = useState<readonly KeptDevice[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const t = useT();

  /* Welches der verwahrten Geräte dieses ist — die Ablage antwortet in der App erst nach einer Runde. */
  const [here, setHere] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void knownDevice().then((found) => { if (alive) setHere(found?.id ?? null); });
    return () => { alive = false; };
  }, []);

  const look = useCallback(async () => {
    try {
      const found = await loadKept();
      setMode(found.keyKeeping);
      setDevices(found.devices);
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('account.keeping.loadFailed'));
    }
  }, [t]);

  useEffect(() => { void look(); }, [look]);

  const choose = async (wanted: KeyKeeping) => {
    if (wanted === mode) return;

    setBusy(wanted === 'tab' ? t('account.keeping.removing') : t('account.keeping.enabling'));
    setFailed(null);

    try {
      const done = await setKeyKeeping(wanted);

      if (wanted === 'tab') {
        /* 2026-10-28 — „Tylko w pamięci": auch die Powtórki ohne Netz und das Anmelden ohne Netz gehen von diesem Gerät. */
        await forgetAway(who.accountId).catch(() => undefined);
        /* 2026-12-20 — und die Abschriften der Antworten, Dateien und des Fortschritts. */
        await forgetCopies(who.accountId).catch(() => undefined);
        toast(done.forgotten === 0
          ? t('account.keeping.memoryOnly')
          : t('account.keeping.removed', { count: done.forgotten }), { kind: 'ok' });
      } else {
        /*
         * Gleich verwahren, wenn dieser Tab den Schlüssel hat. Sonst sagte die
         * Einstellung „zachowany", und zachowane wäre er erst nach dem nächsten
         * Anmelden — also genau dann nicht, wenn man es gerade eingeschaltet hat.
         */
        const now = await keepHeldKey(who);
        toast(now ? t('account.keeping.keptHere') : t('account.keeping.keptNext'), { kind: 'ok' });
      }

      await look();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('account.keeping.changeFailed'));
    } finally {
      setBusy(null);
    }
  };

  const forget = async (deviceId: string) => {
    setBusy(t('account.keeping.removingOne'));
    setFailed(null);

    try {
      await forgetKept(deviceId);
      await look();
      toast(t('account.keeping.forgotten'), { kind: 'ok' });
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('account.keeping.removeFailed'));
    } finally {
      setBusy(null);
    }
  };

  return { mode, devices, here, busy, failed, choose, forget };
}

function AccountPage({ who }: { who: Who }) {
  const t = useT();
  const keeping = useKeeping(who);

  /*
   * Der Bund und die eigene Person. Beides wird für „Moje dane" gebraucht: die
   * Angaben liegen unter dem Rollenschlüssel, und den hält der Bund.
   */
  const [ring, setRing] = useState<Ring | null>(null);
  const [person, setPerson] = useState<SealedRole | null>(null);

  useEffect(() => {
    let alive = true;

    void keysFor(who)
      .then(({ ring: bund, graph }) => {
        if (!alive) return;
        setRing(bund);

        /*
         * Die eigene PERSON, nicht die Kontorolle. „Account" ist ein Pęk
         * kluczy und hat keinen Geburtstag.
         */
        setPerson(selfOf(graph));
      })
      .catch(() => { if (alive) setRing(null); });

    return () => { alive = false; };
  }, [who]);

  const { mode, devices } = keeping;

  /* 2026-10-29 — nach einem JSON-Import liest „Moje dane" neu (eigener Stand in `PersonCard`). */
  const [imported, setImported] = useState(0);

  const [mine, setMine] = useState<PersonSummary | null>(null);
  const [dataOpen, setDataOpen] = useState(false);
  /* A document on its way from the import page opens the row, so that its field can take it. */
  const held = useHeld();
  const waiting = held?.id === 'persons';
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (ring !== null && person !== null && ring.has(person.id)) {
      void ring.name(person.id).then((found) => { if (alive) setName(found === null || found === '' ? null : found); }).catch(() => undefined);
    }
    return () => { alive = false; };
  }, [ring, person, imported]);

  const keyHere = mode === 'kept' ? t('account.page.keyKept') : t('account.page.keyMemory');
  const subs: Partial<Record<AccountEntryId, string>> = {
    security: mode === null ? t('account.page.accountOf', { login: who.loginId })
      : devices.length > 0 ? t('account.page.keepingDevices', { mode: keyHere, devices: t('account.page.devices', { count: devices.length }) })
        : keyHere,
    language: LANG_NAME[t.lang],
    appearance: t('appearance.summary', { mode: t(`appearance.mode.${appearance().mode}`), scheme: t(`appearance.scheme.${appearance().scheme}`) }),
    storage: t('connected.account.storageSub'),
    aiAccess: t('connected.account.aiSub'),
    import: t('connected.account.importSub'),
    tools: t('connected.tools.sub')
  };

  /* The same things as in the account menu (`shell/accountEntries.ts`), here in three groups. */
  const entry = (one: AccountEntry, i: number) => (
    <a key={one.id} className={`wk-line${i === 0 ? ' wk-line-first' : ''}`} href={one.href} data-account-entry={one.id}>
      <span className={`wk-line-ic${one.id === 'security' ? ' is-info' : ''}`}><Icon name={one.icon} /></span>
      <span className="wk-line-text">
        <span className="wk-line-title">{t(one.label)}</span>
        {subs[one.id] !== undefined && <span className="wk-line-sub">{subs[one.id]}</span>}
      </span>
      <span className="wk-line-end"><Icon name="next" /></span>
    </a>
  );
  const listed = ACCOUNT_ENTRIES.filter((one) => one.id !== 'account');
  const first: readonly AccountEntryId[] = ['language', 'appearance'];
  const look = first.flatMap((id) => listed.filter((one) => one.id === id));
  const security = listed.filter((one) => one.id === 'security');
  const rest = listed.filter((one) => !first.includes(one.id) && one.id !== 'security');
  /* 0170 — "No new conversations": only here and not in the menu, and only where the service has it. */
  const rules = useContactRules();
  const ruled = linesOf(rules?.rules ?? []).length;

  return (
    <div className="wk-narrow ui-page wk-account">
      <div className="wk-account-me" data-account-me="">
        <Avatar seed={who.accountId} name={name ?? who.loginId} size="lg" />
        <span className="wk-line-text">
          <strong className="wk-account-name">{name ?? who.loginId}</strong>
          {name !== null && <span className="wk-line-sub">{who.loginId}</span>}
        </span>
      </div>

      <section className="wk-box" aria-label={t('account.page.lookGroup')}>{look.map(entry)}</section>
      <section className="wk-box" aria-label={t('account.page.loginKeys')}>{security.map(entry)}
        {rules?.ready === true && (
          <a className="wk-line" href={rulesPath()} data-account-entry="rules">
            <span className="wk-line-ic"><Icon name="ban" /></span>
            <span className="wk-line-text">
              <span className="wk-line-title">{t('contactRules.title')}</span>
              <span className="wk-line-sub">{t('contactRules.sub')}{ruled > 0 && <> · {ruled}</>}</span>
            </span>
            <span className="wk-line-end"><Icon name="next" /></span>
          </a>
        )}
      </section>

      <section className="wk-box" aria-label={t('account.page.more')}>
        <details className="wk-account-data" open={dataOpen || waiting || undefined} onToggle={(e) => setDataOpen(e.currentTarget.open)}>
          <summary className="wk-line wk-line-first">
            <span className="wk-line-ic"><Icon name="user" /></span>
            <span className="wk-line-text">
              <span className="wk-line-title">{t('account.page.myData')}</span>
              {person !== null && mine !== null && mine.filled !== null && <span className="wk-line-sub" data-filled={mine.filled}>{t('account.page.filled', { filled: mine.filled, total: PERSON_FIELDS.length })}</span>}
              {/* S4 (Phase 0) — what lies under a public key is read by everybody: said here, not only after unfolding. */}
              {mine !== null && mine.publicReleases > 0 && <span className="wk-line-sub wk-error">{t('account.card.publicWarn', { count: mine.publicReleases })}</span>}
              {mine !== null && mine.failed !== null && <span className="wk-line-sub wk-error">{mine.failed}</span>}
            </span>
            <span className="wk-line-end"><Icon name="chevron" /></span>
          </summary>
          <div className="wk-account-fields">
            {ring === null && <Loading lines={3} />}
            {ring !== null && person !== null && (
              <>
                <PersonCard key={imported} roleId={person.id} ring={ring} onSummary={setMine} />
                <PersonsJsonPanel who={who} onImported={() => setImported((n) => n + 1)} />
              </>
            )}
            {ring !== null && person === null && <p className="wk-note">{rich(t('account.page.noPerson'), marks)}</p>}
          </div>
        </details>
        {rest.map((one) => entry(one, 1))}
        <AppVersionLine />
      </section>

      <Trials />

      {/* 2026-12-30 — the terms: what this account agreed to and when, and the pages themselves. */}
      <section aria-label={t('legal.links.label')}>
        <AgreedLine />
        <LegalLinks pages={['privacy', 'terms', 'children', 'deletion']} />
      </section>

      {ring !== null && <MySeats ring={ring} />}

      <DeleteAccount who={who} />
    </div>
  );
}

/**
 * BEZPIECZEŃSTWO I KLUCZE — die eine Seite, die erklärt, wie die Schlüssel
 * arbeiten; dazu die Wahl, wie lange der Schlüssel lebt, und die Geräte.
 */
/** 0174 — the page "Helpers", with the name people know this person by. */
function HelpersOf({ who, digits }: { who: Who; digits: string }) {
  const t = useT();
  useCrumbs([{ label: t('account.security.title'), href: viewPath('account', SECURITY) }, { label: t('recovery.title'), href: null }]);
  const [name, setName] = useState<string | null>(null);
  useEffect(() => { void loadMe(who).then((me) => { setName(me === null ? '' : me.names.get(me.person.id) ?? ''); }, () => setName('')); }, [who]);
  return name === null ? <Loading /> : <Suspense fallback={<Loading />}><HelpersPage key={digits} who={who} name={name} digits={digits} /></Suspense>;
}

/** Whoever has helpers or helps somebody finds the page without the switch of what is being tried out. */
function useHasHelpers(who: Who): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    let on = true;
    void call<{ helpers: readonly unknown[]; helping: readonly unknown[] }>('/recovery').then((s) => { if (on) setHas(s.helpers.length + s.helping.length > 0); }, () => undefined);
    return () => { on = false; };
  }, [who.accountId]);
  return has;
}

function SecurityPage({ who }: { who: Who }) {
  const t = useT();
  useCrumbs([{ label: t('account.security.title'), href: null }]);
  const { mode, devices, here, busy, failed, choose, forget } = useKeeping(who);
  const trying = useTrial('recovery'), helpersHere = useHasHelpers(who);

  /* Geräte ohne Namen: dieses, und die anderen nach dem Tag, an dem sie dazukamen. */
  const ordered = [...devices].sort((a, b) => (a.deviceId === here ? -1 : b.deviceId === here ? 1 : a.createdAt.localeCompare(b.createdAt)));

  return (
    <div className="wk-narrow ui-page wk-security">
      <PageHeader title={t('account.security.title')} meta={t('account.page.accountOf', { login: who.loginId })} />

      <section aria-labelledby="sec-how">
        <h2 className="wk-h2" id="sec-how">{t('account.security.how')}</h2>
        <ul className="wk-security-how">
          {(['password', 'browser', 'access', 'link', 'lost'] as const).map((k) => <li key={k}>{rich(t(`account.security.point.${k}`), marks)}</li>)}
        </ul>
      </section>

      <section aria-labelledby="sec-key">
        <h2 className="wk-h2" id="sec-key">{t('account.security.keyHere')}</h2>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        {mode === null && failed === null ? <Loading lines={2} /> : (
          <fieldset className="ui-choices" disabled={busy !== null}>
            <legend className="ui-sr">{t('account.security.howLong')}</legend>
            <Choice name="keeping" chosen={mode === 'kept'} title={t('account.security.keptTitle')} onPick={() => void choose('kept')}>
              {rich(t('account.security.keptText'), marks)}
            </Choice>
            <Choice name="keeping" chosen={mode === 'tab'} title={t('account.security.tabTitle')} onPick={() => void choose('tab')}>
              {rich(t('account.security.tabText'), marks)}
            </Choice>
          </fieldset>
        )}
        {busy !== null && <p className="wk-hint" role="status">{busy}</p>}
      </section>

      <section aria-label={t('recovery.entry')}>
        <Suspense fallback={null}><NewPassword who={who} /></Suspense>
        {(helpersHere || trying) && <p><a className="wk-link" href={helpersPath()} data-account-entry="helpers">{t('recovery.entry')}: {t('recovery.title')}</a></p>}
      </section>

      <section aria-labelledby="sec-devices">
        <h2 className="wk-h2" id="sec-devices">{t('account.security.devices')}</h2>
        {ordered.length === 0 ? (
          <p className="wk-empty">{t('account.security.noDevices')}</p>
        ) : (
          <div className="wk-box">
            {ordered.map((one, i) => (
              <div className={`wk-line${i === 0 ? ' wk-line-first' : ''}`} key={one.deviceId}>
                <span className="wk-line-ic"><Icon name={one.deviceId === here ? 'phone' : 'key'} /></span>
                <span className="wk-line-text">
                  <span className="wk-line-title">{one.deviceId === here ? t('account.security.thisDevice') : t('account.security.otherDevice', { date: when(one.createdAt, t) })}</span>
                  <span className="wk-line-sub">{one.lastUsedAt === null ? t('account.security.unused') : t('account.security.lastUsed', { date: when(one.lastUsedAt, t) })}</span>
                </span>
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy !== null} onClick={() => void forget(one.deviceId)}>
                  {t('account.security.forget')}
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="wk-hint">{t('account.security.forgetHint')}</p>
      </section>

    </div>
  );
}

/* -- Das Konto löschen -------------------------------------------------------- */

/**
 * Das Konto löschen — vom Menschen selbst (Google Play verlangt es in der App
 * und im Netz; hier ist beides dieselbe Seite).
 *
 * <b>Erst sagen, was geschieht, dann fragen.</b> Die Vorschau kommt vom Dienst
 * und nennt besonders, was danach NIEMAND mehr öffnet — eine Gruppe, deren
 * einziger Schlüsselhalter dieses Konto ist. Wer das nicht will, gibt vorher
 * jemandem Zugang.
 *
 * <b>Name tippen und Passwort:</b> das eine gegen den falschen Knopf, das
 * andere gegen das offen liegengelassene Telefon.
 */
function DeleteAccount({ who }: { who: Who }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const t = useT();

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setPreview(null);
    setFailed(null);
    void deletionPreview()
      .then((found) => { if (alive) setPreview(found); })
      .catch((e: unknown) => { if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('account.delete.checkFailed')); });
    void myRoleNames(who).then((found) => { if (alive) setNames(found); }).catch(() => undefined);
    return () => { alive = false; };
  }, [open, who, t]);

  const ready = typed.trim().toLowerCase() === who.loginId.toLowerCase() && password !== '' && !busy;

  /* Gruppen, die mitgehen — getrennt vom eigenen Kalender, weil sie anderen etwas bedeuten können. */
  const groups = preview?.deletedAreas.filter((a) => !a.personal) ?? [];

  const go = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await deleteAccount(who, typed.trim(), password);
      forgetState();
      /* 2026-12-20 — auf diesem Gerät bleibt nichts von dem Konto, das es nicht mehr gibt. */
      await forgetAway(who.accountId).catch(() => undefined);
      await forgetCopies(who.accountId).catch(() => undefined);
      setPassword('');
      setGone(true);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('account.delete.failed'));
    } finally {
      setBusy(false);
    }
  };

  /* Danach gibt es hier nichts mehr: neu laden, und die Anmeldung steht da. */
  if (gone) {
    return (
      <Modal title={t('account.delete.goneTitle')} onClose={() => window.location.reload()}>
        <p>{rich(t('account.delete.goneText', { login: who.loginId }), marks)}</p>
        <div className="wk-actions">
          <button type="button" className="wk-btn" onClick={() => window.location.reload()}>{t('account.delete.finish')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <>
      <section className="wk-danger-zone" aria-labelledby="account-delete">
        <div>
          <h2 className="wk-h2" id="account-delete">{t('account.delete.title')}</h2>
          <p className="wk-hint">{t('account.delete.lead')}</p>
        </div>
        <button type="button" className="wk-btn wk-btn-danger" onClick={() => setOpen(true)}>{t('account.delete.open')}</button>
      </section>

      {open && (
        <Modal title={t('account.delete.ask')} onClose={() => { if (!busy) setOpen(false); }}>
          {preview === null && failed === null && <Loading label={t('account.delete.checking')} />}

          {preview !== null && (
            <>
              <p><strong>{t('account.delete.willGo')}</strong></p>
              <ul className="wk-delete-list">
                <li>
                  {rich(t(preview.devices === 0 ? 'account.delete.accountItem' : 'account.delete.accountItemKeys', { login: preview.loginId, count: preview.devices }), marks)}
                </li>
                <li>
                  {preview.persons === 1 ? t('account.delete.person') : t('account.delete.persons', { count: preview.persons })}
                </li>
                {preview.deletedAreas.some((a) => a.personal) && <li>{t('account.delete.personal')}</li>}
                {(preview.notes ?? 0) > 0 && <li>{t('account.delete.notes', { count: preview.notes ?? 0 })}</li>}
                {preview.messages > 0 && (
                  <li>{t('account.delete.messages', { count: preview.messages })}</li>
                )}
                <li>{t('account.delete.bookings')}</li>
              </ul>

              <p>
                {rich(preview.pages.length > 0 ? t('account.delete.staysPages', { pages: preview.pages.join(', ') }) : t('account.delete.stays'), marks)}
              </p>

              {(groups.length > 0 || preview.orphanedAreas.length > 0 || preview.offices.length > 0) && (
                <div className="wk-note wk-delete-warn">
                  <p><strong>{t('account.delete.onlyYou')}</strong></p>
                  {groups.length > 0 && (
                    <>
                      <p>{rich(t('account.delete.groups'), marks)}</p>
                      <ul>{groups.map((a) => <li key={a.id}>„{a.name}”</li>)}</ul>
                    </>
                  )}
                  {(preview.orphanedAreas.length > 0 || preview.offices.length > 0) && (
                    <>
                      <p>{t('account.delete.orphans')}</p>
                      <ul>
                        {preview.orphanedAreas.map((a) => <li key={a.id}>{t('account.delete.orphanArea', { name: a.name })}</li>)}
                        {preview.offices.map((id) => <li key={id}>{t('account.delete.orphanRole', { name: names.get(id) ?? t('account.delete.noName') })}</li>)}
                      </ul>
                    </>
                  )}
                  <p>{t('account.delete.giveAccess')}</p>
                </div>
              )}

              {/* 0129 — wer danach für die Daten nicht mehr geradesteht. */}
              {(preview.endingControllers ?? []).length > 0 && (
                <div className="wk-note wk-delete-warn" data-ending-controllers="">
                  <p>{t('account.delete.controllers')}</p>
                  <ul>
                    {preview.endingControllers!.map((c) => (
                      <li key={c.name}>
                        <strong>{c.name}</strong>{c.areas.length > 0 && <> — {c.areas.map((a) => `„${a}”`).join(', ')}</>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <label className="wk-field">
                <span>{rich(t('account.delete.typeLogin', { login: who.loginId }), marks)}</span>
                <input value={typed} autoComplete="off" autoCapitalize="none" onChange={(e) => setTyped(e.target.value)} />
              </label>
              <label className="wk-field">
                <span>{t('account.delete.password')}</span>
                <PasswordInput value={password} autoComplete="current-password" onChange={setPassword} />
              </label>
            </>
          )}

          {failed !== null && <p className="wk-error">{failed}</p>}

          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-danger" disabled={!ready || preview === null} onClick={() => void go()}>
              {busy ? t('account.keeping.removingOne') : t('account.delete.go')}
            </button>
            <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* -- Die Plätze, die ich halte ---------------------------------------------- */

/**
 * Was aus dem Binden geworden ist.
 *
 * Ohne diese Liste wäre das Binden ein Eintrag, den niemand wiedersieht: der
 * Platzschlüssel liegt unter dem Rollenschlüssel, und genau deshalb kommt man
 * hier auch ohne den ursprünglichen Link heran.
 */
function MySeats({ ring }: { ring: Ring }) {
  const [seats, setSeats] = useState<readonly MySeat[] | null>(null);
  /* 0171 (DECISIONS.md R30, R36) — a new link, who else is connected, and letting the place go: `seats/PlaceAccess.tsx`. */
  const [links, setLinks] = useState(false);
  const [gone, setGone] = useState<readonly GoneSeat[]>([]);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [left, setLeft] = useState(false);
  const [round, setRound] = useState(0);
  const t = useT();

  useEffect(() => {
    let alive = true;

    void loadMySeats(ring)
      .then(({ seats: found, links: theirs, gone: away }) => { if (alive) { setSeats(found); setLinks(theirs); setGone(away); } })
      .catch(() => { if (alive) setSeats([]); });

    return () => { alive = false; };
  }, [ring, round]);

  if (seats === null || (seats.length === 0 && gone.length === 0 && !left)) return null;

  return (
    <>
      <h2 className="wk-h2">{t('account.seats.title')}</h2>

      <ul className="wk-list">
        {seats.map((seat) => (
          <li className="wk-row" key={seat.seatId}>
            <span>
              <strong>{seat.areaName}</strong>
              {seat.recipientName !== null && (
                <span className="wk-row-side"> · {seat.recipientName}</span>
              )}
              {seat.status === 'revoked' && <span className="wk-row-side"> · {t('account.seats.revoked')}</span>}
              {links && (
                <details className="wk-fold" data-seat-access={seat.seatId}
                  onToggle={(e) => { if (e.currentTarget.open) setOpen((had) => new Set([...had, seat.seatId])); }}>
                  <summary>{t('account.seats.access')}</summary>
                  {open.has(seat.seatId) && (
                    <Suspense fallback={<Loading />}>
                      <PlaceAccess seatId={seat.seatId} row={seat} onGone={() => { setLeft(true); setRound((n) => n + 1); }} />
                    </Suspense>
                  )}
                </details>
              )}
            </span>
          </li>
        ))}
      </ul>

      {left && <p className="wk-done" role="status">{t('account.seats.left')}</p>}
      {gone.map((one) => (returnable(one)
        ? <Suspense key={one.seatId} fallback={null}><ComeBack gone={one} onBack={() => setRound((n) => n + 1)} /></Suspense>
        : <p key={one.seatId} data-seat-gone={one.seatId}>{t('account.seats.gone', { group: one.areaName, date: when(one.at, t) })}{one.leads === true ? ` ${t('seats.back.leads')}` : ''}</p>))}
      {seats.length > 0 && <p className="wk-hint">{t('account.seats.hint')} {t('seats.noWay.you')}</p>}
    </>
  );
}

/** Kurz und ohne Uhrzeit — „wann zuletzt" ist eine Frage nach dem Tag. */
function when(iso: string, t: T): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '—';

  return at.toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric' });
}

