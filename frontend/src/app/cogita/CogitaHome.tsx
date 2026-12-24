/**
 * EINE BAZA WIEDZY (COGITA.md §13, §14). 0110 — neben der Bibliothek, nicht in ihr; ihre
 * Quellen (Bibliotheken zum Verweisen, andere Bazy wiedzy zum Wiederverwenden) lädt `useSources`.
 *
 * 2026-10-24 — ZWEI TEILE, EINE BAZA (`parts.ts`):
 * <code>
 *   WIEDZA  #/workspace/knowledge/&lt;baza&gt;/…
 *     wpisy         die Einträge — suchen, ein Rodzaj, ein Sposób wyświetlania; „Dostosuj" (was und wie);
 *                   ein Eintrag: öffnen, den Verweisen folgen, ändern — und „Ucz się tego" (Nauka)
 *     dodaj         ein einzelner Eintrag oder ein Sposób dodawania (mehrere verbundene auf einmal)
 *     schematy      Rodzaje wpisów · Sposoby dodawania · Sposoby wyświetlania (`KnowledgeParts.tsx`)
 *     Więcej:       ustawienia, json, do-zrobienia, propozycje, stare (solange es alte gibt)
 *     wer liest:    wpisy, zaproponuj
 *   NAUKA   #/workspace/learn/&lt;baza&gt;/…
 *     nauka         was jetzt dran ist: die Powtórki, die Przebiegi
 *     powtorki · przebiegi · sesje · postepy; Więcej: karty (Szablony kart), mapa, ustawienia
 *     wer liest:    nauka, przebiegi, sesje, postepy, mapa
 * </code>
 * Jeder Teil hat oben rechts den Weg in den anderen. Die Daten sind dieselben: gelernt wird aus
 * dem Wissen, ohne Kopie; eine Karte führt zurück zu ihrem Eintrag.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { areaKeys } from '../chat/chat';
import type { OpenLibrary } from '../library/library';
import type { LibraryStore } from '../library/libraryStore';
import { keptFirst } from '../core/copies';
import { useT } from '../core/i18n';
import type { Me } from '../core/me';
import { viewPath } from '../routes';
import type { Who } from '../core/session';
import { AddFormRun } from './AddFormRun';
import { AnchorsTab, EntityAnchors } from './AnchorList';
import { EntityStructure } from './StructureView';
import { CogitaJson } from './CogitaJson';
import { CogitaSettings } from './CogitaSettings';
import { DailyGoal } from './DailyGoal';
import { RewardsTab, useBaseRewards } from './RewardsEditor';
import { RewardBoard } from './RewardViews';
import { LearnQuilt } from './QuiltView';
import { Contributions, Propose } from './Contribute';
import { EntityEditor } from './EntityEditor';
import { EntityList } from './EntityList';
import { ExploreMap } from './ExploreMap';
import { FlowEditor } from './FlowEditor';
import { contentOfLibrary, FlowPlayer } from './FlowPlayer';
import { reviewStart } from './flowFacts';
import { readFlow, resolveFlow } from './flow';
import { answersArea } from './answersTo';
import { holderOfMe, useLearner } from './holders';
import { dueAt } from './knowness';
import { dueUnits, fpOf } from './variants';
import { SpacingLine } from './SpacingSettings';
import { AddHub, LearnFrom, SchemaHub } from './KnowledgeParts';
import type { Learner } from './learn';
import { positionFor, renamer } from './learn';
import { readUse } from './modes';
import { episodeBindingsOf } from './story/storyCore';
import { reviewScopeFor } from './worldmap/wmReview';
import { reviewable } from './worldmap/wmState';
import { cogitaPath, tabLabel, KNOWLEDGE_MORE, KNOWLEDGE_READER_TABS, KNOWLEDGE_TABS, LEARN_MORE, LEARN_READER_TABS, LEARN_TABS, type CogitaPart } from './parts';
import { ProgressTab } from './Progress';
import { Pending } from './Pending';
import { REVISION_PRESETS } from './presets';
import { EntityPrerequisites, LearningPath } from './LearningPath';
import { RevisionEditor } from './RevisionEditor';
import { RevisionRun } from './RevisionRun';
import { accountSources, useSources } from './sources';
import { SessionsTab } from './Sessions';
import { TemplateEditor } from './TemplateEditor';
import { CogitaProvider, ForeignOnly, useAsyncKeep, useBusy, useCogita, useCtx, type CogitaCtx } from './ui';
import type { Card } from './cardBasics';
import { MenuButton } from '../ui/Menu';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { FullFrame } from '../ui/FullFrame';
import type { PlaceKind } from '../ui/stage/placeTypes';
import { classOfBase } from './classes/classes';

import { TexText } from '../ui/tex/Tex';
import { OldEntries, oldEntriesOf } from '../library/OldEntries';
import { isOldInBase, oldInBaseLabel } from './oldInBase';
import { WorkBox } from './WorkBox';
import { isWorkBase } from './store';
import { consoleSlots } from './classes/consoleSlots';
import { FollowGate } from './follow/FollowScreen';
import { entriesOf, learnerFactsOf, useOffline, whoseOf, WorldChunkBoundary, WorldLoading } from './worldmap/WorldLoading';
import { NO_FACTS, worldScreenLoadId, type LoadFacts, type PhaseId } from './worldmap/worldLoad';
import { markClassMember } from './classes/classMember';
import { Marker } from '../ui/useMarker';

const ClassesTab = lazy(() => import('./classes/ClassesTab').then((m) => ({ default: m.ClassesTab })));
/* 2026-11-24 — der Przegląd: alle Folien und Fragen zum Durchgehen (`explore/Explore.tsx`). */
const Explore = lazy(() => import('./explore/Explore').then((m) => ({ default: m.Explore })));
const GraphicsTab = lazy(() => import('./GraphicsTab').then((m) => ({ default: m.GraphicsTab })));
const ContestTab = lazy(() => import('./contest/ContestHost').then((m) => ({ default: m.ContestTab })));
const WorldScreenLazy = lazy(() => import('./worldmap/WorldScreen').then((m) => ({ default: m.WorldScreen })));
/* 2026-12-11 (Schichten, documentation/cogita-layers/DESIGN.md) — Odcinki, Arkusze, Zajęcia: je ein eigenes Bündel. */
const EpisodeTab = lazy(() => import('./episode/EpisodeTab').then((m) => ({ default: m.EpisodeTab })));
const WorksheetTab = lazy(() => import('./worksheet/WorksheetTab').then((m) => ({ default: m.WorksheetTab })));
const ClassSessionTab = lazy(() => import('./classSession/ClassSessionTab').then((m) => ({ default: m.ClassSessionTab })));

/** Die Klasse, in der ich (als Schüler) mit dieser Baza lerne — `null`: keine; `undefined`: wird nachgesehen. Autoren: keine. */
function useClassArea(libraryId: string, writes: boolean): string | null | undefined {
  const [area, setArea] = useState<string | null | undefined>(writes ? null : undefined);
  useEffect(() => {
    if (writes) { setArea(null); return undefined; }
    let alive = true;
    void keptFirst((from) => classOfBase(libraryId, from), (found) => { if (alive) setArea(found); }).catch(() => { if (alive) setArea(null); });
    return () => { alive = false; };
  }, [libraryId, writes]);
  return area;
}

export function CogitaHome({ me, who, library, store, trail, part = 'knowledge' }: { me: Me; who: Who; library: OpenLibrary; store: LibraryStore; trail: readonly string[]; part?: CogitaPart }) {
  /* 2026-12-10 — nur ein Teil einer grossen Welt geladen (`worldScope.ts`): nur zum Lesen. */
  const writes = library.writes && !store.partial;
  const lib = useCogita(store, writes);
  /* 0110 — die Quellen mit dem Zugang dieses Kontos: was es nicht liest, fehlt. */
  const open = useMemo(() => accountSources(me), [me]);
  const sources = useSources(lib, open);
  const keyIn = useCallback((areaId: string, epoch: number) =>
    areaKeys(me.ring, areaId).then((m) => m.get(epoch) ?? areaKeys(me.ring, areaId, true).then((f) => f.get(epoch))), [me]);
  const ctx = useMemo<CogitaCtx | null>(() => lib === null ? null : ({
    lib, name: library.name, writes, me, who, sources, keyIn,
    keyOf: (epoch) => keyIn(library.areaId, epoch),
    /* 2026-10-24 — jeder Weg in den richtigen Teil, auch ein alter („schemat", „wpisy/dodaj/…"). */
    href: (...tail) => cogitaPath(library.libraryId, ...tail)
  }), [lib, library, writes, me, who, sources, keyIn]);
  if (ctx === null) return null;
  return (
    <CogitaProvider value={ctx}>
      <Hub trail={trail} part={part} />
    </CogitaProvider>
  );
}

function Hub({ trail, part }: { trail: readonly string[]; part: CogitaPart }) {
  const t = useT();
  const ctx = useCtx();
  const { lib, writes, me, href, who } = ctx;
  const holder = useMemo(() => (me === null ? null : holderOfMe(me)), [me]);
  /*
   * 2026-11-22 — WER IN EINER KLASSE DIESER BAZA LERNT (Schüler, nicht Autor), schickt seine Antworten in die Klasse: die
   * Lehrerin sieht dort die Fortschritte (`classes/classes.ts`). Bis das feststeht, geht keine Antwort hinaus (keine an den
   * falschen Ort) — gelernt wird schon (2026-12-20, `Learner.aim`).
   */
  const classArea = useClassArea(lib.libraryId, writes);
  /* 2026-12-06 — in einer Klasse: ab jetzt öffnet sich eine Sitzung der Klasse über jeder Seite (`classes/classMember.ts`). */
  useEffect(() => { if (typeof classArea === 'string' && who != null) markClassMember(who.accountId, true); }, [classArea, who]);
  const { learner, loading, failed: learnerFailed, retry: learnerRetry } = useLearner(lib, holder, undefined, writes ? undefined : (from) => classOfBase(lib.libraryId, from));
  /* 2026-12-19 — where the learner stands, for the world screen's loading layer (`worldmap/WorldLoading.tsx`). */
  const learnerStatus = useMemo<CogitaCtx['learnerStatus']>(() => ({
    status: holder === null ? 'none' : learnerFailed !== null ? 'failed' : learner !== null ? 'ready' : 'loading',
    failed: learnerFailed, retry: learnerRetry
  }), [holder, learnerFailed, learner, learnerRetry]);
  /* 2026-10-30 — der Lernende auch für die Wiedza: Widoki mit „Filtr znajomości" sehen seine Kenntnis. */
  /* 2026-11-05 — und wie weit er lädt (der Krajobraz wartet mit einem Kreis). */
  const withLearner = useMemo<CogitaCtx>(() => ({ ...ctx, learner, learnerLoading: loading, learnerStatus }), [ctx, learner, loading, learnerStatus]);
  const known = useCallback((_kind: string, entry: Parameters<typeof isOldInBase>[0]) => !isOldInBase(entry, (id) => lib.kind(id)), [lib]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const old = useMemo(() => (writes && part === 'knowledge' ? oldEntriesOf(lib.store, known).length : 0), [writes, part, lib.store, lib.revision, known]);
  /* 2026-11-02 — wer nur liest, sieht „Nagrody" nur, wenn die Nauka Punkte zählt (Motywacja „Punkty i nagrody"). */
  const rewardsOn = lib.settings().motivation === 'rewards';
  /* 2026-12-11 (Schichten) — Odcinki und Arkusze nur, wenn die Baza welche hat. */
  const readerLearn = LEARN_READER_TABS.filter(([slug]) => (slug !== 'nagrody' || rewardsOn) && (slug !== 'odcinki' || lib.docs('episode').length > 0) && (slug !== 'arkusze' || lib.docs('worksheet').length > 0));
  const tabs: readonly (readonly [string, string])[] = part === 'knowledge' ? (writes ? KNOWLEDGE_TABS : KNOWLEDGE_READER_TABS) : (writes ? LEARN_TABS : readerLearn);
  const more: readonly (readonly [string, string])[] = !writes ? [] : part === 'knowledge'
    ? (old > 0 || trail[0] === 'stare' ? [...KNOWLEDGE_MORE, ['stare', t('cogitaViews.home.oldEntries', { count: old })]] : KNOWLEDGE_MORE)
    : LEARN_MORE;
  const all = [...tabs, ...more];
  const tab = all.some(([slug]) => slug === trail[0]) ? trail[0]! : tabs[0]![0];
  /* „Ustawienia" gibt es in beiden Teilen — man bleibt, wo man ist. */
  const go = (...tail: string[]) => {
    const was = window.location.hash;
    window.location.hash = tail[0] === 'ustawienia' ? viewPath(part, lib.libraryId, ...tail) : href(...tail);
    /* 2026-12-23 (C.5 Back) — the new entry notes the address it came from: a place opened here leaves the way it came (`leaveTo`). */
    if (window.location.hash !== was) window.history.replaceState({ ...(window.history.state as object | null), cgFrom: was }, '');
  };
  /* Karten nur, wo gelernt wird: die Wiedza rechnet keine. */
  /* 2026-11-03 (F) — beim Nachzählen bleiben die alten Karten stehen (nichts fällt kurz auf „Liczenie kart…" zurück). */
  /* 2026-12-19 — `cardsTry`: „Spróbuj ponownie" of the world's loading layer when the questions could not be made. */
  const [cardsTry, setCardsTry] = useState(0);
  const [cards] = useAsyncKeep(() => (part === 'learn' ? lib.cards('learn').then((r) => r.cards) : Promise.resolve(null)), [lib.revision, part, cardsTry]);
  /* The world screen's program, again after a failed download (`WorldChunkBoundary`). */
  const [worldTry, setWorldTry] = useState(0);
  const WorldScreen = useMemo(() => (worldTry === 0 ? WorldScreenLazy : lazy(() => import('./worldmap/WorldScreen').then((m) => ({ default: m.WorldScreen })))), [worldTry]);
  const other = part === 'knowledge'
    ? { href: viewPath('learn', lib.libraryId), label: t('cogitaViews.home.learnFromBase'), icon: 'cap' as const }
    : { href: viewPath('knowledge', lib.libraryId), label: t('cogitaViews.home.baseKnowledge'), icon: 'branch' as const };
  /* 2026-11-15 — das Wissen eines Werks: die Wiedza drängt kein Lernen auf; die Nauka bleibt möglich, sagt aber, wozu die Baza ist. */
  const ofWork = isWorkBase(lib.settings());

  return (
    <CogitaProvider value={withLearner}>
    {/* 2026-11-24 (Tryb prowadzony) — wer hier als Schüler einer Klasse lernt: führt die Lehrerin, liegt ihre Ansicht darüber. */}
    {typeof classArea === 'string' && <FollowGate libraryId={lib.libraryId} who={who} />}
    <div className="cg" data-cogita-part={part}>
      <nav className="cg-subtabs cg-parttabs mo-bar" aria-label={part === 'knowledge' ? t('cogitaViews.home.knowledge') : t('cogitaViews.home.learning')}>
        {tabs.map(([slug, label]) => <a key={slug} className={slug === tab ? 'is-on' : ''} aria-current={slug === tab ? 'page' : undefined} href={href(slug)}>{tabLabel(slug, label, t)}</a>)}
        {more.length > 0 && (
          <MenuButton
            label={part === 'knowledge' ? t('cogitaViews.home.moreKnowledge') : t('cogitaViews.home.moreLearning')}
            className={more.some(([slug]) => slug === tab) ? 'cg-subtabs-more is-on' : 'cg-subtabs-more'}
            trigger={<>{((m) => (m === undefined ? t('cogitaViews.home.more') : tabLabel(m[0], m[1], t)))(more.find(([slug]) => slug === tab))}<Icon name="chevron" /></>}
            items={more.map(([slug, label]) => ({ label: tabLabel(slug, label, t), checked: slug === tab, onSelect: () => go(slug) }))}
          />
        )}
        {!(ofWork && part === 'knowledge') && <a className="cg-other-part" href={other.href}><Icon name={other.icon} />{other.label}</a>}
        <Marker on={tab} kind="subtabs" />
      </nav>
      {ofWork && <p className="wk-note" data-work-base="">{part === 'knowledge' ? t('workCogita.banner.knowledge') : t('workCogita.banner.learn')}</p>}
      {/* -- Wiedza -- */}
      {tab === 'wpisy' && <EntitiesTab trail={trail.slice(1)} go={go} />}
      {tab === 'dodaj' && <AddTab trail={trail.slice(1)} go={go} />}
      {tab === 'schematy' && <SchemaHub trail={trail.slice(1)} go={go} />}
      {tab === 'do-zrobienia' && <Pending onOpen={(id) => go('wpisy', id)} />}
      {tab === 'propozycje' && <Contributions />}
      {tab === 'wejscia' && <AnchorsTab key={trail[1] ?? ''} chosen={trail[1]} />}
      {tab === 'zaproponuj' && <Propose />}
      {tab === 'json' && <CogitaJson />}
      {tab === 'stare' && <OldEntries store={lib.store} known={known} writes={writes} labelOf={oldInBaseLabel}
        where={t('cogitaViews.home.oldWhere')} />}
      {/* -- Nauka -- */}
      {tab === 'nauka' && <LearnTab trail={trail.slice(1)} learner={learner} cards={cards ?? null} go={go} />}
      {/* 2026-11-26 — die Weltkarte als eigene Seite: die Klassen, „Na żywo" (alle laufenden Stunden), das Führen. */}
      {/* 2026-12-19 — while its program loads (and if it fails): the world's loading layer, already with the world and the progress. */}
      {tab === 'swiat' && (
        <WorldChunkBoundary onRetry={() => setWorldTry((n) => n + 1)} fallback={(retry) => <HubWorldLoading code="failed" cards={cards} learner={learner} retry={{ map: retry, world: () => setCardsTry((n) => n + 1) }} />}>
          <Suspense fallback={<HubWorldLoading code="busy" cards={cards} learner={learner} retry={{ world: () => setCardsTry((n) => n + 1) }} />}>
            <WorldScreen trail={trail.slice(1)} learner={learner} cards={cards ?? null} cardsFailed={cards === null} retryCards={() => setCardsTry((n) => n + 1)} />
          </Suspense>
        </WorldChunkBoundary>
      )}
      {/* 2026-10-27 — die Reihenfolge des Lernens: Ebenen von den Grundlagen her, was sitzt und was wartet. */}
      {tab === 'sciezka' && <LearningPath learner={learner} cards={cards ?? null} go={go} />}
      {/* 2026-11-26 — Grafiken, die mehrere Folien zeigen (mit Übergang, `slideGraphics.ts`). */}
      {tab === 'grafiki' && <Suspense fallback={<Loading />}><GraphicsTab chosen={trail[1] ?? null} go={go} /></Suspense>}
      {tab === 'karty' && <TemplateEditor chosenId={trail[1] ?? null} onChoose={(id) => go('karty', ...(id === null ? [] : [id]))} />}
      {tab === 'powtorki' && <RevisionEditor chosenId={trail[1] ?? null} onChoose={(id) => go('powtorki', ...(id === null ? [] : [id]))} onRun={(id) => go('nauka', id)} />}
      {tab === 'przebiegi' && <FlowsTab trail={trail.slice(1)} learner={learner} cards={cards ?? null} go={go} />}
      {tab === 'klasy' && <Suspense fallback={<Loading />}><ClassesTab trail={trail.slice(1)} slots={consoleSlots} /></Suspense>}
      {tab === 'przeglad' && <Suspense fallback={<Loading />}><Explore /></Suspense>}
      {/* 2026-12-02 — Zawody: das Pult und (…/ekran) die Leinwand, die entscheidet. */}
      {tab === 'zawody' && <Suspense fallback={<Loading />}><ContestTab trail={trail.slice(1)} cards={cards ?? null} go={(...rest) => go('zawody', ...rest)} /></Suspense>}
      {/* 2026-12-11 (Schichten) — Odcinki (Erzählschicht), Arkusze (Druck und Lauf), Zajęcia (die Leinwand der Stunde). */}
      {tab === 'odcinki' && <Suspense fallback={<Loading />}><EpisodeTab trail={trail.slice(1)} learner={learner} go={(...rest) => go('odcinki', ...rest)} /></Suspense>}
      {tab === 'arkusze' && <Suspense fallback={<Loading />}><WorksheetTab trail={trail.slice(1)} learner={learner} go={(...rest) => go('arkusze', ...rest)} /></Suspense>}
      {tab === 'zajecia' && <Suspense fallback={<Loading />}><ClassSessionTab trail={trail.slice(1)} learner={learner} go={(...rest) => go('zajecia', ...rest)} /></Suspense>}
      {tab === 'sesje' && <SessionsTab trail={trail.slice(1)} go={(...rest) => go('sesje', ...rest)} />}
      {/* 2026-12-03 — Postępy neu geordnet: Uczący się | Moje postępy, Abschnitte statt zehn Klappen (`Progress.tsx`). */}
      {tab === 'postepy' && <ProgressTab learner={learner} cards={cards ?? null} trail={trail.slice(1)} go={(...rest) => go('postepy', ...rest)} />}
      {tab === 'mapa' && (cards === undefined ? <p className="wk-hint">{t('cogitaViews.home.countingCards')}</p> : <ExploreMap learner={learner} cards={cards ?? []} />)}
      {/* 2026-11-02 — Nagrody: die eigene Tafel; für Autoren die Zasady nagród (`RewardsEditor.tsx`). */}
      {tab === 'nagrody' && <RewardsTab learner={learner} chosen={trail[1] ?? null} go={go} />}
      {/* -- in beiden -- */}
      {tab === 'ustawienia' && <CogitaSettings />}
    </div>
    </CogitaProvider>
  );
}

/*
  2026-12-23 (WORKBENCH-ORDER.md C.5 "Back goes one step outwards", C.7 "the tabs are doors into the same stage") — A PLACE OPENED FROM A
  TAB: on the stage at once. Out of it the way it came: when its entry came from another address (`go` notes `cgFrom`), the history goes
  back there — no second entry of the tab, and Back afterwards does not open the place again; opened by its own address, `back` takes
  over its entry. Left because another address came (a link inside it), that address is simply shown.
*/
let leaving = false;
function leaveTo(back: string): void {
  if (leaving) return;
  const from = (window.history.state as { cgFrom?: unknown } | null)?.cgFrom;
  if (typeof from !== 'string' || from === '') { window.location.replace(back); return; }
  /* Back until the address is another one: below the place's own entry may lie steps it laid before a reload (same address). */
  leaving = true;
  const own = window.location.hash;
  let left = 6;
  const done = () => { leaving = false; window.removeEventListener('popstate', on); window.clearTimeout(timer); };
  const on = () => { if (window.location.hash === own && (left -= 1) > 0) window.history.back(); else done(); };
  const timer = window.setTimeout(done, 3000);
  window.addEventListener('popstate', on);
  window.history.back();
}

function TabPlace({ title, what, kind, back, children }: { title: string; what: string; kind: PlaceKind; back: string; children: ReactNode }) {
  const [own] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash));
  return <FullFrame title={title} what={what} kind={kind} startOpen onExit={() => { if (window.location.hash === own) leaveTo(back); }}>{children}</FullFrame>;
}

/* -- Nauka ------------------------------------------------------------------------------------ */

function LearnTab({ trail, learner, cards, go }: { trail: readonly string[]; learner: Learner | null; cards: readonly Card[] | null; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, writes, who, me, href } = useCtx();
  const { busy, run } = useBusy();
  const revisions = lib.docs('revision');
  const chosen = trail[0];
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  const source = useMemo(() => {
    const entry = revisions.find((e) => e.id === chosen);
    return entry === undefined ? null : { revisionId: entry.id, title: String(entry.data.name ?? t('cogitaViews.home.revisionDefault')) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, revisions.length]);
  /* 2026-11-01 — eine Powtórka, die ihren Bereich für Antworten nennt (`answersTo.ts`): ein eigener Lernender dorthin. */
  const storage = answersArea(revisions.find((e) => e.id === chosen)?.data.storageAreaId);
  const holder = useMemo(() => (storage === null || me === null ? null : holderOfMe(me)), [storage, me]);
  const own = useLearner(storage === null ? null : lib, holder, storage);
  /* 2026-11-02 — zählt die Nauka Punkte (Motywacja „Punkty i nagrody"): die Tafel oben und im Lauf. */
  const rewards = useBaseRewards();
  if (source !== null) {
    /* 2026-10-31 — der eigene Lernende dieser Powtórka lädt erst: solange warten, sonst finge der Lauf ohne ihn an. */
    if (storage !== null && holder !== null && own.learner === null && own.failed === null) return <Loading label={t('cogitaViews.home.loadingProgress')} />;
    /* Ob das Konto den Schlüssel hier behält, prüft der Lauf selbst — und sagt es, statt still nichts abzulegen. */
    /* 2026-12-23 (WORKBENCH-ORDER.md C.7, seen in the running app) — this tab is a door into the same stage: the review is a place there at once (one header, one Back), ‹ leads back to the tab. */
    return (
      <TabPlace key={source.revisionId} title={source.title} what="review" kind="review" back={href('nauka')}>
        <RevisionRun lib={lib} learner={storage === null ? learner : own.learner} source={source} keep={who !== null && lib.settings().offline.includes(source.revisionId)} onClose={() => leaveTo(href('nauka'))}
          onOpenRevision={(id) => go('nauka', id)} rewards={rewards.on ? rewards.rules : null} headless />
      </TabPlace>
    );
  }
  const now = Date.now();
  /* 2026-11-09 (Weltkarte, Korrektur 5) — mit Stufen zählen nur Karten eroberter Orte. */
  const scope = reviewScopeFor(lib, cards, learner);
  /* 2026-12-06 (Fassungen) — eine Gruppe zählt einmal. */
  const due = cards === null || learner === null ? null : dueUnits(cards, (key) => learner.marks(key, fpOf(cards, key), rename), (m) => dueAt(m, learner.spacing), now, (c) => reviewable(c.key, scope)).count;
  const fresh = cards === null || learner === null ? null : cards.filter((c) => learner.marks(c.key, c.fingerprint, rename).length === 0).length;
  return (
    <div className="cg">
      <div className="cg-card">
        <strong>{cards === null ? t('cogitaViews.home.countingCards') : t('cogitaViews.home.cardsInCourse', { count: cards.length })}</strong>
        {due !== null && <span className="cg-muted">{t('cogitaViews.home.dueNow', { due, fresh: fresh ?? 0 })}</span>}
        {/* 2026-11-04 (Prompt 15) — welche Abstände gelten, und der Weg, sie zu ändern. */}
        <SpacingLine lib={lib} learner={learner} />
      </div>
      {/* 2026-11-01 — Serie dni nauki (Ustawienia → Motywacja): der Tagesziel, die Woche; 2026-11-02 mit „Punkty i nagrody" die Tafel. */}
      {rewards.on ? <RewardBoard learner={learner} rules={rewards.rules} rename={rename} shape="compact" /> : <DailyGoal lib={lib} learner={learner} />}
      {/* 2026-11-01 — die Mapa postępów (Widoki im Modus „quilt"): Kacheln nach Lektionen, klick → lesen, üben. */}
      <LearnQuilt cards={cards} learner={learner} />
      {revisions.length === 0 ? (
        <div className="cg-card">
          <p className="wk-hint">{t('cogitaViews.home.noRevisions')}</p>
          {writes && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(async () => { const made = await lib.saveDoc('revision', REVISION_PRESETS[0].make()); go('nauka', made.id); })}>{t('cogitaViews.home.makeDaily')}</button>}
        </div>
      ) : (
        <div className="cg-grid">
          {revisions.map((e) => (
            <div key={e.id} className="cg-card">
              {/* 2026-11-01 — Namen mit ihren Wzory. */}
              <strong><TexText text={String(e.data.name ?? t('cogitaViews.home.revisionDefault'))} /></strong>
              {typeof e.data.summary === 'string' && <span className="cg-muted"><TexText text={e.data.summary} /></span>}
              <button type="button" className="wk-btn" onClick={() => go('nauka', e.id)}>{t('cogitaViews.home.practise')}</button>
            </div>
          ))}
        </div>
      )}
      {lib.docs('flow').length > 0 && (
        <div className="cg-grid">
          {lib.docs('flow').map((e) => (
            <div key={e.id} className="cg-card">
              <strong><TexText text={String(e.data.name ?? t('cogitaViews.home.flowDefault'))} /></strong>
              <span className="cg-muted">{learner?.progress.positions.has(e.id) ? t('cogitaViews.home.inProgress') : t('cogitaViews.home.flow')}</span>
              <button type="button" className="wk-link-btn" onClick={() => go('przebiegi', e.id, 'graj')}>{learner?.progress.positions.has(e.id) ? t('cogitaViews.home.resume') : t('cogitaViews.home.start')}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -- Wiedza: Wpisy und Dodaj ------------------------------------------------------------------------ */

function EntitiesTab({ trail, go }: { trail: readonly string[]; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, sources } = useCtx();
  if (trail[0] !== undefined && trail[0] !== 'widok' && lib.entity(trail[0]) !== undefined) {
    return (
      <div className="cg">
        <a className="wk-link" href={'#'} onClick={(e) => { e.preventDefault(); window.history.back(); }}>{t('cogitaViews.home.back')}</a>
        {/* 2026-10-25 (Wywód) — der Weg von der Wurzel und was unter diesem Eintrag liegt, wenn seine Rodzaje Strukturfelder haben. */}
        <EntityStructure id={trail[0]} onOpen={(id) => go('wpisy', id)} />
        {/* 2026-10-27 — was vor diesem Eintrag zu können ist und was auf ihm aufbaut (`prerequisites.ts`). */}
        <EntityPrerequisites id={trail[0]} onOpen={(id) => go('wpisy', id)} />
        {/* 0110 — ein Eintrag aus einer Quelle: hier zu lesen, dort zu ändern. */}
        <ForeignOnly id={trail[0]} tab="wpisy">
          <EntityEditor entityId={trail[0]} onDone={(id) => go('wpisy', ...(id === null ? [] : [id]))} onOpen={(id) => go('wpisy', id)} />
        </ForeignOnly>
        <EntityAnchors key={trail[0]} entityId={trail[0]} />
        {/* 2026-11-15 — „W dziele": wo der Eintrag in einem Werk des Skryptorium eingeführt, gebraucht, aufgenommen wird. */}
        <WorkBox id={trail[0]} />
        {!isWorkBase(lib.settings()) && <LearnFrom id={trail[0]} go={go} />}
      </div>
    );
  }
  /* 2026-10-25 — ein Eintrag (oder ein Widok an einem Eintrag) aus einer Quelle, die noch lädt: warten statt der Liste. */
  const waiting = (trail[0] !== undefined && trail[0] !== 'widok') || (trail[0] === 'widok' && trail[2] !== undefined && lib.entity(trail[2]) === undefined);
  if (waiting && sources?.loading === true) return <p className="wk-hint">{t('cogitaViews.home.openingBase')}</p>;
  return <EntityList viewId={trail[0] === 'widok' ? trail[1] ?? null : null} startAt={trail[0] === 'widok' ? trail[2] ?? null : null}
    onOpen={(id) => go('wpisy', id)} onView={(id) => go('wpisy', ...(id === null ? [] : ['widok', id]))}
    onAdd={() => go('dodaj')} onDesign={(id) => go('schematy', 'wyswietlanie', ...(id === null ? [] : [id]))} />;
}

/** Dodaj: ein einzelner Eintrag (`dodaj/nowy/<rodzaj>`), ein Sposób dodawania ausfüllen (`dodaj/<formularz>`), sonst die Auswahl. Wer nur liest, schlägt vor. */
function AddTab({ trail, go }: { trail: readonly string[]; go: (...tail: string[]) => void }) {
  const { lib, writes } = useCtx();
  if (!writes) return <Propose />;
  if (trail[0] === 'nowy') {
    return <EntityEditor entityId={null} newKinds={[trail[1] ?? lib.kinds[0]?.id ?? 'question']} onDone={(id) => go(...(id === null ? ['dodaj'] : ['wpisy', id]))} onOpen={(id) => go('wpisy', id)} />;
  }
  if (trail[0] !== undefined) {
    /* 2026-10-17 — ein Formularz dodawania ausfüllen: viele Einträge, Zeile für Zeile (AddFormRun). */
    return <AddFormRun formId={trail[0]} onClose={() => go('dodaj')} onOpen={(id) => go('wpisy', id)} onEdit={(id) => go('schematy', 'dodawanie', id)} />;
  }
  return <AddHub go={go} />;
}

/* -- Przebiegi ---------------------------------------------------------------------------------- */

function FlowsTab({ trail, learner, cards, go }: { trail: readonly string[]; learner: Learner | null; cards: readonly Card[] | null; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, writes, href } = useCtx();
  const entry = trail[0] === undefined ? undefined : lib.docs('flow').find((e) => e.id === trail[0]);
  const flow = useMemo(() => {
    if (entry === undefined) return null;
    const find = (x: string) => { const f = lib.docs('flow').find((one) => one.id === x); return f === undefined ? undefined : readFlow(f.id, f.data); };
    return resolveFlow(readFlow(entry.id, entry.data), find);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.id, entry?.version]);
  const content = useMemo(() => (cards === null ? null : contentOfLibrary(lib, cards)), [lib, cards]);
  /* 2026-11-03 (Prompt 5) — „…/graj/przeglad": „Powtórz przegląd" — der Spieler beginnt am Teil des Przeglądu (sonst am Anfang). */
  const [asked] = useState(() => Date.now());
  const jump = flow !== null && trail[1] === 'graj' && trail[2] === 'przeglad' ? { step: reviewStart(flow, positionFor(learner?.progress.positions, flow)?.visited), at: asked } : null;
  if (flow !== null && (trail[1] === 'graj' || !writes)) {
    if (content === null) return <p className="wk-hint">{t('cogitaViews.home.preparing')}</p>;
    /* 2026-11-04 — je Ablauf ein eigener Spieler: von einer Erzählung direkt zur nächsten bleibt nichts vom Stand der vorigen. */
    /* 2026-12-23 (C.7) — played from a tab, the flow is a place of the same stage at once (a path); ‹ leads back to the tab. */
    return (
      <TabPlace key={flow.id} title={flow.name.trim() === '' ? t('cogitaViews.home.flowDefault') : flow.name} what="flow" kind="path" back={href(writes ? 'przebiegi' : 'nauka')}>
        <FlowPlayer flow={flow} content={content} learner={learner} onClose={() => leaveTo(href(writes ? 'przebiegi' : 'nauka'))} backLabel={writes ? t('cogitaViews.tabs.flows') : t('cogitaViews.home.learning')} jumpTo={jump} />
      </TabPlace>
    );
  }
  if (!writes) {
    return (
      <div className="cg-grid">
        {lib.docs('flow').filter((e) => readUse(e.data.use) !== 'lesson').map((e) => <div key={e.id} className="cg-card"><strong><TexText text={String(e.data.name ?? t('cogitaViews.home.flowDefault'))} /></strong><button type="button" className="wk-btn" onClick={() => { const ep = episodeBindingsOf(lib).byFlow.get(e.id)?.[0]; if (ep !== undefined) go('odcinki', ep); else go('przebiegi', e.id, 'graj'); }}>{t('cogitaViews.home.start')}</button></div>)}
        {lib.docs('flow').length === 0 && <p className="wk-empty">{t('cogitaViews.home.noFlows')}</p>}
      </div>
    );
  }
  return <FlowEditor chosenId={trail[0] ?? null} onChoose={(id) => go('przebiegi', ...(id === null ? [] : [id]))} />;
}

/* -- 2026-12-19: the world screen's loading layer while its program loads (or failed to) ----------------------------------------- */

function HubWorldLoading({ code, cards, learner, retry }: { code: 'busy' | 'failed'; cards: readonly Card[] | null | undefined; learner: Learner | null; retry: Partial<Record<PhaseId, () => void>> }) {
  const { lib, learnerStatus, learnerLoading } = useCtx();
  const offline = useOffline();
  const facts: LoadFacts = {
    ...NO_FACTS, store: { loaded: true, opening: null, failed: null, entries: entriesOf(lib.store) },
    cards: cards === undefined ? 'busy' : cards === null ? 'failed' : cards.length, code,
    learner: learnerFactsOf(learnerStatus, learnerLoading, learner), offline
  };
  const progress = learnerStatus?.retry ?? undefined;
  return <WorldLoading id={worldScreenLoadId(lib.libraryId)} facts={facts} whose={whoseOf(learner)} retry={{ ...retry, ...(progress === undefined ? {} : { progress }) }} mode="inline" />;
}
