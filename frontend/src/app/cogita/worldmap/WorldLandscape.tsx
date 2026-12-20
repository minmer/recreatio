/**
 * 2026-11-09 — DIE WELTKARTE ALS GESTALT EINES WIDOKU (Entscheidung 2: `landscape.style: "world"` in der Hülle des Krajobraz;
 * das Sechseck bleibt die Vorgabe). Hier kommt alles zusammen: das Modell aus der Baza (`wmInput` → `readWorld` → `linesOf`),
 * der Stand des Lernenden (`stateOf`, Stufen aus seinen Durchgängen), die Gestalt (im Worker, gemerkt; Schreibende legen die
 * Lage ab), die Farben (Thema der Säulen, eigene Palette der Linien) und der Zeichner. Daneben die Felder (`WorldPanels.tsx`:
 * Ort, Abschnitt, Umsteigeort, Haus, Navigation) — und was sie auslösen, läuft hier an Stelle der Karte: eine Erzählung am
 * Anfang eines Abschnitts (an einer Wahl gleich im gewählten Zweig), Karten direkt lernen oder wiederholen, ein Durchgang.
 * Die Navigation („Prowadź mnie tutaj") lebt nur in dieser Sitzung (`wmNav.ts`).
 */

import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { tFor, useT } from '../../core/i18n';
import { useMe, useWho } from '../../core/me';
import { usePerson } from '../../pages/pagePerson';
import { useDark } from '../../core/theme';
import type { Card } from '../cardBasics';
import { readFlow, resolveFlow, type Flow } from '../flow';
import { cardOfQuestion, flowQuestionsKnown, learnerFlows, storyStage } from '../flowFacts';
import { contentOfLibrary, FlowPlayer } from '../FlowPlayer';
import { cardKnowness, impliedVerdict, itemKnowness } from '../knowing';
import { KNOWN } from '../knowness';
import { baseLang, words } from '../lang';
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
import { FlagIcon } from '../WorldMap';
import { holdStore } from '../worldPlay';
import { crossRefsIn, resolveCross } from '../worlds';
import { PillarSlider, FullConquerSheet } from './WorldLevels';
import { FinishShow } from './WorldFinish';
import { ReadingList } from '../ReadingList';
import { missedUnits, type ReadAnswer } from '../toReadList';
import { PathActions } from './WorldPaths';
import { PathLayerSteps } from '../worksheet/LayerLinks';
import { anchorKey, flowSections, isPathTarget, PATH_DONE, PATH_TARGET, pathOfTarget, pathPlan, pathCards, pathStatus, readPath, stepsDone, type PathCtx, type QPath } from './wmPaths';
import { flightsOf, PLAY_AFTER_MS, WorldFlight, type Flight } from './WorldFlight';
import { inviteWanted, WorldInvite } from './WorldInvite';
import { useRunFit } from './wmRunFit';
import { NavPanel, stepText, type PanelActions, type PanelCtx, homeRepeatPool, keptRepeatAt } from './WorldPanels';
import type { PlayEvent } from './WorldPillars';
import { WorldRun } from './WorldRun';
import { unitMap } from '../variants';
import { NextView, PartIcon, StepSheet } from './WorldWay';
import { lineColours } from './wmColors';
import { outerStep } from './wmLines';
import { finishStats, RIGHT, type FinishSnap } from './wmFinish';
import { directAfter, followPlan, keepNav, keepQuiet, keepRefreshed, keptNav, keptQuiet, keptRefreshed, refreshedNow, REVIEW_QUIET, stepKey, withoutSkipped, type NavSession, type Timetable } from './wmNav';
import { routeFocus } from './wmFocus';
import { PLACED_PREFIX } from './wmPlacement';
import { plan as planRoute, type PlanStep } from './wmPlan';
import { effectiveWorldFor, reportDueFor } from './wmReview';
import { levelsByPlace, type LevelRule } from './wmRuns';
import { reviewable, stateOf, type LearnerInput } from './wmState';
import { useServerRuns } from './useServerRuns';
import { HOME } from './wmTypes';
import { diffPlaces, dueCount, keepMode, keptMode, litPlaces, packPlace, shownOfPlace, worldDue, WORLD_MODES, type WorldMode, type WorldPlayback } from './wmViews';
import { MapMenu } from './MapMenu';
import { useLoadedParts } from './useLoadedParts';
import { MapView, type MapChosen, type MapViewHandle, type PlayHost } from './regions/MapView';
import { useWorldModel } from './play/useWorldModel';
import { useProgress } from '../useProgress';
import { groupCards } from './play/playModel';
import { classOnlyCards, rulesOf } from './model';
import type { LayerItem } from './regions/rgView';
import { useMapData } from './regions/useMapData';
import { EPISODE_POSITION } from '../layers/layers';
import { askParts, scopeOf } from '../worldScope';
import { useClassSelect } from './ClassSelect';
import { MapFullLeave, MapStartsFull, useFullScreen, useFullWorld, useShownWorld } from './mapCore';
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
import { entriesOf, learnerFactsOf, phaseTitle, useOffline, whoseOf, WorldLoading } from './WorldLoading';
import { allDone, FADE_MS, phasesOf, sessionOf, type LoadFacts } from './worldLoad';
import { setGraphicsChoice, useGraphicsChoice } from './wmGraphics';
import { homeRepeatBelow } from './WorldPanels';
import { useMotion } from '../../ui/motion';
import './worldmap.css';

/* Wie im Krajobraz: was der Zähler der Punkte über der Karte nicht zeigt (gross / klein). */
const POINTS_HIDDEN: ReadonlySet<string> = new Set(['streak', 'goal', 'feed']);
const POINTS_HIDDEN_SMALL: ReadonlySet<string> = new Set(['streak', 'goal', 'feed', 'level', 'badges']);
/* „Pokaż zmiany" bleibt so lange nach der Rückkehr. */
const REPLAY_MS = 20_000;

/** Was an Stelle der Karte läuft: eine Erzählung, Karten (lernen, wiederholen) oder ein Durchgang. */
type Running =
  | { readonly kind: 'story'; readonly key: string; readonly flow: Flow; readonly jump: { readonly step: string; readonly at: number; readonly exit?: string } | null; readonly fresh?: boolean }
  | { readonly kind: 'cards'; readonly key: string; readonly source: RunSource }
  | { readonly kind: 'run'; readonly key: string; readonly place: string };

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
}

export type MapPick = { readonly kind: 'tower'; readonly id: string } | { readonly kind: 'path'; readonly flow: string } | { readonly kind: 'qpath'; readonly id: string };

/** 2026-11-12 (Einstufung) — so viele nie gefragte Karten gutgeschriebener Türme kommen höchstens in eine Wiederholung. */
const PLACED_PER_RUN = 20;

/** 2026-12-19 — how long the loading layer waits for the 3D map's first frame once the 2D map is painted (then the 2D map is used). */
const GPU_WAIT_MS = 12_000;

/** Wie oft „jetzt" neu gilt, solange die Karte offen ist. */
const CLOCK_MS = 10 * 60 * 1000;

export function WorldLandscape({ view, cards, learner, onOpen, compact = false, viewKey, more, rewards = null, selectFor = null, onPick = null, hosting = false, loadId }: WorldLandscapeProps) {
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
  const onlyKey = JSON.stringify(onlyNow);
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
  const { full, enter: enterFull, exit: exitFull } = useFullScreen();
  /* Im Vollbild ist jeder Teil ganz zu sehen; unten wechselt man: Karte, Trasa, Punkte, Folie/Fragen (2026-11-10, Eigentümer). */
  const [fullTab, setFullTab] = useState<FullTab>('map');
  /*
    Jede Änderung seines Stands (eine Antwort, ein Durchgang, eine eigene Einstellung, ein anderer Tab) zeichnet neu.
    2026-12-20 — DIE VERDECKTE KARTE STEHT STILL: während Fragen, eine Erzählung oder ein Angriff sie verdecken, behält sie den Stand,
    den sie zuletzt zeigte (vorher rechnete jede Antwort die ganze Welt neu, bevor „richtig" zu sehen war). Ist der Teil zu Ende, gilt
    im selben Bild der neue.
  */
  const covered = attacking || (running !== null && (full === null || fullTab === 'run'));
  const progress = useProgress(learner, covered);
  const gauge = useMemo(() => (learner === null ? null : learnerGauge(lib, cards, learner)), [lib, lib.revision, cards, learner, progress]); // eslint-disable-line react-hooks/exhaustive-deps
  /* PR A — bis der Dienst Durchgänge speichert, gelten 0 Stufen (`wmFeatures.ts`); kommt seine Antwort, zeichnet es neu. */
  useServerRuns();
  const eff = effectiveWorldFor(lib, learner);
  const rulesKey = JSON.stringify(eff.rules);
  const rules = useMemo((): readonly LevelRule[] => eff.rules, [rulesKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pillarLive, setPillarLive] = useState<number | null>(null);
  const pillarWidth = pillarLive ?? eff.pillarWidth;
  const [heightScale, setHeightScale] = useState(1);
  const levels = useMemo(() => levelsByPlace(progress?.runs.values() ?? [], rules, eff.levels), [progress, eff.levels, rules]);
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
  const paths = useMemo(() => lib.docs('qpath').map((e) => readPath(e.id, e.data)).filter((p) => (onlyNow?.optIn === true ? (onlyNow.showSigns ?? []).includes(p.id) : !(onlyNow?.hideSigns ?? []).includes(p.id))), [lib, lib.revision, onlyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rgData = useMapData({ lib, world, lines, cards, paths });
  /* The world model (B3): the one source of what is conquered, fading and ready, and of every rank — the map and the situations read it. */
  const classOnly = useMemo(() => classOnlyCards(world), [world]);
  const isClassOnly = useCallback((card: string) => classOnly.has(card), [classOnly]);
  const sessionIds = useMemo(() => new Set(lib.docs('classsession').map((d) => d.id)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const isVote = useCallback((via: string) => sessionIds.has(via), [sessionIds]);
  const byRef = useCallback((r: string) => lib.byImportRef(r.startsWith('@') ? r.slice(1) : r, 'entity')?.id ?? null, [lib]);
  const modelRules = useMemo(() => rulesOf({ levels: eff.levels, rules, knownShare: eff.knownShare }), [eff.levels, rules, eff.knownShare]);
  const model = useWorldModel({ world, lines, cards, map: rgData?.map ?? null, settings: lib.settingsEntry()?.data, lang, learner, byRef, rules: modelRules, isVote, classOnly: isClassOnly, active: rgData !== null, hold: covered });
  const modelState = model.ready ? model.state : null;
  if (firstBuild.current === null) firstBuild.current = performance.now() - buildT0;
  const unitByKey = useMemo(() => unitMap(cards), [cards]);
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
      /* B3 — with levels, the model's level (evidence, credits and runs together) is the map's level. */
      level: (place) => { const mt = eff.levels > 0 ? modelState?.towers.get(place) : undefined; return mt !== undefined ? Math.min(eff.levels, mt.level) : levels.get(place)?.level ?? 0; },
      perfect: (place) => levels.get(place)?.perfect === true,
      /* Step 3 · 1 — ausgesetzte Karten zählen nirgends (sonst sperrte eine einzige ihren Ort für immer). */
      suspended: (card) => progress?.suspended.has(card) === true,
      /* 2026-11-12 (Einstufung) — Gutschriften (`~placed.<turm>`): der Zeitpunkt, 0 = zurückgenommen. */
      placed: (place) => Math.max(progress?.values[`${PLACED_PREFIX}${place}`] ?? 0, eff.levels === 0 && modelState?.towers.get(place)?.conquered === true ? now : 0),
      /* 2026-12-04 (Mitgewusst, `implied.ts`) — Karten, die als gekonnt gelten, weil der Lernende kann, was darauf aufbaut. */
      impliedSkip: (card) => gauge !== null && impliedVerdict(gauge, card) === 'skip',
      /* 2026-12-06 (Fassungen, `variants.ts`) — ein Ort zählt jede Gruppe einmal. */
      ...(unitByKey === null ? {} : { unitOf: (card: string) => unitByKey.get(card) ?? card })
    };
  }, [gauge, progress, learner, flowFacts, flowById, cardOfQ, levels, unitByKey, clock, modelState, eff.levels]);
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
  useEffect(() => {
    if (!loadedAll || gateOpen) return undefined;
    const session = sessionOf(loadKey);
    const fade = session.shown && motion === 'full';
    session.finished = true;
    setGateOpen(true);
    if (fade) setLeaving(true);
    return undefined;
  }, [loadedAll, gateOpen, loadKey, motion]);
  useEffect(() => {
    if (!leaving) return undefined;
    const id = window.setTimeout(() => setLeaving(false), FADE_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);
  /* A run started from the loading layer: the map stays mounted (and loading) behind it until the run ends. */
  const [loadRun, setLoadRun] = useState(false);
  /* Everything due in the world (the review offered while the world loads; the same count stands at „Do powtórki" in the menu). */
  const dueAll = useMemo(() => worldDue(state), [state]);

  /*
    -- 2026-11-12 (Prompt 25) — WEGE ZU EINER FRAGE (`wmPaths.ts`): ein Angebot, das nichts am Stand ändert. Ihr Stand: die Schritte
    aus dem Stand der Welt, der Abschluss als Wert `~qpath.<weg>`.
  */
  /* 2026-11-24 — Wegweiser, die die Teilwelt ausblendet (`hideSigns`), fehlen der Klasse. */
  const pathById = useMemo(() => new Map(paths.map((p) => [p.id, p] as const)), [paths]);
  const pctx = useMemo((): PathCtx => ({
    state, lines,
    flowDone: (f) => learnerInput.progress(f)?.done === true,
    checkPassed: (id) => (progress?.values[`${PATH_DONE}${id}`] ?? 0) > 0
  }), [state, lines, learnerInput, progress]);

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
    .map(([id, refs]) => [id, refs.filter((r) => { const w = portalWorlds.get(r.handle); return writes || (w?.lib != null && resolveCross(w.lib, r.ref) !== null); }).length] as const)
    .filter(([, n]) => n > 0)), [portalRefs, portalWorlds, writes]);
  /* Das Ziel („Ustaw jako cel"): derselbe Platz wie im Krajobraz (`landscape:<widok>`, die Schritte = die Reihenfolge der Eroberung). */
  const goalKey = `landscape:${viewKey}`;
  const [localGoal, setLocalGoal] = useState<string | null>(null);
  const keptGoal = progress?.positions.get(goalKey)?.step ?? null;
  const goalRaw = learner === null ? localGoal : keptGoal === null || keptGoal === '' ? null : keptGoal;
  const goal = goalRaw !== null && (world.places.has(goalRaw) || (isPathTarget(goalRaw) && pathById.has(pathOfTarget(goalRaw)))) ? goalRaw : null;
  const setGoal = (id: string | null) => {
    if (learner === null) { setLocalGoal(id); return; }
    void learner.keepPosition({ flow: goalKey, step: id ?? '', visited: id === null || isPathTarget(id) ? [] : state.conquestOrder(id), at: Date.now() }).catch(() => undefined);
  };
  const [goalDone, setGoalDone] = useState<string | null>(null);
  useEffect(() => {
    const pathGoal = goal !== null && isPathTarget(goal) ? pathById.get(pathOfTarget(goal)) : undefined;
    if (goal !== null && (pathGoal !== undefined ? pathStatus(pctx, pathGoal) === 'done' : state.places.get(goal)?.conquered === true)) { setGoalDone(goal); setGoal(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, state]);

  /* -- Die eine Karte: die Farben der Linien und die Insel (`regions/`) ----------------------------------------------------------- */
  const colours = useMemo(() => lineColours(lines, dark ? 'dark' : 'light'), [lines, dark]);
  const rgStoryAt = useMemo(() => (learner === null ? undefined : (id: string) => positionFor(progress?.positions, { id: EPISODE_POSITION(id) })), [learner, progress]);

  const cardsByGroup = useMemo(() => groupCards(cards), [cards]);

  /* -- Namen ------------------------------------------------------------------------------------------------------------- */
  const nameOf = useCallback((id: string): string => {
    if (id === HOME) return t('cogitaWorld.map.start');
    if (isPathTarget(id)) return pathById.get(pathOfTarget(id))?.title ?? id;
    return world.places.get(id)?.label ?? world.blocks.get(id)?.label ?? world.entries.get(id)?.label ?? lines.lines.get(id)?.name ?? flowById.get(id)?.name ?? id;
  }, [world, lines, flowById, t, pathById]);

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
    /* 2026-11-12 (Prompt 25) — „Idź tą drogą": die Pläne der offenen Schritte des Weges aneinander (`pathPlan`). */
    /* 2026-11-14 — ohne die übersprungenen Schritte (`NavSession.skipped`). */
    if (isPathTarget(nav.target)) { const p = pathById.get(pathOfTarget(nav.target)); return p === undefined ? null : withoutSkipped(pathPlan(pctx, p, nav.choices, refreshed), nav.skipped); }
    return world.places.has(nav.target) ? withoutSkipped(planRoute(state, nav.target, { choices: nav.choices, refreshed }), nav.skipped) : null;
  }, [nav, state, world, pathById, pctx, refreshed]);
  /* 2026-11-14 (Eigentümer: „übersprungene Schritte bleiben an ihrem Platz, nur grau") — die Folge des Weges MIT den übersprungenen. */
  const navOrder = useMemo(() => {
    if (nav === null || nav.paused === true || (nav.skipped ?? []).length === 0) return null;
    if (isPathTarget(nav.target)) { const p = pathById.get(pathOfTarget(nav.target)); return p === undefined ? null : pathPlan(pctx, p, nav.choices, refreshed).steps; }
    return world.places.has(nav.target) ? planRoute(state, nav.target, { choices: nav.choices, refreshed }).steps : null;
  }, [nav, state, world, pathById, pctx, refreshed]);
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
    else if (chosen.kind === 'qpath') out({ kind: 'qpath', id: chosen.id });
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
  const pendingShow = useRef<{ readonly kind: 'place' | 'section' | 'region' | 'qpath'; readonly id: string } | null>(null);
  const showOnMap = (kind: string, id: string) => {
    if (kind !== 'place' && kind !== 'section' && kind !== 'region' && kind !== 'qpath') return;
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
      2026-12-19 (owner: „Powtórz (13)" asked nothing) — a review from the map runs in the MAP'S scope: the map conquers towers by the
      world model (evidence, credits and runs together), while `reviewScopeFor` reads stored runs only — the run blocked every
      answered card of a tower conquered by evidence and ended at once with „0 cards". `scope: state` makes `reviewable` the same
      rule on both sides (`scripts/app-wm-review-empty-check.mjs`).
    */
    setRunning({ kind: 'cards', key: `${review ? 'review' : 'learn'}:${Date.now()}`, source: { plan, cards, title, ...(review ? { review: true, scope: state } : {}) } });
  };
  const findFlow = (id: string): Flow | undefined => { const d = lib.docs('flow').find((one) => one.id === id); return d === undefined ? undefined : readFlow(d.id, d.data); };
  /* Einen Abschnitt fahren: die Erzählung an seinem Anfang — an einer Wahl gleich im Zweig (`jumpTo.exit`). */
  /* 2026-11-14 — welcher Abschnitt eben gefahren wurde (nach seiner Erzählung zeigt die Karte, wie es von dort weitergeht). */
  const lastTravel = useRef<string | null>(null);
  const travel = (sectionId: string, again = false) => {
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
    if (again) { setRunning({ kind: 'story', key: `story:${full.id}:${Date.now()}`, flow: full, jump: null, fresh: true }); return; }
    setRunning({ kind: 'story', key: `story:${full.id}:${Date.now()}`, flow: full, jump: step === null ? null : { step, at: Date.now(), ...(exit === undefined ? {} : { exit }) } });
  };
  /*
    „Prowadź mnie tutaj" (Knopf oder Doppelklick auf die Säule): die Navigation steht, das Feld des Ortes schliesst sich.
    2026-11-14 (Eigentümer: „die Seite soll klar sagen, was sie tut: so viele Schritte; dann zeigt eine Animation, dass wir den
    ersten machen — und man kann ihn überspringen") — nicht mehr gleich hinein: zuerst die Karte des Weges mit der Ansage des
    ersten Schrittes (beginnen oder überspringen). Übersprungenes bleibt, solange das Ziel dasselbe ist.
  */
  const lead = (target: string, via?: string) => {
    const same = nav !== null && nav.target === target;
    const choices = new Map<string, string>(same ? nav.choices : []);
    if (via !== undefined) for (const k of lines.sections.get(via)?.introduces ?? []) for (const p of world.cardPlaces.get(k) ?? []) choices.set(p, via);
    setOverview(true);
    setAskNext(false);
    setLastDone(null);
    setNav({ target, choices, ...(same && nav.skipped !== undefined ? { skipped: nav.skipped } : {}) });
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
    setNav({ target: nav.target, choices: nav.choices });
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
  /* 2026-11-12 (Prompt 25) — „Idź tą drogą": wie „Prowadź mnie tutaj", das Ziel ist der Weg; sind seine Schritte schon erledigt, gleich der Abschluss. */
  const leadPath = (id: string) => {
    const p = pathById.get(id);
    if (p !== undefined && pathPlan(pctx, p).steps.length === 0) { if (p.check !== null) startCheck(p); return; }
    lead(`${PATH_TARGET}${id}`);
  };
  const checkRef = useRef<{ readonly path: string; readonly at: number; readonly keys: readonly string[] } | null>(null);
  const startCheck = (p: QPath) => {
    if (p.check === null) return;
    const title = t('cogitaWorld.paths.checkTitle', { name: p.title });
    if (p.check.kind === 'questions') {
      const list = p.check.questions.map((q) => cardOfQ(q)?.key).filter((k): k is string => k !== undefined).map((k) => cardByKey.get(k)).filter((c): c is Card => c !== undefined);
      if (list.length === 0) { setNote(t('cogitaWorld.panel.nothing')); return; }
      setNote(null);
      checkRef.current = { path: p.id, at: Date.now(), keys: list.map((c) => c.key) };
      setRunning({ kind: 'cards', key: `qcheck:${Date.now()}`, source: { plan: readPlan(list, { mode: 'once', order: 'general', pick: 'next' }), cards, title } });
      return;
    }
    /* Eine Folie: „Teraz możesz odpowiedzieć …" — gezeigt ist bestanden. */
    const flow = readFlow(`~qcheck:${p.id}`, { name: title, start: 's', graph: { nodes: [{ id: 's', type: 'show', x: 0, y: 0, config: { of: p.check.slide } }, { id: 'e', type: 'end', x: 0, y: 0, config: {} }], edges: [{ id: 's-e', from: 's', out: 'next', to: 'e', in: 'in' }] } });
    setNote(null);
    checkRef.current = { path: p.id, at: Date.now(), keys: [] };
    setRunning({ kind: 'story', key: `qcheck:${Date.now()}`, flow, jump: null });
  };
  /* 2026-12-17 (Regionen, test) — „Sprawdź region": die vorhandene Einstufung (Schritt "explore"), auf die Türme der Region beschränkt. */
  const startExplore = (towers: readonly string[], title: string) => {
    const flow = readFlow(`~rgcheck:${towers[0] ?? ''}`, { name: title, start: 'x', graph: { nodes: [{ id: 'x', type: 'explore', x: 0, y: 0, config: { scope: [...towers], title } }, { id: 'e', type: 'end', x: 0, y: 0, config: {} }], edges: [{ id: 'x-e', from: 'x', out: 'done', to: 'e', in: 'in' }] } });
    setNote(null);
    setRunning({ kind: 'story', key: `rgcheck:${Date.now()}`, flow, jump: null });
  };
  const act: PanelActions = {
    travel,
    learn: (keysOf, title) => startCards(keysOf, title, false),
    review: (keysOf, title) => startCards(keysOf, title, true),
    /* 2026-11-14 (Eigentümer) — alles, was übergeben ist (am Haus: jede gesehene Karte), nicht nur Karten eroberter Türme. */
    repeat: (keysOf, title) => {
      const list = cardsOf(keysOf);
      /*
        2026-11-12 (Einstufung) — die nie gefragten Karten gutgeschriebener Türme sind fällig, aber sie überfluten die Wiederholung
        nicht: höchstens PLACED_PER_RUN je Wiederholung, die der zuletzt gutgeschriebenen Türme zuerst.
      */
      const placedUnseen = [...state.places].filter(([, ps]) => ps.placed > 0).sort((a, b) => b[1].placed - a[1].placed)
        .flatMap(([, ps]) => ps.cards.filter((k) => state.band(k) === 'unseen' && !list.some((c) => c.key === k))).slice(0, PLACED_PER_RUN);
      list.push(...cardsOf(placedUnseen));
      if (list.length === 0) { setNote(t('cogitaWorld.panel.nothing')); return; }
      setNote(null);
      setRunning({ kind: 'cards', key: `review:${Date.now()}`, source: { plan: readPlan(list, { mode: 'once', order: 'random', pick: 'weighted' }), cards, title } });
    },
    run: (place) => { setNote(null); setRunning({ kind: 'run', key: `run:${place}:${Date.now()}`, place }); },
    /* 2026-11-14 — wer sich zu einem Turm führen lässt, hat ihn zum Ziel (wie der Doppelklick). */
    lead: (target, via) => { if (world.places.has(target)) setGoal(target); lead(target, via); },
    show: (kind, id) => showOnMap(kind, id),
    ...(onOpen === undefined ? {} : { open: onOpen })
  };
  /* Trenuj: led to the first training tower (the host's own way: its explanation path with the way card). */
  const playHost: PlayHost | null = learner === null ? null : { learner, cardsByGroup, lang, onTrain: (towers) => { const first = towers[0]; if (first !== undefined) act.lead(first); }, onMode: (m) => setAttacking(m === 'run') };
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
    if (step.kind === 'travel') { travel(step.section); return; }
    if (step.kind === 'review') {
      const scopeOf = (step.towers ?? []).flatMap((p) => state.places.get(p)?.cards ?? []);
      pendingRefresh.current = [...new Set([...step.cards, ...scopeOf])];
      startCards(step.cards, nameOf(step.place), false, scopeOf);
      return;
    }
    if (step.kind === 'learn' || step.kind === 'know') { startCards(step.cards, nameOf(step.place), false); return; }
    if (step.kind === 'run') act.run(step.place);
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
  const startsFull = useContext(MapStartsFull) && !following && onPick === null;
  const startedFull = useRef(false);
  useEffect(() => { if (startsFull && rgData !== null && !startedFull.current) { startedFull.current = true; enterFull('page'); } }, [startsFull, rgData !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-13 — aus dem Spiel heraus (×, Esc) zurück zur Seite, wenn der Öffnende das will (`MapFullLeave`). */
  const leaveFull = useContext(MapFullLeave);
  const wasFull = useRef(false);
  useEffect(() => {
    if (full !== null) { wasFull.current = true; return; }
    if (wasFull.current && leaveFull !== null) { wasFull.current = false; leaveFull(); }
  }, [full, leaveFull]);
  /* 2026-11-12 — beim Laden die Frage: Vollbild, ganze Seite oder als Teil der Seite (WorldInvite.tsx). */
  const [invite, setInvite] = useState(() => (following || onPick !== null || startsFull ? false : inviteWanted()));
  /* Ein Teil im Vollbild füllt den Platz und steht still (wmRunFit.ts). */
  const runViewRef = useRef<HTMLDivElement | null>(null);
  /* Der Teil des Weges, der eben über „Dalej" begann (oben im Teil: „Teil n von m"). */
  const wayPartNext = useRef<WayPart & { at: number } | null>(null);
  const [wayPart, setWayPart] = useState<WayPart | null>(null);
  /* Woher man in einen Teil des Vollbilds kommt — danach die Richtung, in der er hereinkommt. */
  const lastTab = useRef<FullTab>('map');
  const enterAs = useRef<'zoom' | 'rise' | 'left' | 'right'>('rise');
  useRunFit(runViewRef, full !== null && running !== null && fullTab === 'run');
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

  useEffect(() => { if (running !== null) setSheet(null); }, [running]);
  useEffect(() => {
    if (running !== null) {
      setFullTab('run');
      setAskNext(false);
      const part = wayPartNext.current;
      wayPartNext.current = null;
      if (finSnap.current?.snap.key !== running.key) setWayPart(part !== null && Date.now() - part.at < 3000 ? part : null);
      if (finSnap.current?.snap.key === running.key) return;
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
    /* 2026-11-12 (Prompt 25) — ein Abschluss ging zu Ende: bestanden, wenn jede seiner Fragen zuletzt ganz richtig war (eine Folie: gezeigt). */
    const ck = checkRef.current;
    if (ck !== null) {
      checkRef.current = null;
      const passed = ck.keys.every((k) => { const m = (learner?.marks(k) ?? []).filter((x) => x.at >= ck.at); return m.length > 0 && m[m.length - 1]!.correctness >= RIGHT; });
      if (passed && learner !== null) void learner.keepPathDone(ck.path, Date.now()).catch(() => undefined);
      setNote(t(passed ? 'cogitaWorld.paths.passed' : 'cogitaWorld.paths.notPassed'));
      showOnMap('qpath', ck.path);
      if (nav !== null && nav.target === `${PATH_TARGET}${ck.path}` && passed) setNav(null);
    }
    /*
      2026-11-14 (Eigentümer: „statt der Seite ‚Koniec — Co dalej‘ soll die Karte zeigen, wie der Weg weitergeht") — eine Erzählung
      endet immer auf der Karte; ohne geführten Weg ist danach der Turm gewählt, zu dem sie führte: über ihm stehen seine Wege weiter
      (oder Odkryj / Zdobądź od razu), die Kamera gleitet hin.
    */
    const went = lastTravel.current;
    lastTravel.current = null;
    if (went !== null && ck === null && tt === null) {
      const to = lines.sections.get(went)?.to;
      if (to !== undefined && world.places.has(to)) showOnMap('place', to);
    }
    /* 2026-11-10 (Eigentümer: „eine vorbereitete Welt") — nach einem Teil im Vollbild die Karte (sie zeigt, was sich änderte), darüber die Seite des Weges. */
    setFullTab((x) => (x === 'run' ? 'map' : x));
    const was = finSnap.current;
    finSnap.current = null;
    if (was === null) return;
    setLastDone(was.snap.done);
    if (tt !== null) setAskNext(true);
    /* 2026-11-10 (Eigentümer: „nach einem Schritt eine Folie mit der Statistik, dann die Karte mit den Änderungen") — auch ohne Vollbild. */
    setFinished({ ...was, end: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Wechsel dessen, was läuft
  }, [running]);
  useEffect(() => { if (full === null) setFinished(null); }, [full]);
  const panel: PanelCtx = { state, t, canLearn: learner !== null, colours, nameOf, act };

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
  */
  const pendingFin = running === null && finSnap.current !== null;
  /*
    2026-11-14 (Eigentümer: „am Ziel soll von selbst eine Animation kommen und der Weg zu Ende sein") — IST DER WEG AM ZIEL (nichts
    mehr zu tun, keine Tafel mehr offen), endet er von selbst: über der Karte steigt die Fahne mit dem Namen des Ziels auf, die
    Navigation ist aus. Nicht von selbst: ein Weg zu einer Frage, deren Abschluss („Sprawdź się") noch offen ist, und ein Weg mit
    übersprungenen Schritten (dort lassen sie sich nachholen).
  */
  const [arrival, setArrival] = useState<{ readonly name: string; readonly id: number } | null>(null);
  useEffect(() => {
    if (tt === null || tt.upcoming.length > 0 || running !== null || finished !== null || pendingFin) return;
    if (tt.done.some((x) => skippedSet.has(stepKey(x)))) return;
    const qp = isPathTarget(tt.target) ? pathById.get(pathOfTarget(tt.target)) : undefined;
    if (qp !== undefined && qp.check !== null && pathStatus(pctx, qp) !== 'done') return;
    setArrival({ name: nameOf(tt.target), id: Date.now() });
    setGoalDone(null);
    setNav(null);
    setAskNext(false);
    setOverview(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur, wenn der Weg am Ziel ist und nichts mehr darüber liegt
  }, [tt, running, finished, pendingFin]);
  useEffect(() => {
    if (arrival === null) return undefined;
    const id = window.setTimeout(() => setArrival(null), 4200);
    return () => window.clearTimeout(id);
  }, [arrival]);
  const playHeld = pendingFin || finished !== null;
  const mapShown = running === null && rgData !== null && (full === null || fullTab !== 'points') && gateOpen;
  /* 2026-11-10 (Eigentümer: „die Kamera fährt zum ersten Schritt, dann zum zweiten …") — sobald die Karte zu sehen ist, gleitet sie zum jetzigen Schritt. */
  const nowStep = tt?.upcoming[0];
  const nowKey = nowStep === undefined ? null : stepKey(nowStep);
  useEffect(() => {
    if (!mapShown || nowStep === undefined) return;
    if (nowStep.kind === 'travel') mapRef.current?.glide('section', nowStep.section); else mapRef.current?.glide('place', nowStep.place);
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
  /* Die Zahlen des eben beendeten Teils (sie folgen dem Stand: ein Durchgang speichert, Punkte kommen nach). */
  const finStats = useMemo(() => {
    if (finished === null) return null;
    const { snap, end, flow } = finished;
    const marks: { correctness: number }[] = [];
    if (learner !== null) for (const k of snap.bands.keys()) for (const m of learner.marks(k)) if (m.at >= snap.at && m.at <= end + 1000) marks.push(m);
    return finishStats(snap, {
      band: state.band, level: (p) => state.places.get(p)?.level ?? 0, conquered: (p) => state.places.get(p)?.conquered === true,
      perfect: (p) => levels.get(p)?.perfect === true, done: tt === null ? null : new Set(tt.done.map(stepKey)),
      arrived: tt !== null && snap.target === tt.target && tt.upcoming.length === 0,
      visited: flow === null ? 0 : positionFor(progress?.positions, flow)?.visited.length ?? 0,
      marks, points: rewards !== null && events !== null ? pointsSince(events, snap.at, () => undefined).sum : 0, end, levels: eff.levels,
      share: state.settings.knownShare,
      way: (id) => { const x = state.sections.get(id); return x === undefined ? undefined : { open: x.open, met: x.ticket.met, travelled: x.travelled }; },
      startOf: (id) => lines.sections.get(id)?.from
    });
  }, [finished, state, levels, tt, progress, events, learner, rewards, eff.levels, lines]);
  /*
    2026-12-19 — „DO PRZECZYTANIA” ON THE RESULT: conquest (the answers via `run:<id>`), training (`learn:`) and revision (`review:`) —
    rebuilt from the stored answers of the part (its time window); the self-check (`check:`, `qcheck:`) keeps its own summary.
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
  /* Hat sich nichts getan, gibt es keine Seite — mit einem Weg steht dann gleich er da. */
  useEffect(() => { if (finStats !== null && !finStats.worth && !finHasReading) { setFinished(null); if (tt !== null) setAskNext(true); } }, [finStats]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const onPlayback = (e: PlayEvent) => {
    if (e.kind === 'start') { held.prime(e.id, 0); held.set(e.points); return; }
    if (e.kind === 'points') { held.set(held.get() - e.n); return; }
    if (e.kind === 'end') { held.set(0); if (lastPlay.current?.kind === 'return') setReplayUntil(Date.now() + REPLAY_MS); return; }
    const pts = e.places.reduce((s, id) => s + (lastPlay.current?.points.get(id) ?? 0), 0);
    setWon({ names: e.places.map((id) => world.places.get(id)?.label ?? id), points: pts });
  };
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
      for (const ps of state.places.values()) if (ps.conquered) conquered += 1;
      const m = {
        regions: (rgData?.map.regions ?? []).filter((r) => r.towers.every((id) => state.places.get(id)?.conquered === true)).length,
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

  /* Die Fragen an einem Ort: die Wege, die dort beginnen (am Start `home`, an einem Turm `p:<id>`), solange ihre Schritte nicht alle gegangen sind. */
  const pathsAt = (key: string): readonly QPath[] => paths.filter((p) => {
    const first = p.steps[0];
    if (first === undefined || stepsDone(pctx, p)) return false;
    const at = first.kind === 'place' ? first.place : lines.sections.get(flowSections(lines, first.flow, first.from)[0] ?? '')?.from ?? null;
    if (at === null) return false;
    return anchorKey(at === HOME ? { kind: 'home' } : { kind: 'place', place: at }) === key && (at === HOME || world.places.has(at));
  });
  /* The roads of the running way: shown as the route of the map while nothing else is chosen. */
  const wayRoute = useMemo(() => (navPlan === null ? null : [...routeFocus(navPlan, state, lines).remaining]), [navPlan, state, lines]);
  const [fullOf, setFullOf] = useState<string | null>(null);
  const [repeatAt, setRepeatAt] = useState(keptRepeatAt);
  const homePool = useMemo(() => homeRepeatPool(state), [state]);

  /*
    Nach einem Teil: zuerst die Folie mit seinen Zahlen (über der Karte, ganz); dann — von selbst oder mit einem Klick — die Karte,
    die abspielt, was sich änderte, und unten der Weg mit dem geschafften Schritt.
  */
  const [flights, setFlights] = useState<{ readonly id: number; readonly list: readonly Flight[] } | null>(null);
  /* Was die Tafel brachte, fliegt beim Schliessen zur Karte: gemessen, solange die Tafel noch steht. */
  const flightsNow = (): Flight[] => {
    const pb = lastPlay.current, pl = mapRef.current, h = hostRef.current;
    if (pb === null || pl === null || h === null || finStats === null) return [];
    const src = (key: string) => {
      const el = h.querySelector(`[data-fin-src="${CSS.escape(key)}"]`);
      if (el === null) return null;
      const r = el.getBoundingClientRect();
      return r.width === 0 ? null : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const opened = finStats.consequences.flatMap((c) => (c.kind === 'opened' ? [c.section] : []));
    return flightsOf(pb, opened, src, (kind, id) => pl.spot(kind, id));
  };
  const toMapAfter = () => {
    const list = flightsNow();
    setFinished(null); setFullTab('map'); if (tt !== null) setAskNext(true);
    if (list.length > 0) setFlights({ id: Date.now(), list });
  };
  const finSlide: ReactNode = finished !== null && finStats !== null && (finStats.worth || finHasReading) ? (
    <FinishShow stats={finStats} title={finished.snap.title} t={t} nameOf={nameOf} sectionName={(id) => { const s = lines.sections.get(id); if (s === undefined) return id; const line = lines.lines.get(s.line)?.name ?? ''; return line === '' ? nameOf(s.to) : `${line} → ${nameOf(s.to)}`; }}
      next={null} onNext={null} onWay={null} onClose={toMapAfter}
      onShow={(kind, id) => { toMapAfter(); act.show(kind, id); }}
      paused={tt !== null && finStats.just.length === 0 && (finStats.kind === 'story' || finStats.kind === 'cards')} tower={null}
      auto={!finHasReading} reading={finHasReading ? <ReadingList lib={lib} cards={cards} answers={finReading} learner={learner} /> : null} />
  ) : null;
  const inviteOn = invite && full === null && running === null && rgData !== null && gateOpen;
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
  });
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
  const author = useAuthorMode({ writes, lib, world, lines, geometry: rgData?.island.geometry ?? null, paths, pathById, flowById, findFlow, nameOf, t });
  /* Die Knöpfe über einem gewählten Turm und am Start. */
  const buttons = learnerButtons({ bs: state, state, lines, t, nameOf, act, levelsCount: eff.levels, levels, pathsAt, leadPath, conquerFully: setFullOf, homePool, repeatAt, setRepeatAt, startTour: () => mapRef.current?.tour() });

  /* Was gerade läuft (eine Erzählung, ein Durchgang, Karten): ohne Vollbild statt der Karte, im Vollbild als eigener Teil. */
  /* Mit Navigation gleich der Weg (im selben Zug, sonst blitzte die Karte einen Augenblick auf). */
  const backToMap = () => { if (tt !== null) setAskNext(true); setRunning(null); followHost.backOnMap(); };
  const runNode: ReactNode = running === null ? null
    : running.kind === 'story' ? (
      /* Die Karte hat die Fahrkarte geprüft: der Spieler sperrt nicht noch einmal (an Umsteigeorten steigt man mitten ein). */
      <div className="cg-ls-run" data-world-running="story" data-world-running-flow={running.flow.id}>
        {/* 2026-11-24 (Tryb prowadzony) — auch während einer Erzählung: wie viele geantwortet haben, „Pokaż wyniki". */}
        {followHost.runBar}
        <FlowPlayer key={running.key} flow={running.flow} content={contentOfLibrary(lib, cards)} learner={learner} onClose={backToMap} backLabel={t('cogitaWorld.panel.mapShort')} jumpTo={running.jump} fresh={running.fresh === true} gate={false} endToClose {...(followHost.lessonLink === null ? {} : { lesson: followHost.lessonLink })} />
      </div>
    ) : running.kind === 'run' && learner !== null ? (
      <div className="cg-ls-run" data-world-running="run">
        <WorldRun lib={lib} learner={learner} place={running.place} name={world.places.get(running.place)?.label ?? running.place} cards={cardsOf(state.places.get(running.place)?.cards ?? world.places.get(running.place)?.cards ?? [])} onClose={backToMap} />
      </div>
    ) : running.kind === 'cards' ? (
      <div className="cg-ls-run" data-world-running={running.key.split(':')[0]}>
        <p className="cg-ls-back"><button type="button" className="wk-link-btn" onClick={backToMap} data-world-back="">‹ {t('cogitaWorld.panel.backToMap')}</button></p>
        {/* 2026-11-10 — zu Ende: gleich zurück zur Karte (keine Seite „fertig"). */}
        <RevisionRun key={running.key} lib={lib} learner={learner} source={running.source} onClose={() => { pendingRefresh.current = null; backToMap(); }} backToMap={backToMap} onDone={() => { markRefreshed(); backToMap(); }} doneNow />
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
  /* Ein Schritt in der Kette angeklickt: die Karte gleitet dorthin, sein Turm (oder seine Spur) leuchtet. */
  const showStep = (s: PlanStep) => {
    if (s.kind === 'travel') mapRef.current?.glide('section', s.section); else mapRef.current?.glide('place', s.place);
  };
  const wayOpen = overview || askNext;
  const wayCard: ReactNode = tt === null || running !== null || finished !== null ? null : wayOpen ? (
    <div className="cg-wm-waycard" data-world-next-page="">
      <NextView tt={tt} ctx={panel} rules={rules} just={askNext ? just : new Set()} card onShow={showStep} onSkip={(s) => skipStep(stepKey(s))} onRestore={(s) => restoreStep(stepKey(s))} order={navOrder} skipped={skippedSet} onUnskip={unskip}
        onGo={(s) => setSheet(s)} onPrepare={(s) => { closeWay(); prepareStep(s); }} direct={(s) => { const d = directOf(s); return d === null ? null : { label: d.label, go: () => { closeWay(); d.go(); } }; }}
        onMap={closeWay} onEnd={() => { pauseNav(); closeWay(); }} auto={askNext && lastDone !== null && just.size > 0}
        arrived={(() => {
          const p = isPathTarget(tt.target) ? pathById.get(pathOfTarget(tt.target)) : undefined;
          if (p === undefined) return null;
          if (pathStatus(pctx, p) === 'done') return <p className="wk-note" data-world-path-done="">{t('cogitaWorld.paths.done')}</p>;
          return p.check === null ? null : <button type="button" className="wk-btn cg-wm-go" onClick={() => { closeWay(); startCheck(p); }} data-world-path-check="">{t('cogitaWorld.paths.checkNow')} ▶</button>;
        })()}
        more={(
          <details className="cg-wm-allparts" data-world-all-parts="">
            <summary title={t('cogitaWorld.map.fullPath')} aria-label={t('cogitaWorld.map.fullPath')}>≡</summary>
            <NavPanel tt={tt} ctx={panel} rules={rules} onGo={(s) => { closeWay(); go(s); }} onPrepare={(s) => { closeWay(); prepareStep(s); }} onEnd={() => { pauseNav(); closeWay(); }}
              onChoose={(place, section) => setNav((n) => (n === null ? n : { ...n, choices: new Map([...n.choices, [place, section]]) }))} />
          </details>
        )} />
    </div>
  ) : (
    <button type="button" className="cg-wm-waybar" onClick={() => setOverview(true)} data-world-way-open="">
      <PartIcon kind="target" /> {t('cogitaWorld.way.title', { name: nameOf(tt.target) })} · {t('cogitaWorld.nav.progress', { done: tt.done.length, all: tt.done.length + tt.upcoming.length })} ▴
    </button>
  );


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
  /* Was ein Modus unterdrückt, endet: die Frage nach Vollbild oder Seite. */
  useEffect(() => { if (mm.suppress.invite) setInvite(false); }, [mm.suppress.invite]);
  /* The map tour starts by itself once per world on this device, when nothing else has the map. */
  const tourAuto = learner !== null && rgData !== null && onPick === null && !invite && !sel.active && !following && !leadingNow && pathMode !== 'lesson' && running === null && !mm.suppress.tour && gateOpen;

  useEffect(() => { if (running === null) setLoadRun(false); }, [running]);
  /* -- 2026-12-19 — what can be done while the world loads (only with its data there; nothing that needs the drawn map) ---------- */
  const tl = loaded;
  const progressIn = learner !== null && model.ready && rgData !== null;
  /* Coming back from such a run shows the map at once: the question how to open it (full screen / page) is not asked then — the menu has both. */
  const fromLoading = (start: () => void) => { setLoadRun(true); setInvite(false); start(); };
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
  useEffect(() => { mapBoxRef.current?.toggleAttribute('inert', !gateOpen); });

  const host = (body: ReactNode) => (
    <div ref={hostRef} className={`cg-ls cg-wm-host${loadLayer !== null ? ' is-loading' : ''}${loadStrip !== null ? ' is-behind-load' : ''}${compact ? ' is-compact' : ''}${full !== null ? ` is-full is-${full}` : ''}${mm.hostClass === '' ? '' : ` ${mm.hostClass}`}`} {...mm.hostData} data-world-full-mode={full ?? ''} data-world-view={viewKey} data-world-places={world.places.size} data-world-lines={lines.lines.size} data-world-paths={pathMode}
      data-world-island={rgData?.island.hash ?? ''} data-world-levels={eff.levels} data-world-nav={nav?.target ?? ''} data-world-gate={gateOpen ? 'open' : 'closed'} data-world-due={dueAll.count}>
      {body}
      {loadLayer}
      {more}
      {finSlide}
      {finSlide === null && pendingFin && <div className="cg-wm-fin is-pending" aria-hidden="true" data-world-finish-pending="" />}
      {contest.modal}
      {inviteOn && <WorldInvite t={t} compact={compact} onScreen={() => { setInvite(false); enterFull('screen'); }} onPage={() => { setInvite(false); enterFull('page'); }} onStay={() => setInvite(false)} />}
      {flights !== null && <WorldFlight key={flights.id} flights={flights.list} locate={(kind, id) => mapRef.current?.spot(kind, id) ?? null} onDone={() => setFlights(null)} />}
    </div>
  );


  if (world.places.size === 0) return <p className="cg-muted" data-world-empty="">{t('cogitaWorld.map.empty')}</p>;

  const hasSide = note !== null;
  const modes = WORLD_MODES.filter((m) => m !== 'gaps' || learner !== null);
  const goalPath = goal !== null && isPathTarget(goal) ? pathById.get(pathOfTarget(goal)) ?? null : null;
  const goalSteps = goal === null ? 0 : goalPath !== null ? pathPlan(pctx, goalPath).steps.length : state.conquestOrder(goal).length;
  const wonNames = won === null ? '' : won.names.slice(0, 2).join(', ') + (won.names.length > 2 ? ` +${won.names.length - 2}` : '');
  /* Im Vollbild steht der Fahrplan in seinem eigenen Teil (Trasa), nicht über der Karte. */
  const sideShown = hasSide;
  /* The buttons over a tower: the learner's, rebuilt by every mode above (the class's „Prowadź tutaj" / „Zadaj"). */
  const towerButtons = (id: string) => (id === HOME ? buttons.tower(id) : mm.buttonsFor({ kind: 'place', id }, buttons.tower(id)));
  /* More of a question path's panel (its actions and its layer steps) in the map's own panel. */
  const pathExtra = (id: string): ReactNode => {
    const qp = pathById.get(id);
    if (qp === undefined) return null;
    const repeatable = pathCards(state, lines, qp).filter((k) => state.band(k) !== 'unseen');
    return (
      <>
        <PathActions path={qp} pctx={pctx} t={t} canLearn={learner !== null} onGo={() => leadPath(qp.id)} onCheck={qp.check === null ? null : () => startCheck(qp)}
          onRepeat={repeatable.length === 0 ? null : () => panel.act.review(repeatable, qp.title)} deeper={qp.deeper === null ? null : pathById.get(qp.deeper) ?? null} onOpen={(pid) => showOnMap('qpath', pid)} />
        <PathLayerSteps path={qp} pctx={pctx} />
      </>
    );
  };
  /* Where the map stood when it was left (a story or cards ran): it opens there again. */
  const resume = ((): { readonly at?: string; readonly tower?: string; readonly regionPanel?: boolean; readonly item?: LayerItem } | undefined => {
    const c = lastChosen.current;
    if (rgData === null || c === null || pendingShow.current !== null) return undefined;
    if (c.kind === 'place') { const leaf = rgData.map.leafOf.get(c.id); return rgData.map.towers.has(c.id) ? { tower: c.id, ...(leaf === undefined ? {} : { at: leaf }) } : undefined; }
    if (c.kind === 'region') return rgData.map.nodes.has(c.id) ? { at: c.id, regionPanel: true } : undefined;
    if (c.kind === 'story' || c.kind === 'lab' || c.kind === 'lesson') return { item: { kind: c.kind, id: c.id } };
    if (c.kind === 'qpath') return { item: { kind: 'path', id: c.id } };
    return undefined;
  })();
  /* r8 Part 1: the buttons that open the full page / full screen stand in the map's own top bar (never over its breadcrumb). */
  const fullButtons: ReactNode = full !== null ? null : (
    <div className="cg-wm-fullbtns" role="group" aria-label={t('cogitaWorld.map.fullOn')}>
      <button type="button" className="cg-wm-fullbtn" onClick={() => enterFull('screen')} title={t('cogitaWorld.map.fullSays')} data-world-full="screen">⛶ <span>{t('cogitaWorld.map.fullOn')}</span></button>
      <button type="button" className="cg-wm-fullbtn" onClick={() => enterFull('page')} title={t('cogitaWorld.map.pageSays')} data-world-full="page">▣ <span>{t('cogitaWorld.map.pageOn')}</span></button>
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
        <div className="cg-wm-top">
          {/* 2026-11-24 (Eigentümer) — alles, was man an der Karte einstellt, in EINEM Menü: ☰ oben links. */}
          <MapMenu t={t} shown={shownMode} onMode={(m) => setMode(m as typeof shownMode)} teaching={mm.menu.teaching} classBody={mm.menu.classBody}
            modes={modes.map((m) => ({ key: m, label: `${m === 'all' ? T.modeAll : m === 'known' ? T.modeKnown : m === 'discover' ? T.modeDiscover : m === 'due' ? T.modeDue : SC.gaps}${m === 'gaps' && gapsNow.gaps.size > 0 ? ` (${gapsNow.gaps.size})` : ''}${m === 'due' && learner !== null && dueAll.count > 0 ? ` (${dueAll.count})` : ''}` }))}
            onCheck={learner !== null ? checkAll : null} checkLabel={SC.check} onFull={mm.suppress.full ? null : enterFull} full={full} onExit={exitFull}
            classes={mm.menu.classes} live={mm.menu.live} contest={mm.menu.contest}
            onTour={learner !== null && rgData !== null && !mm.suppress.tour && onPick === null ? () => mapRef.current?.tour() : null}
            parts={me !== null && parts.canPick ? { now: parts.label, onPick: () => askParts(lib.libraryId) } : null}
            mapCheck={following || onPick !== null || !writes ? null : { on: mapCheck, toggle: () => setMapCheck((x) => !x) }} />
          {learner !== null && rewards !== null && <RewardBoard learner={learner} rules={rewards} rename={rename} shape="strip" hidden={compact ? POINTS_HIDDEN_SMALL : POINTS_HIDDEN} live={false} hold={held} />}
        </div>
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
            <button type="button" className="wk-link-btn" onClick={() => (goalPath !== null ? showOnMap('qpath', goalPath.id) : act.show('place', goal))} data-world-goal-show="">{W.show}</button>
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
            : <MapView ref={mapRef} data={rgData} model={model} play={playHost} world={world} lines={lines} state={state} t={t} nameOf={nameOf} lineColour={colours} pillarWidth={pillarWidth} heightScale={heightScale} worldName={baseName} buttons={towerButtons} tour={{ auto: tourAuto, seenKey: scope }} canLearn={learner !== null} act={act}
              explore={learner === null ? null : startExplore} goal={mm.draw.goal ?? null} levels={eff.levels} mapCheck={mapCheck} storyAt={rgStoryAt} under={mm.draw.under ?? null}
              routeLink={(to, id, lesson) => (lesson ? (to === 'self' ? href('zajecia', id, 'sam') : href('zajecia', id)) : to === 'self' ? href('odcinki', id) : null)} teacher={writes} cardTime={(k) => cardByKey.get(k)?.time ?? 1}
              compact={compact} full={full !== null} following={mm.camera.following} follow={mm.camera.follow} {...(mm.camera.onCamera === undefined ? {} : { onCamera: mm.camera.onCamera })}
              playback={mm.suppress.playback ? null : lastPlay.current} onPlayback={onPlayback} hold={!mm.suppress.playback && playHeld} playAfter={PLAY_AFTER_MS}
              tasks={mm.draw.tasks ?? null} portals={portals} hiddenLanes={mm.draw.hiddenLanes ?? null} modeLit={mm.draw.lit ?? null}
              intercept={mm.intercept} onChoose={onChoose} focusOn={following ? focusOn : null} wayRoute={wayRoute}
              {...(resume === undefined ? {} : { initial: resume })}
              pathExtra={pathExtra} towerExtra={(id) => <WorldsSection data={lib.entry(id)?.data} compact />} corner={fullButtons} onDrawn={onDrawn} />}
          {fullOf !== null && (
            <FullConquerSheet name={nameOf(fullOf)} levels={eff.levels} rules={rules} reached={levels.get(fullOf)?.level ?? 0} perfect={levels.get(fullOf)?.perfect === true} t={t}
              onClose={() => setFullOf(null)} onStart={() => { const id = fullOf; setFullOf(null); act.run(id); }} />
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
              <StepSheet step={sheet} n={tt.done.length + at + 1} all={tt.done.length + tt.upcoming.length} ctx={panel} rules={rules}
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
          {replayUntil > 0 && lastPlay.current !== null && (
            <button type="button" className="cg-wm-replay" onClick={() => mapRef.current?.replay()} data-world-replay="">
              <svg viewBox="-8 -8 16 16" aria-hidden><path d="M5.2,-2.6 A6,6 0 1 0 6,1.4 M5.2,-2.6 L1.6,-3.2 M5.2,-2.6 L5.8,0.8" /></svg>{MW.replay}
            </button>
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
  */
  /* 2026-12-19 — a run started from the loading layer: the map stays mounted behind it (same key, same place: never remounted). */
  if (full === null && runNode !== null) {
    return host(loadRun
      ? <>{loadStrip}{partBanner}{runNode}<div key="map" ref={mapBoxRef} className="cg-wm-inline cg-wm-behind" aria-hidden="true">{mapBody}</div></>
      : <>{partBanner}{runNode}</>);
  }
  if (full === null) return host(<><div key="map" ref={mapBoxRef} className="cg-wm-inline">{mapBody}</div></>);

  /* -- Vollbild: jeder Teil ganz; unten die Leiste zum Wechseln ---------------------------------------------------------- */
  /* Der Weg ist EIN Teil (Dalej mit der ganzen Trasa darunter) — nicht zwei Reiter. */
  const tabs: FullTab[] = ['map', ...(learner !== null && rewards !== null ? ['points' as const] : []), ...(runNode !== null ? ['run' as const] : [])];
  const tab: FullTab = tabs.includes(fullTab) ? fullTab : 'map';
  /* Wie ein Teil hereinkommt: in einen Teil des Weges hinein (zoom), aus ihm heraus (rise), sonst in der Richtung der Leiste. */
  if (tab !== lastTab.current) {
    const idx = (x: FullTab) => FULL_ORDER.indexOf(x);
    enterAs.current = tab === 'run' ? 'zoom' : lastTab.current === 'run' ? 'rise' : idx(tab) > idx(lastTab.current) ? 'left' : 'right';
    lastTab.current = tab;
  }
  const enter = enterAs.current;
  const tabLabel = (x: FullTab) => (x === 'map' ? t('cogitaWorld.map.fullMap') : x === 'points' ? t('cogitaWorld.map.fullPoints') : t('cogitaWorld.map.fullRun'));
  return host(
    <>
      <div key="map" ref={mapBoxRef} className={`cg-wm-fullview is-map${loadRun && tab !== 'map' ? ' is-behind' : ''}`} hidden={tab !== 'map' && !loadRun} data-full-view="map" data-enter={tab === 'map' ? enter : undefined}>{mapBody}</div>
      {runNode !== null && (
        <div ref={runViewRef} className="cg-wm-fullview is-page is-run" hidden={tab !== 'run'} data-full-view="run" data-enter={tab === 'run' ? enter : undefined}>
          {loadStrip}
          {partBanner}
          <div className="cg-wm-runzoom">{runNode}</div>
        </div>
      )}
      {tab === 'points' && learner !== null && rewards !== null && (
        <div className="cg-wm-fullview is-page" data-full-view="points" data-enter={enter}><RewardBoard learner={learner} rules={rewards} rename={rename} shape="full" live={false} /></div>
      )}
      <nav className="cg-wm-fullbar" aria-label={t('cogitaWorld.map.fullOn')} data-world-fullbar={tab}>
        {tabs.map((x) => (
          <button key={x} type="button" className={`cg-wm-fulltab${tab === x ? ' is-on' : ''}`} aria-pressed={tab === x} onClick={() => setFullTab(x)} data-world-fulltab={x}>{tabLabel(x)}</button>
        ))}
        <button type="button" className="cg-wm-fulltab is-tool" onClick={() => enterFull(full === 'screen' ? 'page' : 'screen')} title={full === 'screen' ? t('cogitaWorld.map.pageSays') : t('cogitaWorld.map.fullSays')} data-world-fulltab="mode">
          {full === 'screen' ? '▣' : '⛶'} <span>{full === 'screen' ? t('cogitaWorld.map.pageOn') : t('cogitaWorld.map.fullOn')}</span>
        </button>
        <button type="button" className="cg-wm-fulltab is-tool is-exit" onClick={exitFull} title={t('cogitaWorld.map.fullOff')} data-world-fulltab="exit">× <span>{t('cogitaWorld.map.fullOff')}</span></button>
      </nav>
    </>
  );
}

/** Die Teile des Vollbilds (in der Reihenfolge der Leiste). */
type FullTab = 'map' | 'points' | 'run';
const FULL_ORDER: readonly FullTab[] = ['map', 'points', 'run'];
/** Ein Teil des Weges, wie er oben im laufenden Teil steht. */
interface WayPart { readonly n: number; readonly all: number; readonly kind: PlanStep['kind']; readonly text: string; readonly key: string }
