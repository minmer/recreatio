/**
 * DAS SKRYPTORIUM IM WARSZTAT (2026-10-23, 0124) — die eigenen Texte, ihre
 * Wygłoszenia, Projekte und Rodzaje tekstów. Daneben steht die Bibliothek
 * (Quellen), aus der zitiert wird, und Nauka, auf deren Einträge ein Text
 * zeigen kann; umgekehrt zeigt nichts hierher.
 *
 * <code>
 *   #/workspace/scriptorium                        die Skryptoria (je Bereich höchstens eines)
 *   #/workspace/scriptorium/&lt;id&gt;                   eines: die Werkstatt (2026-12-25, „W toku", der Schreibtisch, Opublikuj, Dodaj)
 *   #/workspace/scriptorium/&lt;id&gt;/warsztat/…        eine Liste des Schreibtischs, eins nach dem anderen (workshop/Workshop.tsx)
 *   #/workspace/scriptorium/&lt;id&gt;/wyglaszenia       ein Reiter
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;eintrag&gt;         ein Eintrag, ganz
 *   #/workspace/scriptorium/&lt;id&gt;/kazania[/&lt;ansicht&gt;]   die Kazania: aufnehmen, schreiben, beschreiben, ordnen, veröffentlichen (2026-12-20)
 *   #/workspace/scriptorium/&lt;id&gt;/nowy/&lt;art&gt;[/&lt;vorgabe&gt;]   ein neuer
 *   #/workspace/scriptorium/&lt;id&gt;/nowe-dzielo[/&lt;vorlage&gt;]   ein neues Werk, geführt (2026-12-06)
 * </code>
 *
 * 2026-12-06 — das Werk zuerst: ein Skryptorium öffnet sich auf seinen Werken (projekty) mit Fortschritt und nächstem
 * Schritt; „Teksty" zeigt die losen Texte (alle auf Wunsch); Wygłoszenia, Rodzaje, Reguły, Szablony, eigene Vorlagen
 * von Werken (wzory), JSON und Einstellungen stehen unter „Werkzeuge". Alle alten Adressen bleiben gültig.
 *
 * Wer liest, entscheidet allein der Bereich: Mitglieder, und ist er
 * öffentlich, jeder. Ein Text wird öffentlich, indem er in das Skryptorium
 * eines öffentlichen Bereichs zieht (seine Kennung bleibt).
 */

import { ReadersLine } from '../library/ReadersLine';
import { ADDITION_KIND } from '../library/additions';
import { CIRCLE_KIND } from '../library/circles';
import { BelongsBox, CircleLine, CircleMark, useCircleList } from '../library/CircleUi';
import { ReplaceEditions } from './sermons/ReplaceEditions';
import { CollectionSetImport } from '../library/CollectionSetImport';
import { TidyUp } from '../library/TidyUp';
import { useMissingGate, usePlanOnce } from '../library/MissingLinks';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import { AreaPick } from '../areas/AreaPick';
import { ensurePrivateArea } from '../calendar/agenda';
import { fmtDate, useT, type T } from '../core/i18n';
import { useMe, type Me } from '../core/me';
import { WorkspaceError, type Who } from '../core/session';
import { useCrumbs } from '../shell/crumbTrail';
import { JsonPanel, type JsonPreview } from '../ui/JsonPanel';
import { Loading } from '../ui/Loading';
import { viewPath } from '../routes';
import {
  createLibrary, deleteLibrary, isUuid, libraryKindOf, loadLibraries, openLibraries, renameLibrary, settleLibrary, type OpenLibrary
} from '../library/library';
import { audienceWords } from '../library/LibraryAreaBox';
import { PickBar, PickBox, usePicked } from '../library/EntryPick';
import { ids, isWritingKind, kindOf, num, presetFrom, PUBLICATION_KIND, str, TEXT_STATUS, textTypeName, wordCount, WRITING_KINDS, type LibEntry } from '../library/libraryKinds';
import { storeOf, useLibraryStore, type Entry, type LibraryStore } from '../library/libraryStore';
import { OldEntries, oldEntriesOf } from '../library/OldEntries';
import { SettleBox } from '../library/LibraryView';
import { scriptoriumFormat } from './format';
import { runScriptoriumImport } from './work/workImport';
import { TRASH_KIND } from './trash';
import { TrashView } from './TrashView';
import type { ScriptoriumImportPlan } from './scriptoriumJson';
import { useLens } from './lens';
import { deliveriesOf } from './sermon';
import { keptMode, SERMON_TAB, sermonPath, sermonsPath } from './sermons/modes';
import { SeriesList } from './sermons/home/SeriesNote';
import { PackagePanel } from './sermons/pictures/PackagePanel';
import { SermonsView } from './sermons/SermonsView';
import { structuresOf } from './sermons/sermonModel';
import { WritingEditor } from './WritingEditor';
import { BOOK_ROUTES, isSongbook, newSongbook } from './songbook/kind';
import { useTrial } from '../core/trials';
import { AS_FORM, isForm } from '../library/forms/kind';

const SongbookView = lazy(() => import('./songbook/SongbookView').then((m) => ({ default: m.SongbookView })));
const ArrangementView = lazy(() => import('../library/forms/ArrangementView')), FormsList = lazy(() => import('../library/forms/FormsList'));
import { stepText } from './work/GuideBar';
import { NewWork } from './work/NewWork';
import { BalanceBar } from './work/OverviewView';
import { looseTexts, stepTrail, workSummary, type WorkSummary } from './work/workStand';
import { Marker } from '../ui/useMarker';
import { MenuButton } from '../ui/Menu';
import { Icon } from '../ui/icons';
import { Workshop, WORKSHOP_TAB } from './workshop/Workshop';
import { BuildsOnThis } from '../refs/BuildsOnThis';

/** 2026-12-20 — was hier liegen darf, ohne „alt" zu sein: die Arten des Skryptorium und die Veröffentlichungen (abgeleitet). */
/* 2026-12-25 (Circles) — the statement „belongs to" and additions are this Scriptorium's own, not old entries. */
const knownKind = (kind: string): boolean => isWritingKind(kind) || kind === PUBLICATION_KIND || kind === TRASH_KIND || kind === CIRCLE_KIND || kind === ADDITION_KIND;

/** Die Reiter — Wort in der Adresse, Art. */
/* 2026-12-06 — die Werke zuerst (projekty), dann die losen Texte; alles Weitere steht unter „Werkzeuge". Die Adressen bleiben. */
const MAIN_TABS = [
  { slug: 'projekty', kind: 'project' },
  { slug: 'teksty', kind: 'text' }
] as const;
const TABS = [
  ...MAIN_TABS,
  { slug: 'wyglaszenia', kind: 'delivery' },
  { slug: 'rodzaje', kind: 'texttype' },
  /* 2026-11-15 — das eigene Regelbuch (Regeln ohne Projekt gelten in jedem Werk) und die Vorlagen der Einheiten. */
  { slug: 'reguly', kind: 'rule' },
  { slug: 'szablony', kind: 'unittemplate' },
  /* 2026-12-06 — eigene Vorlagen ganzer Werke (JSON als Text). */
  { slug: 'wzory', kind: 'worktemplate' }
] as const;

export function ScriptoriumView({ who, trail }: { who: Who; trail: readonly string[] }) {
  const t = useT();
  const me = useMe(who);
  if (me === undefined) return <Loading label={t('common.loading')} />;
  if (me === null) return <p className="wk-note">{t('scriptorium.view.noKey')}</p>;
  return <Scriptoria me={me} who={who} trail={trail} />;
}

function Scriptoria({ me, who, trail }: { me: Me; who: Who; trail: readonly string[] }) {
  const t = useT();
  const [rows, setRows] = useState<readonly OpenLibrary[] | null>(null);
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  /* 2026-10-25 — eine fertige Quelle zeichnet nur neu; `tick` lädt die Liste neu (nach Anlegen und Einstellungen). */
  const [, setSynced] = useState(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [listed, found] = await Promise.all([loadLibraries(), loadAreas()]);
        const opened = await openLibraries(me.ring, listed.libraries);
        if (!alive) return;
        setRows(opened);
        setAreas(found.areas);
        setFailed(null);
        /* Die anderen Skryptoria und die Bibliotheken im Hintergrund — Zitate, Schlüssel und Rückverweise gehen durch sie hindurch; die Bazy wiedzy für Słowa und Widoki im Text. */
        for (const one of opened) void storeOf(me.ring, one).sync().then(() => { if (alive && libraryKindOf(one) !== 'writing') setSynced((n) => n + 1); }, () => undefined);
      } catch (e) {
        if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('scriptorium.view.loadFailed'));
      }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.ring, tick]);

  const scriptoria = useMemo(() => (rows ?? []).filter((one) => libraryKindOf(one) === 'writing'), [rows]);
  const id = trail[0];
  const current = scriptoria.find((one) => one.libraryId === id) ?? null;

  useCrumbs(current === null ? [] : [{
    label: current.name,
    href: viewPath('scriptorium', current.libraryId),
    beside: scriptoria.filter((one) => one.libraryId !== current.libraryId).map((one) => ({ label: one.name, href: viewPath('scriptorium', one.libraryId) }))
  }]);

  if (failed !== null) return <p className="wk-error">{failed}</p>;
  if (rows === null) return <Loading label={t('common.loading')} />;

  if (id !== undefined) {
    const other = rows.find((one) => one.libraryId === id);
    if (current === null && other !== undefined) {
      return libraryKindOf(other) === 'knowledge'
        ? <p className="wk-note">{t('scriptorium.view.isKnowledge')} <a href={viewPath('knowledge', id)}>{t('scriptorium.view.openIt')}</a></p>
        : <p className="wk-note">{t('scriptorium.view.isLibrary')} <a href={viewPath('library', id)}>{t('scriptorium.view.openIt')}</a></p>;
    }
    if (current === null) return <p className="wk-empty">{t('scriptorium.view.missing')} <a href={viewPath('scriptorium')}>{t('scriptorium.view.all')}</a></p>;
    return <ScriptoriumHome me={me} who={who} library={current} areas={areas} trail={trail.slice(1)} onChanged={() => setTick((n) => n + 1)} />;
  }
  return <ScriptoriumList me={me} scriptoria={scriptoria} areas={areas} onChanged={() => setTick((n) => n + 1)} />;
}

/* -- Die Skryptoria ------------------------------------------------------------------------------ */

function ScriptoriumList({ me, scriptoria, areas, onChanged }: { me: Me; scriptoria: readonly OpenLibrary[]; areas: readonly AreaRow[]; onChanged: () => void }) {
  const t = useT();
  const taken = new Set(scriptoria.map((one) => one.areaId));
  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0 && !taken.has(a.areaId));
  const personal = areas.find((a) => a.personal === true);
  const [name, setName] = useState('');
  const [areaId, setAreaId] = useState(personal !== undefined && !taken.has(personal.areaId) ? '' : writable.find((a) => a.personal !== true)?.areaId ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const privateFree = personal === undefined || !taken.has(personal.areaId);
  const chosen = areas.find((a) => a.areaId === areaId);

  const create = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
      const made = await createLibrary(me.ring, area, name.trim() === '' ? t('scriptorium.view.defaultName') : name, 'writing');
      onChanged();
      window.location.hash = viewPath('scriptorium', made);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('scriptorium.view.createFailed'));
    } finally {
      setBusy(false);
    }
  };
  const areaName = (one: string) => areas.find((a) => a.areaId === one)?.personal === true ? t('scriptorium.view.onlyYou') : areas.find((a) => a.areaId === one)?.name ?? t('scriptorium.view.area');

  return (
    <>
      <h1 className="wk-h1">{t('scriptorium.view.title')}</h1>
      {/* The names of the five parts stand alone; what one can do here is said only as long as it is empty. */}
      {scriptoria.length === 0 && <p className="wk-lede">{t('scriptorium.view.lede')}</p>}

      {scriptoria.length > 0 && (
        <ul className="lib-libraries">
          {scriptoria.map((one) => (
            <li key={one.libraryId}>
              <a className="lib-library" href={viewPath('scriptorium', one.libraryId)}>
                <span className="lib-library-name">{one.name}</span>
                <span className="lib-library-meta">{t('scriptorium.view.rowMeta', { entries: t('scriptorium.count.entries', { count: one.entries }), area: areaName(one.areaId), audience: audienceWords(one) })}{one.writes ? '' : t('scriptorium.view.readOnlySuffix')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {(privateFree || writable.length > 0) && (
        <form className="wk-form lib-new" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <h2 className="wk-h2">{scriptoria.length === 0 ? t('scriptorium.view.createFirst') : t('scriptorium.view.createAnother')}</h2>
          <label className="wk-field">
            <span>{t('common.name')}</span>
            <input value={name} placeholder={t('scriptorium.view.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="wk-field">
            <span>{t('scriptorium.view.whoSees')}</span>
            <AreaPick
              label={t('scriptorium.view.whoSees')} value={areaId} onChange={setAreaId} areas={areas} only={writable.filter((a) => a.personal !== true)}
              extras={privateFree ? [{ value: '', label: personal === undefined ? t('scriptorium.view.onlyMeNew') : t('scriptorium.view.onlyMe') }] : []}
            />
          </label>
          {chosen?.publicLevel !== undefined && chosen.publicLevel !== 'none' && <p className="wk-warn">{t('scriptorium.view.publicWarn', { name: chosen.name })}</p>}
          {failed !== null && <p className="wk-error">{failed}</p>}
          <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || (areaId === '' && !privateFree)}>{busy ? t('scriptorium.view.creating') : t('scriptorium.view.create')}</button></div>
        </form>
      )}
    </>
  );
}

/* -- Ein Skryptorium -------------------------------------------------------------------------- */

function ScriptoriumHome({ me, who, library, areas, trail, onChanged }: {
  me: Me;
  who: Who;
  library: OpenLibrary;
  areas: readonly AreaRow[];
  trail: readonly string[];
  onChanged: () => void;
}) {
  const t = useT();
  const { store, failed } = useLibraryStore(me.ring, library), newSources = useTrial('sources');
  /* 2026-12-25 — a Scriptorium opens on its workshop; what is finished stands on the Library shelf. */
  const first = trail[0] ?? WORKSHOP_TAB;

  if (store === null) return null;
  if (failed !== null && !store.loaded) return <p className="wk-error">{failed}</p>;
  if (!store.loaded) return <p className="wk-lede">{t('scriptorium.view.opening')}</p>;

  /* 2026-12-27 — a songbook is a selection and has a page of its own; „All fields" and everything else opens the editor as before. */
  const chosen = isUuid(first) ? store.get(first) : undefined;
  /* 2026-12-31 — an arrangement has a page of its own too, and a songbook can be read as one (nothing of it is changed): behind the switch. */
  const arranged = !newSources || chosen === undefined ? null : isForm(chosen) && trail[1] !== 'dane' ? trail.slice(1) : isSongbook(chosen) && trail[1] === AS_FORM ? trail.slice(2) : null;
  if (chosen !== undefined && arranged !== null) return <Suspense fallback={<Loading />}><ArrangementView key={chosen.id} me={me} store={store} library={library} project={chosen} trail={arranged} /></Suspense>;
  if (chosen !== undefined && isSongbook(chosen) && BOOK_ROUTES.includes(trail[1])) return <Suspense fallback={<Loading />}><SongbookView me={me} store={store} library={library} book={chosen} trail={trail.slice(1)} /></Suspense>;
  if (isUuid(first)) return <WritingEditor me={me} who={who} store={store} library={library} entryId={first} kind={store.get(first)?.kind ?? null} trail={chosen !== undefined && (isSongbook(chosen) || isForm(chosen)) && trail[1] === 'dane' ? [] : trail.slice(1)} />;
  if (first === 'nowy' && isWritingKind(trail[1] ?? '')) {
    return <WritingEditor me={me} who={who} store={store} library={library} entryId={null} kind={trail[1]!} preset={presetFrom(trail[2])} />;
  }
  /* 2026-12-06 — ein neues Werk, geführt (Vorlage, Name, Sprache → das Werk und seine Baza wiedzy). */
  if (first === 'nowe-dzielo') return <NewWork me={me} store={store} library={library} preset={trail[1] ?? null} />;

  const sermons = first === SERMON_TAB;
  const workshop = first === WORKSHOP_TAB;
  const tab = sermons ? SERMON_TAB : workshop ? WORKSHOP_TAB : first === 'ustawienia' || first === 'json' || first === 'stare' || first === 'kosz' ? first : (TABS.find((one) => one.slug === first)?.slug ?? 'projekty');
  /* 2026-12-23 — the trash and the imports that can be undone (`TrashView.tsx`) */
  const trashCount = store.ofKind(TRASH_KIND).length;
  const old = oldEntriesOf(store, knownKind).length;
  const here = (...rest: string[]) => viewPath('scriptorium', library.libraryId, ...rest);
  /* 2026-12-23 — sermon series are not books: they are counted under Kazania (Cykle), not under the works. */
  const seriesCount = structuresOf(store).length;
  const countOf = (one: (typeof TABS)[number]) => one.slug === 'teksty' ? looseTexts(store.all()).length : one.slug === 'projekty' ? store.ofKind(one.kind).length - seriesCount : store.ofKind(one.kind).length;
  const nameOf = (one: (typeof TABS)[number]) => one.slug === 'projekty' ? t('workOverview.home.works') : one.slug === 'teksty' ? t('workOverview.home.texts') : kindOf(one.kind)!.plural;
  /* 2026-12-29 — everything that is not the workshop, the works or the texts stands behind one entry, „Narzędzia". */
  const tools: { slug: string; name: string; count: number; href: string }[] = [
    /* 2026-12-25 — the five ways of working of the sermons (C56); their home moved: finished → the shelf, in the making → the workshop */
    { slug: SERMON_TAB, name: t('sermonHome.ways.modes'), count: 0, href: sermonsPath(library.libraryId, keptMode() ?? 'capture') },
    ...TABS.filter((one) => !MAIN_TABS.some((m) => m.slug === one.slug)).map((one) => ({ slug: one.slug, name: nameOf(one), count: countOf(one), href: here(one.slug) })),
    { slug: 'json', name: t('scriptorium.view.tabJson'), count: 0, href: here('json') },
    { slug: 'kosz', name: t('scriptoriumFix.trash.tab'), count: trashCount, href: here('kosz') },
    { slug: 'ustawienia', name: t('common.settings'), count: 0, href: here('ustawienia') },
    ...(old > 0 || tab === 'stare' ? [{ slug: 'stare', name: t('scriptorium.view.tabOld'), count: old, href: here('stare') }] : [])
  ];
  const openTool = tools.find((one) => one.slug === tab);

  return (
    <>
      <h1 className="wk-h1">{library.name}</h1>
      <ReadersLine library={library} />
      <CircleLine library={library} store={store} rest={trail} />
      {store.unreadable > 0 && <p className="wk-note">{t('scriptorium.view.unreadable', { entries: t('scriptorium.count.entries', { count: store.unreadable }) })}</p>}
      <nav className="wk-tabs lib-tabs work-tabs mo-bar" aria-label={t('scriptorium.view.tabs')}>
        <a className={workshop ? 'wk-tab wk-tab-on' : 'wk-tab'} href={here()}>{t('workshop.tab')}</a>
        {MAIN_TABS.map((one) => (
          <a key={one.slug} className={one.slug === tab ? 'wk-tab wk-tab-on' : 'wk-tab'} href={here(one.slug)}>
            {nameOf(one)}{countOf(one) > 0 && <> <span className="lib-count">{countOf(one)}</span></>}
          </a>
        ))}
        <MenuButton
          label={t('workOverview.tabs.tools')}
          className={openTool === undefined ? 'wk-tab work-tabs-more' : 'wk-tab wk-tab-on work-tabs-more'}
          trigger={<>
            {openTool !== undefined && <span className="ui-sr">{t('workOverview.tabs.tools')}: </span>}
            <span>{openTool?.name ?? t('workOverview.tabs.tools')}</span><Icon name="chevron" />
          </>}
          items={tools.map((one) => ({
            label: one.count > 0 ? `${one.name} (${one.count})` : one.name,
            ...(one.slug === tab ? { checked: true } : {}),
            onSelect: () => { window.location.hash = one.href.replace(/^#/, ''); }
          }))}
        />
        <Marker on={tab} />
      </nav>
      <div className="wk-panel">
        {sermons ? <SermonsView me={me} who={who} store={store} library={library} trail={trail.slice(1)} />
          : tab === WORKSHOP_TAB ? <Workshop me={me} store={store} library={library} trail={trail.slice(1)} />
          : tab === 'ustawienia' ? <Settings me={me} store={store} library={library} areas={areas} onChanged={onChanged} />
          : tab === 'json' ? <ScriptoriumJson me={me} store={store} library={library} />
          : tab === 'kosz' ? <TrashView store={store} writes={library.writes} />
          : tab === 'stare' ? <OldEntries store={store} known={knownKind} writes={library.writes} where={t('scriptorium.view.oldWhere')} />
          : tab === 'projekty' ? <WorksList store={store} library={library} />
          : <KindList store={store} library={library} kind={TABS.find((one) => one.slug === tab)!.kind} />}
      </div>
    </>
  );
}

/* -- Die Werke (2026-12-06) ------------------------------------------------------------------------------ */

/** Jedes Werk mit seinem Fortschritt, der letzten Arbeit und dem nächsten Schritt — und „Neues Werk". */
export function WorksList({ store, library }: { store: LibraryStore; library: OpenLibrary }) {
  const t = useT(), newSources = useTrial('sources');
  const revision = store.revision;
  /* 2026-12-23 — sermon series (retreat, Roraty, a series) are not books: no "accepted x of y", no "written x of y units"; they
   * stand below with what they hold and open on their page in Kazania → Cykle. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const series = useMemo(() => new Set(structuresOf(store).map((m) => m.project.id)), [store, revision]);
  const rows = useMemo(() => store.ofKind('project').filter((p) => !series.has(p.id) && !isSongbook(p) && !(newSources && isForm(p))).map((p) => workSummary(p, store))
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt) || store.title(a.project).localeCompare(store.title(b.project), t.locale)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [store, revision, series, newSources]);
  const at = (one: WorkSummary, ...rest: string[]) => viewPath('scriptorium', library.libraryId, one.project.id, ...rest);
  return (
    <>
      {library.writes && (
        <div className={rows.length === 0 ? 'works-start' : 'lib-toolbar'}>
          {rows.length === 0 && <p className="wk-lede">{t('workOverview.home.firstLede')}</p>}
          <a className="wk-btn" href={viewPath('scriptorium', library.libraryId, 'nowe-dzielo')}>{t('workOverview.home.newWork')}</a>
        </div>
      )}
      {rows.length === 0 ? (!library.writes && <p className="wk-empty">{t('workOverview.home.none')}</p>) : (
        <ul className="works-list">
          {rows.map((one) => (
            <li key={one.project.id} className="works-item">
              <a className="works-title" href={at(one)}>{store.title(one.project)}</a>
              <BalanceBar balance={one.progress.whole.balance} t={t} />
              <span className="lib-row-meta">
                {[
                  one.total > 0 ? t('workOverview.home.accepted', { accepted: one.accepted, total: one.total }) : t('workOverview.home.noParts'),
                  one.units > 0 ? t('workOverview.home.written', { written: one.written, units: one.units }) : '',
                  one.words > 0 ? t('scriptorium.count.words', { count: one.words }) : '',
                  one.lastAt === '' ? '' : t('workOverview.home.lastAt', { date: fmtDate(new Date(one.lastAt), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) })
                ].filter(Boolean).join(' · ')}
              </span>
              <a className="works-next" href={at(one, ...stepTrail(one.next))}>{t('workOverview.home.next', { step: stepText(one.next, t) })}</a>
            </li>
          ))}
        </ul>
      )}
      <Songbooks store={store} library={library} />
      {newSources && <Suspense fallback={null}><FormsList store={store} library={library} /></Suspense>}
      <SeriesList store={store} libraryId={library.libraryId} />
    </>
  );
}

/** 2026-12-27 — songbooks and evenings: selections, not works with progress; a new one opens empty. */
function Songbooks({ store, library }: { store: LibraryStore; library: OpenLibrary }) {
  const t = useT();
  const [title, setTitle] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const books = store.ofKind('project').filter(isSongbook);
  if (books.length === 0 && !library.writes) return null;
  const make = async () => {
    setBusy(true); setFailed(null);
    try {
      const book = newSongbook(title, []);
      await store.saveAll(book.inputs);
      window.location.hash = viewPath('scriptorium', library.libraryId, book.id);
    } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')); setBusy(false); }
  };
  return (
    <section data-songbooks={books.length}>
      <h2 className="wk-h2">{t('songbook.books')}</h2>
      {books.length > 0 && <ul className="works-list">{books.map((b) => <li key={b.id} className="works-item"><a className="works-title" href={viewPath('scriptorium', library.libraryId, b.id)}>{store.title(b)}</a></li>)}</ul>}
      {library.writes && <form className="lib-toolbar" onSubmit={(e) => { e.preventDefault(); if (title.trim() !== '' && !busy) void make(); }}>
        <input value={title} placeholder={t('songbook.newTitle')} aria-label={t('songbook.newTitle')} onChange={(e) => setTitle(e.target.value)} />
        <button type="submit" className="wk-btn wk-btn-quiet" disabled={busy || title.trim() === ''}>{t('songbook.new')}</button>
      </form>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}

/** Was in einer Liste unter dem Titel steht. */
function metaOf(entry: Entry, store: LibraryStore, t: T): string {
  const d = entry.data;
  switch (entry.kind) {
    case 'text': {
      const held = deliveriesOf(entry, store).length;
      return [textTypeName(d, store), str(d, 'date'), TEXT_STATUS.find((s) => s.value === str(d, 'status'))?.label ?? '', t('scriptorium.count.words', { count: wordCount(str(d, 'body')) }), held > 0 ? t('scriptorium.heldTimes', { count: held }) : '', entry.key === undefined ? '' : `[@${entry.key}]`].filter(Boolean).join(' · ');
    }
    case 'delivery': return [str(d, 'occasion'), str(d, 'place'), str(d, 'duration')].filter(Boolean).join(' · ');
    case 'project': {
      const texts = store.ofKind('text').filter((one) => ids(one.data, 'project').includes(entry.id));
      const words = texts.reduce((n, one) => n + wordCount(str(one.data, 'body')), 0);
      const target = num(d, 'targetWords');
      return [t('scriptorium.count.texts', { count: texts.length }), target !== null && target > 0 ? t('scriptorium.count.wordsOf', { count: words, target }) : t('scriptorium.count.words', { count: words })].join(' · ');
    }
    case 'texttype': {
      const fields = Array.isArray(d.fields) ? d.fields.length : 0;
      const texts = store.readable().filter((one) => one.kind === 'text' && ids(one.data, 'textType').includes(entry.id)).length;
      return [t('scriptorium.count.fields', { count: fields }), t('scriptorium.count.texts', { count: texts }), entry.key === undefined ? '' : `@${entry.key}`].filter(Boolean).join(' · ');
    }
    /* 2026-11-15 — eine Regel: ihr Gewicht und wem sie gilt; eine Vorlage: ihre Teile. */
    case 'rule': {
      const project = store.get(ids(d, 'project')[0] ?? '');
      return [t(str(d, 'weight') === 'must' ? 'libraryKinds.ruleWeights.must' : 'libraryKinds.ruleWeights.should'), project === undefined ? t('workUi.rules.rulebook') : store.title(project), str(d, 'why')].filter(Boolean).join(' · ');
    }
    case 'unittemplate': return Array.isArray(d.parts) ? t('workUi.templates.parts', { count: d.parts.length }) : '';
    case 'worktemplate': return str(d, 'says');
    default: return '';
  }
}

function KindList({ store, library, kind }: { store: LibraryStore; library: OpenLibrary; kind: string }) {
  const t = useT();
  const def = kindOf(kind)!;
  const [query, setQuery] = useState('');
  /* Texte nach Rodzaj: „" alle, „-" ohne Rodzaj, sonst die Kennung. */
  const [type, setType] = useState('');
  const { picked, toggle, set } = usePicked();
  const types = store.ofKind('texttype');
  /* 2026-12-06 — Texte eines Werks erreicht man über das Werk; hier stehen die losen, alle auf Wunsch. */
  const [allTexts, setAllTexts] = useState(false);
  const loose = kind === 'text' && !allTexts ? new Set(looseTexts(store.all()).map((e) => e.id)) : null;
  let list: Entry[] = query.trim() === '' ? store.ofKind(kind) : store.ownSearch(query, [kind]);
  /* 2026-12-25 (Circles) — the things of the wider circles stand here too, marked; under „Show as …" only what that reader reads */
  const circle = useCircleList(store, library.libraryId, kind);
  if (!circle.ownShown) list = [];
  const q = query.trim().toLowerCase();
  let widerList = circle.wider.filter((e) => q === '' || store.title(e).toLowerCase().includes(q)) as Entry[];
  if (kind === 'text' && !allTexts) { const looseWider = new Set(looseTexts(widerList).map((e) => e.id)); widerList = widerList.filter((e) => looseWider.has(e.id)); }
  if (loose !== null) list = list.filter((one) => loose.has(one.id));
  if (kind === 'text' && type !== '') list = list.filter((one) => (type === '-' ? ids(one.data, 'textType').length === 0 : ids(one.data, 'textType').includes(type)));
  list = [...list].sort((a, b) => def.sort(b, store).localeCompare(def.sort(a, store), t.locale) * (kind === 'text' || kind === 'delivery' ? 1 : -1));
  const add = viewPath('scriptorium', library.libraryId, 'nowy', kind, kind === 'text' && type !== '' && type !== '-' ? `textType=${type}` : '');
  /* 2026-12-23 — a delivery of a sermon opens on its sermon, with this delivery chosen (one row per delivery, its sermon once). */
  const rowHref = (entry: Entry): string => {
    const text = kind === 'delivery' && str(entry.data, 'classArea') === '' ? ids(entry.data, 'texts')[0] : undefined;
    return text !== undefined && store.get(text) !== undefined ? sermonPath(library.libraryId, text, null, null, entry.id) : viewPath('scriptorium', library.libraryId, entry.id);
  };

  return (
    <>
      <div className="lib-toolbar">
        <input type="search" value={query} placeholder={t('scriptorium.view.searchKind', { kind: def.plural.toLowerCase() })} onChange={(e) => setQuery(e.target.value)} aria-label={t('scriptorium.view.searchKind', { kind: def.plural })} />
        {kind === 'text' && types.length > 0 && (
          <select value={type} aria-label={t('scriptorium.view.textType')} onChange={(e) => setType(e.target.value)}>
            <option value="">{t('scriptorium.view.allTypes')}</option>
            <option value="-">{t('scriptorium.view.noType')}</option>
            {types.map((one) => <option key={one.id} value={one.id}>{store.title(one)}</option>)}
          </select>
        )}
        {kind === 'text' && (
          <label className="pe-check">
            <input type="checkbox" checked={allTexts} onChange={(e) => setAllTexts(e.target.checked)} />
            <span>{t('workOverview.home.allTexts')}</span>
          </label>
        )}
        {library.writes && <a className="wk-btn" href={add}>+ {def.label}</a>}
      </div>
      {loose !== null && list.length === 0 && store.ofKind('text').length > 0 && <p className="wk-note">{t('workOverview.home.textsInWorks')}</p>}
      {list.length === 0 && widerList.length === 0 ? <p className="wk-empty">{store.ofKind(kind).length === 0 ? t('scriptorium.view.noneOfKind') : t('scriptorium.view.noMatch')}</p> : (
        <ul className="lib-list">
          {list.map((entry) => (
            <li key={entry.id} className={library.writes ? 'has-pick' : undefined}>
              {library.writes && <PickBox checked={picked.has(entry.id)} label={store.title(entry)} onToggle={() => toggle(entry.id)} />}
              <a className="lib-row" href={rowHref(entry)}>
                <span className="lib-row-title">{store.title(entry)}</span>
                <span className="lib-row-meta">{metaOf(entry, store, t)}</span>
              </a>
              {kind === 'worktemplate' && library.writes && <a className="wk-link-btn" href={viewPath('scriptorium', library.libraryId, 'nowe-dzielo', `own:${entry.id}`)}>{t('workOverview.home.useTemplate')}</a>}
            </li>
          ))}
          {widerList.map((entry) => (
            <li key={entry.id} data-circle-row={entry.libraryId}>
              <a className="lib-row" href={rowHref(entry)}>
                <span className="lib-row-title">{store.title(entry)}</span>
                <span className="lib-row-meta"><CircleMark libraryId={entry.libraryId} /> {metaOf(entry, store, t)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <PickBar store={store} picked={picked} all={list.map((e) => e.id)} onPicked={set} writes={library.writes} />
    </>
  );
}

/* -- JSON --------------------------------------------------------------------------------------- */

function ScriptoriumJson({ me, store, library }: { me: Me; store: LibraryStore; library: OpenLibrary }) {
  const t = useT();
  const [kinds, setKinds] = useState<readonly string[]>(WRITING_KINDS.map((k) => k.kind));
  const lens = useLens(me, store);
  const format = scriptoriumFormat(store, library.name, lens, library.areaPublic === true);
  /* 2026-12-25 — links without a target are listed, and saving waits for a tick (`library/MissingLinks.tsx`); a public area too. */
  const gate = useMissingGate(library.areaPublic === true);
  const plan = usePlanOnce(format.plan);
  const preview = (doc: unknown): JsonPreview | { error: string } => {
    const planned = plan(doc);
    return 'error' in planned ? planned : { lines: planned.lines, warnings: planned.warnings, groups: (planned as ScriptoriumImportPlan).groups };
  };
  return (
    <>
      <fieldset className="lib-kinds">
        <legend>{t('scriptorium.view.json.what')}</legend>
        {WRITING_KINDS.map((k) => (
          <label key={k.kind} className="pe-check">
            <input type="checkbox" checked={kinds.includes(k.kind)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k.kind] : kinds.filter((x) => x !== k.kind))} />
            <span>{k.plural} ({store.ofKind(k.kind).length})</span>
          </label>
        ))}
      </fieldset>
      <JsonPanel
        summary={t('scriptorium.view.json.summary')}
        lead={t('scriptorium.view.json.lead')}
        fileName={`skryptorium-${library.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`}
        exportDoc={() => format.exportDoc(store.all().filter((e) => (kinds.includes(e.kind) && isWritingKind(e.kind)) || e.kind === ADDITION_KIND))}
        description={format.describe}
        preview={preview}
        options={(doc) => gate.options(plan(doc))}
        importLabel={t('scriptorium.view.json.import')}
        onImport={async (doc, stage) => {
          if (!library.writes) throw new WorkspaceError(t('scriptorium.view.json.readOnly'));
          const planned = format.plan(doc);
          if ('error' in planned) throw new WorkspaceError(planned.error);
          gate.guard(planned);
          /* 2026-12-06 — in EINEM Zapis, mit Löschungen und dem Protokoll je Werk (`work/workImport.ts`). */
          return runScriptoriumImport(store, planned as ScriptoriumImportPlan, stage);
        }}
      />
      {/* 2026-12-23 — a package (ZIP: the JSON with its recordings, transcripts and pictures), same plan as above. */}
      <PackagePanel store={store} plan={format.plan} writes={library.writes} publicArea={library.areaPublic === true} />
    </>
  );
}

/* -- Einstellungen ------------------------------------------------------------------------------- */

function Settings({ me, store, library, areas, onChanged }: { me: Me; store: LibraryStore; library: OpenLibrary; areas: readonly AreaRow[]; onChanged: () => void }) {
  const t = useT();
  const [name, setName] = useState(library.name);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const area = areas.find((a) => a.areaId === library.areaId);
  const act = async (todo: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(null);
    try { await todo(); onChanged(); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')); } finally { setBusy(false); }
  };
  const texts = (entries: readonly LibEntry[]) => entries.filter((e) => e.kind === 'text').length;

  return (
    <>
      <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void act(() => renameLibrary(me.ring, library, name)); }}>
        <label className="wk-field"><span>{t('common.name')}</span><input value={name} disabled={!library.writes} onChange={(e) => setName(e.target.value)} /></label>
        {library.writes && <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || name.trim() === ''}>{t('scriptorium.view.settings.saveName')}</button></div>}
      </form>

      <section className="wk-form">
        <h2 className="wk-h2">{t('scriptorium.view.settings.whoSees')}</h2>
        <BelongsBox library={library} store={store} />
        <ReplaceEditions library={library} store={store} />
        {library.writes && <CollectionSetImport me={me} areas={areas} />}
        {library.writes && <TidyUp me={me} areas={areas} />}
        <p>{t(library.writes ? 'scriptorium.view.settings.audience' : 'scriptorium.view.settings.audienceReadOnly', { area: area?.personal === true ? t('scriptorium.view.onlyYou') : area?.name ?? t('scriptorium.view.settings.unknownArea'), audience: audienceWords(library) })}</p>
        <SettleBox store={store} library={library} busy={busy} understood={understood} onUnderstood={setUnderstood} onSettle={() => void act(() => settleLibrary(library.libraryId))} />
      </section>

      {library.writes && (
        <section className="wk-form lib-danger">
          <h2 className="wk-h2">{t('scriptorium.view.settings.delete')}</h2>
          <p>{t('scriptorium.view.settings.deleteLead', { all: store.all().length, texts: t('scriptorium.count.texts', { count: texts(store.all()) }) })}</p>
          <label className="wk-field"><span>{t('scriptorium.view.settings.deleteConfirm')}</span><input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          {/* 2026-12-29 — what builds on its texts, in every part (`refs/`). */}
          {confirm.trim() !== '' && <BuildsOnThis targets={{ collections: [library.libraryId] }} />}
          <div className="wk-actions">
            <button type="button" className="wk-btn lib-btn-danger" disabled={busy || confirm.trim() !== library.name.trim()}
              onClick={() => void act(async () => { await deleteLibrary(library.libraryId); window.location.hash = viewPath('scriptorium'); })}>
              {t('scriptorium.view.settings.deleteForever')}
            </button>
          </div>
        </section>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </>
  );
}
