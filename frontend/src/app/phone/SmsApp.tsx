/**
 * SMS (Ausgabe „sms" der App, 2026-10-17) — die SMS-App des Telefons, neben
 * den Rozmowy und nicht in ihnen: andere Menschen, ein anderes Netz, kein
 * Schlüssel. Auf dem Telefon kommen die Nachrichten aus seinem Speicher; im
 * Browser (und unter „Archiwum") aus dem versiegelten Archiv.
 *
 * <code>
 *   #/workspace/sms                 die Gespräche (Browser: das Archiv)
 *   #/workspace/sms/<gespräch>      ein Gespräch, mit dem Schreibfeld
 *   #/workspace/sms/nowa?do=&tekst= eine neue Nachricht — auch aus „Napisz SMS"
 *   #/workspace/sms/archiwum        das Archiv: wie viel, „Archiwizuj teraz", lesen
 *   #/workspace/sms/pliki           Pliki przez link (0117)
 *   #/workspace/sms/numery          die eigenen Nummern und Gruppen mit eigener Nummer
 *   #/workspace/sms/wysylka         was nicht hinausging, Geplantes, die Wysyłki (`Outgoing.tsx`, 2026-12-26)
 * </code>
 *
 * 2026-10-19 — AUSSEHEN WIE DIE ROZMOWY (`smsChat.tsx`): Liste, Kopf, Blasen und Feld
 * mit den Bausteinen des Chats. Im Kopf neben dem Namen die eigene Nummer, von der
 * geschrieben wird (`lines.ts`), und ob das Gespräch ins Archiv geht; im Menü ⋮
 * wyciszyć, zablokować (Spam), usunąć, der Kontakt.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { Avatar, cls, Icon, listTime, PopMenu, useButtonMenu, type MenuItem } from '../chat/ChatKit';
import { setToAnswer, toAnswer, useToAnswer } from './answerLater';
import { useCrumbs } from '../shell/crumbTrail';
import { useUpdateSearch } from '../shell/updateSearch';
import { viewPath, hashQuery } from '../routes';
import { rich, t, useT } from '../core/i18n';
import { useRemembered } from '../core/prefs';
import type { Who } from '../core/session';
import { ask, toast } from '../ui/dialogs';
import { Loading } from '../ui/Loading';
import { Modal } from '../ui/Modal';
import { PageHeader } from '../ui/PageHeader';
import { useBarHeight } from '../ui/useBarHeight';
import { ARCHIVE_PREF, readSettings, saveSettings, type ArchiveSettings } from './archiveSettings';
import { Composer } from './Composer';
import { contactMatches, phoneLabelText, type Contact } from './contactStore';
import { Connections } from './Connections';
import { chooseLine, contactsOf, lineKeyOf, lineName, rulesSettled, useContactIndex, useHeldSub, useLineRules, usePhoneLines, whyIcon, whyText, type LineChoice } from './lines';
import { LinesView } from './LinesView';
import { GroupsBeside } from './GroupsBeside';
import { useNumberGroups } from './numberGroups';
import { placeQuery, useListPlace } from './listPlace';
import { Phone, pluginSource, type NativeMessage, type NativeThread, type PhoneStatus, type ScheduledEntry, type ThreadPage } from './native';
import { avatarIcon, phoneKey, phoneShown } from './numbers';
import { OUTGOING, useUnsentList } from './outgoingState';
import { OutgoingBar, OutgoingView } from './Outgoing';
import { openArea } from './phoneContext';
import { archiveNow } from './phoneJobs';
import { usePress } from './reading';
import { SharesView } from './Shares';
import { conversationKey, dropConversation } from './smsArchive';
import { SmsArchiveView } from './SmsArchiveView';
import { ArchiveMark, BlockDialog, ForwardButton, LineChip, MuteDialog, PlannedRow, SmsHeader, SmsLog, useRoomFrame, type SmsItem } from './smsChat';
import { draftOf } from './smsDrafts';
import { itemOf, nameOf } from './smsItems';
import { aheadWhen, around, barStyle, conversationMatches, isMode, SEARCH, type SearchMode } from './smsShared';
import { UNSENT_AGE } from './unsent';
import './phone.css';
import { phoneHere } from './here';
import { personRef } from '../people/refs';

/**
 * `who === null`: ohne Konto — kein Netz, keine Anmeldung (2026-10-26). Auf dem Telefon gehen die
 * SMS trotzdem (sie liegen im Telefon); was das Konto braucht (Archiv, Pliki przez link, Numery i
 * grupy, Kontakte aus recreatio), sagt es und wartet auf die Anmeldung.
 */
export function SmsApp({ who, trail }: { who: Who | null; trail: readonly string[] }) {
  const step = trail[0];
  if (who === null && (!phoneHere() || step === 'pliki' || step === 'numery' || step === 'archiwum')) return <NeedsAccount />;
  if (who === null) {
    if (step === undefined) return <Threads who={null} />;
    if (step === 'nowa') return <Compose who={null} />;
    if (step === OUTGOING) return <OutgoingView trail={trail.slice(1)} />;
    return <Thread key={step} threadId={step} who={null} />;
  }
  /* Pliki przez link (0117) — auf dem Telefon und im Browser. */
  if (step === 'pliki') return <SharesView who={who} />;
  if (!phoneHere()) return <SmsArchiveView who={who} trail={trail} />;
  if (step === undefined) return <Threads who={who} />;
  if (step === 'nowa') return <Compose who={who} />;
  if (step === OUTGOING) return <OutgoingView trail={trail.slice(1)} />;
  if (step === 'numery') return <LinesView who={who} />;
  if (step === 'archiwum') return <SmsArchiveView who={who} trail={trail.slice(1)} />;
  return <Thread key={step} threadId={step} who={who} />;
}

function NeedsAccount() {
  const t = useT();
  return (
    <>
      <PageHeader title={t('phoneSms.title')} />
      <p className="wk-note">{t('phoneSms.needsAccount')}</p>
      <div className="wk-actions">
        <a className="wk-btn" href={viewPath('sms')}>{t('phoneSms.backToSms')}</a>
        <a className="wk-btn wk-btn-quiet" href="#/workspace">{t('common.signIn')}</a>
      </div>
    </>
  );
}

export default SmsApp;

/* -- Was alle brauchen ------------------------------------------------------------------------- */

/** Wie die Nummern im Adressbuch des Telefons heissen (dort stehen auch die Kontakte aus recreatio). */
function useNames(numbers: readonly string[]): ReadonlyMap<string, string> {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const key = [...new Set(numbers)].sort().join('|');
  useEffect(() => {
    if (key === '') return undefined;
    let alive = true;
    void Phone.lookup({ numbers: key.split('|') })
      .then(({ names: found }) => { if (alive) setNames(new Map(Object.entries(found))); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [key]);
  return names;
}

/** Der Stand des Telefons — und neu gefragt, wenn sich etwas tut. */
function useStatus(): [PhoneStatus | null, () => void] {
  const [status, setStatus] = useState<PhoneStatus | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void Phone.status().then((s) => { if (alive) setStatus(s); }).catch(() => undefined);
    return () => { alive = false; };
  }, [tick]);
  return [status, useCallback(() => setTick((n) => n + 1), [])];
}

/** `smsChanged` vom Telefon — etwas kam an oder ging hinaus. */
function useChanged(on: (threadId: string | null) => void): void {
  const keep = useRef(on);
  keep.current = on;
  useEffect(() => {
    let handle: { remove: () => Promise<void> } | null = null;
    let alive = true;
    void Phone.addListener('smsChanged', (e) => keep.current(e.threadId)).then((h) => {
      if (alive) handle = h; else void h.remove();
    });
    const back = () => { if (document.visibilityState === 'visible') keep.current(null); };
    document.addEventListener('visibilitychange', back);
    return () => {
      alive = false;
      void handle?.remove();
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
}

/** Welche Gespräche still sind — {Gespräch: Ende}. */
function useMutes(): [Readonly<Record<string, number>>, () => void] {
  const [muted, setMuted] = useState<Readonly<Record<string, number>>>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void Phone.mutes().then((r) => { if (alive) setMuted(r.muted); }).catch(() => undefined);
    return () => { alive = false; };
  }, [tick]);
  return [muted, useCallback(() => setTick((n) => n + 1), [])];
}

/** Die Einstellungen des Archivs (am Konto). */
function useArchive(): ArchiveSettings {
  const [text] = useRemembered(ARCHIVE_PREF, '');
  return useMemo(() => readSettings(text), [text]);
}

const archivedIn = (settings: ArchiveSettings, key: string): boolean =>
  settings.areaId !== null && (settings.mode === 'all' || settings.chosen.includes(key));

/**
 * Was noch fehlt, damit SMS hier ankommen: die SMS-App sein, Kontakte lesen dürfen — und
 * Google Messages ohne Czat (RCS): wer dort RCS hatte, dessen Nummer ist bei Google noch
 * angemeldet, und Nachrichten anderer RCS-Nutzer gehen dorthin statt als SMS hierher.
 */
function Setup({ status, onChanged }: { status: PhoneStatus; onChanged: () => void }) {
  const t = useT();
  const [asked, setAsked] = useState(false);
  const [rcsSeen, setRcsSeen] = useRemembered('sms.rcs', '');
  const rcs = status.defaultSms && status.otherSms && rcsSeen !== 'seen';
  if (status.defaultSms && status.contacts && !rcs) return null;
  return (
    <section className="ph-setup" aria-label={t('phoneSms.setup.title')}>
      {!status.defaultSms && (
        <>
          <p>{rich(t('phoneSms.setup.notDefault'), { b: (s) => <strong>{s}</strong> })}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" onClick={() => void Phone.requestDefault().then((r) => { setAsked(!r.defaultSms); onChanged(); }).catch((e: unknown) => toast(e instanceof Error ? e.message : t('common.failed')))}>
              {t('phoneSms.setup.makeDefault')}
            </button>
            {asked && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => void Phone.openSettings()}>{t('phoneSms.setup.appSettings')}</button>}
          </div>
          {asked && (
            <p>
              {t('phoneSms.setup.refused')}
            </p>
          )}
        </>
      )}
      {rcs && (
        <>
          <p>
            {rich(t('phoneSms.setup.rcs'), { b: (s) => <strong>{s}</strong> })}
          </p>
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setRcsSeen('seen')}>{t('phoneSms.setup.understood')}</button>
          </div>
        </>
      )}
      {!status.contacts && (
        <>
          <p>{t('phoneSms.setup.noContacts')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-quiet" onClick={() => void Phone.requestContacts().then(onChanged).catch(() => undefined)}>{t('phoneSms.setup.allowContacts')}</button>
          </div>
        </>
      )}
    </section>
  );
}

/* -- Was zuletzt geladen war ------------------------------------------------------------------- */

/*
 * Zurück zur Liste oder wieder in ein Gespräch: was zuletzt da war, steht sofort da,
 * das Frische kommt danach. Ohne das wartete jede Rückkehr auf das Telefon.
 */
let threadsSeen: readonly NativeThread[] | null = null;
const pagesSeen = new Map<string, ThreadPage>();

/** Wie ein Gespräch heisst: die Namen aus dem Adressbuch, sonst die Nummern. */
const titleOf = (th: NativeThread): string =>
  th.addresses.length === 0 ? t('phoneSms.noNumber') : th.addresses.map((a, i) => th.names?.[i] ?? phoneShown(a)).join(', ');

/* -- Die Gespräche --------------------------------------------------------------------------- */

type SearchHit = Awaited<ReturnType<typeof Phone.search>>['hits'][number];

/** Die nicht gesendeten (in einem Gespräch oder überall) löschen — nach einer Frage. `true`: gelöscht. */
async function dropUnsent(count: number, threadId?: string): Promise<boolean> {
  const sure = await ask({
    title: threadId === undefined ? t('phoneSms.unsent.askAll', { count }) : t('phoneSms.unsent.askHere', { count }),
    body: t('phoneSms.unsent.body'),
    confirm: t('common.delete'),
    danger: true
  });
  if (!sure) return false;
  try {
    const { deleted } = await Phone.dropUnsent({ before: Date.now() - UNSENT_AGE, ...(threadId === undefined ? {} : { threadId }) });
    toast(deleted === 1 ? t('phoneSms.unsent.deletedOne') : t('phoneSms.unsent.deleted', { count: deleted }));
    return true;
  } catch (e) {
    toast(e instanceof Error ? e.message : t('phoneSms.unsent.failed'));
    return false;
  }
}

/** Wie viele nicht gesendete es gibt (älter als {@link UNSENT_AGE}) — in einem Gespräch oder überall. */
function useUnsent(threadId?: string): [number, () => void] {
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void Phone.unsent({ before: Date.now() - UNSENT_AGE, ...(threadId === undefined ? {} : { threadId }) })
      .then((r) => { if (alive) setCount(r.count); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [threadId, tick]);
  return [count, useCallback(() => setTick((n) => n + 1), [])];
}

/** Eine Zeile, die sich lange drücken lässt (rechte Maustaste): „später antworten" an oder ab. */
function PressRow({ id, onLong, children }: { id: string; onLong: () => void; children: ReactNode }) {
  const press = usePress(onLong, () => undefined);
  return <li data-row={id} {...press}>{children}</li>;
}

/** Das Zeichen „später antworten" setzen oder nehmen — mit einem Weg zurück, denn lange drücken geschieht auch aus Versehen. */
function switchAnswer(threadId: string): void {
  const on = !toAnswer(threadId);
  setToAnswer(threadId, on);
  toast(t(on ? 'phoneSend.answer.marked' : 'phoneSend.answer.cleared'), { action: { label: t('phoneSend.answer.undo'), run: () => setToAnswer(threadId, !on) } });
}

function Threads({ who }: { who: Who | null }) {
  const t = useT();
  const [threads, setThreads] = useState<readonly NativeThread[] | null>(threadsSeen);
  const [failed, setFailed] = useState<string | null>(null);
  const [unsent, refreshUnsent] = useUnsent();
  const outgoing = useUnsentList();
  const answer = useToAnswer();
  const [status, refreshStatus] = useStatus();
  const [muted, refreshMutes] = useMutes();
  const [modeText, setModeText] = useRemembered('sms.search', 'osoby');
  const mode: SearchMode = isMode(modeText) ? modeText : 'osoby';
  const [query, setQuery] = useState(() => placeQuery('threads'));
  const [hits, setHits] = useState<readonly SearchHit[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const lines = usePhoneLines();
  const contacts = useContactIndex(who);
  const { groupRules, threadRules, ready } = useLineRules();
  const settled = rulesSettled(who, ready, groupRules, contacts);
  const groupsOf = useNumberGroups(who);
  const more = useButtonMenu();
  const top = useBarHeight();
  useCrumbs([]);

  const load = useCallback(async () => {
    try {
      const { threads: fresh } = await Phone.threads({ limit: 2000 });
      threadsSeen = fresh;
      setThreads(fresh);
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('phoneSms.list.loadFailed'));
    }
  }, [t]);
  useEffect(() => { void load(); }, [load]);
  useChanged(() => { void load(); refreshMutes(); refreshUnsent(); outgoing.reload(); });

  /* Welche Karte jedes Gespräch nimmt — nur, was nicht die des Telefons ist, steht in der Zeile (mit dem Zeichen, warum). */
  const lineOf = useMemo(() => {
    const out = new Map<string, { name: string; subId: number; choice: LineChoice }>();
    if (lines.length < 2) return out;
    for (const th of threads ?? []) {
      const choice = chooseLine({ peers: th.addresses, lines, contacts, groupRules, threadRules, defaultSub: status?.defaultSubId ?? null });
      if (choice.line !== null && (choice.why === 'thread' || choice.why === 'group')) {
        out.set(th.threadId, { name: lineName(choice.line), subId: choice.line.subId, choice });
      }
    }
    return out;
  }, [threads, lines, contacts, groupRules, threadRules, status]);

  /* Antworten aus der Meldung nehmen dieselbe Karte — das Telefon erfährt die Regeln je Gespräch. */
  const pushed = useRef('');
  useEffect(() => {
    if (threads === null || lines.length < 2 || !settled) return;
    const subs: Record<string, number> = {};
    for (const th of threads) subs[th.threadId] = lineOf.get(th.threadId)?.subId ?? -1;
    const text = JSON.stringify(subs);
    if (text === pushed.current) return;
    pushed.current = text;
    void Phone.threadSubs({ subs }).catch(() => undefined);
  }, [threads, lineOf, lines, settled]);

  const q = query.trim();
  const shown = useMemo(
    () => (threads ?? []).filter((th) => conversationMatches(mode, q, titleOf(th), th.addresses)),
    [threads, q, mode]
  );

  /* In der Treffer-Suche: während des Tippens, kurz nach dem letzten Zeichen. */
  useEffect(() => {
    if (mode !== 'tresc' || q.length < 2) { setHits(null); return undefined; }
    let alive = true;
    const timer = window.setTimeout(() => {
      void Phone.search({ query: q, limit: 200 })
        .then((r) => { if (alive) setHits(r.hits); })
        .catch(() => { if (alive) setHits([]); });
    }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [mode, q]);

  const byId = useMemo(() => new Map((threads ?? []).map((th) => [th.threadId, th])), [threads]);

  /*
   * 2026-12-26 — OBEN STEHT, WAS NOCH OFFEN IST: zuerst „później odpowiedzieć", dann, was geschrieben und nicht
   * gesendet ist. Beim Suchen nicht: dann zählt nur, was passt.
   */
  const open = q !== '' ? [] : [
    ...shown.filter((th) => answer[th.threadId] !== undefined),
    ...shown.filter((th) => answer[th.threadId] === undefined && draftOf(`thread:${th.threadId}`) !== null)
  ];
  const rest = open.length === 0 ? shown : shown.filter((th) => !open.includes(th));
  const newDraft = q === '' ? draftOf('new') : null;

  /* Zurück aus einem Gespräch: dieselbe Stelle, dieselbe Suche (`listPlace.ts`). */
  const inText = mode === 'tresc' && q.length >= 2;
  const place = useListPlace('threads', query, inText ? hits !== null : threads !== null, inText ? hits : threads);

  /*
   * SPRAWDŹ: SMS holt man nicht ab — das Netz bringt sie, und diese App schreibt sie auf. Neu
   * gelesen wird alles, angekündigte MMS werden noch einmal geladen, und es kommt zur Sprache,
   * was Nachrichten wegnehmen kann (eine andere SMS-App, Czat in Google Messages).
   */
  const recheck = async () => {
    setChecking(true);
    try {
      const said = await Phone.recheck();
      await load();
      refreshStatus();
      if (!said.defaultSms) toast(t('phoneSms.check.notDefault'));
      else toast([
        said.mmsRetried > 0 ? t('phoneSms.check.mmsRetried', { count: said.mmsRetried }) : t('phoneSms.check.ok'),
        said.otherSms ? t('phoneSms.check.otherSms') : ''
      ].filter(Boolean).join(' '));
    } catch (e) {
      toast(e instanceof Error ? e.message : t('common.failed'));
    } finally {
      setChecking(false);
    }
  };

  /* Bez konta (offline, wylogowany) SMS działają — archiwum, pliki i reguły numerów dopiero po zalogowaniu. */
  const account = (label: string) => (who === null ? t('phoneSms.menu.afterSignIn', { label }) : label);
  const searchUpdate = useUpdateSearch();
  const items: MenuItem[] = [
    { label: t('phoneSms.menu.check'), icon: 'refresh', disabled: checking, onSelect: () => void recheck() },
    { label: account(t('phoneSms.menu.archive')), icon: 'archive', disabled: who === null, onSelect: () => { window.location.hash = viewPath('sms', 'archiwum'); } },
    { label: account(t('phoneShare.view.title')), icon: 'link', disabled: who === null, onSelect: () => { window.location.hash = viewPath('sms', 'pliki'); } },
    { label: account(t('phoneLines.title')), icon: 'phone', disabled: who === null, onSelect: () => { window.location.hash = viewPath('sms', 'numery'); } },
    { label: t('phoneSend.title'), icon: 'send', onSelect: () => { window.location.hash = viewPath('sms', OUTGOING); } },
    { label: t('phoneSms.blocked.title'), icon: 'ban', onSelect: () => setBlockedOpen(true) },
    ...(searchUpdate !== null ? [{ label: t('device.update.search'), icon: 'refresh' as const, onSelect: () => void searchUpdate() }] : []),
    ...(unsent > 0 ? [{
      label: t('phoneSms.menu.dropUnsent', { count: unsent }), icon: 'trash' as const, danger: true,
      onSelect: () => void dropUnsent(unsent).then((done) => { if (done) { refreshUnsent(); outgoing.reload(); void load(); } })
    }] : [])
  ];

  const row = (th: NativeThread) => {
    const title = titleOf(th);
    const line = lineOf.get(th.threadId);
    /* 2026-11-09 — was im Feld liegen blieb, steht statt der letzten Nachricht da. */
    const draft = draftOf(`thread:${th.threadId}`);
    return (
      <PressRow key={th.threadId} id={th.threadId} onLong={() => switchAnswer(th.threadId)}>
        <a className={cls('ch-item', th.unread > 0 && 'is-unread', place.opened === th.threadId && 'ph-was-open')} href={viewPath('sms', th.threadId)}
          onClick={() => place.open(th.threadId)}>
          <Avatar seed={th.addresses.map(phoneKey).join(',') || th.threadId} name={title} icon={avatarIcon(title, th.addresses.length)} />
          <span className="ch-item-main">
            <span className="ch-item-top">
              <strong className="ch-item-title">{title}</strong>
              {th.addresses.length === 1 && <GroupsBeside groups={groupsOf(th.addresses[0])} />}
              <time className="ch-item-time" dateTime={new Date(th.date).toISOString()}>{listTime(new Date(th.date).toISOString())}</time>
            </span>
            <span className="ch-item-bottom">
              {draft !== null
                ? <span className="ch-item-sub"><span className="ph-draft">{t('phoneSms.list.draft')}</span> {draft.text}</span>
                : <span className="ch-item-sub">{th.error ? '⚠ ' : ''}{th.attachment && th.snippet === '' ? t('phoneSms.list.photo') : th.snippet}</span>}
              {line !== undefined && (
                <span className="ph-item-line" title={t('phoneSms.list.fromNumber', { name: line.name, why: whyText(line.choice) })} data-why={line.choice.why}>
                  <Icon name={whyIcon(line.choice.why)} />{line.name}
                </span>
              )}
              {answer[th.threadId] !== undefined && <span className="ph-item-answer"><Icon name="reply" />{t('phoneSend.answer.tag')}</span>}
              {muted[th.threadId] !== undefined && <span className="ch-item-muted"><Icon name="bell-off" label={t('phoneChat.head.muted')} /></span>}
              {th.unread > 0 && <span className="ch-badge" aria-label={t('phoneSms.list.unread', { count: th.unread })}>{th.unread}</span>}
            </span>
          </span>
        </a>
      </PressRow>
    );
  };

  return (
    <div className="ph-chats" style={barStyle(top)} ref={place.list}>
      <PageHeader title={t('phoneSms.title')} />
      {status !== null && <Setup status={status} onChanged={refreshStatus} />}
      <div className="ph-bar" role="search">
        <label className="ch-side-search ph-search-pill">
          <Icon name="search" />
          <select value={mode} aria-label={t('phoneSms.list.searchIn')} onChange={(e) => setModeText(e.target.value)}>
            {(Object.keys(SEARCH) as SearchMode[]).map((m) => <option key={m} value={m}>{SEARCH[m].label}</option>)}
          </select>
          <input type="search" value={query} placeholder={SEARCH[mode].placeholder} aria-label={SEARCH[mode].placeholder}
            inputMode={mode === 'numery' ? 'tel' : 'search'} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <a className="ch-icon-btn ph-bar-new" href={viewPath('sms', 'nowa')} onClick={() => place.open('')} aria-label={t('phoneSms.newMessage')} title={t('phoneSms.newMessage')}><Icon name="compose" /></a>
        <button type="button" className="ch-icon-btn" aria-label={t('phoneSms.list.more')} title={t('common.more')} aria-haspopup="menu" aria-expanded={more.open !== null}
          onClick={(e) => more.toggle(e.currentTarget)}>
          <Icon name="more" />
        </button>
        {more.open !== null && <PopMenu anchor={{ rect: more.open.rect }} from={more.open.from} label={t('phoneSms.title')} items={items} onClose={more.close} />}
      </div>
      {failed !== null && <p className="ch-bar is-error" role="alert">{failed}</p>}
      {threads === null && failed === null && <Loading label={t('phoneSms.list.loading')} />}
      {q === '' && <OutgoingBar unsent={outgoing.unsent?.length ?? 0} />}

      {inText ? (
        hits === null ? <Loading label={t('phoneSms.list.searching')} lines={2} />
          : hits.length === 0 ? <p className="wk-empty">{t('phoneSms.list.noHits')}</p>
          : (
            <ul className="ch-list ph-chat-list" aria-label={t('phoneSms.list.hits')}>
              {hits.map((h) => {
                const thread = byId.get(h.threadId);
                const title = thread !== undefined ? titleOf(thread) : h.address === null ? 'MMS' : phoneShown(h.address);
                return (
                  <li key={h.id} data-row={h.id}>
                    <a className={cls('ch-item', place.opened === h.id && 'ph-was-open')} href={viewPath('sms', h.threadId)} onClick={() => place.open(h.id)}>
                      <Avatar seed={h.address ?? h.threadId} name={title} icon={avatarIcon(title, thread?.addresses.length ?? 1)} />
                      <span className="ch-item-main">
                        <span className="ch-item-top">
                          <strong className="ch-item-title">{title}</strong>
                          <time className="ch-item-time">{listTime(new Date(h.date).toISOString())}</time>
                        </span>
                        <span className="ch-item-bottom"><span className="ch-item-sub">{around(h.snippet, q)}</span></span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )
      ) : threads !== null && (
        shown.length === 0
          ? <p className="wk-empty">{q === '' ? t('phoneSms.list.empty') : t('phoneContacts.app.noMatch')}</p>
          : (
            <>
              {(open.length > 0 || newDraft !== null) && (
                <section className="ph-open" aria-label={t('phoneSend.answer.section')}>
                  <h2 className="ph-open-head">{t('phoneSend.answer.section')}</h2>
                  <ul className="ch-list ph-chat-list">
                    {newDraft !== null && (
                      <li data-row="new">
                        <a className="ch-item" href={viewPath('sms', 'nowa')} onClick={() => place.open('new')}>
                          <Avatar seed="new" name={t('phoneSms.newMessage')} icon="compose" />
                          <span className="ch-item-main">
                            <span className="ch-item-top"><strong className="ch-item-title">{t('phoneSms.newMessage')}</strong></span>
                            <span className="ch-item-bottom"><span className="ch-item-sub"><span className="ph-draft">{t('phoneSms.list.draft')}</span> {newDraft.text}</span></span>
                          </span>
                        </a>
                      </li>
                    )}
                    {open.map(row)}
                  </ul>
                </section>
              )}
              <ul className="ch-list ph-chat-list">{rest.map(row)}</ul>
            </>
          )
      )}

      {blockedOpen && <BlockedList onClose={() => setBlockedOpen(false)} />}
    </div>
  );
}

/** ZABLOKOWANE — im Telefon (auch aus der Telefon-App) und hier; einzeln wieder frei. */
function BlockedList({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [list, setList] = useState<{ numbers: readonly string[]; system: boolean } | null>(null);
  const load = useCallback(() => { void Phone.blocked().then(setList).catch(() => setList({ numbers: [], system: false })); }, []);
  useEffect(() => { load(); }, [load]);
  const free = async (number: string) => {
    if (!await ask({ title: t('phoneSms.blocked.unblockAsk', { number: phoneShown(number) }), body: t('phoneSms.blocked.unblockBody'), confirm: t('phoneSms.blocked.unblock') })) return;
    await Phone.unblock({ number }).catch(() => toast(t('phoneSms.blocked.unblockFailed')));
    load();
  };
  return (
    <Modal title={t('phoneSms.blocked.title')} onClose={onClose}>
      {list === null && <Loading label={t('common.loading')} lines={1} />}
      {list !== null && list.numbers.length === 0 && <p className="wk-empty">{t('phoneSms.blocked.empty')}</p>}
      {list !== null && list.numbers.length > 0 && (
        <ul className="ph-blocked">
          {list.numbers.map((n) => (
            <li key={n}>
              <span>{phoneShown(n)}</span>
              <button type="button" className="wk-link-btn" onClick={() => void free(n)}>{t('phoneSms.blocked.unblock')}</button>
            </li>
          ))}
        </ul>
      )}
      {list !== null && !list.system && (
        <p className="ch-compose-line">{t('phoneSms.blocked.notSystem')}</p>
      )}
    </Modal>
  );
}

/* -- Ein Gespräch ---------------------------------------------------------------------------- */

const PAGE = 60;

/*
 * DAS GESPRÄCH WIE EINE ROZMOWA: der Kopf steht (zurück, wer, die eigene Nummer, das
 * Archiv, Anrufen, Lupe, ⋮), nur der Verlauf rollt, unten das Feld. Es füllt das Fenster
 * unter der Kopfleiste — kein Rand unter dem Feld für die Leiste des Telefons.
 */
function Thread({ threadId, who }: { threadId: string; who: Who | null }) {
  const t = useT();
  const [page, setPage] = useState<ThreadPage | null>(pagesSeen.get(threadId) ?? null);
  /* Aus „Napisz SMS" oder einer anderen App mit Text (`?tekst=`): er steht schon im Feld. */
  const [initial] = useState(() => hashQuery().get('tekst') ?? '');
  const [unsentHere, refreshUnsentHere] = useUnsent(threadId);
  const [failed, setFailed] = useState<string | null>(null);
  const [status] = useStatus();
  const [muted, refreshMutes] = useMutes();
  const [olderBusy, setOlderBusy] = useState(false);
  const [planned, setPlanned] = useState<readonly ScheduledEntry[]>([]);
  const [search, setSearch] = useState('');
  const [follow, setFollow] = useState(0);
  /* 2026-12-26 — der Text einer nicht gesendeten zurück ins Feld. */
  const [insert, setInsert] = useState<{ readonly text: string } | null>(null);
  const marked = useToAnswer()[threadId] !== undefined;
  const [dialog, setDialog] = useState<'mute' | 'block' | null>(null);
  /* 2026-12-06 — „Multimedia, pliki i linki" (wie im Chat). */
  const [shelfOpen, setShelfOpen] = useState(false);
  /* Was beim Öffnen neu (ungelesen) war — dorthin geht der Verlauf. Einmal, beim ersten frischen Laden (danach ist es gelesen). */
  const [firstNew, setFirstNew] = useState<string | null | undefined>(undefined);
  const opened = useRef(false);
  const lines = usePhoneLines();
  const contacts = useContactIndex(who);
  const { groupRules, threadRules, setThreadRule, ready } = useLineRules();
  /* Solange die Regeln nicht da sind (offline, die ersten Augenblicke), gilt die Karte, die sich das Telefon gemerkt hat. */
  const settled = rulesSettled(who, ready, groupRules, contacts);
  const held = useHeldSub(threadId);
  const settings = useArchive();
  const top = useBarHeight();
  useRoomFrame();
  useCrumbs([]);

  const messages = page?.messages ?? null;
  const peers = useMemo(() => page?.peers ?? [], [page]);
  const names = useMemo(() => new Map(Object.entries(page?.names ?? {})), [page]);
  const title = peers.length === 0 ? (page === null ? '' : t('phoneSms.title')) : peers.map((p) => nameOf(names, p)).join(', ');
  const single = peers.length === 1 ? peers[0] : null;
  const group = peers.length > 1;
  const key = conversationKey(peers);
  const archived = archivedIn(settings, key);
  const isMuted = muted[threadId] !== undefined;
  const contact: Contact | undefined = single === null ? undefined : contacts.get(phoneKey(single));

  useEffect(() => { if (page !== null) pagesSeen.set(threadId, page); }, [threadId, page]);

  /* Was für dieses Gespräch geplant ist (hier oder aus dem Browser) und noch nicht gesendet. */
  const loadPlanned = useCallback(async () => {
    const { entries } = await Phone.scheduled();
    setPlanned(entries.filter((e) => e.threadId === threadId && e.state !== 'sent').sort((a, b) => a.sendAt - b.sendAt));
  }, [threadId]);

  const load = useCallback(async () => {
    try {
      const fresh = await Phone.messages({ threadId, limit: PAGE });
      if (!opened.current) {
        opened.current = true;
        setFirstNew(fresh.messages.find((m) => m.box === 'in' && !m.read)?.id ?? null);
      }
      setPage((had) => {
        if (had === null || had.messages.length === 0) return fresh;
        /* Was weiter oben schon geladen war, bleibt. */
        const newest = new Set(fresh.messages.map((m) => m.id));
        const first = fresh.messages[0]?.date ?? Infinity;
        const kept = had.messages.filter((m) => !newest.has(m.id) && m.date < first);
        return { ...fresh, messages: [...kept, ...fresh.messages], more: kept.length > 0 ? had.more : fresh.more };
      });
      setFailed(null);
      await loadPlanned().catch(() => undefined);
      await Phone.markRead({ threadId }).catch(() => undefined);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('phoneSms.thread.loadFailed'));
    }
  }, [threadId, loadPlanned, t]);

  useEffect(() => {
    setSearch('');
    void load();
    void Phone.viewing({ threadId });
    return () => { void Phone.viewing({ threadId: null }); };
  }, [threadId, load]);

  useChanged((changed) => { if (changed === null || changed === threadId) { void load(); refreshUnsentHere(); } });

  const loadOlder = async () => {
    if (messages === null || messages.length === 0 || olderBusy) return;
    setOlderBusy(true);
    try {
      const fresh = await Phone.messages({ threadId, before: messages[0].date, limit: PAGE });
      setPage((had) => {
        if (had === null) return had;
        const known = new Set(had.messages.map((m) => m.id));
        return { ...had, messages: [...fresh.messages.filter((m) => !known.has(m.id)), ...had.messages], more: fresh.more };
      });
    } catch {
      toast(t('phoneSms.thread.olderFailed'));
    } finally {
      setOlderBusy(false);
    }
  };

  /* Die Karte: gewählt, nach Gruppe, wo zuletzt etwas kam, die des Telefons. */
  const lastSub = useMemo(() => [...(messages ?? [])].reverse().find((m) => m.box === 'in' && m.subId !== null)?.subId ?? null, [messages]);
  const choice = useMemo(() => chooseLine({ peers, lines, contacts, groupRules, threadRules, lastSub: settled ? lastSub : held ?? lastSub, defaultSub: status?.defaultSubId ?? null }),
    [peers, lines, contacts, groupRules, threadRules, lastSub, status, settled, held]);
  const sub = choice.line?.subId ?? status?.defaultSubId ?? null;

  /* Antworten aus der Meldung nehmen dieselbe Karte. */
  useEffect(() => {
    if (lines.length < 2 || choice.line === null || !settled || messages === null) return;
    void Phone.threadSubs({ subs: { [threadId]: choice.why === 'default' ? -1 : choice.line.subId } }).catch(() => undefined);
  }, [threadId, choice, lines, settled, messages]);

  /* Bearbeiten: erst steht der Text im Feld (und als Entwurf), dann geht die nicht gesendete fort. */
  const editUnsent = useCallback((m: NativeMessage) => {
    setInsert({ text: m.body });
    void Phone.remove({ id: m.id }).catch(() => undefined).then(() => load());
  }, [load]);

  const items: SmsItem[] = useMemo(() => (messages ?? []).map((m) => itemOf(m, names, group, lines, () => void load(), editUnsent)), [messages, names, group, lines, load, editUnsent]);

  const cancelPlanned = async (id: string) => {
    if (!await ask({ title: t('phoneSms.thread.cancelAsk'), confirm: t('phoneSms.thread.cancel'), danger: true })) return;
    const { removed } = await Phone.unschedule({ id });
    if (!removed) toast(t('phoneSms.thread.onItsWay'));
    await loadPlanned();
  };

  const toggleArchive = () => {
    if (who === null) return;
    const on = !settings.chosen.includes(key);
    saveSettings({ ...settings, chosen: on ? [...settings.chosen, key] : settings.chosen.filter((k) => k !== key) });
    toast(on ? t('phoneSms.thread.archiveOn') : t('phoneSms.thread.archiveOff'));
    if (on) void archiveNow(who, pluginSource).catch(() => undefined);
  };

  /*
    „Dodaj do archiwum" im Kopf (2026-11-09): diese Rozmowa kommt hinein, ein Tipp. Gibt es noch
    kein Archiv, beginnt es mit ihr allein (nur wybrane rozmowy, bei der eigenen Person) — wer alle
    will, stellt es unter Archiwum um.
  */
  const addToArchive = () => {
    if (who === null) return;
    const fresh = settings.areaId === null;
    if (settings.areaId !== null && settings.mode === 'all') return;
    saveSettings({ ...settings, mode: 'chosen', chosen: [...new Set([...settings.chosen, key])] });
    toast(fresh ? t('phoneSms.thread.archiveStarted') : t('phoneSms.thread.archiveOn'));
    void archiveNow(who, pluginSource).catch((e: unknown) => toast(e instanceof Error && e.message !== '' ? e.message : t('phoneArchive.setup.failed')));
  };

  const block = async (alsoArchive: boolean) => {
    try {
      const done = await Phone.block({ numbers: peers, threadId });
      let dropped = 0;
      if (alsoArchive && settings.areaId !== null && who !== null) {
        dropped = await dropConversation(await openArea(who, settings.areaId), key).catch(() => 0);
        if (settings.chosen.includes(key)) saveSettings({ ...settings, chosen: settings.chosen.filter((k) => k !== key) });
      }
      toast([
        done.system ? t('phoneSms.thread.blocked') : t('phoneSms.thread.blockedApp'),
        dropped > 0 ? t('phoneSms.thread.blockedArchive') : ''
      ].filter(Boolean).join(' '));
      window.location.hash = viewPath('sms');
    } catch (e) {
      toast(e instanceof Error ? e.message : t('phoneSms.thread.blockFailed'));
    }
  };

  const remove = async () => {
    const yes = await ask({
      title: t('phoneSms.thread.removeAsk'),
      body: t('phoneSms.thread.removeBody'),
      confirm: t('common.delete'), danger: true
    });
    if (!yes) return;
    try {
      await Phone.deleteThread({ threadId });
      toast(t('phoneSms.thread.removed'));
      window.location.hash = viewPath('sms');
    } catch (e) {
      toast(e instanceof Error ? e.message : t('phoneSms.unsent.failed'));
    }
  };

  const menu: MenuItem[] = [
    { label: t('phoneSend.answer.menu'), icon: 'reply', checked: marked, onSelect: () => switchAnswer(threadId) },
    { label: t('chat.shelf.menu'), icon: 'image', onSelect: () => setShelfOpen(true) },
    /* Kontakty z recreatio i archiwum potrzebują konta — bez niego (offline, wylogowany) tylko to, co robi telefon. */
    ...(who === null ? []
      : contact !== undefined
        ? [{ label: t('phoneSms.thread.contact', { name: contact.name }), icon: 'user' as const, onSelect: () => { window.location.hash = viewPath('contacts', contact.id); } }]
        : single !== null && /\d/.test(single)
          ? [{ label: t('phoneSms.thread.addContact'), icon: 'plus' as const, onSelect: () => { window.location.hash = `${viewPath('contacts', 'nowy')}?numer=${encodeURIComponent(single)}`; } }]
          : []),
    isMuted
      ? { label: t('phoneSms.thread.unmute'), icon: 'bell', onSelect: () => void Phone.mute({ threadId, until: -1 }).then(refreshMutes) }
      : { label: t('phoneSms.thread.mute'), icon: 'bell-off', onSelect: () => setDialog('mute') },
    who === null
      ? { label: t('phoneSms.menu.afterSignIn', { label: t('phoneSms.menu.archive') }), icon: 'archive', disabled: true, onSelect: () => undefined }
      : settings.areaId === null
        ? { label: t('phoneSms.thread.archiveNotOn'), icon: 'archive', disabled: true, onSelect: () => undefined }
        : settings.mode === 'all'
          ? { label: t('phoneSms.thread.archiveAll'), icon: 'archive', disabled: true, onSelect: () => undefined }
          : { label: t('phoneSms.thread.archiveThis'), icon: 'archive', checked: archived, onSelect: toggleArchive },
    ...(unsentHere > 0 ? [{
      label: t('phoneSms.thread.dropUnsent', { count: unsentHere }), icon: 'trash' as const, danger: true,
      onSelect: () => void dropUnsent(unsentHere, threadId).then((done) => { if (done) { refreshUnsentHere(); void load(); } })
    }] : []),
    { label: t('phoneSms.thread.block'), icon: 'ban', danger: true, onSelect: () => setDialog('block') },
    { label: t('phoneSms.thread.remove'), icon: 'trash', danger: true, onSelect: () => void remove() }
  ];

  const numbers = peers.some((p) => names.has(p)) ? peers.map(phoneShown).join(', ') : null;
  const subtitle = (
    <>
      <LineChip lines={lines} choice={choice} onChoose={(l) => setThreadRule(peers, l === null ? null : lineKeyOf(l))} />
      <ArchiveMark on={archived} onAdd={who === null || peers.length === 0 ? undefined : addToArchive} />
      {single !== null && <Connections number={single} who={who} named={contact !== undefined} />}
      {marked && (
        <button type="button" className="ph-item-answer" title={t('phoneSend.answer.clear')} onClick={() => switchAnswer(threadId)}>
          <Icon name="reply" />{t('phoneSend.answer.tag')}
        </button>
      )}
      {numbers !== null && <span className="ph-head-numbers">{numbers}</span>}
    </>
  );

  return (
    <div className="ch-room ph-room" style={barStyle(top)}>
      <SmsHeader back={viewPath('sms')} title={title} seed={peers.map(phoneKey).join(',') || threadId} group={group}
        sub={subtitle} menu={menu} search={search} onSearch={setSearch} call={single !== null && /\d/.test(single) ? single : null} muted={isMuted}
        person={contact === undefined ? null : personRef('contact', contact.id)} />

      <SmsLog items={messages === null ? null : items} failed={failed} title={title} group={group} search={search} follow={follow}
        more={page?.more === true} onEarlier={() => void loadOlder()} place={`thread:${threadId}`} lasting firstNew={firstNew}
        shelf={{ open: shelfOpen, onClose: () => setShelfOpen(false) }}
        pickActions={(chosen, done) => <ForwardButton chosen={chosen} done={done} />}
        tail={planned.length === 0 ? undefined : planned.map((p) => {
          const notSent = p.state === 'failed';
          const meta = notSent ? (p.error !== undefined ? t('phoneSms.planned.failedWhy', { error: p.error }) : t('phoneSms.planned.failed')) : p.state === 'sending' ? t('phoneSms.planned.sending') : t('phoneSms.planned.at', { when: aheadWhen(p.sendAt) });
          return (
            <PlannedRow key={p.id} text={p.body} failed={notSent} meta={p.outboxId !== undefined ? t('phoneSms.planned.fromBrowser', { meta }) : meta}
              tools={p.state === 'scheduled' ? <button type="button" className="wk-link-btn wk-danger-link" onClick={() => void cancelPlanned(p.id)}>{t('phoneSms.thread.cancel')}</button>
                : notSent && p.outboxId === undefined ? <button type="button" className="wk-link-btn" onClick={() => void Phone.forgetScheduled({ id: p.id }).then(loadPlanned)}>{t('phoneSms.planned.hide')}</button>
                : undefined} />
          );
        })} />

      {peers.length > 0 && (
        <Composer to={peers} sub={sub} sims={status?.sims ?? []} who={who ?? undefined} initial={initial} draft={`thread:${threadId}`}
          disabled={status !== null && !status.defaultSms} insert={insert}
          onSent={() => {
            setFollow((n) => n + 1);
            void load();
            /* Das Zeichen bleibt, bis man es nimmt — gesendet ist noch nicht beantwortet. */
            if (marked) toast(t('phoneSend.answer.stillMarked'), { action: { label: t('phoneSend.answer.clear'), run: () => setToAnswer(threadId, false) } });
          }}
          onWrite={() => setFollow((n) => n + 1)}
          onScheduled={() => { setFollow((n) => n + 1); void loadPlanned(); }} />
      )}

      {dialog === 'mute' && <MuteDialog onClose={() => setDialog(null)} onMute={(until) => void Phone.mute({ threadId, until }).then(refreshMutes)} />}
      {dialog === 'block' && <BlockDialog title={title} archived={archived} onClose={() => setDialog(null)} onBlock={(also) => void block(also)} />}
    </div>
  );
}

/* -- Eine neue Nachricht ------------------------------------------------------------------------ */

function Compose({ who }: { who: Who | null }) {
  const t = useT();
  const query = useMemo(hashQuery, []);
  /*
    Mit Empfänger oder Text in der Adresse (Kontakty, Przekaż, eine andere App) steht alles in ihr —
    ohne das bleibt die Nachricht als Entwurf `new` (mit den Empfängern), solange die App offen ist.
  */
  const linked = query.has('do') || query.has('tekst') || query.has('sms');
  const [to, setTo] = useState<readonly string[]>(() => (linked
    ? (query.get('do') ?? '').split(',').map((n) => n.trim()).filter(Boolean)
    : draftOf('new')?.to ?? []));
  /* Przekaż — każda osobno: diese gehen einzeln hinaus, nach dem Text des Feldes. */
  const [many, setMany] = useState<readonly string[]>(() => query.getAll('sms').filter((s) => s.trim() !== ''));
  /*
    EINE NUMMER (aus Kontakty, aus einer anderen App — „Wyślij wiadomość"): gleich das Gespräch,
    nicht erst das Feld mit den Empfängern (2026-10-26). Gab es noch keins, ist es leer.
  */
  const [opening, setOpening] = useState(query.has('do') && to.length === 1);
  useEffect(() => {
    if (!query.has('do') || to.length !== 1) return undefined;
    let alive = true;
    void Phone.threadOf({ addresses: [to[0]] })
      .then(({ threadId }) => {
        if (!alive) return;
        const text = query.get('tekst');
        window.location.replace(`${viewPath('sms', threadId)}${text ? `?tekst=${encodeURIComponent(text)}` : ''}`);
      })
      .catch(() => { if (alive) setOpening(false); });
    return () => { alive = false; };
    // Nur beim Öffnen — nicht, wenn jemand im Feld Empfänger ändert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [typed, setTyped] = useState('');
  const [contacts, setContacts] = useState<readonly Contact[]>([]);
  const [separate, setSeparate] = useState(true);
  const [status] = useStatus();
  const lines = usePhoneLines();
  const index = useContactIndex(who);
  const { groupRules, threadRules, setThreadRule } = useLineRules();
  useCrumbs([{ label: t('phoneSms.newMessage'), href: null }]);

  useEffect(() => {
    if (who === null) return undefined;
    let alive = true;
    void contactsOf(who).then((list) => { if (alive) setContacts(list); }).catch(() => undefined);
    return () => { alive = false; };
  }, [who]);

  const names = useNames(to);
  const suggestions = useMemo(() => {
    const q = typed.trim();
    if (q.length < 2) return [];
    const out: { name: string; number: string; label: string | null }[] = [];
    for (const c of contacts) {
      if (!contactMatches(c, q)) continue;
      for (const p of c.phones) out.push({ name: c.name, number: p.number, label: p.label });
      if (out.length > 30) break;
    }
    return out;
  }, [typed, contacts]);

  const add = (number: string) => {
    const n = number.trim();
    if (n === '' || to.some((x) => phoneKey(x) === phoneKey(n))) { setTyped(''); return; }
    setTo([...to, n]);
    setTyped('');
  };

  /* Die Karte für diese Empfänger — wie im Gespräch (eine Gruppe mit eigener Nummer zuerst). */
  const choice = chooseLine({ peers: to, lines, contacts: index, groupRules, threadRules, defaultSub: status?.defaultSubId ?? null });

  if (opening) return <Loading label={t('phoneSms.compose2.opening')} />;
  return (
    <>
      <PageHeader title={t('phoneSms.newMessage')} />
      {status !== null && <Setup status={status} onChanged={() => undefined} />}
      <div className="wk-field">
        <span className="ph-to-head">
          {t('phoneSms.compose2.to')}
          {to.length > 0 && <LineChip lines={lines} choice={choice} onChoose={(l) => setThreadRule(to, l === null ? null : lineKeyOf(l))} />}
        </span>
        <div className="ph-to">
          {to.map((n) => (
            <span key={n} className="ph-chip">
              {names.get(n) ?? phoneShown(n)}
              <button type="button" aria-label={t('phoneSms.compose2.remove', { name: n })} onClick={() => setTo(to.filter((x) => x !== n))}>×</button>
            </span>
          ))}
          <input value={typed} inputMode="text" placeholder={to.length === 0 ? t('phoneSms.compose2.nameOrNumber') : t('phoneSms.compose2.addMore')} aria-label={t('phoneSms.compose2.recipient')}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ',') && typed.trim() !== '') { e.preventDefault(); add(suggestions[0]?.number ?? typed); }
              if (e.key === 'Backspace' && typed === '' && to.length > 0) setTo(to.slice(0, -1));
            }}
            onBlur={() => { if (/^[+\d][\d\s-]{2,}$/.test(typed.trim())) add(typed); }} />
        </div>
      </div>
      {suggestions.length > 0 && (
        <ul className="ph-suggest" aria-label={t('phoneContacts.json.short')}>
          {suggestions.map((s) => (
            <li key={`${s.name}:${s.number}`}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s.number)}>
                <span>{s.name}</span><small>{s.number}{s.label !== null ? ` · ${phoneLabelText(s.label)}` : ''}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {to.length > 1 && (
        <div className="wk-field" role="radiogroup" aria-label={t('phoneSms.compose2.how')}>
          <label className="wk-check"><input type="radio" checked={separate} onChange={() => setSeparate(true)} /><span>{t('phoneSms.compose2.separate')}</span></label>
          <label className="wk-check"><input type="radio" checked={!separate} onChange={() => setSeparate(false)} /><span>{t('phoneSms.compose2.asGroup')}</span></label>
        </div>
      )}
      {many.length > 0 && (
        <section className="ph-fwd" aria-label={t('phoneSms.compose2.forwardList')}>
          <p className="ph-fwd-head">{t('phoneSms.compose2.forwardHead', { count: many.length })}</p>
          <ol className="ph-fwd-list">
            {many.map((text, i) => (
              <li key={i}>
                <span className="ph-fwd-text">{text}</span>
                <button type="button" className="ch-icon-btn is-small" aria-label={t('phoneSms.compose2.forwardDrop', { n: i + 1 })} title={t('common.remove')}
                  onClick={() => setMany(many.filter((_, j) => j !== i))}><Icon name="x" /></button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="ph-compose-box">
        <Composer to={to} sub={choice.line?.subId ?? status?.defaultSubId ?? null} sims={status?.sims ?? []} separate={separate} who={who ?? undefined}
          draft={linked ? undefined : 'new'} draftTo={to} queue={many} onQueueSent={() => setMany((had) => had.slice(1))}
          disabled={status !== null && !status.defaultSms} initial={query.get('tekst') ?? ''}
          onSent={(threadId) => {
            if (to.length > 1 && separate) {
              toast(t('phoneSms.compose2.sentMany', { count: to.length }));
              window.location.hash = viewPath('sms');
            } else {
              window.location.hash = viewPath('sms', threadId);
            }
          }}
          onScheduled={(threads) => { window.location.hash = threads.length === 1 ? viewPath('sms', threads[0]) : viewPath('sms'); }} />
      </div>
    </>
  );
}
