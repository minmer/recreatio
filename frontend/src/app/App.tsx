/**
 * Die Anwendung — der Arbeitsplatz unter `recreatio.pl/#/workspace`, dazu die
 * öffentlichen Seiten, Links und Plätze.
 *
 * <b>Die Anmeldung steht ZUERST</b>, und zwar als Formular und nicht als
 * Hinweis darauf, dass man sich anmelden könnte. An ihr hängt, was vor dem
 * ersten Bild geladen wird; nachträglich davorgeschoben wäre sie eine Prüfung
 * an der Oberfläche statt einer Grenze.
 *
 * <b>Drei Zustände, nicht zwei.</b> `null` heisst „noch nicht nachgesehen",
 * und das ist nicht dasselbe wie „niemand". Wer die beiden zusammenwirft,
 * lässt bei jedem Laden kurz das Anmeldeformular aufblitzen, bevor der
 * angemeldete Zustand nachkommt — es sieht aus, als wäre man hinausgeflogen.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { PlainFrame, PublicFrame } from './shell/Frame';
import {
  foreignHost, localPath, needsIdentity, parsePath, spotOf, canonicalHash, viewPath,
  type Address
} from './routes';
import { forgetHeld } from './core/leaving';
import { endVisit, visitThere } from './core/visit';
import { placesToBring } from './orbis/store/placeNote';
import { shellSeenHere, useShell } from './cogita/classes/shellChoice';
import { automatic, resetAhead } from './core/ahead';
import { callFrom, forgetCopies, openCopies } from './core/copies';
import { knownDevice } from './core/kept';
import { onReach, reachable } from './core/reach';
import { accountHere, announceSeats, forgetAccountSeats, freshSeat, heldSeats, keepFromAddress, linkToAsk, pathOfHash } from './seats/seatKeep';
import { heldLinks, keepLinkFromAddress } from './links/linkKeep';
import { askKeptAhead, keepsKey, knowWho, sessionNow, signOut, type Who } from './core/session';
import { awayNow, onAway, refreshAway, resumeAway } from './core/away';
import { PublicPage } from './pages/PublicPage';
import { phoneHere } from './phone/here';
import { SignIn } from './shell/SignIn';
import { Loading } from './ui/Loading';
import { rich, useT } from './core/i18n';
import { startLangSync } from './core/langSync';
import { isClassMember, onClassMember } from './cogita/classes/classMember';

/*
 * 2026-10-17 — NACHGELADEN, WAS EINE ÖFFENTLICHE SEITE NICHT BRAUCHT: der
 * Arbeitsplatz mit seinem Rahmen, der Kalender eines Links und das Einlösen
 * eines Links. Eine Seite der Pfarrei lud bis hierher den ganzen Arbeitsplatz
 * mit, bevor sie etwas zeigte.
 */
const loadWorkspaceShell = () => import('./shell/WorkspaceShell');
const loadLearnerShell = () => import('./shell/LearnerShell');
const WorkspaceShell = lazy(loadWorkspaceShell);
/* 2026-11-22 — die kleine Werkstatt (nur die Nauka) für wer über den QR-Code einer Klasse ein Konto anlegte. */
const LearnerShell = lazy(loadLearnerShell);
/* 2026-11-22 — die Seite einer Klasse ohne Anmeldung: hierher führt ihr QR-Code. */
const ClassPage = lazy(() => import('./cogita/classes/ClassPage').then((m) => ({ default: m.ClassPage })));
const OrbisHome = lazy(() => import('./orbis/ui/OrbisHome'));
const VisitOfAccount = lazy(() => import('./orbis/ui/VisitOfAccount'));
/* 2026-12-06 — die Wache: eine Sitzung meiner Klasse, die beginnt, öffnet sich über jeder Seite. */
const ClassSessionWatch = lazy(() => import('./cogita/classes/ClassSessions'));
const LinkCalendar = lazy(() => import('./calendar/LinkCalendar').then((m) => ({ default: m.LinkCalendar })));
const JoinLink = lazy(() => import('./links/JoinLink').then((m) => ({ default: m.JoinLink })));
const JoinWithoutAccount = lazy(() => import('./links/JoinLink').then((m) => ({ default: m.JoinWithoutAccount })));
/* 0137 — wohin ein persönlicher Link einer Wspólnota führt (ohne Konto). */
const SongPage = lazy(() => import('./library/voices/SongPage').then((m) => ({ default: m.SongPage })));
const PassagePage = lazy(() => import('./library/passage/PassagePage').then((m) => ({ default: m.PassagePage })));
const TogetherPage = lazy(() => import('./library/liturgy/show/TogetherPage').then((m) => ({ default: m.TogetherPage })));
const ContestJoinPage = lazy(() => import('./cogita/contest/ContestPlay').then((m) => ({ default: m.ContestJoinPage })));
const GroupSpace = lazy(() => import('./groupspace/GroupSpace').then((m) => ({ default: m.GroupSpace })));
const SeatPortal = lazy(() => import('./seats/SeatPortal').then((m) => ({ default: m.SeatPortal })));
const LinkGate = lazy(() => import('./seats/LinkGate'));
const Verify = lazy(() => import('./seats/Verify').then((m) => ({ default: m.Verify })));
const AiConnect = lazy(() => import('./aiAccess/AiConnect').then((m) => ({ default: m.AiConnect })));
const AskedToHelp = lazy(() => import('./recovery/Accept'));
const AiUpload = lazy(() => import('./aiAccess/AiUpload').then((m) => ({ default: m.AiUpload })));
const SharedFile = lazy(() => import('./phone/SharedFile').then((m) => ({ default: m.SharedFile })));
const Widget = lazy(() => import('./pages/Widget').then((m) => ({ default: m.Widget })));
const ReportPage = lazy(() => import('./reports/ReportPage').then((m) => ({ default: m.ReportPage })));
const TelemetryPage = lazy(() => import('./telemetry/TelemetryPage').then((m) => ({ default: m.TelemetryPage })));
const AloneShell = lazy(() => import('./shell/AloneShell'));

/** Wie lange die Frage nach dem Konto dauern darf, bevor die SMS ohne es aufgehen. */
const SMS_WAIT = 2500;
/** Kommt das Konto später als das nach einem Schritt, wechselt die Ansicht erst beim nächsten. */
const SMS_STEP = 1500;
/** 2026-10-28 — ohne Netz: so oft wird von selbst nachgesehen, ob es zurück ist (dazu beim Ereignis `online`). */
const RETRY = 15000;

/** 2026-12-20 — dasselbe Konto wie zuvor: dann bleibt `who` dasselbe Ding, und keine Ansicht lädt neu, nur weil die Adresse wechselte. */
const sameWho = (a: Who, b: Who): boolean =>
  a.accountId === b.accountId && a.loginId === b.loginId && a.masterKeySealed === b.masterKeySealed && a.keyKeeping === b.keyKeeping
  /* 0154 — nach einem Umzug ist es dasselbe Konto mit einer zweiten Hülle: die Ansichten sollen sie kennen. */
  && (a.ownMasterSealed ?? null) === (b.ownMasterSealed ?? null) && (a.ownKeys === true) === (b.ownKeys === true);

/**
 * 2026-12-20 — WAS GLEICH GEBRAUCHT WIRD, GLEICH HOLEN: auf einem Gerät, das ein Konto kennt, geht die Hülle des Schlüssels mit der
 * Frage nach der Sitzung hinaus, und das Bündel der Werkstatt kommt zugleich — vorher wartete eines auf das andere.
 */
async function getReady(): Promise<void> {
  if (await knownDevice() === null) return;
  void askKeptAhead().catch(() => undefined);
  void (shellSeenHere() === 'learn' ? loadLearnerShell() : loadWorkspaceShell()).catch(() => undefined);
}

/** The address bar's hash, with an address that has a canonical form put into it (`canonicalHash`), without a new step. */
function settledHash(): string {
  const better = canonicalHash(window.location.hash);
  if (better !== null) window.history.replaceState(window.history.state, '', better);
  return window.location.hash;
}

export function App() {
  const t = useT();
  const [address, setAddress] = useState<Address>(() => parsePath(settledHash()));

  /*
   * Die Raute im Rohzustand. Unter einer eigenen Domain heisst sie etwas
   * anderes als hier (`localPath`), und `address` wäre dort eine Fehldeutung:
   * `#/kursy` ist dann kein Teil und keine Seite, sondern ein lokaler Pfad.
   */
  const [hash, setHash] = useState<string>(() => window.location.hash);

  /*
   * DER SCHLÜSSEL EINES PLATZES GEHÖRT NICHT IN DIE ADRESSZEILE.
   *
   * Beim Laden ist das schon geschehen (`mount.tsx`) — dort, wo noch nichts
   * gezeichnet ist. Hier bleibt der zweite Weg hinein: jemand tippt einen
   * Link in die Adresszeile eines offenen Tabs, oder folgt einem aus einer
   * Nachricht. Dann kommt der Schlüssel über `hashchange`, und er soll
   * genauso wenig stehen bleiben.
   */
  useEffect(() => {
    const onHash = () => {
      settledHash();
      /* 0073 — ein Link mit Zugang: behalten, die Adresse ohne ihn. */
      const linked = keepLinkFromAddress(window.location.hash);
      if (linked !== null) window.history.replaceState(null, '', linked);

      const cleaned = keepFromAddress(window.location.hash);

      if (cleaned !== null) {
        window.history.replaceState(null, '', cleaned);
        setAddress(parsePath(cleaned));
        setHash(cleaned);
        return;
      }

      setAddress(parsePath(window.location.hash));
      setHash(window.location.hash);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /** `undefined` = noch nicht nachgesehen, `null` = niemand. */
  const [who, keepWho] = useState<Who | null | undefined>(undefined);
  /*
   * Whose opened answers the tab holds. They are forgotten on signing out (`signOutNow`) and when ANOTHER account comes. A session that
   * ended by itself forgets nothing: whoever signs in again finds the unsaved take or note still there.
   */
  const account = useRef<string | null>(null);
  const setWho = useCallback((next: Who | null) => {
    if (next !== null) {
      if (account.current !== null && account.current !== next.accountId) forgetHeld();
      account.current = next.accountId;
    }
    knowWho(next);
    /* 0171 — the places an account brought into this browser go with it. */
    accountHere(next?.accountId ?? null);
    if (forgetAccountSeats(next?.accountId ?? null)) announceSeats();
    if (next === null) resetAhead();
    keepWho((had) => (had != null && next !== null && sameWho(had, next) ? had : next));
  }, []);

  /* Ohne Konto, mit einem Link: der Kalender geht auf — es sei denn, jemand will sich anmelden. */
  const [signInWanted, setSignInWanted] = useState(false);
  /** Counts signing out: a page that also stands without an account begins again from nothing. */
  const [left, setLeft] = useState(0);

  /*
   * 2026-10-28 — DER DIENST IST NICHT ZU ERREICHEN (`sessionNow`): kein Netz ist kein Abmelden. Wer schon da war,
   * bleibt angemeldet (`who` bleibt); wer die App ohne Netz öffnet, kommt in die Fassung ohne Netz statt vor das
   * Anmeldeformular, das ohne Netz nie gelingt. Nachgesehen wird von selbst (`RETRY`, `online`).
   */
  const [cut, setCut] = useState(false);

  /* 2026-10-28 — jemand hat sich OHNE NETZ angemeldet (`core/away.ts`): die Fassung ohne Netz bleibt, bis das Konto zurück ist. */
  const [awayOn, setAwayOn] = useState(() => awayNow() !== null);
  useEffect(() => onAway(() => setAwayOn(awayNow() !== null)), []);

  /*
   * 2026-12-20 — OHNE NETZ ANGEMELDET, UND DIESES GERÄT HAT ABSCHRIFTEN: dann steht nicht mehr nur die Nauka der Powtórki da, sondern der
   * gewohnte Rahmen — die Rozmowy, der Kalender, die Welten, so wie sie zuletzt waren (`core/copies.ts`). Kommt das Netz zurück, meldet
   * derselbe Schlüssel an (`resumeAway`), und die Ansicht bleibt stehen.
   */
  const [awayWho, setAwayWho] = useState<Who | null>(null);
  useEffect(() => {
    const one = awayOn ? awayNow()?.who ?? null : null;
    if (one === null) { setAwayWho(null); return undefined; }
    let alive = true;
    void openCopies(one).then(async (open) => {
      if (!open) return;
      await callFrom('kept', '/workspace/roles');
      if (!alive) return;
      /* The account checked on this device counts like one that signed in: what the tab holds of another one goes first. */
      if (account.current !== null && account.current !== one.accountId) forgetHeld();
      account.current = one.accountId;
      knowWho(one);
      setAwayWho(one);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [awayOn]);
  /** Für wen die Werkstatt steht: das Konto der Sitzung — oder, ohne Netz, das auf diesem Gerät geprüfte. */
  const acting: Who | null | undefined = who === null && cut && awayWho !== null ? awayWho : who;

  /*
   * 2026-10-26 — SMS OHNE KONTO. In der Ausgabe „sms" liegen die SMS auf dem Telefon:
   * ohne Netz oder ohne Anmeldung gehen sie trotzdem (`AloneShell`) — statt des
   * Anmeldeformulars, mit „Zaloguj się" oben. Hängt die Frage nach dem Konto (schlechtes
   * Netz), stehen sie nach `SMS_WAIT` schon da. Kommt das Konto, während sie offen sind,
   * und nicht gleich nach einem Schritt, wartet es (`later`, „Pełna wersja") — beim
   * nächsten Schritt gilt es; mitten im Tippen wechselt nichts von selbst.
   * 2026-10-28 — dieselbe Fassung ohne Netz für jede Ausgabe, mit der Nauka: was das Gerät
   * für die Zeit ohne Netz hält, nach der Anmeldung ohne Netz.
   */
  const spotHere = address.route === 'workspace' ? spotOf(address) : null;
  const viewHere = spotHere !== null && spotHere.kind === 'view' ? spotHere : null;
  const smsHere = viewHere !== null && viewHere.view === 'sms' && !signInWanted && phoneHere();
  const [late, setLate] = useState(false);
  const [later, setLater] = useState<Who | null>(null);
  const laterRef = useRef<Who | null>(null);
  const aloneOpen = useRef(false);
  /*
   * 2026-12-30 — A WORLD OF ORBIS WITHOUT AN ACCOUNT and a request that failed: the world says it itself and tries again (`openSession.ts`). The page
   * without the network would take it away in the middle of an answer and ask for an account. So for whoever holds a link or a place, and wherever
   * a world was on the screen already; not for somebody who signed in on the device without the network.
   */
  const worldHere = viewHere !== null && viewHere.view === 'orbis' && (viewHere.trail[0] ?? '') !== '' && viewHere.trail[0] !== 'transfer';
  const worldOpen = useRef(false);
  const worldStays = worldHere && !awayOn && (worldOpen.current || heldLinks().length > 0 || heldSeats().length > 0);
  const showAlone = address.route === 'workspace' && !signInWanted && acting == null
    && ((smsHere && (who === null || (who === undefined && late))) || (who === null && (cut || awayOn) && !worldStays));

  useEffect(() => {
    if (who !== undefined || !smsHere) return undefined;
    const timer = window.setTimeout(() => setLate(true), SMS_WAIT);
    return () => window.clearTimeout(timer);
  }, [who, smsHere]);

  useEffect(() => { aloneOpen.current = showAlone; }, [showAlone]);
  useEffect(() => { worldOpen.current = worldHere && who === null && !showAlone && !signInWanted; }, [worldHere, who, showAlone, signInWanted]);

  const takeLater = useCallback(() => {
    const had = laterRef.current;
    laterRef.current = null;
    setLater(null);
    if (had !== null) setWho(had);
  }, [setWho]);

  /* Die jüngste Frage gilt: eine ältere, die (bei schlechtem Netz) später ankommt, ändert nichts mehr. */
  const asking = useRef(0);

  /** `step`: ein Schritt des Menschen (die Adresse) — nur dann gilt ein Konto, das gewartet hat. */
  const check = useCallback(async (step: boolean) => {
    const mine = ++asking.current;
    /* Eine öffentliche Seite fragt nicht nach dem Konto — sie vergisst es aber auch nicht (2026-12-20). */
    if (!needsIdentity(address)) { keepWho((had) => had ?? null); return; }
    /* Ein Schritt weiter: ein Konto, das gewartet hat, gilt jetzt. */
    if (step) takeLater();
    const asked = Date.now();
    const now = await sessionNow();
    if (mine !== asking.current) return;
    if (!now.reached) {
      setCut(true);
      keepWho((had) => (had === undefined ? null : had));
      return;
    }
    setCut(false);
    /* Zurück im Netz ohne Sitzung, aber ohne Netz angemeldet: derselbe Schlüssel meldet an — niemand fragt zweimal. */
    const found = now.who ?? await resumeAway();
    if (mine !== asking.current) return;
    if (found !== null && aloneOpen.current && (!step || Date.now() - asked > SMS_STEP)) {
      laterRef.current = found;
      setLater(found);
      return;
    }
    setWho(found);
  }, [address, takeLater]);

  const started = useRef(false);
  useEffect(() => {
    if (!started.current && needsIdentity(address)) { started.current = true; void getReady(); }
    void check(true);
  }, [check]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 2026-12-20 — jede Frage an den Dienst sagt, ob er da ist (`core/reach.ts`): der Hinweis „bez sieci" folgt ihr, nicht erst dem nächsten Schritt. */
  const cutNow = useRef(cut);
  useEffect(() => { cutNow.current = cut; }, [cut]);
  useEffect(() => onReach(() => {
    if (!needsIdentity(address)) return;
    if (!reachable()) setCut(true); else if (cutNow.current) void check(false);
  }), [address, check]);

  /* Ohne Netz: von selbst nachsehen, ob es zurück ist — mitten im Tippen wechselt dabei nichts (`later`). */
  useEffect(() => {
    if (!cut) return undefined;
    const again = () => { void check(false); };
    const timer = window.setInterval(again, RETRY);
    window.addEventListener('online', again);
    return () => { window.clearInterval(timer); window.removeEventListener('online', again); };
  }, [cut, check]);

  /*
   * 2026-10-28 — nach jeder Anmeldung: das Anmelden ohne Netz folgt dem Konto (`refreshAway`), und was ohne Netz
   * beantwortet wurde und noch in der Ablage wartet, geht hinaus — auch wenn keine Bibliothek offen ist.
   */
  const whoId = who?.accountId ?? null;
  useEffect(() => {
    if (who == null) return;
    automatic('away', () => refreshAway(who));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whoId, who?.masterKeySealed, who?.ownMasterSealed, who?.keyKeeping]);
  /* 2026-12-26 — die gewählten Sprachen der Teile gehören dem Konto, nicht einem Browser. */
  useEffect(() => (whoId === null || cut ? undefined : startLangSync()), [whoId, cut]);
  useEffect(() => {
    if (whoId === null || cut) return;
    void import('./core/idb').then(async ({ idbKeys }) => {
      if ((await idbKeys('outbox', 'r:')).length > 0) await (await import('./cogita/learn')).flushWaiting();
      /* 2026-12-29 — the waiting answers of Orbis lie under a prefix of their own. */
      if ((await idbKeys('outbox', 'orbis:r:')).length > 0) await (await import('./orbis/store/learner')).flushWaitingOrbis();
      /* 2026-12-30 — a place was linked with this account here, and what was learned with it has not come along completely. */
      if (placesToBring().length > 0) {
        const [{ loadMe }, { bringPlaces }] = await Promise.all([import('./core/me'), import('./orbis/store/placeAlong')]);
        const me = who == null ? null : await loadMe(who);
        if (me !== null) await bringPlaces(me);
      }
    }).catch(() => undefined);
  }, [whoId, cut]);

  const identity = needsIdentity(address);
  /*
   * 0109 — ABSCHRIFTEN DER BIBLIOTHEKEN nur, wo auch der Schlüssel bleiben darf
   * (`kept`): im strengen Betrieb lebt er nur im Tab, und die Hüllen sollen es
   * auch.
   */
  useEffect(() => {
    /* 2026-10-17 — nachgeladen: eine öffentliche Seite ohne Anmeldung braucht die Bibliotheken nicht. */
    if (who === undefined || (acting == null && !identity)) return;
    void import('./library/libraryStore').then((m) => m.setLibraryCache(acting != null && keepsKey(acting) && identity));
  }, [who, acting, identity]);

  /*
   * 0171 — A PERSONAL LINK WAS OPENED: what it is, is asked before anything is drawn (`LinkGate.tsx`). `held`: it stopped there (to be taken over, or
   * closed) and stays until the person goes on, whatever changes behind it.
   */
  const [held, setHeld] = useState<{ readonly token: string; readonly path: string } | null>(null);
  const [passed, setPassed] = useState(0);
  const pathHere = address.seat === null ? pathOfHash(hash) : '', seatHere = address.seat?.token ?? null, arrived = freshSeat()?.token ?? null;
  const toAsk = useMemo(() => linkToAsk(pathHere, seatHere), [pathHere, seatHere, arrived, passed]); // eslint-disable-line react-hooks/exhaustive-deps
  const asked = held !== null && held.path === pathHere ? held : toAsk === null ? null : { token: toAsk, path: pathHere };

  /*
   * EINE EIGENE DOMAIN zeigt genau eine Seite, und welche, sagt das Register.
   * Die Adresszeile gilt hier nicht: wer cogita.pl aufruft, meint cogita.pl und
   * nicht einen Teil des Arbeitsplatzes, der zufällig hinter derselben Raute
   * läge.
   */
  if (asked !== null) {
    return (
      <PlainFrame>
        <Suspense fallback={<Loading />}>
          <LinkGate key={asked.token} token={asked.token} path={asked.path} onHold={() => setHeld(asked)} onPass={() => { setHeld(null); setPassed((n) => n + 1); }} />
        </Suspense>
      </PlainFrame>
    );
  }

  const domain = foreignHost();
  if (domain !== null) {
    return <PublicFrame><PublicPage host={domain} local={localPath(hash)} /></PublicFrame>;
  }

  /*
   * Eine öffentliche Seite. Sie steht VOR jeder Frage nach der Anmeldung — wer
   * `#/parish` aufruft, will die Seite sehen und nicht wissen, ob er angemeldet
   * ist.
   */
  /*
   * Ein individueller Platz — `#/lo13/portal/<token>/<key>` oder, wenn er unter
   * keiner Seite hängt, `#/seat/<token>/<key>`.
   *
   * Er steht VOR der Seite und vor der Frage nach der Anmeldung: der Link IST
   * der Ausweis, und wer ihn hat, ist meistens gerade der, der KEIN Konto hat.
   * Ob jemand angemeldet ist, fragt die Seite selbst — sie braucht es nur, um
   * das Binden anzubieten.
   */
  /*
   * Eine Nummer bestätigen (0030). Sie steht VOR der Frage nach der Anmeldung
   * und vor der Seite: wer aus einer SMS kommt, hat kein Konto und will einen
   * Handgriff, keine Anmeldemaske.
   */
  if (address.route === 'verify') {
    return <PlainFrame><Suspense fallback={<Loading />}><Verify token={address.slug} /></Suspense></PlainFrame>;
  }

  /*
   * Ein Plik przez link (0117) — aus einer SMS, ohne Konto und ohne Anmeldung: der
   * Link ist der Schlüssel.
   */
  if (address.route === 'plik') {
    return <PlainFrame><Suspense fallback={<Loading />}><SharedFile secret={address.slug ?? ''} /></Suspense></PlainFrame>;
  }

  /* 2026-12-10 — eine grosse Datei für check_import, aus dem Browser des Eigentümers (MCP start_upload); ohne Konto. */
  if (address.route === 'ai-plik') {
    return <PlainFrame><Suspense fallback={<Loading />}><AiUpload secret={address.slug ?? ''} /></Suspense></PlainFrame>;
  }

  /*
   * 0130 — ZGŁOŚ: ohne Anmeldung (melden kann jeder, was er sieht); ist jemand
   * angemeldet, reist seine Sitzung mit, und er kann auch melden, was nur er sieht.
   */
  /*
   * Abmelden: Meldungen des Geräts vergessen, dann die Sitzung, dann was im Speicher liegt. 2026-10-28 — und was
   * dieses Konto für die Zeit ohne Netz hält (die Abschriften, das Anmelden ohne Netz); die Ablage der Antworten
   * bleibt — versiegelt, sie geht mit der nächsten Anmeldung hinaus.
   */
  const signOutNow = () => {
    if (acting == null) return;
    const leaving = acting.accountId;
    void (async () => {
      /*
       * 2026-11-30 — ein Teil, der sich nicht laden lässt (kein Netz, ein neuer Stand der Seite), darf das Abmelden
       * nicht verhindern: ein Modul, das in diesem Tab schon lief, kommt ohne Netz zurück; eines, das nie lief,
       * hat nichts, was zu vergessen wäre.
       */
      const maybe = <M,>(loading: Promise<M>): Promise<M | null> => loading.catch(() => null);
      const [notify, libraries, away] = await Promise.all([
        maybe(import('./notify/notify')), maybe(import('./library/libraryStore')), maybe(import('./core/away'))
      ]);
      await notify?.forgetNotifications().catch(() => undefined);
      await away?.forgetAway(leaving).catch(() => undefined);
      /* 2026-12-20 — und die Abschriften der Antworten, Dateien und des Fortschritts: auf dem Gerät bleibt nichts von dem, der geht. */
      await forgetCopies(leaving).catch(() => undefined);
      away?.endAway();
      await signOut();
      await forgetCopies(leaving).catch(() => undefined);
      /*
       * Everything a module of this tab holds of the account — keys, names, texts, lists, a voice message still playing —
       * says itself how it is forgotten (`core/leaving.ts`). The libraries also leave the device.
       */
      libraries?.forgetLibraries(); forgetHeld(); endVisit(); setWho(null);
      setLeft((n) => n + 1);
    })();
  };

  /* 0137, 2026-12-29 — my groups, and the entrance of one: with an account, with a link, or as somebody who asks to be let in. */
  if (address.route === 'moje') {
    return <PlainFrame who={who ?? undefined} onSignOut={signOutNow}><Suspense fallback={<Loading />}><GroupSpace key={left} tail={address.tail} onWho={setWho} /></Suspense></PlainFrame>;
  }

  /* 2026-12-02 (0146) — ZAWODY: mitmachen ohne Konto, mit dem QR der Leinwand oder dem Code. */
  if (address.route === 'zawody') {
    return <PlainFrame><Suspense fallback={<Loading />}><ContestJoinPage /></Suspense></PlainFrame>;
  }

  /* 2026-12-27 (0161) — TOGETHER: follow a text of the Liturgia without an account, with the QR code or the short code; the leader's page too. */
  if (address.route === 'razem') {
    return <PlainFrame><Suspense fallback={<Loading />}><TogetherPage /></Suspense></PlainFrame>;
  }

  /* 2026-12-27 — the page of a song: its voices to choose, its words and sheet music, for everybody who may read it. */
  if (address.route === 'piesn') {
    return <PublicFrame><Suspense fallback={<Loading />}><SongPage address={address} /></Suspense></PublicFrame>;
  }

  /* 2026-12-31 — the lasting address of a passage: where it stands, how to find it, its words for those who may read them. */
  if (address.route === 'passage') {
    return <PublicFrame><Suspense fallback={<Loading />}><PassagePage address={address} /></Suspense></PublicFrame>;
  }

  /* 2026-12-27 (0164) — how the map loads and moves on people's devices: anonymous numbers, for everybody. */
  if (address.route === 'telemetria') {
    return <PlainFrame><Suspense fallback={<Loading />}><TelemetryPage /></Suspense></PlainFrame>;
  }

  if (address.route === 'zglos') {
    return <PlainFrame><Suspense fallback={<Loading />}><ReportPage slug={address.slug} tail={address.tail} /></Suspense></PlainFrame>;
  }

  /*
   * EIN WIDGET (0067) — ohne Kopfleiste, ohne Anmeldung: es steht in einer
   * fremden Seite und zeigt nur, was öffentlich ist.
   */
  if (address.route === 'widget') {
    return <Suspense fallback={null}><Widget partId={address.slug} pagePath={address.tail.join('/')} /></Suspense>;
  }

  if (address.seat !== null) {
    return (
      <PlainFrame>
        <Suspense fallback={<Loading />}>
          <SeatPortal
            token={address.seat.token}
            keyText={address.seat.key}
            under={address.page}
          />
        </Suspense>
      </PlainFrame>
    );
  }

  if (address.page !== null) {
    return <PublicFrame><PublicPage path={address.page} /></PublicFrame>;
  }

  if (showAlone) {
    const tab = smsHere ? 'sms' : 'learn';
    const trail = viewHere === null ? []
      : tab === 'sms' ? viewHere.trail
      : viewHere.view === 'learn' && viewHere.trail[0] === 'bez-sieci' ? viewHere.trail.slice(1) : [];
    return (
      <Suspense fallback={<PlainFrame><Loading /></PlainFrame>}>
        <AloneShell
          tab={tab}
          trail={trail}
          state={later !== null ? 'back' : who === undefined ? 'checking' : cut ? 'cut' : 'none'}
          onSignIn={() => setSignInWanted(true)}
          onFull={takeLater}
          onRetry={() => { void check(false); }}
        />
      </Suspense>
    );
  }

  if (acting === undefined) {
    return <PlainFrame><Loading label={t('app.checking')} /></PlainFrame>;
  }

  if (acting === null) {
    const here = address.route === 'workspace' ? spotOf(address) : null;
    const view = here !== null && here.kind === 'view' ? here.view : null;
    const linked = address.route === 'workspace' && heldLinks().length > 0;

    /*
     * EIN LINK MIT ZUGANG ÖFFNET DEN KALENDER AUCH OHNE KONTO (0073). Das
     * Formular der Links bietet ihn als Ziel an; vorher stand, wer so einen
     * Link öffnete, vor „Zaloguj się", und der Zugang ging an der Tür verloren.
     */
    if (linked && view === 'calendar' && !signInWanted) {
      return (
        <PlainFrame wide>
          <Suspense fallback={<Loading />}>
            <LinkCalendar fallback={<SignIn onDone={setWho} />} onSignIn={() => setSignInWanted(true)} />
          </Suspense>
        </PlainFrame>
      );
    }

    /*
     * 2026-11-22 — DIE KLASSE OHNE KONTO (`#/workspace/klasa/<klasse>/<baza>`): der QR-Code der Lehrerin führt hierher —
     * ein Konto anlegen, sich anmelden oder ohne Konto beitreten (`ClassPage.tsx`); wer schon drin ist, lernt gleich.
     */
    if (view === 'klasa' && here !== null && here.kind === 'view' && !signInWanted) {
      return (
        <PlainFrame>
          <Suspense fallback={<Loading />}>
            <ClassPage trail={here.trail} who={null} onWho={setWho} />
          </Suspense>
        </PlainFrame>
      );
    }

    /*
     * 2026-12-30 — A WORLD OF ORBIS WITHOUT AN ACCOUNT: with a personal link, a place in a class, a link of the group, or because everybody may read
     * it. What does not open says so there (`orbis/ui/Visit.tsx`). Only a world with its address: the list and what belongs to an author need one.
     */
    if (worldHere && !signInWanted) {
      return (
        <PlainFrame wide>
          <Suspense fallback={<Loading />}>
            <OrbisHome onSignIn={() => setSignInWanted(true)} />
          </Suspense>
        </PlainFrame>
      );
    }

    /*
     * DER LINK OHNE ZIEL (`#/dolacz/<T>`), ohne Konto: was er hier gibt und
     * wohin es geht — KEIN Angebot, ihn einem Konto hinzuzufügen. Das bekommt
     * nur, wer angemeldet ist (`JoinLink`); die Anmeldung ist einen Klick weit.
     */
    if (address.route === 'dolacz' && !signInWanted) {
      return (
        <PlainFrame>
          <Suspense fallback={<Loading />}>
            <JoinWithoutAccount token={address.slug} about={address.tail.length > 0} onSignIn={() => setSignInWanted(true)} />
          </Suspense>
        </PlainFrame>
      );
    }

    return (
      <PlainFrame>
        {/*
          Die übrigen Teile des Arbeitsplatzes brauchen ein Konto — und das wird
          GESAGT, statt den Menschen mit seinem Link vor einem Anmeldeformular
          stehen zu lassen, das ihn nicht meint.
        */}
        {linked && view !== 'calendar' && (
          <p className="wk-note">
            {rich(t('app.needsAccount'), { link: (s) => <a className="wk-link" href={viewPath('calendar')}>{s}</a> })}
          </p>
        )}
        {/* 2026-10-26 — w wydaniu „sms": SMS-y są w telefonie i działają bez konta (bez sieci też). */}
        {phoneHere() && (
          <p className="wk-note">
            {rich(t('app.smsAlone'), { link: (s) => <a className="wk-link" href={viewPath('sms')} onClick={() => setSignInWanted(false)}>{s}</a> })}
          </p>
        )}
        <SignIn onDone={setWho} />
      </PlainFrame>
    );
  }

  /* 0127 — ein Assistent will Recreatio lesen: erst angemeldet, dann die Wahl der Links. */
  if (address.route === 'polacz-ai') {
    return (
      <PlainFrame who={acting} onSignOut={signOutNow}>
        <Suspense fallback={<Loading />}>
          <AiConnect grantId={address.slug} who={acting} />
        </Suspense>
      </PlainFrame>
    );
  }

  if (address.route === 'pomoc') {
    return (
      <PlainFrame who={acting} onSignOut={signOutNow}>
        <Suspense fallback={<Loading />}>
          <AskedToHelp secret={address.slug ?? ''} who={acting} />
        </Suspense>
      </PlainFrame>
    );
  }

  /* 0065 — ein Link mit Zugang: erst angemeldet, dann das Zaproszenie. */
  if (address.route === 'dolacz') {
    return (
      <PlainFrame who={acting} onSignOut={signOutNow}>
        <Suspense fallback={<Loading />}>
          <JoinLink token={address.slug} who={acting} about={address.tail.length > 0} />
        </Suspense>
      </PlainFrame>
    );
  }

  /*
   * EINMAL ausgerechnet, und dann an beide.
   *
   * Der Kopf braucht es für den Weg, die Werkstatt für das Bild. Zweimal zu
   * rechnen hiesse: zwei Meinungen darüber, wo wir stehen — und die
   * auffällige wäre die, bei der der Weg etwas anderes sagt als die Seite.
   */
  const spot = spotOf(address);

  return (
    <Suspense fallback={<div className="wk-root wk-plain"><main className="wk-main"><Loading /></main></div>}>
      <Shells who={acting} spot={spot} onSignOut={signOutNow} cut={cut} />
    </Suspense>
  );
}

/**
 * 2026-11-22 — WELCHE WERKSTATT: die ganze, oder die kleine (nur die Nauka) für wer über eine Klasse kam (`shellChoice.ts`).
 * Solange das Konto es nicht gesagt hat und das Gerät es nicht weiss, wartet die Seite einen Augenblick.
 */
function Shells({ who, spot, onSignOut, cut }: { who: Who; spot: ReturnType<typeof spotOf>; onSignOut: () => void; cut: boolean }) {
  const shell = useShell(who.accountId);
  /* 2026-12-06 — die Wache nur, wo das Konto in einer Klasse lernt (`classMember.ts`). */
  const member = useSyncExternalStore(onClassMember, () => isClassMember(who.accountId));
  /* 2026-12-30 — somebody learned in a public world of Orbis in this tab before signing in: asked once whether it comes along. */
  const [visited] = useState(visitThere);
  if (shell === undefined) return <div className="wk-root wk-plain"><main className="wk-main"><Loading /></main></div>;
  return (
    <>
      {shell === 'learn'
        ? <LearnerShell who={who} spot={spot} onSignOut={onSignOut} cut={cut} />
        : <WorkspaceShell who={who} spot={spot} onSignOut={onSignOut} cut={cut} />}
      {/* 2026-12-06 — eine Sitzung meiner Klasse beginnt: sie öffnet sich über jeder Seite (`ClassSessions.tsx`). */}
      {visited && <Suspense fallback={null}><VisitOfAccount who={who} /></Suspense>}
      {(shell === 'learn' || member) && <Suspense fallback={null}><ClassSessionWatch who={who} /></Suspense>}
    </>
  );
}

export default App;
