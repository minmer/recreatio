/**
 * DIE BÜHNE EINER PRÄSENTATION (0085) — Szenen, Bausteine darauf, eine Kamera.
 *
 * <b>React baut, der Antrieb malt.</b> Was auf der Bühne steht, entsteht
 * einmal (und neu, wenn sich die Präsentation ändert); was sich bewegt —
 * Deckkraft, Lage, Grösse, die Kamera —, schreibt `paint(s)` bei jedem Bild
 * unmittelbar in die Elemente, wie die Startseite des Altbestands es mit ihren
 * Variablen tat. Sechzig Mal in der Sekunde neu zu zeichnen hiesse, jeden
 * Kalender und jedes Formular darauf sechzigmal neu zu bauen.
 *
 * <b>Drei Orte, dieselbe Bühne:</b> die Seite (`page` — unter der Kopfleiste,
 * das Rad gehört ihr), ein Kasten (`box` — die Vorschau und die Leinwand des
 * Editors, auf Wunsch stehend an einer Stelle) und der ganze Bildschirm
 * (`present` — ein Vortrag: Pfeile, Klick, Fernbedienung).
 *
 * <b>Welche Szenen, in welcher Folge</b> (0089): die des WEGES, den dieser
 * Zuschauer geht (`showPaths.ts`) — ohne Knöpfe die Liste, mit Knöpfen das,
 * wofür er sich entschieden hat. Der Editor (wer Bausteine wählt) sieht die Liste.
 *
 * <b>Wo ein Baustein steht</b>: in seiner Szene (ein Platz) — dann kommt und
 * geht er mit ihr, wandert mit ihrer Betonung und fliegt mit ihrer Kamera; oder
 * über den Szenen (er wandert) — dann zwischen der Szene, auf der er zuerst
 * steht, und der nächsten, damit ein Kreis über den Vierteln und unter dem
 * Text des letzten Bildes liegen kann.
 *
 * <b>2026-10-19 — Klatki, Ausschnitt, Maske, Klang</b> (Hortus Dei): ein Platz
 * mit Klatki steht, wo der Fortschritt seiner Szene ihn hinstellt (`placeAt`);
 * sein Ausschnitt geht als `--pz-crop` an das Bild darin, seine Maske als
 * `clip-path` an den Baustein. Ein Baustein, der zwischen nicht benachbarten
 * Szenen geht und wiederkommt (`between: "leave"`), steht in der Ebene der
 * Szene, auf der er gerade ist. Der Klang der Umgebung spielt erst nach einem
 * Klick auf seinen Knopf — leiser oder lauter, wie die Szenen es sagen.
 */

import {
  Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type MutableRefObject, type ReactNode
} from 'react';

import { useT } from '../../core/i18n';
import {
  ASPECT, FONT_FACES, insideX, keepInside, ORIGIN_AT, placeFor, resolveColor, travels,
  type Place, type Piece, type Scene, type Show
} from './presentation';
import {
  activeScene, arriveProgress, arriveStyle, betweenOf, clamp01, depthFade, emphasisOf, EMPHASIS, enteredOf, flightCurve,
  growAt, journeyAt, maskCss, panAt, placeAt, progressOf, sceneState, scatterWords, stillAt, walkOf, yieldOf, zonesOf, type Stepped, type Zone
} from './presentationMotion';
import { branch, goOf, nextOf, resolveTarget, routeOf, routeTo, type Target } from './showPaths';
import { ShowArrival, ShowClock, ShowDark, ShowPieceKey, type ShowClockValue, type StoryRun } from './showContext';
import { isOutcomeKey, outcomeTarget, storyChain, throughGates, type Gate } from './story';
import { LayerArt, layerBackground } from './deckLayers';
import { MotionBox, SlidePhase, type Phase } from '../motion/MotionBox';
import { backdropAt, dimBlurFilter } from '../slides/slideMotion';
import { plainClick, usePrefersDark, usePrefersReducedMotion } from '../slides/SlideDeck';
import { addressWithSlide, anchorOf, sceneInAddress, slideInAddress } from '../slides/slides';
import { imageUrl, resolveTheme, type Layer, type Theme } from '../slides/slideLook';
import { usePresentationDrive, type DriveControl } from './usePresentationDrive';
import { boxFor, cameraZ, depthRefOf, focusFor, gateClip, gateInBox, gateOf, gateOnStage, growAtIn, moveOf, planeAt, travelOf, type Ease, type Plane } from './space';

export interface ShowPiece {
  readonly key: string;
  readonly kind: string;
  readonly label: string;
  readonly piece: Piece;
  readonly content: ReactNode;
}

type ShowMode = 'page' | 'box' | 'present';

/** Ein Baustein, wie die Bühne ihn hält: wo er hingehört und wo er steht. */
interface Placed {
  readonly key: string;
  readonly kind: string;
  readonly label: string;
  readonly piece: Piece;
  readonly content: ReactNode;
  /** Wandert er — oder gehört er einer Szene? */
  readonly travel: boolean;
  /** Seine Szene, wenn er einer gehört; bei einem wandernden die erste mit Platz. */
  readonly home: number;
  /** Je Szene (Index) sein Platz — für das Bild, das gerade gilt (hoch oder breit). */
  readonly places: ReadonlyMap<number, Place>;
  /** Bleibt er hochkant ganz auf der Bühne (ein Text; Bild und Form dürfen über den Rand)? */
  readonly inside: boolean;
  /** Steht er in der Tiefe seiner Szene (z ≠ 0)? */
  readonly deep: boolean;
}

/** Die Schriften eines Paares holen — einmal je Paar, wie eine Seite es auch tut. */
function useFonts(pair: keyof typeof FONT_FACES): void {
  useEffect(() => {
    const load = FONT_FACES[pair].load;
    if (load === null) return;
    const id = `pz-font-${pair}`;
    if (document.getElementById(id) !== null) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${load}&display=swap`;
    document.head.appendChild(link);
  }, [pair]);
}

/** 2026-10-19 — die Farben einer Szene, die ein Wandernder in ihrer Ebene trägt (`sceneVars`). */
const PLANE_VARS = ['--pz-accent', '--pz-ink', '--pz-muted', '--pz-scene-ground', '--pz-paper'] as const;

/** Wie hoch eine Szene steht, die über der nächsten fortgeht (Flug, Zoom, Aufdecken): über deren Grund (+10) UND Inhalt (+15). */
const ABOVE = 16;

/**
 * 2026-10-18 — wie hoch ein Baustein höchstens sein darf (in % der Bühne):
 * vom Anker bis zum Rand — unten mit etwas Luft für Zähler und Hinweis. Ein
 * Anker in der Mitte wächst nach beiden Seiten.
 */
function roomOf(y: number, pinY: number): number {
  const below = 100 - y - 7;
  const above = y - 3;
  const room = pinY <= 0 ? below : pinY >= 1 ? above : 2 * Math.min(below, above);
  return Math.max(20, Math.round(room * 10) / 10);
}

export function PresentationView({
  show, pieces, theme, title = null, mode, frozen = null, startAt = null, startRoute = null, boxAspect = null, virtual = null, extra, control, selected = null,
  onPick, onStage, onActive, onPresent, onExit, story = null
}: {
  show: Show;
  pieces: readonly ShowPiece[];
  /** `null` — automatisch: die Farben des Arbeitsplatzes, hell oder dunkel wie das Gerät. */
  theme: Theme | null;
  title?: string | null;
  mode: ShowMode;
  /** Der Editor: an dieser Stelle stehen bleiben (keine Eingabe). */
  frozen?: number | null;
  /** Hier anfangen (ein Vortrag dort, wo die Seite gerade stand). */
  startAt?: number | null;
  /** 0089 — auf diesem Weg (die Kennungen seiner Szenen) — ein Vortrag geht den Weg weiter, den die Seite ging. */
  startRoute?: readonly string[] | null;
  /** Im Kasten: dieses Seitenverhältnis (breit/hoch auf der Leinwand des Editors). */
  boxAspect?: number | null;
  /**
   * Der Editor: die Bühne in der Grösse eines echten Schirms (1440 × 810, ein
   * Telefon 390 × 760) aufbauen und verkleinert zeigen — sonst sähe die
   * Leinwand aus wie ein kleines Fenster, in dem Blasen über den Rand ragen,
   * die auf einem echten Schirm Platz haben.
   */
  virtual?: { readonly w: number; readonly h: number } | null;
  /** Für wen, und die Links — oben links, wenn es etwas zu sagen gibt. */
  extra?: ReactNode;
  control?: MutableRefObject<DriveControl | null>;
  selected?: string | null;
  onPick?: (key: string) => void;
  onStage?: (stage: HTMLDivElement | null) => void;
  onActive?: (index: number) => void;
  onPresent?: () => void;
  onExit?: () => void;
  /**
   * 2026-10-21 — DER PRZEBIEG IM LAUF (`storyRun.tsx`): mit ihm geht der Weg
   * durch die Tore, Fragen führen weiter je nach Antwort, und wer
   * wiederkommt, steht dort, wo er aufgehört hat. Ohne: wie bisher.
   */
  story?: StoryRun | null;
}) {
  const t = useT();
  const deviceDark = usePrefersDark();
  const look = resolveTheme(theme, deviceDark);
  const dark = look.mode === 'dark';
  const reduced = usePrefersReducedMotion();
  const faces = FONT_FACES[show.fonts];
  useFonts(show.fonts);

  /*
   * 0089 — DER WEG. Wer Bausteine wählt (der Editor), sieht die Liste; jeder
   * andere die Szenen des Weges, den er geht — ohne Knöpfe ist das die Liste.
   */
  const branching = onPick === undefined;
  const byKey = useMemo(() => new Map(show.scenes.map((sc) => [sc.key, sc])), [show.scenes]);

  /*
   * 2026-10-21 — DER PRZEBIEG (`story.ts`): mit einem Lauf geht „dalej" durch
   * die Tore, mit dem, was der Lernende gerade weiss und hat. Die `set`-Tore
   * auf dem Weg zu einer Stelle gelten, wenn er dort ankommt (`viaRef`).
   */
  const storyOn = branching && show.story !== null && story !== null;
  /* Szenen mit einer Frage warten: der Weg dahinter steht erst nach der Antwort fest. */
  const waits = useMemo(() => new Set(pieces.filter((one) => one.kind === 'question').flatMap((one) => Object.keys(one.piece.places))), [pieces]);
  const storyRef = useRef(story);
  storyRef.current = story;
  const viaRef = useRef(new Map<string, readonly Gate[]>());
  /* Von welcher Stelle des Weges aus zuletzt ein Knopf oder eine Antwort weiterführte. */
  const chosenRef = useRef<number | null>(null);
  const appliedRef = useRef(new Set<string>());
  const chainOf = (from: string, taken: ReadonlySet<string>, offset: number): string[] => {
    const run = storyRef.current;
    if (show.story === null || run === null) return [];
    const stops = storyChain(show, show.story, from, run.facts(), taken, waits);
    stops.forEach((stop, i) => { viaRef.current.set(`${offset + i}|${stop.key}`, stop.via); });
    return stops.map((stop) => stop.key);
  };
  /** Der Weg von vorn — mit einem Przebieg durch die Tore; wer schon hier war, auf dem Weg zu seiner letzten Szene. */
  const freshRoute = (): readonly string[] => {
    if (!storyOn || show.scenes.length === 0) return routeOf(show);
    /* 2026-11-03 (Prompt 5) — eine Szene in der Adresse (`?scena=`, der Przegląd) gilt vor der letzten Stelle. */
    const asked = sceneInAddress(window.location.hash);
    const last = asked !== null && byKey.has(asked) ? asked : story.last();
    if (last !== null && byKey.has(last) && last !== show.scenes[0].key) {
      const way = routeTo(show, pieces.map((one) => one.piece), last);
      const upTo = way.indexOf(last);
      if (upTo > 0) return [...way.slice(0, upTo), ...chainOf(last, new Set(way.slice(0, upTo)), upTo)];
    }
    return chainOf(show.scenes[0].key, new Set(), 0);
  };
  const [route, setRoute] = useState<readonly string[]>(() => (startRoute !== null && startRoute.length > 0 ? startRoute : freshRoute()));
  const routeOk = route.length > 0 ? route.every((k) => byKey.has(k)) : show.scenes.length === 0;
  /* Ist eine Szene des Weges fort (der Editor hat sie gelöscht), beginnt der Weg neu. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!routeOk) setRoute(freshRoute()); }, [routeOk, show]);
  const scenes: readonly Scene[] = useMemo(
    () => (!branching ? show.scenes : (routeOk ? route : routeOf(show)).map((k) => byKey.get(k)!)),
    [branching, show, route, routeOk, byKey]);
  const routeRef = useRef<readonly string[]>([]);
  routeRef.current = scenes.map((sc) => sc.key);

  const zones: Zone[] = useMemo(() => zonesOf(scenes.map((sc) => sc.steps)), [scenes]);
  const changes = useMemo(() => scenes.map((sc) => sc.change), [scenes]);
  const keeps = useMemo(() => scenes.map((sc) => sc.keep), [scenes]);
  /* 2026-11-28 — DIE RÄUME (`space.ts`): welche Szene ein Tor hat, wie weit die eine Kamera in jeder fährt. */
  const gates = useMemo(() => scenes.map((sc, i) => gateOf(sc.space) !== null && scenes[i + 1]?.change === 'travel' && scenes[i + 1]?.space != null), [scenes]);
  const roomTravel = useMemo(() => scenes.map((sc) => travelOf(sc.space)), [scenes]);
  /* 2026-11-29 — die Fahrt: Kurve der kommenden Szene, Bezugstiefe für das Auge, wer als Ganzes wächst. */
  const moves = useMemo(() => scenes.map((sc) => (sc.change === 'travel' ? moveOf(sc.space) : null)), [scenes]);
  const roomEase = useMemo(() => scenes.map((_, i): Ease => moves[i]?.ease ?? 'smooth'), [scenes, moves]);
  const roomRef = useMemo(() => scenes.map((sc, i) => depthRefOf(sc.space, roomTravel[i])), [scenes, roomTravel]);
  const grows = useMemo(() => scenes.map((sc, i) => sc.change === 'travel' && i > 0 && sc.space != null && !gates[i - 1]), [scenes, gates]);
  /* Anfang und Ende jeder Szene auf der Bahn, wie die Kamera sie nimmt — einmal je Weg, nicht in jedem Bild. */
  const zoneAt = useMemo(() => zones.map((z) => z.at), [zones]);
  const zoneTo = useMemo(() => zones.map((z) => z.to), [zones]);
  /* Das Seitenverhältnis jedes Bildes eines Raumes, sobald es geladen ist (die Öffnung eines deckenden Tores sitzt nach dem Ausschnitt). */
  const [aspects, setAspects] = useState<ReadonlyMap<string, number>>(() => new Map());
  const spaceEls = useRef<({ root: HTMLDivElement | null; far: HTMLDivElement | null; planes: (HTMLElement | null)[] } | undefined)[]>([]);

  /* -- Die Grösse der Bühne ------------------------------------------------------- */

  const root = useRef<HTMLDivElement | null>(null);
  const viewport = useRef<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const node = viewport.current;
    if (node === null) return undefined;
    const measure = () => setRoom((was) => {
      const w = node.clientWidth, h = node.clientHeight;
      return was.w === w && was.h === h ? was : { w, h };
    });
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(node);
    return () => watch?.disconnect();
  }, []);

  const aspect = ASPECT[show.format];
  const fixed = aspect !== null;
  const size = (() => {
    if (virtual !== null) return { w: virtual.w, h: virtual.h };
    if (room.w === 0 || room.h === 0) return { w: room.w, h: room.h };
    if (aspect === null) return room;
    const w = Math.min(room.w, room.h * aspect);
    return { w: Math.round(w), h: Math.round(w / aspect) };
  })();
  const tall = !fixed && size.h > size.w;
  /* Wie stark die Bühne verkleinert gezeigt wird (nur mit `virtual`). */
  const shrink = virtual === null || room.w === 0 || room.h === 0 ? 1 : Math.min(room.w / virtual.w, room.h / virtual.h);

  /*
   * 2026-11-28 — was ein Raum für jedes Bild gleich braucht: sein Tor, dessen Öffnung im Kasten,
   * den Fluchtpunkt und den Ausschnitt jeder Ebene — neu nur mit Bühne, Bildern oder hoch/breit.
   */
  const stageW = size.w, stageH = size.h;
  const spaceLooks = useMemo(() => scenes.map((sc) => {
    const space = sc.space;
    if (space === null || space === undefined) return null;
    const gate = gateOf(space);
    const gateBox = gate === null ? null : gateInBox(gate, boxFor(gate, tall), aspects.get(gate.image) ?? null, { w: stageW, h: stageH });
    return { gate, gateBox, focus: focusFor(space, tall, gateBox), crops: space.planes.map((plane) => boxFor(plane, tall).crop) };
  }), [scenes, tall, aspects, stageW, stageH]);

  /* -- Unter der Kopfleiste (auf der Seite) ------------------------------------------ */

  const [top, setTop] = useState(0);
  useEffect(() => {
    if (mode !== 'page') return undefined;
    const header = document.querySelector<HTMLElement>('[data-app-head]');
    const measure = () => setTop(header?.getBoundingClientRect().height ?? 0);
    measure();
    const watch = header !== null && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (header !== null) watch?.observe(header);
    document.body.classList.add('has-pz');
    return () => { watch?.disconnect(); document.body.classList.remove('has-pz'); };
  }, [mode]);

  /* Ein Vortrag nimmt den ganzen Bildschirm — und gibt ihn mit Esc zurück. */
  const exit = useRef(onExit);
  exit.current = onExit;
  useEffect(() => {
    if (mode !== 'present') return undefined;
    const node = root.current;
    node?.requestFullscreen?.().catch(() => undefined);
    const onChange = () => { if (document.fullscreenElement === null) exit.current?.(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') exit.current?.(); };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      if (document.fullscreenElement !== null) void document.exitFullscreen?.().catch(() => undefined);
    };
  }, [mode]);

  /* -- Wer wo steht ------------------------------------------------------------------ */

  const indexOf = useMemo(() => new Map(scenes.map((sc, i) => [sc.key, i])), [scenes]);

  /* Hochkant bleibt ein Text ganz auf der Bühne (`insideX`). */
  const narrowW = tall ? size.w : 0;
  const placed: Placed[] = useMemo(() => pieces.flatMap((one): Placed[] => {
    const places = new Map<number, Place>();
    const inside = narrowW > 0 && one.kind !== 'image' && one.kind !== 'shape';
    for (const [key, place] of Object.entries(one.piece.places)) {
      const at = indexOf.get(key);
      if (at === undefined) continue;
      const seen = placeFor(place, tall);
      places.set(at, inside ? keepInside(seen, one.piece.origin, narrowW) : seen);
    }
    if (places.size === 0) return [];
    const home = Math.min(...places.keys());
    const travel = travels(one.piece) || places.size > 1;
    return [{
      key: one.key, kind: one.kind, label: one.label, piece: one.piece, content: one.content,
      travel, home, places, inside, deep: !travel && (places.get(home)?.z ?? 0) !== 0
    }];
  }), [pieces, indexOf, tall, narrowW]);

  /* Die betonten Bausteine je Szene — für das Nachgehen, die Mitte und den Faden. */
  const stepped: Stepped[] = useMemo(() => placed.flatMap((one) => {
    if (one.travel) return [];
    const place = one.places.get(one.home)!;
    return place.step === null || !scenes[one.home]?.emphasis ? [] : [{ scene: one.home, step: place.step, x: place.x, y: place.y }];
  }), [placed, scenes]);

  const centres = useMemo(() => scenes.map((_, i) => {
    const own = stepped.filter((one) => one.scene === i);
    if (own.length === 0) return null;
    return { x: own.reduce((n, one) => n + one.x, 0) / own.length, y: own.reduce((n, one) => n + one.y, 0) / own.length, count: own.length };
  }), [scenes, stepped]);

  const words = useMemo(() => scenes.map((sc) => (sc.words === null ? [] : scatterWords(sc.words, sc.depth.perspective))), [scenes]);

  /** Der Fluchtpunkt einer Szene: dort, wo ihr tiefster Baustein steht (Altbestand: der Satz). */
  const focus = useMemo(() => scenes.map((_, i) => {
    let deepest: Place | null = null;
    for (const one of placed) {
      if (one.travel || one.home !== i || !one.deep) continue;
      const place = one.places.get(i)!;
      if (deepest === null || place.z < deepest.z) deepest = place;
    }
    return deepest === null ? { x: 50, y: 50 } : { x: deepest.x, y: deepest.y };
  }), [scenes, placed]);

  /* -- Malen ------------------------------------------------------------------------- */

  const sceneEls = useRef<(HTMLElement | null)[]>([]);
  /* 2026-10-19 — der Grund einer Szene (Farbe, Schichten) für sich, unter ihrem Inhalt: dazwischen kann ein Wandernder stehen. */
  const backEls = useRef<(HTMLDivElement | null)[]>([]);
  /* 2026-10-19 — welche Farben ein Wandernder gerade trägt (die seiner Ebene) — nur neu setzen, wenn sie sich ändern. */
  const planeOf = useRef(new WeakMap<HTMLElement, { readonly planes: readonly Record<string, string>[]; readonly level: number }>());
  const contentEls = useRef<(HTMLDivElement | null)[]>([]);
  const camEls = useRef<(HTMLDivElement | null)[]>([]);
  const hintEls = useRef<(HTMLParagraphElement | null)[]>([]);
  const wordEls = useRef<(HTMLSpanElement | null)[][]>([]);
  const pieceEls = useRef(new Map<string, HTMLDivElement | null>());
  /* 0108 — das gemeinsame Tuch: je Szene ihre eigenen Schichten, dahinter. */
  const shared = show.backdrop.length > 0;
  const backdropEls = useRef<(HTMLDivElement | null)[]>([]);
  /* Welche Szene im Tuch einen eigenen Grund hat (Schichten oder Farbe). */
  const ownGround = useMemo(() => scenes.map((sc) => sc.layers.length > 0 || sc.colors?.ground != null), [scenes]);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  /*
   * 2026-10-22 — WO DER ZUSCHAUER IST (`<stelle>|<szene>`) und wie oft er an
   * jeder Stelle ankam: eine Frage fragt dann neu, der Przebieg merkt sich die
   * Szene. `arrived` steigt mit jeder Ankunft, auch wenn die Stelle dieselbe
   * bleibt („dalej" mitten im Flug, das zurückführt; ein Knopf zur eigenen Szene).
   */
  const markRef = useRef('');
  const arrivals = useRef(new Map<string, number>());
  const [arrived, setArrived] = useState(0);
  const arrive = (mark: string) => {
    /* Die erste Stelle ist keine Wiederkehr: eine Frage dort steht schon frisch da. */
    if (markRef.current !== '') arrivals.current.set(mark, (arrivals.current.get(mark) ?? 0) + 1);
    markRef.current = mark;
    setArrived((n) => n + 1);
  };
  /* 0108 — welche Szenen gerade auf der Bühne zu sehen sind (im Wechsel zwei): ihre Bewegungen dürfen laufen, alle anderen stehen und fangen von vorn an. */
  const [seen, setSeen] = useState('0');
  const seenRef = useRef('0');

  /*
   * 2026-10-17 — DIE UHR DER SZENEN für die Bilder zum Anfassen: wo die Bahn
   * in ihrer Szene steht (`step`), Bescheid bei jedem Bild, in dem sie sich
   * bewegt — und ein Weg weiter, wenn ein Bild gelöst ist.
   */
  const sNow = useRef(0);
  const zonesRef = useRef(zones);
  zonesRef.current = zones;
  const clockListeners = useRef(new Set<() => void>());
  const goRef = useRef<(target: string, from: number) => void>(() => undefined);
  const subscribe = useRef((listener: () => void) => {
    clockListeners.current.add(listener);
    return () => { clockListeners.current.delete(listener); };
  }).current;
  /* 2026-10-19 — und wie weit ihre Szene ist (für Bewegungen, die dem Fortschritt folgen). */
  const progressAt = (i: number, by: 'scene' | 'enter' | 'leave'): number => {
    const all = zonesRef.current;
    const zone = all[i];
    return zone === undefined ? 0 : progressOf(by, zone, sNow.current, i === 0, i === all.length - 1);
  };
  const clocks: readonly ShowClockValue[] = useMemo(() => scenes.map((_, i) => ({
    step: () => sNow.current - (zonesRef.current[i]?.at ?? 0),
    subscribe,
    go: (target: string) => goRef.current(target, i),
    progress: (by: 'scene' | 'enter' | 'leave') => progressAt(i, by)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [scenes, subscribe]);
  const travelClock: ShowClockValue = useMemo(() => ({
    step: () => sNow.current - (zonesRef.current[activeScene(zonesRef.current, sNow.current)]?.at ?? 0),
    subscribe,
    go: (target: string) => goRef.current(target, activeRef.current),
    progress: (by: 'scene' | 'enter' | 'leave') => progressAt(activeScene(zonesRef.current, sNow.current), by)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [subscribe]);

  /*
   * 2026-10-19 — DER KLANG DER UMGEBUNG (`show.sound`): erst, wenn der Zuschauer
   * ihn einschaltet (ein Klick — ohne Klick spielt kein Browser Ton ab, und
   * ungefragt soll es auch nicht klingen); so laut, wie die Szenen sagen,
   * dazwischen fliessend. Eine verborgene Seite schweigt.
   */
  const sound = show.sound;
  const [soundOn, setSoundOn] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const soundLevel = useRef(1);
  useEffect(() => {
    if (sound === null || !soundOn) { audio.current?.pause(); return undefined; }
    let el = audio.current;
    if (el === null || el.dataset.src !== sound.url) {
      el?.pause();
      el = new Audio(imageUrl(sound.url));
      el.loop = true;
      el.preload = 'auto';
      el.dataset.src = sound.url;
      audio.current = el;
    }
    const player = el;
    player.volume = clamp01(sound.volume * soundLevel.current);
    void player.play().catch(() => setSoundOn(false));
    const onVisible = () => { if (document.hidden) player.pause(); else void player.play().catch(() => undefined); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); player.pause(); };
  }, [sound, soundOn]);
  useEffect(() => () => { audio.current?.pause(); audio.current = null; }, []);

  const paintRef = useRef<(s: number) => void>(() => undefined);
  paintRef.current = (s: number) => {
    sNow.current = s;
    const walk = walkOf(s);
    const between = betweenOf(zones, s);
    const pan = reduced ? { x: 0, y: 0 } : panAt(zones, stepped, walk);
    const states = scenes.map((_, i) => sceneState(zones, i, s, changes, reduced, keeps, reduced ? [] : gates, moves));
    const cz = reduced ? scenes.map(() => 0) : cameraZ(zoneAt, roomTravel, s, zoneTo, roomEase, roomRef);
    const cams = scenes.map((sc, i) => (states[i].flown && !reduced ? sc.depth.travel * flightCurve(states[i].pOut, sc.depth.linger) : 0));

    /*
     * 2026-10-19 — EIN PLATZ MIT KLATKI: wo er an der Stelle `at` steht — nach
     * dem Fortschritt seiner Szene (bei „weniger Bewegung" an seiner stillen
     * Stelle). Hochkant bleibt ein Text auch dann auf der Bühne.
     */
    const framed = (one: Placed, i: number, at: number): Place => {
      const raw = one.places.get(i)!;
      if (raw.frames.length === 0) return raw;
      const zone = zones[i];
      if (zone === undefined) return raw;
      const u = reduced ? stillAt(raw, zone, at) : progressOf(raw.by, zone, at, i === 0, i === scenes.length - 1);
      const p = placeAt(raw, u, scenes[i]?.steps ?? 1);
      return one.inside ? keepInside(p, one.piece.origin, narrowW) : p;
    };

    const roomT: string[] = [];
    scenes.forEach((sc, i) => {
      const el = sceneEls.current[i];
      if (el === null || el === undefined) return;
      const st = states[i];
      /* 2026-10-19 — ihr Grund geht mit ihr (dieselbe Lage, dieselbe Deckkraft), steht aber eine Ebene tiefer. */
      const back = backEls.current[i] ?? null;
      const both = back === null ? [el] : [el, back];
      if (!st.visible) {
        for (const one of both) {
          one.style.visibility = 'hidden';
          one.style.opacity = '0';
        }
        el.setAttribute('aria-hidden', 'true');
        return;
      }
      el.removeAttribute('aria-hidden');
      const transform = st.x === 0 && st.y === 0 && st.scale === 1 && st.lift === 0 ? ''
        : `translate3d(${st.x}%, ${st.lift === 0 ? `${st.y}%` : `calc(${st.y}% + ${st.lift.toFixed(2)}px)`}, 0) scale(${st.scale})`;
      /* 0108 — beim Rozmycie verschwimmt die Szene ein wenig. */
      const filter = dimBlurFilter(st);
      for (const one of both) {
        one.style.visibility = 'visible';
        one.style.opacity = String(one === el ? st.opacity : st.ground);
        one.style.transform = transform;
        one.style.filter = filter;
      }
      /*
       * Die Ebenen einer Szene: ihr Grund bei 10·(i+1), ihr Inhalt fünf darüber —
       * ein Wandernder in ihrer Ebene steht bei 10·(i+1) + 5 + layer: mit
       * negativem "layer" zwischen Grund und Texten, sonst davor.
       */
      const level = 10 * (i + 1) + (st.above ? ABOVE : 0);
      if (back !== null) back.style.zIndex = String(level);
      const room = spaceEls.current[i]?.root;
      if (room !== null && room !== undefined) { room.style.zIndex = String(level + 1); room.style.transform = transform; }
      roomT[i] = transform;
      el.style.zIndex = String(level + 5);

      const content = contentEls.current[i];
      if (content !== null && content !== undefined) {
        const k = centres[i] === null ? 0 : tall ? sc.follow.tall : sc.follow.wide;
        const grow = reduced ? 1 : growAt(sc.grow, zones[i], s);
        content.style.transform = k === 0 && grow === 1 ? '' : `translate3d(${pan.x * k}%, ${pan.y * k}%, 0) scale(${grow})`;
      }

      const cam = camEls.current[i];
      if (cam !== null && cam !== undefined) {
        cam.style.transform = `translateZ(${cams[i]}px)`;
        const p = sc.depth.perspective;
        (wordEls.current[i] ?? []).forEach((w, n) => {
          const spot = words[i][n];
          if (w !== null && spot !== undefined) w.style.opacity = String(spot.alpha * depthFade(spot.z + cams[i], p));
        });
      }

      const hint = hintEls.current[i];
      if (hint !== null && hint !== undefined) hint.style.opacity = String((1 - clamp01((st.pOut - 0.05) / 0.4)) * st.pIn);
    });

    /*
     * 2026-11-28 — DIE RÄUME: jede Ebene nach der einen Kamera. Hinter einem Tor
     * ist die nächste Szene schon zu sehen (ohne ihre Texte), solange die mit dem
     * Tor zu sehen ist; was in dieser hinter dem Tor steht, spart die Öffnung aus.
     */
    const ratio = size.h > 0 ? size.w / size.h : 16 / 9;
    scenes.forEach((sc, i) => {
      const els = spaceEls.current[i];
      const space = sc.space;
      const looks = spaceLooks[i];
      if (els === undefined || els.root === null || space === null || space === undefined || looks === null) return;
      const st = states[i];
      /*
       * Durch das Tor gesehen — erst, wenn die Szene mit dem Tor ganz da ist (sonst schiene
       * diese durch die noch durchsichtige hindurch), und dann sanft über eine halbe Einheit.
       */
      const peek = !st.visible && i > 0 && !reduced && gates[i - 1] && states[i - 1].visible && states[i - 1].ground >= 0.999;
      const peekIn = peek ? clamp01((s - zones[i - 1].at) / 0.5) : 1;
      /* `display`, nicht `visibility`: eine Ebene mit eigenem `visibility: visible` schiene sonst durch. */
      if (!st.visible && !peek) { els.root.style.display = 'none'; return; }
      els.root.style.display = '';
      els.root.style.visibility = 'visible';
      els.root.style.opacity = String(peek ? peekIn : st.ground);
      /* Durch das Tor gesehen: unter der Szene mit dem Tor (deren Ebene 10·i). */
      if (peek) els.root.style.zIndex = String(10 * i - 2);
      const { gate, gateBox, focus, crops } = looks;
      /*
       * 2026-11-29 — DER KOMMENDE RAUM WÄCHST ALS GANZES (ohne Tor): alle Ebenen
       * zusammen um den Fluchtpunkt, nie kleiner als 1 (der Schirm bleibt gedeckt),
       * und er BLEIBT so — keine Rückkehr am Ende, die nächste Fahrt beginnt dort.
       */
      const g = grows[i] && !reduced ? growAtIn(moves[i]!, st.pIn) : 1;
      els.root.style.transformOrigin = `${focus.x}% ${focus.y}%`;
      if (st.visible) els.root.style.transform = `${roomT[i] ?? ''}${g === 1 ? '' : ` scale(${g.toFixed(5)})`}`.trim();
      els.root.dataset.grow = g.toFixed(3);
      let hole: string | null = null, backHole: string | null = null;
      space.planes.forEach((plane, n) => {
        const node = els.planes[n];
        if (node === null || node === undefined) return;
        const at = planeAt(plane, cz[i], focus, tall, ratio, plane.cover ? null : aspects.get(plane.image) ?? null);
        node.style.visibility = at.visible ? 'visible' : 'hidden';
        node.style.objectPosition = crops[n];
        if (!at.visible) return;
        node.style.left = `${at.x}%`;
        node.style.top = `${at.y}%`;
        node.style.width = `${at.w}%`;
        node.style.height = `${at.h}%`;
        node.style.opacity = String(at.opacity);
        node.dataset.k = at.k.toFixed(3);
        /* Die Öffnung erst, wenn die Szene ganz da ist (dann ist auch die nächste dahinter zu sehen). */
        const open = plane === gate && gateBox !== null && gates[i] && !peek && st.ground >= 0.999;
        if (plane === gate) node.style.clipPath = '';
        if (open) {
          node.style.clipPath = gateClip(gateBox, (at.w * ratio) / at.h);
          const on = gateOnStage(at, gateBox);
          /* Der eigene Grund wächst nicht mit — die Öffnung dort, wo das gewachsene Tor steht. */
          hole = gateClip(on, ratio);
          backHole = gateClip(g === 1 ? on : { ...on, x: focus.x + (on.x - focus.x) * g, y: focus.y + (on.y - focus.y) * g, w: on.w * g, h: on.h * g }, ratio);
        }
      });
      if (els.far !== null) els.far.style.clipPath = hole ?? '';
      /* Der eigene Grund der Szene mit dem Tor liegt über der nächsten — auch er lässt die Öffnung frei. */
      const ownBack = backEls.current[i];
      if (ownBack !== null && ownBack !== undefined) ownBack.style.clipPath = backHole ?? '';
    });

    for (const one of placed) {
      const el = pieceEls.current.get(one.key);
      if (el === null || el === undefined) continue;
      let place: Place;
      let opacity = 1, dx = 0, dy = 0, scale = 1, f = 0, z = 0;
      /* 2026-10-19 — Abblenden und Verschwimmen seiner Szene (nur, wer mit ihr geht). */
      let look = '';
      /* 2026-10-19 — in wessen Ebene ein Wandernder steht: der seiner ersten Szene — wer geht und wiederkommt, der Szene, auf der er gerade ist. */
      let level = one.home;

      if (one.travel) {
        const j = journeyAt(one.places, zones, s, one.piece.ease, one.piece.hold, (i, at) => framed(one, i, at), one.piece.between);
        if (j === null || j.presence <= 0) { el.style.visibility = 'hidden'; el.style.pointerEvents = 'none'; continue; }
        place = j.place;
        if (one.piece.between === 'leave') level = j.scene;
        if (j.arriving !== null) {
          const pIn = enteredOf(zones[j.arriving], s);
          const a = arriveStyle(one.piece.arrive, arriveProgress(pIn, one.piece.delay, one.piece.span), place, reduced, one.piece.origin);
          opacity = a.opacity; dx = a.x; dy = a.y; scale = a.scale;
        } else if (j.presence < 1) {
          opacity = j.presence;
        }
        /*
         * 2026-10-19 — WER MIT SEINEN SZENEN GEHT, geht auch mit ihrer Bewegung:
         * die Szene deckt zu, steigt auf, rückt zur Seite, verschwimmt — er mit
         * ihr, wie ein Baustein von ihr (beim Gleiten zwischen zwei Plätzen nicht).
         */
        if (one.piece.between === 'leave' && j.between === 0) {
          const st = states[j.scene];
          if (st !== undefined && st.visible) {
            if (j.arriving === null) opacity = 1;
            opacity *= st.opacity;
            dx += st.x + (place.x - 50) * (st.scale - 1);
            dy += st.y + (place.y - 50) * (st.scale - 1) + (size.h > 0 ? (st.lift / size.h) * 100 : 0);
            scale *= st.scale;
            look = dimBlurFilter(st);
          }
        }
      } else {
        place = framed(one, one.home, s);
        const st = states[one.home];
        if (st === undefined || !st.visible) { el.style.visibility = 'hidden'; el.style.pointerEvents = 'none'; continue; }
        const a = arriveStyle(one.piece.arrive, arriveProgress(st.pIn, one.piece.delay, one.piece.span), place, reduced, one.piece.origin);
        opacity = a.opacity; dx = a.x; dy = a.y; scale = a.scale;

        const sc = scenes[one.home];
        if (place.step !== null && sc.emphasis) {
          f = emphasisOf(zones[one.home], place.step, walk);
          const inZone = s >= zones[one.home].at && s <= zones[one.home].to;
          const dip = inZone ? between : 0;
          opacity *= (EMPHASIS.rest + (1 - EMPHASIS.rest) * f) * (1 - EMPHASIS.dip * dip);
          scale *= 1 + EMPHASIS.grow * f;
          const centre = centres[one.home];
          if (centre !== null && centre.count >= 2 && !reduced) {
            const away = yieldOf(place, centre);
            const push = 1 - f + 0.6 * dip;
            dx += one.inside ? insideX(place, one.piece.origin, narrowW, place.x + away.x * push) - place.x : away.x * push;
            dy += away.y * push;
          }
        }
        if (one.deep) {
          z = place.z;
          opacity *= depthFade(place.z + cams[one.home], scenes[one.home].depth.perspective);
        }
      }

      opacity *= place.opacity;
      const pin = ORIGIN_AT[one.piece.origin];
      el.style.visibility = opacity <= 0.001 ? 'hidden' : 'visible';
      el.style.left = `${place.x + dx}%`;
      el.style.top = `${place.y + dy}%`;
      el.style.width = place.max === null ? `${place.w}%` : `min(${place.w}%, ${place.max}rem)`;
      el.style.height = place.h === null ? '' : `${place.h}%`;
      el.style.opacity = String(opacity);
      el.style.transform = `translate(${-pin.x * 100}%, ${-pin.y * 100}%)${z !== 0 ? ` translateZ(${z}px)` : ''}${place.rotate !== 0 ? ` rotate(${place.rotate}deg)` : ''} scale(${place.scale * scale})`;
      el.style.setProperty('--pz-f', f.toFixed(3));
      /* 2026-10-19 — der Ausschnitt geht an das Bild darin, die Maske an den Baustein. */
      if (place.crop === null) el.style.removeProperty('--pz-crop');
      else el.style.setProperty('--pz-crop', place.crop);
      el.style.clipPath = maskCss(place.mask);
      el.style.zIndex = one.travel
        ? String(one.piece.layer >= 10 ? 2000 + one.piece.layer : 10 * (level + 1) + (states[level]?.above ? ABOVE : 0) + 5 + one.piece.layer)
        : String(Math.max(0, Math.round(20 + one.piece.layer * 2 + f)));
      el.style.pointerEvents = opacity > 0.3 ? 'auto' : 'none';
      if (el.style.filter !== look) el.style.filter = look;
      /* 2026-10-19 — ein Wandernder trägt die Farben der Szene, in deren Ebene er steht: Schrift, Papier, der Grund unter einem Bild, das noch lädt. */
      if (one.travel) {
        const was = planeOf.current.get(el);
        if (was === undefined || was.level !== level || was.planes !== planes) {
          planeOf.current.set(el, { planes, level });
          const vars = planes[level] ?? {};
          for (const name of PLANE_VARS) {
            const value = vars[name];
            if (value === undefined) el.style.removeProperty(name);
            else el.style.setProperty(name, value);
          }
        }
      }
    }

    /* 2026-10-19 — wie laut die Umgebung gerade ist: gewogen nach den Szenen, die zu sehen sind. */
    if (sound !== null) {
      let sum = 0, weight = 0;
      states.forEach((st, i) => {
        if (!st.visible) return;
        const k = st.pIn * (1 - st.pOut);
        weight += k;
        sum += k * (scenes[i].volume ?? 1);
      });
      soundLevel.current = weight > 0 ? sum / weight : 1;
      const player = audio.current;
      if (player !== null && !player.paused) player.volume = clamp01(sound.volume * soundLevel.current);
    }

    /*
     * 0108 — DAS GEMEINSAME TUCH: die eigenen Schichten der jetzigen Szene unten,
     * die der nächsten blenden darüber ein (zwei Verläufe übereinander geblendet
     * sind der Übergang von einer Farbe zur anderen).
     */
    if (shared) {
      const at = zones.reduce((n, zone, k) => (k === 0 ? n : n + enteredOf(zone, s)), 0);
      const seen = backdropAt(ownGround, at);
      backdropEls.current.forEach((el, i) => {
        if (el === null || el === undefined) return;
        const one = seen.find((v) => v.index === i);
        el.style.opacity = one === undefined ? '0' : String(one.opacity);
        el.style.visibility = one === undefined ? 'hidden' : 'visible';
      });
    }

    const now = activeScene(zones, s);
    /* Eine andere Stelle — oder an derselben Stelle eine andere Szene (der Weg wurde neu gelegt). */
    const mark = `${now}|${scenes[now]?.key ?? ''}`;
    if (mark !== markRef.current) {
      activeRef.current = now;
      arrive(mark);
      setActive(now);
    }
    const visible = states.flatMap((st, i) => (st.visible ? [i] : [])).join(',');
    if (visible !== seenRef.current) {
      seenRef.current = visible;
      setSeen(visible);
    }

    /* Die Leiste nimmt die Farben der Szene, die dran ist. */
    const node = root.current;
    const colors = scenes[now]?.colors;
    if (node !== null) {
      node.style.setProperty('--pz-chrome-ink', resolveColor(colors?.ink ?? null, dark) ?? 'var(--pz-ink)');
      node.style.setProperty('--pz-chrome-ground', resolveColor(colors?.ground ?? null, dark) ?? 'var(--pz-ground)');
    }

    /* 2026-10-17 — die Bilder zum Anfassen erfahren, wo die Bahn in ihrer Szene steht. */
    for (const listener of clockListeners.current) listener();
  };

  /* -- Der Antrieb ------------------------------------------------------------------- */

  const [start] = useState(() => {
    if (startAt !== null) return startAt;
    if (mode !== 'page') return 0;
    const n = slideInAddress(window.location.hash);
    if (n === null && storyOn) {
      /* 2026-10-21 — ein Przebieg: dort weiter, wo der Lernende aufgehört hat (2026-11-03: oder an der Szene der Adresse). */
      const asked = sceneInAddress(window.location.hash);
      const last = asked !== null && scenes.some((sc) => sc.key === asked) ? asked : story.last();
      const at = last === null ? -1 : scenes.findIndex((sc) => sc.key === last);
      return at > 0 ? zones[at]?.at ?? 0 : 0;
    }
    return n === null ? 0 : zones[Math.min(n, zones.length - 1)]?.at ?? 0;
  });

  const drive = usePresentationDrive(stage, {
    zones,
    durations: scenes.map((sc) => sc.duration),
    even: scenes.map((sc) => sc.change === 'travel'),
    discrete: show.navigate === 'scenes',
    scope: mode === 'page' ? 'window' : 'box',
    keys: mode === 'box' ? 'focus' : 'window',
    presenter: mode === 'present',
    reduced,
    frozen,
    start,
    onPaint: (s) => paintRef.current(s),
    onBeyond: (dir, via) => {
      /* 0089 — „dalej" nach der letzten Szene des Weges: zurück (eine Schleife) oder hinaus. */
      if (!branching || dir < 0 || scenes.length === 0) return;
      const last = scenes.length - 1;
      /* 2026-10-21 — eine Frage wartet auf ihre Antwort: „dalej" geht nicht an ihr vorbei. */
      if (storyOn && waits.has(scenes[last].key)) return;
      const target = passGates(nextOf(show, scenes[last].key));
      if (target.kind === 'scene') follow(target, last);
      else if (target.kind === 'link' && via === 'key') follow(target, last);
    }
  });

  useEffect(() => {
    if (control !== undefined) {
      control.current = drive.current === null ? null : {
        ...drive.current, route: () => routeRef.current,
        /* 2026-11-03 (G) — die Ścieżka neben der Bühne fährt zu einer Szene: wie ein Knopf auf der Szene, die gerade steht. */
        jump: (key: string) => { if (byKey.has(key)) follow({ kind: 'scene', key }, Math.max(0, activeRef.current)); }
      };
    }
  });

  /* -- 0089: Ausgänge — ein Knopf, „dalej" über den Rand, ein Weg hinaus ------------------- */

  /** Ein Weg hinaus: im Editor in einem neuen Fenster (er bleibt offen), sonst hier. */
  const openLink = (href: string) => {
    if (href.startsWith('#') && !href.startsWith('#/')) {
      const index = anchors.get(href.slice(1).toLowerCase());
      if (index !== undefined) drive.current?.toScene(index);
      return;
    }
    if (/^(mailto|tel):/i.test(href)) { window.location.href = href; return; }
    if (mode === 'box') { window.open(href.startsWith('#') ? `${window.location.pathname}${href}` : href, '_blank', 'noopener'); return; }
    if (href.startsWith('#')) { window.location.hash = href.slice(1); return; }
    window.location.assign(href);
  };

  /** Wohin ein Ausgang führt — von Szene `from` des Weges aus. */
  const pending = useRef<number | null>(null);

  /**
   * 2026-10-21 — DURCH DIE TORE: ein Ziel, das ein Tor ist, führt (mit dem, was
   * der Lernende jetzt weiss) zu einer Szene, hinaus oder zum Ende; die
   * `set`-Tore unterwegs gelten sofort (ein Knopf, eine Antwort ging hindurch).
   */
  const passGates = (target: Target): Target => {
    const run = storyRef.current;
    if (target.kind !== 'gate' || show.story === null || run === null) return target;
    const passed = throughGates(show.story, `gate:${target.key}`, run.facts());
    const sets = passed.passed.filter((g) => g.type === 'set');
    if (sets.length > 0) run.apply(sets);
    return resolveTarget(show, passed.target);
  };

  const follow = (said: Target, from: number) => {
    const target = passGates(said);
    if (target.kind === 'link') { openLink(target.link.href); return; }
    if (target.kind !== 'scene') return;
    const now = routeRef.current;
    /* Ein Abzweig mit dem Przebieg: was hinter einem liegt, bleibt; ab hier der neue Weg durch die Tore. */
    const made = branch(show, now, from, target.key, storyOn ? chainOf : undefined);
    if (made.route === now) {
      /* 2026-10-22 — schon an dieser Stelle (noch nicht weg, schon zurück; ein Knopf zur eigenen Szene): eine neue Ankunft. */
      if (made.index === activeRef.current) arrive(markRef.current);
      drive.current?.toScene(made.index);
      return;
    }
    /* Erst steht der neue Weg (die Bahn wird neu vermessen), dann fährt sie hin. */
    pending.current = made.index;
    /* 2026-10-21 — von hier aus ausdrücklich gewählt: eine neue Antwort oder ein neuer Wert ändert diesen Schritt nicht mehr. */
    chosenRef.current = from;
    setRoute(made.route);
  };
  useEffect(() => {
    if (pending.current === null) return;
    const index = pending.current;
    pending.current = null;
    drive.current?.toScene(index);
  }, [route, drive]);

  /*
   * 2026-10-17 — EIN BILD IST GELÖST (seine Regel sagt „go"): weiter („next" —
   * wohin „dalej" von seiner Szene führt), zurück („back"), zu einer Szene
   * oder hinaus (`link:<id>`). Im Editor geht es nirgends hin.
   */
  goRef.current = (said: string, from: number) => {
    if (!branching) return;
    const sc = scenes[from];
    if (sc === undefined) return;
    let target = said;
    /* 2026-10-21 — eine Frage wurde beantwortet: ihr Ausgang für dieses Ergebnis auf dieser Szene, sonst „dalej". */
    const answer = /^answer:(.+):(right|wrong)$/.exec(said);
    if (answer !== null) {
      const one = placed.find((p) => p.key === answer[1]);
      target = (one === undefined ? null : outcomeTarget(one.piece, sc.key, answer[2] === 'right' ? 'right' : 'wrong')) ?? 'next';
    }
    if (target === 'back') { drive.current?.toScene(Math.max(0, from - 1)); return; }
    const t = passGates(target === 'next' ? nextOf(show, sc.key) : resolveTarget(show, target));
    if (t.kind === 'step' && t.step !== null) { toStep(from, t.step); return; }
    if (t.kind === 'scene' || t.kind === 'link') follow(t, from);
  };

  /** 2026-10-19 — zu einem Schritt einer Szene des Weges (ein Bild antippen hebt es hervor, die Szene bleibt). */
  const toStep = (index: number, step: number) => {
    const zone = zones[index];
    if (zone === undefined) return;
    drive.current?.go(Math.min(zone.to, zone.at + Math.max(0, step)), 700);
  };

  /** Ein Knopf wurde gedrückt: auf seiner Szene (ein wandernder — auf der, die gerade dran ist). */
  const press = (key: string): boolean => {
    const one = placed.find((p) => p.key === key);
    if (one === undefined) return false;
    const from = one.travel ? activeRef.current : one.home;
    const sc = scenes[from];
    if (sc === undefined) return false;
    const target = passGates(goOf(show, one.piece, sc.key));
    if (target.kind === 'none') return false;
    /* 2026-10-19 — ein Schritt derselben Szene: der eigene des Knopfes oder ein genannter. */
    if (target.kind === 'step') {
      const step = target.step ?? one.places.get(from)?.step ?? null;
      if (step === null) return false;
      toStep(from, step);
      return true;
    }
    follow(target, from);
    return true;
  };

  /* Nach jedem Bauen: an derselben Stelle neu malen (neue Elemente kennen ihre Lage noch nicht). */
  useLayoutEffect(() => { paintRef.current(drive.current?.at() ?? frozen ?? start); });

  /*
   * 2026-10-18 — EIN BAUSTEIN, DER NICHT AUF DIE BÜHNE PASST (ein Telefon quer,
   * ein Bild mit seiner Werkstatt): höchstens so hoch wie der Platz von seinem
   * Anker bis zum Rand — was darüber hinaus geht, rollt in ihm, statt
   * abgeschnitten zu werden. Wer nicht überläuft, bleibt, wie er war (ein
   * Schatten wird nicht beschnitten).
   */
  useLayoutEffect(() => {
    /*
     * 2026-12-04 — AUCH WAS SPÄTER KOMMT: ein Formular lädt erst, wenn die Szene schon steht. Mit eigener Höhe
     * ist die Karte (`.pz-box`, height 100 %) davon unberührt — nur ihr INHALT wächst über sie hinaus, und ein
     * Beobachter der Karte allein merkte nichts: der Baustein rollte nie. Darum werden auch der Inhalt
     * (`.pz-box > *` und was darin steht) und jede Änderung im Baum beobachtet — einmal je Bild nachgemessen.
     */
    const due = new Set<HTMLElement>();
    let frame = 0;
    const check = (el: HTMLElement) => {
      due.add(el);
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const one of due) one.classList.toggle('is-scroll', one.scrollHeight > one.clientHeight + 2);
        due.clear();
      });
    };
    const content = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(':scope > .pz-box > *, :scope > .pz-box > .pz-body > *'));
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = (entry.target as HTMLElement).closest<HTMLElement>('.pz-el');
        if (el !== null) check(el);
      }
    });
    const grown = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => {
      for (const record of records) {
        const el = (record.target instanceof Element ? record.target : record.target.parentElement)?.closest<HTMLElement>('.pz-el') ?? null;
        if (el === null) continue;
        check(el);
        /* Neu hineingekommen (das geladene Formular statt „Wczytywanie…"): auch seine Grösse beobachten. */
        for (const part of content(el)) watch?.observe(part);
      }
    });
    for (const one of placed) {
      const el = pieceEls.current.get(one.key);
      if (el === null || el === undefined) continue;
      const place = one.places.get(one.home);
      /* Ein wandernder Baustein und einer mit eigener Höhe bleiben, wie sie sind. */
      if (place === undefined || one.travel) { el.style.maxHeight = ''; el.classList.remove('is-scroll'); continue; }
      /* 2026-11-29 — auch mit eigener Höhe: nie über den Bühnenrand, und was nicht hineinpasst (ein Formular auf dem Telefon), rollt in sich statt über den Rand. */
      el.style.maxHeight = `${roomOf(place.y, ORIGIN_AT[one.piece.origin].y)}%`;
      el.classList.toggle('is-scroll', el.scrollHeight > el.clientHeight + 2);
      watch?.observe(el);
      if (el.firstElementChild !== null) watch?.observe(el.firstElementChild);
      for (const part of content(el)) watch?.observe(part);
      grown?.observe(el, { childList: true, subtree: true });
    }
    return () => { watch?.disconnect(); grown?.disconnect(); if (frame !== 0) cancelAnimationFrame(frame); };
  }, [placed, size.w, size.h]);

  useEffect(() => { onActive?.(active); }, [active, onActive]);

  /**
   * 2026-10-21 — DER WEG AB HIER, NEU: nach einer Antwort oder einem neuen Wert
   * kann ein Tor anders entscheiden. Was hinter dem Lernenden liegt, bleibt.
   */
  const rechain = () => {
    if (!storyOn) return;
    const now = routeRef.current;
    const at = activeRef.current;
    /* Was der Lernende hier eben gewählt hat (ein Knopf, eine Antwort), bleibt: neu berechnet wird erst dahinter. */
    const from = chosenRef.current === at && now[at + 1] !== undefined ? at + 1 : at;
    const here = now[from];
    if (here === undefined) return;
    const next = [...now.slice(0, from), ...chainOf(here, new Set(now.slice(0, from)), from)];
    if (next.length !== now.length || next.some((k, i) => k !== now[i])) setRoute(next);
  };

  /* Jede Ankunft (`arrived`), auch eine an derselben Stelle. */
  useEffect(() => {
    if (!storyOn) return;
    const at = activeRef.current;
    const key = scenes[at]?.key;
    if (key === undefined) return;
    story.visit(key);
    const mark = `${at}|${key}`;
    const via = viaRef.current.get(mark) ?? [];
    if (via.length > 0 && !appliedRef.current.has(mark)) {
      appliedRef.current.add(mark);
      story.apply(via);
    }
    /* Eine Wahl gilt, bis der Lernende ankommt — woanders oder wieder an ihrer Stelle. */
    chosenRef.current = null;
    /* Zurück bei einer Frage (der Weg ging schon einmal weiter): der Weg dahinter gilt erst wieder nach der Antwort. */
    if (waits.has(key)) rechain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, storyOn]);

  /* Eine Antwort, ein Wert: der Weg ab hier neu. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { rechain(); }, [story?.version]);

  /*
   * 2026-10-18 — DIE BÜHNE ROLLT NIE: ihre Rahmen sind `overflow: hidden`, doch
   * ein Element, das den Fokus bekommt oder sich zeigen will, schöbe sie trotzdem
   * — und mit ihr die ganze Szene. Zurück an ihren Platz (ein Baustein, der in
   * sich rollt, darf es).
   */
  useEffect(() => {
    const node = root.current;
    if (node === null) return undefined;
    const fixedParts = ['pz-viewport', 'pz-stage', 'pz-frame', 'pz-scene', 'pz-content', 'pz-space'];
    const keep = (event: Event) => {
      const el = event.target;
      if (!(el instanceof HTMLElement) || !(el === node || fixedParts.some((name) => el.classList.contains(name)))) return;
      if (el.scrollTop !== 0) el.scrollTop = 0;
      if (el.scrollLeft !== 0) el.scrollLeft = 0;
    };
    node.addEventListener('scroll', keep, true);
    return () => node.removeEventListener('scroll', keep, true);
  }, []);

  /* Die Adresse folgt der Szene — ohne Eintrag im Verlauf (wie bei den Slajdy). */
  useEffect(() => {
    if (mode !== 'page' || scenes.length === 0) return;
    const next = addressWithSlide(window.location.hash, active);
    if (window.location.hash !== next) window.history.replaceState(window.history.state, '', next);
  }, [mode, active, scenes.length]);

  useEffect(() => {
    if (mode !== 'page') return undefined;
    const onHash = () => {
      const n = slideInAddress(window.location.hash) ?? 0;
      if (n !== activeRef.current && n < scenes.length) drive.current?.toScene(n);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [mode, scenes.length, drive]);

  useEffect(() => { onStage?.(stage.current); return () => onStage?.(null); }, [onStage]);

  /* -- Klicks: Verweise auf Szenen, im Vortrag weiter, im Editor wählen --------------- */

  const anchors = useMemo(() => new Map(scenes.map((sc, i) => [anchorOf(sc.label), i])), [scenes]);

  const onStageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!plainClick(event)) return;
    const target = event.target as HTMLElement;
    const piece = target.closest<HTMLElement>('[data-pz-piece]');
    if (onPick !== undefined) {
      event.preventDefault();
      if (piece !== null) onPick(piece.dataset.pzPiece ?? '');
      return;
    }
    const link = target.closest('a');
    if (link !== null) {
      const href = link.getAttribute('href') ?? '';
      if (href.startsWith('#') && !href.startsWith('#/')) {
        const index = anchors.get(href.slice(1).toLowerCase());
        if (index !== undefined) { event.preventDefault(); drive.current?.toScene(index); }
      }
      return;
    }
    /* 0089 — ein Knopf: dorthin, wohin er auf seiner Szene führt. */
    const button = target.closest<HTMLElement>('[data-pz-go]');
    if (button !== null && branching && press(button.dataset.pzGo ?? '')) { event.preventDefault(); return; }
    if (mode === 'present' && target.closest('button, input, select, textarea, label, summary, [role="button"], [data-pz-hold]') === null) {
      drive.current?.stepBy(1);
    }
  };

  /* -- Zeichnen ---------------------------------------------------------------------- */

  const ending = branching && scenes.length > 0 && active === scenes.length - 1 ? nextOf(show, scenes[active].key) : null;
  const wayOut = ending !== null && ending.kind === 'link' ? ending.link : null;
  /* Die kleine Leiste unten rechts: Zähler und Pfeile (im Vortrag, auf der Seite mit Leiste) — 2026-10-19: und der Knopf des Klangs, wo es einen gibt (nicht im stehenden Editor). */
  const withTools = mode === 'present' || (mode === 'page' && show.nav !== 'none');
  const withSound = sound !== null && frozen === null;

  const vars = {
    '--pz-accent': look.accent,
    '--pz-ink': look.ink,
    '--pz-ground': look.ground,
    '--pz-muted': look.muted,
    '--pz-paper': look.ground,
    '--pz-display': faces.display,
    '--pz-text': faces.text,
    '--pz-ui': faces.ui,
    /* 0108 — die Bühne höchstens so breit: die Plätze rechnen darin, der Hintergrund bleibt ganz. */
    ...(show.width === null ? {} : { '--pz-width': `${show.width}rem` }),
    ...(mode === 'page' ? { top: `${top}px` } : {}),
    ...(mode === 'box' && boxAspect !== null ? { aspectRatio: String(boxAspect), height: 'auto' } : {})
  } as CSSProperties;

  /*
   * Die Farben jeder Szene — auf ihr selbst, ihrem Grund und für die Wandernden in ihrer Ebene.
   * Einmal je Szenen und hell/dunkel: das Malen setzt sie einem Wandernden nur neu, wenn sich diese Liste ändert.
   */
  const planes = useMemo(() => scenes.map((sc): Record<string, string> => {
    const c = sc.colors;
    const out: Record<string, string> = {};
    if (c !== null) {
      for (const key of ['accent', 'ink', 'muted'] as const) {
        const v = resolveColor(c[key], dark);
        if (v !== null) out[`--pz-${key}`] = v;
      }
      const g = resolveColor(c.ground, dark);
      /* 2026-10-19 — eine Karte, eine Pille auf einer Szene mit eigenem Grund liegt auf diesem (nicht auf dem der Seite): helle Schrift auf hellem Papier war unlesbar. */
      if (g !== null) {
        out['--pz-scene-ground'] = g;
        out['--pz-paper'] = g;
      }
    }
    return out;
  }), [scenes, dark]);
  const sceneVars = (i: number): CSSProperties => planes[i] as CSSProperties;

  /*
   * 2026-11-28 — EIN RAUM: die Ebenen von fern nach nah; was hinter dem Tor
   * steht, in einer eigenen Hülle (die Öffnung wird aus ihr ausgespart).
   */
  const spaceView = (space: NonNullable<Scene['space']>, i: number) => {
    const els = (spaceEls.current[i] ??= { root: null, far: null, planes: [] });
    const gate = gateOf(space);
    const order = space.planes.map((plane, n) => ({ plane, n })).sort((a, b) => b.plane.depth - a.plane.depth);
    const planeEl = ({ plane, n }: { plane: Plane; n: number }) => (
      <img
        key={n}
        ref={(el) => { els.planes[n] = el; }}
        className={`pz-plane is-${plane.role}${plane.cover ? ' is-cover' : ''}`}
        src={imageUrl(plane.image)}
        alt=""
        draggable={false}
        data-plane={n + 1}
        data-role={plane.role}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const aspect = img.naturalWidth / img.naturalHeight;
            setAspects((was) => (was.get(plane.image) === aspect ? was : new Map(was).set(plane.image, aspect)));
          }
        }}
      />
    );
    const far = gate === null ? [] : order.filter((o) => o.plane !== gate && o.plane.depth > gate.depth);
    const rest = order.filter((o) => !far.includes(o));
    return (
      <div className="pz-spatial" aria-hidden="true" data-space={i + 1} ref={(el) => { els.root = el; }}>
        {far.length > 0 && <div className="pz-spatial-far" ref={(el) => { els.far = el; }}>{far.map(planeEl)}</div>}
        {rest.map(planeEl)}
      </div>
    );
  };

  const pieceView = (one: Placed) => {
    const p = one.piece;
    /* 0089 — ein Knopf (auf einer seiner Szenen ein Ausgang): fokussierbar, mit Eingabe und Leertaste zu drücken. */
    const isGo = branching && Object.entries(p.go).some(([k, t]) => !isOutcomeKey(k) && t.trim() !== '');
    const fill = resolveColor(p.fill, dark);
    const ink = resolveColor(p.ink, dark);
    const accent = resolveColor(p.accent, dark);
    const pin = ORIGIN_AT[p.origin];
    const media = p.media;
    const mediaEl = media === null ? null : (
      <div className={`pz-media is-${media.fit}${media.fade ? ' is-fade' : ''} at-${media.side}`} aria-hidden="true" style={{
        backgroundImage: `url(${JSON.stringify(imageUrl(media.url))})`,
        backgroundSize: media.fit === 'cover' ? 'cover' : media.max === null ? `${media.size}% auto` : `min(${media.size}%, ${media.max}rem) auto`,
        backgroundPosition: media.at,
        opacity: media.opacity
      }} />
    );
    return (
      <div
        key={one.key}
        ref={(el) => { pieceEls.current.set(one.key, el); }}
        className={`pz-el skin-${p.skin} type-${p.type} kind-${one.kind}${one.travel ? ' is-travel' : ''}${selected === one.key ? ' is-selected' : ''}${p.layer < 0 ? ' is-under' : ''}${isGo ? ' is-go' : ''}`}
        data-pz-piece={one.key}
        {...(isGo ? {
          'data-pz-go': one.key,
          role: 'button',
          tabIndex: 0,
          onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
            if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
              event.preventDefault();
              event.stopPropagation();
              press(one.key);
            }
          }
        } : {})}
        style={{
          visibility: 'hidden', transformOrigin: `${pin.x * 100}% ${pin.y * 100}%`,
          ...(accent === null ? {} : { '--pz-accent': accent } as CSSProperties)
        }}
      >
        <div
          className={`pz-box align-${p.align} valign-${p.valign}${media === null ? '' : ` has-media media-${media.side}`}`}
          style={{ ...(fill === null ? {} : { background: fill }), ...(ink === null ? {} : { color: ink, '--pz-box-ink': ink } as CSSProperties) }}
        >
          {media !== null && media.side !== 'after' && mediaEl}
          <div className="pz-body">
            <ShowPieceKey.Provider value={one.key}>
              {p.motion.length === 0 ? one.content : <MotionBox motions={p.motion} bare className="pz-move">{one.content}</MotionBox>}
            </ShowPieceKey.Provider>
          </div>
          {media !== null && media.side === 'after' && mediaEl}
        </div>
      </div>
    );
  };

  /* Der Grund einer Schicht — 0107: auch Schein und Ecken; Dunst, Nici und Fale liegen darin (`LayerArt`). */
  const layerView = (layer: Layer, n: number, extra = '') => (
    <div key={n} className={`pz-layer is-${layer.kind}${extra}`} style={layerBackground(layer)} aria-hidden="true">
      <LayerArt layer={layer} />
      {layer.kind === 'bigtext' && (
        <div className="pz-bigtext" style={{ opacity: layer.opacity }}>
          {layer.lines.map((line, k) => <span key={k} style={layer.color ? { color: layer.color } : undefined}>{line}</span>)}
        </div>
      )}
    </div>
  );

  /*
   * 0108 — wie eine Szene gerade steht: die jetzige, eine, die im Wechsel zu
   * sehen ist, oder fort. Fort heisst auch: auf einem Sprung nur durchflogen —
   * wer dann zu ihr kommt, sieht ihre Auftritte von vorn.
   */
  const shown = new Set(seen.split(',').map(Number));
  const phaseOf = (i: number): Phase => (i === active ? 'here' : shown.has(i) ? 'near' : 'away');
  /* Ein wandernder Baustein: da, solange die jetzige Szene zwischen seinem ersten und letzten Platz liegt (oder er stehen bleibt). */
  const travelPhase = (one: Placed): Phase => {
    const keys = [...one.places.keys()];
    /* 2026-10-19 — wer mit seinen Szenen geht, ist nur auf ihnen da: dort spielt er (ein Film), daneben wartet er, dazwischen steht er still. */
    if (one.piece.between === 'leave' && !one.piece.hold) {
      if (keys.includes(active)) return 'here';
      return keys.some((k) => Math.abs(k - active) === 1) ? 'near' : 'away';
    }
    const first = Math.min(...keys);
    const last = Math.max(...keys);
    if (one.piece.hold || (active >= first && active <= last)) return 'here';
    return active === first - 1 || active === last + 1 ? 'near' : 'away';
  };

  const threadOf = (i: number) => {
    const sc = scenes[i];
    if (sc.thread === 'none') return null;
    const points = stepped.filter((one) => one.scene === i).sort((a, b) => a.step - b.step);
    if (points.length < 2) return null;
    return (
      <svg className={`pz-thread is-${sc.thread}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points.map((one) => `${one.x},${one.y}`).join(' ')} fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  };

  return (
    <ShowDark.Provider value={dark}>
      <div
        ref={root}
        className={`pz is-${mode} is-${look.mode}${fixed ? ' is-fixed' : ''}${tall ? ' is-tall' : ''}${onPick !== undefined ? ' is-editing' : ''}`}
        style={vars}
        tabIndex={mode === 'box' && frozen === null ? 0 : undefined}
        aria-label={title ?? undefined}
        data-pz-story={story === null || story === undefined ? 'none' : story.mode}
      >
        {show.nav === 'labels' && scenes.length > 1 && (
          <nav className="pz-nav" aria-label={t('pagePresentation.view.scenes')}>
            {scenes.map((sc, i) => (
              <button key={sc.key} type="button" className={active === i ? 'is-active' : ''} aria-current={active === i ? 'true' : undefined}
                onClick={() => drive.current?.toScene(i)}>
                {sc.label || `${i + 1}`}
              </button>
            ))}
          </nav>
        )}

        <div className="pz-viewport" ref={viewport}>
          {/* Verkleinert steht die Fassung frei in der Mitte: ihre Grösse folgt dem Platz und darf ihn nicht selbst bestimmen. */}
          <div className={virtual === null ? 'pz-frame' : 'pz-frame is-virtual'} style={virtual === null ? undefined : { width: `${size.w * shrink}px`, height: `${size.h * shrink}px` }}>
          <div
            className="pz-stage"
            ref={stage}
            style={{
              width: `${size.w}px`, height: `${size.h}px`,
              ...(virtual === null ? {} : { transform: `scale(${shrink})`, transformOrigin: '0 0' })
            }}
            onClick={onStageClick}
          >
            {scenes.length === 0 && <p className="pz-empty">{t('pagePresentation.view.empty')}</p>}

            {shared && (
              <div className="pz-backdrop" aria-hidden="true">
                {scenes.map((sc, i) => (
                  <div key={sc.key} className="pz-backdrop-scene" ref={(el) => { backdropEls.current[i] = el; }} style={{ ...sceneVars(i), visibility: 'hidden' }}>
                    <div className="pz-ground" />
                    {sc.layers.map((layer, n) => layerView(layer, n))}
                  </div>
                ))}
                {show.backdrop.map((layer, n) => layerView(layer, 1000 + n, ' is-shared'))}
              </div>
            )}

            {scenes.map((sc, i) => {
              const own = placed.filter((one) => !one.travel && one.home === i);
              const deep = own.filter((one) => one.deep);
              const flat = own.filter((one) => !one.deep);
              const space = deep.length > 0 || words[i].length > 0;
              return (
                <Fragment key={sc.key}>
                {!shared && (
                  <div
                    className="pz-back"
                    ref={(el) => { backEls.current[i] = el; }}
                    aria-hidden="true"
                    style={{ ...sceneVars(i), visibility: 'hidden' }}
                  >
                    <div className="pz-ground" />
                    {sc.layers.map((layer, n) => layerView(layer, n))}
                  </div>
                )}
                {sc.space != null && spaceView(sc.space, i)}
                <section
                  ref={(el) => { sceneEls.current[i] = el; }}
                  className={`pz-scene${active === i ? ' is-active' : ''}${shared ? ' is-clear' : ''}`}
                  id={`scena-${anchorOf(sc.label) || i + 1}`}
                  aria-label={sc.label || undefined}
                  data-change={sc.change}
                  style={{ ...sceneVars(i), visibility: 'hidden' }}
                >
                  <SlidePhase.Provider value={phaseOf(i)}>
                  <ShowClock.Provider value={clocks[i] ?? null}>
                  <ShowArrival.Provider value={arrivals.current.get(`${i}|${sc.key}`) ?? 0}>
                  {space && (
                    <div className="pz-space" style={{ perspective: `${sc.depth.perspective}px`, perspectiveOrigin: `${focus[i].x}% ${focus[i].y}%` }}>
                      <div className="pz-cam" ref={(el) => { camEls.current[i] = el; }}>
                        {words[i].map((w, n) => (
                          <span
                            key={n}
                            ref={(el) => { (wordEls.current[i] ??= [])[n] = el; }}
                            className="pz-word"
                            aria-hidden="true"
                            style={{
                              left: `${w.x}%`, top: `${w.y}%`, transform: `translate(-50%, -50%) translateZ(${w.z}px)`,
                              fontSize: `${w.size}cqmin`, ...(sc.words?.color ? { color: resolveColor(sc.words.color, dark) ?? undefined } : {})
                            }}
                          >
                            {sc.words?.prefix ? <b className="pz-word-pre">{sc.words.prefix}</b> : null}{w.word}
                          </span>
                        ))}
                        {deep.map(pieceView)}
                      </div>
                    </div>
                  )}

                  <div className="pz-content" ref={(el) => { contentEls.current[i] = el; }}>
                    {threadOf(i)}
                    {flat.map(pieceView)}
                  </div>
                  </ShowArrival.Provider>
                  </ShowClock.Provider>
                  </SlidePhase.Provider>

                  {sc.hint !== '' && (
                    <p className="pz-hint" aria-hidden="true" ref={(el) => { hintEls.current[i] = el; }}>
                      <span>{sc.hint}</span><i />
                    </p>
                  )}
                </section>
                </Fragment>
              );
            })}

            {/* 0108 — die wandernden Bausteine in der Breite der Bühne (`show.width`), jeder in seinem Stand. */}
            <div className="pz-travel">
              {placed.filter((one) => one.travel).map((one) => (
                <SlidePhase.Provider key={one.key} value={travelPhase(one)}>
                  <ShowClock.Provider value={travelClock}>{pieceView(one)}</ShowClock.Provider>
                </SlidePhase.Provider>
              ))}
            </div>
          </div>
          </div>
        </div>

        {show.nav === 'dots' && scenes.length > 1 && (
          <nav className="pz-dots" aria-label={t('pagePresentation.view.scenes')}>
            {scenes.map((sc, i) => (
              <button key={sc.key} type="button" className={active === i ? 'is-active' : ''} aria-label={sc.label || t('pagePresentation.view.sceneN', { n: i + 1 })}
                aria-current={active === i ? 'true' : undefined} title={sc.label || undefined}
                onClick={() => drive.current?.toScene(i)} />
            ))}
          </nav>
        )}

        {extra !== undefined && mode === 'page' && <div className="pz-extra">{extra}</div>}

        {/* 0089 — am Ende eines Weges, der hinausführt: der Weg hinaus, sichtbar (das Rad führt nicht von selbst fort). */}
        {wayOut !== null && (
          <a className="pz-exit" href={wayOut.href} onClick={(event) => { if (plainClick(event)) { event.preventDefault(); openLink(wayOut.href); } }}>
            {wayOut.label || t('common.next')} <span aria-hidden="true">→</span>
          </a>
        )}

        {(withTools || withSound) && scenes.length > 0 && (
          <div className="pz-tools">
            {/* 2026-10-19 — der Klang der Umgebung: aus, bis der Zuschauer ihn will. */}
            {withSound && sound !== null && (
              <button type="button" className={`pz-sound${soundOn ? ' is-on' : ''}`} aria-pressed={soundOn}
                title={soundOn ? t('pagePresentation.view.soundOff') : t('pagePresentation.view.soundOn')} onClick={() => setSoundOn((was) => !was)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
                  {soundOn
                    ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    : <path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
                </svg>
                <span>{sound.label || t('pagePresentation.view.sound')}</span>
              </button>
            )}
            {withTools && (
              <>
                <span className="pz-count" aria-live="polite">{active + 1} / {scenes.length}</span>
                <button type="button" aria-label={t('pagePresentation.view.back')} disabled={active === 0 && (drive.current?.at() ?? 0) <= 0} onClick={() => drive.current?.stepBy(-1)}>‹</button>
                <button type="button" aria-label={t('pagePresentation.view.next')} onClick={() => drive.current?.stepBy(1)}>›</button>
                {mode === 'page' && onPresent !== undefined && (
                  <button type="button" className="pz-present" onClick={onPresent} title={t('pagePresentation.view.presentFull')}>{t('pagePresentation.view.present')}</button>
                )}
                {mode === 'present' && <button type="button" className="pz-present" onClick={onExit}>{t('pagePresentation.view.end')}</button>}
              </>
            )}
          </div>
        )}
      </div>
    </ShowDark.Provider>
  );
}

