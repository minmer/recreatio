/**
 * 2026-10-17 — DAS BILD ZUM ANFASSEN, GEZEICHNET (`liveModel.ts` sagt, was
 * darin ist, `liveRun.ts` rechnet es, `liveBuild.tsx` baut das Gerüst,
 * `LivePanel.tsx` die Bedienung).
 *
 * <b>React baut, die Schleife malt</b> — wie die Bühne der Präsentation: das
 * SVG entsteht einmal als Gerüst (jedes Teil ein Element mit `data-k`), und
 * jedes Bild schreibt die Schleife nur, was sich geändert hat, unmittelbar in
 * die Elemente. Ein Teil, dessen Namen sich nicht geändert haben, wird nicht
 * einmal gerechnet. Steht alles still (keine Simulation läuft, niemand zieht,
 * keine Uhr), läuft auch keine Schleife: ein Bild, das wartet, kostet nichts.
 *
 * <b>Leicht genug fürs Telefon</b>: keine Bibliothek, kein Canvas, kein
 * WebGL — SVG und ein paar hundert Zeilen. Die Schleife hält an, sobald das
 * Bild nicht zu sehen ist (seine Szene ist fort, es ist aus dem Bild gerollt).
 * Ein Griff ist mit dem Finger zu treffen (ein unsichtbarer Ring von 44 px),
 * und während er gezogen wird, rollt weder die Seite noch die Präsentation.
 *
 * <b>2026-10-18 — eine Welt</b>: ein Ding antippen wählt es (die Werkstatt
 * zeigt, was man an ihm einstellen darf), ziehen verschiebt es — EINE
 * Änderung je Ziehen, zurückzunehmen mit Strg+Z. Ein Rahmen mit Kamera:
 * Strg+Rad oder zwei Finger zoomen, ein Finger verschiebt (nur hineingezoomt
 * — sonst rollt die Seite), „+”, „−” und „Dopasuj” in der Werkstatt. Kein
 * Zoomen durch doppeltes Tippen: wer ein Ding wählt, tippt oft zweimal, und das
 * Bild darf dabei nicht springen.
 *
 * <b>Weniger Bewegung</b> (System): nichts läuft von selbst; was man selbst
 * startet, läuft.
 *
 * <b>2026-10-18 — auf dem Telefon</b>: was man anfasst, steht gleich unter dem
 * Bild (`LiveWorldPanel.tsx`), und auf einer Bühne bleibt das Bild oben
 * stehen, während die Bedienung darunter rollt (quer: daneben). Die Werte der
 * Bedienung schreibt `liveSync.ts`.
 *
 * <b>2026-12-22 (WB-SCENE) — als Gegenstand der neuen Werkbank</b> (`object`,
 * `bench/objects/sceneObject.ts`): nur die Leinwand — kein Kasten, kein
 * Inspektor, keine Leiste; was ein Tippen bedeutet, sagt das Werkzeug in der
 * Hand (mit leerer Hand: das Ding wählen). Gruppen als Ring mit Buchstaben,
 * „nur diese", Gefundenes, die Stellen, die ein Teil nehmen, die Lösung als
 * Geist, drei Zoomstufen. Ohne `object` bleibt alles wie bisher.
 */

import { useContext, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { tIn, useLang, useT } from '../../core/i18n';
import { toNum } from './expr';
import type { Drawing } from './drawing';
import { usePhase, useReducedMotion } from './MotionBox';
import { useMotionPlan } from './DrawingView';
import { Program, type Said } from './liveRun';
import type { Thing, WorldShot } from './liveThings';
import { buildDrawing, round, type Camera, type Inst, type View } from './liveBuild';
import { ControlView, digitsOf, predictLabel, rangeOf, shotOfText, withUnit, type WorldAct } from './LivePanel';
import { WorldMain, WorldMore } from './LiveWorldPanel';
import { PanelSync } from './liveSync';
import { seeded } from './liveTask';
import { ShowClock } from '../presentation/showContext';
import { motionLevel } from '../../ui/motion';
import { SceneField } from './scene/SceneField';
import { SolverClient } from './scene/solverClient';
import { ScenePanel } from './scene/ScenePanel';
import { SceneBox, SceneTools } from './scene/SceneTools';
import { ThumbBar, ThumbExtras, type BenchMode } from './scene/ThumbBar';
import { feel } from './scene/feel';
import { SceneInspector } from './scene/SceneInspector';
import { PartCard } from './scene/PartCard';
import { readMine, useBench, writeMine } from './scene/benchContext';
import { heldOf, partnerAt, placeAt, type Held, type SceneTool } from './scene/tools';
import { applyStepClasses, cameraAt, stepsAround, thingBox, wayStepsOf } from './scene/steps';
import { appearsAt, levelAt, type WaySpec } from './scene/sceneLook';
import { ease, flightMs, lastCamera, lerpBox, rememberCamera, sameBox, type Box } from './scene/camera';
import { placeCard } from './scene/task';
import { TextLab } from './text/TextLab';
import { readTextState } from './text/textRun';
import { quantityText } from './scene/numbers';
import { measurablesOf } from './scene/inspect';
import type { Listeners } from './scene/tools';
import { LINK_KIND, type Address, type BenchGroup, type HandOnObject, type ObjectViewProps, type Step } from './bench/benchTypes';
import './scene/scene.css';
import './bench/objects/sceneObject.css';
/* one set of group colours for every object of the bench (`v1`–`v8` → `--vz-*`, set on `.bn`; WB-FRAME-20) */
import { cssColor } from './bench/ui/bits';
/* 2026-12-24 (MAP-USE-ORDER §4) — how far a finger (10 px) or a mouse (4 px) may wander and still tap; beyond it a drag begins */
import { slopOf } from './text/textGestures';

/** Ein kurzer Schlüssel aus einem langen Text (FNV-1a) — für den gespeicherten Bau. */
const keyOf = (text: string): string => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
};

const ZOOM_MAX = 12;

/** 2026-12-22 (WB-SCENE) — what the scene object (`bench/objects/sceneObject.ts`) gives its canvas. */
export interface SceneObjectHost {
  readonly id: string;
  /** The object's listeners: every picture that changes values tells them (the goal lines while it runs). */
  readonly listeners: Listeners;
  /** A step of a tool (or `load`) changed the scene: draw it anew. */
  onChange(hear: () => void): () => void;
  /** The learner's notes on parts (by part id). */
  notes(): ReadonlyMap<string, string>;
  properties(at: Address): readonly { readonly label: string; readonly value: string }[];
  /** The kind of a thing of the stock (`part:0` → `resistor`; a name card: `#card`). */
  stockKind(stockId: string): string | null;
  /** Where a thing of the stock can be laid (WB-SCENE-15): the places that light up while it is in the hand. */
  insertPlaces(stockId: string): readonly Address[];
  onReveal(hear: (at: Address) => void): () => void;
  ghostOf(ghost: unknown): WorldShot | null;
  /** Its stored state, and back without telling anyone (a drag goes back before the bench makes it one entry of undo). */
  snapshot(): unknown;
  loadQuiet(state: unknown): void;
  perform(step: Step, names: Readonly<Record<string, readonly Address[] | number | string>>): boolean;
  /** 2026-12-24 (SCREEN §7) — the canvas says where a thing of it stands on the screen (`rectOf` of the object); `null`: no canvas. */
  readonly rects?: { current: ((at: Address) => { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null) | null };
}

/** The props of a bench object's view, with its host. */
export type SceneObjectMode = ObjectViewProps & { readonly host: SceneObjectHost };

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A group's colour (a token of the bench's defaults, a custom property, or a CSS colour) as a value for `--so-c`. */
const handInserts = (h: HandOnObject | null): boolean => h !== null && h.tool.do.some((s) => 'insert' in s);
const handConnects = (h: HandOnObject | null): boolean => h !== null && (h.tool.do.some((s) => 'connect' in s) || h.takes.includes('port') || (h.tool.with ?? []).includes('port'));
const handTwo = (h: HandOnObject | null): boolean => h !== null && h.tool.with !== null;

export interface LiveDrawingProps {
  readonly drawing: Drawing;
  readonly identity: string;
  /** Ohne Bewegung, ohne Bedienung (im Streifen, als Vorschau). */
  readonly still?: boolean;
  readonly className?: string;
  /** Werte, die feststehen (Cogita: der gezogene Zufall; die Antwort, die gezeigt wird). */
  readonly fixed?: Readonly<Record<string, number>> | null;
  /** Der Same für `random` — sonst jedes Mal anders. */
  readonly seed?: string | null;
  /** Das Programm für den, der es braucht (Cogita liest daraus die Antwort). */
  readonly onProgram?: (program: Program) => void;
  /** Fehler in den Ausdrücken — für den Editor. */
  readonly onProblems?: (problems: Program['problems']) => void;
  /** Gleich loslaufen (Cogita zeigt nach der Antwort, was geschah). */
  readonly start?: boolean;
  /** Nur ansehen: die Bedienung steht still. */
  readonly locked?: boolean;
  /** 2026-10-18 — der Bau einer Welt, durch ihre Regeln nachgespielt (Cogita zeigt eine Antwort, wie sie geprüft wurde). */
  readonly replay?: WorldShot | null;
  /** 2026-10-18 — geprüft wird draussen (Cogita: „Sprawdź" der Karte) — das Bild zeigt keinen eigenen Knopf zum Vermuten. */
  readonly checkOutside?: boolean;
  /** 2026-11-03 (G) — das Ziel ist erreicht (eine Regel mit "goal": true): in einer Erzählung zählt es. */
  readonly onGoal?: () => void;
  /** 2026-12-18 — parts of a scene to highlight (the explanation after an answer: what differs, `diffShots`). */
  readonly marks?: readonly string[];
  /** 2026-12-20 — right, wrong and not yet are shown at once (the explanation after an answer). */
  readonly graded?: boolean;
  /** 2026-12-21 (A7) — a scene in a story: the teacher's steps play; the learner only looks at parts (readings, graphs). */
  readonly inspectOnly?: boolean;
  /** 2026-12-21 — the learner's own bench: the scene starts from it (and „Od nowa" goes back to it, not to the written scene). */
  readonly startFrom?: WorldShot | null;
  /** 2026-12-21 — what was built changed (the learner's bench is kept). */
  readonly onWorld?: (shot: WorldShot) => void;
  /** 2026-12-21 — a text lab in the explanation: the author's reading laid over the learner's words. */
  readonly ghost?: WorldShot | null;
  /** 2026-12-22 (WB-SCENE) — the program comes from outside (the scene object owns it; the drawing makes none of its own). */
  readonly program?: Program | null;
  /** 2026-12-22 (WB-SCENE) — an object of the new workbench: the canvas only, the hand decides what a tap means. */
  readonly object?: SceneObjectMode | null;
  /*
   * 2026-12-23 — A HOST ABOVE A SCENE (a board, `scriptorium/sermons/board/boardScene.ts`): all optional, without them nothing changes.
   */
  /** The viewer zooms and pans without a workbench: pinch, Ctrl+wheel, a finger pans when zoomed in, double tap, the minimap (also `world.roam`). */
  readonly roam?: boolean;
  /** The ways drawn (`world.ways` by id, at most two — the first A, the second B); `undefined`/`null`: those with `on`. */
  readonly ways?: readonly string[] | null;
  /** A way played as the steps: one step per station, the camera flies from one to the next (`null`: the scene's own steps). */
  readonly play?: string | null;
  /** The step shown, set by the host (`null`/`undefined`: the drawing's own ◀ ▶). */
  readonly step?: number | null;
  /** The viewer asked for another step (◀ ▶, a station of the played way). */
  readonly onStep?: (i: number) => void;
  /** A thing was tapped (`null`: the empty stage). */
  readonly onThing?: (id: string | null) => void;
  /** A thing was dragged and let go (or moved by the arrow keys) — where it stands now, in the scene's units; the host keeps it. */
  readonly onPin?: (id: string, at: { readonly x: number; readonly y: number }) => void;
  /** A station of a way was tapped (its index in the way). */
  readonly onStation?: (way: string, index: number) => void;
  /** Words per thing that become classes `is-tone-<word>` (hi, dim, half, ghost, note, chosen …: `scene.css`). */
  readonly tones?: Readonly<Record<string, string>> | null;
  /** Only the canvas: no panel under it (the host has its own). */
  readonly bare?: boolean;
}

export function LiveDrawing({ drawing, identity, still = false, className, fixed = null, seed = null, onProgram, onProblems, start = false, locked = false, replay = null, checkOutside = false, onGoal, marks, graded = false, inspectOnly = false, startFrom = null, onWorld, ghost = null, program: given = null, object = null, roam = false, ways = null, play = null, step = null, onStep, onThing, onPin, onStation, tones = null, bare = false }: LiveDrawingProps) {
  const goalSaid = useRef(onGoal);
  goalSaid.current = onGoal;
  const svg = useRef<SVGSVGElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const say = useRef<HTMLParagraphElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  /* 2026-12-20 — the × on the chosen part of a scene. */
  const cross = useRef<HTMLButtonElement | null>(null);
  const t = useT();
  /* a text lab has no picture to watch: its place on the page is the whole of it */
  const phase = usePhase(drawing.live?.world?.scene?.text != null ? box : svg);
  const reduced = useReducedMotion();
  const lang = useLang();
  const clock = useContext(ShowClock);
  const prefix = `lv${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const fixedKey = fixed === null ? '' : JSON.stringify(fixed);
  const replayKey = replay === null ? '' : JSON.stringify(replay);
  const [, force] = useReducer((n: number) => n + 1, 0);
  /* 2026-12-18 — a scene: the step shown, the card the learner holds, the panel's refresh. */
  const [sceneStep, setSceneStep] = useState(drawing.at);
  const [held, setHeld] = useState<Held>(null);
  /* 2026-12-20 — a part let go over another one: the panel asks about these two first. */
  const [met, setMet] = useState<{ readonly a: string; readonly b: string } | null>(null);
  const heldRef = useRef<Held>(null);
  heldRef.current = held;
  /* 2026-12-20 — the chosen value of every entry of the box of parts; the field one writes into. */
  const [partValues, setPartValues] = useState<Readonly<Record<number, number>>>({});
  const partValuesRef = useRef(partValues);
  partValuesRef.current = partValues;
  const [writing, setWriting] = useState<{ readonly id: string; readonly name: string } | null>(null);
  /* 2026-12-21 (A1, A3) — the workbench this scene stands on, the tapped port, the part card that is open. */
  const bench = useBench();
  const [port, setPort] = useState<string | null>(null);
  const [cardKind, setCardKind] = useState<string | null>(null);
  const boxHost = useRef<HTMLElement | null>(null);
  /* 2026-12-21 — the bench's mode (move or connect), the learner's own start, what changed is said */
  const [mode, setMode] = useState<BenchMode>('move');
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const benchRef = useRef(bench);
  benchRef.current = bench;
  const startRef = useRef(startFrom);
  startRef.current = startFrom;
  const startedFor = useRef<Program | null>(null);
  const worldSaid = useRef(onWorld);
  worldSaid.current = onWorld;
  const inner = useRef<HTMLDivElement | null>(null);
  /* 2026-12-23 — the step a host sets wins over the drawing's own; what the host hears is read when it happens */
  const stepShown = step ?? sceneStep;
  const sceneStepNow = useRef(stepShown);
  sceneStepNow.current = stepShown;
  const hostSaid = useRef({ onThing, onPin, onStep, onStation, controlled: step !== null });
  hostSaid.current = { onThing, onPin, onStep, onStation, controlled: step !== null };
  const waysKey = (ways ?? []).join(' ');
  const waysAsked = ways !== null;
  /* the ways shown are read when they are drawn: choosing others redraws only them (the camera stays) */
  const waysNow = useRef({ key: waysKey, asked: waysAsked });
  waysNow.current = { key: waysKey, asked: waysAsked };
  /* 2026-12-22 (WB-SCENE) — an object of the new workbench: its props are read when something happens (the drawing is not rebuilt for them) */
  const objectRef = useRef(object);
  objectRef.current = object;
  const objView = useRef<Box | null>(null);
  /* 2026-12-24 (SCREEN §3) — "everything" as it was last fitted around the corners: a view that showed it shows the new one */
  const objHome = useRef<Box | null>(null);
  /* a part of the object held by the learner's finger: until it is let go the frame is not built anew (it would drop the gesture) */
  const objHeld = useRef(false);
  const heldVersion = useRef(0);
  const ownListeners = useRef(new Set<() => void>());
  const listeners = object?.host.listeners ?? ownListeners;
  const marksKey = (marks ?? []).join(' ');
  useEffect(() => { setSceneStep(drawing.at); }, [identity, drawing.at]);

  const program = useMemo(
    () => {
      if (given !== null) return given;
      const made = new Program(drawing.live, { fixed: fixed ?? undefined, random: seed === null ? undefined : seeded(seed), replay });
      /* 2026-12-21 — the learner's own text of the bench (what a scene is built of comes with the workshop, below) */
      if (made.text !== null && !locked && !still && startRef.current?.text !== undefined) made.text.load(readTextState(startRef.current.text));
      return made;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identity, fixedKey, seed, replayKey, given]
  );
  /* 2026-12-21 — a scene with equations is solved in a worker while its time runs (it starts then; without one: here, as before) */
  useEffect(() => {
    if (still || drawing.live === null || program.sim === null || program.world?.scene?.computes !== true) return undefined;
    const solver = new SolverClient(drawing.live, fixed ?? {});
    program.ahead = solver;
    return () => { program.ahead = null; solver.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program, still]);
  /* Der Bau der Welt — ändert er sich (ein Ding mehr, eines weniger), wird das Gerüst neu gebaut. */
  const worldVersion = program.world?.version ?? 0;
  if (!objHeld.current) heldVersion.current = worldVersion;
  const selected = program.world?.selected ?? null;
  const chosenThing = selected === null ? undefined : program.world?.get(selected);
  const removable = !still && !locked && program.world?.scene != null && chosenThing !== undefined && program.world.canRemove(chosenThing);
  const isScene = program.world?.scene != null;
  const objectMode = object !== null && isScene && !still;
  const benched = bench !== null && isScene && !still && object === null;
  boxHost.current = benched ? bench.left : null;
  const memory = benched ? bench.memory : '';
  const text = program.text;
  const hasBox = text !== null || (isScene && !locked && (program.world?.scene?.spec.parts.length ?? 0) > 0);
  const built = useMemo(
    () => buildDrawing(drawing, program, prefix, still),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [program, prefix, still, heldVersion.current]
  );

  useMotionPlan(svg, built.plan, still || reduced, phase);

  /** Die Schleife und ihre Hebel — gebaut nach dem Gerüst, gehalten über die Bilder. */
  /* Wie die Kameras standen (Ausschnitt, Zoom) — ein neuer Bau (ein Ding mehr) übernimmt es, solange alles hineinpasst. */
  const camMemory = useRef<{ program: Program; cams: { shown: View | null; at: { z: number; x: number; y: number } }[] } | null>(null);

  const engine = useRef<{
    wake: () => void; visible: (on: boolean) => void; input: (name: string, value: number) => void; press: (i: number) => void;
    act: (a: WorldAct) => void; refresh: () => void; predict: () => void; newTask: () => void;
    sceneStep: (pos: number, fly: boolean) => void; setKind: (kind: string) => void; dropCard: (slot: string) => void; tool: (tool: SceneTool) => void;
    cardDown: (event: PointerEvent) => void;
    fit: () => void; ports: () => void; aim: (held: Held) => void;
    /* 2026-12-22 (WB-SCENE) — the object's props changed (hand, view, selection); a zoom level; the scene changed by a tool */
    objSync: () => void; objZoom: (level: 0 | 1 | 2) => void; objChanged: () => void;
    /* 2026-12-23 — other ways chosen: only they are drawn again */
    ways: () => void;
  } | null>(null);

  useLayoutEffect(() => {
    const root = svg.current;
    if (root === null) return undefined;
    const els = new Map<number, SVGElement>();
    root.querySelectorAll<SVGElement>('[data-k]').forEach((el) => els.set(Number(el.dataset.k), el));
    const env = program.env;
    const world = program.world;
    const shop = program.workshop;
    const buttons = program.controlSets;
    const sync = new PanelSync(program, panel.current, box.current, root, locked);

    /* -- 2026-12-18 — a scene: steps (what is shown, highlighted), the camera, connecting ------------------------------ */
    const scene = world?.scene ?? null;
    /* 2026-12-23 — a way played: its stations are the steps (the scene's own steps wait) */
    const playedWay = scene === null || play === null ? null : scene.spec.ways?.find((w) => w.id === play) ?? null;
    /* 2026-12-23 — the zoom levels and a way's camera count as on a screen where the whole drawing is 330 px wide */
    const screenK = (): number => { const w = root.getBoundingClientRect().width; return w > 0 ? Math.max(0.25, Math.min(8, w / 330)) : 1; };
    const sceneSteps = playedWay !== null ? wayStepsOf(playedWay, screenK()) : scene?.spec.steps ?? [];
    const markList = marksKey === '' ? [] : marksKey.split(' ');
    const connecting = scene !== null && !locked && !still && scene.drawKinds().length > 0;
    /* 2026-12-21 — on a bench: one finger means one thing; the ports answer only in the mode „connect" (a mouse always) */
    /* 2026-12-22 (WB-SCENE) — an object of the new workbench zooms and pans like a scene on the old one; its ports answer a connecting tool */
    const objMode = objectMode;
    const onBench = benched || objMode;
    /* 2026-12-23 — a host lets the viewer roam (a board): the view's gestures of a bench, without the bench */
    const roaming = scene !== null && !still && !onBench && (roam || scene.spec.roam === true);
    const views = onBench || roaming;
    /* 2026-12-23 — only looked at: one finger on a thing scrolls the page unless the scene is zoomed in (scene.css) */
    box.current?.classList.toggle('is-looking', locked && roaming);
    const showPorts = () => box.current?.classList.toggle('is-connect', connecting && (objMode ? handConnects(objectRef.current?.hand ?? null) : !onBench || modeRef.current === 'connect' || benchRef.current?.layout === 'wide'));
    showPorts();
    /* the drawing; and what "everything" shows — on a bench the drawing fitted around the corners its circles cover (SCREEN §3) */
    const drawn: Box = built.box;
    let all: Box = drawn;
    const camKey = scene === null || still ? '' : `${keyOf(scene.elements().map((t) => t.id).join(' '))}:${drawing.w}x${drawing.h}`;
    let view: Box = all;
    let flight = 0;
    let viewChanged = () => undefined as void;
    /* 2026-12-22 (WB-SCENE) — what an object of the new workbench draws over its scene (groups, found, places, the ghost) */
    let drawOver = () => undefined as void;
    /* 2026-12-23 — the ways over a scene (their lines under the things, their numbered stations over them) */
    let drawWays = () => undefined as void;
    /* 2026-12-23 — the zoom level shown (`world.zoom`): what each thing says, and what appears only from near */
    const zoomSpec = scene?.spec.zoom ?? null;
    const applyAppear = () => {
      if (scene === null || zoomSpec === null) return;
      const away = new Set<string>();
      for (const t of scene.elements()) {
        const from = scene.lookOf(t)?.appear ?? scene.sceneOf(t)?.look?.appear ?? 'far';
        if (!appearsAt(from, scene.level)) away.add(t.id);
      }
      root.querySelectorAll<SVGElement>('[data-thing]').forEach((g) => {
        const id = g.dataset.thing ?? '';
        const t = world?.get(id);
        const gone = away.has(id) || (t?.ends != null && t.ends.some((e) => away.has(e.split('.')[0]!)));
        g.classList.toggle('is-away', gone);
      });
    };
    if (scene !== null && zoomSpec !== null) { scene.level = levelAt(zoomSpec, screenK()); root.setAttribute('data-level', scene.level ?? ''); }
    /*
      2026-12-21 — the words beside the parts keep a size to read while the drawing is zoomed (12 to 17 px on the screen), and are laid
      out anew when that size or the parts change (`scene/wordLayout.ts`). While something runs or is dragged: at most every 80 ms.
    */
    let wordSize = 0;
    let wordsFar = false;
    let wordsDue = false;
    let wordsLaid = 0;
    let wordsLater = 0;
    let painted = false;
    if (scene !== null && !onBench) scene.words = null;
    const wordsAt = (s: number, natural: number) => {
      const px = natural * s;
      const size = Math.max(12.2, Math.min(17, px)) / s;
      const far = px < 5.5;
      if (wordSize !== 0 && far === wordsFar && Math.abs(size / wordSize - 1) < 0.03) return;
      wordSize = size;
      wordsFar = far;
      wordsDue = true;
      if (painted) paint();
    };
    /** Are the words where they belong? `true`: they moved, the parts are to be drawn again. */
    const layWords = (changed: ReadonlySet<string>): boolean => {
      if (scene === null || wordSize === 0 || (!wordsDue && changed.size === 0)) return false;
      const now = performance.now();
      if (!wordsDue && now - wordsLaid < 80) {
        if (wordsLater === 0) wordsLater = window.setTimeout(() => { wordsLater = 0; wordsDue = true; paint(); }, 90);
        return false;
      }
      wordsDue = false;
      wordsLaid = now;
      return scene.layWords(wordSize, wordsFar, world?.selected ?? null);
    };
    const setView = (b: Box) => {
      view = b;
      if (objMode) objView.current = b;
      root.setAttribute('viewBox', `${round(b.x)} ${round(b.y)} ${round(b.w)} ${round(b.h)}`);
      box.current?.classList.toggle('is-scene-zoomed', !sameBox(b, all));
      if (camKey !== '') rememberCamera(camKey, b);
      /* 2026-12-23 — nearer or farther: another zoom level — other words, things appear or go */
      if (scene !== null && zoomSpec !== null) {
        const level = levelAt(zoomSpec, (all.w / Math.max(1e-6, b.w)) * screenK());
        if (level !== scene.level) {
          scene.level = level;
          root.setAttribute('data-level', level ?? '');
          program.touch('#scene');
          applyAppear();
          if (painted) paint();
        }
      }
      viewChanged();
      drawWays();
    };
    const boxOf = (id: string): Box | null => {
      if (scene === null) return null;
      const place = built.worldPlace;
      return thingBox(scene, id, (x, y) => (place === null ? [x, y] : place.at(env, x, y)), place?.world === true ? place.scale(env)[0] : 1);
    };
    /** Fly the camera to `to` (eased; cut with reduced motion or when nothing moves). */
    const flyTo = (to: Box, fly: boolean) => {
      if (flight !== 0) { cancelAnimationFrame(flight); flight = 0; }
      if (!fly || motionLevel() !== 'full' || still || sameBox(view, to)) { setView(to); return; }
      const from = view;
      const ms = flightMs(from, to);
      const t0 = performance.now();
      const stepFly = (now: number) => {
        const k = Math.min(1, (now - t0) / ms);
        setView(lerpBox(from, to, ease(k)));
        flight = k < 1 ? requestAnimationFrame(stepFly) : 0;
      };
      flight = requestAnimationFrame(stepFly);
    };
    let shownStep = -2;
    /** Show the step at `pos` (fluid in a presentation): classes, hidden callouts, the camera. */
    const applyScene = (pos: number, fly: boolean) => {
      if (scene === null) return;
      const { i } = stepsAround(sceneSteps.length, Math.round(pos));
      const step = i < 0 ? null : sceneSteps[i];
      /* 2026-12-20 — what the teacher does in this step: connects, pours, sets (then the drawing may have other parts). */
      if (i >= 0 && !locked && playedWay === null && program.sceneStep(i) && world !== null && world.version !== shownVersion) { program.settle(); queueMicrotask(() => { syncShape(); wake(); }); }
      applyStepClasses(root, scene, step, built.sceneHidden, markList);
      program.touch('#scene');
      /* 2026-12-23 — no steps: the camera stays where the reader (or the last view of this scene) left it */
      if (sceneSteps.length > 0) flyTo(cameraAt(sceneSteps, pos, all, boxOf), fly && i !== shownStep);
      shownStep = i;
      if (playedWay !== null) drawWays();
    };
    /* -- 2026-12-21 — ON A BENCH the learner zooms and pans the scene: pinch, two fingers, double tap, Ctrl+wheel, „fit" ------- */
    const SCENE_ZOOM = Math.max(8, (zoomSpec?.near ?? 0) * 1.25);
    const clampView = (b: Box): Box => {
      const w = Math.max(all.w / SCENE_ZOOM, Math.min(all.w, b.w));
      const h = w * (all.h / all.w);
      return { x: Math.max(all.x, Math.min(all.x + all.w - w, b.x)), y: Math.max(all.y, Math.min(all.y + all.h - h, b.y)), w, h };
    };
    /** How the stage maps the view: pixels per unit and the letterbox. */
    const mapping = (v: Box) => {
      const r = root.getBoundingClientRect();
      const s = Math.min(r.width / v.w, r.height / v.h) || 1;
      /* on an upright phone the scene stands at the top of its place: when the sheet drops at the start of a drag, nothing moves away under the finger */
      return { r, s, ox: (r.width - v.w * s) / 2, oy: benchRef.current?.layout === 'phone' ? 0 : (r.height - v.h * s) / 2 };
    };
    /** On a bench the stage is larger than the scene: what is laid down beside it lands at its edge, never out of the picture. */
    const within = (cx: number, cy: number): readonly [number, number] => {
      if (!onBench) return [cx, cy];
      const m = mapping(view);
      const x0 = m.r.left + m.ox + (drawn.x - view.x) * m.s;
      const y0 = m.r.top + m.oy + (drawn.y - view.y) * m.s;
      const edge = 14 * m.s;
      return [Math.max(x0 + edge, Math.min(x0 + drawn.w * m.s - edge, cx)), Math.max(y0 + edge, Math.min(y0 + drawn.h * m.s - edge, cy))];
    };
    const unitAt = (v: Box, cx: number, cy: number): readonly [number, number] => {
      const m = mapping(v);
      return [v.x + (cx - m.r.left - m.ox) / m.s, v.y + (cy - m.r.top - m.oy) / m.s];
    };
    const zoomed = () => view.w < all.w - 1e-6;
    /** Zoom by `factor` around a point of the screen: what is under it stays under it. */
    const zoomScene = (factor: number, cx: number, cy: number) => {
      const p = unitAt(view, cx, cy);
      const w = view.w / factor;
      const k = w / view.w;
      setView(clampView({ x: p[0] - (p[0] - view.x) * k, y: p[1] - (p[1] - view.y) * k, w, h: view.h * k }));
    };
    const panScene = (dx: number, dy: number) => {
      const s = mapping(view).s;
      setView(clampView({ ...view, x: view.x - dx / s, y: view.y - dy / s }));
    };
    const fitScene = () => flyTo(all, true);
    /*
     * 2026-12-24 (SCREEN §3) — AROUND THE CORNERS: the bench's circles cover the corners of the object (`corners`); "everything" is the
     * drawing fitted into what they leave free. Each corner is kept clear either above/below or beside it — of the 16 ways the one that
     * leaves the drawing largest. The view box has the stage's own shape, so zooming and panning go on as before (content may pass
     * under a circle while zoomed in, and can always be moved clear of it).
     */
    const homeOf = (): Box => {
      const c = objMode ? objectRef.current?.corners ?? null : null;
      const r = root.getBoundingClientRect();
      if (c === null || r.width < 40 || r.height < 40) return drawn;
      const gap = 6;
      const sides = [c.tl, c.tr, c.bl, c.br].map((k) => (k.w > 0 && k.h > 0 ? { w: k.w + gap, h: k.h + gap } : null));
      let best: { s: number; x: number; y: number; w: number; h: number } | null = null;
      for (let pick = 0; pick < 16; pick += 1) {
        /* bit set: the corner is kept clear beside it (a margin at the side); else above or below it */
        const beside = (i: number) => (pick & (1 << i)) !== 0;
        const m = (i: number, side: boolean, dim: 'w' | 'h') => { const k = sides[i]; return k === null || beside(i) !== side ? 0 : k[dim]; };
        const top = Math.max(m(0, false, 'h'), m(1, false, 'h'));
        const bottom = Math.max(m(2, false, 'h'), m(3, false, 'h'));
        const left = Math.max(m(0, true, 'w'), m(2, true, 'w'));
        const right = Math.max(m(1, true, 'w'), m(3, true, 'w'));
        const w = r.width - left - right;
        const h = r.height - top - bottom;
        if (w <= 20 || h <= 20) continue;
        const s = Math.min(w / drawn.w, h / drawn.h);
        if (best === null || s > best.s + 1e-9) best = { s, x: left, y: top, w, h };
      }
      if (best === null) return drawn;
      const ox = best.x + (best.w - drawn.w * best.s) / 2;
      const oy = best.y + (best.h - drawn.h * best.s) / 2;
      return { x: drawn.x - ox / best.s, y: drawn.y - oy / best.s, w: r.width / best.s, h: r.height / best.s };
    };
    /** The corners or the stage's size changed: "everything" anew; a view that showed everything shows it again, another stays inside. */
    const refit = () => {
      if (!objMode) return;
      /* the small map of the whole scene (zoomed in) stands top right, below what covers that corner */
      const tr = objectRef.current?.corners?.tr ?? null;
      box.current?.style.setProperty('--so-tr', `${Math.round(tr !== null && tr.w > 0 ? tr.h : 0)}px`);
      const next = homeOf();
      if (sameBox(next, all)) return;
      const was = view;
      const home = sameBox(was, all);
      all = next;
      objHome.current = all;
      setView(home ? all : clampView(was));
    };
    const zoomTo = (id: string) => {
      const b = boxOf(id);
      if (b === null) return;
      const w = Math.max(b.w, b.h * (all.w / all.h)) * 2.2;
      flyTo(clampView({ x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - (w * all.h / all.w) / 2, w, h: w * all.h / all.w }), true);
    };
    /* the stage at this zoom: a port is hit within 22 px however small it is drawn; captions too small to read give way to symbols */
    const minimap = views && scene !== null ? document.createElement('div') : null;
    const minimapView = minimap === null ? null : document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    if (minimap !== null && minimapView !== null) {
      minimap.className = 'sc-minimap';
      minimap.hidden = true;
      minimap.setAttribute('aria-hidden', 'true');
      const mini = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      mini.setAttribute('viewBox', `${round(drawn.x)} ${round(drawn.y)} ${round(drawn.w)} ${round(drawn.h)}`);
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#${prefix}-all`);
      minimapView.setAttribute('class', 'sc-minimap-view');
      mini.append(use, minimapView);
      minimap.appendChild(mini);
      inner.current?.appendChild(minimap);
      minimap.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const r = mini.getBoundingClientRect();
        const ux = drawn.x + ((event.clientX - r.left) / r.width) * drawn.w;
        const uy = drawn.y + ((event.clientY - r.top) / r.height) * drawn.h;
        flyTo(clampView({ ...view, x: ux - view.w / 2, y: uy - view.h / 2 }), true);
      });
    }
    viewChanged = () => {
      if (!views) return;
      const s = mapping(view).s;
      box.current?.style.setProperty('--sc-hit-r', `${round(22 / s)}px`);
      /* the words inside a place: a little too small — written larger (12 px on the screen); far too small — left out */
      const k = built.worldPlace?.world === true ? built.worldPlace.scale(env)[0] : 1;
      const fs = scene === null ? 0 : scene.fontSize() * k;
      const px = fs * s;
      if (onBench && scene !== null && s > 0 && root.getBoundingClientRect().width > 0) wordsAt(s * k, scene.fontSize());
      box.current?.classList.toggle('is-tiny', fs > 0 && px < 7.5);
      box.current?.classList.toggle('is-small', px >= 7.5 && px < 12);
      box.current?.style.setProperty('--sc-fs', `${round(12.2 / s)}px`);
      /* 2026-12-24 (SCREEN §8) — a wire of an object is hit 26 px wide on the screen, however near or far */
      if (objMode) box.current?.style.setProperty('--so-link-hit', `${round(26 / s)}px`);
      if (minimap !== null && minimapView !== null) {
        minimap.hidden = !(all.w / view.w > 2);
        minimapView.setAttribute('x', String(round(view.x))); minimapView.setAttribute('y', String(round(view.y)));
        minimapView.setAttribute('width', String(round(view.w))); minimapView.setAttribute('height', String(round(view.h)));
      }
      if (objMode) drawOver();
    };
    const watchStage = (views || (scene?.spec.ways?.length ?? 0) > 0 || zoomSpec !== null) && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { refit(); if (zoomSpec !== null) setView(view); else { viewChanged(); drawWays(); } }) : null;
    watchStage?.observe(root);
    /** The port nearest to the finger within 28 px (the drawn ports may be small and close together). */
    const nearestPort = (cx: number, cy: number): string | null => {
      let best: string | null = null;
      let d = 28;
      root.querySelectorAll<SVGElement>('.sc-port[data-port], .sc-port-hit[data-port]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const dd = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
        if (dd < d) { d = dd; best = el.getAttribute('data-port'); }
      });
      return best;
    };
    /** Two ports so close here that a finger cannot tell them apart (and there is still room to zoom)? */
    const portsCrowded = (cx: number, cy: number): boolean => {
      if (all.w / view.w >= 3) return false;
      const near: (readonly [number, number])[] = [];
      root.querySelectorAll<SVGElement>('.sc-port-hit[data-port]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const p = [r.left + r.width / 2, r.top + r.height / 2] as const;
        if (Math.hypot(p[0] - cx, p[1] - cy) < 22) near.push(p);
      });
      return near.some((a, i) => near.some((b, k) => { const d = k > i ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; return d > 2 && d < 20; }));
    };
    /* the loupe: while a finger connects, what is under it, twice as large, above it */
    const loupe = onBench && connecting ? document.createElement('div') : null;
    const loupeSvg = loupe === null ? null : document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    if (loupe !== null && loupeSvg !== null) {
      loupe.className = 'sc-loupe';
      loupe.hidden = true;
      loupe.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#${prefix}-all`);
      loupeSvg.appendChild(use);
      loupe.appendChild(loupeSvg);
      inner.current?.appendChild(loupe);
    }
    const showLoupe = (cx: number, cy: number) => {
      if (loupe === null || loupeSvg === null || inner.current === null) return;
      const s = mapping(view).s;
      const half = 24 / s;
      const [ux, uy] = unitAt(view, cx, cy);
      loupeSvg.setAttribute('viewBox', `${round(ux - half)} ${round(uy - half)} ${round(2 * half)} ${round(2 * half)}`);
      const base = inner.current.getBoundingClientRect();
      loupe.style.left = `${Math.round(cx - base.left)}px`;
      loupe.style.top = `${Math.round(cy - base.top)}px`;
      loupe.hidden = false;
    };
    const hideLoupe = () => { if (loupe !== null) loupe.hidden = true; };
    const acting = () => benchRef.current?.acting();

    /* the first view: where the last slide with this scene looked (a flow's show steps), then on to this step */
    /* (a new build of the same scene keeps the learner's view; one that showed everything shows everything as fitted now) */
    const remembered = objMode ? objView.current : null;
    const homeWas = objMode ? objHome.current : null;
    if (objMode) refit();
    if (objMode && remembered !== null && !(homeWas !== null && sameBox(remembered, homeWas))) setView(clampView(remembered));
    else if (camKey !== '') {
      const was = lastCamera(camKey);
      if (was !== null && !sameBox(was, all)) setView(was);
    }

    const writeInst = (inst: Inst) => {
      const el = els.get(inst.k);
      if (el === undefined) return;
      const e = inst.env ?? env;
      if (inst.gate !== null && !inst.gate(e)) return;
      if (inst.scope === null) { inst.write(el, e); return; }
      const had = Object.prototype.hasOwnProperty.call(e, 'i');
      const was = [e.i, e.n] as const;
      e.i = inst.scope[0];
      e.n = inst.scope[1];
      inst.write(el, e);
      if (had || e === env) { e.i = was[0]; e.n = was[1]; } else { delete e.i; delete e.n; }
    };

    let lastSaid: Said | null = null;
    let lastGoal = false;

    const singles = [...root.querySelectorAll<SVGGElement>('[data-var]')];
    const syncHandles = (changed: ReadonlySet<string> | null) => {
      singles.forEach((g) => {
        const name = g.dataset.var ?? '';
        if (changed !== null && !changed.has(name)) return;
        const spec = program.varOf(name);
        const value = program.value(name);
        g.setAttribute('aria-valuenow', String(Math.round(value * 1000) / 1000));
        g.setAttribute('aria-valuetext', withUnit(value, digitsOf(spec?.step ?? null, null), spec?.unit ?? ''));
        if (spec?.min != null) g.setAttribute('aria-valuemin', String(spec.min));
        if (spec?.max != null) g.setAttribute('aria-valuemax', String(spec.max));
      });
    };

    let shownVersion = world?.version ?? 0;
    let shownSelected = world?.selected ?? null;

    /** Hat sich der Bau oder die Wahl geändert? Dann baut React neu (das Gerüst, die Werkstatt). */
    const syncShape = () => {
      if (world === null) return;
      if (world.selected !== shownSelected) { shownSelected = world.selected; sync.marks(); force(); }
      if (world.version !== shownVersion) { shownVersion = world.version; force(); }
    };

    const syncSaid = () => {
      const now = program.said();
      if (now !== lastSaid) {
        lastSaid = now;
        const p = say.current;
        if (p !== null) {
          p.textContent = now?.text ?? '';
          p.hidden = now === null || now.text === '';
          p.dataset.mood = now?.mood ?? 'info';
        }
        /* 2026-12-24 (SCREEN §9) — an object of the bench draws no note over itself: the bench hears it (`notice`) and says it */
        if (objMode) for (const hear of [...listeners.current]) hear();
      }
      const goal = program.goalReached();
      if (goal !== lastGoal) {
        lastGoal = goal;
        box.current?.classList.toggle('is-solved', goal);
        if (goal) goalSaid.current?.();
      }
      for (const target of program.takeGos()) clock?.go(target);
    };

    /* Die Spuren: nach jedem Schritt der Simulation (oder ohne sie: nach der Uhr) ein Punkt. */
    let traced = false;
    const offs = built.traces.map((trace) => program.onSample(
      (e) => { if (trace.sample(e, toNum(e.t))) traced = true; },
      () => { trace.points.length = 0; trace.next = 0; traced = true; }
    ));

    let camDirty = false;
    /* Ein neuer Bau derselben Welt: der Ausschnitt bleibt, wenn das Neue hineinpasst — sonst passt er sich an. */
    if (camMemory.current?.program === program) {
      built.cameras.forEach((c, i) => {
        const was = camMemory.current?.cams[i];
        if (was === undefined || was.shown === null) return;
        const next = c.fit(env);
        const fits = next[0] >= was.shown[0] - 1e-6 && next[1] >= was.shown[1] - 1e-6 && next[2] <= was.shown[2] + 1e-6 && next[3] <= was.shown[3] + 1e-6;
        c.shown = fits ? was.shown : next;
        if (fits) Object.assign(c.at, was.at);
      });
      box.current?.classList.toggle('is-zoomed', built.cameras.some((c) => c.at.z > 1.001));
    }

    /*
     * 2026-12-20 — THE × ON THE CHOSEN PART: at the top right corner of a part, in the middle of a connection; it follows the
     * part while it moves and the camera, and goes when the part is outside the picture.
     */
    const placeCross = () => {
      const btn = cross.current;
      if (btn === null) return;
      const id = world?.selected ?? null;
      const g = id === null ? null : root.querySelector<SVGGElement>(`[data-thing="${id}"]`);
      const inner = btn.parentElement;
      let at: readonly [number, number] | null = null;
      if (g !== null && inner !== null) {
        const line = g.querySelector<SVGGeometryElement>('.sc-link-hit');
        const m = line?.getScreenCTM() ?? null;
        if (line !== null && m !== null && typeof line.getTotalLength === 'function') {
          const p = line.getPointAtLength(line.getTotalLength() / 2);
          at = [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f];
        } else {
          const r = (g.querySelector('.lv-hit') ?? g).getBoundingClientRect();
          if (r.width > 0 || r.height > 0) at = [r.right, r.top];
        }
        const pic = root.getBoundingClientRect();
        if (at !== null && (at[0] < pic.left - 1 || at[0] > pic.right + 1 || at[1] < pic.top - 1 || at[1] > pic.bottom + 1)) at = null;
      }
      btn.hidden = at === null;
      if (at === null || inner === null) return;
      const base = inner.getBoundingClientRect();
      btn.style.left = `${Math.round(at[0] - base.left)}px`;
      btn.style.top = `${Math.round(at[1] - base.top)}px`;
    };

    const paint = () => {
      const changed = program.takeChanged();
      if (traced) { changed.add('#trace'); traced = false; }
      if (camDirty) { changed.add('#cam'); camDirty = false; }
      if (layWords(changed)) changed.add('#scene');
      painted = true;
      if (changed.size > 0) {
        for (const inst of built.insts) {
          for (const r of inst.reads) {
            if (changed.has(r)) { writeInst(inst); break; }
          }
        }
      }
      sync.controls(changed);
      syncHandles(changed);
      sync.world(changed);
      if (changed.has('held')) sync.predict();
      if (changed.has('#world')) sync.marks();
      /* (an object of the new workbench being dragged tells nobody until it is let go: the bench must not draw it anew meanwhile) */
      if (scene !== null && changed.size > 0 && !objHeld.current) for (const hear of listeners.current) hear();
      syncSaid();
      placeCross();
      if (changed.size > 0) drawWays();
      /* what lies over the parts follows them (while something runs or is dragged: at most every 100 ms) */
      if (objMode && changed.size > 0) {
        const now = performance.now();
        if (now - overAt > 100) { overAt = now; drawOver(); } else if (overLater === 0) overLater = window.setTimeout(() => { overLater = 0; overAt = performance.now(); drawOver(); }, 110);
      }
    };
    let overAt = 0;
    let overLater = 0;

    /*
     * -- 2026-12-23 — WAYS OVER A SCENE (`world.ways`): a line from thing to thing in the order of the way (under the things), its
     * stations numbered (over them; A at a card's upper left corner, B at its lower left one, a second visit beside the first). Two ways
     * are told apart by line, colour and corner (never colour alone). One way alone: what it leaves out is faded, what it touches briefly
     * at half strength. Played (`play`): the station of the step shown stands out.
     */
    const pickWays = (): readonly WaySpec[] => {
      const all = scene?.spec.ways ?? [];
      const { key, asked: given } = waysNow.current;
      const asked = given ? (key === '' ? [] : key.split(' ')) : all.filter((w) => w.on).map((w) => w.id);
      const ids = playedWay !== null && !asked.includes(playedWay.id) ? [...asked, playedWay.id] : asked;
      return ids.map((id) => all.find((w) => w.id === id)).filter((w): w is WaySpec => w !== undefined).slice(0, 2);
    };
    let wayList = pickWays();
    const hasWays = (scene?.spec.ways?.length ?? 0) > 0;
    const waysLine = hasWays ? document.createElementNS(SVG_NS, 'g') : null;
    const waysTop = hasWays ? document.createElementNS(SVG_NS, 'g') : null;
    if (waysLine !== null && waysTop !== null) {
      waysLine.setAttribute('class', 'sc-ways');
      waysLine.setAttribute('aria-hidden', 'true');
      waysTop.setAttribute('class', 'sc-stations');
      /* the lines under the things (after a backdrop), the stations over everything */
      const under = [...root.children].find((c) => c.tagName.toLowerCase() !== 'defs' && !c.classList.contains('sc-backdrop')) ?? null;
      root.insertBefore(waysLine, under);
      root.appendChild(waysTop);
    }
    const make = (name: string, attrs: Readonly<Record<string, string | number>>, parent: Element): SVGElement => {
      const el = document.createElementNS(SVG_NS, name);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, typeof v === 'number' ? String(round(v)) : v);
      parent.appendChild(el);
      return el;
    };
    /** A smooth line through the points (Catmull-Rom as cubic curves). */
    const smooth = (p: readonly (readonly [number, number])[]): string => {
      if (p.length < 2) return '';
      let d = `M${round(p[0]![0])} ${round(p[0]![1])}`;
      for (let i = 0; i < p.length - 1; i += 1) {
        const a = p[i - 1] ?? p[i]!;
        const b = p[i]!;
        const c = p[i + 1]!;
        const e = p[i + 2] ?? c;
        d += ` C${round(b[0] + (c[0] - a[0]) / 6)} ${round(b[1] + (c[1] - a[1]) / 6)} ${round(c[0] - (e[0] - b[0]) / 6)} ${round(c[1] - (e[1] - b[1]) / 6)} ${round(c[0])} ${round(c[1])}`;
      }
      return d;
    };
    if (waysLine !== null) {
      drawWays = () => {
        if (waysTop === null || scene === null) return;
        /* the station that has the keyboard keeps it when the stations are drawn anew */
        const focused = document.activeElement instanceof Element && waysTop.contains(document.activeElement) ? document.activeElement.getAttribute('data-station') : null;
        while (waysLine.firstChild !== null) waysLine.firstChild.remove();
        while (waysTop.firstChild !== null) waysTop.firstChild.remove();
        const s = mapping(view).s || 1;
        const px = (n: number) => n / s;
        /* the stations as big as the things allow on the screen (10 px, smaller on a crowded phone view; then without minutes) */
        const heights = wayList.flatMap((w) => w.points.map((id) => boxOf(id)?.h ?? 0)).filter((x) => x > 0).sort((a, b) => a - b);
        const thingPx = heights.length === 0 ? 40 : heights[Math.floor(heights.length / 2)]! * s;
        const rPx = Math.max(4.5, Math.min(10, thingPx * 0.4));
        const r = px(rPx);
        const withLabels = rPx >= 8;
        const faded = new Set(wayList.length === 1 ? wayList[0]!.faded : []);
        const half = new Set(wayList.length === 1 ? wayList[0]!.half : []);
        const now = playedWay === null || shownStep < 0 ? null : playedWay.points[shownStep] ?? null;
        root.querySelectorAll<SVGElement>('[data-thing]').forEach((g) => {
          const id = g.dataset.thing ?? '';
          g.classList.toggle('is-way-faded', faded.has(id));
          g.classList.toggle('is-way-half', half.has(id));
          g.classList.toggle('is-station', now === id);
        });
        wayList.forEach((way, k) => {
          const side = k === 0 ? 'a' : 'b';
          const boxes = way.points.map((id) => boxOf(id));
          /* two ways side by side: each a little off the middle, so a leg they share shows both */
          const off = wayList.length > 1 ? (k === 0 ? -1 : 1) * px(3) : 0;
          const pts = boxes.filter((b): b is Box => b !== null).map((b) => [b.x + b.w / 2 + off, b.y + b.h / 2 + off] as const);
          make('path', { d: smooth(pts), class: `sc-way is-${side}`, 'vector-effect': 'non-scaling-stroke' }, waysLine);
          const visits = new Map<string, number>();
          way.points.forEach((id, i) => {
            const b = boxes[i];
            if (b === null || b === undefined) return;
            const n = visits.get(id) ?? 0;
            visits.set(id, n + 1);
            const cx = b.x + r * 0.35 + n * r * 2.3;
            const cy = k === 0 ? b.y - r * 0.15 : b.y + b.h + r * 0.15;
            const label = way.labels[id];
            const g = make('g', {
              class: `sc-station is-${side}${playedWay?.id === way.id && shownStep === i ? ' is-now' : ''}`, 'data-station': `${way.id}|${i}`,
              /* the stations of the way played are steps to go to (by keyboard too); the others only say where the way goes */
              ...(playedWay?.id === way.id && !still ? { role: 'button', tabindex: '0' } : { role: 'img' }),
              'aria-label': tIn(lang, 'sceneBoard.station', { n: i + 1, way: way.name === '' ? way.id : way.name, what: world?.get(id) === undefined ? id : world.title(world.get(id)!) })
            }, waysTop);
            make('circle', { cx, cy, r }, g);
            const num = make('text', { x: cx, y: cy, 'font-size': px(rPx * 1.1) }, g);
            num.textContent = String(i + 1);
            if (withLabels && label !== undefined && label !== '' && n === 0) {
              const tag = make('text', { x: cx + r * 1.25, y: cy, 'font-size': px(10.5), class: 'sc-station-label' }, g);
              tag.textContent = label;
            }
          });
        });
        if (focused !== null) waysTop.querySelector<SVGElement>(`[data-station="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
      };
    }

    /* Alles einmal schreiben — vor dem ersten Bild (Layout-Effekt). */
    program.settle();
    if (scene !== null && scene.marks.any) {
      /* A question says with the answer what is right; its explanation says it at once. */
      if (graded) { scene.marks.mode = 'check'; program.checkMarks(); } else if (checkOutside && scene.spec.marks === null) scene.marks.mode = 'submit';
    }
    for (const inst of built.insts) writeInst(inst);
    if (!still && !locked) root.querySelectorAll('[data-field]').forEach((el) => { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); });
    program.takeChanged();
    sync.controls(null);
    syncHandles(null);
    sync.world(null);
    sync.predict();
    sync.marks();
    syncSaid();
    onProgram?.(program);
    if (scene !== null) { applyScene(clock !== null && sceneSteps.length > 0 ? drawing.at + clock.step() : sceneStepNow.current, true); paint(); applyAppear(); drawWays(); }

    let raf = 0;
    let last = 0;
    let visible = true;
    const ticking = !still && !reduced;

    type Gesture =
      | { readonly kind: 'handle'; readonly h: number; readonly pointer: number }
      | { readonly kind: 'thing'; readonly id: string; readonly pointer: number; readonly x0: number; readonly y0: number; moved: boolean; live: boolean }
      | { readonly kind: 'pan'; readonly cam: number; readonly pointer: number; last: readonly [number, number] }
      | { readonly kind: 'wire'; readonly from: string; readonly pointer: number; readonly x0: number; readonly y0: number; moved: boolean; readonly touch: boolean }
      | { readonly kind: 'view'; readonly pointer: number; last: readonly [number, number] }
      /* 2026-12-23 — a finger on a thing of a roaming scene only looked at: a tap when it lets go without moving, else a pan */
      | { readonly kind: 'look'; readonly id: string; readonly station: string | null; readonly pointer: number; readonly x0: number; readonly y0: number; last: readonly [number, number]; moved: boolean }
      /* 2026-12-22 (WB-SCENE) — a finger on an object of the new workbench: a tap (the hand decides), a pan, or a part dragged */
      | { readonly kind: 'obj'; readonly pointer: number; readonly x0: number; readonly y0: number; readonly at: Record<string, unknown> | null; readonly add: boolean; readonly part: string | null; moved: boolean; last: readonly [number, number]; drag: { readonly shot: unknown } | null };
    let gesture: Gesture | null = null;
    /* Zwei Finger auf einem Rahmen mit Kamera: zoomen. */
    const pointers = new Map<number, readonly [number, number]>();
    let pinch: { readonly cam: number; readonly dist: number; readonly z: number } | null = null;
    /* 2026-12-21 — two fingers on a bench's scene: zoom and pan the view; a second tap soon after the first: zoom to it */
    const fingers = new Map<number, readonly [number, number]>();
    let pinchView: { readonly dist: number; readonly mid: readonly [number, number]; readonly v: Box; readonly p: readonly [number, number] } | null = null;
    let lastTap: { readonly t: number; readonly x: number; readonly y: number; readonly id: string | null } | null = null;
    const doubleTap = (x: number, y: number, id: string | null): boolean => {
      const now = performance.now();
      const was = lastTap;
      lastTap = { t: now, x, y, id };
      if (was === null || now - was.t > 320 || Math.hypot(was.x - x, was.y - y) > 24) return false;
      lastTap = null;
      if (id !== null) zoomTo(id); else fitScene();
      return true;
    };

    const frame = (now: number) => {
      raf = 0;
      if (!visible) { last = 0; return; }
      /* Höchstens 60 Bilder in der Sekunde — ein Schirm mit 120 Hz zeichnet dasselbe Bild zweimal, statt doppelt zu rechnen. */
      if (last !== 0 && now - last < 15 && gesture === null) { raf = requestAnimationFrame(frame); return; }
      const dt = last === 0 ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      program.advance(dt, ticking);
      if (built.traces.length > 0 && program.sim === null && program.usesTime) {
        for (const trace of built.traces) if (trace.sample(env, toNum(env.time))) traced = true;
      }
      program.settle();
      paint();
      if (program.busy(ticking) || gesture !== null) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const wake = () => {
      if (still) { program.settle(); paint(); return; }
      if (raf === 0) raf = requestAnimationFrame(frame);
    };

    /** Nach einer Änderung am Bau oder an der Wahl: rechnen, malen, weiterlaufen — und, wenn nötig, neu bauen lassen. */
    const changedWorld = () => {
      program.settle();
      paint();
      wake();
      syncShape();
      if (world !== null && !locked) { const shot = program.worldSnapshot(); if (shot !== null) worldSaid.current?.(shot); }
    };

    const input = (name: string, value: number) => {
      if (program.set(name, value)) { program.touchedByUser(); program.settle(); paint(); wake(); }
    };

    /** „Sprawdź" — loslassen; „Popraw"/„Przewiduj" — wieder anhalten und neu vermuten. */
    const predictAct = () => {
      if (program.predict === null || locked) return;
      if (program.held) program.release(); else program.hold();
      program.settle();
      paint();
      wake();
    };

    const press = (i: number) => {
      const c = program.controls[i];
      if (c === undefined || c.type !== 'button') return;
      program.press(buttons[i], c.do, c.go);
      paint();
      wake();
    };

    /* -- Die Kamera ------------------------------------------------------------------------------- */

    const toLocal = (el: Element, x: number, y: number): readonly [number, number] | null => {
      const parent = (el.parentNode ?? el) as SVGGraphicsElement;
      const m = typeof parent.getScreenCTM === 'function' ? parent.getScreenCTM() : null;
      if (m === null) return null;
      const p = new DOMPoint(x, y).matrixTransform(m.inverse());
      return [p.x, p.y];
    };

    const camEl = (i: number): SVGRectElement | null => root.querySelector<SVGRectElement>(`[data-cam="${i}"]`);

    /** Die Kamera innerhalb dessen halten, was `view` zeigt (hineingezoomt darf man sich darin bewegen). */
    const clampCam = (c: Camera) => {
      const v = c.shown ?? c.fit(env);
      const hw = Math.abs(v[2] - v[0]) / 2 * (1 - 1 / c.at.z);
      const hh = Math.abs(v[3] - v[1]) / 2 * (1 - 1 / c.at.z);
      c.at.x = Math.max(-hw, Math.min(hw, c.at.x));
      c.at.y = Math.max(-hh, Math.min(hh, c.at.y));
    };

    const camMoved = () => {
      for (const c of built.cameras) clampCam(c);
      box.current?.classList.toggle('is-zoomed', built.cameras.some((c) => c.at.z > 1.001));
      camDirty = true;
      paint();
    };

    /** Um einen Punkt der Zeichnung zoomen: was dort ist, bleibt dort. */
    const zoomAt = (i: number, z: number, local: readonly [number, number] | null) => {
      const c = built.cameras[i];
      if (c === undefined) return;
      const next = Math.max(1, Math.min(ZOOM_MAX, z));
      const p = local ?? [c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2] as const;
      const [wx, wy] = c.place.back(env, p[0], p[1]);
      c.at.z = next;
      const [nx, ny] = c.place.back(env, p[0], p[1]);
      c.at.x += wx - nx;
      c.at.y += wy - ny;
      if (next <= 1.001) { c.at.z = 1; c.at.x = 0; c.at.y = 0; }
      camMoved();
    };

    const camera = (cmd: 'in' | 'out' | 'fit') => {
      built.cameras.forEach((c, i) => {
        /* „Dopasuj": den Ausschnitt neu rechnen (alles, was jetzt da ist) und ganz zeigen. */
        if (cmd === 'fit') { c.shown = c.fit(env); c.at.z = 1; c.at.x = 0; c.at.y = 0; camMoved(); return; }
        zoomAt(i, c.at.z * (cmd === 'in' ? 1.6 : 1 / 1.6), null);
      });
    };

    /* -- Die Werkstatt ------------------------------------------------------------------------------ */

    const storeKey = `lv-world:${keyOf(identity)}`;

    const act = (a: WorldAct) => {
      if (world === null || (locked && a.type !== 'cam' && a.type !== 'select')) return;
      switch (a.type) {
        case 'undo': shop?.undo(); break;
        case 'redo': shop?.redo(); break;
        case 'reset': shop?.reset(); if (startRef.current !== null && startRef.current !== undefined) shop?.load(startRef.current); break;
        case 'toggle': program.act('toggle'); break;
        case 'predict': predictAct(); return;
        /* Eine neue Aufgabe: andere Zahlen, vielleicht andere Längen — der Ausschnitt passt sich an. */
        case 'task': if (shop?.newTask() === true) camera('fit'); break;
        case 'endEdit': shop?.endEdit(); return;
        case 'add': shop?.addThing(a.kind, a.parent === null ? null : world.get(a.parent) ?? null); break;
        case 'remove': { const t = world.get(a.id); if (t !== undefined) shop?.removeThing(t); break; }
        case 'copy': { const t = world.get(a.id); if (t !== undefined) shop?.copyThing(t); break; }
        case 'select': shop?.select(a.id); break;
        case 'edit': { const t = world.get(a.id); if (t !== undefined) shop?.editProp(t, a.prop, a.value); break; }
        case 'cam': camera(a.cmd); return;
        case 'import': shop?.load(a.shot); break;
        case 'save':
          try {
            localStorage.setItem(storeKey, JSON.stringify(program.worldSnapshot()));
            program.say(tIn(lang, 'pageMotion.drawing.saved'));
          } catch {
            program.say(tIn(lang, 'pageMotion.drawing.saveFailed'), 'miss');
          }
          break;
        case 'load': {
          let text: string | null = null;
          try { text = localStorage.getItem(storeKey); } catch { text = null; }
          const shot = text === null ? null : shotOfText(text);
          if (shot === null) program.say(tIn(lang, 'pageMotion.drawing.noSaved'), 'miss');
          else { shop?.load(shot); program.say(tIn(lang, 'pageMotion.drawing.loaded')); }
          break;
        }
      }
      changedWorld();
    };

    /* -- Ziehen, Antippen, Wählen -------------------------------------------------------------------- */

    const dragTo = (h: number, local: readonly [number, number]) => {
      const handle = built.handles[h];
      if (handle === undefined) return;
      const was = handle.scope === null ? null : [env.i, env.n] as const;
      if (handle.scope !== null) { env.i = handle.scope[0]; env.n = handle.scope[1]; }
      const [wx, wy] = handle.place.back(env, local[0], local[1]);
      program.set('px', wx);
      program.set('py', wy);
      const values = handle.set.map((a) => toNum(a.expr.run(env)));
      if (was !== null) { env.i = was[0]; env.n = was[1]; }
      let moved = false;
      handle.set.forEach((a, i) => { if (program.set(a.name, values[i])) moved = true; });
      if (moved) program.touchedByUser();
      program.settle();
      paint();
    };

    /** Ein Ding an die Stelle des Fingers (Zeichnung) ziehen — in der Welt, in der es steht. */
    const dragThingTo = (id: string, el: Element, clientX: number, clientY: number) => {
      const t = world?.get(id);
      const place = built.worldPlace;
      if (t === undefined || place === null) return;
      const local = toLocal(el, clientX, clientY);
      if (local === null) return;
      const [wx, wy] = place.back(env, local[0], local[1]);
      shop?.dragThing(t, wx, wy);
      paint();
    };

    const closest = (target: EventTarget | null, selector: string): HTMLElement | SVGElement | null =>
      target instanceof Element ? target.closest<HTMLElement | SVGElement>(selector) : null;

    /* -- 2026-12-18 — connecting in a scene: drag from a port to a port, or tap one and then the other ------------------ */

    let pendingPort: string | null = null;
    const overEl = (): SVGGElement | null => root.querySelector<SVGGElement>('.sc-over');
    const rubberEl = (): SVGPathElement | null => {
      const over = overEl();
      if (over === null) return null;
      let r = over.querySelector<SVGPathElement>('.sc-rubber');
      if (r === null) { r = document.createElementNS('http://www.w3.org/2000/svg', 'path'); r.setAttribute('class', 'sc-rubber'); over.appendChild(r); }
      return r;
    };
    const markPort = (ref: string | null, cls: string) => {
      root.querySelectorAll(`.sc-port.${cls}`).forEach((el) => el.classList.remove(cls));
      if (ref !== null) root.querySelectorAll(`.sc-port[data-port="${CSS.escape(ref)}"]`).forEach((el) => el.classList.add(cls));
    };
    const endRubber = () => { rubberEl()?.setAttribute('d', ''); markPort(null, 'is-target'); };
    /** The port under the finger: a port, or an element (its only port, else the nearest one). */
    const portAt = (clientX: number, clientY: number): string | null => {
      const hit = document.elementFromPoint(clientX, clientY);
      if (hit === null || !root.contains(hit) || scene === null || world === null) return null;
      const p = hit.closest<SVGElement>('[data-port]');
      if (p !== null) return p.dataset.port ?? p.getAttribute('data-port');
      const g = hit.closest<SVGElement>('[data-thing]');
      const t = g === null ? undefined : world.get(g.dataset.thing ?? '');
      if (t === undefined || t.ends !== null) return null;
      const ports = scene.portsOf(t);
      if (ports.length <= 1) return ports[0]?.ref ?? null;
      const local = toLocal(g!, clientX, clientY);
      const place = built.worldPlace;
      if (local === null || place === null) return ports[0].ref;
      const [wx, wy] = place.back(env, local[0], local[1]);
      return ports.reduce((a, b) => (Math.hypot(a.x - wx, a.y - wy) <= Math.hypot(b.x - wx, b.y - wy) ? a : b)).ref;
    };
    const joinPorts = (a: string, b: string) => {
      if (scene === null || shop === null) return;
      const kind = scene.drawKind ?? '';
      const no = scene.cannotConnect(kind, a, b, 'hand');
      if (no !== null) program.say(tIn(lang, `scene.connect.${no}`), 'miss');
      else { shop.connect(kind, a, b); feel('connect'); }
      changedWorld();
    };
    /* -- 2026-12-20 — laying things down: into a place, onto the free space, back into the box ------------------------- */

    /** The point of the finger in the world. */
    const worldAt = (atX: number, atY: number): readonly [number, number] | null => {
      const [clientX, clientY] = within(atX, atY);
      const place = built.worldPlace;
      const over = overEl();
      const local = over === null ? null : toLocal(over.firstElementChild ?? over, clientX, clientY);
      if (place === null || local === null) return null;
      return place.back(env, local[0], local[1]);
    };
    const markPlace = (t: Thing | null) => {
      root.querySelectorAll('.lv-thing.is-over').forEach((el) => { if ((el as SVGElement).dataset.thing !== t?.id) el.classList.remove('is-over'); });
      if (t !== null) root.querySelector(`[data-thing="${t.id}"]`)?.classList.add('is-over');
    };
    const kindOfHeld = (h: ReturnType<typeof heldOf>): string => (h === null || scene === null || world === null ? '' : h.what === 'part' ? scene.spec.parts[Number(h.id)]?.kind ?? '' : world.get(h.id)?.kind.spec.name ?? '');
    /** Lay what is held down at a point (or into this place). Gives whether it found its place. */
    const layHeld = (what: Held, spot: readonly [number, number] | null, into: Thing | null): boolean => {
      const h = heldOf(what);
      if (h === null || scene === null || world === null || shop === null || h.what === 'card') return false;
      const moving = h.what === 'tray' ? world.get(h.id) ?? null : null;
      const place = into ?? (spot === null ? null : placeAt(world, spot[0], spot[1], kindOfHeld(h), moving));
      const free = world.kinds.get(kindOfHeld(h))?.spec.scene?.drag === true;
      let done = false;
      if (h.what === 'tray' && moving !== null) done = place !== null ? shop.put(moving, place) : spot !== null && free && shop.lay(moving, spot[0], spot[1]);
      else if (h.what === 'part') done = shop.take(Number(h.id), partValuesRef.current[Number(h.id)] ?? null, place ?? (free ? spot : null)) !== null && (place !== null || free);
      if (!done) program.say(tIn(lang, 'scene.box.noPlace'), 'miss');
      else feel('place');
      changedWorld();
      return done;
    };
    /* the box of parts: in the panel, or on the workbench beside the scene */
    const boxUnder = (clientX: number, clientY: number): boolean => {
      const hit = document.elementFromPoint(clientX, clientY);
      return hit?.closest('[data-box]') != null && (panel.current?.contains(hit) === true || boxHost.current?.contains(hit) === true);
    };

    const tool = (a: SceneTool) => {
      if (world === null || scene === null) return;
      const t = 'id' in a ? world.get(a.id) : undefined;
      switch (a.type) {
        case 'run': program.act('toggle'); break;
        case 'step': program.single(); break;
        case 'begin': program.restart(); program.act('run'); break;
        case 'pace': program.pace = a.pace; program.wake(); break;
        default:
          if (locked || shop === null) return;
          if (a.type === 'check') shop.check();
          else if (a.type === 'deed') { const one = world.get(a.a); if (one !== undefined) shop.act(a.name, one, a.b === null ? null : world.get(a.b) ?? null, a.value); if (one !== undefined) world.select(world.get(one.id) === undefined ? null : one.id); }
          else if (t === undefined) return;
          else if (a.type === 'turn') shop.turn(t);
          else if (a.type === 'toBox') shop.toBox(t);
          else if (a.type === 'renew') shop.renew(t);
          else if (a.type === 'put') { const p = world.get(a.place); if (p !== undefined) shop.put(t, p); }
          else if (a.type === 'write') shop.write(t, a.name, a.said);
      }
      changedWorld();
    };

    /** A tap (or Enter) on a port: the first end, then the second — and the inspector shows this port (the part chosen is let go when it is another). */
    const choosePort = (ref: string) => {
      setPort(ref);
      if (world !== null && world.selected !== null && world.selected !== ref.split('.')[0]) { shop?.select(null); changedWorld(); }
      if (pendingPort === null || pendingPort === ref) { pendingPort = pendingPort === ref ? null : ref; markPort(pendingPort, 'is-from'); return; }
      const a = pendingPort;
      pendingPort = null;
      markPort(null, 'is-from');
      joinPorts(a, ref);
    };
    /* -- 2026-12-21 — by keyboard: a part out of the box goes to the place chosen, or to a free spot in the middle ------- */
    const focusThing = (id: string) => window.requestAnimationFrame(() => (id === '' ? svg.current : svg.current?.querySelector<SVGElement>(`[data-thing="${CSS.escape(id)}"]`) ?? svg.current)?.focus({ preventScroll: false }));
    const focusPort = (ref: string) => {
      const el = root.querySelector<SVGElement>(`.sc-port-hit[data-port="${CSS.escape(ref)}"]`);
      el?.setAttribute('tabindex', '-1');
      el?.setAttribute('role', 'button');
      const t = world?.get(ref.split('.')[0]!);
      el?.setAttribute('aria-label', `${t === undefined ? '' : world?.title(t) ?? ''} · ${ref.split('.')[1] ?? ''}`);
      el?.focus({ preventScroll: false });
    };
    /** The free spot nearest to the middle of what is seen. */
    const freeSpot = (): readonly [number, number] | null => {
      if (scene === null) return null;
      const r = root.getBoundingClientRect();
      const mid = worldAt(r.x + r.width / 2, r.y + r.height / 2);
      const beside = worldAt(r.x + r.width / 2 + Math.min(r.width, r.height) / 9, r.y + r.height / 2);
      if (mid === null || beside === null) return null;
      const step = Math.hypot(beside[0] - mid[0], beside[1] - mid[1]);
      const taken = scene.elements().filter((t) => t.ends === null).map((t) => ({ x: toNum(t.env.x), y: toNum(t.env.y), size: scene.sizeOf(t) }));
      const free = (x: number, y: number) => taken.every((o) => Math.abs(o.x - x) > o.size[0] / 2 + step * 0.8 || Math.abs(o.y - y) > o.size[1] / 2 + step * 0.8);
      for (let ring = 0; ring <= 4; ring += 1) for (let i = -ring; i <= ring; i += 1) for (let j = -ring; j <= ring; j += 1) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const [x, y] = [mid[0] + i * step, mid[1] + j * step];
        if (free(x, y)) return [x, y];
      }
      return mid;
    };
    const layByKey = (into: Thing | null) => {
      const was = new Set(scene?.elements().map((t) => t.id));
      const moving = heldOf(heldRef.current);
      if (!layHeld(heldRef.current, into === null ? freeSpot() : null, into)) return;
      setHeld(null);
      const id = scene?.elements().find((t) => !was.has(t.id))?.id ?? (moving?.what === 'tray' ? moving.id : into?.id ?? '');
      if (id !== '') { shop?.select(id); changedWorld(); }
      focusThing(id);
    };
    /** Something was taken out of the box by keyboard: the first place that takes it has the keyboard now, else the scene. */
    const aim = (what: Held) => {
      const h = heldOf(what);
      if (h === null || h.what === 'card' || world === null || scene === null) return;
      const kind = kindOfHeld(h);
      const fits = scene.elements().filter((t) => { const slot = scene.sceneOf(t)?.slot ?? null; return slot !== null && t.lock !== true && (slot.accepts.length === 0 || slot.accepts.includes(kind)); });
      focusThing((fits.find((t) => t.contents.length === 0) ?? fits[0])?.id ?? '');
    };

    const slotTap = (slot: string) => {
      const h = heldOf(heldRef.current);
      const card = h?.what === 'card' ? h.id : null;
      if (card !== null) { placeCard(program, card, slot); setHeld(null); }
      else if (scene?.cards.has(slot)) placeCard(program, null, slot);
      program.touchedByUser();
      program.settle();
      paint();
      wake();
    };

    /*
     * -- 2026-12-22 (WB-SCENE) — AN OBJECT OF THE NEW WORKBENCH: a tap with a tool in the hand applies it here (a place for a part
     * of the stock, a terminal for a connection, a part for everything else); with an empty hand it chooses the thing (thing first).
     * Nothing here changes the scene by itself: the bench runs the tool; a part dragged with an empty hand goes through `onDirect`.
     */
    const objId = objectRef.current?.host.id ?? '';
    const objAddr = (at: Readonly<Record<string, unknown>>): Address => ({ object: objId, at });
    /** The first end of a two-thing tool is chosen (the next tap is the second). */
    let objFirst = false;
    const portAddr = (ref: string): Record<string, unknown> => {
      const dot = ref.indexOf('.');
      return dot < 0 ? { part: ref } : { part: ref.slice(0, dot), port: ref.slice(dot + 1) };
    };
    /** The kind of the thing of the stock in the hand (`null`: any of the stock). */
    const heldKindOf = (h: HandOnObject | null): string | null => {
      if (!handInserts(h) || h === null) return null;
      const host = objectRef.current?.host;
      for (const v of Object.values(h.choices ?? {})) { const k = host?.stockKind(String(v)) ?? null; if (k !== null) return k; }
      return null;
    };
    /** The thing of the stock in the hand (`part:1`, `card:c2`), when the hand says which. */
    const heldStockOf = (h: HandOnObject | null): string | null => {
      if (!handInserts(h) || h === null) return null;
      const host = objectRef.current?.host;
      for (const v of Object.values(h.choices ?? {})) if ((host?.stockKind(String(v)) ?? null) !== null) return String(v);
      return null;
    };
    /** What is under the finger for this hand: a group's letter, a terminal, a blank of a callout, a field, a part, a connection. */
    const objHit = (target: EventTarget | null, x: number, y: number, touch: boolean, h: HandOnObject | null): Record<string, unknown> | null => {
      const badge = closest(target, '[data-so-badge]');
      if (badge !== null) {
        const [part, group] = (badge.getAttribute('data-so-badge') ?? '').split('|');
        return { part, group };
      }
      if (handConnects(h)) {
        const ref = nearestPort(x, y) ?? (touch ? null : closest(target, '[data-port]')?.getAttribute('data-port') ?? portAt(x, y));
        if (ref !== null) return portAddr(ref);
      }
      const slotEl = closest(target, '[data-slot]');
      if (slotEl !== null) return { slot: slotEl.getAttribute('data-slot') ?? '' };
      const field = handInserts(h) ? null : closest(target, '[data-field]');
      if (field !== null) {
        const [part, name] = (field.getAttribute('data-field') ?? '').split('.');
        return { part, field: name };
      }
      const thing = closest(target, '[data-thing]');
      const t = thing === null ? undefined : world?.get(thing.dataset.thing ?? '');
      if (t !== undefined) return t.ends !== null ? { link: t.id } : { part: t.id };
      return null;
    };
    /** A connection tapped: when its far end lies outside the picture, the bench brings it along (`onFollow`). */
    const objFollow = (linkId: string, x: number, y: number) => {
      const o = objectRef.current;
      const t = world?.get(linkId);
      const place = built.worldPlace;
      if (o === null || o.onFollow === undefined || t === undefined || t.ends === null || scene === null || place === null) return;
      const tap = unitAt(view, x, y);
      const ends = t.ends.map((e) => { const p = scene.port(e); return p === null ? null : { ref: e, at: place.at(env, p.x, p.y) }; }).filter((e): e is { ref: string; at: readonly [number, number] } => e !== null);
      if (ends.length < 2) return;
      const far = ends.reduce((a, b) => (Math.hypot(a.at[0] - tap[0], a.at[1] - tap[1]) >= Math.hypot(b.at[0] - tap[0], b.at[1] - tap[1]) ? a : b));
      const out = far.at[0] < view.x || far.at[0] > view.x + view.w || far.at[1] < view.y || far.at[1] > view.y + view.h;
      if (out) o.onFollow(objAddr({ part: far.ref.split('.')[0] }));
    };
    /** A tap (or Enter) at `at` (`null`: on the empty stage at x, y). */
    const objTap = (at: Record<string, unknown> | null, x: number, y: number, add: boolean) => {
      const o = objectRef.current;
      if (o === null) return;
      const h = o.hand;
      if (h === null || o.locked) {
        o.onSelect(at === null ? null : objAddr(at), add);
        if (at !== null && typeof at.link === 'string') objFollow(at.link, x, y);
        return;
      }
      /* 2026-12-24 (SCREEN §8) — a wire is chosen whatever is in the hand (the box offers "Disconnect"), unless the tool itself works
         on connections; the tool stays in the hand */
      if (at !== null && typeof at.link === 'string') {
        const kind = world?.get(at.link)?.kind.spec.name ?? '';
        if (!h.takes.includes(LINK_KIND) && (kind === '' || !h.takes.includes(kind))) { o.onSelect(objAddr(at)); return; }
      }
      let target = at;
      if (target === null) {
        const w = worldAt(x, y);
        if (w === null) return;
        target = { point: [Math.round(w[0] * 1000) / 1000, Math.round(w[1] * 1000) / 1000] };
      }
      if (handTwo(h) && objFirst) {
        objFirst = false;
        markPort(null, 'is-from');
        (o.onSecond ?? o.onApply)(objAddr(target));
        return;
      }
      if (handTwo(h)) {
        objFirst = true;
        if (typeof target.port === 'string') markPort(`${String(target.part)}.${target.port}`, 'is-from');
      }
      o.onApply(objAddr(target));
    };
    /** Bring a part into the picture and let it flash (Find, a link followed from the other object). */
    const objReveal = (a: Address) => {
      const id = typeof a.at.part === 'string' ? a.at.part : typeof a.at.link === 'string' ? a.at.link : '';
      const b = id === '' ? null : boxOf(id);
      if (b === null) return;
      const inside = b.x >= view.x && b.y >= view.y && b.x + b.w <= view.x + view.w && b.y + b.h <= view.y + view.h;
      if (!inside) {
        const w = Math.max(view.w, Math.max(b.w, b.h * (all.w / all.h)) * 2.2);
        flyTo(clampView({ x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - (w * all.h / all.w) / 2, w, h: w * all.h / all.w }), true);
      }
      const el = root.querySelector(`[data-thing="${CSS.escape(id)}"]`);
      el?.classList.remove('is-flash');
      window.requestAnimationFrame(() => el?.classList.add('is-flash'));
      window.setTimeout(() => el?.classList.remove('is-flash'), 1400);
    };
    /** The three zoom levels of the bench: everything · an area (around what is chosen or found) · one part with its values. */
    const objZoom = (level: 0 | 1 | 2) => {
      const o = objectRef.current;
      if (level === 0) { flyTo(all, true); return; }
      const first = [...(o?.selected ?? []), ...(o?.view.found ?? [])].find((a) => a.object === objId);
      const id = first === undefined ? '' : typeof first.at.part === 'string' ? first.at.part : typeof first.at.link === 'string' ? first.at.link : '';
      const b = id === '' ? null : boxOf(id);
      const cx = b === null ? view.x + view.w / 2 : b.x + b.w / 2;
      const cy = b === null ? view.y + view.h / 2 : b.y + b.h / 2;
      /* an area: the scene as high as its place (an upright phone), at least twice as near on a wide one; close: a part three times its size */
      const r = root.getBoundingClientRect();
      const fill = r.width > 0 && r.height > 0 ? all.w * (all.h / all.w) / (r.height / r.width) : all.w / 2;
      const area = Math.max(all.w / 3, Math.min(all.w / 2, fill));
      const close = b === null ? area / 2 : Math.max(all.w / 10, Math.min(area * 0.6, Math.max(b.w, b.h * (all.w / all.h)) * 3));
      const w = level === 1 ? area : close;
      flyTo(clampView({ x: cx - w / 2, y: cy - (w * all.h / all.w) / 2, w, h: w * all.h / all.w }), true);
    };
    /* the layer over the scene (`<g class="so-over">`, after everything drawn; not in the minimap) */
    const overG = objMode ? document.createElementNS(SVG_NS, 'g') : null;
    if (overG !== null) { overG.setAttribute('class', 'so-over'); root.appendChild(overG); }
    const svgEl = (name: string, attrs: Readonly<Record<string, string | number>>, parent: SVGElement): SVGElement => {
      const el = document.createElementNS(SVG_NS, name);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, typeof v === 'number' ? String(round(v)) : v);
      parent.appendChild(el);
      return el;
    };
    const ringAround = (b: Box, pad: number, cls: string, parent: SVGElement, r: number) =>
      svgEl('rect', { x: b.x - pad, y: b.y - pad, width: b.w + 2 * pad, height: b.h + 2 * pad, rx: r, class: cls }, parent);
    const label = (x: number, y: number, words: string, cls: string, size: number, parent: SVGElement) => {
      const el = svgEl('text', { x, y, class: cls, 'font-size': size }, parent);
      el.textContent = words;
      return el;
    };
    const idOf = (a: Address): string => (typeof a.at.part === 'string' ? a.at.part : typeof a.at.link === 'string' ? a.at.link : '');
    drawOver = () => {
      const o = objectRef.current;
      if (overG === null || o === null || scene === null || world === null) return;
      while (overG.firstChild !== null) overG.firstChild.remove();
      const s = mapping(view).s || 1;
      const px = (n: number) => n / s;
      const v = o.view;
      const mine = (a: Address) => a.object === objId;
      /* "only this group": the rest pale */
      const onlyParts = v.only === null ? null : new Set(v.members.filter((m) => m.group === v.only && mine(m.at)).map((m) => idOf(m.at)));
      /* 2026-12-24 (SCREEN §8) — the work of tasks that are done: its wires and the marks of its groups pale */
      const paleLinks = new Set((v.pale?.links ?? []).filter(mine).map((a) => (typeof a.at.link === 'string' ? a.at.link : '')).filter((x) => x !== ''));
      const paleGroups = new Set(v.pale?.groups ?? []);
      /* the wires chosen: drawn thicker (each one, also when several start at one point) */
      const pickedLinks = new Set(o.selected.filter((a) => mine(a) && typeof a.at.link === 'string').map((a) => String(a.at.link)));
      root.querySelectorAll<SVGElement>('[data-thing]').forEach((el) => {
        const id = el.dataset.thing ?? '';
        const t = world.get(id);
        const keep = onlyParts === null || onlyParts.has(id) || (t?.ends != null && t.ends.every((e) => onlyParts.has(e.split('.')[0]!)));
        el.classList.toggle('is-pale', !keep || (paleLinks.has(id) && !pickedLinks.has(id)));
        el.classList.toggle('is-picked', pickedLinks.has(id));
      });
      const rootM = root.getScreenCTM();
      for (const id of pickedLinks) {
        const line = root.querySelector<SVGGraphicsElement>(`[data-thing="${CSS.escape(id)}"] .sc-link`);
        const d = line?.getAttribute('d') ?? null;
        const m = line?.getScreenCTM() ?? null;
        if (line == null || d === null || m === null || rootM === null) continue;
        const k = rootM.inverse().multiply(m);
        const attrs = { d, transform: `matrix(${k.a} ${k.b} ${k.c} ${k.d} ${k.e} ${k.f})` };
        svgEl('path', { ...attrs, class: 'so-link-halo' }, overG);
        svgEl('path', { ...attrs, class: 'so-link-picked' }, overG);
      }
      /* the places a part of the stock in the hand may go */
      const h = o.hand;
      const inserting = handInserts(h) && !o.locked;
      const kind = heldKindOf(h);
      box.current?.classList.toggle('is-placing', inserting && (kind === null ? scene.spec.parts.some((p) => world.kinds.get(p.kind)?.spec.scene?.drag === true) : world.kinds.get(kind)?.spec.scene?.drag === true));
      /* the object names them for the thing in the hand (WB-SCENE-15); a hand that does not say which: every free place and blank */
      const stockId = inserting ? heldStockOf(h) : null;
      const named = stockId === null ? null : new Set(o.host.insertPlaces(stockId).map((a) => JSON.stringify(a.at)));
      root.querySelectorAll<SVGElement>('[data-slot]').forEach((el) => el.classList.toggle('is-lit', inserting && (named !== null ? named.has(JSON.stringify({ slot: el.getAttribute('data-slot') ?? '' })) : (kind === null || kind === '#card') && scene.spec.cards.length > 0 && !scene.cards.has(el.getAttribute('data-slot') ?? ''))));
      if (inserting && kind !== '#card') {
        for (const t of scene.elements()) {
          const slot = scene.sceneOf(t)?.slot ?? null;
          if (named !== null ? !named.has(JSON.stringify({ part: t.id })) : slot === null || t.lock === true || t.contents.length > 0 || (kind !== null && slot.accepts.length > 0 && !slot.accepts.includes(kind))) continue;
          const b = boxOf(t.id);
          if (b !== null) ringAround(b, px(3), 'so-lit', overG, px(6));
        }
      }
      /* the solution after the task, laid over what was built: what is missing dashed, a value that differs written beside */
      const ghost = v.ghost === null || v.ghost === undefined ? null : o.host.ghostOf(v.ghost);
      if (ghost !== null) {
        const place = built.worldPlace;
        const fs = px(12);
        const has = (a: string, b: string) => world.ordered().some((x) => x.ends !== null && ((x.ends[0] === a && x.ends[1] === b) || (x.ends[0] === b && x.ends[1] === a)));
        for (const g of ghost.things) {
          if (g.ends !== undefined) {
            const [a, b] = g.ends;
            if (has(a, b) || place === null) continue;
            const pa = scene.port(a);
            const pb = scene.port(b);
            if (pa === null || pb === null) continue;
            const [ax, ay] = place.at(env, pa.x, pa.y);
            const [bx, by] = place.at(env, pb.x, pb.y);
            svgEl('line', { x1: ax, y1: ay, x2: bx, y2: by, class: 'so-ghost-line' }, overG);
            continue;
          }
          if (g.tray === true) continue;
          const here = g.place !== undefined ? world.ordered().find((x) => x.kind.spec.name === g.kind && x.place?.id === g.place) : world.get(g.id);
          const kindSpec = world.kinds.get(g.kind)?.spec;
          const shown = (p: string) => quantityText(g.props[p] ?? 0, kindSpec?.props.find((q) => q.name === p)?.unit ?? '');
          const main = kindSpec?.props.find((p) => p.name in g.props && (scene.spec.parts.some((e) => e.kind === g.kind && e.prop === p.name) || world.spec.allow.edit && world.kinds.get(g.kind)?.spec.edit.includes(p.name)));
          if (here === undefined) {
            const b = g.place !== undefined ? boxOf(g.place) : place !== null && typeof g.props.x === 'number' && typeof g.props.y === 'number'
              ? (() => { const [cx, cy] = place.at(env, g.props.x!, g.props.y!); const r = scene.fontSize() * 1.6; return { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }; })() : null;
            if (b === null) continue;
            ringAround(b, px(2), 'so-ghost', overG, px(4));
            label(b.x + b.w / 2, b.y + b.h + fs * 1.1, `${kindSpec?.label ?? g.kind}${main === undefined ? '' : ` ${shown(main.name)}`}`, 'so-ghost-word', fs, overG);
            continue;
          }
          if (main !== undefined && Math.abs(toNum(here.env[main.name]) - (g.props[main.name] ?? 0)) > 1e-9 * Math.max(1, Math.abs(g.props[main.name] ?? 0))) {
            const b = boxOf(here.id);
            if (b !== null) label(b.x + b.w / 2, b.y - fs * 0.5, shown(main.name), 'so-ghost-word', fs, overG);
          }
        }
      }
      /* what Find found, and everything chosen (the first one the scene marks itself) */
      for (const a of v.found) if (mine(a)) { const b = boxOf(idOf(a)); if (b !== null) ringAround(b, px(7), 'so-found', overG, px(8)); }
      for (const a of o.selected.slice(1)) if (mine(a)) { const b = boxOf(idOf(a)); if (b !== null) ringAround(b, px(5), 'so-picked', overG, px(6)); }
      /* the learner's notes: a small corner */
      for (const id of o.host.notes().keys()) {
        const b = boxOf(id);
        if (b !== null) svgEl('path', { d: `M${round(b.x + b.w + px(2))} ${round(b.y - px(2))} l${round(-px(9))} 0 l${round(px(9))} ${round(px(9))} z`, class: 'so-note' }, overG);
      }
      /* the groups: a ring per group and its letter (never colour alone); the letter can be touched (a mark of the part) */
      const byPart = new Map<string, BenchGroup[]>();
      for (const m of v.members) {
        if (!mine(m.at)) continue;
        const g = v.groups.find((x) => x.id === m.group);
        const id = idOf(m.at);
        if (g !== undefined && id !== '') byPart.set(id, [...(byPart.get(id) ?? []), g]);
      }
      for (const [part, groups] of byPart) {
        const b = boxOf(part);
        if (b === null) continue;
        groups.forEach((g, i) => {
          const pad = px(4 + i * 3.5);
          const pale = paleGroups.has(g.id) ? ' is-pale' : '';
          const ring = ringAround(b, pad, `so-ring${pale}`, overG, px(7));
          ring.style.setProperty('--so-c', cssColor(g.color));
          const badge = svgEl('g', { class: `so-badge${pale}`, 'data-so-badge': `${part}|${g.id}`, role: 'button', 'aria-label': tIn(lang, 'scene.object.of', { part: g.name, what: world.get(part) === undefined ? part : world.title(world.get(part)!) }) }, overG);
          badge.style.setProperty('--so-c', cssColor(g.color));
          const r = px(10);
          const cx = b.x - pad + r * 0.4 + i * r * 2.2;
          const cy = b.y - pad;
          svgEl('circle', { cx, cy, r }, badge);
          label(cx, cy + r * 0.38, g.letter, '', px(11), badge);
        });
      }
      /* close up (level 2): the chosen part's values beside it */
      const firstSel = o.selected.find(mine);
      if (v.zoom === 2 && firstSel !== undefined) {
        const b = boxOf(idOf(firstSel));
        const rows = o.host.properties(firstSel).slice(0, 4);
        if (b !== null && rows.length > 0) {
          const fs = px(12.5);
          const x = b.x + b.w + px(10);
          const g = svgEl('g', { class: 'so-vals' }, overG);
          const back = svgEl('rect', { x: x - px(6), y: b.y - px(4), width: px(10), height: fs * 1.45 * rows.length + px(8), rx: px(6), class: 'so-vals-back' }, g);
          let widest = 0;
          rows.forEach((row, i) => {
            const el = label(x, b.y + fs * 1.1 + i * fs * 1.45, row.value === '' ? row.label : tIn(lang, 'scene.object.of', { part: row.label, what: row.value }), '', fs, g) as SVGTextElement;
            widest = Math.max(widest, typeof el.getComputedTextLength === 'function' ? el.getComputedTextLength() : 0);
          });
          back.setAttribute('width', String(round(widest + px(12))));
          /* no room on the right inside the picture: on the left of the part */
          if (x + widest + px(10) > view.x + view.w) g.setAttribute('transform', `translate(${round(Math.max(view.x + px(10), b.x - px(10) - widest - px(6)) - x)} 0)`);
        }
      }
    };
    const objSync = () => {
      const o = objectRef.current;
      if (o === null || world === null) return;
      /* the scene marks the first thing chosen as it always did */
      const first = o.selected.find((a) => a.object === objId && typeof a.at.part === 'string' && a.at.port === undefined && a.at.group === undefined && a.at.field === undefined)
        ?? o.selected.find((a) => a.object === objId && typeof a.at.link === 'string');
      const id = first === undefined ? null : idOf(first);
      if (world.selected !== id) { world.select(id !== null && world.get(id) !== undefined ? id : null); sync.marks(); }
      if (o.hand === null || !handTwo(o.hand)) { objFirst = false; markPort(null, 'is-from'); }
      showPorts();
      refit();
      drawOver();
    };
    /** A step of a tool changed the scene: compute, draw, rebuild if parts came or went. */
    const objChanged = () => { program.settle(); paint(); wake(); syncShape(); drawOver(); };
    const offReveal = objMode ? objectRef.current?.host.onReveal(objReveal) ?? null : null;
    const offChange = objMode ? objectRef.current?.host.onChange(() => objChanged()) ?? null : null;
    /*
     * 2026-12-24 (SCREEN §7) — WHERE A THING STANDS on the screen (viewport px): a part, a terminal, a wire, a blank of a callout, a
     * field; `null` when it is not drawn or lies wholly outside the stage (zoomed in elsewhere). The bench keeps its box clear of it.
     */
    const rectOf = (a: Address): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null => {
      if (a.object !== objId) return null;
      const at = a.at;
      const part = typeof at.part === 'string' ? at.part : '';
      const sel = typeof at.link === 'string' ? `[data-thing="${CSS.escape(at.link)}"] .sc-link`
        : typeof at.slot === 'string' ? `[data-slot="${CSS.escape(at.slot)}"]`
        : part !== '' && typeof at.port === 'string' ? `[data-port="${CSS.escape(`${part}.${at.port}`)}"]`
        : part !== '' && typeof at.field === 'string' ? `[data-field="${CSS.escape(`${part}.${at.field}`)}"]`
        : part !== '' ? `[data-thing="${CSS.escape(part)}"]` : '';
      let r: DOMRect | null = null;
      /* a terminal: its point (drawn only while a connecting tool is in the hand), a finger's width around it */
      if (part !== '' && typeof at.port === 'string' && scene !== null && built.worldPlace !== null) {
        const p = scene.port(`${part}.${at.port}`);
        if (p === null) return null;
        const [ux, uy] = built.worldPlace.at(env, p.x, p.y);
        const m = mapping(view);
        r = new DOMRect(m.r.left + m.ox + (ux - view.x) * m.s - 12, m.r.top + m.oy + (uy - view.y) * m.s - 12, 24, 24);
      }
      /* a terminal is drawn twice (its dot and its larger hit circle): the dot, the smallest */
      if (r === null && sel !== '') for (const el of root.querySelectorAll(sel)) { const one = el.getBoundingClientRect(); if ((one.width > 0 || one.height > 0) && (r === null || one.width * one.height < r.width * r.height)) r = one; if (typeof at.port !== 'string') break; }
      /* a part without its own element (it lies in a place): the box the scene gives it, on the screen */
      if ((r === null || (r.width === 0 && r.height === 0)) && part !== '') {
        const b = boxOf(part);
        if (b === null) return null;
        const m = mapping(view);
        r = new DOMRect(m.r.left + m.ox + (b.x - view.x) * m.s, m.r.top + m.oy + (b.y - view.y) * m.s, b.w * m.s, b.h * m.s);
      }
      if (r === null || (r.width === 0 && r.height === 0)) return null;
      const stage = root.getBoundingClientRect();
      if (r.right < stage.left || r.left > stage.right || r.bottom < stage.top || r.top > stage.bottom) return null;
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    const rects = objMode ? objectRef.current?.host.rects ?? null : null;
    if (rects !== null) rects.current = rectOf;

    /* 2026-12-23 — a host hears a tap on the empty stage (a press there that did not move) */
    let downEmpty: readonly [number, number] | null = null;
    /** A station of a way: the host hears it; on the way played it is the step. */
    const tapStation = (ref: string) => {
      const bar = ref.lastIndexOf('|');
      const way = ref.slice(0, bar);
      const i = Number(ref.slice(bar + 1));
      if (!Number.isInteger(i)) return;
      hostSaid.current.onStation?.(way, i);
      if (playedWay?.id === way) {
        hostSaid.current.onStep?.(i);
        if (!hostSaid.current.controlled) setSceneStep(i);
      }
    };
    /** A thing stands where it was let go: the host hears where (the scene's units, rounded). */
    const pinned = (id: string) => {
      const t = world?.get(id);
      if (t === undefined || t.ends !== null || t.place !== null) return;
      hostSaid.current.onPin?.(id, { x: Math.round(toNum(t.env.x) * 10) / 10, y: Math.round(toNum(t.env.y) * 10) / 10 });
    };
    const onDown = (event: PointerEvent) => {
      if (event.button > 0) return;
      const station = closest(event.target, '[data-station]');
      /* a station is stepped to on letting go without moving (a swipe over it pans or scrolls) */
      if (station !== null) {
        if (event.pointerType === 'mouse') event.preventDefault();
        event.stopPropagation();
        if (views && scene !== null) fingers.set(event.pointerId, [event.clientX, event.clientY]);
        gesture = { kind: 'look', id: '', station: station.getAttribute('data-station') ?? '', pointer: event.pointerId, x0: event.clientX, y0: event.clientY, last: [event.clientX, event.clientY], moved: false };
        root.setPointerCapture?.(event.pointerId);
        return;
      }
      downEmpty = closest(event.target, '[data-thing], [data-drag], [data-port], [data-slot], [data-field], [data-tap], [data-cam]') === null ? [event.clientX, event.clientY] : null;
      if (views && scene !== null) {
        fingers.set(event.pointerId, [event.clientX, event.clientY]);
        if (fingers.size === 2) {
          /* the second finger: whatever the first one began becomes a pinch (a part not yet moved stays where it is) */
          const g = gesture;
          if (g !== null && ((g.kind === 'thing' && g.live) || (g.kind === 'obj' && g.drag !== null))) return;
          if (g?.kind === 'wire') { endRubber(); hideLoupe(); }
          gesture = null;
          const [a, b] = [...fingers.values()] as [readonly [number, number], readonly [number, number]];
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
          pinchView = { dist: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid, v: { ...view }, p: unitAt(view, mid[0], mid[1]) };
          event.preventDefault();
          acting();
          return;
        }
      }
      /* 2026-12-22 (WB-SCENE) — an object of the new workbench (a handle of the drawing still answers as before) */
      if (objMode && closest(event.target, '[data-drag]') === null) {
        const o = objectRef.current;
        const h = o?.hand ?? null;
        const touch = event.pointerType !== 'mouse';
        event.preventDefault();
        if (o !== null && !o.locked && h !== null && handConnects(h)) {
          const ref = nearestPort(event.clientX, event.clientY) ?? (touch ? null : closest(event.target, '[data-port]')?.getAttribute('data-port') ?? null);
          if (ref !== null) {
            gesture = { kind: 'wire', from: ref, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, moved: false, touch };
            root.setPointerCapture?.(event.pointerId);
            if (touch) showLoupe(event.clientX, event.clientY);
            return;
          }
        }
        const at = objHit(event.target, event.clientX, event.clientY, touch, h);
        const part = at !== null && typeof at.part === 'string' && at.port === undefined && at.group === undefined && at.field === undefined ? at.part : null;
        gesture = { kind: 'obj', pointer: event.pointerId, x0: event.clientX, y0: event.clientY, at, add: event.shiftKey || event.ctrlKey || event.metaKey, part, moved: false, last: [event.clientX, event.clientY], drag: null };
        root.setPointerCapture?.(event.pointerId);
        return;
      }
      const slot = locked ? null : closest(event.target, '[data-slot]');
      if (slot !== null) { event.preventDefault(); slotTap(slot.getAttribute('data-slot') ?? ''); return; }
      /* 2026-12-20 — something is held: it goes where the finger is; a field: write into it. */
      if (!locked && heldRef.current !== null && heldOf(heldRef.current)?.what !== 'card') {
        event.preventDefault();
        if (layHeld(heldRef.current, worldAt(event.clientX, event.clientY), null)) setHeld(null);
        return;
      }
      const field = locked ? null : closest(event.target, '[data-field]');
      if (field !== null) {
        event.preventDefault();
        const [id, name] = (field.getAttribute('data-field') ?? '').split('.');
        setWriting({ id: id!, name: name! });
        return;
      }
      const touch = event.pointerType !== 'mouse';
      const portsAnswer = connecting && (!onBench || modeRef.current === 'connect' || !touch);
      const portRef = !portsAnswer ? null : onBench && touch ? nearestPort(event.clientX, event.clientY) : closest(event.target, '[data-port]')?.getAttribute('data-port') ?? null;
      if (portRef !== null) {
        event.preventDefault();
        gesture = { kind: 'wire', from: portRef, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, moved: false, touch: onBench && touch };
        root.setPointerCapture?.(event.pointerId);
        if (onBench && touch) showLoupe(event.clientX, event.clientY);
        return;
      }
      const grab = closest(event.target, '[data-drag]');
      const thing = closest(event.target, '[data-thing]');
      const cam = closest(event.target, '[data-cam]');
      if (world !== null && thing === null && grab === null && closest(event.target, '[data-tap]') === null && world.selected !== null) {
        shop?.select(null);
        changedWorld();
      }
      if (cam !== null) {
        pointers.set(event.pointerId, [event.clientX, event.clientY]);
        const i = Number(cam.dataset.cam);
        const c = built.cameras[i];
        if (pointers.size === 2 && c !== undefined) {
          const [a, b] = [...pointers.values()];
          pinch = { cam: i, dist: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: c.at.z };
          gesture = null;
          event.preventDefault();
          return;
        }
        if (c !== undefined && c.at.z > 1.001) {
          event.preventDefault();
          gesture = { kind: 'pan', cam: i, pointer: event.pointerId, last: [event.clientX, event.clientY] };
          root.setPointerCapture?.(event.pointerId);
          wake();
        }
        return;
      }
      /* 2026-12-21 (A3, A7) — only looking: a tap chooses a part for the inspector (its readings, its graphs); nothing moves. */
      /* 2026-12-23 — roaming while only looking: the empty stage pans when zoomed in */
      if (locked && roaming && thing === null && grab === null && zoomed()) {
        event.preventDefault();
        gesture = { kind: 'view', pointer: event.pointerId, last: [event.clientX, event.clientY] };
        root.setPointerCapture?.(event.pointerId);
        return;
      }
      /* 2026-12-23 — roaming while only looking: a thing is chosen on letting go (a press that moves pans, a second finger pinches) */
      if (locked && roaming && thing !== null && world !== null && scene !== null) {
        if (event.pointerType === 'mouse') event.preventDefault();
        gesture = { kind: 'look', id: thing.dataset.thing ?? '', station: null, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, last: [event.clientX, event.clientY], moved: false };
        root.setPointerCapture?.(event.pointerId);
        return;
      }
      if (locked && thing !== null && world !== null && scene !== null) {
        event.preventDefault();
        act({ type: 'select', id: thing.dataset.thing ?? null });
        hostSaid.current.onThing?.(thing.dataset.thing ?? null);
        if (roaming) doubleTap(event.clientX, event.clientY, thing.dataset.thing ?? null);
        return;
      }
      if (locked) return;
      if (grab !== null) {
        event.preventDefault();
        const h = Number(grab.dataset.drag);
        gesture = { kind: 'handle', h, pointer: event.pointerId };
        root.setPointerCapture?.(event.pointerId);
        grab.classList.add('is-held');
        const local = toLocal(grab.firstElementChild ?? grab, event.clientX, event.clientY);
        if (local !== null) dragTo(h, local);
        wake();
        return;
      }
      if (views && thing === null && grab === null && zoomed()) {
        event.preventDefault();
        gesture = { kind: 'view', pointer: event.pointerId, last: [event.clientX, event.clientY] };
        root.setPointerCapture?.(event.pointerId);
        return;
      }
      if (thing !== null && world !== null) {
        event.preventDefault();
        const id = thing.dataset.thing ?? '';
        shop?.select(id);
        /* 2026-12-20 — the chosen part takes the keyboard: Del removes it, Esc lets go. */
        if (scene !== null) (thing as SVGElement).focus({ preventScroll: true });
        gesture = { kind: 'thing', id, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, moved: false, live: false };
        root.setPointerCapture?.(event.pointerId);
        changedWorld();
      }
    };

    const onMove = (event: PointerEvent) => {
      if (pointers.has(event.pointerId)) pointers.set(event.pointerId, [event.clientX, event.clientY]);
      if (fingers.has(event.pointerId)) fingers.set(event.pointerId, [event.clientX, event.clientY]);
      if (pinchView !== null && fingers.size === 2) {
        event.preventDefault();
        const [a, b] = [...fingers.values()] as [readonly [number, number], readonly [number, number]];
        const k = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinchView.dist;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
        const v0 = pinchView.v;
        const w = Math.max(all.w / SCENE_ZOOM, Math.min(all.w, v0.w / k));
        const m = mapping(v0);
        const s1 = m.s * (v0.w / w);
        /* the point that was under the fingers stays under their middle (the letterbox does not change with the zoom) */
        setView(clampView({ x: pinchView.p[0] - (mid[0] - m.r.left - m.ox) / s1, y: pinchView.p[1] - (mid[1] - m.r.top - m.oy) / s1, w, h: w * (all.h / all.w) }));
        return;
      }
      if (pinch !== null && pointers.size === 2) {
        event.preventDefault();
        const [a, b] = [...pointers.values()];
        const el = camEl(pinch.cam);
        const mid = el === null ? null : toLocal(el, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        zoomAt(pinch.cam, pinch.z * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.dist), mid);
        return;
      }
      const g = gesture;
      if (g === null || event.pointerId !== g.pointer) return;
      event.preventDefault();
      if (g.kind === 'view') {
        panScene(event.clientX - g.last[0], event.clientY - g.last[1]);
        g.last = [event.clientX, event.clientY];
        return;
      }
      if (g.kind === 'look') {
        if (!g.moved && Math.hypot(event.clientX - g.x0, event.clientY - g.y0) <= slopOf(event.pointerType)) return;
        g.moved = true;
        if (zoomed()) panScene(event.clientX - g.last[0], event.clientY - g.last[1]);
        g.last = [event.clientX, event.clientY];
        return;
      }
      if (g.kind === 'obj') {
        if (!g.moved) {
          if (Math.hypot(event.clientX - g.x0, event.clientY - g.y0) <= slopOf(event.pointerType)) return;
          g.moved = true;
          /* a part dragged with an empty hand moves (one entry of undo of the bench, `onDirect`); else the picture pans */
          const o = objectRef.current;
          const t = g.part === null ? undefined : world?.get(g.part);
          if (o !== null && !o.locked && o.hand === null && o.onDirect !== undefined && t !== undefined && world !== null && world.canDrag(t)) {
            const shot = o.host.snapshot();
            if (shop?.gestureStart() === true) { g.drag = { shot }; objHeld.current = true; root.querySelector(`[data-thing="${CSS.escape(t.id)}"]`)?.classList.add('is-held'); }
          }
        }
        if (g.drag !== null && g.part !== null) {
          const el = root.querySelector(`[data-thing="${CSS.escape(g.part)}"]`);
          if (el !== null) dragThingTo(g.part, el, ...within(event.clientX, event.clientY));
          const t = world?.get(g.part);
          const at = worldAt(event.clientX, event.clientY);
          if (world !== null) markPlace(t === undefined || at === null ? null : placeAt(world, at[0], at[1], t.kind.spec.name, t));
          return;
        }
        if (zoomed()) panScene(event.clientX - g.last[0], event.clientY - g.last[1]);
        g.last = [event.clientX, event.clientY];
        return;
      }
      if (g.kind === 'wire') {
        if (g.touch) showLoupe(event.clientX, event.clientY);
        if (!g.moved && Math.hypot(event.clientX - g.x0, event.clientY - g.y0) <= slopOf(event.pointerType)) return;
        if (!g.moved) acting();
        g.moved = true;
        const from = scene?.port(g.from) ?? null;
        const over = overEl();
        const place = built.worldPlace;
        const local = over === null ? null : toLocal(over.firstElementChild ?? over, event.clientX, event.clientY);
        if (from === null || local === null || place === null) return;
        const [ax, ay] = place.at(env, from.x, from.y);
        rubberEl()?.setAttribute('d', `M${round(ax)} ${round(ay)} L${round(local[0])} ${round(local[1])}`);
        const to = g.touch ? nearestPort(event.clientX, event.clientY) : portAt(event.clientX, event.clientY);
        markPort(to !== null && to !== g.from ? to : null, 'is-target');
        return;
      }
      if (g.kind === 'handle') {
        const grab = root.querySelector(`[data-drag="${g.h}"]`);
        const local = grab === null ? null : toLocal(grab.firstElementChild ?? grab, event.clientX, event.clientY);
        if (local !== null) dragTo(g.h, local);
        return;
      }
      if (g.kind === 'pan') {
        const c = built.cameras[g.cam];
        const el = camEl(g.cam);
        if (c === undefined || el === null) return;
        const before = toLocal(el, g.last[0], g.last[1]);
        const now = toLocal(el, event.clientX, event.clientY);
        g.last = [event.clientX, event.clientY];
        if (before === null || now === null) return;
        const [ax, ay] = c.place.back(env, before[0], before[1]);
        const [bx, by] = c.place.back(env, now[0], now[1]);
        c.at.x += ax - bx;
        c.at.y += ay - by;
        camMoved();
        return;
      }
      if (!g.moved) {
        if (Math.hypot(event.clientX - g.x0, event.clientY - g.y0) < 4) return;
        g.moved = true;
        const t = world?.get(g.id);
        g.live = t !== undefined && world !== null && world.canDrag(t) && shop?.gestureStart() === true;
        if (!g.live) { paint(); return; }
        acting();
        root.querySelector(`[data-thing="${g.id}"]`)?.classList.add('is-held');
      }
      if (!g.live) return;
      const el = root.querySelector(`[data-thing="${g.id}"]`);
      if (el !== null) dragThingTo(g.id, el, ...within(event.clientX, event.clientY));
      if (scene !== null && world !== null) {
        const t = world.get(g.id);
        const at = worldAt(event.clientX, event.clientY);
        markPlace(t === undefined || at === null ? null : placeAt(world, at[0], at[1], t.kind.spec.name, t) ?? partnerAt(world, at[0], at[1], t));
      }
    };

    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = null;
      const wasPinch = pinchView !== null;
      fingers.delete(event.pointerId);
      if (fingers.size < 2) pinchView = null;
      const g = gesture;
      /* 2026-12-23 — the empty stage tapped: the host lets go of what it showed */
      const empty = downEmpty;
      downEmpty = null;
      if (empty !== null && !wasPinch && event.type === 'pointerup' && fingers.size === 0 && Math.hypot(event.clientX - empty[0], event.clientY - empty[1]) < 6) hostSaid.current.onThing?.(null);
      if (g === null || event.pointerId !== g.pointer) {
        /* a tap on the empty stage (nothing began): twice — everything fits again */
        if (views && !wasPinch && event.type === 'pointerup' && g === null && closest(event.target, '[data-thing], [data-port], [data-drag]') === null) doubleTap(event.clientX, event.clientY, null);
        return;
      }
      gesture = null;
      root.releasePointerCapture?.(event.pointerId);
      if (g.kind === 'view') {
        if (event.type === 'pointerup') doubleTap(event.clientX, event.clientY, null);
        return;
      }
      if (g.kind === 'look') {
        if (event.type !== 'pointerup' || g.moved || wasPinch || fingers.size > 0) return;
        if (g.station !== null) { tapStation(g.station); return; }
        act({ type: 'select', id: g.id === '' ? null : g.id });
        hostSaid.current.onThing?.(g.id === '' ? null : g.id);
        doubleTap(event.clientX, event.clientY, g.id === '' ? null : g.id);
        return;
      }
      if (g.kind === 'obj') {
        const o = objectRef.current;
        if (g.drag !== null && g.part !== null) {
          objHeld.current = false;
          root.querySelector(`[data-thing="${CSS.escape(g.part)}"]`)?.classList.remove('is-held');
          markPlace(null);
          const t = world?.get(g.part);
          const at = event.type === 'pointerup' ? worldAt(event.clientX, event.clientY) : null;
          const into = t === undefined || at === null || world === null ? null : placeAt(world, at[0], at[1], t.kind.spec.name, t);
          const to = into !== null ? { part: into.id } : at === null ? null : { point: [Math.round(at[0] * 1000) / 1000, Math.round(at[1] * 1000) / 1000] };
          /* back to where it stood, then the bench moves it: one entry of undo */
          o?.host.loadQuiet(g.drag.shot);
          const part = g.part;
          if (o !== null && o.onDirect !== undefined && to !== null) o.onDirect(() => o.host.perform({ move: 'a', to: 'b' }, { a: [objAddr({ part })], b: [objAddr(to)] }));
          changedWorld();
          return;
        }
        if (event.type !== 'pointerup' || g.moved) return;
        objTap(g.at, event.clientX, event.clientY, g.add);
        /* twice with an empty hand: closer to the part, or everything again */
        if (o?.hand == null) doubleTap(event.clientX, event.clientY, g.part);
        return;
      }
      if (g.kind === 'wire') {
        endRubber();
        hideLoupe();
        if (event.type !== 'pointerup') return;
        if (objMode) {
          const o = objectRef.current;
          if (o === null) return;
          if (g.moved) {
            const to = nearestPort(event.clientX, event.clientY) ?? (g.touch ? null : portAt(event.clientX, event.clientY));
            if (to === null || to === g.from) return;
            objFirst = false;
            markPort(null, 'is-from');
            o.onApply(objAddr(portAddr(g.from)));
            (o.onSecond ?? o.onApply)(objAddr(portAddr(to)));
            return;
          }
          if (g.touch && portsCrowded(event.clientX, event.clientY)) {
            const at = unitAt(view, event.clientX, event.clientY);
            const w = all.w / 3;
            flyTo(clampView({ x: at[0] - w / 2, y: at[1] - (w * all.h) / all.w / 2, w, h: (w * all.h) / all.w }), true);
            return;
          }
          objTap(portAddr(g.from), event.clientX, event.clientY, false);
          return;
        }
        if (g.moved) {
          const to = g.touch ? nearestPort(event.clientX, event.clientY) : portAt(event.clientX, event.clientY);
          if (to !== null && to !== g.from) joinPorts(g.from, to);
          pendingPort = null;
          markPort(null, 'is-from');
          return;
        }
        /* 2026-12-21 — terminals too close for a finger: the tap comes nearer first, the next one chooses */
        if (g.touch && portsCrowded(event.clientX, event.clientY)) {
          const at = unitAt(view, event.clientX, event.clientY);
          const w = all.w / 3;
          flyTo(clampView({ x: at[0] - w / 2, y: at[1] - (w * all.h) / all.w / 2, w, h: (w * all.h) / all.w }), true);
          return;
        }
        choosePort(g.from);
        return;
      }
      if (g.kind === 'handle') root.querySelector(`[data-drag="${g.h}"]`)?.classList.remove('is-held');
      if (g.kind === 'thing') {
        root.querySelector(`[data-thing="${g.id}"]`)?.classList.remove('is-held');
        const t = world?.get(g.id);
        if (!g.moved && t !== undefined && event.type === 'pointerup') { shop?.tapThing(t); hostSaid.current.onThing?.(t.id); if (views) doubleTap(event.clientX, event.clientY, t.id); }
        /* 2026-12-18 — let go in a scene: in a ring, a grid or layers the element takes its place in the order */
        if (g.live && t !== undefined && scene !== null && world !== null) {
          /* 2026-12-20 — over a place: into it; over the box: back into it; else it stands here. */
          const at = worldAt(event.clientX, event.clientY);
          const into = at === null ? null : placeAt(world, at[0], at[1], t.kind.spec.name, t);
          markPlace(null);
          setMet(null);
          const mate = into !== null || at === null ? null : partnerAt(world, at[0], at[1], t);
          if (into !== null) { shop?.putDragged(t, into); feel('place'); }
          else if (mate !== null) { shop?.meet(t.id, mate.id); setMet({ a: t.id, b: mate.id }); }
          else if (!boxUnder(event.clientX, event.clientY) || shop?.toBox(t, true) !== true) shop?.drop(t);
        }
        changedWorld();
        /* 2026-12-23 — where it was let go: the host keeps it (a pin) */
        if (g.live) pinned(g.id);
        return;
      }
      wake();
    };

    const onWheel = (event: WheelEvent) => {
      if (views && scene !== null && (event.ctrlKey || event.metaKey)) { event.preventDefault(); zoomScene(Math.exp(-event.deltaY * 0.0025), event.clientX, event.clientY); return; }
      /* 2026-12-22 (WB-SCENE) — an object of the new workbench scrolls by itself while it is zoomed in */
      if (objMode && zoomed()) { event.preventDefault(); panScene(-event.deltaX, -event.deltaY); return; }
      const cam = closest(event.target, '[data-cam]') ?? (built.cameras.length === 1 ? closest(event.target, '[data-thing]') : null);
      /* Ohne Strg rollt die Seite (ein Trackpad zoomt mit Strg von selbst). */
      if (cam === null || !(event.ctrlKey || event.metaKey) || built.cameras.length === 0) return;
      event.preventDefault();
      const i = cam.dataset.cam === undefined ? 0 : Number(cam.dataset.cam);
      const c = built.cameras[i];
      const el = camEl(i);
      if (c === undefined || el === null) return;
      zoomAt(i, c.at.z * Math.exp(-event.deltaY * 0.0025), toLocal(el, event.clientX, event.clientY));
    };

    const runTap = (el: Element) => {
      const tap = built.taps[Number((el as SVGElement).dataset.tap)];
      if (tap === undefined || tap.shape.tap === null) return;
      const was = tap.scope === null ? null : [env.i, env.n] as const;
      if (tap.scope !== null) { env.i = tap.scope[0]; env.n = tap.scope[1]; }
      program.press(tap.set, tap.shape.tap.do, tap.shape.tap.go);
      if (was !== null) { env.i = was[0]; env.n = was[1]; }
      paint();
      wake();
    };

    const onClick = (event: MouseEvent) => {
      if (locked) return;
      const el = closest(event.target, '[data-tap]');
      if (el !== null) { event.preventDefault(); runTap(el); }
    };

    const typing = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

    /*
     * 2026-12-22 (WB-SCENE) — an object of the new workbench by keyboard: Tab goes from part to part (and a terminal, when a connecting
     * tool is in the hand), Enter or Space is the tap, Esc lets go of what is chosen; undo, redo and the rest belong to the bench.
     */
    const objKey = (event: KeyboardEvent) => {
      const o = objectRef.current;
      if (o === null || typing(event.target)) return;
      if (event.key === 'Escape') { if (o.selected.length > 0) { event.preventDefault(); o.onSelect(null); } return; }
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const portEl = closest(event.target, '[data-port]');
      const r = (event.target instanceof Element ? event.target : root).getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      let at: Record<string, unknown> | null = portEl !== null && handConnects(o.hand) ? portAddr(portEl.getAttribute('data-port') ?? '') : objHit(event.target, x, y, false, o.hand);
      if (at === null && event.target !== root) return;
      /* a part of the stock in the hand, the stage has the keyboard: the free spot nearest to the middle */
      if (at === null && handInserts(o.hand)) { const spot = freeSpot(); if (spot !== null) at = { point: [Math.round(spot[0] * 1000) / 1000, Math.round(spot[1] * 1000) / 1000] }; }
      event.preventDefault();
      event.stopPropagation();
      objTap(at, x, y, event.shiftKey);
    };

    /** Mit der Tastatur: Pfeile bewegen einen Griff (ein Ding), Eingabe und Leertaste drücken, Entf entfernt, Strg+Z nimmt zurück. */
    const onKey = (event: KeyboardEvent) => {
      if (objMode) { objKey(event); return; }
      /* 2026-12-23 — a station of the way played: Enter goes there */
      const station = closest(event.target, '[data-station]');
      if (station !== null && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); event.stopPropagation(); tapStation(station.getAttribute('data-station') ?? ''); return; }
      if (locked) return;
      if (world !== null && (event.ctrlKey || event.metaKey) && !event.altKey && (event.key === 'z' || event.key === 'Z' || event.key === 'y' || event.key === 'Y')) {
        const field = event.target instanceof HTMLElement && (event.target.tagName === 'TEXTAREA' || (event.target.tagName === 'INPUT' && (event.target as HTMLInputElement).type === 'number'));
        if (field) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'y' || event.key === 'Y' || event.shiftKey) shop?.redo(); else shop?.undo();
        changedWorld();
        return;
      }
      /* 2026-12-20 — Del removes the chosen part wherever the focus is in the drawing — except in a field one writes into. */
      if ((event.key === 'Delete' || event.key === 'Backspace') && world !== null && world.selected !== null && !typing(event.target)) {
        const chosen = world.get(world.selected);
        if (chosen !== undefined && world.canRemove(chosen)) { event.preventDefault(); event.stopPropagation(); shop?.removeThing(chosen); changedWorld(); return; }
      }
      /* 2026-12-21 — a terminal has the keyboard (connecting): arrows to the next one of the part, Enter takes it, Esc back to the part */
      const portEl = closest(event.target, '[data-port]');
      if (portEl !== null && scene !== null && world !== null) {
        const ref = portEl.getAttribute('data-port') ?? '';
        const t = world.get(ref.split('.')[0]!);
        const all = t === undefined ? [] : scene.portsOf(t);
        const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
        if (step !== 0 && all.length > 0) { event.preventDefault(); event.stopPropagation(); focusPort(all[(all.findIndex((p) => p.ref === ref) + step + all.length) % all.length]!.ref); return; }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); focusThing(t?.id ?? ''); return; }
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); choosePort(ref); focusThing(t?.id ?? ''); return; }
      }
      const field = closest(event.target, '[data-field]');
      if (field !== null && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        const [id, name] = (field.getAttribute('data-field') ?? '').split('.');
        setWriting({ id: id!, name: name! });
        return;
      }
      const thing = closest(event.target, '[data-thing]');
      if (thing !== null && world !== null) {
        const t = world.get(thing.dataset.thing ?? '');
        if (t === undefined) return;
        if ((event.key === 'Enter' || event.key === ' ') && heldRef.current !== null && scene?.sceneOf(t)?.slot != null) {
          event.preventDefault();
          event.stopPropagation();
          layByKey(t);
          return;
        }
        if ((event.key === 'Enter' || event.key === ' ') && heldRef.current !== null && heldOf(heldRef.current)?.what !== 'card') { event.preventDefault(); event.stopPropagation(); layByKey(null); return; }
        if ((event.key === 'Enter' || event.key === ' ') && onBench && connecting && modeRef.current === 'connect' && scene !== null && scene.connectable(t)) {
          event.preventDefault();
          event.stopPropagation();
          const ports = scene.portsOf(t);
          if (ports.length === 1) choosePort(ports[0]!.ref); else if (ports.length > 1) focusPort(ports[0]!.ref);
          return;
        }
        if (event.key === 'Escape') { event.preventDefault(); shop?.select(null); changedWorld(); return; }
        if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); shop?.removeThing(t); changedWorld(); return; }
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); shop?.select(t.id); shop?.tapThing(t); changedWorld(); return; }
        const place = built.worldPlace;
        if (place === null || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || !world.canDrag(t)) return;
        event.preventDefault();
        event.stopPropagation();
        const [sx, sy] = place.scale(env);
        const step = event.shiftKey ? 4 : 1;
        const dx = event.key === 'ArrowRight' ? 12 / sx : event.key === 'ArrowLeft' ? -12 / sx : 0;
        /* in a scene y grows downwards (like the drawing), in the other worlds upwards */
        const up = scene !== null ? -12 / sy : 12 / sy;
        const dy = event.key === 'ArrowUp' ? up : event.key === 'ArrowDown' ? -up : 0;
        if (shop?.gestureStart()) shop?.dragThing(t, toNum(t.env.x) + dx * step, toNum(t.env.y) + dy * step);
        changedWorld();
        pinned(t.id);
        return;
      }
      if (event.target === root && (event.key === 'Enter' || event.key === ' ') && heldRef.current !== null && heldOf(heldRef.current)?.what !== 'card') { event.preventDefault(); event.stopPropagation(); layByKey(null); return; }
      const tap = closest(event.target, '[data-tap]');
      if (tap !== null && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        runTap(tap);
        return;
      }
      const grab = closest(event.target, '[data-drag]');
      if (grab === null || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const handle = built.handles[Number(grab.dataset.drag)];
      if (handle === undefined) return;
      const single = grab.dataset.var;
      if (single !== undefined) {
        const spec = program.varOf(single);
        const r = rangeOf(spec);
        const up = event.key === 'ArrowRight' || event.key === 'ArrowUp';
        const next = event.key === 'Home' ? r.min : event.key === 'End' ? r.max : program.value(single) + (up ? 1 : -1) * r.step * (event.shiftKey ? 10 : 1);
        input(single, next);
        return;
      }
      /* Ein Griff mit Rechnungen: der Finger einen kleinen Schritt weiter, von dort, wo der Griff steht. */
      const [wx, wy] = handle.anchor(env);
      const [sx, sy] = handle.place.scale(env);
      const unitX = handle.place.world ? 12 / sx : 4;
      const unitY = handle.place.world ? 12 / sy : 4;
      const dx = event.key === 'ArrowRight' ? unitX : event.key === 'ArrowLeft' ? -unitX : 0;
      const dy = event.key === 'ArrowUp' ? (handle.place.world ? unitY : -unitY) : event.key === 'ArrowDown' ? (handle.place.world ? -unitY : unitY) : 0;
      dragTo(Number(grab.dataset.drag), handle.place.at(env, wx + dx, wy + dy));
      wake();
    };

    /*
     * Ein Finger auf einem Ding, einem Griff (oder, hineingezoomt, auf dem Grund
     * der Kamera): die Seite darf nicht rollen. `touch-action` gilt in Chrome
     * nicht für die Teile eines SVG — darum hier, beim ersten Berühren.
     */
    const onTouchStart = (event: TouchEvent) => {
      /* an object of the new workbench scrolls and zooms by itself: the page never moves under it */
      if (objMode) { if (event.cancelable) event.preventDefault(); return; }
      if ((locked && !roaming) || !event.cancelable) return;
      /* 2026-12-23 — a roaming scene only looked at: the page scrolls under one finger unless the scene is zoomed in */
      if (locked) { if (event.touches.length > 1 || zoomed()) event.preventDefault(); return; }
      if (closest(event.target, '[data-station]') !== null && !zoomed() && event.touches.length === 1) return;
      const hold = closest(event.target, '[data-thing], [data-drag], [data-slot], [data-field], [data-station]') !== null || heldRef.current !== null
        || (views && scene !== null && (event.touches.length > 1 || zoomed() || (connecting && modeRef.current === 'connect')))
        || (closest(event.target, '[data-cam]') !== null && (event.touches.length > 1 || built.cameras.some((c) => c.at.z > 1.001)));
      if (hold) event.preventDefault();
    };

    /** Mit der Tastatur zu einem Ding: es ist gewählt. */
    const onFocus = (event: FocusEvent) => {
      if (objMode) return;
      const thing = closest(event.target, '[data-thing]');
      if (thing === null || world === null || locked || world.selected === thing.dataset.thing) return;
      shop?.select(thing.dataset.thing ?? null);
      changedWorld();
    };

    const host = box.current;
    if (!still) {
      root.addEventListener('pointerdown', onDown);
      root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerup', onUp);
      root.addEventListener('pointercancel', onUp);
      root.addEventListener('click', onClick);
      root.addEventListener('wheel', onWheel, { passive: false });
      root.addEventListener('focusin', onFocus);
      root.addEventListener('touchstart', onTouchStart, { passive: false });
      host?.addEventListener('keydown', onKey);
    }

    /* In einer Präsentation: die Stelle in der Szene als `step`. */
    const offClock = clock === null ? () => undefined : clock.subscribe(() => {
      if (program.set('step', clock.step())) { program.settle(); paint(); wake(); }
      /* 2026-12-18 — a scene's steps follow the presentation (the camera fluid between two steps) */
      if (scene !== null && sceneSteps.length > 0) {
        const pos = drawing.at + clock.step();
        applyScene(pos, false);
        paint();
        const i = Math.max(0, Math.min(sceneSteps.length - 1, Math.round(pos)));
        if (i !== sceneStepNow.current) setSceneStep(i);
      }
    });

    /* 2026-12-18 — a card dragged from the panel onto a slot of the drawing */
    const panelEl = panel.current;
    let cardDrag: { readonly held: string; readonly pointer: number; readonly x0: number; readonly y0: number; readonly words: string; ghost: HTMLElement | null } | null = null;
    /* What is dragged out of the box follows the finger as a small card — only what lies in THIS panel (the question card around it
       also carries "data-card"), and it never stays behind: a lost release (a list that opened, another window) ends the drag. */
    const endCardDrag = () => {
      cardDrag?.ghost?.remove();
      cardDrag = null;
      markPlace(null);
    };
    const onCardDown = (event: PointerEvent) => {
      endCardDrag();
      const b = closest(event.target, '[data-card], [data-held]');
      if (b === null || locked || event.button > 0 || !(panelEl?.contains(b) === true || boxHost.current?.contains(b) === true)) return;
      const card = b.getAttribute('data-card');
      cardDrag = { held: card === null ? b.getAttribute('data-held') ?? '' : `card:${card}`, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, words: b.textContent ?? '', ghost: null };
    };
    /* The place under it lights up. */
    const onCardMove = (event: PointerEvent) => {
      const d = cardDrag;
      if (d === null || d.pointer !== event.pointerId) return;
      if (event.pointerType === 'mouse' && event.buttons === 0) { endCardDrag(); return; }
      if (d.ghost === null) {
        if (Math.hypot(event.clientX - d.x0, event.clientY - d.y0) < 6) return;
        d.ghost = document.createElement('div');
        d.ghost.className = 'sc-ghost';
        d.ghost.textContent = d.words;
        document.body.appendChild(d.ghost);
      }
      d.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      const h = heldOf(d.held);
      const at = h === null || h.what === 'card' || world === null ? null : worldAt(event.clientX, event.clientY);
      if (at !== null && world !== null) markPlace(placeAt(world, at[0], at[1], kindOfHeld(h), h?.what === 'tray' ? world.get(h.id) ?? null : null));
    };
    const onCardUp = (event: PointerEvent) => {
      const d = cardDrag;
      if (d === null || d.pointer !== event.pointerId) return;
      cardDrag = null;
      const dragged = d.ghost !== null;
      d.ghost?.remove();
      markPlace(null);
      const h = heldOf(d.held);
      if (!dragged || h === null || event.type !== 'pointerup') return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (h.what !== 'card') {
        const r = root.getBoundingClientRect();
        const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
        if (inside && layHeld(d.held, worldAt(event.clientX, event.clientY), null)) setHeld(null);
        return;
      }
      const slot = hit !== null && root.contains(hit) ? hit.closest('[data-slot]') : null;
      if (slot === null) return;
      placeCard(program, h.id, slot.getAttribute('data-slot') ?? '');
      setHeld(null);
      program.touchedByUser();
      program.settle();
      paint();
      wake();
    };
    if (scene !== null && (scene.spec.cards.length > 0 || scene.spec.parts.length > 0 || world!.spec.things.some((t) => t.scene?.tray === true)) && !still) {
      panelEl?.addEventListener('pointerdown', onCardDown);
      window.addEventListener('pointermove', onCardMove);
      window.addEventListener('pointerup', onCardUp);
      window.addEventListener('pointercancel', onCardUp);
      window.addEventListener('blur', endCardDrag);
    }
    window.addEventListener('resize', placeCross);
    if (clock !== null) program.set('step', clock.step());

    engine.current = {
      wake,
      aim,
      ways: () => { wayList = pickWays(); drawWays(); },
      visible: (on) => {
        visible = on;
        if (on) {
          if (ticking && program.sim?.auto === true && program.status === 'ready') program.act('run');
          /* Cogita zeigt nach der Antwort, was geschah: loslassen (auch ein Bild zum Vermuten). */
          if (start && (program.held || program.status === 'ready')) program.release();
          last = 0;
          wake();
        }
      },
      input,
      press,
      act,
      refresh: () => { sync.world(null); sync.marks(); placeCross(); },
      sceneStep: (pos, fly) => { applyScene(pos, fly); paint(); },
      setKind: (kind) => { if (scene !== null && scene.drawKinds().includes(kind)) { scene.drawKind = kind; for (const hear of listeners.current) hear(); } },
      dropCard: (slot) => slotTap(slot),
      tool,
      cardDown: onCardDown,
      fit: fitScene,
      ports: showPorts,
      objSync,
      objZoom,
      objChanged,
      predict: predictAct,
      newTask: () => {
        if (!program.newTask()) return;
        camera('fit');
        paint();
        wake();
      }
    };
    if (start && (program.held || (program.status === 'ready' && program.sim !== null))) program.release();
    /* 2026-12-21 — the learner's own bench: this scene starts from it, once */
    if (startedFor.current !== program && startRef.current != null && world !== null && shop !== null && !locked && !still) {
      startedFor.current = program;
      shop.load(startRef.current);
      program.settle();
      paint();
      syncShape();
    }
    viewChanged();
    wake();

    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      window.clearTimeout(wordsLater);
      window.clearTimeout(overLater);
      offReveal?.();
      offChange?.();
      if (rects !== null && rects.current === rectOf) rects.current = null;
      overG?.remove();
      waysLine?.remove();
      waysTop?.remove();
      camMemory.current = { program, cams: built.cameras.map((c) => ({ shown: c.shown, at: { ...c.at } })) };
      objHeld.current = false;
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('click', onClick);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('focusin', onFocus);
      root.removeEventListener('touchstart', onTouchStart);
      host?.removeEventListener('keydown', onKey);
      offClock();
      if (flight !== 0) cancelAnimationFrame(flight);
      panelEl?.removeEventListener('pointerdown', onCardDown);
      window.removeEventListener('pointermove', onCardMove);
      window.removeEventListener('pointerup', onCardUp);
      window.removeEventListener('pointercancel', onCardUp);
      window.removeEventListener('blur', endCardDrag);
      window.removeEventListener('resize', placeCross);
      cardDrag?.ghost?.remove();
      for (const off of offs) off();
      watchStage?.disconnect();
      minimap?.remove();
      loupe?.remove();
      engine.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, program, still, reduced, clock, locked, start, onProgram, identity, marksKey, graded, checkOutside, benched, bench?.steps, objectMode, roam, play]);
  useEffect(() => { engine.current?.ways(); }, [waysKey, waysAsked]);

  /* 2026-12-21 — the mode decides whether the ports answer; a hidden tab stops the loop (and the simulation with it) */
  useEffect(() => { engine.current?.ports(); }, [mode, bench?.layout]);
  useEffect(() => {
    const look = () => engine.current?.visible(document.visibilityState !== 'hidden' && phase !== 'away');
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [phase]);

  /* 2026-12-18 — another step of a scene (own navigation): show it, the camera flies */
  useEffect(() => { if (clock === null || (program.world?.scene?.spec.steps.length ?? 0) === 0) engine.current?.sceneStep(stepShown, true); }, [stepShown, clock, program]);
  /* 2026-12-23 — another way played: from its first station (unless the host says where) */
  const playSeen = useRef(play);
  useEffect(() => {
    if (playSeen.current === play) return;
    playSeen.current = play;
    if (step === null) setSceneStep(play === null ? drawing.at : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  /* 2026-12-23 — the host's words per thing as classes (`is-tone-hi`, `is-tone-dim` …) — the drawing is not rebuilt for them */
  const tonesKey = tones === null ? '' : JSON.stringify(tones);
  useLayoutEffect(() => {
    const root = svg.current;
    if (root === null) return;
    const want: Readonly<Record<string, string>> = tonesKey === '' ? {} : JSON.parse(tonesKey) as Record<string, string>;
    root.querySelectorAll<SVGElement>('[data-thing]').forEach((g) => {
      const words = (want[g.dataset.thing ?? ''] ?? '').split(/\s+/).filter((w) => /^[a-z][a-z0-9-]{0,23}$/.test(w));
      for (const c of [...g.classList]) if (c.startsWith('is-tone-') && !words.includes(c.slice(8))) g.classList.remove(c);
      for (const w of words) g.classList.add(`is-tone-${w}`);
    });
  }, [tonesKey, built]);

  /* Ein anderes Ding gewählt: die Werkstatt ist neu gebaut — ihre Werte schreiben. */
  useLayoutEffect(() => { engine.current?.refresh(); }, [selected]);

  useEffect(() => { engine.current?.visible(phase !== 'away'); }, [phase, built]);

  useEffect(() => { onProblems?.(program.problems); }, [program, built, onProblems]);

  /* -- 2026-12-21 (A1, A3) — the workbench ------------------------------------------------------------------------------ */
  /* the bench hears of this scene (its goal list and its notebook read the same program) */
  const report = bench?.report;
  useEffect(() => {
    if (report === undefined || !benched) return undefined;
    report({ program, listeners, box: hasBox, build: (text?.world.kit.structures.length ?? 0) > 0 });
    return () => report(null);
  }, [report, benched, program, hasBox, text]);
  /* 2026-12-21 — a text lab: what the learner does is heard at once (the goal list, the notebook) and kept on the bench */
  useEffect(() => {
    if (text === null) return undefined;
    return text.subscribe(() => {
      program.settle();
      engine.current?.wake();
      for (const hear of listeners.current) hear();
      if (locked || still) return;
      const shot = program.worldSnapshot();
      if (shot !== null) worldSaid.current?.(shot);
    });
  }, [text, program, locked, still]);
  const resetText = () => {
    const own = startRef.current?.text;
    if (own === undefined) text?.reset(); else text?.load(readTextState(own));
  };
  /* the box of parts stands on the bench: what is dragged out of it goes into the scene as from the panel */
  const benchLeft = benched ? bench.left : null;
  useEffect(() => {
    if (benchLeft === null) return undefined;
    const down = (event: PointerEvent) => engine.current?.cardDown(event);
    benchLeft.addEventListener('pointerdown', down);
    return () => benchLeft.removeEventListener('pointerdown', down);
  }, [benchLeft]);
  /* the learner's own graphs come back (per learner and question on this device — never in the content) */
  useEffect(() => {
    const scene = program.world?.scene ?? null;
    if (scene === null || memory === '') return;
    let added = false;
    for (const m of readMine(memory)) {
      if (program.world?.get(m.thing) !== undefined && !scene.hasMine(m.thing, m.key) && scene.addMine({ thing: m.thing, key: m.key, label: m.label }, m.unit)) added = true;
    }
    if (added) force();
  }, [program, memory]);
  const onTrace = () => {
    const scene = program.world?.scene ?? null;
    if (scene !== null) writeMine(memory, scene.mine.flatMap((s) => s.traces.map((tr) => ({ thing: tr.thing, key: tr.key, label: tr.label, unit: s.unit }))));
    force();
  };
  /* the port shown belongs to the chosen part (or nothing is chosen); on a phone the sheet opens for the chosen part */
  useEffect(() => { setPort((p) => (p === null || selected === null || p.split('.')[0] === selected ? p : null)); }, [selected]);
  const chose = bench?.chose;
  useEffect(() => { if (benched && selected !== null) chose?.(); }, [selected, benched, chose]);

  /* -- 2026-12-22 (WB-SCENE) — an object of the new workbench: its props come in, its zoom levels, its measurements --------------- */
  const objHand = object?.hand ?? null;
  const objViewProp = object?.view ?? null;
  const objSelected = object?.selected ?? null;
  /* 2026-12-24 (SCREEN §3) — the corners the bench's circles cover: the scene is fitted anew when they change */
  const objCorners = object?.corners === undefined ? '' : [object.corners.tl, object.corners.tr, object.corners.bl, object.corners.br].map((k) => `${Math.round(k.w)}x${Math.round(k.h)}`).join(' ');
  useLayoutEffect(() => { if (objectMode) engine.current?.objSync(); }, [objectMode, built, objHand, objViewProp, objSelected, objCorners]);
  const objZoomLevel = object?.view.zoom ?? 0;
  const zoomSeen = useRef<number | null>(null);
  useEffect(() => {
    if (!objectMode) return;
    /* the first picture shows everything (or where the learner left it); a level chosen later flies there */
    if (zoomSeen.current !== null || objZoomLevel !== 0) engine.current?.objZoom(objZoomLevel);
    zoomSeen.current = objZoomLevel;
  }, [objectMode, objZoomLevel]);
  const objLayers = (object?.view.layers ?? []).join(' ');
  useEffect(() => {
    const scene = program.world?.scene ?? null;
    if (!objectMode || scene === null) return;
    /* a measurement switched on (`<part>.<key>`) is a line on the scene's own scopes; switched off, it goes */
    const want = new Set(objLayers === '' ? [] : objLayers.split(' ').filter((l) => l.includes('.')));
    let changed = false;
    for (const s of [...scene.mine]) for (const tr of [...s.traces]) if (!want.has(`${tr.thing}.${tr.key}`)) { scene.dropMine(tr.thing, tr.key); changed = true; }
    for (const layer of want) {
      const dot = layer.indexOf('.');
      const t = program.world?.get(layer.slice(0, dot));
      const m = t === undefined ? undefined : measurablesOf(scene, t).find((x) => x.key === layer.slice(dot + 1));
      if (t === undefined || m === undefined || scene.hasMine(t.id, m.key)) continue;
      if (scene.addMine({ thing: t.id, key: m.key, label: tIn(lang, 'scene.object.of', { part: program.world?.title(t) ?? t.id, what: m.label }) }, m.unit)) changed = true;
    }
    if (changed) force();
  }, [lang, objectMode, objLayers, program, worldVersion]);

  const sized = (drawing.max === null ? undefined : { '--an-max': `${drawing.max}rem` }) as CSSProperties | undefined;
  /* Der Knopf zum Vermuten: in der Werkstatt einer Welt bei den Werkzeugen, sonst vor der Bedienung — nicht, wenn draussen geprüft wird. */
  const predictHere = program.predict !== null && !checkOutside && !locked;
  /* „Nowe zadanie" — nicht, wenn draussen geprüft wird (Cogita hält den Zufall eines Versuchs fest) oder nur angesehen. */
  const newTask = program.redraws() && !checkOutside && !locked;
  const sayView = <p ref={say} className="lv-say" role="status" aria-live="polite" hidden />;
  const controlsView = (program.controls.length > 0 || (program.world === null && (predictHere || newTask))) && (
    <div className="lv-controls">
      {predictHere && program.world === null && (
        <button type="button" className={`wk-btn lv-control lv-predict${program.held ? '' : ' wk-btn-line'}`} data-w="predict" onClick={() => engine.current?.predict()}>
          {predictLabel(program)}
        </button>
      )}
      {newTask && program.world === null && (
        <button type="button" className="wk-btn wk-btn-line lv-control lv-new" data-w="task" onClick={() => engine.current?.newTask()}>{program.task?.again}</button>
      )}
      {program.controls.map((c, i) => (
        <ControlView key={i} c={c} i={i} program={program} locked={locked}
          onSet={(name, value) => engine.current?.input(name, value)} onPress={(n) => engine.current?.press(n)} />
      ))}
    </div>
  );
  const inspector = isScene && !still && text === null ? (
    <SceneInspector program={program} version={worldVersion} listeners={listeners} selected={selected} port={port} readOnly={locked || inspectOnly} met={met}
      onAct={(a) => engine.current?.act(a)} onTool={(a) => engine.current?.tool(a)} onTrace={onTrace} onCard={setCardKind} />
  ) : null;
  /* 2026-12-21 — the thumb bar of the bench; on a phone the scene's own panel goes into the sheet („Steps") */
  /* taken with the keyboard: the keyboard goes on in the scene */
  const takeUp = (h: Held, byKey = false) => { setHeld(h); if (byKey && h !== null) engine.current?.aim(h); };
  const heldPart = heldOf(held);
  const holding = heldPart?.what === 'part' ? program.world?.scene?.spec.parts[Number(heldPart.id)] : undefined;
  const holdingName = holding === undefined ? null : program.world?.kinds.get(holding.kind)?.spec.label ?? holding.kind;
  const thumb = benched && text === null ? (
    <ThumbBar program={program} listeners={listeners} locked={locked || inspectOnly} mode={mode} onMode={setMode}
      connects={(program.world?.scene?.drawKinds().length ?? 0) > 0} holding={holdingName} onLetGo={() => setHeld(null)}
      onUndo={() => engine.current?.act({ type: 'undo' })} onRedo={() => engine.current?.act({ type: 'redo' })} onReset={() => engine.current?.act({ type: 'reset' })}
      onTool={(a) => engine.current?.tool(a)} onFit={() => engine.current?.fit()} check={bench.check} compact={bench.phone} />
  ) : null;
  const panelHost = benched ? bench.steps : null;
  /* 2026-12-23 — a way played: its stations are the steps of the panel; a step asked for goes to the host (and is shown unless the host sets it) */
  const playedWay = play === null ? null : program.world?.scene?.spec.ways?.find((w) => w.id === play) ?? null;
  const shownSteps = playedWay === null ? undefined : wayStepsOf(playedWay);
  const stepCount = shownSteps?.length ?? program.world?.scene?.spec.steps.length ?? 1;
  const stepTo = (i: number) => {
    const n = Math.max(0, Math.min(stepCount - 1, i));
    onStep?.(n);
    if (step === null) setSceneStep(n);
  };
  const showPanel = !still && !bare && (program.controls.length > 0 || program.world !== null || program.predict !== null || program.hasGoal()
    || drawing.live?.rules.some((r) => r.say !== '') === true || drawing.live?.sim?.events.some((e) => e.say !== '') === true);

  const panelView = (
    <div ref={panel} className="lv-panel" data-pz-hold="">
      {benched && bench.phone && text === null && (
        <ThumbExtras program={program} listeners={listeners} locked={locked || inspectOnly} onReset={() => engine.current?.act({ type: 'reset' })} onTool={(a) => engine.current?.tool(a)} />
      )}
      {/* Eine Welt: was gegeben ist, was man ändert, die Werkzeuge — gleich unter dem Bild; dann die Meldung und die Bedienung („Dalej” gleich nach „Brawo!”). */}
      {program.world?.scene != null && (
        <SceneTools program={program} version={worldVersion} locked={locked} held={held} onHeld={takeUp} benched={benched} onCard={setCardKind}
          values={partValues} onValue={(i, v) => setPartValues((was) => ({ ...was, [i]: v }))} onTool={(a) => engine.current?.tool(a)} listeners={listeners} />
      )}
      {!benched && inspector}
      {program.world !== null ? (
        <WorldMain program={program} selected={selected} version={worldVersion} locked={locked} cameras={built.cameras.length > 0}
          predict={predictHere} onAct={(a) => engine.current?.act(a)}>
          {sayView}
          {controlsView}
        </WorldMain>
      ) : (
        <>
          {controlsView}
          {sayView}
        </>
      )}
      {program.world?.scene != null && (
        <ScenePanel program={program} drawing={drawing} version={worldVersion} selected={selected} locked={locked}
          step={stepShown} steps={shownSteps} ownNav={clock === null} onStep={stepTo}
          card={heldOf(held)?.what === 'card' ? heldOf(held)!.id : null} onCard={(id) => setHeld(id === null ? null : `card:${id}`)} onKind={(k) => engine.current?.setKind(k)} listeners={listeners}
          side={(d, key) => <LiveDrawing key={key} drawing={d} identity={`${identity}#${key}`} still className="sc-side" />} />
      )}
      {program.world !== null && <WorldMore program={program} version={worldVersion} locked={locked} onAct={(a) => engine.current?.act(a)} />}
    </div>
  );

  /*
   * 2026-12-22 (WB-SCENE) — an object of the new workbench: the canvas only. 2026-12-24 (SCREEN §9): no measuring panel and no note over
   * it any more — its readouts and graphs are `measures()` / `MeasureView` of the object (the bench shows them in its line and its box),
   * what the scene says is its `notice()` (the bench's message line).
   */
  if (objectMode && object !== null) {
    return (
      <div ref={box} className={`lv is-benched is-object${className === undefined ? '' : ` ${className}`}`} data-so-object={object.host.id}>
        <div ref={inner} className="lv-in">
          <svg ref={svg} className="lv-stage" viewBox={`${round(built.box.x)} ${round(built.box.y)} ${round(built.box.w)} ${round(built.box.h)}`} role={drawing.alt === '' ? 'group' : 'img'}
            aria-label={drawing.alt === '' ? undefined : drawing.alt} tabIndex={0}>
            {built.defs.length > 0 && <defs>{built.defs}</defs>}
            <g id={`${prefix}-all`}>{built.nodes}</g>
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div ref={box} className={`lv${program.panel === 'side' ? ' is-side' : ''}${benched ? ` is-benched is-mode-${mode}` : ''}${text === null ? '' : ' is-text'}${className === undefined ? '' : ` ${className}`}`} style={sized}>
      {/* 2026-12-21 — on a workbench the thumb bar: above the scene on a wide screen, under it (under the thumb) on a phone */}
      {thumb !== null && bench?.layout === 'wide' && thumb}
      <div ref={inner} className="lv-in">
        {text !== null && (
          <TextLab run={text} locked={locked || still || inspectOnly} ghost={ghost?.text ?? null} onReset={resetText} />
        )}
        <svg ref={svg} className="lv-stage" preserveAspectRatio={benched && bench.layout === 'phone' ? 'xMidYMin meet' : undefined} viewBox={`${round(built.box.x)} ${round(built.box.y)} ${round(built.box.w)} ${round(built.box.h)}`} role={drawing.alt === '' ? 'group' : 'img'}
          aria-label={drawing.alt === '' ? undefined : drawing.alt}>
          {built.defs.length > 0 && <defs>{built.defs}</defs>}
          {benched ? <g id={`${prefix}-all`}>{built.nodes}</g> : built.nodes}
        </svg>
        {/* connecting with a finger: no × there — it would lie over the terminals and take the next tap (undo and „Remove" in the inspector stay) */}
        {removable && !(bench?.phone === true && mode === 'connect') && (
          <button ref={cross} type="button" className="sc-x" hidden aria-label={t('scene.tools.remove')}
            onPointerDown={(e) => e.stopPropagation()} onClick={() => engine.current?.act({ type: 'remove', id: selected! })}>×</button>
        )}
        {writing !== null && !locked && program.world?.scene != null && (
          <SceneField key={`${writing.id}.${writing.name}`} program={program} at={writing} svg={svg} onNext={setWriting}
            onWrite={(said) => engine.current?.tool({ type: 'write', id: writing.id, name: writing.name, said })} />
        )}
        {showPanel && panelHost === null && panelView}
      </div>
      {thumb !== null && bench !== null && bench.thumb !== null && createPortal(thumb, bench.thumb)}
      {showPanel && panelHost !== null && createPortal(panelView, panelHost)}
      {benched && bench.left !== null && hasBox && text === null && createPortal(
        <SceneBox program={program} version={worldVersion} held={held} onHeld={takeUp} values={partValues} onValue={(i, v) => setPartValues((was) => ({ ...was, [i]: v }))} onCard={setCardKind} />,
        bench.left
      )}
      {benched && bench.inspect !== null && createPortal(inspector, bench.inspect)}
      {cardKind !== null && program.world?.scene != null && <PartCard scene={program.world.scene} kind={cardKind} onClose={() => setCardKind(null)} />}
    </div>
  );
}

export default LiveDrawing;
