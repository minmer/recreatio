/**
 * Eine öffentliche Seite — das, was unter `recreatio.pl/<adresse>` steht.
 *
 * <b>Ohne Konto, ohne Schlüssel, ohne Warten auf die Anmeldung.</b> Wer hier
 * ankommt, ist meistens niemand, den die Plattform kennt: ein Besucher, der
 * einen Link bekommen hat. Er bekommt die Seite und kein Formular.
 *
 * <b>Drei Zustände, nicht zwei.</b> „Wird geladen", „hier ist nichts" und „hier
 * steht etwas" sehen verschieden aus. Wer die ersten beiden zusammenwirft,
 * zeigt jedem Besucher für einen Moment eine leere Seite — und wer sie
 * wegklickt, bevor der Text da ist, kommt nicht wieder.
 *
 * <b>Und wer seinen Platz hier hat, sieht ihn auch hier.</b> Der
 * Platzschlüssel liegt im Browser (`seatKeep`), nicht in der Adresse — also
 * gilt er auf der ganzen Adresse und nicht nur auf der einen Seite, über die
 * man hereinkam. Vorher ging alles wieder zu, sobald man eine Seite
 * weiterging, und es sah aus, als hätte man den Link nie geöffnet.
 */

import { TakenAwayHere } from '../seats/TakenAwayHere';
import { WithSeat } from '../seats/WithSeat';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { loadPage, toDraft, type PageContent } from './page';
import { InHeader } from '../ui/headerSlot';
import { isDocPage } from './doc/docModel';
import { withoutGone } from './pageBin';
import { turned } from './doc/docTurn';
import { PersonAccessGate, PersonPicker, PersonProvider } from './pagePerson';
import { NoAccess, PageAccessContext } from './pageAccess';
import { PageLogicProvider } from './PageLogicView';
import { PageSubjectProvider, SubjectBar } from './pageSubject';
import { SiteMenu } from './SiteMenu';
import { useSeatStates } from '../seats/seatContext';
import { freshSeat, heldSeats, SEATS_EVENT, seatsExactly, seatsFor } from '../seats/seatKeep';
import { heldProofs } from '../links/linkAccess';
import { useHeldLinksStamp } from '../links/HeldLinkBar';
import { whoIsThere, WorkspaceError } from '../core/session';
import { loadParts } from './parts/catalog';
import { loadSite } from './site';
import { hashQuery, pageSteps, viewPath } from '../routes';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { readLook } from './slides/slideLook';
import { PageFooter } from '../reports/PageFooter';
import { useT } from '../core/i18n';
import { InLang } from './pageLang';
import { PageHead, StyledPage } from './PageStyleView';
import { gapOf } from './pageStyle';
import { later as laterOf } from '../ui/later';
import { AboutPage } from '../reports/AboutPage';

/* 2026-12-29 — jede Gestalt der Seite erst, wenn eine Seite sie hat: ein Dokument lädt weder Raster noch Slajdy noch Präsentation. */
const waiting = <Loading />;
const PageWhole = laterOf(() => import('./PageWhole').then((m) => m.PageWhole), waiting);
const PageParts = laterOf(() => import('./PageParts').then((m) => m.PageParts), waiting);
const PagePresentation = laterOf(() => import('./presentation/PagePresentation').then((m) => m.PagePresentation), waiting);
const PageSlides = laterOf(() => import('./slides/PageSlides').then((m) => m.PageSlides), waiting);
const DocHead = laterOf(() => import('./doc/PageDoc').then((m) => m.DocHead), null);
const TurnBar = laterOf(() => import('./doc/TurnView').then((m) => m.TurnBar), null);
const DocParts = laterOf(() => import('./doc/PageDoc').then((m) => m.DocParts), waiting);

/*
 * 2026-10-17 — DIE LEISTE EINES PLATZES (Bestätigen, Rozmowy, Kroki) nur, wenn
 * ein Link einen Platz gebracht hat: eine Seite ohne Link lud sie samt Rozmowa
 * und Formular mit, ohne je etwas davon zu zeigen.
 */
const SeatBarLater = lazy(() => import('../seats/SeatBar').then((m) => ({ default: m.SeatBar })));

function SeatBar({ path }: { path: string }) {
  const states = useSeatStates();
  const bar = states.length > 0 || freshSeat() !== null;
  return <><TakenAwayHere path={path} />{bar && <Suspense fallback={null}><SeatBarLater path={path} /></Suspense>}</>;
}

/**
 * Entweder eine Adresse — oder eine eigene Domain, die eine zeigt.
 *
 * Beides endet bei derselben Antwort; welcher Weg es war, sieht man ihr nicht
 * an, und das ist richtig so.
 */
export function PublicPage({ path, host, local }: { path?: string; host?: string; local?: string }) {
  const t = useT();
  const [page, setPage] = useState<PageContent | null | undefined>(undefined);
  const [failed, setFailed] = useState<string | null>(null);

  /* Nur mit Zugang — und ohne ihn (0050): „trzeba mieć dostęp", nicht „nic tu nie ma". */
  const [denied, setDenied] = useState<'needsaccess' | 'noaccess' | null>(null);

  /* 0130 — nach einer Meldung gesperrt: das wird gesagt, nicht „nic tu nie ma". */
  const [blocked, setBlocked] = useState(false);

  /* 0133 — die Seite „po wydarzeniu“ vor dem Ende: kein Fehler, nur noch nicht. */
  const [later, setLater] = useState(false);

  /* Neu laden, sobald ein Link hier bestätigt wurde — dann gilt er. */
  const [round, setRound] = useState(0);

  /*
   * UND SOBALD EIN NEUER LINK HIERHER FÜHRT — auch auf dieselbe Adresse. Wer
   * erst ohne Link auf der Seite stand („trzeba mieć dostęp“) und dann seinen
   * Link öffnet, bleibt auf demselben Pfad; ohne das bliebe die Absage stehen.
   */
  const arrived = freshSeat()?.token ?? null;

  /* 0073 — und sobald dieser Browser einen Link mit Zugang dazubekommt (oder vergisst). */
  const linksStamp = useHeldLinksStamp();

  /* 0171 — a page that was refused is asked for again once a place came to this browser with the account. */
  useEffect(() => {
    if (denied === null) return undefined;
    let alive = true;
    const again = () => setRound((n) => n + 1);
    window.addEventListener(SEATS_EVENT, again);
    void whoIsThere().then((who) => (who === null || !alive ? undefined : import('../seats/accountSeats').then((m) => m.placesOfAccount(who)))).catch(() => undefined);
    return () => { alive = false; window.removeEventListener(SEATS_EVENT, again); };
  }, [denied]);

  useEffect(() => {
    // Wer schnell zwischen zwei Adressen wechselt, bekommt sonst die Antwort
    // der ersten auf die zweite Seite geschrieben.
    let alive = true;
    setPage(undefined);
    setDenied(null);
    setBlocked(false);
    setLater(false);

    /*
     * DIE LINKS DIESES BROWSERS gehen mit: auf einer Seite nur mit Zugang
     * entscheiden sie, ob und für wen man sie sieht. Unter einer eigenen
     * Domain ist das Haus erst nach der Antwort bekannt — dann alle.
     */
    const seats = host !== undefined ? heldSeats() : seatsFor(path ?? '');

    // Unter einer eigenen Domain ist der Pfad LOKAL: was die Wurzel ist, setzt
    // der Dienst davor (`routes.localPath`).
    heldProofs()
      .then((links) => (host !== undefined ? loadSite(host, local ?? '', seats, links) : loadPage(path ?? '', seats, links)))
      /* The kinds that stand on it come along, all at once, so the first picture is the page and nothing moves after it. */
      .then(async (found) => { if (found !== null) await loadParts(found.parts.map((part) => part.kind)); return found; })
      .then((found) => { if (alive) setPage(found); })
      .catch((e) => {
        if (!alive) return;
        const verdict = e instanceof WorkspaceError ? e.verdict : null;
        if (verdict === 'needsaccess' || verdict === 'noaccess') setDenied(verdict);
        if (verdict === 'blocked') setBlocked(true);
        if (verdict === 'later') setLater(true);
        setFailed(e instanceof WorkspaceError ? e.message : t('pages.public.loadFailed'));
        setPage(null);
      });

    return () => { alive = false; };
  }, [path, host, local, round, arrived, linksStamp]);

  /* The tab, the history and a bookmark carry the name of the page. */
  const tabName = page?.title?.trim() ?? '';
  useEffect(() => {
    if (tabName === '') return undefined;
    const was = document.title;
    document.title = tabName;
    return () => { document.title = was; };
  }, [tabName]);

  if (page === undefined) return <Loading />;

  /*
   * KEIN ZUGANG. Führte ein Link hierher, der erst fragt, wer da ist, steht
   * zuerst die Frage — danach wird die Seite neu geholt, und der Link gilt.
   */
  if (page === null && denied !== null) {
    if (path === undefined) return <NoAccess verdict={denied} />;

    return (
      <WithSeat path={path}>
        <SeatBar path={path} />
        <UntilConfirmed path={path}><NoAccess verdict={denied} /></UntilConfirmed>
        <ReloadWhenConfirmed path={path} onConfirmed={() => setRound((n) => n + 1)} />
      </WithSeat>
    );
  }

  /* 0130 — die Seite ist nach einer Meldung gesperrt (der Dienst antwortet 451). */
  if (page === null && blocked) {
    return (
      <div className="ui-empty" data-page-blocked="">
        <h1 className="wk-h1">{t('pages.public.blocked')}</h1>
        <p className="wk-blocked">{t('pages.public.blockedText')}</p>
        <a className="wk-btn" href="#/">{t('pages.public.home')}</a>
      </div>
    );
  }

  /* 0133 — vorbereitet, aber erst nach dem Ende des Wydarzenie zu sehen: ruhig gesagt. */
  if (page === null && later) {
    return (
      <div className="ui-empty" data-page-later="">
        <h1 className="wk-h1">{t('pages.public.later')}</h1>
        <p>{t('pages.public.laterText')}</p>
        <a className="wk-btn" href="#/">{t('pages.public.home')}</a>
      </div>
    );
  }

  /* Wer auf einem toten Link landet, braucht einen Weg hinaus — nicht nur den Satz. */
  if (page === null) {
    return (
      <div className="ui-empty">
        <h1 className="wk-h1">{t('pages.public.nothing')}</h1>
        <p>{failed}</p>
        <a className="wk-btn" href="#/">{t('pages.public.home')}</a>
      </div>
    );
  }

  /*
   * 0121 — VERSIEGELT, und dieser Browser hat (noch) keinen Schlüssel. Ein Platz
   * öffnet seine Schlüssel erst gleich (`WithSeat`) — sobald er offen ist, wird
   * die Seite noch einmal geholt.
   */
  if (page.locked === true) {
    return (
      <WithSeat path={page.path}>
        <SeatBar path={page.path} />
        <SealedPage onRetry={() => setRound((n) => n + 1)} />
      </WithSeat>
    );
  }

  /* 2026-12-30 — `?nowa=1`: whoever may edit an older page looks at it in the new form; nothing is changed by that (`doc/docTurn.ts`). */
  const stands = page.parts.map(toDraft);
  const trying = page.editable === true && stands.length > 0 && !isDocPage(stands) && hashQuery().get('nowa') !== null;
  const parts = trying ? turned(stands, 'page') : stands;
  const mode = trying ? 'page' : page.mode;

  /*
   * Übernommen, aber noch nichts geschrieben. Das ist ein eigener Zustand und
   * kein Fehler: jemand hat die Adresse, und er hat sie noch nicht gefüllt.
   */
  if (page.title === null && parts.length === 0) {
    return (
      <div className="ui-empty">
        <h1 className="wk-h1">{t('pages.public.empty')}</h1>
        <p>{t('pages.public.emptyText', { path: page.path })}</p>
        <a className="wk-btn" href="#/">{t('pages.public.home')}</a>
      </div>
    );
  }

  /* 2026-11-05 — DIE SPRACHE DER SEITE (`look.lang`): gesetzt, sieht jeder Besucher sie; sonst seine eigene. */
  const pageLook = readLook(page.theme);
  /* 2026-12-29 — EIN DOKUMENT (`doc/docModel.ts`): dieselben Bausteine, in einer Folge gelesen. */
  const isDoc = isDocPage(parts);
  /* 2026-12-30 — also for its editor: the page as a visitor sees it. */
  const menuItems = page.menu == null ? [] : withoutGone(page.menu.items, page.menu.from, page.menu.gone);
  return (
    <InLang lang={pageLook.lang} main>
    <WithSeat path={page.path}>
      <PageAccessContext.Provider value={page.access ?? null}>
      <PersonProvider path={page.path}>
        {/* 0082 — WOVON DIE SEITE HANDELT („Wybór na stronie"): oben gewählt, von jedem Baustein genommen. */}
        <PageSubjectProvider subject={page.subject} path={page.path}>
        <PageLogicProvider logic={page.logic}>
          {/* 0054 — das Menü dieser Seite oder der nächsten darüber; es steht in der Kopfleiste. */}
          {page.menu != null && menuItems.length > 0 && (
            <InHeader>
              <SiteMenu items={menuItems} from={page.menu.from} here={page.aliasOf ?? page.path} />
            </InHeader>
          )}

          {/*
            0099 — WER DIE SEITE BEARBEITEN DARF, kommt von hier gleich in den
            Editor: in der Kopfleiste, bei jeder Art der Seite (auch Slajdy und
            Prezentacja), ohne den Inhalt zu verdecken.
          */}
          {page.editable === true && !trying && (
            <a className="wk-edit-pill" href={viewPath('pages', ...pageSteps(page.aliasOf ?? page.path))} data-edit-page="">
              <Icon name="edit" />
              {t('pages.public.edit')}
            </a>
          )}

          {/* 2026-12-30 — a page that fills the window has no foot: who answers for it, reporting and the legal pages stand behind one sign in the header. */}
          {!trying && (mode === 'slides' || mode === 'presentation' || (mode === 'page' && pageLook.whole === true)) && (
            <InHeader><AboutPage pageId={page.id} responsible={page.responsible} restricted={page.access?.restricted === true} /></InHeader>
          )}

          {/*
            0062 — ALS SLAJDY: jeder Baustein ein Bildschirm, Titel und Vorspann
            auf dem ersten. Dieselben Schranken davor wie auf der Seite.
          */}
          {mode === 'slides' ? (
            <UntilConfirmed path={page.path}>
              <PersonAccessGate>
                <SlidesBody path={page.path} parts={parts} theme={page.theme ?? null} title={page.title} lead={page.lead} />
              </PersonAccessGate>
            </UntilConfirmed>
          ) : !trying && mode === 'page' && pageLook.whole === true ? (
            /* 2026-12-25 — DIE GANZE SEITE für einen Baustein (`PageWhole.tsx`): eine Karte ist dann die Seite. */
            <UntilConfirmed path={page.path}>
              <PersonAccessGate>
                <PageWhole parts={parts} />
              </PersonAccessGate>
            </UntilConfirmed>
          ) : mode === 'presentation' ? (
            /* 0085 — ALS PREZENTACJA: Szenen, auf denen die Bausteine frei stehen. */
            <UntilConfirmed path={page.path}>
              <PersonAccessGate>
                <ShowBody path={page.path} parts={parts} theme={page.theme ?? null} title={page.title} pageId={page.id ?? null} />
              </PersonAccessGate>
            </UntilConfirmed>
          ) : (<>
          {/* 2026-11-06 — DER ENTWURF DER SEITE (`look.style`): Farben, Schrift, Titel und Band, Bausteine. */}
          <StyledPage style={pageLook.style}>
          {isDoc ? <DocHead page={page} path={page.aliasOf ?? page.path} parts={parts} style={pageLook.style} />
            : <PageHead title={page.title} lead={page.lead} style={pageLook.style} />}

          <SeatBar path={page.path} />

          <UntilConfirmed path={page.path}>
            {/*
              FÜR WEN — einmal, oben, für die ganze Seite. Die Rezerwacja, das
              Formular und die persönlichen Bausteine lesen dieselbe Wahl.
            */}
            <div className="wk-page-top"><PersonPicker /></div>
            <SubjectBar />

            {/*
              WER OBEN GEWÄHLT IST, MUSS ZUGANG HABEN — auf einer Seite nur mit
              Zugang. Sonst steht statt der Bausteine, dass es ihn braucht.
            */}
            <PersonAccessGate>
              {/*
                0098 — NUR DIE BAUSTEINE DER SEITE. Vorher standen hier, wenn die
                Seite keine persönlichen Bausteine hatte, die eingebauten Abschnitte
                (Zgłoszenie, kroki, …) — von selbst, auf jeder Seite, zu der ein
                Link führte. Was vom Formular erscheinen soll, legt die Kanzlei als
                Baustein auf die Seite, an seine Stelle.
              */}
              {isDoc ? <DocParts parts={parts} path={page.aliasOf ?? page.path} name={page.title} /> : <PageParts parts={parts} gap={gapOf(pageLook.style)} />}
            </PersonAccessGate>
          </UntilConfirmed>

          </StyledPage>

          {/* 0129/0130 — wer für die Seite geradesteht, wer den Dienst betreibt, „Zgłoś treść". */}
          <PageFooter pageId={page.id} responsible={page.responsible} restricted={page.access?.restricted === true} />
          {trying && <TurnBar page={page} onDone={() => setRound((n) => n + 1)} />}
          </>)}
        </PageLogicProvider>
        </PageSubjectProvider>
      </PersonProvider>
      </PageAccessContext.Provider>
    </WithSeat>
    </InLang>
  );
}

/**
 * 0121 — EINE VERSIEGELTE SEITE OHNE SCHLÜSSEL. Der Zugang ist da (sonst hätte
 * der Dienst sie gar nicht geschickt), aber kein Weg dieses Browsers öffnet
 * ihren Schlüssel. Öffnet ein Platz gerade seine Schlüssel, wird es gleich
 * noch einmal versucht — einmal je Platz, der aufgeht.
 */
function SealedPage({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  const states = useSeatStates();
  const tried = useRef(new Set<string>());

  useEffect(() => {
    for (const one of states) {
      if (one.state !== 'open' || tried.current.has(one.token)) continue;
      tried.current.add(one.token);
      onRetry();
      return;
    }
  }, [states, onRetry]);

  return (
    <div className="ui-empty">
      <h1 className="wk-h1">{t('pages.sealed.title')}</h1>
      <p>{t('pages.public.sealedText')}</p>
      <button type="button" className="wk-btn" onClick={onRetry}>{t('common.retry')}</button>
    </div>
  );
}



/**
 * ERST BESTÄTIGEN, DANN SEHEN (0046) — die ganze Seite, nicht nur der Link.
 *
 * Wartet ein Link, der HIERHER geführt hat, auf „Potwierdź, że to Ty", steht
 * nur die Frage da. Vorher erschienen darunter die Angaben eines ANDEREN
 * Platzes, den dieser Browser noch hielt (etwa ein früher geöffneter Link auf
 * einem geteilten Telefon) — mit Namen, Geburtsdatum und Adresse, obwohl
 * gerade niemand gezeigt hatte, wer er ist.
 */
function UntilConfirmed({ path, children }: { path: string; children: React.ReactNode }) {
  const states = useSeatStates();
  const fresh = freshSeat();
  const hereToken = fresh !== null && fresh.under === path ? fresh.token : null;
  const mine = useMemo(
    () => new Set([...(hereToken === null ? [] : [hereToken]), ...seatsExactly(path)]),
    [hereToken, path]);

  const asking = states.some((one) => one.state === 'verify' && mine.has(one.token));
  /* 0171 — the same for a link that opens nothing yet: the data of another place must not stand under it. */
  const waits = fresh !== null && hereToken !== null && states.some((one) => one.token === hereToken && (one.code === 'handed' || one.code === 'link-ended'));
  return asking || waits ? null : <>{children}</>;
}

/**
 * Ein Link, der hierher führte, hat eben die Frage beantwortet — dann die
 * Seite neu holen. NUR beim Übergang „fragt" → „offen": sonst lüde eine Seite,
 * die man nicht sehen darf, immer wieder.
 */
function ReloadWhenConfirmed({ path, onConfirmed }: { path: string; onConfirmed: () => void }) {
  const states = useSeatStates();
  const asked = useRef(new Set<string>());
  const exact = useMemo(() => new Set(seatsExactly(path)), [path]);

  useEffect(() => {
    for (const one of states) {
      if (one.state === 'verify') asked.current.add(one.token);
      else if (one.state === 'open' && asked.current.has(one.token) && exact.has(one.token)) {
        asked.current.delete(one.token);
        onConfirmed();
      }
    }
  }, [states, exact, onConfirmed]);

  return null;
}

/**
 * 0062 — DIE SEITE ALS SLAJDY. Für wen gehandelt wird und die Links stehen auf
 * dem ersten Slajd; die eingebauten Abschnitte, wenn sie gelten, auf dem letzten.
 */
function SlidesBody({ path, parts, theme, title, lead }: {
  path: string;
  parts: ReturnType<typeof toDraft>[];
  theme: string | null;
  title: string | null;
  lead: string | null;
}) {
  const look = useMemo(() => readLook(theme), [theme]);

  return (
    <PageSlides
      parts={parts}
      look={look}
      title={title}
      lead={lead}
      extra={<><SeatBar path={path} /><div className="wk-page-top"><PersonPicker /></div><SubjectBar /></>}
    />
  );
}

/**
 * 0085 — DIE SEITE ALS PRÄSENTATION. Titel und Vorspann der Seite stehen nicht
 * darauf (die Szenen sagen, was sie sagen); für wen, und die Links, stehen
 * klein oben links, solange es etwas zu sagen gibt.
 */
function ShowBody({ path, parts, theme, title, pageId }: {
  path: string;
  parts: ReturnType<typeof toDraft>[];
  theme: string | null;
  title: string | null;
  /** 2026-10-21 — unter ihr merkt sich ein Przebieg Antworten und Stelle. */
  pageId: string | null;
}) {
  const look = useMemo(() => readLook(theme), [theme]);

  return (
    <PagePresentation
      parts={parts}
      look={look}
      title={title}
      pageId={pageId}
      pagePath={path}
      extra={<><SeatBar path={path} /><div className="wk-page-top"><PersonPicker /></div><SubjectBar /></>}
    />
  );
}

