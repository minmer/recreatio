/**
 * EINE BAZA WIEDZY (COGITA.md §13, §14). 0110 — neben der Bibliothek, nicht in ihr; ihre
 * Quellen (Bibliotheken zum Verweisen, andere Bazy wiedzy zum Wiederverwenden) lädt `useSources`.
 *
 * 2026-10-24 — ZWEI TEILE, EINE BAZA (`parts.ts`: die Adressen): WIEDZA `#/workspace/knowledge/&lt;baza&gt;/…` und NAUKA
 * `#/workspace/learn/&lt;baza&gt;/…`. Die Daten sind dieselben: gelernt wird aus dem Wissen, ohne Kopie.
 *
 * 2026-12-26 (documentation/COGITA-ORDER.md B) — DAS MENÜ steht in EINER Datei: `menu.ts` (wer was sieht, welche Adresse welchen
 * Eintrag anmacht, welche Seite die erste ist); gezeichnet wird es in `CogitaMenu.tsx`, „Einrichten" ist `SetUpPage.tsx`. Hier steht nur,
 * welches Wort der Adresse welche Seite öffnet. Eine neue Seite: ihr Wort in `parts.ts`, ihre Zeile in `menu.ts`, ihre Zeile unten.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { areaKeys } from '../chat/chat';
import type { OpenLibrary } from '../library/library';
import type { LibraryStore } from '../library/libraryStore';
import { keptFirst } from '../core/copies';
import { useT } from '../core/i18n';
import type { Me } from '../core/me';
import type { Who } from '../core/session';
import { AddFormRun } from './AddFormRun';
import { AnchorsTab, EntityAnchors } from './AnchorList';
import { EntityStructure } from './StructureView';
import { CogitaJson } from './CogitaJson';
import { SetUpHead, SetUpPage } from './SetUpPage';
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
import { episodeBindingsOf } from './story/storyCore';
import { flowsFor, flowUse } from './story/storyMode';
import { TeacherSign } from './story/WithTeacher';
import { useTeachChoice } from './lesson/teachChoice';
import { reviewScopeFor } from './worldmap/wmReview';
import { reviewable } from './worldmap/wmState';
import { cogitaPath, type CogitaPart } from './parts';
import { BaseMenu, useBaseMenu } from './CogitaMenu';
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
import { Loading } from '../ui/Loading';
import { FullFrame } from '../ui/FullFrame';
import type { PlaceKind } from '../ui/stage/placeTypes';

import { TexText } from '../ui/tex/Tex';
import { OldEntries } from '../library/OldEntries';
import { isOldInBase, oldInBaseLabel } from './oldInBase';
import { WorkBox } from './WorkBox';
import { isWorkBase, type CogitaLibrary } from './store';
import { consoleSlots } from './classes/consoleSlots';
import { FollowGate } from './follow/FollowScreen';
import { entriesOf, learnerFactsOf, useOffline, whoseOf, WorldChunkBoundary, WorldLoading } from './worldmap/WorldLoading';
import { NO_FACTS, worldScreenLoadId, type LoadFacts, type PhaseId } from './worldmap/worldLoad';
import { markClassMember } from './classes/classMember';
import { leaveTo } from './leaveTo';
import { useEarlyKeep } from './early/earlyKeep';
import { earlyReady } from './early/earlyStage';
import { useBeside } from './worlds/useBeside';
import { learnersOf } from './worlds/home';
import { HomeLine } from './worlds/HomeBox';
import { TOGETHER, useJoined } from './worlds/useJoined';
import { travelled } from './worlds';
import { classFor, useLeadOn } from './worlds/leadOn';
import { CUT_ON, CUT_WORD } from './worlds/cut/CutSetting';
import './pointsHere/textsHereProvide';

const ClassesTab = lazy(() => import('./classes/ClassesTab').then((m) => ({ default: m.ClassesTab })));
/* 2026-11-24 — der Przegląd: alle Folien und Fragen zum Durchgehen (`explore/Explore.tsx`). */
const Explore = lazy(() => import('./explore/Explore').then((m) => ({ default: m.Explore })));
/* 2026-12-26 (COGITA-ORDER F7) — Stunden: vorbereiten, beginnen, weitergehen. */
const LessonsPage = lazy(() => import('./lesson/prepare/LessonsPage').then((m) => ({ default: m.LessonsPage })));
const GraphicsTab = lazy(() => import('./GraphicsTab').then((m) => ({ default: m.GraphicsTab })));
const ContestTab = lazy(() => import('./contest/ContestHost').then((m) => ({ default: m.ContestTab })));
const ReviewsPage = lazy(() => import('./reviews/ReviewsPage').then((m) => ({ default: m.ReviewsPage })));
const WorldScreenLazy = lazy(() => import('./worldmap/WorldScreen').then((m) => ({ default: m.WorldScreen })));
/* 2026-12-11 (Schichten, documentation/cogita-layers/DESIGN.md) — Odcinki, Arkusze, Zajęcia: je ein eigenes Bündel. */
const EpisodeTab = lazy(() => import('./episode/EpisodeTab').then((m) => ({ default: m.EpisodeTab })));
const WorksheetTab = lazy(() => import('./worksheet/WorksheetTab').then((m) => ({ default: m.WorksheetTab })));
const ClassSessionTab = lazy(() => import('./classSession/ClassSessionTab').then((m) => ({ default: m.ClassSessionTab })));
/* 2026-12-26 — the map of the group of worlds this base belongs to. */
const WorldsPage = lazy(() => import('./worlds/WorldsPage').then((m) => ({ default: m.WorldsPage })));
/* 2026-12-28 — the boards of a base: loaded when somebody goes there. */
const BoardsPage = lazy(() => import('./boards/ui/BoardsPage'));
/* 2026-12-26 (4d) — a large world becomes two, two become one again. */
const CutWorld = lazy(() => import('./worlds/cut/CutWorld').then((m) => ({ default: m.CutWorld })));

/** Die Klasse, in der ich (als Schüler) mit dieser Baza lerne — `null`: keine; `undefined`: wird nachgesehen. Autoren: keine. */
function useClassArea(lib: CogitaLibrary, writes: boolean): string | null | undefined {
  const [area, setArea] = useState<string | null | undefined>(writes ? null : undefined);
  useEffect(() => {
    if (writes) { setArea(null); return undefined; }
    let alive = true;
    void keptFirst((from) => classFor(lib, from), (found) => { if (alive) setArea(found); }).catch(() => { if (alive) setArea(null); });
    return () => { alive = false; };
  }, [lib, writes]);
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
    lib, name: library.name, writes, me, who, base: library, sources, keyIn,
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
  const classArea = useClassArea(lib, writes);
  /* 2026-12-06 — in einer Klasse: ab jetzt öffnet sich eine Sitzung der Klasse über jeder Seite (`classes/classMember.ts`). */
  useEffect(() => { if (typeof classArea === 'string' && who != null) markClassMember(who.accountId, true); }, [classArea, who]);
  /* 2026-12-26 (4a) — an addition with its home as one world, for whoever reads both (`worlds/joined.ts`); `undefined`: being found out. */
  const joined = useJoined({ lib, sources: ctx.sources, me, learning: part === 'learn', classArea });
  const { learner, loading, failed: learnerFailed, retry: learnerRetry } = useLearner(joined.lib === undefined ? null : joined.lib ?? lib, holder, undefined, writes ? undefined : (from) => classFor(lib, from));
  /* 2026-12-26 (4d) — an old address of a world that was cut or joined leads to where the thing stands now. */
  useLeadOn(lib, trail, me);
  /* 2026-12-26 — and what other worlds say about them here (`worlds/beside.ts`): reviews and paths see the same towers as the map. */
  useBeside(joined.lib ?? lib, part === 'learn' ? learner : null, me);
  /* 2026-12-26 — of the worlds one travelled through, only this one and the last stay in the tab. */
  useEffect(() => { travelled(lib.libraryId); }, [lib.libraryId]);
  /* 2026-12-19 — where the learner stands, for the world screen's loading layer (`worldmap/WorldLoading.tsx`). */
  const learnerStatus = useMemo<CogitaCtx['learnerStatus']>(() => ({
    status: holder === null ? 'none' : learnerFailed !== null ? 'failed' : learner !== null ? 'ready' : 'loading',
    failed: learnerFailed, retry: learnerRetry
  }), [holder, learnerFailed, learner, learnerRetry]);
  /* 2026-10-30 — der Lernende auch für die Wiedza: Widoki mit „Filtr znajomości" sehen seine Kenntnis. */
  /* 2026-11-05 — und wie weit er lädt (der Krajobraz wartet mit einem Kreis). */
  const withLearner = useMemo<CogitaCtx>(() => ({ ...ctx, learner, learnerLoading: loading, learnerStatus }), [ctx, learner, loading, learnerStatus]);
  const known = useCallback((_kind: string, entry: Parameters<typeof isOldInBase>[0]) => !isOldInBase(entry, (id) => lib.kind(id)), [lib]);
  /* 2026-12-26 — which page the address opens, and what the menu shows (`menu.ts`). */
  const menu = useBaseMenu(part, trail, joined.lib ?? null);
  const { side, trail: at, entry } = menu.place;
  const tab = menu.waiting || joined.lib === undefined ? '' : at[0]!;
  const tail = at.slice(1);
  /* 2026-12-26 — any page but the world stands as soon as the base is here. */
  useEffect(() => { if (tab !== '' && tab !== 'swiat') earlyReady(worldScreenLoadId(lib.libraryId)); }, [tab, lib.libraryId]);
  /* What the pages of learning show: both worlds as one — the others, and an author's look at the learners, the base by itself. */
  const both = joined.lib != null && TOGETHER.has(tab) && !(tab === 'postepy' && writes && tail[0] !== 'ja') ? joined.lib : null;
  const shown = both ?? lib;
  const learning = both === null ? learnersOf(learner)?.own ?? learner : learner;
  const shownCtx = useMemo<CogitaCtx>(() => (both === null ? { ...withLearner, learner: learning } : { ...withLearner, lib: both, writes: false }), [withLearner, both, learning]);
  const go = (...to: string[]) => {
    const was = window.location.hash;
    window.location.hash = href(...to);
    /* 2026-12-23 (C.5 Back) — the new entry notes the address it came from: a place opened here leaves the way it came (`leaveTo`). */
    if (window.location.hash !== was) window.history.replaceState({ ...(window.history.state as object | null), cgFrom: was }, '');
  };
  /* Karten nur, wo gelernt wird: die Wiedza rechnet keine. */
  /* 2026-11-03 (F) — beim Nachzählen bleiben die alten Karten stehen (nichts fällt kurz auf „Liczenie kart…" zurück). */
  /* 2026-12-19 — `cardsTry`: „Spróbuj ponownie" of the world's loading layer when the questions could not be made. */
  const [cardsTry, setCardsTry] = useState(0);
  const [made] = useAsyncKeep(() => (part === 'learn' && joined.lib !== undefined ? shown.cards('learn').then((r) => ({ of: shown, cards: r.cards })) : Promise.resolve(null)), [shown, shown.revision, part, cardsTry]);
  /* Never the cards of the one world with the towers of the other. */
  const cards = made == null ? made : made.of === shown ? made.cards : undefined;
  /* 2026-12-26 — what was answered while this loaded, and the questions for the next time (`early/earlyKeep.ts`). */
  useEarlyKeep({ libraryId: lib.libraryId, lib: shown, learner: learning, cards: cards ?? null, holder });
  /* The world screen's program, again after a failed download (`WorldChunkBoundary`). */
  const [worldTry, setWorldTry] = useState(0);
  const WorldScreen = useMemo(() => (worldTry === 0 ? WorldScreenLazy : lazy(() => import('./worldmap/WorldScreen').then((m) => ({ default: m.WorldScreen })))), [worldTry]);
  /* 2026-11-15 — das Wissen eines Werks: die Wiedza drängt kein Lernen auf; die Nauka bleibt möglich, sagt aber, wozu die Baza ist. */
  const ofWork = isWorkBase(lib.settings());

  return (
    <CogitaProvider value={withLearner}>
    {/* 2026-11-24 (Tryb prowadzony) — wer hier als Schüler einer Klasse lernt: führt die Lehrerin, liegt ihre Ansicht darüber. */}
    {typeof classArea === 'string' && <FollowGate libraryId={lib.libraryId} who={who} />}
    <div className="cg" data-cogita-part={part} data-cogita-page={tab}>
      <BaseMenu now={menu} ofWork={ofWork} go={go} />
      {/* 2026-12-26 (4a) — an addition says whose it is, a home what is laid over it for this reader; anybody else sees nothing here. */}
      <HomeLine side={side === 'write' ? 'knowledge' : 'learn'} joined={joined} />
      {ofWork && <p className="wk-note" data-work-base="">{side === 'write' ? t('workCogita.banner.knowledge') : t('workCogita.banner.learn')}</p>}
      {tab === '' && <Loading />}
      <CogitaProvider value={shownCtx}>
      {entry?.id === 'setup' && <SetUpHead trail={at} />}
      {/* -- Wiedza -- */}
      {tab === 'wpisy' && <EntitiesTab trail={tail} go={go} />}
      {tab === 'dodaj' && <AddTab trail={tail} go={go} />}
      {tab === 'schematy' && <SchemaHub trail={tail} go={go} />}
      {tab === 'do-zrobienia' && <Pending onOpen={(id) => go('wpisy', id)} />}
      {tab === 'propozycje' && <Contributions />}
      {tab === 'wejscia' && <AnchorsTab key={tail[0] ?? ''} chosen={tail[0]} />}
      {tab === 'zaproponuj' && <Propose />}
      {tab === 'json' && <CogitaJson />}
      {tab === 'tablice' && <Suspense fallback={<Loading />}><BoardsPage trail={tail} /></Suspense>}
      {tab === 'stare' && <OldEntries store={lib.store} known={known} writes={writes} labelOf={oldInBaseLabel}
        where={t('cogitaViews.home.oldWhere')} />}
      {/* -- Nauka -- */}
      {/* 2026-12-26 (COGITA-ORDER D4) — a world: the regions that fade, and a round there; a base of facts, and a plan by its address: as before. */}
      {tab === 'nauka' && (menu.facts.world && tail[0] === undefined
        ? <Suspense fallback={<Loading />}><ReviewsPage learner={learning} cards={cards ?? null} go={go} /></Suspense>
        : <LearnTab trail={tail} learner={learning} cards={cards ?? null} go={go} />)}
      {/* 2026-11-26 — die Weltkarte als eigene Seite: die Klassen, „Na żywo" (alle laufenden Stunden), das Führen. */}
      {/* 2026-12-19 — while its program loads (and if it fails): the world's loading layer, already with the world and the progress. */}
      {tab === 'swiat' && (
        <WorldChunkBoundary onRetry={() => setWorldTry((n) => n + 1)} fallback={(retry) => <HubWorldLoading code="failed" cards={cards} learner={learning} retry={{ map: retry, world: () => setCardsTry((n) => n + 1) }} />}>
          <Suspense fallback={<HubWorldLoading code="busy" cards={cards} learner={learning} retry={{ world: () => setCardsTry((n) => n + 1) }} />}>
            <WorldScreen trail={tail} learner={learning} cards={cards ?? null} cardsFailed={cards === null} retryCards={() => setCardsTry((n) => n + 1)} />
          </Suspense>
        </WorldChunkBoundary>
      )}
      {/* 2026-12-26 — `swiaty[/<grupa>]`: its group of worlds. */}
      {tab === 'swiaty' && <Suspense fallback={<Loading />}><WorldsPage trail={tail} learner={learning} /></Suspense>}
      {/* 2026-12-26 — `lekcje[/<opowieść>[/<przygotowana>]]` (Lessons, teacher mode): prepare a lesson, start it, go on (`lesson/prepare/`). */}
      {tab === 'lekcje' && <Suspense fallback={<Loading />}><LessonsPage trail={tail} /></Suspense>}
      {/* 2026-10-27 — die Reihenfolge des Lernens: Ebenen von den Grundlagen her, was sitzt und was wartet. */}
      {tab === 'sciezka' && <LearningPath learner={learning} cards={cards ?? null} go={go} />}
      {/* 2026-11-26 — Grafiken, die mehrere Folien zeigen (mit Übergang, `slideGraphics.ts`). */}
      {tab === 'grafiki' && <Suspense fallback={<Loading />}><GraphicsTab chosen={tail[0] ?? null} go={go} /></Suspense>}
      {tab === 'karty' && <TemplateEditor chosenId={tail[0] ?? null} onChoose={(id) => go('karty', ...(id === null ? [] : [id]))} />}
      {tab === 'powtorki' && <RevisionEditor chosenId={tail[0] ?? null} onChoose={(id) => go('powtorki', ...(id === null ? [] : [id]))} onRun={(id) => go('nauka', id)} />}
      {tab === 'przebiegi' && <FlowsTab trail={tail} learner={learning} cards={cards ?? null} go={go} />}
      {tab === 'klasy' && <Suspense fallback={<Loading />}><ClassesTab trail={tail} slots={consoleSlots} /></Suspense>}
      {tab === 'przeglad' && <Suspense fallback={<Loading />}><Explore /></Suspense>}
      {/* 2026-12-02 — Zawody: das Pult und (…/ekran) die Leinwand, die entscheidet. */}
      {tab === 'zawody' && <Suspense fallback={<Loading />}><ContestTab trail={tail} cards={cards ?? null} go={(...rest) => go('zawody', ...rest)} /></Suspense>}
      {/* 2026-12-11 (Schichten) — Odcinki (Erzählschicht), Arkusze (Druck und Lauf), Zajęcia (die Leinwand der Stunde). */}
      {tab === 'odcinki' && <Suspense fallback={<Loading />}><EpisodeTab trail={tail} learner={learning} go={(...rest) => go('odcinki', ...rest)} /></Suspense>}
      {tab === 'arkusze' && <Suspense fallback={<Loading />}><WorksheetTab trail={tail} learner={learning} go={(...rest) => go('arkusze', ...rest)} /></Suspense>}
      {tab === 'zajecia' && <Suspense fallback={<Loading />}><ClassSessionTab trail={tail} learner={learning} go={(...rest) => go('zajecia', ...rest)} /></Suspense>}
      {tab === 'sesje' && <SessionsTab trail={tail} go={(...rest) => go('sesje', ...rest)} />}
      {/* 2026-12-03 — Postępy neu geordnet: Uczący się | Moje postępy, Abschnitte statt zehn Klappen (`Progress.tsx`). */}
      {tab === 'postepy' && <ProgressTab learner={learning} cards={cards ?? null} trail={tail} go={(...rest) => go('postepy', ...rest)} />}
      {tab === 'mapa' && (cards === undefined ? <Loading label={t('cogitaViews.home.countingCards')} /> : <ExploreMap learner={learning} cards={cards ?? []} />)}
      {/* 2026-11-02 — Nagrody: die eigene Tafel; für Autoren die Zasady nagród (`RewardsEditor.tsx`). */}
      {tab === 'nagrody' && <RewardsTab learner={learning} trail={tail} go={go} />}
      {/* -- in beiden -- */}
      {tab === 'ustawienia' && (CUT_ON && tail[0] === CUT_WORD ? <Suspense fallback={<Loading />}><CutWorld /></Suspense> : <SetUpPage facts={menu.facts} />)}
      </CogitaProvider>
    </div>
    </CogitaProvider>
  );
}

/*
  2026-12-23 (WORKBENCH-ORDER.md C.5, C.7) — A PLACE OPENED FROM A TAB: on the stage at once; out of it the way it came (`leaveTo.ts`).
*/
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
          {/* A base without questions is there to be read: the entries stand one press away. */}
          {cards !== null && cards.length === 0 && <a className={writes ? 'wk-btn wk-btn-line' : 'wk-btn'} href={href('wpisy')} data-read-entries="">{t('cogitaViews.home.readEntries')}</a>}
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
  if (waiting && sources?.loading === true) return <Loading label={t('cogitaViews.home.openingBase')} />;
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
  const teaching = useTeachChoice(lib.libraryId) === 'lead';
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
    if (content === null) return <Loading label={t('cogitaViews.home.preparing')} />;
    /* 2026-11-04 — je Ablauf ein eigener Spieler: von einer Erzählung direkt zur nächsten bleibt nichts vom Stand der vorigen. */
    /* 2026-12-23 (C.7) — played from a tab, the flow is a place of the same stage at once (a path); ‹ leads back to the tab. */
    return (
      <TabPlace key={flow.id} title={flow.name.trim() === '' ? t('cogitaViews.home.flowDefault') : flow.name} what="flow" kind="path" back={href(writes ? 'przebiegi' : 'nauka')}>
        <FlowPlayer flow={flow} content={content} learner={learner} onClose={() => leaveTo(href(writes ? 'przebiegi' : 'nauka'))} backLabel={writes ? t('cogitaMenu.menu.flows') : t('cogitaMenu.menu.reviews')} jumpTo={jump} />
      </TabPlace>
    );
  }
  if (!writes) {
    /* 2026-12-26 (D6) — by the rule of the stories: a lesson's flow stands here in teacher mode, with its sign. */
    const listed = flowsFor(lib, teaching);
    return (
      <div className="cg-grid" data-flows={listed.length}>
        {listed.map((e) => <div key={e.id} className="cg-card"><strong><TexText text={String(e.data.name ?? t('cogitaViews.home.flowDefault'))} /></strong>{flowUse(lib, e.id) === 'lesson' && <TeacherSign />}<button type="button" className="wk-btn" onClick={() => { const ep = episodeBindingsOf(lib).byFlow.get(e.id)?.[0]; if (ep !== undefined) go('odcinki', ep); else go('przebiegi', e.id, 'graj'); }}>{t('cogitaViews.home.start')}</button></div>)}
        {listed.length === 0 && <p className="wk-empty">{t('cogitaViews.home.noFlows')}</p>}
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
