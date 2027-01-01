import { BuildsOnThis } from '../refs/BuildsOnThis';
/**
 * DIE BIBLIOTHEK IM WARSZTAT (0064).
 *
 * <code>
 *   #/workspace/library                       die Bibliotheken
 *   #/workspace/library/&lt;id&gt;                  eine, mit ihren Reitern (Teksty, …)
 *   #/workspace/library/&lt;id&gt;/cytaty           ein Reiter
 *   #/workspace/library/&lt;id&gt;/&lt;eintrag&gt;        ein Eintrag, ganz
 *   #/workspace/library/&lt;id&gt;/&lt;eintrag&gt;/ekran  a piece or a score on the big screen (2026-12-28)
 *   #/workspace/library/&lt;id&gt;/nowy/&lt;art&gt;      ein neuer
 *   #/workspace/library/&lt;id&gt;/stare           Einträge alter Arten (2026-10-23), zum Löschen
 * </code>
 *
 * 2026-10-23 — DIE BIBLIOTHEK HÄLT NUR QUELLEN: Źródła, Cytaty, Osoby (dazu
 * die Mapa, Import / eksport, Ustawienia). 2026-10-26 — und Muzyka: die Werke
 * der Musik (Utwory, Nuty, Nagrania, Płyty), Werke wie die anderen, eigener Reiter. Texte schreibt man im Skryptorium,
 * Komentarze und Ordnungen sind eigene Arten in Nauka; Themen gibt es keine.
 *
 * 2026-10-22 — alle lesbaren Bibliotheken zusammen: geöffnet wird eine,
 * die anderen gleichen im Hintergrund ab; Verweise, Suche und Rückverweise
 * reichen über sie hinaus (`LibraryStore.peers`).
 *
 * Jeder Schritt ist eine Adresse — wie bei den Bausteinen: ein Zitat, das
 * man gerade bearbeitet, lässt sich als Link weitergeben (an jemanden, der
 * die Bibliothek auch lesen darf).
 */

import { ReadersLine } from './ReadersLine';
import { ADDITION_KIND } from './additions';
import { isVersionKind } from './versions/kinds';
import { PASSAGE_KIND } from './passage/kinds';
import { CIRCLE_KIND } from './circles';
import { RIGHTS_KIND } from './rights/kind';
import { trialOn, useTrial } from '../core/trials';
import { BelongsBox, CircleLine, CircleMark, useCircleList } from './CircleUi';
import { useMissingGate, usePlanOnce } from './MissingLinks';
import { placedBase } from './namePlaces';
import { CollectionSetImport } from './CollectionSetImport';
import { TidyUp } from './TidyUp';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import { ensurePrivateArea } from '../calendar/agenda';
import { AreaPick } from '../areas/AreaPick';
import { ScanBook } from './BookLookup';
import { useCrumbs } from '../shell/crumbTrail';
import { JsonPanel, type JsonPreview } from '../ui/JsonPanel';
import {
  createLibrary, deleteLibrary, isUuid, libraryKindOf, loadLibraries, openedLibraryNames, openLibraries, renameLibrary, settleLibrary, type OpenLibrary
} from './library';
import { originOf } from './libraryCite';
import { LibraryEditor } from './LibraryEditor';
import { PassageList } from './LibraryRelations';
import { parseBible } from './bible';
import { exportLibrary, libraryDescription, planLibraryImport } from './libraryJson';
import { FIGURES_KIND, ids, isLibraryKind, isMusic, kindOf, LIBRARY_KINDS, MUSIC_GROUP, presetFrom, quoteOrder, str, WORK_TYPES, type LibEntry } from './libraryKinds';
import { filesOf, musicPeople, tracksOf } from './music';
import { storeOf, useLibraryStore, type Entry, type LibraryStore } from './libraryStore';
import { saveImport } from './importSave';
import { TEXT_KINDS } from './sourceText';
import { WorkWithTextButton, type SourceTargets } from './SourceBox';
import { audienceWords } from './LibraryAreaBox';
import { useMe, type Me } from '../core/me';
import { viewPath } from '../routes';
import { LibraryMap } from './LibraryMap';

const WorkScreen = lazy(() => import('./liturgy/show/WorkShow').then((m) => ({ default: m.WorkScreen })));
import { PickBar, PickBox, usePicked } from './EntryPick';
import { OldEntries, oldEntriesOf } from './OldEntries';
import { TopicsToIndex } from './TopicsToIndex';
import { Duplicates } from './DuplicateBoxes';
import { duplicatePairs } from './libraryDuplicates';
import type { JoinReport } from './libraryJoin';
import { WorkspaceError, type Who } from '../core/session';
import { Loading } from '../ui/Loading';
import { later } from '../ui/later';
import { t as tApp, useT } from '../core/i18n';
import { Marker } from '../ui/useMarker';
import { BREVIARY_STEP, breviaryPath } from './forms/address';
import { entryTextPath, VERSIONS_STEP } from './versions/address';
import { SHELF, ShelfPage, ShelfTop } from './shelf/Shelf';
import { useShelf, type Shelf } from './shelf/useShelf';
import { REPORT } from './textCheck/slug';
import { PROPOSALS } from './proposals/slug';
import { CONNECT, connectPath } from './own/address';

/* 2026-10-24 — der Czytnik eines Textes kommt erst, wenn einer gelesen wird. */
const LiturgyHome = later(() => import('./liturgy/LiturgyHome').then((m) => m.LiturgyHome));
/* 2026-12-31 — the page "Rights", while it is looked at only behind the trial "sources". */
const RightsPage = later(() => import('./rights/RightsPage').then((m) => m.RightsPage));
const SourceReader = later(() => import('./SourceReader').then((m) => m.SourceReader));
/* 2026-12-31 — „What is not right in my texts" (behind the switch). */
const ProposalsPage = later(() => import('./proposals/ProposalsPage').then((m) => m.default));
const TextReport = later(() => import('./textCheck/TextReport').then((m) => m.TextReport));

/** Ein Reiter: Wort in der Adresse, Art — und (2026-10-26) welche Einträge der Art er zeigt. */
interface Tab {
  readonly slug: string;
  readonly kind: string;
  readonly label?: string;
  readonly only?: (entry: LibEntry) => boolean;
}

/** Die Reiter einer Bibliothek (2026-10-23: nur Quellen; 2026-10-26: die Musik für sich). */
export const TABS: readonly Tab[] = [
  { slug: 'zrodla', kind: 'work', only: (e) => !isMusic(e.data) },
  { slug: 'muzyka', kind: 'work', get label() { return tApp('libraryKinds.group.music'); }, only: (e) => isMusic(e.data) },
  { slug: 'cytaty', kind: 'quote' },
  { slug: 'osoby', kind: 'person' }
];

const inTab = (tab: Tab) => (entry: LibEntry): boolean => tab.only === undefined || tab.only(entry);

/** Was man unter „Muzyka" anlegt — ein neues Werk mit seinem Rodzaj. */
const MUSIC_NEW = WORK_TYPES.filter((t) => t.group === MUSIC_GROUP);

export function LibraryView({ who, trail }: { who: Who; trail: readonly string[] }) {
  const me = useMe(who);
  const t = useT(), proposals = useTrial('sources');
  if (me === undefined) return <Loading label={t('common.loading')} />;
  if (me === null) return <p className="wk-note">{t('library.view.noKey')}</p>;
  /* Beside the Library: it must not start what the Library starts (`proposals/ProposalsPage.tsx`). */
  if (trail[0] === PROPOSALS && proposals) return <ProposalsPage me={me} />;
  return <Libraries me={me} trail={trail} />;
}

/**
 * 0110 — NUR DIE BIBLIOTHEKEN: Sammlungen von Büchern. Die Bazy wiedzy von
 * Cogita stehen daneben, in „Nauka" (`#/workspace/learn`) — eine Adresse
 * hierher, die eine nennt, führt dorthin.
 */
/** The page of a text and its versions: behind the switch of the new sources, loaded when it is opened. */
const VersionPage = later(() => import('./versions/VersionPage').then((m) => m.default));
/* 2026-12-31 — passages of my own texts that also stand in a source (behind the switch). */
const ConnectPage = later(() => import('./own/ConnectPage').then((m) => m.default));
const BreviaryPage = later(() => import('./forms/BreviaryPage').then((m) => m.default));

function Libraries({ me, trail }: { me: Me; trail: readonly string[] }) {
  const [libraries, setLibraries] = useState<readonly OpenLibrary[] | null>(null);
  const [knowledge, setKnowledge] = useState<ReadonlySet<string>>(new Set());
  const [writing, setWriting] = useState<ReadonlySet<string>>(new Set());
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  /* 2026-12-25 (package 6) — every collection this account reads, for the shelf (the Scriptoria and Liturgia beside the Libraries). */
  const [allRows, setAllRows] = useState<readonly OpenLibrary[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  /* 2026-10-25 — nur neu zeichnen, wenn eine Baza wiedzy da ist; `tick` lädt alles neu (und lief so im Kreis). */
  const [, setSynced] = useState(0);
  const t = useT();

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [rows, found] = await Promise.all([loadLibraries(), loadAreas()]);
        const opened = await openLibraries(me.ring, rows.libraries);
        if (!alive) return;
        const books = opened.filter((one) => libraryKindOf(one) === 'books' || libraryKindOf(one) === 'liturgy');
        setLibraries(books);
        setAllRows(opened);
        /* Die anderen lesbaren Bibliotheken im Hintergrund — sie sind die Nachbarn der offenen. */
        for (const one of books) void storeOf(me.ring, one).sync().catch(() => undefined);
        setKnowledge(new Set(opened.filter((one) => libraryKindOf(one) === 'knowledge').map((one) => one.libraryId)));
        setWriting(new Set(opened.filter((one) => libraryKindOf(one) === 'writing').map((one) => one.libraryId)));
        /* 2026-10-22 (Schritt 11) — und die Bazy wiedzy: worauf ein Kazanie in ihnen verweist (ein Słowo, ein Widok), findet es so. */
        for (const one of opened.filter((o) => libraryKindOf(o) === 'knowledge')) void storeOf(me.ring, one).sync().then(() => { if (alive) setSynced((n) => n + 1); }, () => undefined);
        setAreas(found.areas);
        setFailed(null);
      } catch (e) {
        if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('library.view.loadFailed'));
      }
    })();
    return () => { alive = false; };
  }, [me.ring, tick]);

  const libraryId = trail[0];
  const current = libraries?.find((one) => one.libraryId === libraryId) ?? null;

  useCrumbs(current === null ? [] : [{
    label: current.name,
    href: viewPath('library', current.libraryId),
    beside: (libraries ?? []).filter((one) => one.libraryId !== current.libraryId).map((one) => ({ label: one.name, href: viewPath('library', one.libraryId) }))
  }]);

  const shelf = useShelf(me, allRows), newSources = useTrial('sources');
  const report = newSources;

  if (failed !== null) return <p className="wk-error">{failed}</p>;
  if (libraries === null) return <Loading label={t('common.loading')} />;
  /* 2026-12-25 — the shelf: one search and the entrances (`shelf/Shelf.tsx`). */
  if (libraryId === SHELF) return <ShelfPage shelf={shelf} trail={trail.slice(1)} />;
  if (report && libraryId === REPORT) return <TextReport ring={me.ring} libraries={libraries} />;

  if (libraryId === CONNECT && newSources) return <ConnectPage only={trail[1] ?? ''} />;

  if (libraryId === BREVIARY_STEP && newSources) return <BreviaryPage me={me} libraries={libraries} trail={trail.slice(1)} />;

  if (libraryId === VERSIONS_STEP && newSources) return <VersionPage libraries={libraries} trail={trail.slice(1)} />;

  if (libraryId !== undefined) {
    if (current === null && knowledge.has(libraryId)) return <p className="wk-note">{t('library.view.isKnowledge')} <a href={viewPath('knowledge', libraryId)}>{t('library.view.openKnowledge')}</a></p>;
    if (current === null && writing.has(libraryId)) return <p className="wk-note">{t('library.view.isScriptorium')} <a href={viewPath('scriptorium', libraryId)}>{t('library.view.openScriptorium')}</a></p>;
    if (current === null) return <p className="wk-empty">{t('library.view.missing')} <a href={viewPath('library')}>{t('library.view.allLibraries')}</a></p>;
    if (libraryKindOf(current) === 'liturgy' && trail[1] === 'prawa' && trialOn('sources')) return <RightsOf me={me} library={current} areas={areas} />;
    if (libraryKindOf(current) === 'liturgy') return <>{newSources && <p className="wk-note"><a href={breviaryPath(current.libraryId)}>{t('arrangements.breviary.open')}</a></p>}<LiturgyHome me={me} library={current} trail={trail.slice(1)}
      settings={(store) => <Settings me={me} store={store} library={current} areas={areas} onChanged={() => setTick((n) => n + 1)} />} /></>;
    return <LibraryHome me={me} library={current} libraries={libraries.filter((l) => libraryKindOf(l) === 'books')} areas={areas} trail={trail.slice(1)} onChanged={() => setTick((n) => n + 1)} />;
  }

  return <LibraryList me={me} libraries={libraries} areas={areas} shelf={shelf} onChanged={() => setTick((n) => n + 1)} />;
}

/* -- Die Bibliotheken ------------------------------------------------------------------------ */

function LibraryList({ me, libraries, areas, shelf, onChanged }: {
  me: Me;
  libraries: readonly OpenLibrary[];
  areas: readonly AreaRow[];
  shelf: Shelf;
  onChanged: () => void;
}) {
  const report = useTrial('sources');
  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0);
  const personal = areas.find((a) => a.personal === true);
  const [name, setName] = useState('');
  const [collectionKind, setCollectionKind] = useState<'books' | 'liturgy'>('books');
  const [areaId, setAreaId] = useState(personal?.areaId ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const t = useT();

  const create = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
      const id = await createLibrary(me.ring, area, name.trim() === '' ? t(collectionKind === 'liturgy' ? 'liturgy.name' : 'library.list.defaultName') : name, collectionKind);
      onChanged();
      window.location.hash = viewPath('library', id);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('library.list.createFailed'));
    } finally {
      setBusy(false);
    }
  };

  const areaName = (id: string) => areas.find((a) => a.areaId === id)?.personal === true ? t('library.list.onlyYou') : areas.find((a) => a.areaId === id)?.name ?? t('library.list.area');

  return (
    <>
      <h1 className="wk-h1">{t('library.list.title')}</h1>
      {/* The names of the five parts stand alone; what one can do here is said only as long as it is empty. */}
      {libraries.length === 0 && <p className="wk-lede">{t('library.list.lede')}</p>}
      <ShelfTop shelf={shelf} />
      {report && libraries.some((l) => l.writes) && <p><a className="wk-link-btn" data-text-report-open="" href={viewPath('library', REPORT)}>{t('textCheck.title')}</a></p>}
      {report && shelf.any && <p><a className="wk-link-btn" data-connect-open="" href={connectPath()}>{t('ownWorks.connect.title')}</a></p>}
      {report && libraries.some((l) => l.writes && areas.find((a) => a.areaId === l.areaId)?.myLevel === 'admin') && <p><a className="wk-link-btn" data-proposals-open="" href={viewPath('library', PROPOSALS)}>{t('proposals.title')}</a></p>}

      {libraries.length > 0 && (
        <ul className="lib-libraries">
          {libraries.map((one) => (
            <li key={one.libraryId}>
              <a className="lib-library" href={viewPath('library', one.libraryId)}>
                <span className="lib-library-name">{one.name}</span>
                {libraryKindOf(one) === 'liturgy' && <span className="lib-library-meta">{t('liturgy.name')}</span>}
                <span className="lib-library-meta">{t('library.list.meta', { entries: t('library.list.entries', { count: one.entries }), area: areaName(one.areaId), who: audienceWords(one) })}{one.writes ? '' : t('library.list.readOnly')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <form className="wk-form lib-new" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <h2 className="wk-h2">{libraries.length === 0 ? t('library.list.createFirst') : t('library.list.createNew')}</h2>
        <label className="wk-field"><span>{t('liturgy.collectionType')}</span><select value={collectionKind} onChange={e => setCollectionKind(e.target.value as 'books' | 'liturgy')}><option value="books">{t('liturgy.sourcesCollection')}</option><option value="liturgy">{t('liturgy.name')}</option></select></label>
        <label className="wk-field">
          <span>{t('library.list.name')}</span>
          <input value={name} placeholder={t('library.list.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="wk-field">
          <span>{t('library.list.whoSees')}</span>
          <AreaPick
            label={t('library.list.whoSees')} value={areaId} onChange={setAreaId} areas={areas} only={writable.filter((a) => a.personal !== true)}
            extras={[{ value: '', label: personal === undefined ? t('library.list.onlyMeNew') : t('library.list.onlyMe') }]}
          />
        </label>
        <p className="wk-hint">{t('library.list.sharedHint')}</p>
        {failed !== null && <p className="wk-error">{failed}</p>}
        <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy}>{busy ? t('library.list.creating') : t('library.list.create')}</button></div>
      </form>
    </>
  );
}

/* -- Eine Bibliothek -------------------------------------------------------------------------- */

/** The Liturgia has a home of its own; its rights are said on the same page. */
function RightsOf({ me, library, areas }: { me: Me; library: OpenLibrary; areas: readonly AreaRow[] }) {
  const { store } = useLibraryStore(me.ring, library), t = useT();
  return store?.loaded !== true ? <p className="wk-lede">{t('library.home.opening')}</p>
    : <><h1 className="wk-h1">{library.name}</h1><p><a href={viewPath('library', library.libraryId)}>← {library.name}</a></p><RightsPage me={me} store={store} library={library} areas={areas} /></>;
}

function LibraryHome({ me, library, libraries, areas, trail, onChanged }: {
  me: Me;
  library: OpenLibrary;
  /** Alle Bibliotheken des Kontos (2026-10-24: wohin ein Text, ein Zitat aus dem Czytnik geht). */
  libraries: readonly OpenLibrary[];
  areas: readonly AreaRow[];
  trail: readonly string[];
  onChanged: () => void;
}) {
  const { store, failed } = useLibraryStore(me.ring, library);
  const t = useT(), newSources = useTrial('sources');
  const first = trail[0] ?? 'zrodla';
  /* a version has a page of its own */
  const version = newSources && isUuid(first) && isVersionKind(store?.get(first)?.kind ?? '') ? entryTextPath(first) : null;
  useEffect(() => { if (version !== null) window.location.replace(version); }, [version]);
  const sources = newSources;

  if (store === null) return null;
  if (failed !== null && !store.loaded) return <p className="wk-error">{failed}</p>;
  if (!store.loaded) return <p className="wk-lede">{t('library.home.opening')}</p>;

  /* 2026-10-24 — der Text eines Werks im Czytnik. */
  if (isUuid(first) && trail[1] === 'tekst') {
    return <SourceReader store={store} library={library} workId={first} at={trail.slice(2).join('/')} writable={libraries.filter((l) => l.writes)} />;
  }
  /* 2026-12-28 — a piece or a score on the big screen. */
  const showing = isUuid(first) && trail[1] === 'ekran' ? store.get(first) : undefined;
  if (showing !== undefined) return <Suspense fallback={null}><WorkScreen entry={showing as Entry} store={store} library={library} /></Suspense>;
  /* Ein Eintrag — oder ein neuer. */
  if (isUuid(first)) {
    return <LibraryEditor me={me} store={store} library={library} entryId={first} kind={store.get(first)?.kind ?? null} sources={{ libraries, storeFor: (row) => storeOf(me.ring, row) }} />;
  }
  if (first === 'nowy' && isLibraryKind(trail[1] ?? '')) {
    return <LibraryEditor store={store} library={library} entryId={null} kind={trail[1]!} preset={presetFrom(trail[2])} />;
  }

  const tab = first === 'ustawienia' || first === 'json' || first === 'mapa' || first === 'stare' || first === 'duplikaty' || (first === 'prawa' && sources) ? first : (TABS.find((t) => t.slug === first)?.slug ?? 'zrodla');
  /* 2026-10-23 — Einträge der Arten, die die Bibliothek nicht mehr hält: zum Durchsehen und Löschen. */
  /* 2026-10-24 — und die Texte der Werke (Verzeichnis und Teile): sie gehören hierher, auch ohne eigenen Reiter. */
  /* 2026-12-25 (Circles) — the statement „belongs to" and additions are this Library's own, not old entries. */
  const known = (kind: string) => isLibraryKind(kind) || TEXT_KINDS.has(kind) || kind === CIRCLE_KIND || kind === ADDITION_KIND || isVersionKind(kind) || kind === PASSAGE_KIND || kind === FIGURES_KIND || kind === RIGHTS_KIND || kind === 'importlog';
  const old = oldEntriesOf(store, known).length;
  /* 2026-12-08 — doppelte Einträge (dieselbe ISBN …): ein Reiter, sobald es Vorschläge gibt. */
  const dups = duplicatePairs(store.all().filter((e) => e.kind === 'work' || e.kind === 'person')).length;

  return (
    <>
      <h1 className="wk-h1">{library.name}</h1>
      <ReadersLine library={library} />
      <CircleLine library={library} store={store} rest={trail} />
      {store.unreadable > 0 && <p className="wk-note">{t('library.home.sealed', { count: store.unreadable })}</p>}
      <SearchAll store={store} library={library} />
      <nav className="wk-tabs lib-tabs mo-bar" aria-label={t('library.home.sections')}>
        {TABS.map((tb) => (
          <a key={tb.slug} className={tb.slug === tab ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, tb.slug)}>
            {tb.label ?? kindOf(tb.kind)!.plural} <span className="lib-count">{store.ofKind(tb.kind).filter(inTab(tb)).length}</span>
          </a>
        ))}
        <a className={tab === 'mapa' ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, 'mapa')}>{t('library.home.map')}</a>
        <a className={tab === 'json' ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, 'json')}>{t('library.home.json')}</a>
        <a className={tab === 'ustawienia' ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, 'ustawienia')}>{t('library.home.settings')}</a>
        {sources && library.writes && <a className={tab === 'prawa' ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, 'prawa')}>{t('rights.tab')}</a>}
        {(dups > 0 || tab === 'duplikaty') && <a className={tab === 'duplikaty' ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, 'duplikaty')}>{t('library.dup.tab')} <span className="lib-count">{dups}</span></a>}
        {(old > 0 || tab === 'stare') && <a className={tab === 'stare' ? 'wk-tab wk-tab-on' : 'wk-tab'} href={viewPath('library', library.libraryId, 'stare')}>{t('library.home.old')} <span className="lib-count">{old}</span></a>}
        <Marker on={tab} />
      </nav>
      <div className="wk-panel">
        {tab === 'ustawienia' ? <Settings me={me} store={store} library={library} areas={areas} onChanged={onChanged} libraries={libraries} />
          : tab === 'prawa' ? <RightsPage me={me} store={store} library={library} areas={areas} />
          : tab === 'json' ? <LibraryJson store={store} library={library} />
          : tab === 'mapa' ? <LibraryMap store={store} libraryId={library.libraryId} />
          : tab === 'duplikaty' ? <Duplicates store={store} libraryId={library.libraryId} writes={library.writes} />
          : tab === 'stare' ? <><TopicsToIndex ring={me.ring} store={store} library={library} /><OldEntries store={store} known={known} writes={library.writes} where={t('library.home.oldWhere')} /></>
          : <KindList store={store} library={library} tab={TABS.find((t) => t.slug === tab)!} sources={{ libraries, storeFor: (row) => storeOf(me.ring, row) }} />}
      </div>
    </>
  );
}

/** Suchen über alles — Ergebnisse unter dem Feld, gleich welcher Art. */
function SearchAll({ store, library }: { store: LibraryStore; library: OpenLibrary }) {
  const [query, setQuery] = useState('');
  const t = useT();
  /* 2026-10-22 — eine Stelle der Schrift („Dz 1:14", „Psalm 23"): dazu, was auf sie zeigt. */
  const spans = useMemo(() => (/\d/.test(query) ? parseBible(query) : []), [query]);
  const found = useMemo(() => (query.trim().length < 2 ? [] : store.search(query).slice(0, 12)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, store, store.revision]);
  return (
    <div className="lib-search">
      <div className="lib-search-bar">
        <input type="search" value={query} placeholder={t('library.search.placeholder')} onChange={(e) => setQuery(e.target.value)} aria-label={t('library.search.label')} />
        <ScanBook store={store} library={library} onSearch={setQuery} />
      </div>
      {found.length > 0 && (
        <ul className="lib-search-hits">
          {found.map((entry) => (
            <li key={entry.id}>
              <a href={viewPath('library', entry.libraryId, entry.id)}>
                <span className="lib-option-kind">{kindOf(entry.kind)?.label}</span> {lineOf(entry, store)}
              </a>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && found.length === 0 && spans.length === 0 && <p className="wk-hint">{t('library.search.none')}</p>}
      {spans.length > 0 && <div className="lib-search-passage"><PassageList store={store} spans={spans} /></div>}
    </div>
  );
}

/** Was in einer Liste unter dem Titel steht. */
function lineOf(entry: LibEntry, store: LibraryStore): string {
  const d = entry.data;
  switch (entry.kind) {
    case 'quote': return `„${store.title(entry)}” — ${originOf(entry, store)}`;
    case 'work': {
      /* 2026-10-26 — Musik: der Komponist (beim Nagranie ohne ihn die Ausführenden). */
      const people = isMusic(d) ? musicPeople(entry, store) : ids(d, 'authors');
      const authors = people.map((id) => store.get(id)).filter((p): p is Entry => p !== undefined).map((p) => store.title(p));
      return [authors.join(', '), store.title(entry), str(d, 'year')].filter(Boolean).join(' · ');
    }
    default: return store.title(entry);
  }
}

function KindList({ store, library, tab, sources }: { store: LibraryStore; library: OpenLibrary; tab: Tab; sources?: SourceTargets }) {
  const kind = tab.kind;
  const def = kindOf(kind)!;
  const music = tab.slug === 'muzyka';
  const [query, setQuery] = useState('');
  /* 2026-10-22 — auch die anderen lesbaren Bibliotheken (jede Zeile sagt, in welcher sie liegt). */
  const [everywhere, setEverywhere] = useState(false);
  const t = useT();
  const peers = store.peers();
  /* 2026-12-25 (Circles) — the things of the wider circles stand here too, marked; under „Show as …" only what that reader reads */
  const circle = useCircleList(store, library.libraryId, kind);
  const widerIds = new Set(circle.wider.map((e) => e.id));
  const here = (e: Entry) => everywhere || (e.libraryId === store.libraryId && circle.ownShown) || widerIds.has(e.id);

  const all = (everywhere ? store.readable().filter((e) => e.kind === kind) : [...(circle.ownShown ? store.ofKind(kind) : []), ...(circle.wider as Entry[])]).filter(inTab(tab));

  let list = query.trim() === '' ? all : store.search(query, [kind]).filter(here).filter(inTab(tab));
  /* 2026-10-22 — Zitate nach Werk und Stelle (die Schrift nach dem Kanon), nicht nach dem Wortlaut ihrer Herkunft. */
  const sortKey = (e: Entry) => (kind === 'quote' ? quoteOrder(e, store) : lineOf(e, store).toLowerCase());
  list = [...list].sort((a, b) => sortKey(a).localeCompare(sortKey(b), t.locale));

  const add = viewPath('library', library.libraryId, 'nowy', kind);
  /* 2026-10-23 — zaznaczyć wiele i usunąć (tylko własne wpisy tej biblioteki). */
  const { picked, toggle, set } = usePicked();

  return (
    <>
      <div className="lib-toolbar">
        <input type="search" value={query} placeholder={t('library.kindList.search', { what: (tab.label ?? def.plural).toLowerCase() })} onChange={(e) => setQuery(e.target.value)} aria-label={t('library.kindList.search', { what: tab.label ?? def.plural })} />
        {peers.length > 0 && (
          <label className="pe-check">
            <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} />
            <span>{t('library.kindList.everywhere', { n: peers.length })}</span>
          </label>
        )}
        {library.writes && !music && <a className="wk-btn" href={add}>+ {def.label}</a>}
        {/* 2026-10-26 — unter „Muzyka" ein neues Werk mit seinem Rodzaj: er entscheidet, welche Felder es hat. */}
        {library.writes && music && MUSIC_NEW.map((t) => <a key={t.value} className="wk-btn" href={viewPath('library', library.libraryId, 'nowy', 'work', `workType=${t.value}`)}>+ {t.label}</a>)}
        {/* 2026-10-24 — ein Werk mit seinem ganzen Text aus einem Dokument (`SourceBox.tsx`, `sourceImport.ts`). */}
        {kind === 'work' && !music && <WorkWithTextButton store={store} library={library} targets={sources} />}
      </div>
      <p className="wk-hint">{music ? t('library.kindList.musicHint') : def.says}</p>

      {list.length === 0 ? (
        <p className="wk-empty">{all.length === 0 ? t('library.kindList.empty') : t('library.kindList.noMatch')}</p>
      ) : (
        <ul className="lib-list">
          {list.map((entry) => (
            <li key={entry.id} className={library.writes ? 'has-pick' : undefined}>
              {library.writes && (entry.libraryId === store.libraryId ? <PickBox checked={picked.has(entry.id)} label={store.title(entry)} onToggle={() => toggle(entry.id)} /> : <span />)}
              <a className="lib-row" href={viewPath('library', widerIds.has(entry.id) ? library.libraryId : entry.libraryId, entry.id)}>
                <span className="lib-row-title">
                  {kind === 'quote' ? <q>{store.title(entry)}</q> : store.title(entry)}
                  {widerIds.has(entry.id) ? <> <CircleMark libraryId={entry.libraryId} /></> : entry.libraryId !== store.libraryId && <span className="lib-badge is-implicit">{openedLibraryNames().get(entry.libraryId) ?? t('library.kindList.otherLibrary')}</span>}
                </span>
                <span className="lib-row-meta">{metaOf(entry, store)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <LibraryJson key={tab.slug} store={store} library={library} only={kind} filter={tab.only} label={tab.label} />
      <PickBar store={store} picked={picked} all={list.filter((e) => e.libraryId === store.libraryId).map((e) => e.id)} onPicked={set} writes={library.writes} />
    </>
  );
}

function metaOf(entry: Entry, store: LibraryStore): string {
  const d = entry.data;
  switch (entry.kind) {
    case 'quote': return originOf(entry, store);
    case 'work': {
      /* 2026-10-26 — Musik: Rodzaj, Katalog, Obsada, wie viele Spuren oder Dateien, der Schlüssel. */
      if (isMusic(d)) {
        const type = WORK_TYPES.find((t) => t.value === str(d, 'workType'))?.label ?? '';
        const tracks = tracksOf(d).length;
        const files = filesOf(d).length;
        return [type, str(d, 'catalogue'), str(d, 'voicing'), tracks === 0 ? '' : tApp('library.meta.tracks', { count: tracks }), files === 0 ? '' : tApp('library.meta.files', { count: files }), entry.key === undefined ? '' : `[@${entry.key}]`].filter(Boolean).join(' · ');
      }
      const quotes = store.backlinks(entry.id).filter((e) => e.kind === 'quote').length;
      const number = str(d, 'libraryNumber');
      return [number === '' ? '' : tApp('library.meta.number', { number }), lineOf(entry, store).replace(`${store.title(entry)} · `, ''), quotes > 0 ? tApp('library.meta.quotes', { count: quotes }) : '', entry.key === undefined ? '' : `[@${entry.key}]`].filter(Boolean).join(' · ');
    }
    case 'person': return [str(d, 'years'), tApp('library.meta.sources', { count: store.backlinks(entry.id).filter((e) => e.kind === 'work').length })].filter(Boolean).join(' · ');
    default: return '';
  }
}

/* -- Einstellungen ---------------------------------------------------------------------------- */

function Settings({ me, store, library, areas, onChanged, libraries = [] }: { me: Me; store: LibraryStore; library: OpenLibrary; areas: readonly AreaRow[]; onChanged: () => void; libraries?: readonly OpenLibrary[] }) {
  const [name, setName] = useState(library.name);
  const [understood, setUnderstood] = useState(false);
  const published = store.all().filter((e) => e.publishedAs !== null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const area = areas.find((a) => a.areaId === library.areaId);
  const t = useT();

  const act = async (todo: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(null);
    try { await todo(); onChanged(); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('library.settings.failed')); } finally { setBusy(false); }
  };

  return (
    <>
      <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void act(() => renameLibrary(me.ring, library, name)); }}>
        <label className="wk-field"><span>{t('library.list.name')}</span><input value={name} disabled={!library.writes} onChange={(e) => setName(e.target.value)} /></label>
        <p className="wk-hint">{t(library.writes ? 'library.settings.area' : 'library.settings.areaReadOnly', { area: area?.personal === true ? t('library.list.onlyYou') : area?.name ?? t('library.settings.unknownArea') })}</p>
        {library.writes && <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || name.trim() === ''}>{t('library.settings.saveName')}</button></div>}
      </form>

      <section className="wk-form">
        <h2 className="wk-h2">{t('library.settings.whoSees')}</h2>
        <p>{t('library.settings.seenBy', { who: audienceWords(library) })}</p>
        <BelongsBox library={library} store={store} />
        {library.writes && <CollectionSetImport me={me} areas={areas} />}
        {library.writes && <TidyUp me={me} areas={areas} />}
        {/* 2026-10-23 — statt Porządki: wer schreibt, bestätigt die Regel des Bereichs (vorher liest ein öffentlicher Bereich nichts offen). */}
        <SettleBox store={store} library={library} busy={busy} understood={understood} onUnderstood={setUnderstood} onSettle={() => void act(() => settleLibrary(library.libraryId))} />
        {library.writes && published.length > 0 && (
          <div className="wk-note">
            <p>{t('library.settings.oldCopies', { count: published.length })}</p>
            <div className="wk-actions"><button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void act(() => store.withdraw(published.map((e) => e.id)))}>{t('library.settings.withdraw')}</button></div>
          </div>
        )}
      </section>

      {library.writes && <JoinBox me={me} store={store} library={library} libraries={libraries} />}

      {library.writes && (
        <section className="wk-form lib-danger">
          <h2 className="wk-h2">{t('library.settings.delete')}</h2>
          <p className="wk-hint">{t('library.settings.deleteHint')}</p>
          {confirm.trim() !== '' && <BuildsOnThis targets={{ collections: [library.libraryId] }} />}
          <label className="wk-field"><span>{t('library.settings.deleteConfirm')}</span><input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          <div className="wk-actions">
            <button type="button" className="wk-btn lib-btn-danger" disabled={busy || confirm.trim() !== library.name.trim()}
              onClick={() => void act(async () => { await deleteLibrary(library.libraryId); window.location.hash = viewPath('library'); })}>
              {t('library.settings.deleteForever')}
            </button>
          </div>
        </section>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </>
  );
}

/**
 * 2026-12-10 — DIESE BIBLIOTHEK IN EINE ANDERE ÜBERFÜHREN (`libraryJoin.ts`): alles zieht mit seiner Kennung um, sicher gleiche
 * Werke werden zusammengeführt; danach ist diese leer (löschen kann man sie unten). Vorher wird gesagt, wer drüben liest.
 */
function JoinBox({ me, store, library, libraries }: { me: Me; store: LibraryStore; library: OpenLibrary; libraries: readonly OpenLibrary[] }) {
  const t = useT();
  const targets = libraries.filter((l) => l.writes && l.libraryId !== library.libraryId && libraryKindOf(l) === libraryKindOf(library));
  const [to, setTo] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<JoinReport | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const target = targets.find((l) => l.libraryId === to);
  if (targets.length === 0) return null;
  const run = async () => {
    if (target === undefined) return;
    setFailed(null);
    setReport(null);
    setBusy(t('library.join.starting'));
    try {
      const { joinLibrary } = await import('./libraryJoin');
      setReport(await joinLibrary(store, storeOf(me.ring, target), (done, total) => setBusy(t('library.join.progress', { done, total }))));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('library.settings.failed'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="wk-form">
      <h2 className="wk-h2">{t('library.join.title')}</h2>
      <p className="wk-hint">{t('library.join.hint')}</p>
      <label className="wk-field"><span>{t('library.join.into')}</span>
        <select value={to} disabled={busy !== null} onChange={(e) => { setTo(e.target.value); setUnderstood(false); }}>
          <option value="">{t('library.join.choose')}</option>
          {targets.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}</option>)}
        </select>
      </label>
      {target !== undefined && (
        <label className="wk-check"><input type="checkbox" checked={understood} disabled={busy !== null} onChange={(e) => setUnderstood(e.target.checked)} />
          {' '}{t('library.join.understood', { count: store.all().length, name: target.name, who: audienceWords(target) })}</label>
      )}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy !== null || target === undefined || !understood} onClick={() => void run()}>{t('library.join.run')}</button>
      </div>
      {busy !== null && <p className="wk-note" role="status">{busy}</p>}
      {report !== null && (
        <div className="wk-note" role="status">
          <p>{t('library.join.done', { moved: report.moved, parts: report.parts, merged: report.merged })}</p>
          {report.keysChanged.length > 0 && <p>{t('library.join.keys', { list: report.keysChanged.map((k) => `${k.from} → ${k.to}`).join(', ') })}</p>}
          {report.keptApart.length > 0 && <p>{t('library.join.keptApart', { list: report.keptApart.join('; ') })}</p>}
          {report.unsure > 0 && target !== undefined && <p><a href={viewPath('library', target.libraryId, 'duplikaty')}>{t('library.join.unsure', { n: report.unsure })}</a></p>}
          {report.failed.length > 0 && <p className="wk-error">{t('library.join.failed', { list: report.failed.slice(0, 8).map((f) => `${f.title}: ${f.error}`).join('; ') })}</p>}
          {report.failed.length === 0 && <p>{t('library.join.empty')}</p>}
        </div>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}

/**
 * 2026-10-23 — DIE REGEL DES BEREICHS BESTÄTIGEN (statt Porządki): eine
 * Bibliothek von vor dem 22.10. liest bis dahin niemand ausserhalb des
 * Bereichs; gesagt wird vorher, wer sie danach liest.
 */
export function SettleBox({ store, library, busy, understood, onUnderstood, onSettle }: {
  store: LibraryStore;
  library: OpenLibrary;
  busy: boolean;
  understood: boolean;
  onUnderstood: (on: boolean) => void;
  onSettle: () => void;
}) {
  const t = useT();
  if (!library.writes || library.areaRuleAt != null) return null;
  return (
    <div className="wk-note" data-settle="">
      <p>
        {t('library.settle.before')}
        {library.areaPublic === true
          ? ` ${t('library.settle.public', { n: store.all().length })}`
          : ` ${t('library.settle.notPublic')}`}
      </p>
      <label className="pe-check"><input type="checkbox" checked={understood} onChange={(e) => onUnderstood(e.target.checked)} /><span>{t('library.settle.understood')}</span></label>
      <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy || !understood} onClick={onSettle}>{t('library.settle.confirm')}</button></div>
    </div>
  );
}

/* -- JSON ------------------------------------------------------------------------------------------ */

/** `only`: unter einer Liste — nur diese Art (mit dem, worauf sie zeigt, beim Import). */
function LibraryJson({ store, library, only, filter, label }: {
  store: LibraryStore;
  library: OpenLibrary;
  only?: string;
  /** 2026-10-26 — nur diese Einträge der Art (der Reiter Muzyka: die Werke der Musik). */
  filter?: (entry: LibEntry) => boolean;
  label?: string;
}) {
  const [kinds, setKinds] = useState<readonly string[]>(only === undefined ? LIBRARY_KINDS.map((k) => k.kind) : [only]);
  const onlyDef = only === undefined ? undefined : kindOf(only);
  const onlyName = (label ?? onlyDef?.plural ?? '').toLowerCase();
  const t = useT();

  /* 2026-12-25 — a name finds its target in one place, or says so; links without a target wait for a tick (`MissingLinks.tsx`);
     a public area asks for its own tick. */
  const gate = useMissingGate(library.areaPublic === true);
  const plan = usePlanOnce((doc: unknown) => planLibraryImport(doc, placedBase(store)));
  const preview = (doc: unknown): JsonPreview | { error: string } => {
    const planned = plan(doc);
    return 'error' in planned ? planned : { lines: planned.lines, warnings: planned.warnings };
  };

  return (
    <>
      {only === undefined && <fieldset className="lib-kinds">
        <legend>{t('library.json.what')}</legend>
        {LIBRARY_KINDS.map((k) => (
          <label key={k.kind} className="pe-check">
            <input type="checkbox" checked={kinds.includes(k.kind)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k.kind] : kinds.filter((x) => x !== k.kind))} />
            <span>{k.plural} ({store.ofKind(k.kind).length})</span>
          </label>
        ))}
      </fieldset>}
      <JsonPanel
        summary={onlyDef === undefined ? t('library.json.summary') : t('library.json.summaryKind', { kind: onlyName })}
        lead={onlyDef === undefined
          ? <>{t('library.json.lead')}</>
          : <>{t('library.json.leadKind', { kind: onlyDef.plural })}</>}
        fileName={`${t('library.json.fileName')}-${library.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}${only === undefined ? '' : `-${only}`}.json`}
        exportDoc={() => exportLibrary(library.name, store.all().filter((e) => ((kinds.includes(e.kind) && isLibraryKind(e.kind)) || isVersionKind(e.kind) || e.kind === PASSAGE_KIND || e.kind === ADDITION_KIND) && (filter === undefined || filter(e))), store)}
        description={libraryDescription}
        preview={preview}
        options={(doc) => gate.options(plan(doc))}
        importLabel={t('library.json.import')}
        onImport={async (doc, stage) => {
          if (!library.writes) throw new WorkspaceError(t('library.json.readOnly'));
          const planned = planLibraryImport(doc, placedBase(store));
          if ('error' in planned) throw new WorkspaceError(planned.error);
          gate.guard(planned);
          const warnings = [...planned.warnings];
          /* 2026-11-16 — in EINEM Zapis (`importSave.ts`). */
          const inputs = planned.drafts.map((draft) => ({ id: draft.id, kind: draft.kind, ...(draft.key === undefined ? {} : { key: draft.key }), data: draft.data }));
          const result = await saveImport(store, inputs, stage, (n, total) => t('library.json.saving', { n, total }));
          const done = result.done;
          warnings.push(...result.warnings);
          for (const miss of result.failed) {
            const draft = planned.drafts.find((d) => d.id === miss.id);
            warnings.push(t('library.json.saveFailed', { kind: kindOf(draft?.kind ?? '')?.label ?? draft?.kind ?? '', title: String(draft?.data.title ?? draft?.data.name ?? draft?.key ?? ''), error: miss.error }));
          }
          /* 2026-12-06 — die Abschrift für AI gleich neu, nicht erst nach der Ruhe. */
          const ai = await store.refreshAiNow().catch(() => null);
          const aiLine = ai !== null && ai.refreshed > 0 ? [t('scriptorium.view.json.aiRefreshed')] : [];
          if (ai !== null && ai.failed > 0) warnings.push(t('scriptorium.view.json.aiFailed', { reason: ai.reason ?? '' }));
          return { lines: [t('library.json.saved', { n: done, total: planned.drafts.length }), ...planned.lines, ...aiLine], warnings };
        }}
      />
    </>
  );
}
