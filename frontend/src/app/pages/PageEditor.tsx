/**
 * Eine übernommene Adresse: was darauf steht, und wer daran darf.
 *
 * <b>Zwei verschiedene Dinge auf einer Karte, und der Unterschied wird
 * gesagt.</b> Titel und Text sind ÖFFENTLICH und liegen im Klartext — sie
 * werden ohne Konto ausgeliefert. Die Zugänge daneben sind unterschriebene
 * Zertifikate: der Dienst kann sie nicht herstellen, nur prüfen.
 *
 * <b>Zwei Stufen, und sie decken einander nicht</b> (Kernel 3.5):
 * `write` darf ändern, `certify` darf weitergeben und Unterseiten öffnen. Wer
 * beides soll, bekommt beides — das ist die Stelle, an der jemand einmal
 * hinsehen muss, und deshalb steht sie hier als zwei Einträge und nicht als
 * ein Schalter.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { loadPage, pageModeOf, pageViewOf, savePage, savePageLook, savePageSubject, saveParts, toDraft, type DraftPart, type PageMode, type PageView } from './page';
import { wholePartOf } from './PageWhole';
import { partOf } from './parts/registry';
import { useBreakpoint, withLang } from './layout';
import { MassOffice } from '../masses/MassOffice';
import { MenuEditor } from './MenuEditor';
import { DeletePage } from './DeletePage';
import { PageBuilder } from './PageBuilder';
import { logicKey, PageLogicEditor } from './PageLogicEditor';
import { pagePath } from '../routes';
import { SlidesEditor } from './slides/SlidesEditor';
import { PresentationEditor } from './presentation/PresentationEditor';
import { PageJson } from './PageJsonPanel';
import { NO_LOOK, readLook, writeLook, type Look } from './slides/slideLook';
import { PageStyleEditor } from './PageStyleEditor';
import { readSubject, SubjectSettings, writeSubject, type SubjectDecl } from './pageSubject';
import { WorkspaceError, type Who } from '../core/session';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';
import { ShareButton } from '../links/Share';
import { toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { PageResponsible } from './PageResponsible';
import type { PageResponsible as Responsible } from '../areas/controllers';
import { useT, type Lang } from '../core/i18n';
import { LangPick } from '../ui/LangPick';
import { ChangeLine } from '../roles/ChangeLine';
import { changeThing } from '../roles/change';
import { WhoReads } from '../people/WhoReadsBox';
import { isDocPage, looksStacked, stack, unmark, docOrder } from './doc/docModel';
import { formBefore } from './doc/docTurn';
import { later } from '../ui/later';
import type { DocHandle } from './doc/DocEditor';
import { PageClash } from './PageClash';
import { createPartsSaver } from './partsSaver';

/* 2026-12-29 — a page as a document (DECISIONS.md R3): its own editor; pages in the older forms stay with this one. */
const DocEditor = later(() => import('./doc/DocEditor').then((m) => m.DocEditor), <Loading />);
const DraftLine = later(() => import('./doc/DocFoot').then((m) => m.DraftLine), null);
const TurnLine = later(() => import('./doc/TurnView').then((m) => m.TurnLine), null);
const TurnBackLine = later(() => import('./doc/TurnView').then((m) => m.TurnBackLine), null);

/** Was ein Knopf speichert: Titel und Text, das Thema der Seite, die Bausteine mit dem Aussehen — oder alles neu. */
type Saved = 'text' | 'subject' | 'modules' | 'all';

export function PageEditor({ path, who, onOpenModule, onBin, accessAreaIds = [] }: {
  path: string;
  who: Who;

  /** 0094 — die Bereiche, zu denen die Seite Zugang verlangt (`PageCard`) — für „Udostępnij". */
  accessAreaIds?: readonly string[];

  /** Den Baustein aufschlagen — als Unterseite DIESER Seite (`Workspace`). */
  onOpenModule: (moduleId: string) => void;

  /** 0169 — the page went into the bin (`true`), or is back. */
  onBin: (gone: boolean) => void;
}) {
  const t = useT();

  const [title, setTitle] = useState('');
  const [lead, setLead] = useState('');
  const [parts, setParts] = useState<readonly DraftPart[]>([]);

  /* 0062 — Seite oder Slajdy (0085: oder Prezentacja), und ihr Aussehen. Gespeichert mit den Modulen. */
  const [mode, setMode] = useState<PageMode>('page');
  const [pageLook, setPageLook] = useState<Look>(NO_LOOK);
  /* 2026-12-25 — wie der Editor die Art nennt: 'whole' ist eine Seite mit Bausteinen und `whole` im Aussehen. */
  const view: PageView = pageViewOf(mode, pageLook);
  const chooseView = (next: PageView) => {
    const { whole: _was, ...rest } = pageLook;
    setPageLook(next === 'whole' ? { ...rest, whole: true } : rest);
    setMode(next === 'whole' ? 'page' : next);
  };
  const wholeBreakpoint = useBreakpoint();
  const wholeShown = view === 'whole' ? wholePartOf(parts, new Set(), new Map(), wholeBreakpoint) : null;
  const wholeRest = wholeShown === null ? 0 : parts.length - 1;
  const partLabel = (one: DraftPart): string => (typeof one.config.title === 'string' && one.config.title.trim() !== '' ? one.config.title.trim() : partOf(one.kind)?.label ?? one.kind);
  const [lookDirty, setLookDirty] = useState(false);
  const [loaded, setLoaded] = useState(0);

  /* 0082 — „Wybór na stronie": wovon die Seite handelt. Eigener Knopf — er gilt sofort für alle Bausteine. */
  const [subject, setSubject] = useState<SubjectDecl | null>(null);
  const [subjectDirty, setSubjectDirty] = useState(false);

  /* Die Karte der Seite (0048) — und ob sie gerade aufgeklappt ist. */
  const [logic, setLogic] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);

  /* Die Anordnung geht als GANZES hinaus. Ein Knopf, der immer anklickbar ist,
     sagt nicht, ob noch etwas offen ist — deshalb merkt sich das der Editor. */
  const [dirty, setDirty] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  /* 0064 — nach einem Import liest das Menü neu; es hält seinen Stand selbst. */
  const [menuKey, setMenuKey] = useState(0);

  /* 0121 — versiegelt, und dieser Browser hat ihren Schlüssel nicht: dann kein Editor, der Leeres speichern könnte. */
  const [locked, setLocked] = useState(false);
  /* 0121 — versiegelt (und offen, weil der Schlüssel da ist): der Satz unter Titel und Text sagt es. */
  const [sealedPage, setSealedPage] = useState(false);
  /* 0129 — wer für die Seite geradesteht (`undefined`: nicht geladen). */
  const [responsible, setResponsible] = useState<Responsible | null | undefined>(undefined);
  const [pageId, setPageId] = useState<string | undefined>(undefined);
  /* 0169 — is there a bin? Without it nothing of it is shown. */
  const [bin, setBin] = useState(false);
  /* The page is there but could not be read (no network, a fault): then no editor, because an empty one would save itself over it. */
  const [unread, setUnread] = useState<string | null>(null);
  /* What the document still has to send goes out before anything reads the page again. */
  const docEdit = useRef<DocHandle | null>(null);
  /* Every save of the parts goes through one hand, which knows on what it was written; `clash`: the page is another one by now. */
  const [clash, setClash] = useState(false);
  const words = useRef('');
  words.current = t('pages.editor.clash.title');
  const saver = useMemo(() => createPartsSaver({
    save: (next, seen) => saveParts(path, next, seen), load: () => loadPage(path), onChanged: () => setClash(true), words: () => words.current
  }), [path]);
  /* An empty page starts as a document; whoever wants another form for it says so. */
  const [otherForm, setOtherForm] = useState(false);
  const isDoc = view === 'page' && (isDocPage(parts) || (parts.length === 0 && !otherForm && !dirty));

  /* 2026-12-26 — was gespeichert wurde. Alles andere, was noch offen ist, bleibt beim Neuladen stehen (vorher war es fort). */
  const open = useRef({ dirty, lookDirty, subjectDirty });
  open.current = { dirty, lookDirty, subjectDirty };

  /* `quiet`: ohne „Wczytywanie…" dazwischen — nach einem Import bleibt das JSON-Fach mit seinem Ergebnis stehen. */
  const look = useCallback(async (quiet = false, saved: Saved = 'all') => {
    const keep = saved === 'all' ? { dirty: false, lookDirty: false, subjectDirty: false }
      : saved === 'modules' ? { dirty: false, lookDirty: false, subjectDirty: open.current.subjectDirty }
      : { ...open.current, ...(saved === 'subject' ? { subjectDirty: false } : {}) };
    if (!quiet) setReady(false);
    setFailed(null);

    try {
      /* Everything is read anew: what the document has not sent belongs to the version that goes. */
      if (saved === 'all') docEdit.current?.drop();
      const page = await saver.read(() => loadPage(path));
      setClash(false);
      setUnread(null);
      setLocked(page.locked === true);
      setSealedPage(page.seal != null);
      setPageId(page.id);
      setBin(page.bin === true);
      if (saved === 'all' || saved === 'text') {
        setTitle(page.title ?? '');
        setLead(page.lead ?? '');
      }
      if (!keep.dirty) setParts(page.parts.map(toDraft));
      setLogic(page.logic ?? null);
      if (!keep.lookDirty) {
        setMode(pageModeOf(page.mode));
        setPageLook(readLook(page.theme));
      }
      stored.current = { parts: page.parts.map(toDraft), mode: pageModeOf(page.mode), look: readLook(page.theme) };
      if (!keep.subjectDirty) setSubject(readSubject(page.subject ?? null));
      /* `undefined` (ein Dienst von vorher schickt es nicht) ist kein „niemand". */
      setResponsible(page.responsible);
    } catch (e) {
      // Eine Adresse ohne Seite ist der Normalfall beim ersten Mal. Nach einem Speichern bleibt stehen, was da steht.
      stored.current = null;
      const none = (e as { status?: number } | null)?.status === 404;
      if (saved === 'all') setUnread(none ? null : e instanceof WorkspaceError ? e.message : t('pages.editor.failed'));
      if (saved === 'all' && none) {
        setTitle('');
        setLead('');
        setParts([]);
        setLogic(null);
        setMode('page');
        setPageLook(NO_LOOK);
        setSubject(null);
        setResponsible(undefined);
      }
    }

    setDirty(keep.dirty);
    setLookDirty(keep.lookDirty);
    setSubjectDirty(keep.subjectDirty);
    /* §15 — nach jedem Laden (auch nach dem Speichern) den Verlauf neu lesen. */
    setLoaded((n) => n + 1);


    setReady(true);
  }, [path, who, saver]);

  useEffect(() => { void look(); }, [look]);

  /*
   * 2026-12-26 — DIE SPRACHE EINER SEITE ODER EINES BAUSTEINS WIRD GLEICH GESPEICHERT. Sie stand nur im Bild und ging mit jedem anderen
   * Speichern (Titel, Thema, ein geöffneter Baustein) oder beim Weggehen verloren. Hinaus geht nur sie: der zuletzt gespeicherte Stand
   * mit der neuen Sprache — was sonst noch offen ist, bleibt offen.
   */
  const stored = useRef<{ readonly parts: readonly DraftPart[]; readonly mode: PageMode; readonly look: Look } | null>(null);
  const saveLang = async (todo: () => Promise<void>): Promise<boolean> => {
    setBusy(t('pages.editor.saving'));
    setFailed(null);
    try {
      await todo();
      toast(t('i18n.langSaved'), { kind: 'ok' });
      return true;
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pages.editor.failed'));
      return false;
    } finally {
      setBusy(null);
    }
  };
  /* Wer einen Baustein aufschlägt, verlässt die Seite: das Aussehen geht mit hinaus. */
  const saveOpen = async (next: readonly DraftPart[]): Promise<void> => {
    await saver.send(next);
    if (lookDirty) await savePageLook(path, { mode, theme: writeLook(pageLook) });
  };
  const inLang = (had: Look, lang: Lang | null): Look => {
    const { lang: _was, ...rest } = had;
    return lang === null ? rest : { ...rest, lang };
  };
  const setPageLang = (lang: Lang | null): void => {
    setPageLook(inLang(pageLook, lang));
    const was = stored.current;
    if (was === null) { setLookDirty(true); return; }
    void saveLang(async () => {
      const next = inLang(was.look, lang);
      await savePageLook(path, { mode: was.mode, theme: writeLook(next) });
      stored.current = { ...was, look: next };
    }).then((ok) => { if (!ok) setLookDirty(true); });
  };
  const setPartLang = (partId: string, lang: Lang | null): void => {
    setParts((had) => had.map((p) => (p.id === partId ? { ...p, layout: withLang(p.layout, lang) } : p)));
    const was = stored.current;
    /* Ein Baustein, den es im Dienst noch nicht gibt, geht mit den übrigen hinaus. */
    if (was === null || !was.parts.some((p) => p.id === partId)) { setDirty(true); return; }
    void saveLang(async () => {
      const next = was.parts.map((p) => (p.id === partId ? { ...p, layout: withLang(p.layout, lang) } : p));
      await saver.send(next);
      stored.current = { ...was, parts: next };
    }).then((ok) => { if (!ok) setDirty(true); });
  };

  /** `true`, wenn es geklappt hat — dann darf der Aufrufer „Zapisane" sagen. */
  const act = async (what: string, todo: () => Promise<unknown>, saved: Saved = 'modules'): Promise<boolean> => {
    setBusy(what);
    setFailed(null);

    try {
      /* The document says itself what could not be saved; reading the page again would throw it away. */
      const open = async () => docEdit.current === null || docEdit.current.flush();
      if (!(await open())) { setFailed(t('pages.editor.failed')); return false; }
      await todo();
      /* … and what was written while that went on. */
      if (!(await open())) { setFailed(t('pages.editor.failed')); return false; }
      await look(false, saved);
      return true;
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pages.editor.failed'));
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!ready) return <Loading label={t('pages.editor.loading')} />;

  /* The other version, or mine: until then nothing is saved. */
  const clashNote = !clash ? null : (
    <PageClash
      onTheirs={() => look(false, 'all')}
      onMine={async () => {
        saver.anyway();
        setClash(false);
        if (docEdit.current !== null) await docEdit.current.sendAll();
        else await act(t('pages.editor.savingModules'), () => saveOpen(parts));
      }}
    />
  );

  if (unread !== null) {
    return (
      <div className="ui-empty" data-page-unread="">
        <p role="alert">{unread}</p>
        <button type="button" className="wk-btn" onClick={() => void look()}>{t('common.retry')}</button>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="ui-empty">
        <h2 className="wk-h2">{t('pages.sealed.title')}</h2>
        <p>{t('pages.editor.lockedText')}</p>
        <button type="button" className="wk-btn" onClick={() => void look()}>{t('common.retry')}</button>
      </div>
    );
  }


  /** A document in another form: the marks go, the parts stay. */
  const leaveDoc = (next: PageView) => void act(t('pages.editor.saving'), async () => {
    if (parts.length > 0) await saver.send(unmark(parts));
    const { whole: _was, ...rest } = pageLook;
    await savePageLook(path, { mode: next === 'whole' ? 'page' : next, theme: writeLook(next === 'whole' ? { ...rest, whole: true } : rest) });
    setOtherForm(true);
  }, 'all');

  const textForm = (
      <form
        className="wk-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy === null && title.trim() !== '') {
            void act(t('pages.editor.saving'), () =>
              savePage(path, { title: title.trim(), lead: lead.trim() === '' ? null : lead.trim() }), 'text'
            ).then((ok) => { if (ok) toast(t('pages.editor.saved'), { kind: 'ok' }); });
          }
        }}
      >
        <label className="wk-field">
          <span>{t('pages.editor.title')}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>

        <label className="wk-field">
          <span>{t('pages.editor.text')}</span>
          <textarea rows={5} value={lead} onChange={(e) => setLead(e.target.value)} />
        </label>

        <p className="wk-hint">
          {sealedPage
            ? t('pages.editor.textSealed')
            : accessAreaIds.length > 0
              ? t('pages.editor.textAccess')
              : t('pages.editor.textPublic')}
        </p>

        {failed !== null && <p className="wk-error">{failed}</p>}

        <div className="wk-actions">
          <button type="submit" className="wk-btn" disabled={busy !== null || title.trim() === ''}>
            {busy ?? t('common.save')}
          </button>
        </div>
      </form>
  );

  /* The settings of a page that are the same in every form. */
  const access = (
    <>
      <PageResponsible path={path} isPublic={accessAreaIds.length === 0} responsible={responsible} />
      {/* §15.3 — wer zuletzt änderte (Rolle · Person · Zeit), und davor. Nur für die, die hier ändern dürfen. */}
      <ChangeLine thing={changeThing.page(path)} areas={accessAreaIds} refresh={loaded} />
      {/* Paket 6 — eine Seite nur mit Zugang: wer die Gruppen liest, an die sie gebunden ist. */}
      {accessAreaIds.map((areaId) => <WhoReads key={areaId} areaId={areaId} />)}
      {/* 0054 — DAS MENÜ steht auch über der Seite, und es gilt für sie und alle darunter. Zugeklappt, bis man es braucht. */}
      <details className="wk-fold wk-menued-fold">
        <summary>{t('pages.editor.menu')}</summary>
        <MenuEditor key={menuKey} path={path} />
      </details>
    </>
  );
  const langPick = (
      <div className="wk-field" title={t('i18n.pageLangNote')}>
        <span>{t('i18n.pageLang')}</span>
        <LangPick value={pageLook.lang ?? null} follow={t('i18n.followVisitor')} label={t('i18n.pageLang')} disabled={busy !== null}
          onChange={setPageLang} />
      </div>
  );
  /* 2026-11-06 — DER ENTWURF DER SEITE: Farben, Titel und Band, Schrift, Breite, Bausteine (`look.style`). */
  const styleEditor = (
      <PageStyleEditor
        value={pageLook.style}
        title={title}
        lead={lead}
        busy={busy !== null}
        onChange={(style) => {
          const { style: _was, ...rest } = pageLook;
          setPageLook(style === undefined ? rest : { ...rest, style });
          setLookDirty(true);
        }}
      />
  );
  const json = (
      <PageJson
        now={{ path, title, lead, mode, look: pageLook, parts, logic, subject: writeSubject(subject) }}
        who={who}
        unsaved={dirty || lookDirty}
        onDone={async () => { await look(true); setMenuKey((n) => n + 1); }}
      />
  );

  const subjectFold = (
      <details className="wk-fold" open={subject !== null || subjectDirty}>
        <summary>{subject === null ? t('pages.editor.subject') : t('pages.editor.subjectSet')}</summary>
        <SubjectSettings value={subject} busy={busy !== null} onChange={(next) => { setSubject(next); setSubjectDirty(true); }} />
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy !== null || !subjectDirty}
            onClick={() => void act(t('pages.editor.savingSubject'), () => savePageSubject(path, writeSubject(subject)), 'subject')}>
            {busy ?? t('pages.editor.saveSubject')}
          </button>
        </div>
      </details>
  );
  const logicMap = (
    <>
      <h3 className="wk-h2">
        {t('pages.editor.logicMap')}{' '}
        <button type="button" className="wk-link-btn" aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)}>
          {t(mapOpen ? 'pages.editor.fold' : logic === null ? 'pages.editor.open' : 'pages.editor.openSet')}
        </button>
      </h3>

      {mapOpen && (
        dirty || lookDirty ? (
          <p className="wk-warn">{t('pages.editor.saveFirst')}</p>
        ) : (
          <PageLogicEditor
            key={logicKey(logic, parts)}
            path={path}
            parts={parts}
            logic={logic}
            who={who}
            onSaved={setLogic}
          />
        )
      )}
    </>
  );

  const remove = bin && path !== '' && (
    <DeletePage path={path} title={title} who={who} onChanged={onBin}
      blocked={dirty || lookDirty || subjectDirty ? t('pageBin.saveFirst') : null}
      flush={async () => docEdit.current === null || docEdit.current.flush()} />
  );

  if (isDoc) {
    return (
      <div className="wk-page-edit" data-page-doc="">
        <PageHeader
          title={<span className="pd-address">{path === '' ? 'recreatio.pl' : `recreatio.pl/${path}`}</span>}
          actions={(
            <>
              <a className="wk-btn wk-btn-quiet" href={pagePath(path)}><Icon name="eye" />{t('pages.editor.view')}</a>
              <ShareButton label={t('pages.editor.share')} className="wk-btn wk-btn-quiet"
                target={{ title: title.trim() === '' ? path : title.trim(), aim: path, areaIds: accessAreaIds, open: accessAreaIds.length === 0 }} />
            </>
          )}
        />
        {clashNote}
        <DraftLine path={path} areaIds={accessAreaIds} who={who} title={title} parts={parts} />
        {/* Nobody answers for a public page: it cannot be saved, so this comes first. */}
        {responsible === null && accessAreaIds.length === 0 && <PageResponsible path={path} isPublic responsible={responsible} />}
        <DocEditor
          key={path} path={path} pageId={pageId} who={who} title={title} lead={lead} style={pageLook.style} parts={parts} responsible={responsible}
          onText={(nextTitle, nextLead) => { setTitle(nextTitle); setLead(nextLead); }}
          onParts={setParts}
          onSavedParts={(saved) => { if (stored.current !== null) stored.current = { ...stored.current, parts: saved }; setLoaded((n) => n + 1); }}
          onOpenModule={onOpenModule}
          handle={docEdit} send={saver.send} stopped={clash}
          onStarted={() => void look(true)}
        />
        {formBefore(parts) !== null && (
          <TurnBackLine path={path} flush={async () => docEdit.current === null || docEdit.current.flush()} onDone={() => void look()} />
        )}
        <details className="wk-fold pd-rest" data-page-rest="">
          <summary>{t('pageDocEdit.rest')}</summary>
          {access}
          {langPick}
          {styleEditor}
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy !== null || !lookDirty}
              onClick={() => void act(t('pages.editor.saving'), () => savePageLook(path, { mode, theme: writeLook(pageLook) }), 'all')}>{busy ?? t('pageDocEdit.saveLook')}</button>
          </div>
          {failed !== null && <p className="wk-error">{failed}</p>}
          {subjectFold}
          {json}
          {logicMap}
          {parts.some((part) => part.kind === 'masses') && <MassOffice who={who} heading />}
          <h3 className="wk-h2">{t('pageDocEdit.forms.title')}</h3>
          <p className="wk-hint">{t('pageDocEdit.forms.says')}</p>
          <div className="wk-actions">
            {([['page', 'pages.editor.modePage'], ['whole', 'pages.editor.modeWhole'], ['slides', 'pages.editor.modeSlides'], ['presentation', 'pages.editor.modePresentation']] as const).map(([value, label]) => (
              <button key={value} type="button" className="wk-btn wk-btn-quiet" disabled={busy !== null} data-other-form={value} onClick={() => leaveDoc(value)}>{t(label)}</button>
            ))}
          </div>
          {remove}
        </details>
      </div>
    );
  }

  return (
    <div className="wk-page-edit">
      <PageHeader
        title={title.trim() !== '' ? title : path === '' ? 'recreatio.pl' : path}
        meta={<a href={`#/${path}`}>{`recreatio.pl/${path}`}</a>}
        actions={(
          <>
            <a className="wk-btn wk-btn-quiet" href={pagePath(path)}><Icon name="eye" />{t('pages.editor.view')}</a>
            {/* 0094 — die Adresse weitergeben; verlangt die Seite Zugang, mit einem Link, der ihn gibt. */}
            <ShareButton label={t('pages.editor.share')} className="wk-btn wk-btn-quiet"
              target={{ title: title.trim() === '' ? path : title.trim(), aim: path, areaIds: accessAreaIds, open: accessAreaIds.length === 0 }} />
          </>
        )}
      />

      {clashNote}
      {access}
      <DraftLine path={path} areaIds={accessAreaIds} who={who} title={title} parts={parts} />
      {parts.length > 0 && <TurnLine path={path} unsaved={dirty || lookDirty} />}
      {/* The frames are a document's, only the mark went (an import of an older app). */}
      {view === 'page' && looksStacked(parts) && (
        <div className="wk-note" data-doc-again="">
          <button type="button" className="wk-btn wk-btn-quiet" disabled={busy !== null || dirty}
            onClick={() => void act(t('pages.editor.saving'), () => saver.send(stack(docOrder(parts))))}>{t('pageDocEdit.asDoc')}</button>
        </div>
      )}

      {textForm}

      {/*
        0082 — WOVON DIE SEITE HANDELT. Etwa „ein Mensch aus dem Formular
        Zapisy": oben auf der Seite steht dann die Auswahl (◀ ▶), und die
        Bausteine „Panel osoby" zeigen den Gewählten.
      */}
      {subjectFold}

      <h3 className="wk-h2">{t('pages.editor.modules')}</h3>

      {/*
        0062 — WIE DIE SEITE ERSCHEINT. Als Seite: die Bausteine im Raster, wie
        bisher. Als Slajdy: jeder Baustein ein Bildschirm, mit eigenem Hintergrund
        — wie die Ereignisseiten des Altbestands.
      */}
      <div className="wk-seg" role="group" aria-label={t('pages.editor.modeLabel')}>
        {([['page', 'pages.editor.modePage'], ['whole', 'pages.editor.modeWhole'], ['slides', 'pages.editor.modeSlides'], ['presentation', 'pages.editor.modePresentation']] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={view === value} disabled={busy !== null}
            className={view === value ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} data-page-view={value}
            onClick={() => { if (view !== value) { chooseView(value); setLookDirty(true); } }}>
            {t(label)}
          </button>
        ))}
      </div>

      {/* 2026-11-05 — DIE SPRACHE DER SEITE (im Aussehen, `look.lang`): ohne Wahl jeder Besucher in seiner. */}
      {langPick}

      {mode === 'presentation' ? (
        /*
          0085 — PREZENTACJA: Szenen, auf denen die Bausteine frei stehen, mit
          Schritten, Übergängen, einer Kamera durch den Raum und Bausteinen, die
          von einer Szene zur nächsten wandern.
        */
        <PresentationEditor
          path={path}
          parts={parts}
          look={pageLook}
          title={title}
          busy={busy !== null}
          onChange={(next) => { setParts(next); setDirty(true); }}
          onLook={(next) => { setPageLook(next); setLookDirty(true); }}
          onOpenModule={(moduleId, next) => {
            setParts(next);
            void act(t('pages.editor.savingModules'), () => saveOpen(next)).then((ok) => {
              if (!ok) { setDirty(true); return; }
              setDirty(false);
              onOpenModule(moduleId);
            });
          }}
        />
      ) : mode === 'slides' ? (
        <SlidesEditor
          path={path}
          parts={parts}
          look={pageLook}
          title={title}
          lead={lead}
          busy={busy !== null}
          onChange={(next) => { setParts(next); setDirty(true); }}
          onLook={(next) => { setPageLook(next); setLookDirty(true); }}
          onOpenModule={(moduleId, next) => {
            setParts(next);
            void act(t('pages.editor.savingModules'), () => saveOpen(next)).then((ok) => {
              if (!ok) { setDirty(true); return; }
              setDirty(false);
              onOpenModule(moduleId);
            });
          }}
        />
      ) : (<>
      {view === 'whole' ? (
        /* 2026-12-25 — DIE GANZE SEITE: was erscheint, und was nicht. */
        <div className="wk-note" data-page-whole-note="">
          <p>{t('pages.editor.wholeHint')}</p>
          {wholeShown !== null && <p><strong>{t('pages.editor.wholeShows', { name: partLabel(wholeShown) })}</strong>{wholeRest > 0 ? ` ${t('pages.editor.wholeRest', { count: wholeRest })}` : ''}</p>}
          {wholeShown === null && <p>{t('pages.editor.wholeNone')}</p>}
        </div>
      ) : styleEditor}
      <PageBuilder
        parts={parts}
        path={path}
        busy={busy !== null}
        onChange={(next) => { setParts(next); setDirty(true); }}
        onPartLang={setPartLang}

        /*
          ERST SPEICHERN, DANN HINÜBER. Was der Editor gerade geändert hat,
          steht nur im Bild: dass diese Stelle DIESEN Bogen zeigt. Ohne das
          Speichern wäre der Bogen angelegt und die Seite wüsste nichts
          davon — und die einzige Spur davon wäre eine Adresse, die auf
          einen Baustein zeigt, der dort nicht steht.
        */
        onOpenModule={(moduleId, next) => {
          setParts(next);

          void act(t('pages.editor.savingModules'), () => saveOpen(next)).then((ok) => {
            if (!ok) { setDirty(true); return; }
            setDirty(false);
            onOpenModule(moduleId);
          });
        }}
      />
      </>)}


      <div className="wk-actions">
        <button
          type="button"
          className="wk-btn"
          disabled={busy !== null || (!dirty && !lookDirty)}
          onClick={() => void act(t(mode === 'slides' ? 'pages.editor.savingSlides' : mode === 'presentation' ? 'pages.editor.savingPresentation' : 'pages.editor.savingModules'), async () => {
            if (dirty) await saver.send(parts);
            if (lookDirty) {
              const saved = await savePageLook(path, { mode, theme: writeLook(pageLook) });
              /* Ein Dienst, der die Art nicht kennt, speichert eine Seite mit Bausteinen — das soll niemand erst auf der Seite merken. */
              if (saved.mode !== mode) throw new Error(t('pages.editor.modeRefused'));
            }
          })}
        >
          {busy ?? t(mode === 'slides' ? 'pages.editor.saveSlides' : mode === 'presentation' ? 'pages.editor.savePresentation' : 'pages.editor.saveModules')}
        </button>

        {!dirty && !lookDirty && busy === null && <span className="wk-blocker">{t('pages.editor.unchanged')}</span>}
      </div>

      {/*
        0064 — DIE GANZE SEITE ALS JSON: hinaus mit allem (Bausteine mit Inhalt,
        Formulare mit Fragen, Menü, Karte), herein an Ort und Stelle — und
        daneben die Beschreibung, wie das Dokument aussieht. Nimmt auch ein
        Ereignis des Altbestands an (vorher `SlidesImport`).
      */}
      {json}

      {/*
        DIE KARTE DER SEITE (0048): wann welcher Baustein zu sehen ist, und
        die Schritte, aus denen „Kroki osoby" seine Liste zeichnet. Zugeklappt
        — sie ist gross, und nicht jede Seite braucht sie.
      */}
      {logicMap}

      {/*
        Die Kanzlei erscheint erst, wenn die Seite einen Messplan ZEIGT.
        Der Baustein ist die Erklärung „hier gibt es Messen"; ohne ihn stünde
        auf jeder Seite ein Formular für etwas, das dort nicht vorkommt.

        Ein Henne-Ei-Fall ist das nicht: man legt den Baustein ab, speichert die
        Module, und die Kanzlei steht da — bevor die erste Messe existiert.
      */}
      {parts.some((part) => part.kind === 'masses') && <MassOffice who={who} heading />}

      {remove !== false && <details className="wk-fold" data-page-rest=""><summary>{t('common.more')}</summary>{remove}</details>}

      {/*
        HIER STANDEN: die Fragen des Formulars, „Kto ma dostęp" und „Otwórz
        podstronę". Alle drei gehörten woanders hin.

        <b>Die Fragen gehören dem BAUSTEIN</b>, nicht der Seite, auf der er
        steht (0036). Sie hier zu stellen hiess: wer denselben Bogen auf eine
        zweite Seite legt, bearbeitet ihn an zwei Stellen — und sieht beide
        Male dieselben Antworten, ohne zu wissen, warum. Jetzt führt die
        Kachel zum Baustein, und dort wird gefragt.

        <b>Der Zugang zu einer ADRESSE war ein zweites Schloss neben dem
        einzigen, das schliesst.</b> Was geschützt ist, liegt unter einem
        Bereichsschlüssel; Titel, Text und Einstellungen einer Seite gehen
        offen hinaus — das steht zwei Bildschirme weiter oben. Eine Adresse
        zu verbergen schützte damit nichts und sah aus, als täte es das.

        <b>Unterseiten gehören in die Seiteneinstellungen</b>, wo der Baum
        steht. Sie hier ein zweites Mal anzubieten hiess, dasselbe an zwei
        Stellen zu pflegen.
      */}
    </div>
  );
}
