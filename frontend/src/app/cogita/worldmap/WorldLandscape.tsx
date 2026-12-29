/**
 * 2026-11-09 — DIE WELTKARTE ALS GESTALT EINES WIDOKU (Entscheidung 2: `landscape.style: "world"` in der Hülle des Krajobraz;
 * das Sechseck bleibt die Vorgabe). Hier kommt alles zusammen: das Modell aus der Baza (`wmInput` → `readWorld` → `linesOf`),
 * der Stand des Lernenden (`stateOf`, Stufen aus seinen Durchgängen), die Gestalt (im Worker, gemerkt; Schreibende legen die
 * Lage ab), die Farben (Thema der Säulen, eigene Palette der Linien) und der Zeichner. Daneben die Felder (`WorldPanels.tsx`:
 * Ort, Abschnitt, Umsteigeort, Haus, Navigation) — und was sie auslösen, läuft hier an Stelle der Karte: eine Erzählung am
 * Anfang eines Abschnitts (an einer Wahl gleich im gewählten Zweig), Karten direkt lernen oder wiederholen, ein Durchgang.
 * Die Navigation („Prowadź mnie tutaj") lebt nur in dieser Sitzung (`wmNav.ts`).
 */

import { lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { tFor, useT } from '../../core/i18n';
import { useMe, useWho } from '../../core/me';
import { usePerson } from '../../pages/pagePerson';
import { step } from '../../core/steps';
import { useDark } from '../../core/theme';
import type { Card } from '../cardBasics';
import { readFlow, resolveFlow, type Flow } from '../flow';
import { cardOfQuestion, flowQuestionsKnown, learnerFlows, storyStage } from '../flowFacts';
import { contentOfLibrary, FlowPlayer } from '../FlowPlayer';
import { cardKnowness, impliedVerdict, itemKnowness } from '../knowing';
import { KNOWN } from '../knowness';
import { baseLang, words } from '../lang';
import { BUILT } from '../menu';
import { holderKey, positionFor, renamer, type Learner } from '../learn';
import type { Facts } from '../logic';
import { keepShown, pointsSince, readShown, shortId, shownKey, type ShownState } from '../landscapeShown';
import { landscapeWords } from '../landscapeWords';
import { keepMapMeasures } from '../mapMeasures';
import { motionWords } from '../motionWords';
import { readPlan } from '../revision';
import { RevisionRun, type RunSource } from '../RevisionRun';
import { awardsOf, cleanDays, freshAwards, rewardsFor, type RewardRules } from '../rewards';
import { RewardBoard, useRewards } from '../RewardViews';
import { fillCards, gapTopics, selfCheckCards } from '../selfCheck';
import { selfCheckWords } from '../selfCheckWords';
import { stackFor } from '../spacing';
import { learnerGauge } from '../storyLock';
import { useCtx } from '../ui';
import type { ViewDoc } from '../views';
import { useWorlds, WorldsSection } from '../WorldLinks';
import { baseWorldViewOf } from '../classes/subWorld';
import { CopyAddress } from '../pointsHere/CopyAddress';
import { InOrbis } from '../pointsHere/InOrbis';
import { QuestionsHere } from '../pointsHere/QuestionsHere';
import { BoardsHere } from '../pointsHere/BoardsHere';
import { TextsHere } from '../pointsHere/TextsHere';
import { fullAddress, towerHash } from '../pointsHere/towerAddress';
import { FlagIcon } from '../WorldMap';
import { holdStore } from '../worldPlay';
import { crossRefsIn } from '../worlds';
import { stands } from '../worlds/leadOn';
import { PillarSlider, FullConquerSheet } from './WorldLevels';
import { ReadingList } from '../ReadingList';
import { missedUnits, type ReadAnswer } from '../toReadList';
import { PLAY_AFTER_MS } from './WorldFlight';
import { BURST_MS, burstsWanted, Fireworks, type Burst } from './Firework';
import { RunArena } from './play/RunArena';
import { flawlessBefore, guardianTone } from './model/challenge';
import { arrowGone, arrowWanted, keepArrowGone, leftSomething } from './regions/tourArrow';
import { tourSeen } from './regions/tourSeen';
import { useRunFit } from './wmRunFit';
import { NavPanel, stepName, stepText, type PanelActions, type PanelCtx, homeRepeatPool, keptRepeatAt } from './WorldPanels';
import type { PlayEvent } from './WorldPillars';
import { unitMap } from '../variants';
import { NextView, PartIcon, StepSheet, type WayLeg } from './WorldWay';
import { lineColours } from './wmColors';
import { outerStep } from './wmLines';
import type { FinishSnap } from './wmFinish';
import { defenceOrder, pathEnd, samePlace, sceneOf, type DefenceStop, type ScenePlace } from './play/storyWalk';
import { directAfter, followPlan, keepNav, keepQuiet, keepRefreshed, keptNav, keptQuiet, keptRefreshed, refreshedNow, REVIEW_QUIET, stepKey, withoutSkipped, type NavSession, type Timetable } from './wmNav';
import { routeFocus } from './wmFocus';
import { plan as planRoute, type PlanStep } from './wmPlan';
import { effectiveWorldFor, reportDueFor } from './wmReview';
import { levelsByPlace, rulesInForce, type LevelRule } from './wmRuns';
import { reviewable, stateOf, type LearnerInput } from './wmState';
import { useServerRuns } from './useServerRuns';
import { HOME } from './wmTypes';
import { navOfWay, readWays, stepThing, towerAt, wayDiffers, wayOfNav, waysFlow, waysValue, wayUpTo, withWay, type SavedWay } from './wmWays';
import { useWays } from './useWays';
import { diffPlaces, dueCount, keepMode, keptMode, litPlaces, packPlace, shownOfPlace, worldDue, WORLD_MODES, type WorldMode, type WorldPlayback } from './wmViews';
import { MapMenu } from './MapMenu';
import { useLoadedParts } from './useLoadedParts';
import { MapView, type ArenaEndHandler, type MapChosen, type MapViewHandle, type MapWayPick, type PlayHost } from './regions/MapView';
import { useWorldModel } from './play/useWorldModel';
import { useProgress } from '../useProgress';
import { groupCards } from './play/playModel';
import { classOnlyCards, gaveOf, PLACED_PREFIX, rulesOf } from './model';
import type { LayerItem } from './regions/rgView';
import { useMapData } from './regions/useMapData';
import { EPISODE_POSITION, type Links } from '../layers/layers';
import { askParts, scopeOf } from '../worldScope';
import { useClassSelect } from './ClassSelect';
import { MapFullLeave, MapStartsFull, MapStays, useFullWorld, useShownWorld } from './mapCore';
import { composeModes } from './mapMode';
import { useAuthorMode } from './modes/authorMode';
import { classSelectMode } from './modes/classSelectMode';
import { contestPickMode } from './modes/contestPickMode';
import { useContestPick } from '../contest/ContestSetup';
import { useFollowHostMode } from './modes/followHostMode';
import { useLeadAreas, useTeachChoice } from '../lesson/MapClassTools';
import { useFollowLive } from '../follow/followHost';
import type { PlayMode } from '../modes';
import { useFollowing, useFollowViewMode } from './modes/followViewMode';
import { useFollowView } from '../follow/followView';
import { learnerButtons, learnerMode } from './modes/learnerMode';
import { useTeacherMode } from './modes/teacherMode';
import { useTowerPicture } from '../worlds/useWorlds';
import { OuterNeeds } from './OuterNeeds';
import { useEarlyHeld } from '../early/earlyStage';
import { entriesOf, learnerFactsOf, phaseTitle, useOffline, whoseOf, WorldLoading } from './WorldLoading';
import { allDone, FADE_MS, phasesOf, sessionOf, type LoadFacts } from './worldLoad';
import { setGraphicsChoice, useGraphicsChoice } from './wmGraphics';
import { homeRepeatBelow } from './WorldPanels';
import { motionLevel, useMotion } from '../../ui/motion';
import { InFullFrame } from '../../ui/stage/inStage';
import type { PlaceHost, PlaceKind } from '../../ui/stage/placeTypes';
import { backOf, MAP_WORD, STEP_MS, worldTrail, WORLD_WORDS, type WorldFocus, type WorldThing } from '../../ui/stage/stageModel';
import { labApproach } from '../../ui/stage/stageSettings';
import { afterStageBack, leaveEntry, toggleBrowserFull } from '../../ui/stage/stageStore';
import { PlaceHostScope, stageDetour, stageEnter, StageDock, useBoxSize, useRegisterPlaces, useStagePlace, useStageTrail, type PlaceOpener } from '../../ui/stage/usePlace';
import { CalcDockSlot } from '../calc/calcHost';
import { episodeFlowOf, episodesOf, walkModelOf } from '../episode/episodeLib';
import { needsTeacher, storyUse } from '../story/storyMode';
import { WithTeacherOnly } from '../story/WithTeacher';
import { goalOf, GOAL_POSITION, keepGoal } from '../learnNext/goal';
import { doneGo, takeGo } from '../learnNext/worldGo';
import { labTasksIn } from './labTasks';
import { lastPausedPath, pathPausedAt } from './pausedPath';
import { readClassSession, readWorksheet } from '../layers/layers';
import { labLevelFrom } from '../workspace/taskLevels';
import { finishedTasks, isWorkshop, labStagesFor } from './model/labStage';
import { loadDone } from './wmTelemetry';
import './worldmap.css';

/* 2026-12-22 (STAGE) — the places the world opens on the stage that the map does not need until they are entered. */
const WorksheetRun = lazy(() => import('../worksheet/WorksheetRun').then((m) => ({ default: m.WorksheetRun })));
const EpisodePlayer = lazy(() => import('../episode/EpisodePlayer').then((m) => ({ default: m.EpisodePlayer })));
const Presenter = lazy(() => import('../classSession/Presenter').then((m) => ({ default: m.Presenter })));

/* Wie im Krajobraz: was der Zähler der Punkte über der Karte nicht zeigt (gross / klein). */
const POINTS_HIDDEN: ReadonlySet<string> = new Set(['streak', 'goal', 'feed']);
const POINTS_HIDDEN_SMALL: ReadonlySet<string> = new Set(['streak', 'goal', 'feed', 'level', 'badges']);
/* „Pokaż zmiany" bleibt so lange nach der Rückkehr. */
const REPLAY_MS = 20_000;
/** 2026-12-26 — on the way by itself: how long what was done is shown (a tower also comes over on the map), and where it goes. */
const LEG_WON = 1700;
const LEG_WON_TOWER = 2800;
const LEG_GO = 1800;
/* In a defence the colour comes back at the tower just left for DEFENCE_PAUSE_MS after the map's playback has begun. (2026-12-24: between
   two scenes of a story the map is no longer shown — the story goes on at once.) */
const DEFENCE_PAUSE_MS = 900;
/** A tap that ended a change is not also a click on what then stands under the finger (ms it is held back). */
const SKIP_CLICK_MS = 600;

/** Was an Stelle der Karte läuft: eine Erzählung, Karten (lernen, wiederholen) oder ein Durchgang. */
type Running =
  | { readonly kind: 'story'; readonly key: string; readonly flow: Flow; readonly jump: { readonly step: string; readonly at: number; readonly exit?: string } | null; readonly fresh?: boolean }
  | { readonly kind: 'cards'; readonly key: string; readonly source: RunSource }
  | { readonly kind: 'run'; readonly key: string; readonly place: string }
  /* 2026-12-22 (STAGE, W3/W6/W7) — places of the world entered from the map: a laboratory (its bench), a story, a lesson. */
  | { readonly kind: 'lab'; readonly key: string; readonly id: string }
  | { readonly kind: 'episode'; readonly key: string; readonly id: string }
  | { readonly kind: 'lesson'; readonly key: string; readonly id: string };

/** 2026-12-23 (STORY, W8) — „Obrona": a review tower by tower (`play/storyWalk.defenceOrder`). */
interface Defence { readonly id: number; readonly title: string; readonly stops: readonly DefenceStop[]; readonly at: number }

/** 2026-12-22 (STAGE) — which kind of place a run is on the stage (the stage's words and its change). */
const placeOfRun = (r: Running): PlaceKind => {
  if (r.kind === 'lab') return 'lab';
  if (r.kind === 'episode') return 'story';
  if (r.kind === 'lesson') return 'lesson';
  if (r.kind === 'run') return 'tower';
  if (r.kind === 'story') return r.key.startsWith('follow:') ? 'lesson' : 'path';
  return r.key.startsWith('review:') ? 'review' : r.key.startsWith('check:') ? 'question' : 'tower';
};

/* 2026-11-12 (Prompt 25) — dazu ein Wegweiser (mehrere Fragen an einer Stelle) und ein Weg zu einer Frage. */
/** Die Karte meldet, was gewählt ist (`MapChosen`): ein Turm, ein Weg, ein Gebiet, ein Ding der Schichten, ein Weg zu einer Frage. */
const NO_SLICE: readonly string[] = [];

export interface WorldLandscapeProps {
  readonly view: ViewDoc;
  readonly cards: readonly Card[];
  readonly learner: Learner | null;
  readonly onOpen?: (id: string) => void;
  readonly compact?: boolean;
  readonly viewKey: string;
  readonly more?: ReactNode;
  /** Die Regeln der Nagrody, wo die Läufe hier Punkte zeigen (wie im Krajobraz): der Zähler und die Punkte beim Abspielen. */
  readonly rewards?: RewardRules | null;
  /** 2026-11-25 — die Karte öffnet sich im Wahl-Modus für diese Klasse („Świat klasy", `classes/SubWorldEditor.tsx`). */
  readonly selectFor?: { readonly areaId: string; readonly name: string } | null;
  /**
   * 2026-11-25 (Eigentümer: „die ganze Karte als Überblick — Turm oder Pfad wählen, dann alle Folien und Fragen dazu") — DIE KARTE
   * ALS VERZEICHNIS (`explore/Explore.tsx`): ein gewählter Turm, Abschnitt (sein Pfad) oder Weg geht hinaus. Sie führt nie die Klasse.
   */
  readonly onPick?: ((pick: MapPick) => void) | null;
  /**
   * 2026-11-26 (Eigentümer: „die Weltkarte als eigene Ansicht — dort alles mit den Klassen") — NUR DIE WELTKARTE DER NAUKA
   * (`WorldScreen.tsx`) führt die Klasse: die Leiste „Na żywo", „Prowadź klasę na żywo", „Prowadzę / Uczę się", „Prowadź tutaj",
   * „Zadaj". Überall sonst (Seiten, die Klassenseite, das Verzeichnis) ist sie eine Karte zum Lernen — so laufen nie zwei Stunden
   * von zwei Stellen aus.
   */
  readonly hosting?: boolean;
  /** 2026-12-19 — the loading session this map belongs to (the world screen's levels share one: `worldScreenLoadId`); default per view. */
  readonly loadId?: string;
  /**
   * 2026-12-22 (STAGE, W16) — a thing of the world written in the address (`…/swiat/<view>/wieza/<id>`): the map opens there, a place
   * (a laboratory, a story, a lesson) is entered at once — opened by its address, full screen at once; ‹ leads to where it lies.
   */
  readonly focus?: WorldFocus | null;
}

export type MapPick = { readonly kind: 'tower'; readonly id: string } | { readonly kind: 'path'; readonly flow: string };

/** 2026-12-22 (STAGE, W18) — below this size of its container a map in a page module is a calm picture with Enter. */
const MODULE_MIN_W = 300;
const MODULE_MIN_H = 260;

/** 2026-11-12 (Einstufung) — so viele nie gefragte Karten gutgeschriebener Türme kommen höchstens in eine Wiederholung. */

/** 2026-12-19 — how long the loading layer waits for the 3D map's first frame once the 2D map is painted (then the 2D map is used). */
const GPU_WAIT_MS = 12_000;

/** Wie oft „jetzt" neu gilt, solange die Karte offen ist. */
const CLOCK_MS = 10 * 60 * 1000;

export function WorldLandscape({ view, cards, learner, onOpen, compact = false, viewKey, more, rewards = null, selectFor = null, onPick = null, hosting = false, loadId, focus = null }: WorldLandscapeProps) {
  const { lib, writes, name: baseName, me, href, learnerStatus, learnerLoading } = useCtx();
  /* 2026-11-24 (Tryb prowadzony) — auf einer Seite ohne Person im Zusammenhang (die Klassenseite der Lehrerin): das eigene Konto. */
  const ownMe = useMe(useWho());
  /* 2026-11-25 — als Schüler über dessen eigenen Link (auch im Browser der Lehrerin): nie führen — sonst schickte diese Seite ihre Kamera an die Klasse. */
  const asSeat = usePerson()?.chosen?.kind === 'seat';
  const leadMe = asSeat || onPick !== null || !hosting ? null : me ?? ownMe ?? null;
  /*
    2026-11-24 (Tryb prowadzony) — GEFÜHRT (die Karte der Schüler und der Leinwand, `follow/FollowScreen.tsx`): Kamera, Gewähltes,
    Modus und Tag-Ausschnitt kommen von der Lehrerin; nichts lässt sich bedienen. FÜHREND (die Lehrerin, `follow/followHost.ts`): die
    Karte meldet ihren Stand, ein gespielter Weg seine Schritte.
  */
  const following = useFollowing();
  const lang = baseLang(lib);
  const t = tFor(lang);
  const dark = useDark();

  /* 2026-12-19 — the build of the map is timed (the first render does it all, synchronously): the loading layer's „Budowanie mapy". */
  const firstBuild = useRef<number | null>(null);
  const buildT0 = performance.now();
  /* -- Das Modell (einmal je Stand der Baza; der Kern der Karte, `mapCore.ts`) ------------------------------------------ */
  const fullModel = useFullWorld(lib, view, cards);
  const { input: fullInput, world: fullWorld } = fullModel;
  /*
    2026-11-24 (Eigentümer) — DIE LEHRERIN WÄHLT AUF DER KARTE, WAS DIE KLASSE SIEHT (`ClassSelect.tsx`): solange sie wählt, zeigt die
    Karte die ganze Welt (das Ausgeblendete grau). Sonst gilt die Teilwelt des Widoku — mit Türmen, Erzählungen, Abschnitten.
  */
  const sel = useClassSelect({ lib, me, writes, input: fullInput, world: fullWorld, viewKey, t, selectFor });
  const onlyNow = sel.active ? null : view.landscape?.only ?? null;
  /* Die Teilwelt (`landscape.only`, etwa die einer Klasse): Türme ausserhalb fehlen im Modell (`useShownWorld`). */
  /*
    2026-11-26 (Eigentümer: „die Türme sind gemeinsam; Pfade fürs Selbstlernen und Pfade, die nur sichtbar sind, wenn ich unterrichte —
    zwei ganz verschiedene Modi") — WELCHE PFADE DIE KARTE ZEIGT: unterrichtet man (auf der Weltkarte der Nauka „Prowadzę", oder man
    führt die Klasse gerade) oder folgt man der Lehrerin, die des Unterrichts ("use": "lesson" und die für beide); sonst die des
    Selbstlernens. Die Türme bleiben dieselben, an denselben Orten.
  */
  const teachChoice = useTeachChoice(lib.libraryId);
  const leadAreas = useLeadAreas(lib, hosting ? leadMe : null);
  const canTeach = hosting && leadMe !== null && (leadAreas?.length ?? 0) > 0;
  const { live: liveNow } = useFollowLive();
  const leadingNow = hosting && leadMe !== null && !following && liveNow !== null && !liveNow.displaced && liveNow.libraryId.toLowerCase() === lib.libraryId.toLowerCase();
  const pathMode: PlayMode = following || leadingNow || (canTeach && teachChoice === 'lead') ? 'lesson' : 'self';
  /* 2026-12-10 — eine Welt in Teilen (`worldScope.ts`): nur die Türme der geladenen Teile im Modell; die vorausgesetzten anderer Teile grau daneben. */
  const partScope = scopeOf(lib);
  const { input, world, lines } = useShownWorld(fullModel, onlyNow, pathMode, partScope?.inside ?? null);
  const flowById = useMemo(() => new Map(input.flows.map((f) => [f.id, f] as const)), [input]);
  /* 2026-12-02 — Zawody aus dem Menü: Einstellungen, dann Türme auf DIESER Karte wählen (nicht im Verzeichnis, nicht gefolgt). */
  const contest = useContestPick({ lib, me: me ?? ownMe ?? null, world, cards, viewKey, enabled: hosting && onPick === null && !following && !asSeat, t, onMade: (id) => { window.location.hash = href('zawody', id); } });

  /* -- Der Lernende ---------------------------------------------------------------------------------------------------- */
  /* Was gerade läuft (eine Erzählung, Karten, ein Durchgang), und was im Vollbild zu sehen ist. */
  const [running, setRunning] = useState<Running | null>(null);
  const [attacking, setAttacking] = useState(false);
  /*
    2026-12-22 (WORKBENCH-ORDER.md C.2–C.5, W1/W12, STAGE) — THE MAP'S FULL SCREEN IS A PLACE OF THE ONE STAGE (`ui/stage/`): no own fixed
    layer, no own Esc, no own ×. The map stays mounted all the time: its node only moves between its place on the page and the stage
    (`mapNode` below); a run, a laboratory, a story are places above it, and the map under them waits where it was.
    2026-12-25 (owner) — started by the tap on a page module's start card (`MapStartsFull` 'now', `WorldStart.tsx`): on the stage from the
    first render, so the module never shows the map running (an empty world stays in its place and says so).
  */
  const startsWhen = useContext(MapStartsFull);
  const startsNow = startsWhen === 'now' && !following && onPick === null && world.places.size > 0;
  const [inStage, setInStage] = useState(startsNow);
  /* What runs as a detour above the run (C.5.7): the run under it stays as it was (the bench, the tool in the hand). */
  const [detour, setDetour] = useState<Running | null>(null);
  /* Im Vollbild ist jeder Teil ganz zu sehen; unten wechselt man: Karte, Trasa, Punkte, Folie/Fragen (2026-11-10, Eigentümer). */
  const [fullTab, setFullTab] = useState<FullTab>('map');
  /*
    Jede Änderung seines Stands (eine Antwort, ein Durchgang, eine eigene Einstellung, ein anderer Tab) zeichnet neu.
    2026-12-20 — DIE VERDECKTE KARTE STEHT STILL: während Fragen, eine Erzählung oder ein Angriff sie verdecken, behält sie den Stand,
    den sie zuletzt zeigte (vorher rechnete jede Antwort die ganze Welt neu, bevor „richtig" zu sehen war). Ist der Teil zu Ende, gilt
    im selben Bild der neue.
  */
  const covered = attacking || running !== null;
  const progress = useProgress(learner, covered);
  const gauge = useMemo(() => (learner === null ? null : step('gauge', () => learnerGauge(lib, cards, learner))), [lib, lib.revision, cards, learner, progress]); // eslint-disable-line react-hooks/exhaustive-deps
  /* PR A — bis der Dienst Durchgänge speichert, gelten 0 Stufen (`wmFeatures.ts`); kommt seine Antwort, zeichnet es neu. */
  useServerRuns();
  const eff = effectiveWorldFor(lib, learner);
  const rulesKey = JSON.stringify(eff.rules);
  const rules = useMemo((): readonly LevelRule[] => eff.rules, [rulesKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-26 — as they count (`rulesInForce`): what the panels and sheets say in words. */
  const rulesSaid = useMemo(() => rulesInForce({ levels: eff.levels, rules, openAt: eff.openAt }), [eff.levels, rules, eff.openAt]);
  const [pillarLive, setPillarLive] = useState<number | null>(null);
  const pillarWidth = pillarLive ?? eff.pillarWidth;
  const [heightScale, setHeightScale] = useState(1);
  /* 2026-12-27 — also fully won: a round in the arena without a mistake (`flawlessBefore`: rounds from before it was stored as a run). */
  const levels = useMemo(() => {
    const out = levelsByPlace(progress?.runs.values() ?? [], rules, eff.levels);
    if (progress === null || progress === undefined) return out;
    for (const id of flawlessBefore(gaveOf(progress.values), progress.answers.values(), (t) => world.places.get(t)?.cards)) out.set(id, { level: 0, reachedAt: [], ...out.get(id), perfect: true });
    return out;
  }, [progress, eff.levels, rules, world]);
  const flowFacts = useMemo(() => learnerFlows(lib, progress?.positions), [lib, lib.revision, progress]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardOfQ = useMemo(() => cardOfQuestion(cards), [cards]);
  /* Step 3 · 10 — „jetzt" bewegt sich: wenn der Tab wieder sichtbar wird und alle CLOCK_MS (Karten werden mit der Zeit fällig). */
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') setClock(Date.now()); };
    document.addEventListener('visibilitychange', tick);
    const id = window.setInterval(tick, CLOCK_MS);
    return () => { document.removeEventListener('visibilitychange', tick); window.clearInterval(id); };
  }, []);
  const rgData = useMapData({ lib, world, lines, cards, teaching: pathMode === 'lesson' });
  /* The world model (B3): the one source of what is conquered, fading and ready, and of every rank — the map and the situations read it. */
  const classOnly = useMemo(() => classOnlyCards(world), [world]);
  const isClassOnly = useCallback((card: string) => classOnly.has(card), [classOnly]);
  const sessionIds = useMemo(() => new Set(lib.docs('classsession').map((d) => d.id)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const isVote = useCallback((via: string) => sessionIds.has(via), [sessionIds]);
  const byRef = useCallback((r: string) => lib.byImportRef(r.startsWith('@') ? r.slice(1) : r, 'entity')?.id ?? null, [lib]);
  const modelRules = useMemo(() => rulesOf({ levels: eff.levels, rules, knownShare: eff.knownShare }), [eff.levels, rules, eff.knownShare]);
  /*
    2026-12-22 (RUIN ↔ STAGE seam, L6) — THE LABORATORIES' STAGES: how far each building stands, from the learner's tasks
    (`model/labStage.ts`); MapView passes them to the 3D map. What rose is kept with the learner (never falls back).
  */
  /* 2026-12-23 (WORKSHEET's seam) — a worksheet that uses a kit of the world has its tasks only once written out with the world's kits. */
  const labsIn = useMemo(() => labTasksIn(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const labStages = useMemo(() => (learner === null || labsIn.length === 0 ? null : labStagesFor({ labs: labsIn, position: (k) => progress?.positions.get(k), values: progress?.values })), [labsIn, progress, learner]);
  const labWrite = labStages === null ? '' : JSON.stringify(labStages.write);
  /* 2026-12-26 — a finished laboratory's level, the one of its weakest task: on its box on the map */
  const labLevels = useMemo(() => (learner === null ? null : new Map(labsIn.flatMap((l): [string, number][] => {
    const at = progress?.positions.get(`worksheet:${l.id}`);
    const level = labLevelFrom(at, l.own, finishedTasks(at));
    return level === 0 ? [] : [[l.id, level]];
  }))), [labsIn, progress, learner]);
  /*
    2026-12-23 (L10, WB-0-11) — WHAT WAS COUNTED STAYS COUNTED: the rank Meister still asks that the laboratories of the region are finished.
    Each laboratory goes to the model with the towers it needs and its stage (the progress above is held while the map is covered, so this
    list is too); `labRegionStates` reads a region like the fortress did: open while any of its labs is below stage 10.
  */
  const labsForModel = useMemo(() => (rgData === null || labStages === null ? undefined
    : rgData.layers.labs.map((l) => ({ id: l.id, needs: l.needs, stage: labStages.stages.get(l.id) ?? 0 }))), [rgData, labStages]);
  const model = useWorldModel({ world, lines, cards, map: rgData?.map ?? null, settings: lib.settingsEntry()?.data, lang, learner, byRef, rules: modelRules, setting: eff, isVote, classOnly: isClassOnly, active: rgData !== null, hold: covered, part: onlyNow !== null || partScope !== null, ...(labsForModel === undefined ? {} : { labs: labsForModel }) });
  const modelState = model.ready ? model.state : null;
  /* 2026-12-26 — what other worlds say about this learner here, and the picture of the towers for them (`worlds/useWorlds.ts`) */
  useTowerPicture({ lib, learner, me: me ?? ownMe ?? null, model, part: onlyNow !== null || partScope !== null, off: onPick !== null || following || pathMode === 'lesson', covered, drawn: rgData === null ? null : { view, world, island: rgData.island } });
  if (firstBuild.current === null) firstBuild.current = performance.now() - buildT0;
  const unitByKey = useMemo(() => unitMap(cards), [cards]);
  const askedUnits = useMemo(() => {
    const out = new Set<string>();
    if (unitByKey !== null && learner !== null && gauge !== null) for (const [k, u] of unitByKey) if (!out.has(u) && learner.marks(k).length > 0) out.add(u);
    return out;
  }, [unitByKey, learner, gauge]);
  const learnerInput = useMemo((): LearnerInput => {
    const know = (k: string) => (gauge === null ? 0 : cardKnowness(gauge, k));
    const now = clock;
    const facts: Facts = {
      values: progress?.values ?? {}, knowness: (id) => (gauge === null ? 0 : itemKnowness(gauge, id)),
      answered: (id) => { const m = learner?.marks(id) ?? []; return m.length === 0 ? null : m[m.length - 1].correctness; },
      answeredAt: (id) => { const m = learner?.marks(id) ?? []; return m.length === 0 ? null : m[m.length - 1].at; },
      visited: new Set(), now: new Date(now), flow: (id) => flowFacts.get(id)
    };
    return {
      now, facts, knowness: know,
      progress: (flow) => {
        const f = flowById.get(flow);
        const p = f === undefined ? progress?.positions.get(flow) : positionFor(progress?.positions, f);
        return p === undefined ? undefined : { visited: new Set(p.visited), done: p.done === true };
      },
      storyPassed: (flow) => {
        const f = flowById.get(flow);
        return f !== undefined && storyStage(f, flowFacts.get(flow), flowQuestionsKnown(f, cardOfQ, (key) => know(key) >= KNOWN)) === 'passed';
      },
      /* B3 — the model says the level and whether the tower is won (2026-12-26: knowness wins and keeps it, `model/towers.ts`). */
      level: (place) => { const mt = eff.levels > 0 ? modelState?.towers.get(place) : undefined; return mt !== undefined ? Math.min(eff.levels, mt.level) : levels.get(place)?.level ?? 0; },
      won: (place) => modelState?.towers.get(place)?.conquered,
      perfect: (place) => levels.get(place)?.perfect === true,
      /* Step 3 · 1 — ausgesetzte Karten zählen nirgends (sonst sperrte eine einzige ihren Ort für immer). */
      suspended: (card) => progress?.suspended.has(card) === true,
      /* 2026-11-12 (Einstufung) — Gutschriften (`~placed.<turm>`): der Zeitpunkt, 0 = zurückgenommen. */
      placed: (place) => progress?.values[`${PLACED_PREFIX}${place}`] ?? 0,
      /* 2026-12-04 (Mitgewusst, `implied.ts`) — Karten, die als gekonnt gelten, weil der Lernende kann, was darauf aufbaut. */
      impliedSkip: (card) => gauge !== null && impliedVerdict(gauge, card) === 'skip',
      /* 2026-12-06 (Fassungen, `variants.ts`) — ein Ort zählt jede Gruppe einmal. */
      ...(unitByKey === null ? {} : { unitOf: (card: string) => unitByKey.get(card) ?? card }),
      /* 2026-12-26 (owner) — answered before, by any version of its group: only that is repeated. */
      asked: (card) => (learner?.marks(card).length ?? 0) > 0 || (unitByKey !== null && askedUnits.has(unitByKey.get(card) ?? card))
    };
  }, [gauge, progress, learner, flowFacts, flowById, cardOfQ, levels, unitByKey, askedUnits, clock, modelState, eff.levels]);
  const state = useMemo(() => stateOf(world, lines, learnerInput, { levels: eff.levels, knownShare: eff.knownShare, openAt: eff.openAt }), [world, lines, learnerInput, eff.levels, eff.knownShare, eff.openAt]);

  /*
    -- 2026-12-19 (owner: „nothing to enter before everything is loaded; when the world is there, it must be usable") — THE LOADING
    LAYER AND THE GATE (`worldLoad.ts`, `WorldLoading.tsx`). Until the world, the map, the person's progress (read into the world model)
    and the first picture are all there, the map is inert under the layer (no click, no hover, no tour, no invitation, no playback);
    then the layer fades and the map is usable at once. A run started from the layer (the review) keeps the map mounted behind it and
    loading (`loadRun`); coming back needs no second load. The 3D map may keep a weak device waiting: after `GPU_WAIT_MS` with a
    painted 2D map, that map is used (the 3D map takes over at the same camera when it is there).
  */
  const loadKey = loadId ?? `${lib.libraryId.toLowerCase()}:${viewKey}`;
  /* -- 2026-12-22 (STAGE) — the map as a place of the stage; above it the run and a detour ---------------------------------------- */
  const worldAddress = href('swiat', viewKey);
  const addressOf = (r: Running): string => {
    const thing: WorldFocus | null = r.kind === 'lab' ? { kind: 'lab', id: r.id } : r.kind === 'episode' ? { kind: 'story', id: r.id } : r.kind === 'lesson' ? { kind: 'lesson', id: r.id } : r.kind === 'run' ? { kind: 'tower', id: r.place } : null;
    return thing === null ? worldAddress : href('swiat', ...worldTrail(viewKey, thing));
  };
  const runName = (r: Running): string => {
    if (r.kind === 'story') return r.flow.name ?? r.flow.id;
    if (r.kind === 'cards') return r.source.title ?? baseName;
    if (r.kind === 'run') return world.places.get(r.place)?.label ?? r.place;
    if (r.kind === 'lab') { const d = lib.docs('worksheet').find((x) => x.id === r.id); return d === undefined ? r.id : readWorksheet(d.id, d.data).name; }
    if (r.kind === 'episode') return episodesOf(lib).find((e) => e.id === r.id)?.name ?? r.id;
    const d = lib.docs('classsession').find((x) => x.id === r.id);
    return d === undefined ? r.id : readClassSession(d.id, d.data).name;
  };
  const stays = useContext(MapStays);
  const mapEntry = useStagePlace(inStage || running !== null || detour !== null ? {
    kind: 'map', name: view.name || baseName, address: worldAddress, inside: null, insideName: baseName, look: 'fill', cls: 'cg-wm-place',
    /* 2026-12-25 (Cogita package 4) — opened from a page with the way back in the address: ‹ says it goes back there (`WorldScreen`). */
    ...(hosting && typeof window !== 'undefined' && backOf(window.location.hash) !== null ? { leavesBack: true } : {}),
    stays, onLeave: () => { setInStage(false); }
  } : null);
  const full: 'screen' | 'page' | null = mapEntry?.body != null ? (typeof document !== 'undefined' && document.fullscreenElement != null ? 'screen' : 'page') : null;
  const enterFull = (m: 'screen' | 'page') => {
    setInStage(true);
    if ((m === 'screen') !== (typeof document !== 'undefined' && document.fullscreenElement != null)) toggleBrowserFull();
  };
  const exitFull = () => { if (mapEntry !== null) leaveEntry(mapEntry.key); else setInStage(false); };
  const runOut = useRef<() => void>(() => undefined);
  /*
    2026-12-23 (STORY, C.5.1 "going in is going closer") — where the next place grows out of and whether the camera goes there first: her
    (a story touched on the map), the road (a path), the tower (a defence). Read when the place opens.
  */
  const openFrom = useRef<{ readonly at: { readonly x: number; readonly y: number } | null; readonly camera: boolean } | null>(null);
  const runEntry = useStagePlace(running === null ? null : {
    kind: placeOfRun(running), name: runName(running), address: addressOf(running), inside: worldAddress, insideName: view.name || baseName,
    look: 'fill', cls: 'cg-wm-runlayer', approach: (running.kind === 'lab' && labApproach() === 'approach') || openFrom.current?.camera === true,
    /* 2026-12-25 (owner: "a fade out, fade in to get to the story"; documentation/world-map/ARENA.md) — a story fades in and out */
    ...(running.kind === 'episode' ? { fade: true } : {}),
    onLeave: () => runOut.current()
  }, openFrom.current?.at ?? undefined);
  const detourEntry = useStagePlace(detour === null ? null : {
    kind: placeOfRun(detour), name: runName(detour), address: addressOf(detour), inside: running === null ? worldAddress : addressOf(running), look: 'fill', cls: 'cg-wm-runlayer',
    onLeave: () => setDetour(null)
  });
  useEffect(() => { if (running !== null && !inStage) setInStage(true); }, [running, inStage]);
  const offline = useOffline();
  const motion = useMotion();
  const gfxChoice = useGraphicsChoice();
  const [drawn, setDrawn] = useState<LoadFacts['draw']>('wait');
  const onDrawn = useCallback((d: { readonly canvas: boolean; readonly gpu: 'off' | 'wait' | 'ready' }) => {
    if (d.gpu === 'ready' || (d.gpu === 'off' && d.canvas)) setDrawn('done');
    else if (d.canvas) setDrawn((x) => (x === 'done' ? x : 'gpu'));
  }, []);
  useEffect(() => {
    if (drawn !== 'gpu') return undefined;
    const id = window.setTimeout(() => setDrawn('done'), GPU_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [drawn]);
  const [mapSkipped, setMapSkipped] = useState(false);
  const loadFacts: LoadFacts = {
    store: { loaded: true, opening: null, failed: null, entries: entriesOf(lib.store) }, cards: cards.length, code: 'done',
    map: rgData === null ? (mapSkipped ? { towers: world.places.size, regions: 0, ms: firstBuild.current ?? 0 } : 'failed') : { towers: world.places.size, regions: rgData.map.regions.length, ms: firstBuild.current ?? 0 },
    learner: onPick !== null || selectFor !== null ? { status: 'none' } : learnerFactsOf(learnerStatus, learnerLoading, learner),
    model: learner === null || model.ready ? 'ready' : 'wait',
    draw: rgData === null && mapSkipped ? 'done' : drawn, offline
  };
  const phases = phasesOf(loadFacts);
  const loadedAll = allDone(phases);
  const [gateOpen, setGateOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /* 2026-12-26 — a question is being answered while this loads: the loaded map waits for it (`early/EarlyQuestion.tsx`). */
  const asking = useEarlyHeld(loadKey);
  useEffect(() => {
    if (!loadedAll || gateOpen) return undefined;
    const session = sessionOf(loadKey);
    /* 2026-12-27 — everything stands, only the question holds the gate: for the telemetry the load is over now. */
    if (asking) { loadDone(session, loadFacts, firstBuild.current); return undefined; }
    const fade = session.shown && motion === 'full';
    session.finished = true;
    loadDone(session, loadFacts, firstBuild.current);
    setGateOpen(true);
    if (fade) setLeaving(true);
    return undefined;
  }, [loadedAll, gateOpen, asking, loadKey, motion]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!leaving) return undefined;
    const id = window.setTimeout(() => setLeaving(false), FADE_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);
  /* A run started from the loading layer: the map stays mounted (and loading) behind it until the run ends. */
  const [loadRun, setLoadRun] = useState(false);
  /* Everything due in the world (the review offered while the world loads; the same count stands at „Do powtórki" in the menu). */
  const dueAll = useMemo(() => worldDue(state), [state]);

  /* -- Wie im Krajobraz (Step-1-Bericht §3: behalten): Ansichten, Luki, Portale, das Ziel ------------------------------------ */
  /*
    2026-11-12 (Eigentümer: Schlüssel statt Worte, „cogitaLearn.landscape.modeAll") — die Sprache der Baza lädt oft erst nach dem ersten
    Bild (wenn sie nicht die der App ist): die Worte neu, sobald ein Wörterbuch ankommt (`useT` ändert sich mit jeder geladenen Sprache).
  */
  const loaded = useT();
  const T = useMemo(() => landscapeWords(lang), [lang, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const W = useMemo(() => words(lang), [lang, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const SC = useMemo(() => selfCheckWords(lang), [lang, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const MW = useMemo(() => motionWords(lang), [lang, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const memo = `${lib.libraryId}:${viewKey}:${learner === null ? 'me' : holderKey(learner.holder)}`;
  /* Die Ansicht, gemerkt mit dem Blick (dieser Browser). */
  const [mode, setModeNow] = useState<WorldMode>(() => keptMode(memo));
  const setMode = (m: WorldMode) => { setModeNow(m); keepMode(memo, m); };
  /* Luki: Orte, deren Kernfrage beantwortet ist und jetzt nicht gewusst wird (`selfCheck.ts`). */
  const gapsNow = useMemo(() => gapTopics(cards, (key) => gauge?.states.get(key) ?? null, Date.now(), new Set(world.places.keys())), [cards, gauge, world]);
  const shownMode: WorldMode = learner === null && mode === 'gaps' ? 'all' : mode;
  const lit = useMemo(() => litPlaces(shownMode, state, gapsNow.gaps), [shownMode, state, gapsNow]);
  /* Portale: Verweise in andere Welten je Ort — gezählt, was der Betrachter dort lesen kann (wer hier schreibt: alle). */
  const portalRefs = useMemo(() => new Map([...world.places.keys()].flatMap((id) => { const r = crossRefsIn(lib.entry(id)?.data, { markup: false }); return r.length === 0 ? [] : [[id, r] as const]; })), [world, lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const portalWorlds = useWorlds([...portalRefs.values()].flat().map((r) => r.handle));
  const portals = useMemo(() => new Map([...portalRefs]
    .map(([id, refs]) => [id, refs.filter((r) => { const w = portalWorlds.get(r.handle); return writes || (w?.lib != null && stands(w.lib, r.ref)); }).length] as const)
    .filter(([, n]) => n > 0)), [portalRefs, portalWorlds, writes]);
  /* Das Ziel („Ustaw jako cel"): derselbe Platz wie im Krajobraz (`landscape:<widok>`, die Schritte = die Reihenfolge der Eroberung). */
  const goalKey = `landscape:${viewKey}`;
  const [localGoal, setLocalGoal] = useState<string | null>(null);
  const keptGoal = progress?.positions.get(goalKey)?.step ?? null;
  const goalRaw = learner === null ? localGoal : keptGoal === null || keptGoal === '' ? null : keptGoal;
  const goal = goalRaw !== null && world.places.has(goalRaw) ? goalRaw : null;
  const setGoal = (id: string | null) => {
    if (learner === null) { setLocalGoal(id); return; }
    void learner.keepPosition({ flow: goalKey, step: id ?? '', visited: id === null ? [] : state.conquestOrder(id), at: Date.now() }).catch(() => undefined);
  };
  const [goalDone, setGoalDone] = useState<string | null>(null);
  useEffect(() => {
    if (goal !== null && state.places.get(goal)?.conquered === true) { setGoalDone(goal); setGoal(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, state]);

  /* -- Die eine Karte: die Farben der Linien und die Insel (`regions/`) ----------------------------------------------------------- */
  const colours = useMemo(() => lineColours(lines, dark ? 'dark' : 'light'), [lines, dark]);
  const rgStoryAt = useMemo(() => (learner === null ? undefined : (id: string) => positionFor(progress?.positions, { id: EPISODE_POSITION(id) })), [learner, progress]);

  const cardsByGroup = useMemo(() => groupCards(cards), [cards]);

  /* -- Namen ------------------------------------------------------------------------------------------------------------- */
  const nameOf = useCallback((id: string): string => {
    if (id === HOME) return t('cogitaWorld.map.start');
    return world.places.get(id)?.label ?? world.blocks.get(id)?.label ?? world.entries.get(id)?.label ?? lines.lines.get(id)?.name ?? flowById.get(id)?.name ?? id;
  }, [world, lines, flowById, t]);

  /* -- Navigation in dieser Sitzung (spec §8) ------------------------------------------------------------------------------ */
  const scope = `${lib.libraryId}:${viewKey}`;
  const [nav, setNav] = useState<NavSession | null>(() => keptNav(scope));
  useEffect(() => { keepNav(scope, nav); }, [scope, nav]);
  /* 2026-11-20 (Eigentümer: „Wiederholung, Karte, wieder Wiederholung …") — was eine zu Ende gebrachte Wiederholung des Weges schon fragte. */
  const [refreshedAt, setRefreshedAt] = useState<ReadonlyMap<string, number>>(() => keptRefreshed(scope));
  /*
    2026-11-21 (Eigentümer: „beende ich eine Wiederholung, ist sie wirklich zu Ende — danach habe ich drei Minuten bis zum nächsten Schritt
    ohne neue Wiederholung") — NACH EINER ZU ENDE GEBRACHTEN WIEDERHOLUNG eine ruhige Zeit (`REVIEW_QUIET`): der Weg verlangt in ihr
    keine Wiederholung (alle Karten gelten als wiederholt). Die Wiederholung selbst fragte schon, was in dieser Zeit fällig wird (`horizon`).
  */
  const [quietUntil, setQuietUntil] = useState<number>(() => keptQuiet(scope));
  const [quietTick, setQuietTick] = useState(0);
  useEffect(() => {
    const left = quietUntil - Date.now();
    if (left <= 0) return undefined;
    const id = window.setTimeout(() => setQuietTick((n) => n + 1), left + 50);
    return () => window.clearTimeout(id);
  }, [quietUntil]);
  const allKeys = useMemo(() => new Set(cards.map((c) => c.key)), [cards]);
  const refreshed = useMemo(() => (Date.now() < quietUntil ? allKeys : refreshedNow(refreshedAt)), [refreshedAt, quietUntil, quietTick, allKeys]); // eslint-disable-line react-hooks/exhaustive-deps
  const pendingRefresh = useRef<readonly string[] | null>(null);
  const markRefreshed = () => {
    const keys = pendingRefresh.current;
    pendingRefresh.current = null;
    if (keys === null || keys.length === 0) return;
    const now = Date.now();
    setRefreshedAt((was) => { const next = new Map(was); for (const k of keys) next.set(k, now); keepRefreshed(scope, next); return next; });
    setQuietUntil(now + REVIEW_QUIET);
    keepQuiet(scope, now + REVIEW_QUIET);
  };
  const navPlan = useMemo(() => {
    if (nav === null || nav.paused === true) return null;
    /* 2026-11-14 — ohne die übersprungenen Schritte (`NavSession.skipped`). */
    return world.places.has(nav.target) ? withoutSkipped(planRoute(state, nav.target, { choices: nav.choices, refreshed, ...(nav.all === undefined ? {} : { all: nav.all }) }), nav.skipped) : null;
  }, [nav, state, world, refreshed]);
  /* 2026-11-14 (Eigentümer: „übersprungene Schritte bleiben an ihrem Platz, nur grau") — die Folge des Weges MIT den übersprungenen. */
  const navOrder = useMemo(() => {
    if (nav === null || nav.paused === true || (nav.skipped ?? []).length === 0) return null;
    return world.places.has(nav.target) ? planRoute(state, nav.target, { choices: nav.choices, refreshed, ...(nav.all === undefined ? {} : { all: nav.all }) }).steps : null;
  }, [nav, state, world, refreshed]);
  const parts = useLoadedParts(lib, partScope, t);
  /* 2026-11-10 — angehalten, nicht vergessen; am Ziel ist der Weg zu Ende. */
  const pauseNav = () => setNav((n) => (n === null || (navPlan !== null && navPlan.steps.length === 0) ? null : { ...n, paused: true }));
  /*
    2026-11-10 (Eigentümer: „Doppelklick auf einen Turm macht ihn zu meinem Ziel und zeigt den Weg dorthin — als Karte unten über der
    Karte; von dort gehe ich zum nächsten Teil") — der Weg ist zu sehen (nach dem Doppelklick, nach jedem Teil).
  */
  const [overview, setOverview] = useState(false);
  /* Der Fahrplan merkt, was erledigt ist (eine gewählte Abzweigung ist es nicht). */
  const ttRef = useRef<{ tt: Timetable | null; nav: NavSession | null }>({ tt: null, nav: null });
  const tt = useMemo((): Timetable | null => {
    if (navPlan === null) { ttRef.current = { tt: null, nav }; return null; }
    const prev = ttRef.current;
    const next = followPlan(prev.tt, navPlan, prev.nav !== nav, new Set(nav?.skipped ?? []));
    ttRef.current = { tt: next, nav };
    return next;
  }, [navPlan, nav]);

  /* -- Was die Felder auslösen ------------------------------------------------------------------------------------------- */
  const [chosen, setChosen] = useState<MapChosen | null>(null);
  /* Authors only: the map check (regions, sources, the layers' warnings) under the map. */
  const [mapCheck, setMapCheck] = useState(false);
  /* 2026-11-25 — als Verzeichnis: was gewählt ist, geht hinaus (ein Abschnitt als sein Pfad). */
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  useEffect(() => {
    const out = pickRef.current;
    if (out == null || chosen === null) return;
    if (chosen.kind === 'place' && world.places.has(chosen.id)) out({ kind: 'tower', id: chosen.id });
    else if (chosen.kind === 'section') { const line = lines.sections.get(chosen.id)?.line; if (line !== undefined) out({ kind: 'path', flow: line }); }
  }, [chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [note, setNote] = useState<string | null>(null);
  const mapRef = useRef<MapViewHandle | null>(null);
  /* Where the map was when it was last shown (it is not mounted while a story or cards run): it opens there again. */
  const lastChosen = useRef<MapChosen | null>(null);
  const onChoose = useCallback((c: MapChosen | null) => {
    lastChosen.current = c;
    setChosen((prev) => (prev?.kind === c?.kind && prev?.id === c?.id ? prev : c));
  }, []);
  /* Ask the map to go somewhere; while it is not mounted (a story runs) it goes there when it is shown again. */
  const pendingShow = useRef<{ readonly kind: 'place' | 'section' | 'region'; readonly id: string } | null>(null);
  const showOnMap = (kind: string, id: string) => {
    if (kind !== 'place' && kind !== 'section' && kind !== 'region') return;
    if (mapRef.current !== null) mapRef.current.show(kind, id); else pendingShow.current = { kind, id };
  };
  const cardByKey =useMemo(() => new Map(cards.map((c) => [c.key, c] as const)), [cards]);
  const cardsOf = (keysOf: readonly string[]): Card[] => keysOf.map((k) => cardByKey.get(k)).filter((c): c is Card => c !== undefined && !(progress?.suspended.has(c.key) ?? false));
  /**
   * `scope` (2026-11-21): weitere Karten, die der Lauf fragt, sobald sie fällig sind oder in `REVIEW_QUIET` fällig würden — die Karten
   * der Türme einer Wiederholung des Weges: was während des Laufs dazukommt, wird mitgefragt.
   */
  const startCards = (keysOf: readonly string[], title: string, review: boolean, scopeOf: readonly string[] = []) => {
    /* Eine Wiederholung nur mit Karten, die wiederholt werden dürfen (Korrektur 5); Lernen ist keine Wiederholung. */
    const keysAll = [...new Set([...keysOf, ...scopeOf.filter((k) => reviewable(k, state))])];
    const list = review ? cardsOf(keysAll).filter((c) => reviewable(c.key, state)) : cardsOf(keysAll);
    if (list.length === 0) { setNote(t('cogitaWorld.panel.nothing')); return; }
    setNote(null);
    /* 2026-11-10 (Eigentümer) — die nächste Karte zufällig aus dem Stapel (gewogen: Schwaches öfter), nicht immer gleich die eben falsche. */
    const plan = readPlan(list, { mode: 'temporal', order: 'general', pick: 'weighted', stackSize: stackFor(lib, learner), endWhenDone: true, horizon: REVIEW_QUIET });
    /*
      2026-12-19 (owner: „Powtórz (13)" asked nothing) — a review from the map runs in the MAP'S scope (`scope: state`): the towers it
      shows as won are the ones whose cards are repeated. Since 2026-12-26 `reviewScopeFor` asks the same world model everywhere else
      (`scripts/app-wm-review-empty-check.mjs`).
    */
    setRunning({ kind: 'cards', key: `${review ? 'review' : 'learn'}:${Date.now()}`, source: { plan, cards, title, ...(review ? { review: true, scope: state } : {}) } });
  };
  const findFlow = (id: string): Flow | undefined => { const d = lib.docs('flow').find((one) => one.id === id); return d === undefined ? undefined : readFlow(d.id, d.data); };
  /* Einen Abschnitt fahren: die Erzählung an seinem Anfang — an einer Wahl gleich im Zweig (`jumpTo.exit`). */
  /* 2026-11-14 — welcher Abschnitt eben gefahren wurde (nach seiner Erzählung zeigt die Karte, wie es von dort weitergeht). */
  const lastTravel = useRef<string | null>(null);
  /**
   * 2026-12-26 (owner: "the paths between towers should have the possibility to return to the moment where something was paused") — left in
   * the middle of this path: the story's kept place lies in it, past its first step, and the path is not travelled yet.
   */
  const pathPaused = (sectionId: string): boolean => {
    const s = lines.sections.get(sectionId);
    if (s === undefined || learner === null || state.sections.get(sectionId)?.travelled === true) return false;
    const given = flowById.get(s.line) ?? findFlow(s.line);
    return pathPausedAt(s, given === undefined ? undefined : positionFor(progress?.positions, given)?.step, false);
  };
  /* 2026-12-26 (COGITA-ORDER D1, D2) — for the next step: the path left in the middle last, and what the learner chose as their goal. */
  const lastPath = useMemo(() => (learner === null ? null : lastPausedPath({ lines, flows: input.flows, positions: progress?.positions, won: (id) => state.places.get(id)?.conquered === true })), [learner, lines, input, progress, state]);
  const goalStep = learner === null ? '' : progress?.positions.get(GOAL_POSITION(lib.libraryId))?.step ?? '';
  const learnGoal = useMemo(() => goalOf(lib.libraryId, progress?.positions), [lib.libraryId, goalStep]); // eslint-disable-line react-hooks/exhaustive-deps -- by its step
  const travel = (sectionId: string, again: boolean | 'start' = false) => {
    lastTravel.current = sectionId;
    const s = lines.sections.get(sectionId);
    if (s === undefined) return;
    const given = flowById.get(s.line) ?? findFlow(s.line);
    if (given === undefined) return;
    const full = resolveFlow(given, findFlow);
    const raw = s.start ?? (s.steps[0] !== undefined ? { step: s.steps[0] } : null);
    const step = raw === null ? null : outerStep(raw.step);
    /*
      2026-12-10 (Pismo Święte) — eine Wahl mit "hold": true entscheidet der Lernende immer selbst: die Karte nimmt dort keinen Ausgang
      vorweg (sonst sah er den Eröffnungsbildschirm und „Którą drogą?" nie). „Odkryj jeszcze raz" (`again`): vom Anfang des Ablaufs, sauber.
    */
    const held = step !== null && full.graph.nodes.some((n) => n.id === step && n.type === 'choice' && n.config.hold === true);
    const exit = raw !== null && step === raw.step && !held ? raw.exit : undefined;
    setNote(null);
    /* 2026-12-23 (STORY, W5) — a path is walked on its road: the camera goes along it, the path grows out of it. */
    if (running === null) { openFrom.current = { at: mapRef.current?.spot('section', sectionId) ?? null, camera: motionLevel() === 'full' }; mapRef.current?.glide('section', sectionId); }
    if (again === true) { setRunning({ kind: 'story', key: `story:${full.id}:${Date.now()}`, flow: full, jump: null, fresh: true }); return; }
    const goOn = again === false && pathPaused(sectionId);
    setRunning({ kind: 'story', key: `story:${full.id}:${Date.now()}`, flow: full, jump: step === null || goOn ? null : { step, at: Date.now(), ...(exit === undefined ? {} : { exit }) } });
  };
  /*
    „Prowadź mnie tutaj" (Knopf oder Doppelklick auf die Säule): die Navigation steht, das Feld des Ortes schliesst sich.
    2026-11-14 (Eigentümer: „die Seite soll klar sagen, was sie tut: so viele Schritte; dann zeigt eine Animation, dass wir den
    ersten machen — und man kann ihn überspringen") — nicht mehr gleich hinein: zuerst die Karte des Weges mit der Ansage des
    ersten Schrittes (beginnen oder überspringen). Übersprungenes bleibt, solange das Ziel dasselbe ist.
  */
  /* 2026-12-25 — `all`: a region learned whole (every one of these towers is conquered on the way, `wmPlan` `all`). */
  const lead = (target: string, via?: string, all?: readonly string[]) => {
    const same = nav !== null && nav.target === target;
    const choices = new Map<string, string>(same ? nav.choices : []);
    if (via !== undefined) for (const k of lines.sections.get(via)?.introduces ?? []) for (const p of world.cardPlaces.get(k) ?? []) choices.set(p, via);
    setOverview(true);
    setAskNext(false);
    setLastDone(null);
    setNav({ target, choices, ...(same && nav.skipped !== undefined ? { skipped: nav.skipped } : {}), ...(all !== undefined && all.length > 1 ? { all: [...all] } : {}) });
  };
  /* 2026-11-14 — einen Schritt überspringen (vor ihm oder mitten in ihm): er gilt als vorbei, die Kette zeigt ihn mit ↷. */
  const skipStep = (key: string) => {
    if (nav === null) return;
    setLastDone(new Set(tt?.done.map(stepKey) ?? []));
    setNav({ ...nav, skipped: [...(nav.skipped ?? []).filter((k) => k !== key), key] });
    setAskNext(true);
  };
  /* Am Ende: das Übersprungene nachholen — der Weg beginnt mit dem, was noch fehlt. */
  const unskip = () => {
    if (nav === null) return;
    ttRef.current = { tt: null, nav: null };
    setLastDone(null);
    setNav({ target: nav.target, choices: nav.choices, ...(nav.all === undefined ? {} : { all: nav.all }) });
    setAskNext(true);
  };
  /* Einen übersprungenen Schritt zurückholen: er ist wieder offen (an seinem Platz). */
  const restoreStep = (key: string) => {
    if (nav === null) return;
    const was = ttRef.current;
    if (was.tt !== null) ttRef.current = { tt: { ...was.tt, done: was.tt.done.filter((x) => stepKey(x) !== key) }, nav: was.nav };
    setLastDone(null);
    setNav({ ...nav, skipped: (nav.skipped ?? []).filter((k) => k !== key) });
  };
  const skippedSet = useMemo(() => new Set(nav?.skipped ?? []), [nav]);
  /** A run of the map in its arena (`MapViewHandle.conquer` / `repeat`); false: the map cannot (not there, still loading, nothing it knows). */
  const inArena = (begin: (m: MapViewHandle) => boolean): boolean => gateOpen && running === null && learner !== null && mapRef.current !== null && begin(mapRef.current);
  const runTower = (place: string) => { setNote(null); setRunning({ kind: 'run', key: `run:${place}:${Date.now()}`, place }); };
  /** 2026-12-26 (owner) — a repetition holds only what this learner answered before; never a new topic. */
  const asked = (keysOf: readonly string[]): readonly string[] => keysOf.filter((k) => state.asked(k));
  const act: PanelActions = {
    travel,
    learn: (keysOf, title) => startCards(keysOf, title, false),
    /* 2026-12-26 (owner) — a repetition from the map is a round in the arena; without the world model (or while loading) the cards alone. */
    review: (keysOf, title) => { if (!inArena((m) => m.repeat(cardsOf(asked(keysOf)).filter((c) => reviewable(c.key, state)).map((c) => c.key), []))) startCards(asked(keysOf), title, true); },
    /* 2026-11-14 (Eigentümer) — alles, was übergeben ist (am Haus: jede gesehene Karte), nicht nur Karten eroberter Türme. */
    repeat: (keysOf, title) => {
      const list = cardsOf(asked(keysOf));
      if (list.length === 0) { setNote(t('cogitaWorld.panel.nothing')); return; }
      setNote(null);
      if (inArena((m) => m.repeat(list.map((c) => c.key), []))) return;
      /*
        2026-12-23 (STORY, W8, C.3 "Defence: the towers that fade — colour comes back, tower by tower") — the review goes from tower to
        tower in the order of the map: the camera goes to the tower, its questions grow out of it, and coming out the colour comes back
        there; then the next one. One tower only (or none known): as before, in one go.
      */
      const stops = defenceOrder(list.map((c) => c.key), (k) => world.cardPlaces.get(k)?.[0], world.order);
      if (stops.filter((x) => x.tower !== null).length > 1) { setDefence({ id: Date.now(), title, stops, at: 0 }); return; }
      setRunning({ kind: 'cards', key: `review:${Date.now()}`, source: { plan: readPlan(list, { mode: 'once', order: 'random', pick: 'weighted' }), cards, title } });
    },
    run: (place) => { setNote(null); if (!inArena((m) => m.conquer(place))) runTower(place); },
    /* 2026-11-14 — wer sich zu einem Turm führen lässt, hat ihn zum Ziel (wie der Doppelklick). */
    lead: (target, via) => { if (world.places.has(target)) setGoal(target); lead(target, via); },
    show: (kind, id) => showOnMap(kind, id),
    ...(onOpen === undefined ? {} : { open: onOpen })
  };
  /* Trenuj: led to the first training tower (the host's own way: its explanation path with the way card). 2026-12-25 (owner: "learn a
     whole region … all of the towers are known after that") — several towers: ONE way that conquers them all, to the last (deepest). */
  const playHost: PlayHost | null = learner === null ? null : { learner, cardsByGroup, lang, onTrain: (towers) => {
    const list = towers.filter((x) => world.places.has(x));
    const last = list[list.length - 1];
    if (last === undefined) { const first = towers[0]; if (first !== undefined) act.lead(first); return; }
    if (list.length === 1) { act.lead(last); return; }
    setGoal(last);
    lead(last, undefined, list);
  }, onMode: (m) => setAttacking(m === 'run') };
  /* 2026-11-22 (Part B) — die Klasse: ⚙, „Prowadzę / Uczę się", „Prowadź tutaj" / „Zadaj", die Zadania (`lesson/MapClassTools.tsx`). */
  const teacher = useTeacherMode({
    lib, me, learner, lead: hosting && leadMe !== null, lines, nameOf, href, onShow: (kind, id) => act.show(kind, id),
    facts: {
      conquered: (id) => state.places.get(id)?.conquered === true,
      flowDone: (f) => learnerInput.progress(f)?.done === true,
      due: (id) => dueCount(state, id),
      answeredSince: (id, at) => (state.places.get(id)?.cards ?? []).some((k) => (learner?.marks(k) ?? []).some((m) => m.at >= at))
    }
  });
  /* 2026-11-10 — am Turm der zweite Weg: erst wiederholen, was man gesehen hat und noch nicht kann (und was keine Erzählung erreicht). */
  const prepareStep = (step: PlanStep) => { if (step.kind === 'run' && step.prepare.length > 0) startCards(step.prepare, nameOf(step.place), false); };
  /*
    2026-12-03 — VON EINER WIEDERHOLUNG GLEICH ZUM SCHRITT, VOR DEM SIE STEHT (der Pfad, der Turm): sie und jede weitere Wiederholung bis
    dorthin gelten als übersprungen (an ihrem Platz grau, zurückholbar), der Schritt beginnt sofort.
  */
  const directOf = (step: PlanStep): { readonly label: string; readonly go: () => void } | null => {
    if (tt === null || nav === null) return null;
    const d = directAfter(tt.upcoming, step);
    if (d === null) return null;
    const { target, skip } = d;
    const label = target.kind === 'travel' ? t('cogitaWorld.way.directTravel') : target.kind === 'run' ? t('cogitaWorld.way.directRun') : t('cogitaWorld.way.directNext');
    return {
      label,
      go: () => {
        setNav({ ...nav, skipped: [...(nav.skipped ?? []).filter((k) => !skip.includes(k)), ...skip] });
        go(target);
      }
    };
  };
  const go = (step: PlanStep) => {
    if (tt !== null) wayPartNext.current = { n: tt.done.length + 1, all: tt.done.length + tt.upcoming.length, kind: step.kind, text: stepText(step, panel), key: stepKey(step), at: Date.now() };
    /*
      2026-12-03 (Eigentümer: „will ich einen Pfad gehen, lande ich in einer Wiederholungsschleife — auch mit ‚jetzt direkt'") — EINE
      FAHRT FÄHRT: was ihre Fahrkarte noch verlangt, fragt die Wiederholung davor (ein eigener Schritt, überspringbar), nie die Fahrt selbst.
    */
    mapRef.current?.clear();
    if (step.kind === 'travel') { travel(step.section); return; }
    /* 2026-12-26 (owner) — a review and a conquest of the way are fought in the arena; its end leads on (no end page). */
    const before = new Set(tt?.done.map(stepKey) ?? []);
    const ended: ArenaEndHandler = (how, towers) => {
      if (how === 'done') markRefreshed(); else pendingRefresh.current = null;
      if (how === 'learn') { learnMissing(towers); return; }
      setLastDone(before);
      setAskNext(true);
    };
    if (step.kind === 'review') {
      const scopeOf = asked((step.towers ?? []).flatMap((p) => state.places.get(p)?.cards ?? []));
      pendingRefresh.current = [...new Set([...step.cards, ...scopeOf])];
      if (inArena((m) => m.repeat(step.cards, step.towers ?? [], ended))) { closeWay(); return; }
      startCards(step.cards, nameOf(step.place), false, scopeOf);
      return;
    }
    /* A tower to be known (a world without levels) is a conquest too. */
    if (step.kind === 'know' && inArena((m) => m.conquer(step.place, ended))) { closeWay(); return; }
    if (step.kind === 'learn' || step.kind === 'know') { startCards(step.cards, nameOf(step.place), false); return; }
    if (step.kind !== 'run') return;
    setNote(null);
    if (inArena((m) => m.conquer(step.place, ended))) closeWay(); else runTower(step.place);
  };
  /** "Learn what was missing" inside a way: the way keeps its goal — the path that explains the first of these towers, else its cards. */
  const learnMissing = (towers: readonly string[]) => {
    const at = towers[0];
    if (at === undefined) { setAskNext(true); return; }
    const road = [...lines.sections.values()].find((x) => x.kind !== 'return' && x.steps.length > 0 && towerAt(lines, x.to) === at);
    if (road !== undefined) travel(road.id, 'start');
    else startCards((state.places.get(at)?.cards ?? []).filter((k) => state.band(k) !== 'known'), nameOf(at), false);
  };

  /*
    -- Vollbild (2026-11-10, Eigentümer): nur die Karte; das Feld liegt darüber. ----------------------------------------------
    ZWEI ARTEN (Eigentümer: „ein Vollbild und eine ganze Seite, und das Ganze als Spiel"): 'screen' — der ganze Bildschirm
    (Fullscreen-Schnittstelle), 'page' — die ganze Seite im Fenster des Browsers (seine Leisten bleiben). Esc tritt eine Stufe
    zurück: Bildschirm → Seite → aus. Darin geht es ohne Klicks weiter: der Abschluss läuft von selbst in den nächsten Teil, die
    Karte spielt erst, wenn man sie sieht, jeder Teil des Weges trägt oben „Teil n von m".
  */
  const hostRef = useRef<HTMLDivElement | null>(null);
  /* 2026-12-07 — die Seite der Klasse: gleich die ganze Seite, ohne die Frage danach (einmal je Öffnen). */
  const startsFull = startsWhen !== false && !following && onPick === null;
  /* Already on the stage from the first render ('now'): never again once it is left (its data may only come later). */
  const startedFull = useRef(inStage);
  useEffect(() => { if (startsFull && rgData !== null && !startedFull.current) { startedFull.current = true; enterFull('page'); } }, [startsFull, rgData !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-13 — aus dem Spiel heraus (×, Esc) zurück zur Seite, wenn der Öffnende das will (`MapFullLeave`). */
  const leaveFull = useContext(MapFullLeave);
  const wasFull = useRef(false);
  useEffect(() => {
    if (full !== null) { wasFull.current = true; return; }
    if (wasFull.current && leaveFull !== null) { wasFull.current = false; leaveFull(); }
  }, [full, leaveFull]);
  /*
    2026-12-22 (WORKBENCH-ORDER.md M5, STAGE) — NO GREY VEIL ANY MORE: the question „full screen, whole page or part of the page" over
    the map (WorldInvite.tsx) is gone. The world screen opens the map on the stage at once (`MapStartsFull`); a map in a page stays
    a module of the page and grows onto the stage with its ⛶ button.
    2026-12-25 (owner) — a map in a page module no longer runs in the module: its start card (`WorldStart.tsx`) mounts it on a tap,
    straight onto the stage ('now'); only the page "one module, the whole page" opens it at once (`pages/mapStart.ts`).
  */
  /* Ein Teil im Vollbild füllt den Platz und steht still (wmRunFit.ts). */
  const runViewRef = useRef<HTMLDivElement | null>(null);
  /* Der Teil des Weges, der eben über „Dalej" begann (oben im Teil: „Teil n von m"). */
  const wayPartNext = useRef<WayPart & { at: number } | null>(null);
  const [wayPart, setWayPart] = useState<WayPart | null>(null);
  /* Woher man in einen Teil des Vollbilds kommt — danach die Richtung, in der er hereinkommt. */
  const lastTab = useRef<FullTab>('map');
  const enterAs = useRef<'zoom' | 'rise' | 'left' | 'right'>('rise');
  useRunFit(runViewRef, running !== null && running.kind !== 'run' && runEntry?.body != null);
  /*
    Beginnt etwas (eine Erzählung, Fragen, ein Durchgang), zeigt das Vollbild es; endet es, der Weg („Dalej") oder die Karte.
    2026-11-10 (Eigentümer) — beim Beginn ein Abzug des Stands, am Ende im Vollbild der Abschluss mit seinen Zahlen (`wmFinish.ts`).
  */
  const finSnap = useRef<{ snap: FinishSnap; flow: Flow | null } | null>(null);
  const [finished, setFinished] = useState<{ readonly snap: FinishSnap; readonly flow: Flow | null; readonly end: number } | null>(null);
  /* Die erledigten Teile beim Beginn des letzten Teils: was seither dazukam, springt in der Kette auf. */
  const [lastDone, setLastDone] = useState<ReadonlySet<string> | null>(null);
  /* 2026-11-10 (Eigentümer: „ein Schritt nach dem anderen bis zum Turm") — nach jedem Teil mit Navigation: der Weg und die Einladung zum nächsten. */
  const [askNext, setAskNext] = useState(false);
  /*
    2026-11-14 (Eigentümer) — DIE TAFEL DES SCHRITTES in der Mitte der Karte: „Zacznij" unten oder der Knopf über dem Turm öffnet sie,
    dort steht in einem Satz, was jetzt getan wird; erst ihr „Start" beginnt den Schritt.
  */
  const [sheet, setSheet] = useState<PlanStep | null>(null);
  /* 2026-12-23 (STORY, C.6) — a story's scene has given way: she walks, the map is the picture (and plays what changed). */
  const [walking, setWalking] = useState(false);
  const [defence, setDefence] = useState<Defence | null>(null);
  const legTimers = useRef<number[]>([]);
  const legSkip = useRef<(() => void) | null>(null);
  /* 2026-12-23 (STORY) — a laboratory left with a result (`PlaceResult.built`): its new stage, played on the map when it is back. */
  const builtNow = useRef<{ readonly lab: string; readonly from: number; readonly to: number } | null>(null);

  useEffect(() => { if (running !== null) setSheet(null); }, [running]);
  useEffect(() => {
    if (running !== null) {
      setFullTab('map');
      setAskNext(false);
      setFinished(null);
      const part = wayPartNext.current;
      wayPartNext.current = null;
      if (finSnap.current?.snap.key !== running.key) setWayPart(part !== null && Date.now() - part.at < 3000 ? part : null);
      if (finSnap.current?.snap.key === running.key) return;
      /* A laboratory, a story, a lesson: coming out shows what changed with the map's own playback (no result slide). */
      if (running.kind === 'lab' || running.kind === 'episode' || running.kind === 'lesson') return;
      const flow = running.kind === 'story' ? running.flow : null;
      finSnap.current = {
        flow,
        snap: {
          key: running.key, kind: running.kind, at: Date.now(),
          title: running.kind === 'story' ? running.flow.name ?? nameOf(running.flow.id) : running.kind === 'run' ? nameOf(running.place) : running.source.title ?? '',
          bands: new Map([...world.cardPlaces.keys()].map((k) => [k, state.band(k)] as const)),
          levels: new Map([...state.places].map(([id, ps]) => [id, ps.level] as const)),
          conquered: new Set([...state.places].filter(([, ps]) => ps.conquered).map(([id]) => id)),
          perfect: new Set([...levels].filter(([, l]) => l.perfect).map(([id]) => id)),
          done: tt === null ? null : new Set(tt.done.map(stepKey)),
          target: tt?.target ?? null,
          visited: flow === null ? 0 : positionFor(progress?.positions, flow)?.visited.length ?? 0,
          ways: new Map([...state.sections].filter(([, x]) => !x.travelled).map(([id, x]) => [id, { open: x.open, met: x.ticket.met }] as const))
        }
      };
      return;
    }
    /*
      2026-11-14 (Eigentümer: „statt der Seite ‚Koniec — Co dalej‘ soll die Karte zeigen, wie der Weg weitergeht") — eine Erzählung
      endet immer auf der Karte; ohne geführten Weg ist danach der Turm gewählt, zu dem sie führte: über ihm stehen seine Wege weiter
      (oder Odkryj / Zdobądź od razu), die Kamera gleitet hin.
    */
    const went = lastTravel.current;
    lastTravel.current = null;
    const wentOn = went === null ? undefined : lines.sections.get(went);
    if (wentOn !== undefined && tt === null) {
      /* 2026-12-23 (STORY, W5) — a path ends at its tower: one stands there (`play/storyWalk.pathEnd`). */
      const end = pathEnd(wentOn);
      if (world.places.has(end.id)) showOnMap('place', end.id);
    }
    /* 2026-11-10 (Eigentümer: „eine vorbereitete Welt") — nach einem Teil im Vollbild die Karte (sie zeigt, was sich änderte), darüber die Seite des Weges. */
    setDetour(null);
    const was = finSnap.current;
    finSnap.current = null;
    if (was === null) return;
    setLastDone(was.snap.done);
    if (tt !== null) setAskNext(true);
    /*
      2026-12-23 (STORY, W13, C.5.3/C.5.5) — NO PAGE "FINISHED": the map shows at once what the part changed where it changed (its
      playback: towers rise, colours come back, roads open), and the thing itself offers what comes next (the tower's panel, the way's
      next step). What was answered wrongly stays to read at its tower (`towerExtra`); this record is only that, never a slide.
    */
    setFinished({ ...was, end: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Wechsel dessen, was läuft
  }, [running]);
  useEffect(() => { if (full === null) setFinished(null); }, [full]);
  const panel: PanelCtx = { state, t, canLearn: learner !== null, colours, nameOf, act };

  /*
    2026-12-25 (the owner: "if I select such a way, I can save it in my home … the home is the place that shows me: here you have
    something to do … show me all the paths I selected and how they are built") — SAVED WAYS (`wmWays.ts`, `useWays.tsx`): kept with
    the learner like the view's goal — one place `ways:<view>` of the progress (synced across devices, sealed). The running way of a
    saved target keeps its saved copy up to date (forks chosen, steps skipped). The best next thing among them takes the map's
    invitation; the house lists them.
  */
  const waysKey = waysFlow(viewKey);
  const keptWaysAt = progress?.positions.get(waysKey);
  const keptWays = useMemo(() => (learner === null ? [] : readWays(keptWaysAt?.ways)), [learner, keptWaysAt]);
  const keepWays = (list: readonly SavedWay[]) => {
    if (learner === null) return;
    void learner.keepPosition({ flow: waysKey, step: 'ways', visited: [], at: Math.max(Date.now(), (keptWaysAt?.at ?? 0) + 1), ways: waysValue(list) }).catch(() => undefined);
  };
  /* A saved way shown in its strip (from the invitation or a row of the house): it becomes the running way; `wayAsk` picks a step there. */
  const [wayAsk, setWayAsk] = useState<{ readonly key: string; readonly n: number } | null>(null);
  const takeWay = (way: SavedWay) => {
    waysNow.touch(way.target);
    if (nav !== null && nav.target === way.target && !wayDiffers(way, nav)) { if (nav.paused === true) setNav({ target: nav.target, choices: nav.choices, ...(nav.skipped === undefined ? {} : { skipped: nav.skipped }), ...(nav.all === undefined ? {} : { all: nav.all }) }); }
    else { setLastDone(null); setNav(navOfWay(way)); }
    setAskNext(false);
    setOverview(true);
  };
  const waysNow = useWays({
    kept: keptWays, keep: keepWays, state, lines, refreshed, ctx: panel, nav,
    open: (way, step) => { takeWay(way); setWayAsk(step === null ? null : { key: stepKey(step), n: Date.now() }); },
    start: (way, step) => { takeWay(way); setSheet(step); }
  });
  useEffect(() => {
    const had = nav === null ? undefined : keptWays.find((w) => w.target === nav.target);
    if (nav !== null && had !== undefined && wayDiffers(had, nav)) keepWays(withWay(keptWays, { ...wayOfNav(nav, Date.now()), saved: had.saved }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the running way changes
  }, [nav]);

  /* -- „Sprawdź, co wiesz" und „Uzupełnij luki" (wie im Krajobraz, `selfCheck.ts`): jede Kernfrage der Orte genau einmal ------- */
  const placeIds = useMemo(() => new Set(world.places.keys()), [world]);
  const runOnce = (title: string, list: readonly Card[]) => {
    const free = list.filter((c) => !(progress?.suspended.has(c.key) ?? false));
    if (free.length === 0) { setNote(SC.checkNone); return; }
    setNote(null);
    setRunning({ kind: 'cards', key: `check:${Date.now()}`, source: { plan: readPlan(free, { mode: 'once', order: 'general', pick: 'next' }), cards, title } });
  };
  const checkAll = () => { setMode('gaps'); runOnce(SC.checkTitle(baseName), selfCheckCards(cards, placeIds)); };
  const fillGaps = gapsNow.gaps.size === 0 ? null : () => runOnce(SC.fillTitle(baseName), fillCards(cards, gapsNow.gaps, gapsNow.checked, Date.now().toString(36)));
  /* Die Liste aller Orte (für die Tastatur): erst beim Öffnen gebaut. */
  const [listOpen, setListOpen] = useState(false);

  /*
    -- Was sich seit dem letzten Zeigen änderte (wie im Krajobraz, `landscapeShown.ts`; je Lernendem, Baza und Widok) -------------
    Kommt der Lernende zurück (nach einer Erzählung, Karten, einem Durchgang, dem Laden), spielt die Karte den Unterschied ab —
    mit den Punkten, die seither kamen (nur mit Nagrody); ändert sich etwas, während sie zu sehen ist: dasselbe ohne Punkte. Beim
    ersten Mal steigen die Säulen nur auf. Gezeichnet in `WorldPillars` (Zeitplan: `wmViews.ts`).
  */
  /* Im Vollbild erst, wenn die Karte zu sehen ist (nicht hinter dem Abschluss oder einem anderen Teil): dann spielt sie, was sich änderte. */
  /* Im Vollbild, sobald die Karte zu sehen ist — auch unter der Seite des Weges (sie deckt nur den unteren Rand): dann spielt sie, was sich änderte. */
  /* Nicht zu sehen, solange ein eben beendeter Teil noch auf seine Folie wartet (sonst merkte sich die Karte den neuen Stand, bevor sie ihn zeigt). */
  /*
    2026-11-12 (Eigentümer: „die Statistik gleich, als Tafel über der ganzen Karte; was sich änderte, spielt eine halbe bis eine
    Sekunde, nachdem sie zu ist") — die Karte ist schon unter der Tafel zu sehen, aber ANGEHALTEN auf dem Stand davor
    (`playHeld`, WorldPillars `hold`): der gemerkte Stand bleibt der alte, bis die Tafel zu ist; dann fliegt, was sie brachte,
    zur Karte (WorldFlight.tsx), und die Karte spielt nach PLAY_AFTER_MS. Endet ein Teil, deckt die Tafel schon im selben Bild
    (`pendingFin`) — kein Aufblitzen der Karte davor.
    2026-12-23 (STORY, W13) — there is no slide any more: `pendingFin` holds the map only for the frame in which a part ends; then the
    map plays at once (after PLAY_AFTER_MS) what the part changed, where it changed.
  */
  const pendingFin = running === null && finSnap.current !== null;
  /*
    2026-11-14 (Eigentümer: „am Ziel soll von selbst eine Animation kommen und der Weg zu Ende sein") — IST DER WEG AM ZIEL (nichts
    mehr zu tun, keine Tafel mehr offen), endet er von selbst: über der Karte steigt die Fahne mit dem Namen des Ziels auf, die
    Navigation ist aus. Nicht von selbst: ein Weg mit übersprungenen Schritten (dort lassen sie sich nachholen).
  */
  const celebrateRef = useRef<(kind: 'place' | 'section', id: string) => void>(() => undefined);
  const [arrival, setArrival] = useState<{ readonly name: string; readonly id: number } | null>(null);
  useEffect(() => {
    if (tt === null || tt.upcoming.length > 0 || running !== null || pendingFin) return;
    if (tt.done.some((x) => skippedSet.has(stepKey(x)))) return;
    setArrival({ name: nameOf(tt.target), id: Date.now() });
    window.setTimeout(() => celebrateRef.current('place', tt.target), PLAY_AFTER_MS);
    setGoalDone(null);
    setNav(null);
    setAskNext(false);
    setOverview(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur, wenn der Weg am Ziel ist und nichts mehr darüber liegt
  }, [tt, running, pendingFin]);
  useEffect(() => {
    if (arrival === null) return undefined;
    const id = window.setTimeout(() => setArrival(null), 4200);
    return () => window.clearTimeout(id);
  }, [arrival]);
  const playHeld = pendingFin;
  /* 2026-12-23 (STORY) — also while a story's scene has given way: she walks over the map, and it plays what her question changed. */
  const mapShown = (running === null || walking) && rgData !== null && (full === null || fullTab !== 'points') && gateOpen;
  /* 2026-11-10 (Eigentümer: „die Kamera fährt zum ersten Schritt, dann zum zweiten …") — sobald die Karte zu sehen ist, gleitet sie zum jetzigen Schritt. */
  const isWon = useCallback((id: string): boolean => state.places.get(id)?.conquered === true, [state]);
  const nowStep = tt?.upcoming[0];
  const nowKey = nowStep === undefined ? null : stepKey(nowStep);
  /*
    2026-12-23 (STORY, W20; WORKBENCH-ORDER.md C.5.2 "the map stays where it is") — back from a place the camera stands where it stood
    and the consequences play there; the way's next step is offered by the way card, not by a flight. The glide stays for the map that
    opens and for a step that changes while one is on the map.
  */
  const leftMap = useRef(false);
  useEffect(() => { if (running !== null && !walking) leftMap.current = true; }, [running, walking]);
  useEffect(() => {
    if (!mapShown || walking || nowStep === undefined) return;
    if (leftMap.current) { leftMap.current = false; return; }
    const th = stepThing(nowStep, lines, isWon);
    if (th.section !== null) mapRef.current?.glide('section', th.section); else if (th.place !== null) mapRef.current?.glide('place', th.place);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur, wenn ein anderer Schritt dran ist oder die Karte wieder zu sehen ist
  }, [nowKey, mapShown]);
  /* Something asked for while the map was away goes through as soon as it is shown. */
  useEffect(() => {
    const ask = pendingShow.current;
    if (!mapShown || ask === null) return;
    pendingShow.current = null;
    mapRef.current?.show(ask.kind, ask.id);
  }, [mapShown]);
  const back = useRef(true);
  if (!mapShown) back.current = true;
  const shownStore = shownKey(lib.libraryId, `world:${viewKey}`, learner === null ? 'me' : holderKey(learner.holder));
  const shownMem = useRef<{ key: string; state: ShownState | null } | null>(null);
  if (shownMem.current === null || shownMem.current.key !== shownStore) { shownMem.current = { key: shownStore, state: readShown(shownStore) }; back.current = true; }
  const shownNow = useMemo(() => new Map([...state.places].map(([id, ps]) => [id, shownOfPlace(ps)] as const)), [state]);
  const pointsRules = useMemo(() => rewards ?? rewardsFor(lib.docs('reward'), null, lib.settings().rewards ?? null).rules, [rewards, lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  /*
    Step 3 · 3 — haben sich die Stufen seit der letzten Meldung dieses Lernenden geändert (die Baza, ein anderes Gerät, eine
    neue Weltkarte), zählt der Dienst die fälligen Karten neu — sonst stünde bis zur nächsten Wiederholung die alte Zahl.
  */
  const dueKey = JSON.stringify([eff.levels, eff.rules]);
  useEffect(() => {
    if (learner === null) return;
    const mark = `cg-wm2-due:${lib.libraryId}:${holderKey(learner.holder)}`;
    let was: string | null = null;
    try { was = localStorage.getItem(mark); } catch { /* ohne Speicher: jedes Mal */ }
    if (was === dueKey) return;
    try { localStorage.setItem(mark, dueKey); } catch { /* ohne Speicher */ }
    void lib.cards().then((r) => reportDueFor(lib, r.cards, learner, rename), () => undefined);
  }, [learner, lib, dueKey, rename]);
  const rw = useRewards(learner, pointsRules, { rename, progress });
  const events = rw.state?.events ?? null;
  /*
    2026-12-19 — „DO PRZECZYTANIA” ON THE RESULT: conquest (the answers via `run:<id>`), training (`learn:`) and revision (`review:`) —
    rebuilt from the stored answers of the part (its time window); the self-check (`check:`) keeps its own summary.
  */
  const finReading = useMemo((): ReadAnswer[] => {
    if (finished === null || progress === undefined) return [];
    const { snap, end } = finished;
    const kind = snap.kind === 'run' ? 'run' : snap.kind === 'cards' && /^(learn|review):/.test(snap.key) ? 'cards' : null;
    if (kind === null) return [];
    const out: ReadAnswer[] = [];
    for (const a of progress.answers.values()) {
      if (a.at < snap.at || a.at > end + 1000 || a.lead !== undefined || !snap.bands.has(a.key)) continue;
      if (kind === 'run' && !(a.via ?? '').startsWith('run:')) continue;
      out.push(a);
    }
    return out;
  }, [finished, progress]);
  const finHasReading = useMemo(() => finReading.length > 0 && missedUnits(finReading, cards).length > 0, [finReading, cards]);
  const orderIndex = useMemo(() => new Map(world.order.map((id, i) => [id, i] as const)), [world]);
  const playSeq = useRef(0);
  const playback = useMemo((): WorldPlayback | null => {
    if (!mapShown || learner === null) return null;
    const was = shownMem.current?.state ?? null;
    if (was === null) {
      playSeq.current += 1;
      return { id: playSeq.current, kind: 'first', before: new Map(), conquered: [], levelled: [], reviewed: [], opened: [], lowered: [], moved: [], fresh: [...shownNow.keys()], points: new Map(), rest: 0 };
    }
    const kind: WorldPlayback['kind'] = back.current ? 'return' : 'live';
    const { any, ...d } = diffPlaces(was.topics, shownNow, shortId);
    /* Punkte nur, wo sie zählen (die Läufe hier zeigen sie): je Ort über die Karte der Antwort, der Rest als eine Summe. */
    const placeIndex = (k: string): number | undefined => { const p = world.cardPlaces.get(k)?.[0] ?? (rename === undefined ? undefined : world.cardPlaces.get(rename(k))?.[0]); return p === undefined ? undefined : orderIndex.get(p); };
    const pts = kind === 'return' && rewards !== null && events !== null ? pointsSince(events, was.at, placeIndex) : null;
    const points = new Map<string, number>();
    for (const [i, n] of pts?.byTopic ?? []) { const id = world.order[i]; if (id !== undefined) points.set(id, n); }
    const rest = pts?.rest ?? 0;
    if (!any && points.size === 0 && rest === 0) return null;
    playSeq.current += 1;
    return { id: playSeq.current, kind, ...d, points, rest };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- der gemerkte Stand ändert sich nur nach dem Zeigen (unten)
  }, [mapShown, shownNow, events, learner, playHeld]);
  /* Gezeigt ist gezeigt: der Stand von jetzt wird der letzte (gleich gespeichert — auch wenn er gleich weitergeht). Unter der Tafel noch nicht. */
  useEffect(() => {
    if (!mapShown || playHeld || learner === null) return;
    const now: ShownState = { v: 1, at: Date.now(), topics: Object.fromEntries([...shownNow].map(([id, s]) => [shortId(id), packPlace(s)])), pieces: [] };
    shownMem.current = { key: shownStore, state: now };
    back.current = false;
    keepShown(shownStore, now);
  }, [mapShown, shownNow, shownStore, learner, playHeld]);
  /* Das zuletzt errechnete Abspielen bleibt, bis die Karte es nimmt (sie beginnt erst, wenn sie ihre Farben kennt). */
  const lastPlay = useRef<WorldPlayback | null>(null);
  if (!mapShown) lastPlay.current = null;
  else if (playback !== null) lastPlay.current = playback;
  /* Die Punkte in der Luft: so viel tiefer steht der Zähler oben, bis sie ankommen (ein kleiner Speicher, wie im Krajobraz). */
  const held = useMemo(() => holdStore(), []);
  const pb0 = lastPlay.current;
  if (pb0 !== null && pb0.id !== held.forId()) held.prime(pb0.id, pb0.kind === 'return' ? [...pb0.points.values()].reduce((s, n) => s + n, 0) + pb0.rest : 0);
  const [won, setWon] = useState<{ readonly names: readonly string[]; readonly points: number } | null>(null);
  const [replayUntil, setReplayUntil] = useState(0);
  /* 2026-12-26 (owner: "the animation should be a small firework to show the victory", rule W10) — once where something was finished. */
  const [bursts, setBursts] = useState<readonly Burst[]>([]);
  const burstAt = useRef(new Map<string, number>());
  const burstN = useRef(0);
  const burstWait = useRef<readonly ['place' | 'section', string] | null>(null);
  const coveredNow = useRef(covered);
  coveredNow.current = covered;
  useEffect(() => {
    const w = burstWait.current;
    if (covered || w === null) return undefined;
    burstWait.current = null;
    const id = window.setTimeout(() => celebrateRef.current(w[0], w[1]), PLAY_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [covered]);
  const celebrate = (kind: 'place' | 'section', id: string) => {
    const now = performance.now();
    if (!burstsWanted() || now - (burstAt.current.get(id) ?? -Infinity) < 4000) return;
    /* The arena or a part still lies over the map: when the map is seen again. */
    if (coveredNow.current) { burstWait.current = [kind, id]; return; }
    const box = mapBoxRef.current?.getBoundingClientRect();
    if (box === undefined || box.width === 0) return;
    burstAt.current.set(id, now);
    /* Out of the picture: the middle of the map. */
    const at = () => {
      const on = mapRef.current?.spot(kind, id) ?? null;
      return on !== null && on.x > box.left && on.x < box.right && on.y > box.top && on.y < box.bottom ? on : { x: box.left + box.width / 2, y: box.top + box.height * 0.4 };
    };
    const b: Burst = { id: burstN.current += 1, at };
    setBursts((l) => [...l, b]);
    window.setTimeout(() => setBursts((l) => l.filter((x) => x !== b)), BURST_MS);
  };
  const onPlayback = (e: PlayEvent) => {
    if (e.kind === 'start') { held.prime(e.id, 0); held.set(e.points); return; }
    if (e.kind === 'points') { held.set(held.get() - e.n); return; }
    if (e.kind === 'end') { held.set(0); if (lastPlay.current?.kind === 'return') setReplayUntil(Date.now() + REPLAY_MS); return; }
    e.places.slice(0, 3).forEach((id) => celebrate('place', id));
    const pts = e.places.reduce((s, id) => s + (lastPlay.current?.points.get(id) ?? 0), 0);
    setWon({ names: e.places.map((id) => world.places.get(id)?.label ?? id), points: pts });
  };
  celebrateRef.current = celebrate;
  useEffect(() => {
    if (replayUntil === 0) return undefined;
    const id = window.setTimeout(() => setReplayUntil(0), Math.max(0, replayUntil - Date.now()));
    return () => window.clearTimeout(id);
  }, [replayUntil]);
  /*
    Die Masse der Karte für die Abzeichen der Erkundung (wie im Krajobraz, `mapMeasures.ts`): eroberte Farbflächen, der Anteil
    eroberter Orte, Tage ohne Überfälliges. Ein eben erreichtes Abzeichen bekommt sein Datum beim Lernenden.
  */
  const fpOf = useMemo(() => new Map(cards.map((c) => [c.key, c.fingerprint] as const)), [cards]);
  useEffect(() => {
    if (!mapShown || learner === null) return undefined;
    const id = window.setTimeout(() => {
      let conquered = 0;
      /* 2026-12-26 — a badge is stored where a class reads it: it counts what is won in this world by itself (`model/marks.ts`). */
      const counts = (id: string): boolean => state.places.get(id)?.conquered === true && (model.state === null || model.wonHere(id));
      for (const id of state.places.keys()) if (counts(id)) conquered += 1;
      const m = {
        regions: (rgData?.map.regions ?? []).filter((r) => r.towers.every(counts)).length,
        map: state.places.size === 0 ? 0 : Math.floor((100 * conquered) / state.places.size),
        clean: cleanDays(cards, (key) => learner.marks(key, fpOf.get(key), rename), Date.now(), learner.spacing)
      };
      keepMapMeasures(lib.libraryId, learner.holder, m);
      if (rewards === null) return;
      const add = freshAwards(rewards, m, awardsOf(learner.progress.values), Date.now());
      if (Object.keys(add).length > 0) void learner.keepAwards(add).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapShown, state, learner, rewards]);

  /* 2026-12-25 (W8, the owner: "the path or the tower, that is one step … a blinking red") — the running way's next step on the map. */
  const wayStep = useMemo(() => { const s = tt?.upcoming[0]; return s === undefined ? null : stepThing(s, lines, isWon); }, [tt, lines, isWon]);
  /* The roads of the running way: shown as the route of the map while nothing else is chosen. */
  const wayRoute = useMemo(() => (navPlan === null ? null : [...routeFocus(navPlan, state, lines).remaining]), [navPlan, state, lines]);
  /*
    2026-12-25 (the owner: "every time I click a part, a path proposing to learn it this way … I must really see the selected path or the
    selected tower") — THE STEP PICKED IN THE STRIP on the map: its tower ringed (its road chosen), the way up to it, framed above the
    strip (MapView `wayPick`). Nothing picked: a saved way opened in the house, else the plain way.
  */
  const [wayPicked, setWayPicked] = useState<PlanStep | null>(null);
  const wayPick = useMemo((): MapWayPick | null => {
    if (wayPicked === null || tt === null) return waysNow.preview;
    const th = stepThing(wayPicked, lines, isWon);
    return { key: `step:${stepKey(wayPicked)}`, route: wayUpTo(wayRoute ?? [], tt.upcoming, wayPicked, lines), place: th.place !== null && world.places.has(th.place) ? th.place : null, section: th.section, name: stepName(wayPicked, panel).chip };
  }, [wayPicked, tt, wayRoute, lines, world, waysNow.preview]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fullOf, setFullOf] = useState<string | null>(null);
  const [repeatAt, setRepeatAt] = useState(keptRepeatAt);
  const homePool = useMemo(() => homeRepeatPool(state), [state]);

  /*
    2026-12-23 (STORY, W13) — WHAT WAS MISSED STAYS AT ITS TOWER: the answers of the last part that were wrong, to read in the tower's
    panel (where they happened), until the next part begins — never a page over the map.
  */
  const readingAt = (id: string): ReactNode => {
    if (!finHasReading) return null;
    const here = finReading.filter((a) => (world.cardPlaces.get(a.key) ?? []).includes(id));
    return here.length === 0 || missedUnits(here, cards).length === 0 ? null : <div className="cg-wm-missed" data-world-missed={id}><ReadingList lib={lib} cards={cards} answers={here} learner={learner} /></div>;
  };
  /*
    -- 2026-11-24 — DIE MODI DER KARTE (`mapMode.ts`, `modes/`): wer gerade bestimmt, was die Karte zeigt und was ein Klick tut. -----
    Der Stand des Lernenden lebt hier; was davon auf die Karte geht, sagt `learnerMode`. Jede andere Lage ist ein eigener Modus.
  */
  /* FÜHREND (Tryb prowadzony, die Lehrerin): die Klassen im Menü, der Stand der Karte geht hinaus, die Leiste „Na żywo". */
  const followHost = useFollowHostMode({ lib, me: leadMe, following, viewKey, state: { chosen, mode: shownMode, slice: NO_SLICE }, quiet: sel.active });
  /* GEFÜHRT: Modus, Gewähltes und Ausschnitt von der Lehrerin (nichts davon wird hier gemerkt). */
  const [focusOn, setFocusOn] = useState<{ readonly kind: string; readonly id: string; readonly at: number } | null>(null);
  const followViewM = useFollowViewMode((map) => {
    if ((WORLD_MODES as readonly string[]).includes(map.mode)) setModeNow(map.mode as WorldMode);
    setFocusOn(map.chosen === null ? null : { kind: map.chosen.kind, id: map.chosen.id, at: map.at });
  }, () => mapRef.current?.fit());
  /*
    2026-12-07 (Tryb prowadzony, „ab hier selbst") — die Lehrerin hat den Weg an IHRER Folie für alle geöffnet: hier öffnet er sich
    als eigener Lauf (eigene Antworten, vor und zurück), einmal je Meldung. Schliesst man ihn, ist man auf der eigenen Karte.
  */
  const followRun = useFollowView()?.run ?? null;
  useEffect(() => {
    if (followRun === null) return;
    const given = findFlow(followRun.flow);
    if (given === undefined) return;
    const flow = resolveFlow(given, findFlow);
    setNote(null);
    setRunning({ kind: 'story', key: `follow:${flow.id}:${followRun.at}`, flow, jump: { step: followRun.step, at: Date.now() } });
  }, [followRun?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const author = useAuthorMode({ writes, world, lines, geometry: rgData?.island.geometry ?? null, nameOf, t });
  /* Die Knöpfe über einem gewählten Turm und am Start. */
  const buttons = learnerButtons({ bs: state, state, lines, t, nameOf, act, levelsCount: eff.levels, levels, conquerFully: setFullOf, homePool, repeatAt, setRepeatAt, startTour: () => mapRef.current?.tour() });

  /* Was gerade läuft (eine Erzählung, ein Durchgang, Karten): ohne Vollbild statt der Karte, im Vollbild als eigener Teil. */
  /* Mit Navigation gleich der Weg (im selben Zug, sonst blitzte die Karte einen Augenblick auf). */
  /*
    2026-12-21 (Eigentümer: „not with the knowness that is saved for me") — WER DIE KLASSE FÜHRT, spielt ihr die Erzählung von Grund auf:
    ohne seine gemerkte Stelle, seine Werte und sein Können, und nichts davon ändert sich. Entschieden beim Öffnen der Erzählung (`key`) —
    wer mitten in einer beginnt oder aufhört zu führen, verliert seine Stelle nicht.
  */
  const forClass = useRef<{ key: string; on: boolean }>({ key: '', on: false });
  if (running?.kind === 'story' && forClass.current.key !== running.key) forClass.current = { key: running.key, on: followHost.lessonLink !== null };
  const backToMap = () => { if (tt !== null) setAskNext(true); setRunning(null); followHost.backOnMap(); };
  /* The stage's ‹ / Esc / browser Back on the run: the same as its own way back (a skipped step stays skipped). */
  /*
    2026-12-23 (Z6, C.5.1 "going out is the same way back") — out of a laboratory: the bench shrinks into its building (STEP_MS), then
    the camera goes back to where it stood before the approach, while the building takes its new stage. Nothing when it was not approached.
  */
  runOut.current = () => {
    if (running === null) return;
    const lab = running.kind === 'lab';
    setDefence(null);
    backToMap();
    if (lab) window.setTimeout(() => mapRef.current?.retreat(), STEP_MS);
  };
  /* 2026-12-22 (STAGE) — a place of the world entered from the map (or opened by its address): the bench, the story, the lesson. */
  /*
    2026-12-23 (STORY, WORKBENCH-ORDER.md C.3/C.6) — A STORY HAPPENS IN THE MAP. Touching her, the camera goes down to her and her story
    grows out of her; every scene stands at the tower (or laboratory) its step names (`play/storyWalk.ts`). Between two scenes at
    different places the scene gives way into her (the stage's `give`), the map is the picture and plays what the answer changed (the
    tower's light), she walks on with the camera to the next place (`MapView.lead`, ≤ TRAVEL_MS), and the next scene grows out of it.
    A tap ends a leg at once; reduced motion: soft changes and a cut; off: none. Coming out, she waits where her story left her.
  */
  const labIdSet = useMemo(() => new Set(lib.docs('worksheet').map((d) => d.id)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const her = useRef<{ readonly story: string; readonly at: ScenePlace | null; readonly asked: boolean } | null>(null);
  const clearLeg = () => { for (const id of legTimers.current) window.clearTimeout(id); legTimers.current = []; legSkip.current = null; };
  /*
    2026-12-24 (owner: "going to the next slide it should be fluent, without showing the map a second time") — between two scenes the
    story stays on the screen: she and the camera are at the next place at once, under the next scene (no giving way, no walk over the
    map). Coming out, the map stands where her story is now.
  */
  /* 2026-12-25 (owner: "the speaker, the 3D models should stay at the same place, not travel through the map") — between two scenes
     she does not go anywhere: she stands where she was touched (held by her story, `lead(story, null)`) until it closes. */
  const walkLeg = () => { clearLeg(); };
  const sceneFor = (story: string) => (e: { readonly step: string | null; readonly links: Links; readonly ended: boolean }) => {
    const next = sceneOf(e.links, (id) => world.places.has(id), (id) => labIdSet.has(id));
    const asked = e.links.groups.length > 0;
    const was = her.current;
    if (was === null || was.story !== story) {
      /* Opened from a list or a panel: she stops where she is while her story runs (2026-12-25: she never travels to its places). */
      her.current = { story, at: next, asked };
      if (next !== null) mapRef.current?.lead(story, null);
      return;
    }
    if (next === null || samePlace(was.at, next)) { if (asked && !was.asked) her.current = { ...was, asked }; return; }
    her.current = { story, at: next, asked };
    walkLeg();
  };
  /* A tap ends what moves between two places (a leg of a story, the pause of a defence) — and is then not also a click. */
  useEffect(() => {
    const tap = () => {
      const skip = legSkip.current;
      if (skip === null) return;
      legSkip.current = null;
      skip();
      const swallow = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), SKIP_CLICK_MS);
    };
    window.addEventListener('pointerdown', tap, true);
    return () => window.removeEventListener('pointerdown', tap, true);
  }, []);
  /*
    The story's place closed: no leg goes on (she waits at her last place); the next story starts afresh. Did her story end at a
    laboratory (its last scene, in the author's words, calls the learner in), the laboratory's own panel stands open where she waits: going
    closer is entering it (its stage address, `lab:<id>`), as from anywhere on the map.
  */
  useEffect(() => {
    if (running?.kind === 'episode') return;
    const last = her.current?.at ?? null;
    clearLeg();
    setWalking(false);
    her.current = null;
    if (running === null) {
      openFrom.current = null;
      /* 2026-12-24 (owner: "she travels the whole time … she never stays at the tower") — out of her story she walks on from where she is. */
      mapRef.current?.lead(null, null);
      /* Once the history is back from her story's place: else its late step back would take the panel's own step again. */
      if (last?.kind === 'lab') { const lab = last.id; afterStageBack(() => mapRef.current?.open('lab', lab, true)); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Wechsel dessen, was läuft
  }, [running]);
  /* The defence: the next tower after the colour came back at the last one (a tap goes on at once); ‹ or Zakończ ends it. */
  useEffect(() => {
    if (defence === null || running !== null) return undefined;
    const stop = defence.stops[defence.at];
    if (stop === undefined) { setDefence(null); return undefined; }
    const go = () => {
      legSkip.current = null;
      const list = cardsOf(stop.cards);
      if (list.length === 0) { setDefence({ ...defence, at: defence.at + 1 }); return; }
      if (stop.tower !== null) { openFrom.current = { at: mapRef.current?.spot('place', stop.tower) ?? null, camera: motionLevel() === 'full' }; mapRef.current?.glide('place', stop.tower); }
      setRunning({ kind: 'cards', key: `review:${defence.id}:${defence.at}`, source: { plan: readPlan(list, { mode: 'once', order: 'random', pick: 'weighted' }), cards, title: stop.tower === null ? defence.title : nameOf(stop.tower), review: true, scope: state } });
    };
    if (defence.at === 0 || motionLevel() === 'off') { go(); return undefined; }
    const id = window.setTimeout(go, PLAY_AFTER_MS + DEFENCE_PAUSE_MS);
    legSkip.current = () => { window.clearTimeout(id); go(); };
    return () => { window.clearTimeout(id); if (legSkip.current !== null) legSkip.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- der nächste Turm, wenn der letzte zu Ende ist
  }, [defence, running]);
  /*
    2026-12-23 (Z6) — A PLACE'S DOCUMENT IS READ ONCE PER STATE OF THE BASE. Read anew at each render, the story's player got a new
    episode each time, saved her place each time, and that save rendered the world again: a loop at frame rate (the map drew under the
    story, her walk stalled). The players guard against it as well (`EpisodePlayer`).
  */
  const placeDocs = useMemo(() => new Map<string, unknown>(), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const placeDoc = <T,>(key: string, read: () => T): T => { if (!placeDocs.has(key)) placeDocs.set(key, read()); return placeDocs.get(key) as T; };
  const toneOf = (id: string): number | null => (modelState === null ? null : guardianTone(modelState.towers.get(id), modelState.now));
  const placeNode = (r: Running, close: () => void, main = true): ReactNode => {
    if (r.kind === 'lab') {
      const d = lib.docs('worksheet').find((x) => x.id === r.id);
      return d === undefined ? <p className="wk-note" data-world-running="lab-missing">{t('cogitaWorld.map.empty')}</p>
        : <div className="cg-ls-run" data-world-running="lab" data-world-running-lab={r.id}><WorksheetRun worksheet={placeDoc(`worksheet:${d.id}`, () => readWorksheet(d.id, d.data))} mode="learn" learner={learner} workshop={isWorkshop(labStages?.stages.get(r.id) ?? 0)} onClose={close} /></div>;
    }
    if (r.kind === 'episode') {
      const e = placeDoc(`episode:${r.id}`, () => episodesOf(lib).find((x) => x.id === r.id));
      /* 2026-12-24 (MAP-USE-ORDER §8.1) — the ending of a region's story waits for its towers and its laboratory (the map says for what). */
      const waits = mapRef.current?.storyWaits(r.id) ?? null;
      /* 2026-12-26 (D6) — an address to a lesson-only story, opened by a learner: one sentence and the way back. */
      if (e !== undefined && !writes && needsTeacher(storyUse(lib, e), pathMode === 'lesson')) return <div className="cg-ls-run" data-world-running="episode" data-world-running-episode={r.id}><WithTeacherOnly onBack={close} backLabel={t('cogitaWorld.panel.mapShort')} /></div>;
      return e === undefined ? null : <div className="cg-ls-run" data-world-running="episode" data-world-running-episode={r.id}><EpisodePlayer episode={e} mode="learn" learner={learner} onClose={close} endingWaits={waits === null ? null : { text: waits }} {...(main ? { inWorld: true, onScene: sceneFor(e.id) } : {})} /></div>;
    }
    if (r.kind === 'lesson') {
      const d = lib.docs('classsession').find((x) => x.id === r.id);
      return d === undefined ? null : <div className="cg-ls-run" data-world-running="lesson" data-world-running-lesson={r.id}><Presenter session={placeDoc(`session:${d.id}`, () => readClassSession(d.id, d.data))} mode="learn" learner={learner} onClose={close} /></div>;
    }
    if (r.kind === 'story') return <div className="cg-ls-run" data-world-running="story" data-world-running-flow={r.flow.id}><FlowPlayer key={r.key} flow={r.flow} content={contentOfLibrary(lib, cards)} learner={learner} onClose={close} backLabel={t('cogitaWorld.panel.mapShort')} jumpTo={r.jump} fresh={r.fresh === true} gate={false} endToClose /></div>;
    if (r.kind === 'run') return learner === null ? null : <div className="cg-ls-run" data-world-running="run"><RunArena dark={mapRef.current?.night() ?? dark} tone={toneOf(r.place)} reached={state.places.get(r.place)?.level ?? 0} lib={lib} learner={learner} place={r.place} name={world.places.get(r.place)?.label ?? r.place} cards={cardsOf(state.places.get(r.place)?.cards ?? world.places.get(r.place)?.cards ?? [])} onClose={close} /></div>;
    return <div className="cg-ls-run" data-world-running={r.key.split(':')[0]}><RevisionRun key={r.key} lib={lib} learner={learner} source={r.source} onClose={close} backToMap={close} onDone={close} doneNow headless /></div>;
  };
  const runNode: ReactNode = running === null ? null
    : running.kind === 'lab' || running.kind === 'episode' || running.kind === 'lesson' ? <Suspense fallback={null}>{placeNode(running, backToMap)}</Suspense>
    : running.kind === 'story' ? (
      /* Die Karte hat die Fahrkarte geprüft: der Spieler sperrt nicht noch einmal (an Umsteigeorten steigt man mitten ein). */
      <div className="cg-ls-run" data-world-running="story" data-world-running-flow={running.flow.id}>
        {/* 2026-11-24 (Tryb prowadzony) — auch während einer Erzählung: wie viele geantwortet haben, „Pokaż wyniki". */}
        {followHost.runBar}
        <FlowPlayer key={running.key} flow={running.flow} content={contentOfLibrary(lib, cards)} learner={forClass.current.on ? null : learner} onClose={backToMap} backLabel={t('cogitaWorld.panel.mapShort')} jumpTo={running.jump} fresh={running.fresh === true} gate={false} endToClose {...(followHost.lessonLink === null ? {} : { lesson: followHost.lessonLink })} />
      </div>
    ) : running.kind === 'run' && learner !== null ? (
      <div className="cg-ls-run" data-world-running="run">
        <RunArena dark={mapRef.current?.night() ?? dark} tone={toneOf(running.place)} reached={state.places.get(running.place)?.level ?? 0} lib={lib} learner={learner} place={running.place} name={world.places.get(running.place)?.label ?? running.place} cards={cardsOf(state.places.get(running.place)?.cards ?? world.places.get(running.place)?.cards ?? [])} onClose={backToMap} />
      </div>
    ) : running.kind === 'cards' ? (
      <div className="cg-ls-run" data-world-running={running.key.split(':')[0]}>
        {/* 2026-11-10 — zu Ende: gleich zurück zur Karte (keine Seite „fertig"). */}
        <RevisionRun key={running.key} lib={lib} learner={learner} source={running.source} onClose={() => { pendingRefresh.current = null; setDefence(null); backToMap(); }} backToMap={() => { setDefence(null); backToMap(); }}
          onDone={() => { markRefreshed(); if (defence !== null && running.key.startsWith(`review:${defence.id}:`)) setDefence({ ...defence, at: defence.at + 1 }); backToMap(); }} doneNow headless />
      </div>
    ) : null;
  /*
    2026-11-14 (Eigentümer: „ein Fortschrittsbalken zeigt, wo wir stehen; alles soll überspringbar sein") — ÜBER DEM LAUFENDEN
    SCHRITT eines Weges (auch ohne Vollbild): „Schritt n von m", was es ist, der Balken des Weges und „Pomiń" (der Schritt endet
    gleich, ohne Tafel; die Kette zeigt ihn mit ↷). Den Fortschritt im Schritt zeigt der Schritt selbst (Karten, Folien).
  */
  const partBanner: ReactNode = runNode === null || wayPart === null || tt === null ? null : (
    <p className="cg-wm-partbanner" data-world-part={wayPart.n}>
      <PartIcon kind={wayPart.kind} />
      <span className="cg-wm-partn">{t('cogitaWorld.way.partOf', { n: wayPart.n, all: wayPart.all })}</span>
      <span className="cg-wm-parttext">{wayPart.text}</span>
      {learner !== null && <button type="button" className="wk-btn wk-btn-line is-small cg-wm-partskip" title={t('cogitaWorld.way.skipSays')}
        onClick={() => { finSnap.current = null; skipStep(wayPart.key); setRunning(null); }} data-world-part-skip={wayPart.key}>{t('cogitaWorld.way.skip')} ↷</button>}
      <span className="cg-wm-partbar" ref={(el) => { if (el !== null) el.style.setProperty('--done', String(wayPart.all === 0 ? 0 : (wayPart.n - 1) / wayPart.all)); }} aria-hidden="true" />
    </p>
  );
  const doneKeys = tt === null ? [] : tt.done.map(stepKey);
  const just = new Set(lastDone === null ? [] : doneKeys.filter((k) => !lastDone.has(k)));
  const closeWay = () => { setAskNext(false); setOverview(false); };
  /*
    2026-12-26 (owner: "directly after fulfilling one thing, there should be the next thing shown … automatically … an animation what we have
    done and where we are going, and then it should start the next step") — THE WAY GOES ON BY ITSELF: a step of the way just ended and the
    plan knows it: a firework where it was finished and its name (LEG_WON), then the next step on the map and in the strip (LEG_GO), then it
    begins, whatever kind it is. "Start" begins it at once; "Stay on the map", a key, the wheel or a touch anywhere else stops it. Not after
    a step was only left or skipped, not at the goal (the arrival has its own), not while a class is led.
  */
  const [leg, setLeg] = useState<WayLeg | null>(null);
  const legOver = useRef<ReadonlySet<string> | null>(null);
  const legStop = useRef<() => void>(() => undefined);
  const fresh = tt === null || lastDone === null || !askNext ? [] : tt.done.filter((x) => just.has(stepKey(x)) && !skippedSet.has(stepKey(x)));
  const legNext = tt?.upcoming[0];
  const legKey = running !== null || attacking || !mapShown || pendingFin || learner === null || following || leadingNow || fresh.length === 0 || legNext === undefined ? ''
    : `${fresh.map(stepKey).join('|')}>${stepKey(legNext)}`;
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    if (legKey === '' || legNext === undefined || lastDone === null || legOver.current === lastDone) return undefined;
    const done = fresh[fresh.length - 1]!;
    const at = stepThing(done, lines, isWon);
    const won = done.kind === 'run' ? LEG_WON_TOWER : LEG_WON;
    const over = () => { legOver.current = lastDone; clear(); setLeg(null); };
    const stop = (e: Event) => {
      const el = e.target instanceof Element ? e.target.closest('.cg-wm-go, [data-world-leg-stay]') : null;
      if (el === null || (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ')) over();
    };
    const timers = [
      window.setTimeout(() => { if (at.place !== null) celebrate('place', at.place); }, PLAY_AFTER_MS),
      window.setTimeout(() => {
        setLeg({ phase: 'go', done, next: legNext });
        setWayAsk({ key: stepKey(legNext), n: Date.now() });
      }, won),
      window.setTimeout(() => { over(); if (document.hidden) return; closeWay(); goRef.current(legNext); }, won + LEG_GO)
    ];
    const clear = () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('pointerdown', stop, true);
      window.removeEventListener('keydown', stop, true);
      window.removeEventListener('wheel', stop, true);
    };
    window.addEventListener('pointerdown', stop, true);
    window.addEventListener('keydown', stop, true);
    window.addEventListener('wheel', stop, true);
    legStop.current = over;
    setLeg({ phase: 'won', done, next: legNext });
    return () => { clear(); setLeg(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one leg per step finished and next step
  }, [legKey]);
  /* A step clicked in the chain: the map marks it and frames it above the strip with the way up to it (`wayPicked` → MapView `wayPick`). */
  const wayOpen = overview || askNext;
  const wayCard: ReactNode = tt === null || running !== null ? null : wayOpen ? (
    <div className="cg-wm-waycard" data-world-next-page="">
      <NextView tt={tt} ctx={panel} rules={rulesSaid} just={askNext ? just : new Set()} card onPicked={setWayPicked} pick={wayAsk} home={waysNow.home} onSkip={(s) => skipStep(stepKey(s))} onRestore={(s) => restoreStep(stepKey(s))} order={navOrder} skipped={skippedSet} onUnskip={unskip}
        onGo={(s) => { if (leg === null) { setSheet(s); return; } legStop.current(); closeWay(); go(s); }} onPrepare={(s) => { closeWay(); prepareStep(s); }} direct={(s) => { const d = directOf(s); return d === null ? null : { label: d.label, go: () => { closeWay(); d.go(); } }; }}
        onMap={closeWay} onEnd={() => { pauseNav(); closeWay(); }} leg={leg} onStay={() => legStop.current()}
        arrived={null}
        more={(
          <details className="cg-wm-allparts" data-world-all-parts="">
            <summary title={t('cogitaWorld.map.fullPath')} aria-label={t('cogitaWorld.map.fullPath')}>≡</summary>
            <NavPanel tt={tt} ctx={panel} rules={rulesSaid} onGo={(s) => { closeWay(); go(s); }} onPrepare={(s) => { closeWay(); prepareStep(s); }} onEnd={() => { pauseNav(); closeWay(); }}
              onChoose={(place, section) => setNav((n) => (n === null ? n : { ...n, choices: new Map([...n.choices, [place, section]]) }))} />
          </details>
        )} />
    </div>
  ) : (
    <button type="button" className="cg-wm-waybar" onClick={() => setOverview(true)} data-world-way-open="">
      <PartIcon kind="target" /> {t('cogitaWorld.way.title', { name: nameOf(tt.target) })} · {t('cogitaWorld.nav.progress', { done: tt.done.length, all: tt.done.length + tt.upcoming.length })} ▴
    </button>
  );


  /*
    2026-12-22 (STAGE, W3/W6/W7/W14/W16) — ENTERING A THING OF THE WORLD. A laboratory: the camera goes calmly closer to its building,
    then the bench grows out of it (ONE setting reduces it to a soft change: `stageSettings.ts`; reduced motion = soft, off = none). A
    story or a lesson of the map: the same place over the map. An address (`#/…/swiat/<view>/wieza/<id>`, short `tower:<id>`) opens
    the same place — as a detour above whatever runs (the bench waits as it was), or entered from the map.
  */
  const enterThing = (kind: WorldThing, id: string, how: 'enter' | 'detour' = 'enter', walker = false): boolean => {
    const into = (r: Running) => { setNote(null); if (how === 'detour' && running !== null) setDetour(r); else setRunning(r); };
    const stamp = Date.now();
    if (kind === 'lab') {
      if (!lib.docs('worksheet').some((d) => d.id === id)) return false;
      /* The calm approach (L6): the camera goes close to the building first, the place grows out of it where it lands. */
      if (how === 'enter' && running === null && labApproach() === 'approach' && motion === 'full') openFrom.current = { at: mapRef.current?.approach('lab', id) ?? null, camera: false };
      into({ kind: 'lab', key: `lab:${id}:${stamp}`, id });
      return true;
    }
    if (kind === 'story') {
      const ep = episodesOf(lib).find((e) => e.id === id);
      if (ep === undefined) return false;
      /*
        2026-12-23 (STORY, C.6) — TOUCHED ON THE MAP: the camera goes down to her (MapView) and travels with her to her story's first
        place (≤ TRAVEL_MS), and the first scene grows there (the stage's calm approach meanwhile; reduced motion: a soft change).
        2026-12-25 (owner: "the speaker … should stay at the same place"; "a fade out, fade in") — no camera, no walk: she stands where she
        was touched (held there by her story) and the story fades in over the map.
      */
      if (walker && how === 'enter' && running === null && (writes || !needsTeacher(storyUse(lib, ep), pathMode === 'lesson'))) {
        const flow = episodeFlowOf(lib, ep);
        const first = flow === null || flow.start === null ? null : sceneOf(walkModelOf(lib, ep, flow).linksOf(flow.start), (x) => world.places.has(x), (x) => labIdSet.has(x));
        if (first !== null) { her.current = { story: id, at: first, asked: false }; mapRef.current?.lead(id, null); }
        openFrom.current = { at: null, camera: false };
      }
      into({ kind: 'episode', key: `episode:${id}:${stamp}`, id });
      return true;
    }
    if (kind === 'lesson') { if (!lib.docs('classsession').some((d) => d.id === id)) return false; into({ kind: 'lesson', key: `lesson:${id}:${stamp}`, id }); return true; }
    if (kind === 'path') {
      const s = lines.sections.get(id);
      if (s === undefined) return false;
      if (how === 'detour' && running !== null) { const given = flowById.get(s.line) ?? findFlow(s.line); if (given === undefined) return false; into({ kind: 'story', key: `story:${given.id}:${stamp}`, flow: resolveFlow(given, findFlow), jump: null }); return true; }
      travel(id);
      return true;
    }
    const tower = world.places.has(id) ? id : byRef(id);
    if (tower === null || !world.places.has(tower)) return false;
    if (how === 'enter' && running === null) { showOnMap('place', tower); return true; }
    /* Help to a tower (C.5.7): its explanation path (the section leading to it), else its questions to learn. */
    const way = [...lines.sections.values()].find((x) => x.to === tower);
    const given = way === undefined ? undefined : flowById.get(way.line) ?? findFlow(way.line);
    if (given !== undefined) { into({ kind: 'story', key: `story:${given.id}:${stamp}`, flow: resolveFlow(given, findFlow), jump: null }); return true; }
    const list = cardsOf(state.places.get(tower)?.cards ?? world.places.get(tower)?.cards ?? []);
    if (list.length === 0) return false;
    into({ kind: 'cards', key: `learn:${stamp}`, source: { plan: readPlan(list, { mode: 'once', order: 'general', pick: 'next' }), cards, title: nameOf(tower) } });
    return true;
  };
  const enterRef = useRef(enterThing);
  enterRef.current = enterThing;
  const opener: PlaceOpener | null = onPick !== null || following ? null : (address, _from, how) => {
    const short = /^(tower|lab|story|lesson|path):(.+)$/.exec(address);
    if (short !== null) return enterRef.current(short[1] as WorldThing, short[2]!, how);
    const base = worldAddress.replace(/\/[^/]*$/, '');
    if (!address.startsWith(`${base}/`) && address !== base) return false;
    const tail = address.slice(base.length + 1).split('/').filter((x) => x !== '');
    const words = Object.entries(WORLD_WORDS) as [WorldThing, string][];
    const at = tail.findIndex((w) => words.some(([, x]) => x === w));
    if (at > 0 && tail[0] !== viewKey) return false;
    if (at < 0) { if (how === 'enter') setInStage(true); return tail.length === 0 || tail[0] === viewKey; }
    const kind = words.find(([, x]) => x === tail[at])![0];
    const id = tail[at + 1];
    return id === undefined ? false : enterRef.current(kind, decodeURIComponent(id), how);
  };
  useRegisterPlaces(opener);
  /* Opened by its address: the thing of the world at once (W16); ‹ leads to where it lies on the map. */
  const focusKey = focus === null ? '' : `${focus.kind}:${focus.id}:${focus.show === true ? 'show' : 'in'}`;
  const focusDone = useRef('');
  useEffect(() => {
    if (focus === null || focusDone.current === focusKey || !gateOpen) return;
    focusDone.current = focusKey;
    setInStage(true);
    if (focus.show === true && (focus.kind === 'lab' || focus.kind === 'story' || focus.kind === 'lesson')) mapRef.current?.open(focus.kind, focus.id);
    else if (focus.kind === 'tower') showOnMap('place', world.places.has(focus.id) ? focus.id : byRef(focus.id) ?? focus.id);
    else if (focus.kind === 'path') showOnMap('section', focus.id);
    else enterRef.current(focus.kind, focus.id, 'enter');
  }, [focusKey, gateOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-26 (COGITA-ORDER D1) — A TASK IN THE ADDRESS (`?go=`, `learnNext/worldGo.ts`: taken out of it at once), done once as soon as the map
    can be used (another one opens the map anew, `WorldScreen.tsx`): a short round of a region (nothing due there any more: the region itself), go on with a path, show a region.
  */
  const [goNow, setGoNow] = useState(() => (onPick !== null ? null : takeGo()));
  useEffect(() => {
    if (goNow === null || !gateOpen) return;
    doneGo();
    setGoNow(null);
    if (following || running !== null) return;
    setInStage(true);
    if (goNow.what === 'path') { if (lines.sections.has(goNow.id)) travel(goNow.id); return; }
    if (goNow.what === 'review' && learner !== null && mapRef.current?.round(goNow.id) === true) return;
    mapRef.current?.show('region', goNow.id);
  }, [goNow, gateOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-22 (C.6/C.8, coordinator) — A HIGHER STAGE REACHES THE MAP ONLY WHEN THE LEARNER LOOKS AT IT AGAIN: while the bench (or any
    run, a detour, the result slide) covers the map, it keeps the stages it showed; back on the map the new ones are handed over, so
    the rubble is cleared away and the scaffold goes up in front of them (MapStage builds stage after stage).
  */
  const labShown = useRef<ReadonlyMap<string, number> | null>(null);
  if (labStages !== null && (labShown.current === null || (mapShown && !playHeld && detour === null))) {
    /* What the bench said it built counts at once, even before the learner's stored lines say so (the stage only ever rises). */
    const b = builtNow.current;
    labShown.current = b === null || (labStages.stages.get(b.lab) ?? 0) >= b.to ? labStages.stages : new Map([...labStages.stages, [b.lab, b.to] as const]);
    if (mapShown) builtNow.current = null;
  }
  const labStagesOnMap = labStages === null ? null : labShown.current;
  useEffect(() => {
    if (learner === null || labStages === null || Object.keys(labStages.write).length === 0) return;
    void learner.keepModelValues(labStages.write).catch(() => undefined);
  }, [labWrite]); // eslint-disable-line react-hooks/exhaustive-deps
  const learnerM = learnerMode({ lit, goal, wayCard });
  /* Nach Vorrang (der erste zuerst): die Wahl für eine Klasse, der Rundgang, geführt, führend, die Klasse, Schreibende, der Lernende. */
  const mm = composeModes([
    contestPickMode(contest),
    classSelectMode(sel, { beforeStart: () => { setGoal(null); } }),
    followViewM,
    followHost.mode,
    teacher,
    author,
    learnerM
  ]);
  /*
    2026-12-22 (owner's order, part A) — the map tour never starts by itself; it stands in the house. A NEW person (nothing of theirs in
    this world: no answer, run, position, value — account, link or device) sees an arrow to the house until they touch it or begin
    something (`regions/tourArrow.ts`). Never while a class is led or followed, a lesson path runs, or something else has the map.
  */
  const [arrowOff, setArrowOff] = useState(() => arrowGone(lib.libraryId));
  const arrowBusy = rgData === null || onPick !== null || sel.active || following || leadingNow || pathMode === 'lesson' || running !== null || mm.suppress.tour || !gateOpen;
  const houseArrow = !arrowOff && arrowWanted({ left: leftSomething(progress), loading: learnerLoading != null && (learnerLoading.total === null || learnerLoading.done < learnerLoading.total), hasLearner: learner !== null, tourSeen: tourSeen(scope), arrowGone: false, busy: arrowBusy });
  const arrowAway = useCallback(() => { keepArrowGone(lib.libraryId); setArrowOff(true); }, [lib.libraryId]);
  /* the first thing begun takes the arrow away for good */
  useEffect(() => { if (!arrowOff && running !== null && learner !== null) arrowAway(); }, [running, arrowOff, learner, arrowAway]);

  useEffect(() => { if (running === null) setLoadRun(false); }, [running]);
  /* -- 2026-12-19 — what can be done while the world loads (only with its data there; nothing that needs the drawn map) ---------- */
  const tl = loaded;
  const progressIn = learner !== null && model.ready && rgData !== null;
  /* Coming back from such a run shows the map at once: the question how to open it (full screen / page) is not asked then — the menu has both. */
  const fromLoading = (start: () => void) => { setLoadRun(true); start(); };
  const spare = progressIn && dueAll.count === 0 ? homeRepeatBelow(state, homePool, repeatAt) : [];
  const wayNext = nav !== null && nav.paused !== true ? tt?.upcoming[0] : undefined;
  const loadActions: ReactNode = gateOpen ? null : rgData === null ? (
    <button type="button" className="wk-btn wk-btn-line" onClick={() => setMapSkipped(true)} data-world-loading-skip-map="">{tl('cogitaWorldLoad.action.withoutMap')}</button>
  ) : learner === null ? (drawn === 'gpu' && gfxChoice !== 'simple' ? (
    <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => setGraphicsChoice('simple')} data-world-loading-simple="">{tl('cogitaWorldLoad.action.simple')}</button>
  ) : null) : (
    <>
      {!progressIn ? <p className="cg-wl-act-note" data-world-loading-review-later="">{tl('cogitaWorldLoad.action.reviewLater')}</p>
        : dueAll.count > 0 ? (
          <>
            <button type="button" className="wk-btn cg-wl-main" onClick={() => fromLoading(() => act.review(dueAll.keys, tl('cogitaWorldLoad.action.reviewTitle')))} data-world-loading-review={dueAll.count}>
              {tl('cogitaWorldLoad.action.review', { count: dueAll.count })}
            </button>
            <p className="cg-wl-act-note">{tl('cogitaWorldLoad.action.reviewSays')}</p>
          </>
        ) : spare.length > 0 ? (
          <>
            <button type="button" className="wk-btn cg-wl-main" onClick={() => fromLoading(() => act.repeat(spare, tl('cogitaWorldLoad.action.reviewTitle')))} data-world-loading-spare={spare.length}>
              {tl('cogitaWorldLoad.action.spare', { count: spare.length })}
            </button>
            <p className="cg-wl-act-note">{tl('cogitaWorldLoad.action.spareSays')}</p>
          </>
        ) : <p className="cg-wl-act-note" data-world-loading-none-due="">{tl('cogitaWorldLoad.action.noneDue')}</p>}
      {(wayNext !== undefined && progressIn) || (drawn === 'gpu' && gfxChoice !== 'simple') ? (
        <div className="cg-wl-act-row">
          {wayNext !== undefined && progressIn && (
            <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => fromLoading(() => go(wayNext))} data-world-loading-way={stepKey(wayNext)}>
              {tl('cogitaWorldLoad.action.continueWay', { step: stepText(wayNext, panel) })}
            </button>
          )}
          {drawn === 'gpu' && gfxChoice !== 'simple' && (
            <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => setGraphicsChoice('simple')} data-world-loading-simple="">{tl('cogitaWorldLoad.action.simple')}</button>
          )}
        </div>
      ) : null}
    </>
  );
  const whose = whoseOf(learner);
  const progressRetry = learnerStatus?.retry ?? undefined;
  const loadLayer: ReactNode = (!gateOpen || leaving) && running === null ? (
    <WorldLoading id={loadKey} facts={loadFacts} whose={whose} mode="over" leaving={gateOpen} actions={gateOpen ? null : loadActions} {...(progressRetry === undefined ? {} : { retry: { progress: progressRetry } })} />
  ) : null;
  const nowPhase = phases.find((p) => p.status === 'now' || p.status === 'failed');
  const loadStrip: ReactNode = loadRun && running !== null ? (
    <p key="load-strip" className={`cg-wl-strip${gateOpen ? ' is-ready' : ''}`} role="status" data-world-loading-strip={gateOpen ? 'ready' : nowPhase?.id ?? ''}>
      <span className="cg-wl-strip-dot" aria-hidden="true" />
      <span>{gateOpen ? tl('cogitaWorldLoad.strip.ready') : tl('cogitaWorldLoad.strip.loading', { phase: nowPhase === undefined ? '' : phaseTitle(tl, nowPhase.id, whose) })}</span>
      {gateOpen && <button type="button" className="wk-link-btn" onClick={() => backToMap()} data-world-loading-go="">{tl('cogitaWorldLoad.strip.go')}</button>}
    </p>
  ) : null;
  /* The map's box: inert while the gate is closed (no pointer, no focus, no keys inside). */
  const mapBoxRef = useRef<HTMLDivElement | null>(null);
  /* 2026-12-22 (STAGE) — before paint: the map's node moves onto the stage in the same commit; it is never usable before the gate opens. */
  useLayoutEffect(() => { mapBoxRef.current?.toggleAttribute('inert', !gateOpen); });

  /* 2026-12-22 (STAGE, W12) — the map's own node: in its place on the page, or in the map's place on the stage. */
  const [mapNode] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const made = document.createElement('div');
    made.className = 'cg-wm-node';
    return made;
  });
  const mapSlot = useRef<HTMLDivElement | null>(null);
  /*
    2026-12-22 (STAGE, W18) — IN A SMALL PAGE MODULE (compact, less than 300 × 260 px of its CONTAINER, never the window): a calm picture
    with one action, Enter; the map stays drawn in its node (the same state) and grows onto the stage from there.
  */
  const moduleBox = useBoxSize(compact && full === null ? mapSlot.current?.parentElement ?? null : null);
  const tight = compact && full === null && moduleBox.width > 0 && (moduleBox.width < MODULE_MIN_W || moduleBox.height < MODULE_MIN_H);
  useLayoutEffect(() => {
    if (mapNode === null) return;
    /* 2026-12-25 — started by a page module's start card ('now'): on the stage or nowhere, never in the module (not when it leaves). */
    const target = mapEntry?.body != null ? mapEntry.body : tight || startsWhen === 'now' ? null : mapSlot.current;
    if (target === null) { mapNode.remove(); return; }
    if (target !== null && mapNode.parentNode !== target) target.appendChild(mapNode);
  });
  useLayoutEffect(() => () => { mapNode?.remove(); }, [mapNode]);
  /*
    2026-12-23 (STORY; the seam with WORKSHEET) — THE HOST OF A PLACE OF THE WORLD (`usePlaceHost()` inside it): the size of its
    container, the stage's trail, and leaving with a result — a laboratory that was built on (`built`) plays its new stage where it
    stands as soon as the map is back (the camera stays where it stood).
  */
  const runSize = useBoxSize(runEntry?.body ?? null);
  const detourSize = useBoxSize(detourEntry?.body ?? null);
  const stageTrailNow = useStageTrail();
  const hostOf = (size: PlaceHost['size'], out: () => void): PlaceHost => ({
    size, mode: 'stage', motion, trail: stageTrailNow,
    enter: (address, from) => { stageEnter(address, from); },
    leave: (result) => { if (result?.built !== undefined) builtNow.current = result.built; out(); },
    detour: (address) => { stageDetour(address); }
  });
  const runHost = useMemo(() => hostOf(runSize, () => runOut.current()), [runSize, motion, stageTrailNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const detourHost = useMemo(() => hostOf(detourSize, () => { if (detourEntry !== null) leaveEntry(detourEntry.key); }), [detourSize, motion, stageTrailNow, detourEntry]); // eslint-disable-line react-hooks/exhaustive-deps
  const host = (body: ReactNode) => (
    <div ref={hostRef} className={`cg-ls cg-wm-host${loadLayer !== null ? ' is-loading' : ''}${loadStrip !== null ? ' is-behind-load' : ''}${compact ? ' is-compact' : ''}${full !== null ? ` is-full is-${full}${learner !== null && rewards !== null ? ' has-bar' : ''}` : ''}${mm.hostClass === '' ? '' : ` ${mm.hostClass}`}`} {...mm.hostData} data-world-full-mode={full ?? ''} data-world-view={viewKey} data-world-places={world.places.size} data-world-lines={lines.lines.size} data-world-paths={pathMode}
      data-world-island={rgData?.island.hash ?? ''} data-world-levels={eff.levels} data-world-nav={nav?.target ?? ''} data-world-gate={gateOpen ? 'open' : 'closed'} data-world-due={dueAll.count}>
      {body}
      {loadLayer}
      {more}
      {contest.modal}
      <Fireworks bursts={bursts} />
    </div>
  );


  if (world.places.size === 0) return <p className="cg-muted" data-world-empty="">{t('cogitaWorld.map.empty')}</p>;

  const hasSide = note !== null;
  const modes = WORLD_MODES.filter((m) => m !== 'gaps' || learner !== null);
  const goalSteps = goal === null ? 0 : state.conquestOrder(goal).length;
  const wonNames = won === null ? '' : won.names.slice(0, 2).join(', ') + (won.names.length > 2 ? ` +${won.names.length - 2}` : '');
  /* Im Vollbild steht der Fahrplan in seinem eigenen Teil (Trasa), nicht über der Karte. */
  const sideShown = hasSide;
  /* The buttons over a tower: the learner's, rebuilt by every mode above (the class's „Prowadź tutaj" / „Zadaj"). */
  const towerButtons = (id: string) => (id === HOME ? buttons.tower(id) : mm.buttonsFor({ kind: 'place', id }, buttons.tower(id)));
  /* Where the map stood when it was left (a story or cards ran): it opens there again. */
  const resume = ((): { readonly at?: string; readonly tower?: string; readonly regionPanel?: boolean; readonly item?: LayerItem } | undefined => {
    const c = lastChosen.current;
    if (rgData === null || c === null || pendingShow.current !== null) return undefined;
    if (c.kind === 'place') { const leaf = rgData.map.leafOf.get(c.id); return rgData.map.towers.has(c.id) ? { tower: c.id, ...(leaf === undefined ? {} : { at: leaf }) } : undefined; }
    if (c.kind === 'region') return rgData.map.nodes.has(c.id) ? { at: c.id, regionPanel: true } : undefined;
    if (c.kind === 'story' || c.kind === 'lab' || c.kind === 'lesson') return { item: { kind: c.kind, id: c.id } };
    return undefined;
  })();
  /* r8 Part 1: the buttons that open the full page / full screen stand in the map's own top bar (never over its breadcrumb). */
  const fullButtons: ReactNode = full !== null ? null : (
    <div className="cg-wm-fullbtns" role="group" aria-label={t('cogitaWorld.map.fullOn')}>
      <button type="button" className="cg-wm-fullbtn" onClick={() => enterFull('screen')} title={t('cogitaWorld.map.fullSays')} data-world-full="screen">⛶ <span>{t('cogitaWorld.map.fullOn')}</span></button>
      <button type="button" className="cg-wm-fullbtn" onClick={() => enterFull('page')} title={t('cogitaWorld.map.pageSays')} data-world-full="page">▣ <span>{t('cogitaWorld.map.pageOn')}</span></button>
    </div>
  );
  /* 2026-12-26 (COGITA-WORLDS.md 4c) — what a thing of the map needs in another world: the way there, and ‹ back to exactly this thing. */
  const outerNeeds = learner === null || onPick !== null || following ? undefined : (kind: Exclude<WorldThing, 'path'>, id: string, refs: readonly string[]): ReactNode => {
    const own = baseWorldViewOf(lib);
    return <OuterNeeds refs={refs} learner={learner} {...(kind === 'tower' ? { by: id } : {})}
      back={kind === 'tower' ? towerHash(href, id, viewKey, own) : href('swiat', ...worldTrail(viewKey === own ? null : viewKey, { kind, id }), MAP_WORD)} />;
  };
  /*
    2026-12-24 (MAP-USE-ORDER §4) — THE MAP HAS ONE CIRCLE AT THE TOP: everything the menu row offered (☰ with its modes, views, graphics,
    classes, contests, the points, „Pokaż zmiany") stands in the travel book's last section; nothing is lost.
  */
  const mapBook = (close: () => void): ReactNode => (
    <div className="cg-wm-book" data-world-book="">
      <MapMenu t={t} inline onPicked={close} shown={shownMode} onMode={(m) => setMode(m as typeof shownMode)} teaching={mm.menu.teaching} classBody={mm.menu.classBody}
        modes={modes.map((m) => ({ key: m, label: `${m === 'all' ? T.modeAll : m === 'known' ? T.modeKnown : m === 'discover' ? T.modeDiscover : m === 'due' ? T.modeDue : SC.gaps}${m === 'gaps' && gapsNow.gaps.size > 0 ? ` (${gapsNow.gaps.size})` : ''}${m === 'due' && learner !== null && dueAll.count > 0 ? ` (${dueAll.count})` : ''}` }))}
        onCheck={learner !== null ? checkAll : null} checkLabel={SC.check} onFull={mm.suppress.full ? null : enterFull} full={full} {...(stays ? {} : { onExit: exitFull })}
        classes={mm.menu.classes} live={mm.menu.live} contest={mm.menu.contest}
        onTour={null}
        parts={me !== null && parts.canPick ? { now: parts.label, onPick: () => askParts(lib.libraryId) } : null}
        mapCheck={following || onPick !== null || !writes ? null : { on: mapCheck, toggle: () => setMapCheck((x) => !x) }} />
      {learner !== null && rewards !== null && <RewardBoard learner={learner} rules={rewards} rename={rename} shape="strip" hidden={compact ? POINTS_HIDDEN_SMALL : POINTS_HIDDEN} live={false} hold={held} />}
      {replayUntil > 0 && lastPlay.current !== null && (
        <button type="button" className="wk-btn wk-btn-line" onClick={() => { close(); mapRef.current?.replay(); }} data-world-replay="">{MW.replay}</button>
      )}
    </div>
  );
  const mapBody = (
    <div className={`cg-wm-body${sideShown ? ' has-side' : ''}`}>
      <div className="cg-wm-main">
        {/*
          2026-11-24 (Eigentümer: „auch im Vollbild und als Seite alles wählbar") — Menü, Tag-Filter und die Zadania der Klasse als
          EIN Block: über der Karte, im Vollbild oben links über ihr schwebend.
        */}
        {mm.banner}
        <div className="cg-wm-controls" data-world-controls="">
        {mm.bar}
        {mm.overlay}
        </div>
        {won !== null && (
          <p className="wk-note cg-ls-conquered" role="status" data-world-won={won.names.join('|')} data-world-won-points={won.points}>
            <FlagIcon /> {t('cogitaWorld.map.conqueredNow', { names: wonNames })}{won.points > 0 ? ` · ${MW.points(won.points)}` : ''}
            <button type="button" className="cg-ls-qclose" aria-label={W.close} onClick={() => setWon(null)}>×</button>
          </p>
        )}
        {goalDone !== null && arrival === null && <p className="wk-note" role="status" data-world-goal-done={goalDone}>{W.goalDone(nameOf(goalDone))} <button type="button" className="cg-ls-qclose" aria-label={W.close} onClick={() => setGoalDone(null)}>×</button></p>}
        {goal !== null && (
          <p className="cg-ls-goal" data-world-goal={goal} data-world-goal-steps={goalSteps}>
            <span>{W.goal}: <strong>{nameOf(goal)}</strong> — {T.toGoal(goalSteps)}</span>
            <button type="button" className="wk-link-btn" onClick={() => act.show('place', goal)} data-world-goal-show="">{W.show}</button>
            <button type="button" className="wk-link-btn" onClick={() => setGoal(null)} data-world-goal-clear="">{W.clearGoal}</button>
          </p>
        )}
        {nav !== null && nav.paused === true && (
          <p className="cg-ls-goal" data-world-nav-paused={nav.target}>
            <span>{t('cogitaWorld.nav.paused', { name: nameOf(nav.target) })}</span>
            <button type="button" className="wk-link-btn" onClick={() => setNav({ target: nav.target, choices: nav.choices, ...(nav.skipped === undefined ? {} : { skipped: nav.skipped }) })} data-world-nav-resume="">{t('cogitaWorld.nav.resume')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setNav(null)} data-world-nav-forget="">{t('cogitaWorld.nav.forget')}</button>
          </p>
        )}
        <div className="cg-wm-mapwrap">
          {rgData === null
            ? <p className="cg-ls-busy" role="status" data-world-map-failed="">{t('cogitaWorld.map.failed')}</p>
            : <MapView ref={mapRef} data={rgData} model={model} play={playHost} world={world} lines={lines} state={state} t={t} nameOf={nameOf} lineColour={colours} pillarWidth={pillarWidth} heightScale={heightScale} worldName={baseName} buttons={towerButtons} tour={{ arrow: houseArrow, seenKey: scope, onArrowGone: arrowAway }} canLearn={learner !== null && (!following || mm.camera.following)/* a pupil who only moves the class's map starts nothing on it */} act={act}
              goal={mm.draw.goal ?? null} levels={eff.levels} mapCheck={mapCheck} storyAt={rgStoryAt} under={mm.draw.under ?? null}
              routeLink={(to, id, lesson) => (lesson ? (to === 'self' ? href('zajecia', id, 'sam') : href('zajecia', id)) : to === 'self' ? href('odcinki', id) : null)} teacher={writes}
              compact={compact} full={full !== null} pathPaused={pathPaused} lastPath={lastPath} learnGoal={learnGoal} {...(learner === null || following ? {} : { onLearnGoal: (g) => void keepGoal(learner, lib.libraryId, g) })} following={mm.camera.following} follow={mm.camera.follow} {...(mm.camera.onCamera === undefined ? {} : { onCamera: mm.camera.onCamera })}
              playback={mm.suppress.playback ? null : lastPlay.current} onPlayback={onPlayback} hold={!mm.suppress.playback && playHeld} playAfter={walking ? 0 : PLAY_AFTER_MS}
              tasks={mm.draw.tasks ?? null} portals={portals} modeLit={mm.draw.lit ?? null}
              intercept={mm.intercept} onChoose={onChoose} focusOn={following ? focusOn : null} wayRoute={wayRoute} wayPick={wayPick} wayStep={mm.intercept == null && !following ? wayStep : null} ways={mm.intercept == null && !following ? waysNow.ways : null}
              {...(resume === undefined ? {} : { initial: resume })}
              towerExtra={(id) => <>{readingAt(id)}<InOrbis libraryId={lib.libraryId} id={id} /><WorldsSection data={lib.entry(id)?.data} compact /><QuestionsHere targets={[id]} /><BoardsHere target={id} /><TextsHere targets={[id]} /><CopyAddress address={fullAddress(towerHash(href, id, viewKey, baseWorldViewOf(lib)), window.location)} /></>} outerNeeds={outerNeeds} corner={fullButtons} onDrawn={onDrawn}
              {...(onPick !== null || following ? {} : { enterItem: (kind: 'lab' | 'story' | 'lesson', id: string, how?: 'walker') => enterThing(kind, id, 'enter', how === 'walker') })}
              {...(canTeach && teachChoice === 'lead' && !following && BUILT.lessons ? { teachStory: (id: string) => { window.location.hash = href('lekcje', id).replace(/^#/, ''); } } : {})}
              {...(labStagesOnMap === null ? {} : { labStages: labStagesOnMap })} {...(labLevels === null ? {} : { labLevels })} book={mapBook} />}
          {fullOf !== null && (
            <FullConquerSheet name={nameOf(fullOf)} levels={eff.levels} rules={rulesSaid} reached={state.places.get(fullOf)?.level ?? 0} perfect={levels.get(fullOf)?.perfect === true} t={t}
              onClose={() => setFullOf(null)} onStart={() => { const id = fullOf; setFullOf(null); runTower(id); }} />
          )}
          {mm.onMap}
          {arrival !== null && (
            /* Kein Knopf: der zweite Klick eines Doppelklicks fiele sonst gleich auf ihn; sie vergeht von selbst. */
            <div key={arrival.id} className="cg-wm-arrive" role="status" aria-live="polite" data-world-arrived={arrival.name}>
              <span className="cg-wm-arriveflag" aria-hidden="true"><FlagIcon /></span>
              <span className="cg-wm-arrivehead">{t('cogitaWorld.way.arrivedHead')}</span>
              <strong className="cg-wm-arrivename">{arrival.name}</strong>
            </div>
          )}
          {sheet !== null && tt !== null && running === null && (() => {
            const at = tt.upcoming.findIndex((u) => stepKey(u) === stepKey(sheet));
            if (at < 0) return null;
            return (
              <StepSheet step={sheet} n={tt.done.length + at + 1} all={tt.done.length + tt.upcoming.length} ctx={panel} rules={rulesSaid}
                onStart={() => { const s = sheet; setSheet(null); closeWay(); go(s); }}
                onPrepare={() => { const s = sheet; setSheet(null); closeWay(); prepareStep(s); }}
                onSkip={() => { const k = stepKey(sheet); setSheet(null); skipStep(k); }}
                direct={(() => { const d = directOf(sheet); return d === null ? null : { label: d.label, go: () => { setSheet(null); closeWay(); d.go(); } }; })()}
                onClose={() => setSheet(null)} />
            );
          })()}
          {shownMode === 'due' && lit !== null && lit.size === 0 && <div className="cg-wm-note" role="status" data-world-note="due">{T.nothingDue}</div>}
          {shownMode === 'discover' && lit !== null && lit.size === 0 && <div className="cg-wm-note" role="status" data-world-note="discover">{T.nothingReady}</div>}
          {shownMode === 'gaps' && (
            <div className="cg-wm-note is-gaps" role="status" data-world-note="gaps" data-world-gaps={gapsNow.gaps.size}>
              {gapsNow.checked.size === 0 ? SC.gapsFirst : gapsNow.gaps.size === 0 ? SC.gapsNone : null}
              {fillGaps !== null && <button type="button" className="wk-btn is-small" onClick={fillGaps} data-world-fill="">{SC.fill}</button>}
            </div>
          )}
        </div>
        <div className="cg-wm-sliders">
          <label className="wk-field cg-world-pillar">
            <span>{t('cogitaWorld.map.height', { pct: Math.round(heightScale * 100) })}</span>
            <input type="range" min={0} max={100} step={1} value={Math.round(heightScale * 100)} onChange={(e) => setHeightScale(Number(e.target.value) / 100)} data-world-height="" />
          </label>
          <PillarSlider value={pillarWidth} t={t} onLive={setPillarLive} onCommit={(w) => { setPillarLive(w); if (learner !== null) void learner.keepPillar(w).catch(() => undefined); }} />
          {/* Entscheidung 11 — nur Schreibende: die ganze Lage neu (sonst bleiben alte Orte stehen). */}
          {mm.tools}
        </div>
        {/* Alle Orte als Liste (für die Tastatur; in der Ansicht nur die farbigen): ein Ort wählt sich wie mit der Maus. */}
        <details className="cg-wm-list" onToggle={(e) => setListOpen(e.currentTarget.open)} data-world-list={world.places.size}>
          <summary>{t('cogitaWorld.map.places', { count: world.places.size })}</summary>
          {listOpen && (
            <ol className="cg-wm-rows">
              {world.order.filter((id) => lit === null || lit.has(id)).map((id) => {
                const ps = state.places.get(id);
                return (
                  <li key={id} className="cg-wm-row" data-world-list-place={id}>
                    <button type="button" className="cg-ref" onClick={() => act.show('place', id)}>{nameOf(id)}</button>
                    <span className="cg-wm-meta">{ps?.conquered === true ? t('cogitaWorld.map.conquered') : t('cogitaWorld.map.cardsToGo', { count: ps?.missing ?? 0 })}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </details>
        {mm.below}
      </div>
      {sideShown && (
        <div className="cg-wm-side" data-world-side="">
          {note !== null && <p className="wk-note" role="status" data-world-note="">{note}</p>}
        </div>
      )}
    </div>
  );
  /*
    2026-12-18 (r8, Part 1) — DIE KARTE BLEIBT, WENN DER MODUS WECHSELT: eingebettet, ganze Seite, Vollbild — dasselbe Element an derselben
    Stelle (nur seine Klasse ändert sich), darum verliert der Wechsel weder ein offenes Feld noch einen laufenden Angriff.
    2026-12-22 (STAGE, W12) — the whole map hangs on its own node (`mapNode`) that moves between its place on the page and the stage:
    React never draws it anew; a run, a laboratory, a story stand as places ABOVE it on the stage (the map under them waits).
  */
  const tabs: FullTab[] = ['map', ...(learner !== null && rewards !== null ? ['points' as const] : [])];
  const tab: FullTab = full !== null && tabs.includes(fullTab) ? fullTab : 'map';
  if (tab !== lastTab.current) {
    const idx = (x: FullTab) => FULL_ORDER.indexOf(x);
    enterAs.current = idx(tab) > idx(lastTab.current) ? 'left' : 'right';
    lastTab.current = tab;
  }
  const enter = enterAs.current;
  const tabLabel = (x: FullTab) => (x === 'map' ? t('cogitaWorld.map.fullMap') : t('cogitaWorld.map.fullPoints'));
  const content = host(
    <>
      <div key="map" ref={mapBoxRef} className={full === null ? 'cg-wm-inline' : 'cg-wm-fullview is-map'} hidden={tab !== 'map'} data-full-view={full === null ? undefined : 'map'} data-enter={full !== null && tab === 'map' ? enter : undefined}>{mapBody}</div>
      {full !== null && tab === 'points' && learner !== null && rewards !== null && (
        <div className="cg-wm-fullview is-page" data-full-view="points" data-enter={enter}><RewardBoard learner={learner} rules={rewards} rename={rename} shape="full" live={false} /></div>
      )}
      {full !== null && tabs.length > 1 && (
        <nav className="cg-wm-fullbar" aria-label={t('cogitaWorld.map.fullOn')} data-world-fullbar={tab}>
          {tabs.map((x) => (
            <button key={x} type="button" className={`cg-wm-fulltab${tab === x ? ' is-on' : ''}`} aria-pressed={tab === x} onClick={() => setFullTab(x)} data-world-fulltab={x}>{tabLabel(x)}</button>
          ))}
        </nav>
      )}
    </>
  );
  const runPlace: ReactNode = running !== null && runEntry?.body != null ? createPortal(
    <InFullFrame.Provider value>
      <div ref={runViewRef} className="cg-wm-runplace cg-wm-fullview is-page is-run" data-full-view="run">
        {loadStrip}
        <PlaceHostScope host={runHost}>{running.kind === 'run' ? runNode : <div className="cg-wm-runzoom">{runNode}</div>}</PlaceHostScope>
      </div>
    </InFullFrame.Provider>, runEntry.body) : null;
  const detourPlace: ReactNode = detour !== null && detourEntry?.body != null ? createPortal(
    <InFullFrame.Provider value>
      <div className="cg-wm-runplace cg-wm-fullview is-page is-run" data-full-view="detour" data-world-detour={detour.kind}>
        <PlaceHostScope host={detourHost}><Suspense fallback={null}>{placeNode(detour, () => { if (detourEntry !== null) leaveEntry(detourEntry.key); }, false)}</Suspense></PlaceHostScope>
      </div>
    </InFullFrame.Provider>, detourEntry.body) : null;
  return (
    <>
      {mapNode === null ? content : createPortal(content, mapNode)}
      {runPlace}
      {detourPlace}
      {/* W15 — the calculator's strip goes along: below every place of the world, in the stage's own row (nothing while closed). */}
      <StageDock><CalcDockSlot /></StageDock>
      {/* 2026-12-23 (STORY, W4/W15) — how far he is on his way (step n of m, skip): in the learner's own row, never a second header. */}
      {partBanner !== null && <StageDock><div className="wk-stage-far" data-world-far="">{partBanner}</div></StageDock>}
      <div ref={mapSlot} className="cg-wm-slot" data-world-slot={full === null ? (tight ? 'still' : 'page') : 'stage'}>
        {tight && (
          <div className="wk-place-still" data-place-still="map" data-world-still="">
            <p className="wk-place-still-kind">{loaded('stage.kind.map')}</p>
            <p className="wk-place-still-name">{view.name || baseName}</p>
            <p className="wk-place-still-kind">{t('cogitaWorld.map.places', { count: world.places.size })}</p>
            <button type="button" className="wk-btn" onClick={() => enterFull('page')} data-place-enter="map">{loaded('stage.enter')}</button>
          </div>
        )}
      </div>
    </>
  );
}

/** Die Teile des Vollbilds (in der Reihenfolge der Leiste). */
type FullTab = 'map' | 'points';
const FULL_ORDER: readonly FullTab[] = ['map', 'points'];
/** Ein Teil des Weges, wie er oben im laufenden Teil steht. */
interface WayPart { readonly n: number; readonly all: number; readonly kind: PlanStep['kind']; readonly text: string; readonly key: string }
