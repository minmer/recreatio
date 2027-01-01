/**
 * 2026-11-22 — `#/workspace/klasa/<klasse>/<baza>`: DIE SEITE EINER KLASSE. Hierher führt der QR-Code, den die Lehrerin zeigt
 * (`ClassesTab.tsx`), und hierher kommt ein Schüler jeden Tag zurück.
 *
 * Wer kommt, und was er sieht:
 *   - ohne Konto, mit dem Code: DREI WEGE — „Załóż konto" (empfohlen: die Fortschritte auf jedem Gerät; danach die kleine
 *     Werkstatt), „Mam już konto" (anmelden und beitreten), „Bez konta" (nur Name: eine Person des Links mit einem eigenen
 *     Link — der ist der Schlüssel, er wird gezeigt, um ihn zu behalten);
 *   - ohne Konto, als Person der Klasse (ihr Link): gleich die Karte;
 *   - mit Konto, Schüler: die Karte (und eine Lekcja, die gerade läuft); noch nicht drin, aber mit Code: „Dołącz";
 *   - mit Konto, Lehrerin: wohin sie die Klasse führt.
 *
 * Die Karte ist der Baustein „Widok" der Seiten (Krajobraz, `viewViews.tsx`) — derselbe für Konto und Person ohne Konto
 * (`pageLearner.tsx`); die Antworten gehen in die Klasse.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { keptFirst, NotKept, type From } from '../../core/copies';
import { rich, useT } from '../../core/i18n';
import { forgetKeys, keysFor } from '../../core/ringOf';
import { useMe } from '../../core/me';
import { signIn, WorkspaceError, type Who } from '../../core/session';
import { heldLinks } from '../../links/linkKeep';
import { linkSecrets, redeemLink, showLink, type LinkInfo } from '../../links/linkAccess';
import { createLinkPerson } from '../../links/linkPerson';
import { LinkClauses } from '../../links/JoinLink';
import { partSize } from '../../pages/part';
import { PersonProvider, usePerson } from '../../pages/pagePerson';
import { personsOf } from '../../roles/roles';
import { myRoleNames } from '../../roles/roleNames';
import { areaKeys, setMemberName } from '../../chat/chat';
import { viewPath } from '../../routes';
import { seatPassOf } from '../holders';
import { freshSeat, pageLink, seatsExactly, SEATS_EVENT } from '../../seats/seatKeep';
import { TakenAwayHere } from '../../seats/TakenAwayHere';
import { WithSeat } from '../../seats/WithSeat';
import { createAccount } from '../../shell/accountCreate';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { PasswordInput } from '../../ui/PasswordInput';
import { usePageBase } from '../pageBase';
import { BaseNextStep } from '../learnNext/BaseNextStep';
import { loadSessions, type SessionRow } from '../live';
import { LegalLinks } from '../../agreement/LegalLinks';
import { bareGuestName, classAim, consentOf, classIdOf, classWorldEmpty, keyboardInset, withoutNamedBase } from './classModel';
import { classOnly, classViewOf } from './subWorld';
import { classOfPage, forgetClasses, forgetJoined, joinedJust, markClassHere, markJoined } from './classes';
import { chooseShell } from './shellChoice';
import { worldsOfAccount, worldsOfSeat, type ClassWorld } from './worldsOfClass';
import { WorldLinks } from './ClassWorlds';
import type { ClassOf } from './classModel';
import './classes.css';
import { FollowGate } from '../follow/FollowScreen';
import { ClassSessions } from './ClassSessions';
import { classLesson } from './classSessionModel';
import { MapStartsFull } from '../worldmap/mapCore';

const ViewView = lazy(() => import('../../pages/parts/viewViews').then((m) => ({ default: m.ViewView })));

const ClassCode = lazy(() => import('./ClassCode'));
const LinkCare = lazy(() => import('../../seats/LinkCare').then((m) => ({ default: m.LinkCare })));
const ClaimedIn = lazy(() => import('../../seats/ClaimedNote').then((m) => ({ default: m.ClaimedIn })));
const BindSeat = lazy(() => import('../../seats/BindSeat').then((m) => ({ default: m.BindSeat })));

type Where = { readonly areaId: string; readonly libraryId: string };

export function ClassPage({ trail, who, onWho }: { trail: readonly string[]; who: Who | null; onWho?: (who: Who) => void }) {
  const t = useT();
  const where = classIdOf(trail);
  if (where === null) {
    return (
      <div className="cl-page wk-narrow">
        <h1 className="wk-h1">{t('cogitaClass.page.noClass')}</h1>
        <p className="wk-lede">{t('cogitaClass.page.scanAgain')}</p>
      </div>
    );
  }
  return (
    <>
      {who !== null && <TakenAwayHere path={classAim(where.areaId, where.libraryId)} />}
      <ClassHere where={where} who={who} onWho={onWho} />
    </>
  );
}

/* -- Der Code, mit dem man hierher kam ------------------------------------------------------------------------------ */

interface HeldClassLink { readonly token: string; readonly info: LinkInfo }

/** Der Link dieser Klasse, den dieser Browser hält (der QR-Code, eben geöffnet) — `null`: keiner; `undefined`: wird gelesen. */
function useClassLink(where: Where): HeldClassLink | null | undefined {
  const [found, setFound] = useState<HeldClassLink | null | undefined>(undefined);
  const aim = classAim(where.areaId, where.libraryId);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const mine = heldLinks().filter((one) => (one.aim ?? '').toLowerCase() === aim);
      let first: HeldClassLink | null = null;
      for (const one of mine) {
        try {
          const info = await showLink((await linkSecrets(one.token)).lookup);
          const here = { token: one.token, info };
          if (info.state === null) { if (alive) setFound(here); return; }
          first ??= here;
        } catch { /* ein Link, den es nicht mehr gibt */ }
      }
      if (alive) setFound(first);
    })();
    return () => { alive = false; };
  }, [aim]);
  return found;
}

/** Hält dieser Browser eine Person ohne Konto in dieser Klasse? (ihr Link öffnet diese Seite) */
function useSeatHere(where: Where, who: Who | null): boolean {
  const aim = classAim(where.areaId, where.libraryId);
  const [has, setHas] = useState(() => seatsExactly(aim).length > 0);
  useEffect(() => {
    const look = () => setHas(seatsExactly(aim).length > 0);
    look();
    window.addEventListener(SEATS_EVENT, look);
    /* 0171 — a place this account holds in the class opens on every device of it (`accountSeats.ts`). */
    if (who !== null) void import('../../seats/accountSeats').then((m) => m.placesOfAccount(who)).catch(() => undefined);
    return () => window.removeEventListener(SEATS_EVENT, look);
  }, [aim, who?.accountId]); // eslint-disable-line react-hooks/exhaustive-deps
  return has;
}

/** Die Rolle eines Kontos in dieser Klasse — `undefined`: wird nachgesehen. */
function useMembership(who: Who | null, where: Where, tick: number): { readonly role: 'lead' | 'member' | 'none'; readonly name: string | null; readonly base: string | null } | undefined {
  const [found, setFound] = useState<{ role: 'lead' | 'member' | 'none'; name: string | null; base: string | null } | undefined>(undefined);
  useEffect(() => {
    if (who === null) { setFound({ role: 'none', name: null, base: null }); return undefined; }
    let alive = true;
    setFound(undefined);
    const look = async (from: From) => {
      const [lead, member] = await Promise.all([classOfPage(true, where, tick > 0, from), classOfPage(false, where, tick > 0, from)]);
      const one = lead ?? member;
      /* 2026-12-20 — „nicht in der Klasse" sagt nur der Dienst: vielleicht ist man eben beigetreten. */
      if (from === 'kept' && one === null) throw new NotKept('class');
      const base = one?.bases.find((b) => b.libraryId.toLowerCase() === where.libraryId)?.name ?? null;
      return { role: lead !== null ? 'lead' as const : member !== null ? 'member' as const : 'none' as const, name: one?.name ?? null, base };
    };
    void keptFirst(look, (next) => {
      if (alive) setFound((had) => (had !== undefined && had.role === next.role && had.name === next.name && had.base === next.base ? had : next));
    }).catch(() => { if (alive) setFound({ role: 'none', name: null, base: null }); });
    return () => { alive = false; };
  }, [who, where.areaId, where.libraryId, tick]);
  return found;
}

/* -- Die Seite ---------------------------------------------------------------------------------------------------- */

function ClassHere({ where, who, onWho }: { where: Where; who: Who | null; onWho?: (who: Who) => void }) {
  const t = useT();
  const [tick, setTick] = useState(0);
  /* Eine Person ohne Konto entsteht eben: erst wird ihr Link gezeigt (zum Behalten), dann die Karte. */
  const [keeping, setKeeping] = useState(false);
  const link = useClassLink(where);
  const seatHere = useSeatHere(where, who);
  const member = useMembership(who, where, tick);
  const className = member?.name ?? link?.info.areas.find((a) => a.areaId.toLowerCase() === where.areaId)?.name ?? null;
  const title = className ?? t('cogitaClass.page.aClass');
  /*
    2026-11-25 (Eigentümer: „mit dem Link eines Schülers — kein Zeichen, dass ich der Schüler bin, nichts über die Klasse"; in Edge, wo
    die Lehrerin angemeldet ist) — DER EIGENE LINK EINES SCHÜLERS GEHT VOR: kam er eben über die Adresse herein, lernt man als dieser
    Schüler, auch angemeldet (mit einem Knopf zurück zum eigenen Konto); ebenso, wer angemeldet ist, aber nicht in der Klasse.
  */
  const [asMe, setAsMe] = useState(false);
  const aim = classAim(where.areaId, where.libraryId);
  const fresh = freshSeat();
  const viaLink = fresh !== null && !fresh.keyless && (fresh.under ?? '').toLowerCase() === aim;
  if (seatHere && !keeping && !asMe && (who === null || viaLink || member?.role === 'none')) {
    return <ClassLearn where={where} title={className} who={null} asSeat onAsMe={who !== null ? () => setAsMe(true) : undefined} />;
  }

  if (who !== null) {
    if (member === undefined) return <Loading label={t('cogitaClass.page.checking')} />;
    if (member.role === 'member') return <ClassLearn where={where} title={className} who={who} />;
    if (member.role === 'lead') return <ClassLead where={where} title={title} who={who} />;
  }

  if (link === undefined) return <Loading label={t('cogitaClass.page.checking')} />;
  if (link === null || link.info.state !== null) {
    return (
      <div className="cl-page wk-narrow">
        <h1 className="wk-h1">{title}</h1>
        {/* 2026-12-23 — P0.5 (B6): ein abgelaufener Code sagt es so — die Lehrerin macht mit „Nowy kod QR" einen neuen. */}
        <p className="wk-lede" data-class-code={link === null ? 'none' : link.info.state ?? ''}>
          {link === null ? t('cogitaClass.page.noCode') : link.info.state === 'expired' ? t('cogitaClass.page.codeExpired') : t('cogitaClass.page.codeDead')}
        </p>
        {who === null && <p>{rich(t('cogitaClass.page.haveAccount'), { a: (s) => <a className="wk-link" href={viewPath('learn')}>{s}</a> })}</p>}
      </div>
    );
  }

  /*
    2026-12-26 — only the class area counts: there the names and answers go. The area of the base, which the link opens too, is only read;
    the teacher’s page asks for the class area alone as well (else she sees nothing wrong and nobody can join).
  */
  const mine = link.info.areas.filter((a) => a.areaId.toLowerCase() === where.areaId);
  const answers = mine.length > 0 ? mine : link.info.areas;

  return (
    <div className="cl-page wk-narrow">
      <h1 className="wk-h1">{t('cogitaClass.join.title', { name: className ?? link.info.label ?? '' })}</h1>
      {/*
        2026-11-24 (0129: nichts sammeln ohne Administrator danych) — wer beitritt, gibt der Lehrerin Namen, Antworten und Fortschritt. Steht
        für die Bereiche des Links niemand dafür ein, gibt es keinen Weg hinein — nur, wer es nachholen muss.
      */}
      {answers.some((a) => a.controller === null)
        ? <p className="wk-note cl-nocontroller" role="status" data-class-no-controller="">{t('cogitaClass.join.noController')}</p>
        : who === null
        ? <JoinChoices where={where} link={link} className={className ?? ''} hold={setKeeping} onWho={(made) => { forgetClasses(); setTick((n) => n + 1); onWho?.(made); }} />
        : <JoinAsMe who={who} where={where} link={link} onJoined={() => { forgetClasses(); setTick((n) => n + 1); }} />}
      <LinkClauses areas={answers} invitationId={link.info.invitationId} />
    </div>
  );
}

/* -- Beitreten mit dem eigenen Konto ------------------------------------------------------------------------------ */

/** Den Link als die erste Person des Kontos einlösen — danach ist sie in der Klasse (Rolle der Uczniowie). */
async function joinAs(who: Who, link: HeldClassLink, noPerson: string): Promise<void> {
  const { ring, graph } = await keysFor(who);
  const person = personsOf(graph)[0];
  /* Ohne Schlüssel oder ohne Person geht es nicht. */
  if (ring === null || person === undefined) throw new WorkspaceError(noPerson);
  await redeemLink(ring, person, link.token, link.info);
  forgetKeys();
  forgetClasses();
  const classArea = link.info.areas.find((a) => link.info.aim?.toLowerCase().includes(a.areaId.toLowerCase()))?.areaId ?? link.info.areas[0]?.areaId;
  /* 2026-12-06 — die Seite der Klasse sagt es einmal: „Jesteś w klasie …". */
  if (classArea !== undefined) markJoined(classArea);
  /*
    2026-11-24 — der eigene Name in der Klasse (lesbar für ihre Mitglieder, also für die Lehrerin): so steht man in „Uczniowie"
    mit Namen da, wie eine Person ohne Konto. Geht es nicht, bleibt man trotzdem in der Klasse.
  */
  await (async () => {
    const name = (await myRoleNames(who)).get(person.id);
    if (name === undefined || name.trim() === '' || classArea === undefined) return;
    const fresh = await keysFor(who);
    if (fresh.ring === null) return;
    await setMemberName(classArea, await areaKeys(fresh.ring, classArea, true), person.id, name, person.id);
  })().catch(() => undefined);
}

function JoinAsMe({ who, where, link, onJoined }: { who: Who; where: Where; link: HeldClassLink; onJoined: () => void }) {
  const t = useT();
  useKeyboardInset();
  const form = useRef<HTMLFormElement | null>(null);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const problem = missing(t, { consent });
  const go = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (busy) return;
    /* 2026-12-06 — der Knopf ist nie grau: ohne Zustimmung zeigt er auf sie (statt still nichts zu tun). */
    if (problem !== null) { pointAt(form.current, problem.field); return; }
    setBusy(true);
    setFailed(null);
    void joinAs(who, link, t('cogitaClass.join.noPerson')).then(onJoined, (err: unknown) => setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.join.failed'))).finally(() => setBusy(false));
  };
  return (
    <form className="cl-form" onSubmit={go} noValidate ref={form} data-class-join="me">
      {link.info.learnOnly === true && <p className="cl-note">{t('cogitaClass.join.accountMember')}</p>}
      <p className="wk-lede">{t('cogitaClass.join.asMe', { login: who.loginId })}</p>
      <Consent checked={consent} onChange={setConsent} link={link} name={link.info.areas.find((a) => a.areaId.toLowerCase() === where.areaId)?.name ?? ''} missing={tried && !consent} />
      <Act problem={tried ? problem?.text ?? null : null} failed={failed} busy={busy ? t('cogitaClass.join.joining') : null}>
        <button type="submit" className="wk-btn" disabled={busy} data-class-submit="">{busy ? t('cogitaClass.join.joining') : t('cogitaClass.join.join')}</button>
      </Act>
    </form>
  );
}

/*
  2026-12-06 (Eigentümer: „beim Anmelden über den QR-Code ist der Knopf zum Annehmen manchmal verdeckt") — DIE ZEILE DES HANDELNS:
  Hinweis, Fehler, Fortschritt und der Hauptknopf eines Schritts kleben unten im Fenster (`.cl-act`, sticky), solange das Formular
  zu sehen ist — auch über der Tastatur des Telefons (`--cl-kb`, `useKeyboardInset`), quer und auf kleinen Bildschirmen. Die lange
  Zustimmung bleibt im Fluss darüber; fehlt sie, führt der Knopf zu ihr (`pointAt`).
*/
function Act({ problem, failed, busy, children }: { problem: string | null; failed: string | null; busy: string | null; children: ReactNode }) {
  return (
    <div className="cl-act" data-class-act="">
      {problem !== null && <p className="wk-blocker" role="status">{problem}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {busy !== null && <p className="cl-busy" role="status"><span className="cl-spin" aria-hidden="true" />{busy}</p>}
      <div className="wk-actions">{children}</div>
    </div>
  );
}

/** Die Höhe der Tastatur des Telefons als `--cl-kb` (px) — solange ein Schritt des Beitretens offen ist. */
function useKeyboardInset(): void {
  useEffect(() => {
    const vv = window.visualViewport;
    if (vv === null || vv === undefined) return undefined;
    const root = document.documentElement;
    const set = () => root.style.setProperty('--cl-kb', `${keyboardInset(window.innerHeight, vv.height, vv.offsetTop)}px`);
    set();
    vv.addEventListener('resize', set);
    vv.addEventListener('scroll', set);
    return () => { vv.removeEventListener('resize', set); vv.removeEventListener('scroll', set); root.style.removeProperty('--cl-kb'); };
  }, []);
}

type FieldName = 'given' | 'surname' | 'login' | 'password' | 'consent';
const FIELD_AT: Record<FieldName, string> = {
  given: '[data-class-given]', surname: '[data-class-surname]', login: '[data-class-login]',
  password: 'input[autocomplete$="password"]', consent: '[data-class-consent]'
};

/** Zum ersten, was fehlt: in die Mitte des Fensters und mit dem Fokus (ein Kästchen schliesst dabei die Tastatur). */
function pointAt(form: HTMLFormElement | null, field: FieldName): void {
  const el = form?.querySelector<HTMLElement>(FIELD_AT[field]);
  if (el === null || el === undefined) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'center' });
}

/* -- Drei Wege ohne Konto ----------------------------------------------------------------------------------------- */

type Way = 'new' | 'in' | 'guest';

function JoinChoices({ where, link, className, hold, onWho }: { where: Where; link: HeldClassLink; className: string; hold: (yes: boolean) => void; onWho: (who: Who) => void }) {
  const t = useT();
  useKeyboardInset();
  const [way, setWay] = useState<Way | null>(null);
  /* 0171 (DECISIONS.md R34) — with a code that is only for learning the two ways differ in what one sees and who sees whom: then none is praised as the easiest. */
  const learning = link.info.learnOnly === true;
  if (way === null) {
    return (
      <>
        <p className="wk-lede">{t('cogitaClass.join.lede')}</p>
        {learning && <p className="cl-note" data-class-ways-differ="">{t('cogitaClass.join.guestLearn')} {t('cogitaClass.join.accountMember')}</p>}
        <div className="cl-ways" role="list">
          <WayCard best={!learning} icon="user" title={t('cogitaClass.join.newTitle')} says={t('cogitaClass.join.newSays')} onPick={() => setWay('new')} way="new" badge={learning ? undefined : t('cogitaClass.join.easiest')} />
          <WayCard icon="key" title={t('cogitaClass.join.inTitle')} says={t('cogitaClass.join.inSays')} onPick={() => setWay('in')} way="in" />
          <WayCard icon="link" title={t('cogitaClass.join.guestTitle')} says={t('cogitaClass.join.guestSays')} onPick={() => setWay('guest')} way="guest" />
        </div>
      </>
    );
  }
  return (
    <>
      <button type="button" className="wk-link-btn cl-back" onClick={() => setWay(null)} data-class-back="">‹ {t('cogitaClass.join.otherWay')}</button>
      {way === 'new' && <NewAccount link={link} className={className} onWho={onWho} />}
      {way === 'in' && <SignInAndJoin where={where} link={link} className={className} onWho={onWho} />}
      {way === 'guest' && <AsGuest where={where} link={link} className={className} hold={hold} />}
    </>
  );
}

function WayCard({ icon, title, says, onPick, best = false, badge, way }: { icon: 'user' | 'key' | 'link'; title: string; says: string; onPick: () => void; best?: boolean; badge?: string; way: Way }) {
  return (
    <button type="button" role="listitem" className={best ? 'cl-way is-best' : 'cl-way'} onClick={onPick} data-class-way={way}>
      <span className="cl-way-ic" aria-hidden="true"><Icon name={icon} /></span>
      <span className="cl-way-text">
        <strong>{title}{badge !== undefined && <span className="cl-badge">{badge}</span>}</strong>
        <span>{says}</span>
      </span>
      <Icon name="next" />
    </button>
  );
}

function Consent({ checked, onChange, name, link, missing: lacking = false }: { checked: boolean; onChange: (yes: boolean) => void; name: string; link: HeldClassLink; missing?: boolean }) {
  const t = useT();
  return (
    <>
      <label className={lacking ? 'wk-check cl-consent is-missing' : 'wk-check cl-consent'}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={lacking} data-class-consent="" />
        <span>{t(`cogitaClass.join.${consentOf(link.info.learns)}`, { name })}</span>
      </label>
      <LegalLinks />
    </>
  );
}

/** Was im Formular fehlt — das Feld und ein Satz, oder `null`. */
function missing(t: ReturnType<typeof useT>, f: { given?: string; surname?: string; login?: string; password?: string; consent: boolean; newAccount?: boolean }): { readonly field: FieldName; readonly text: string } | null {
  if (f.given !== undefined && f.given.trim() === '') return { field: 'given', text: t('cogitaClass.join.needGiven') };
  if (f.surname !== undefined && f.surname.trim() === '') return { field: 'surname', text: t('cogitaClass.join.needSurname') };
  if (f.login !== undefined && f.login.trim().length < (f.newAccount === true ? 3 : 1)) return { field: 'login', text: f.newAccount === true ? t('shell.signIn.loginShort') : t('shell.signIn.needLogin') };
  if (f.password !== undefined && f.password.length < (f.newAccount === true ? 8 : 1)) return { field: 'password', text: f.newAccount === true ? t('shell.signIn.passwordShort') : t('shell.signIn.needPassword') };
  if (!f.consent) return { field: 'consent', text: t('cogitaClass.join.needConsent') };
  return null;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="wk-field">
      <span>{label}</span>
      {children}
      {hint !== undefined && <small className="cl-field-hint">{hint}</small>}
    </label>
  );
}

function NewAccount({ link, className, onWho }: { link: HeldClassLink; className: string; onWho: (who: Who) => void }) {
  const t = useT();
  const [given, setGiven] = useState('');
  const [surname, setSurname] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const problem = missing(t, { given, surname, login, password, consent, newAccount: true });
  const go = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (busy !== null) return;
    if (problem !== null) { pointAt(form.current, problem.field); return; }
    setFailed(null);
    setBusy(t('cogitaClass.join.busyAccount'));
    void (async () => {
      try {
        const { who, personFailed } = await createAccount(login, password, `${given.trim()} ${surname.trim()}`);
        setPassword('');
        if (personFailed !== null) { setFailed(personFailed); onWho(who); return; }
        setBusy(t('cogitaClass.join.busyJoin'));
        await joinAs(who, link, t('cogitaClass.join.noPerson'));
        /* Wer über eine Klasse ein Konto anlegt, sieht die kleine Werkstatt — nur die Nauka (`LearnerShell.tsx`). */
        await chooseShell(who.accountId, 'learn').catch(() => undefined);
        onWho(who);
      } catch (err) {
        setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.join.failed'));
        setBusy(null);
      }
    })();
  };
  return (
    <form className="cl-form" onSubmit={go} noValidate ref={form} data-class-form="new">
      <h2 className="wk-h2">{t('cogitaClass.join.newTitle')}</h2>
      <div className="cl-row">
        <Field label={t('cogitaClass.join.given')}><input value={given} onChange={(e) => setGiven(e.target.value)} autoComplete="given-name" autoFocus data-class-given="" /></Field>
        <Field label={t('cogitaClass.join.surname')}><input value={surname} onChange={(e) => setSurname(e.target.value)} autoComplete="family-name" data-class-surname="" /></Field>
      </div>
      <Field label={t('shell.signIn.login')} hint={t('cogitaClass.join.loginHint')}><input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" data-class-login="" /></Field>
      <Field label={t('shell.signIn.password')} hint={t('cogitaClass.join.passwordHint')}><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></Field>
      <Consent checked={consent} onChange={setConsent} link={link} name={className} missing={tried && !consent} />
      <Act problem={tried ? problem?.text ?? null : null} failed={failed} busy={busy}>
        <button type="submit" className="wk-btn" disabled={busy !== null} data-class-submit="">{t('cogitaClass.join.newGo')}</button>
      </Act>
    </form>
  );
}

function SignInAndJoin({ where, link, className, onWho }: { where: Where; link: HeldClassLink; className: string; onWho: (who: Who) => void }) {
  const t = useT();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const problem = missing(t, { login, password, consent });
  const go = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (busy !== null) return;
    if (problem !== null) { pointAt(form.current, problem.field); return; }
    setFailed(null);
    setBusy(t('shell.unlock.busy'));
    void (async () => {
      try {
        const who = await signIn(login.trim(), password);
        setPassword('');
        setBusy(t('cogitaClass.join.busyJoin'));
        /* Schon in der Klasse (ein zweites Gerät): nichts einzulösen. */
        const inside = await classOfPage(false, where, true) !== null;
        if (!inside) await joinAs(who, link, t('cogitaClass.join.noPerson'));
        onWho(who);
      } catch (err) {
        setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.join.failed'));
        setBusy(null);
      }
    })();
  };
  return (
    <form className="cl-form" onSubmit={go} noValidate ref={form} data-class-form="in">
      <h2 className="wk-h2">{t('cogitaClass.join.inTitle')}</h2>
      <Field label={t('shell.signIn.login')}><input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus data-class-login="" /></Field>
      <Field label={t('shell.signIn.password')}><PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></Field>
      <Consent checked={consent} onChange={setConsent} link={link} name={className} missing={tried && !consent} />
      <Act problem={tried ? problem?.text ?? null : null} failed={failed} busy={busy}>
        <button type="submit" className="wk-btn" disabled={busy !== null} data-class-submit="">{t('cogitaClass.join.inGo')}</button>
      </Act>
    </form>
  );
}

function AsGuest({ where, link, className, hold }: { where: Where; link: HeldClassLink; className: string; hold: (yes: boolean) => void }) {
  const t = useT();
  const [given, setGiven] = useState('');
  const [surname, setSurname] = useState('');
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const aim = classAim(where.areaId, where.libraryId);
  const problem = missing(t, { given, surname, consent });
  const go = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (busy) return;
    if (problem !== null) { pointAt(form.current, problem.field); return; }
    setBusy(true);
    setFailed(null);
    hold(true);
    /*
      2026-12-23 — P0.5 (B14): der versiegelte Name ist NUR der Name — ohne die Klasse in Klammern (sie stimmte nach einem Umbenennen
      oder einem neuen Schuljahr nicht mehr). Welche Klasse, zeigt die Seite aus dem Bereich.
    */
    void createLinkPerson({ areaId: where.areaId, invitationId: link.info.invitationId, linkRoleId: link.info.roleId }, given, surname, aim)
      .then((person) => { markJoined(where.areaId); setMade(`${window.location.origin}${window.location.pathname}${pageLink(aim, person.token, person.keyText)}`); })
      .catch((err: unknown) => { hold(false); setFailed(err instanceof WorkspaceError ? err.message : t('cogitaClass.join.failed')); })
      .finally(() => setBusy(false));
  };
  if (made !== null) return <KeepLink url={made} onStart={() => hold(false)} />;
  return (
    <form className="cl-form" onSubmit={go} noValidate ref={form} data-class-form="guest">
      <h2 className="wk-h2">{t('cogitaClass.join.guestTitle')}</h2>
      <p className="cl-note">{t('cogitaClass.join.guestNote')}</p>
      <div className="cl-row">
        <Field label={t('cogitaClass.join.given')}><input value={given} onChange={(e) => setGiven(e.target.value)} autoComplete="given-name" autoFocus data-class-given="" /></Field>
        <Field label={t('cogitaClass.join.surname')}><input value={surname} onChange={(e) => setSurname(e.target.value)} autoComplete="family-name" data-class-surname="" /></Field>
      </div>
      <Consent checked={consent} onChange={setConsent} link={link} name={className} missing={tried && !consent} />
      <Act problem={tried ? problem?.text ?? null : null} failed={failed} busy={null}>
        <button type="submit" className="wk-btn" disabled={busy} data-class-submit="">{busy ? t('cogitaClass.join.joining') : t('cogitaClass.join.guestGo')}</button>
      </Act>
    </form>
  );
}

/** Der eigene Link einer Person ohne Konto — er ist der Schlüssel; ohne ihn sind die Fortschritte auf keinem anderen Gerät. */
function KeepLink({ url, onStart }: { url: string; onStart: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [kept, setKept] = useState(false);
  /* 2026-12-06 — der Schritt ersetzt das Formular: von oben lesen (sonst bleibt die Seite unten stehen, die Überschrift ist weg). */
  const box = useRef<HTMLElement | null>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'start' }); }, []);
  return (
    <section className="cl-keep" ref={box} data-class-keep="">
      <h2 className="wk-h2">{t('cogitaClass.keep.title')}</h2>
      <p className="wk-lede">{t('cogitaClass.keep.lede')}</p>
      <input className="wk-link-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} data-class-own-link="" />
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" onClick={() => { void navigator.clipboard?.writeText(url).then(() => { setCopied(true); setKept(true); }, () => undefined); }}>{copied ? t('common.copied') : t('common.copy')}</button>
        {typeof navigator.share === 'function' && (
          <button type="button" className="wk-btn wk-btn-line" onClick={() => void navigator.share({ url, title: t('cogitaClass.keep.shareTitle') }).then(() => setKept(true)).catch(() => undefined)}>{t('cogitaClass.keep.sendToMe')}</button>
        )}
      </div>
      <p className="cl-note">{t('cogitaClass.keep.how')}</p>
      <div className="cl-act" data-class-act="">
        <label className="wk-check">
          <input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} data-class-kept="" />
          <span>{t('cogitaClass.keep.done')}</span>
        </label>
        <div className="wk-actions">
          {/* Der Platz steht schon in diesem Browser (`seatKeep`) — die Seite zeigt dann die Karte. */}
          <button type="button" className="wk-btn" disabled={!kept} onClick={onStart} data-class-start="">{t('cogitaClass.keep.start')}</button>
        </div>
      </div>
    </section>
  );
}

/* -- 2026-12-30: the worlds of Orbis of the class (D91) ----------------------------------------------------------- */

interface WorldsHere {
  readonly worlds: readonly ClassWorld[];
  /** The page is named after a world, or after a knowledge base the class no longer has (`withoutNamedBase`). */
  readonly onWorld: boolean;
  /** The knowledge base to show then, if there is one by now. */
  readonly base: string | null;
  readonly klass: ClassOf | null;
}

/** `undefined`: being looked up. What cannot be read is no reason to keep the map of the class back. */
function useWorldsHere(where: Where, who: Who | null, asSeat: boolean, lead: boolean, tick = 0): WorldsHere | undefined {
  const person = usePerson();
  const seat = asSeat && person?.chosen?.kind === 'seat' ? person.chosen.seat : null;
  const [found, setFound] = useState<WorldsHere | undefined>(undefined);
  const aim = classAim(where.areaId, where.libraryId);
  useEffect(() => {
    let alive = true;
    const looked = async (): Promise<WorldsHere> => {
      if (asSeat) {
        const pass = await seatPassOf(seat, seatsExactly(aim)[0] ?? null);
        if (pass === null) return { worlds: [], onWorld: false, base: null, klass: null };
        const { worlds, bases } = await worldsOfSeat(pass);
        return { worlds, onWorld: withoutNamedBase(where.libraryId, bases, worlds.map((w) => w.libraryId)), base: bases.length === 1 ? bases[0]! : null, klass: null };
      }
      const klass = await classOfPage(lead, where, tick > 0);
      const ids = klass?.worlds ?? [];
      return { worlds: await worldsOfAccount(ids), onWorld: withoutNamedBase(where.libraryId, (klass?.bases ?? []).map((b) => b.libraryId), ids), base: klass?.bases[0]?.libraryId ?? null, klass };
    };
    void looked().then((next) => { if (alive) setFound(next); }, () => { if (alive) setFound({ worlds: [], onWorld: false, base: null, klass: null }); });
    return () => { alive = false; };
  }, [aim, who, asSeat, seat?.token, lead, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}

/* -- Lernen in der Klasse ----------------------------------------------------------------------------------------- */

function ClassLearn({ where, title, who, asSeat = false, onAsMe }: { where: Where; title: string | null; who: Who | null; asSeat?: boolean; onAsMe?: () => void }) {
  const aim = classAim(where.areaId, where.libraryId);
  /* Als Schüler über den eigenen Link: sein Platz ist offen (`WithSeat`) — so lernt man als er, und die Seite kennt seinen Namen und die Klasse. */
  const body = (
    <PersonProvider path={aim}>
      <ClassLearnBody where={where} title={title} who={who} asSeat={asSeat} onAsMe={onAsMe} />
    </PersonProvider>
  );
  return asSeat ? <WithSeat path={aim}>{body}</WithSeat> : body;
}

/**
 * 0171 (DECISIONS.md R30, R35) — a student without an account cares for their own link here, and can connect the place with an account: then what they
 * learned comes along.
 */
function ClassSeatCare() {
  const t = useT();
  const person = usePerson();
  const seat = person?.chosen?.kind === 'seat' ? person.chosen.seat : null;
  if (seat === null || seat.links !== true) return null;
  return (
    <section className="cl-mine" data-class-mine="">
      <Suspense fallback={null}>
        <LinkCare seat={seat} />
        <details className="wk-fold" data-class-connect=""><summary>{t('cogitaClass.page.connect')}</summary><BindSeat seat={seat} /></details>
      </Suspense>
    </section>
  );
}

/** Als wer man hier lernt — der Schüler des Links (mit Namen), sonst nichts. */
function useSeatHereNow(asSeat: boolean, areaId: string): { readonly name: string; readonly klass: string | null; readonly loading: boolean } | null {
  const person = usePerson();
  if (!asSeat) return null;
  const chosen = person?.chosen ?? null;
  if (chosen?.kind !== 'seat') return { name: '', klass: null, loading: true };
  /* 2026-12-23 — P0.5 (B14): ein alter Name nennt die Klasse in Klammern; die Klasse steht schon im Titel (aus dem Bereich). */
  return { name: bareGuestName(chosen.name), klass: chosen.seat.sharedAreas.find((a) => a.areaId.toLowerCase() === areaId)?.name ?? null, loading: false };
}

function ClassLearnBody({ where: at, title: known, who, asSeat, onAsMe }: { where: Where; title: string | null; who: Who | null; asSeat: boolean; onAsMe?: () => void }) {
  const t = useT();
  const here = useWorldsHere(at, who, asSeat, false);
  /* A page that is named after a world shows the knowledge base of the class, if there is one. */
  const where = useMemo(() => (here?.onWorld === true ? { areaId: at.areaId, libraryId: here.base ?? '' } : { areaId: at.areaId, libraryId: at.libraryId }), [at.areaId, at.libraryId, here?.onWorld, here?.base]);
  const onlyWorlds = where.libraryId === '';
  const seat = useSeatHereNow(asSeat, where.areaId);
  const me = useMe(who);
  const title = known ?? seat?.klass ?? t('cogitaClass.page.aClass');
  /* 2026-12-10 — ein Schüler lädt nur, was die Klasse hat (ihre Teilwelt und, grau, was sie voraussetzt — `worldScope.ts`). */
  const { lib } = usePageBase(where.libraryId, where.areaId);
  /* 2026-11-24 — die Teilwelt der Klasse (`subWorld.ts`), sonst die Weltkarte der Baza. */
  const view = useMemo(() => (lib == null ? null : classViewOf(lib, where.areaId)), [lib, lib?.revision, where.areaId]); // eslint-disable-line react-hooks/exhaustive-deps
  const aim = classAim(at.areaId, at.libraryId);
  const live = useLiveLessons(who, where);
  const size = useMemo(() => partSize({ colSpan: 6, rowSpan: 5 }), []);
  /* 2026-12-06 — eben beigetreten: einmal gesagt, dass man drin ist (das Ende des QR-Wegs, nicht eine stumme Karte). */
  const [joined, setJoined] = useState(() => joinedJust(where.areaId));
  useEffect(() => { forgetJoined(where.areaId); }, [where.areaId]);
  /*
    2026-12-23 — P0.5 (B3): ein Konto lernt hier in DIESER Klasse — auch wenn es von hier in die Nauka derselben Baza geht, gehen die
    Antworten hierher (sonst in die erste nach dem Namen). Ein Gast (Platz) schickt ohnehin über seinen Platz.
  */
  useEffect(() => { if (who !== null && !asSeat && where.libraryId !== '') markClassHere(where.libraryId, where.areaId); }, [who, asSeat, where.libraryId, where.areaId]);
  /*
    2026-12-06 — die Lehrerin hat noch nichts gewählt (eine neue Klasse sieht zuerst nichts): sagen, worauf man wartet, und die Baza
    still neu lesen, bis die Wahl da ist — dann erscheint die Karte von selbst.
  */
  const empty = lib != null && classWorldEmpty(classOnly(lib, where.areaId));
  /* 2026-12-06 — auch danach: die Lehrerin zeigt im Lauf einer Stunde eine andere Welt (ein Punkt „Erkunden") — sie erscheint von selbst. */
  useEffect(() => {
    if (lib == null) return undefined;
    const timer = window.setInterval(() => { void lib.store.sync().catch(() => undefined); }, empty ? 15_000 : 20_000);
    return () => window.clearInterval(timer);
  }, [empty, lib]);
  return (
    <div className="cl-learn" data-class-learn="">
      {joined && (
        <div className="cl-joined" role="status" data-class-joined="">
          <Icon name="check" />
          <span>{rich(t('cogitaClass.page.joined', { name: title }), { b: (s) => <strong>{s}</strong> })}</span>
          <button type="button" className="wk-icon-btn is-small" aria-label={t('common.close')} title={t('common.close')} onClick={() => setJoined(false)}><Icon name="x" /></button>
        </div>
      )}
      <header className="cl-learn-head">
        <h1 className="wk-h1" data-class-title="">{title}</h1>
        {seat !== null && (
          <p className="cl-as" data-class-as-seat={seat.loading ? '' : seat.name}>
            {/* One piece: the line is a row with gaps, and the full stop belongs to the name. */}
            <span>{seat.loading ? t('cogitaClass.page.asSeatLoading') : rich(t('cogitaClass.page.asSeat', { name: seat.name }), { b: (s) => <strong>{s}</strong> })}</span>
            {onAsMe !== undefined && <button type="button" className="wk-link-btn" onClick={onAsMe} data-class-as-me="">{t('cogitaClass.page.asMe')}</button>}
          </p>
        )}
        {who !== null && !onlyWorlds && (
          <nav className="cl-learn-links" aria-label={t('cogitaClass.page.more')}>
            {/* Die eigenen Fortschritte — dieselbe Ansicht wie in der Nauka (Postępy), mit den Antworten dieser Klasse. */}
            <a className="wk-btn wk-btn-line" href={viewPath('learn', where.libraryId, 'postepy')} data-class-own-progress=""><Icon name="list" />{t('cogitaClass.page.ownProgress')}</a>
            <a className="wk-link-btn" href={viewPath('learn', where.libraryId)}>{t('cogitaClass.page.wholeBase')}</a>
          </nav>
        )}
      </header>
      {/* 2026-12-06 — eine Sitzung der Klasse (live, im eigenen Tempo, Erzählung): oben, man ist von selbst angemeldet, mitmachen gleich hier. */}
      {!onlyWorlds && <ClassSessions where={where} who={who} aim={aim} lib={lib} />}
      <WorldLinks worlds={here?.worlds ?? []} />
      {live.map((s) => (
        <a key={s.sessionId} className="cl-live" href={viewPath('learn', where.libraryId, 'sesje', s.sessionId)} data-class-live={s.sessionId}>
          <span className="cl-live-dot" aria-hidden="true" />
          <strong>{s.state === 'paused' ? t('cogitaUnit.home.homework') : t('cogitaClass.page.liveNow')}</strong>
          <span>{s.state === 'paused' ? t('cogitaUnit.home.homeworkOpen') : t('cogitaClass.page.liveJoin')}</span>
        </a>
      ))}
      {onlyWorlds ? null : lib === undefined || (lib === null && here === undefined) ? <Loading label={t('cogitaClass.page.opening')} />
        : lib === null ? <p className="wk-error">{t('cogitaClass.page.noBase')}</p>
        : view === null ? <p className="wk-lede">{t('cogitaClass.page.noMap')}</p>
        : (
          <>
            {/* 2026-11-24 (Tryb prowadzony) — führt die Lehrerin gerade, liegt ihre Ansicht über der Seite. */}
            <FollowGate libraryId={where.libraryId} who={who} aim={aim} />
            {empty ? (
              <section className="cl-wait" data-class-wait="">
                <span className="cl-spin" aria-hidden="true" />
                <div className="cl-wait-text">
                  <h2 className="wk-h2">{t('cogitaClass.page.waitTitle')}</h2>
                  <p className="cl-note">{t('cogitaClass.page.waitSays')}</p>
                </div>
              </section>
            ) : (
              <>
              {/* 2026-12-26 (COGITA-ORDER D3) — back from the map: the one next step in the class's part of the world (an account; a guest goes on in the map). */}
              {me != null && !asSeat && <BaseNextStep me={me} libraryId={where.libraryId} name={title} classArea={where.areaId} />}
              {/* 2026-12-07 — zum Erkunden gleich die ganze Seite (`MapStartsFull`); eine Sitzung, die läuft, legt sich darüber. */}
              <MapStartsFull.Provider value>
                <Suspense fallback={<Loading />}>
                  <ViewView config={{ title: '', library: where.libraryId, view, mode: 'krajobraz', answers: where.areaId, rewards: '', switching: false }}
                    ctx={{ moduleId: `class-${where.areaId}`, size, whole: true }} />
                </Suspense>
              </MapStartsFull.Provider>
              </>
            )}
          </>
        )}
      {asSeat && <ClassSeatCare />}
    </div>
  );
}

/*
  2026-11-24 (Tryb prowadzony) — die Lehrerin auf der Seite ihrer Klasse: dieselbe Karte, die die Klasse sieht (ihre Teilwelt),
  mit ihrem eigenen Fortschritt. Führt sie die Klasse gerade, steht die Leiste auf dieser Karte, und was sie hier tut, sieht die Klasse.
*/
function ClassLead({ where: at, title, who }: { where: Where; title: string; who: Who }) {
  const t = useT();
  const [tick, setTick] = useState(0);
  const me = useMe(who);
  const here = useWorldsHere(at, who, false, true, tick);
  const where = useMemo(() => (here?.onWorld === true ? { areaId: at.areaId, libraryId: here.base ?? '' } : { areaId: at.areaId, libraryId: at.libraryId }), [at.areaId, at.libraryId, here?.onWorld, here?.base]);
  const onlyWorlds = where.libraryId === '';
  const { lib } = usePageBase(where.libraryId);
  const view = useMemo(() => (lib == null ? null : classViewOf(lib, where.areaId)), [lib, lib?.revision, where.areaId]); // eslint-disable-line react-hooks/exhaustive-deps
  const size = useMemo(() => partSize({ colSpan: 6, rowSpan: 5 }), []);
  return (
    <div className="cl-learn" data-class-lead="">
      <header className="cl-learn-head">
        <h1 className="wk-h1">{title}</h1>
        <p className="wk-lede">{t(onlyWorlds ? 'cogitaClass.page.youLeadWorlds' : 'cogitaClass.page.youLead')}</p>
        {!onlyWorlds && <nav className="cl-learn-links wk-actions" aria-label={t('cogitaClass.page.more')}>
          {/* 2026-11-26 — geführt wird auf der Weltkarte der Nauka (dort „Na żywo"); diese Seite zeigt die Karte der Klasse nur. */}
          {view !== null && <a className="wk-btn" href={viewPath('learn', where.libraryId, 'swiat', view)} data-class-lead-world=""><Icon name="map" />{t('cogitaWorld.screen.leadThere')}</a>}
          {/* 2026-12-26 (COGITA-ORDER F7) — one tap to what is prepared for this class, and to go on where a lesson stopped. */}
          <a className="wk-btn wk-btn-line" href={viewPath('learn', where.libraryId, 'lekcje')} data-class-lead-lessons=""><Icon name="flow" />{t('cogitaLessons.title')}</a>
          <a className="wk-btn wk-btn-line" href={viewPath('learn', where.libraryId, 'klasy')}><Icon name="users" />{t('cogitaClass.page.toClasses')}</a>
          <a className="wk-btn wk-btn-line" href={viewPath('learn', where.libraryId, 'postepy', where.areaId)}>{t('cogitaClass.page.toProgress')}</a>
        </nav>}
      </header>
      {onlyWorlds && me != null && here?.klass != null && <Suspense fallback={<Loading />}><ClassCode me={me} klass={here.klass} onChanged={() => setTick((n) => n + 1)} /></Suspense>}
      <WorldLinks worlds={here?.worlds ?? []} />
      {/* 0171 (R36) — two say that a place is theirs. With a knowledge base this stands at the person in the classes of the base. */}
      {onlyWorlds && here?.klass != null && <Suspense fallback={null}><ClaimedIn areaId={where.areaId} /></Suspense>}
      {/* 2026-12-06 — die Klasse sieht noch nichts: die Lehrerin erfährt es hier, mit dem Weg zur Wahl. */}
      {lib != null && classWorldEmpty(classOnly(lib, where.areaId)) && (
        <div className="wk-warn" role="status" data-class-lead-empty="">
          <p>{t('cogitaClass.page.leadEmpty')}</p>
          <div className="wk-actions"><a className="wk-btn" href={viewPath('learn', where.libraryId, 'klasy', where.areaId, 'swiat')} data-class-lead-choose="">{t('cogitaClass.qr.nextWorld')}</a></div>
        </div>
      )}
      {onlyWorlds ? null : lib === undefined || (lib === null && here === undefined) ? <Loading label={t('cogitaClass.page.opening')} />
        : lib === null ? <p className="wk-error">{t('cogitaClass.page.noBase')}</p>
        : view === null ? <p className="wk-lede">{t('cogitaClass.page.noMap')}</p>
        : (
          <Suspense fallback={<Loading />}>
            <ViewView config={{ title: '', library: where.libraryId, view, mode: 'krajobraz', answers: '', rewards: '', switching: false }}
              ctx={{ moduleId: `class-lead-${where.areaId}`, size, whole: true }} />
          </Suspense>
        )}
    </div>
  );
}

/** Lekcje, die in dieser Klasse gerade laufen (nur mit Konto — eine Person ohne Konto kommt mit dem Code an der Tafel hinein). */
function useLiveLessons(who: Who | null, where: Where): readonly SessionRow[] {
  const [live, setLive] = useState<readonly SessionRow[]>([]);
  useEffect(() => {
    if (who === null || where.libraryId === '') { setLive([]); return undefined; }
    let alive = true;
    const look = () => void loadSessions(where.areaId, where.libraryId)
      /* 2026-11-22 (Homer) — dazu eine Einheit zwischen den Stunden (pausiert, mit Code): dort stehen die Hausaufgaben. */
      /* 2026-12-06 — eine Stunde mit Code, die wartet oder läuft, steht als Karte oben (`ClassSessions`, `classLesson`) — hier nicht doppelt. */
      .then((r) => { if (alive) setLive(r.sessions.filter((s) => s.kind === 'lesson' && !classLesson(s) && (s.state === 'running' || s.state === 'lobby' || (s.state === 'paused' && s.joinCode !== null)))); }, () => undefined);
    look();
    const timer = window.setInterval(look, 20_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [who, where.areaId, where.libraryId]);
  return live;
}
