/**
 * 2026-11-09 — DIE WELTKARTE ZEICHNEN (spec §4): Canvas 2D, orthografisch, mit der Kamera der Landschaft (`WorldCam`: Mitte,
 * Zoom, Drehung, Neigung) — stufenlos drehbar (Regler, Strg+Ziehen oder rechte Taste, zwei Finger; nach unten ziehen neigt nach
 * unten), Neigung 25°–88°, die Mitte des Bildes bleibt beim Drehen und Neigen stehen. Doppelklick auf eine Säule: „Prowadź mnie
 * tutaj". Hineinzoomen höchstens, bis eine Säule ein Drittel des Bildes ist, und zum nächsten Ort hin.
 * <code>
 *   Boden    Wasser, die Insel mit Strand und Bäumen (`wmIsland.ts`), Scheiben der Blöcke, das Haus — in ein Bild gerastert
 *            (Weltkoordinaten) und je Bild mit einer affinen Abbildung gezeichnet: eine Grundlage über die ganze Welt, in Ruhe
 *            dazu ein schärferer Ausschnitt (beim Ziehen und Zoomen wird nie neu gerastert — `wmLod.ts`)
 *   Spuren   je Bild in Bildpunkten, je Strichart ein Pfad (die Breite folgt dem Zoom ohne Verzug), nur was im Bild liegt.
 *            Kräftig nur Wege, die man jetzt gehen kann; gesperrte immer dünner; gegangene so dünn wie gesperrte, durchgezogen,
 *            in der Deckkraft dazwischen
 *   Säulen   von hinten nach vorn, nur die im Bild; Farbe = Thema, der Stand nur als Sättigung; Höhe = was fehlt; Stufen als
 *            Bögen am Rand; fern ein Stab mit Punkt (Stufen nach der Grösse im Bild); was fern ist, wird blasser — nie durchsichtig
 *   Namen    in der Oberseite, sobald dort Platz ist; verdeckt eine nähere Säule einen Namen, fällt er weg; die Namen der
 *            Scheiben nur am gewählten oder überfahrenen Turm oder ganz nah
 * </code>
 * Bekommt fertige Daten (`wmScene.ts`); rechnet nichts am Modell.
 *
 * 2026-12-18 (r7, Part F) — THE SIMPLE MAP (F7): the Canvas 2D picture of the one map, always with the regions layer (`RegionLayer`).
 * The full graphics are the 3D model (`map3d/Map3D.tsx`), which the map lays over this stage (`over`); until its first
 * verified GPU frame this painter shows the map, after that it is `paused` (hidden, no frames, no input) and takes over again at once
 * when the 3D map falls back. The light (palette) comes from the host. The old inputs (double tap "lead me", signs,
 * junction taps, the plain look, a kept camera) are gone.
 */

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef, type ReactNode } from 'react';

import type { T } from '../../core/i18n';
import { useMotion } from '../../ui/motion';
import type { WorldCam } from '../worldView';
import { mix, rgbCss, roleColour, type Rgb } from './wmColors';
import type { LockSymbol } from './wmConditions';
import { nameCovered, pickAt, type DrawnPillar, type PickGrid } from './wmPick';
import { depth, fitViewIn, FORE_HIGH, FORE_LOW, holdPoint, maxZoom, stageHeightFor, toGrd, toScr, viewOf } from './wmCamera';
import { BEACH, coastDiscs, islandOf } from './wmIsland';
import { greyPlace, type RouteFocus } from './wmFocus';
import { dueLevel, laneOn, laneStroke, LANE_RANK, nameOnTop, type LaneStroke, type Scene, type ScenePlace, type SceneLane } from './wmScene';
import { along, baseRaster, LOD_DOT, nearSmall, partLine, simplifyLevel, canvasDpr, detailFits, discNamesShown, groundView, laneIndex, lodOf, meets, minZoom, nearestLane, wantsDetail, withRims } from './wmLod';
import { pillarHeight } from './wmState';
import { scoreHue } from '../scoreColour';
import { MAP_LIGHTS, type MapLight, type MapPalette } from './wmDaylight';
import { clamp01, DOT_OF, easeInOut, FLASH_MS, PTS_MS, scheduleOf, type PlaySchedule, type WorldPlayback } from './wmViews';
import { zoomFor, type SharedCam } from '../follow/followModel';
import { outlineAlpha, OUTLINE_FADE_MS, type MapOutline } from './regions/rgOutline';
import { COUNT_MS, drawBorders, drawGroundMarks, drawChain, drawDocks, drawHubs, drawMarks, drawNames, drawPulse, drawRoads, drawRoutes, drawStops, ease, FLAT, pathWeight, strokePaths, haloOn, inkOn, paintRelief, paintTints, PULSE_MS, READY, tintKey, drawOutline, type PlannedName, type RegionLayer, type RgTarget, type RouteHits, type ScreenBox } from './regions/rgDraw';
import { PATH_PX } from './map3d/m3Own';
import { growMs, reliefOf, stackHeight, staggerMs, type ReliefGrid } from './regions/rgEffort';
import { HeightAnimator, PickedPillars } from './wmRenderer';
import { drawLabMarks } from './labMark';
import { declutterAbove, placeAbove } from '../../ui/above';
import { basins2D } from './regions/basinClock';
import { anchorKey, boxOver, inParent, ringPoints, traceKey, writeTrace, type MapBoxAt, type MapTrace } from './regions/boxAnchor';
import { tapSlop, type GroundView } from './regions/mapFeel';
import { fitLives, type GuardianPose, GUARD_REACH, GUARD_TOP, guardDotPx, guardHeightFlat, guardianColour, guardiansFirst, guardLod, hueOf, IN_HAND, type LifeSpot, lightsTop, lightsWidth, lightUnit, LIGHTS_MAX_PX, LIGHTS_UP, poseHeight, TALK_H, TALK_UP, talkShown, wholeWorld } from './map3d/m3Guardians';
import { GuardianFrame, type HandPole } from './map3d/m3GuardianFrame';
import { KNOW_LINE, KNOW_R, knowColour, knowSectors } from './map3d/m3Circle';
import { guardiansFor, storyHere } from './map3d/m3FromRegions';
import { walkerAt, walkerHeight, walkersOf, WALKER_GREY } from './map3d/m3Walkers';
import { drawFlower, drawGuardDot, drawLights, drawPerson, drawRunLight, drawTalkNow, TalkTrack } from './regions/rgGuardians';
import { bannerPx, heldOfPlace, STAR_OPEN_PX, starOf, stoneOf } from './map3d/m3Banner';
import { drawBannerSprite, drawStarOpen } from './regions/rgBanner';


const FORE_FIRST = Math.sin((50 * Math.PI) / 180);
/** Ab diesem Zoom (Bildpunkte je Einheit) sind Vertiefungen zu sehen. */
const DEEP_FROM = 0.32;
/** Die Namen: Schrift und grösste Breite (Bildpunkte; länger: gekürzt mit „…"). */
const NAME_FONT = '600 12px system-ui, sans-serif';

/** Ein Text, gekürzt auf eine Breite (gemessen). */
function fitText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ctx.measureText(`${text.slice(0, mid).trimEnd()}…`).width <= max) lo = mid; else hi = mid - 1; }
  return `${text.slice(0, lo).trimEnd()}…`;
}

/** Bäume: ihre mittlere Grösse (Einheiten) und ab wie vielen Bildpunkten sie aufrecht im Bild stehen. */
const TREE_SIZE = 12;
const TREE_UPRIGHT = 4.5;

/** Der Ring der Oberseite: die äussere Hälfte des Radius. */
const RING_OUT = 0.97;
const RING_IN = 0.5;
/** 2026-12-26 — the amber patch under a tower that warns, in its own radii. */
const WARN_PATCH = 1.7;
/** 2026-12-25 (the conquered look) — a conquered tower's ring is narrower (as in 3D): the pale stone stays its top. */
const HELD_RING_IN = 0.76;

/** Ab diesem Zoom tragen gesperrte Wege ihr Schloss (fern bleibt die Karte ruhig). */
const LOCKS_FROM = 0.9;

/**
 * 2026-11-10 — DIE SCHEIBEN unter einem Turm: jede gleich hoch (Einheiten); höchstens so viele gezeichnet. Streifen ab so vielen
 * Bildpunkten je Scheibe, ihre Namen ab so vielen.
 */
const DISC_H = 7;
const DISC_MAX = 40;
/** 2026-12-24 (GUARDIANS-ORDER §7) — a person of a story on the simple map: the 3D map's grey (never the guardians' blue and violet). */
const PERSON_2D: { readonly body: Rgb; readonly head: Rgb; readonly feet: Rgb } = { body: [WALKER_GREY[0], WALKER_GREY[1], WALKER_GREY[2]], head: [204, 207, 212], feet: [98, 102, 108] };
const DISC_STRIPE_PX = 3;
const DISC_NAME_PX = 11;

/** Die gezeichneten Scheiben eines Turms (Schirmpunkte): zum Treffen einer Scheibe. */
interface DrawnDiscs { readonly id: string; readonly x: number; readonly base: number; readonly rx: number; readonly ry: number; readonly step: number; readonly n: number }

/** Welche Scheibe unter dem Zeiger liegt (0: die unterste), oder −1. */
export function discAt(d: DrawnDiscs, x: number, y: number): number {
  const dx = (x - d.x) / d.rx;
  if (Math.abs(dx) > 1) return -1;
  const front = d.base + d.ry * Math.sqrt(Math.max(0, 1 - dx * dx));
  const i = Math.floor((front - y) / d.step);
  return i >= 0 && i < d.n ? i : -1;
}

/** 2026-12-04 — umgebrochene Namen je Schrift, Breite und Zeilen gemerkt (Messen kostet; je Bild dieselben Namen). */
const WRAPPED = new Map<string, string[]>();

/** Ein Text in Zeilen (höchstens `rows`; die letzte gekürzt mit „…"). */
export function wrapText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, max: number, rows: number): string[] {
  const font = (ctx as Partial<CanvasRenderingContext2D>).font;
  const key = typeof font === 'string' ? `${font}|${Math.round(max)}|${rows}|${text}` : null;
  const had = key === null ? undefined : WRAPPED.get(key);
  if (had !== undefined) return had;
  const res = wrapLines(ctx, text, max, rows);
  if (key !== null) { if (WRAPPED.size > 6000) WRAPPED.clear(); WRAPPED.set(key, res); }
  return res;
}

function wrapLines(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, max: number, rows: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i += 1) {
    const next = line === '' ? words[i] : `${line} ${words[i]}`;
    if (ctx.measureText(next).width <= max || line === '') { line = next; continue; }
    out.push(line);
    line = words[i];
    if (out.length === rows - 1) { line = words.slice(i).join(' '); break; }
  }
  if (line !== '') out.push(line);
  return out.map((l) => fitText(ctx, l, max));
}

/** Die Breiten einzelner Zeichen je Schrift (gemessen, gemerkt). */
const CHAR_W = new Map<string, number>();

/** Ein Text gebogen auf der Vorderseite einer Scheibe (Mitte bei (x, y), Halbachsen rx, ry), mittig. */
function curvedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, rx: number, ry: number, font: string, fill: string, halo: string): void {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5; ctx.strokeStyle = halo; ctx.fillStyle = fill;
  const shown = fitText(ctx, text, rx * 1.9);
  const widths = [...shown].map((ch) => { const key = `${font}|${ch}`; let w = CHAR_W.get(key); if (w === undefined) { w = ctx.measureText(ch).width; CHAR_W.set(key, w); } return w; });
  /* 2026-12-04 — je Zeichen die Abbildung direkt gesetzt (statt save/translate/rotate/restore): dasselbe Bild, weniger Arbeit. */
  const m = ctx.getTransform();
  const total = widths.reduce((s, w) => s + w, 0);
  /* Von der Mitte (unten, θ = π/2) nach links zurück, dann Zeichen um Zeichen nach rechts (θ fällt). */
  const speed = (th: number) => Math.max(1e-3, Math.hypot(rx * Math.sin(th), ry * Math.cos(th)));
  let th = Math.PI / 2;
  for (let walked = 0; walked < total / 2;) { const d = 0.01; walked += speed(th) * d; th += d; }
  [...shown].forEach((ch, i) => {
    const half = widths[i] / 2;
    for (let walked = 0; walked < half;) { const d = 0.004; walked += speed(th) * d; th -= d; }
    const px = x + rx * Math.cos(th), py = y + ry * Math.sin(th);
    const r = Math.atan2(-ry * Math.cos(th), rx * Math.sin(th)), co = Math.cos(r), si = Math.sin(r);
    ctx.setTransform(m.a * co + m.c * si, m.b * co + m.d * si, m.c * co - m.a * si, m.d * co - m.b * si, m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f);
    ctx.strokeText(ch, 0, 0);
    ctx.fillText(ch, 0, 0);
    for (let walked = 0; walked < half;) { const d = 0.004; walked += speed(th) * d; th -= d; }
  });
  ctx.restore();
}

/** Die Farben des Fähnchens „fällig": wenig, mehr, viel zu wiederholen. */
const DUE_COLOUR: Readonly<Record<'few' | 'some' | 'many', string>> = { few: '#2f9e57', some: '#e2701b', many: '#d33a2c' };

/** Das Fähnchen „fällig" (Schirmpunkte, deckend) — gross genug, um es von weit zu sehen; die Farbe sagt, wie viel. */
function drawDue(ctx: CanvasRenderingContext2D, x: number, y: number, pal: { readonly surface: Rgb; readonly ink: Rgb }, colour: string): void {
  const h = 24;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgbCss(pal.surface); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 0.9, y - h); ctx.lineTo(x + 16, y - h + 5.5); ctx.lineTo(x + 0.9, y - h + 11); ctx.closePath();
  ctx.fillStyle = colour; ctx.fill();
  ctx.strokeStyle = rgbCss(pal.surface); ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

/** 2026-11-14 — ein Knopf über einem Turm: `line` umrandet, `tone` die Farbe, wie nötig (Powtórz), `peek` beim Überfahren. */
export interface TowerButton {
  readonly key: string;
  readonly label: string;
  readonly onClick: () => void;
  readonly line?: boolean;
  readonly small?: boolean;
  readonly tone?: string;
  /** 2026-11-20 — die Farbe als Verlauf: wie gut es sitzt, 0–1 (`scoreHue`), statt der drei Töne. */
  readonly score?: number;
  readonly title?: string;
  readonly peek?: (on: boolean) => void;
  /** 2026-11-14 — pulsiert (der Rundgang: „hier klicken"). */
  readonly pulse?: boolean;
  /** 2026-11-14 — ein Pfeil statt eines Knopfes: er zeigt auf das, was zu klicken ist (der Rundgang). */
  readonly arrow?: boolean;
  readonly data?: Readonly<Record<string, string>>;
}

export interface PillarsHandle {
  /** Die ganze Welt ins Bild. */
  fit(): void;
  /** 2026-12-18 (the map) — glide the camera so a ground box [x0, y0, x1, y1] fills the picture. */
  flyTo(box: readonly [number, number, number, number]): void;
  /** Das letzte Abspielen noch einmal („Pokaż zmiany"). */
  replay(): void;
  /** 2026-11-10 — gleitend zu einem Turm oder zur Mitte einer Spur (der geführte Weg: Schritt um Schritt). */
  glide(kind: 'place' | 'section', id: string): void;
  /**
   * 2026-11-12 — wo ein Turm (oben an seinem Schaft) oder die Mitte eines Pfades gerade im Fenster steht (Bildschirmpunkte,
   * wie getBoundingClientRect) — dorthin fliegt, was der Abschluss gebracht hat. Ausserhalb des Bildes: null.
   */
  spot(kind: 'place' | 'section' | 'home', id: string): { readonly x: number; readonly y: number } | null;
  /** 2026-12-24 (GUARDIANS-ORDER §6) — where a guardian stands on the screen now (viewport px, the middle of his figure); null: not drawn. */
  guardianSpot(tower: string): { readonly x: number; readonly y: number } | null;
  /** 2026-12-18 (r7, Part E) — whether this canvas holds a drawn frame now (connected, a backing store, a frame since it was last shown). */
  painted(): boolean;
  /** Draw now (the never-empty-stage guard). */
  redraw(): void;
  readonly frames: { count: number; ms: number[] };
  /** 2026-12-24 (MAP-USE-ORDER §4) — the ground in the picture now; whether a finger or a glide moves it. */
  view(): GroundView | null;
  moving(): boolean;
  /** 2026-12-24 (MOTION-ORDER W1) — how long the glide still takes (ms; 0: it stands). */
  flyLeft(): number;
  /** Glide to a ground point, the zoom kept. */
  slideTo(x: number, y: number): void;
  /** 2026-12-24 — the ground under a point of the stage (CSS px from its top left): the box above a thing glides clear of the two buttons. */
  groundAt(sx: number, sy: number): readonly [number, number] | null;
  /** 2026-12-24 (GUARDIANS-ORDER §4) — a tap: the guardians' moments (gathering, the light on the paths, giving way) stand at their end. */
  skip(): void;
}

/** Was beim Abspielen geschieht: der Anfang (mit den Punkten), die Punkte kommen an, Orte sind erobert, das Ende. */
export type PlayEvent =
  | { readonly kind: 'start'; readonly id: number; readonly points: number }
  | { readonly kind: 'points'; readonly id: number; readonly n: number }
  | { readonly kind: 'conquered'; readonly id: number; readonly places: readonly string[] }
  | { readonly kind: 'end'; readonly id: number; readonly skipped: boolean };

export interface PillarsProps {
  readonly scene: Scene;
  /** Breite der gezeichneten Säulen (0,4–1 des vollen Radius) — nur neu zeichnen. */
  readonly pillarWidth: number;
  /** Alle Höhen 0–1. */
  readonly heightScale: number;
  /** Die Abschnitte eines Weges, der leuchten soll (die Blase, die Navigation). */
  readonly route?: readonly string[] | null;
  /** Spätere Schritte nur blass (die Navigation, §8.3). */
  readonly faint?: readonly string[] | null;
  readonly chosen?: string | null;
  readonly t: T;
  /** Fallbacks when the layer has no `onPoint` (static uses): a tower, a road. */
  readonly onPick?: (place: string | null) => void;
  readonly onPickLane?: (section: string) => void;
  /** 2026-12-24 (order "information above the thing") — the map's one open box: hung above its thing after every draw (never clamped). */
  readonly box?: MapBoxAt | null;
  /** The arrow over the thing of the next step while its box is closed (placed the same way). */
  readonly arrow?: MapBoxAt | null;
  /** 2026-12-25 (W8, the owner) — the one next step traced on the ground (a path or a ring), written after every draw. */
  readonly trace?: MapTrace | null;
  /** 2026-12-24/25 (the owner) — at rest, the names of the towers (close up) or regions in the middle of the picture, nearest first
   *  (placed the same way; one that would cover a nearer one, the box or the arrow waits hidden). */
  readonly names?: readonly MapBoxAt[];
  /** r8 Part 1 — how far the host's controls cover the stage's edges: flights fit the free part, the tower's buttons stay clear. */
  readonly insetRef?: { readonly current: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number } };
  readonly compact?: boolean;
  /** Vollbild: die Bühne nimmt das ganze Fenster (keine eigene Höhe). */
  readonly full?: boolean;
  /**
   * 2026-11-10 (Eigentümer: „ist ein Ziel gewählt, zeigt die Karte den Weg, alles andere grau") — der Weg zum gewählten Ziel: was
   * noch zu gehen ist kräftig mit Punkten, was gegangen ist dünn und gedämpft, alles andere grau.
   */
  readonly focus?: RouteFocus | null;
  /** Die Ansicht („Co umiem", „Do odkrycia", …): nur diese Orte farbig, die anderen grau und deckend. `null`: alle. */
  readonly lit?: ReadonlySet<string> | null;
  /** Verweise in andere Welten je Ort: das Zeichen des Portals auf der Säule. */
  readonly portals?: ReadonlyMap<string, number> | null;
  /** Das Ziel („Ustaw jako cel"): eine Fahne in der Farbe des Ziels. */
  readonly goal?: string | null;
  /** 2026-11-22 (Part B, B7) — Türme mit einer offenen Zadanie der Klasse: ein Wimpel. */
  readonly tasks?: ReadonlySet<string> | null;
  /** Was sich seit dem letzten Zeigen änderte (einmal je `id`; `wmViews.ts`). */
  readonly playback?: WorldPlayback | null;
  readonly onPlayback?: (e: PlayEvent) => void;
  /**
   * 2026-11-12 (Eigentümer: „erst die Statistik, darüber die Karte; die Änderungen spielen eine halbe bis eine Sekunde, nachdem
   * die Tafel zu ist") — ANGEHALTEN: die Karte zeigt den Stand VOR dem Abspielen (unter der Tafel) und spielt erst, wenn
   * `hold` wieder false ist — dann nach `playAfter` ms.
   */
  readonly hold?: boolean;
  readonly playAfter?: number;
  /** 2026-11-24 (Klasse wählen) — Abschnitte, die die Klasse nicht sieht: grau und gestrichelt. */
  readonly hiddenLanes?: ReadonlySet<string> | null;
  /**
   * 2026-11-24 (Tryb prowadzony) — die Kamera als Ausschnitt nach jeder Änderung (die Lehrerin führt), und GEFÜHRT: die Kamera
   * kommt von aussen (`follow`), keine Eingabe, keine Knöpfe.
   */
  readonly onCamera?: (cam: SharedCam) => void;
  readonly follow?: SharedCam | null;
  readonly following?: boolean;
  /** The regions layer (`regions/rgDraw.ts`): territories, borders, names by level of detail, connectors, buildings, routes. */
  readonly regions: RegionLayer;
  /** 2026-12-22 (order C.8) — laboratory id → its stage 0–10 (`model/labStage.ts`, the kept highest); absent: every laboratory a ruin. */
  readonly labStages?: ReadonlyMap<string, number>;
  /** 2026-12-19 (owner): the hovered unit's border (from the tooltip's switch; `rgOutline.ts`), lit with a fade. */
  readonly outline?: MapOutline | null;
  /** 2026-12-18 (r7) — the light of the map, chosen by the host (shared with the 3D map): the palette, the choice, a new choice. */
  readonly palette: MapPalette;
  readonly light: MapLight;
  readonly onLight: (l: MapLight) => void;
  /**
   * 2026-12-18 (r7, Part E) — the 3D map shows: this canvas is hidden and draws nothing (camera commands only move its camera, so it
   * takes over at the same place); false again → a frame at once.
   */
  readonly paused?: boolean;
  /** What lies over the picture inside the stage (the 3D map, notices), under the stage's own buttons. */
  readonly over?: ReactNode;
  /** The "whole world" button: the host's fit (both maps); default: this map's own. */
  readonly onFit?: () => void;
  /** 2026-12-24 (GUARDIANS-ORDER §9): false — no fit and light buttons on the map (the host's travel book has them). */
  readonly tools?: boolean;
}

/** 2026-11-12 (Prompt 27) — unter dieser Nähe sind Knoten nur ein umrandeter Punkt. */
const MARKS_FULL = DEEP_FROM;

/** Was `laneStroke` als Weg zum Ziel nimmt (oder null). */
type LaneFocus = Parameters<typeof laneStroke>[1];

/** Der Stand eines Knotens aus seinen Spuren: wartet (erreicht, keine Wahl getroffen), unterwegs, gegangen, neu, gesperrt. */
type MarkState = 'locked' | 'new' | 'going' | 'done' | 'waiting';
function junctionStates(scene: Scene): Map<string, MarkState> {
  const out = new Map<string, MarkState>();
  for (const j of scene.junctions) {
    const outs = scene.lanes.filter((l) => l.fromId === j.id), ins = scene.lanes.filter((l) => l.toId === j.id);
    const walked = outs.filter((l) => l.state === 'travelled').length;
    const reached = ins.length === 0 ? j.open : ins.some((l) => l.state === 'travelled');
    out.set(j.id, !j.open ? 'locked' : outs.length > 0 && walked === outs.length ? 'done' : walked > 0 ? 'going' : reached && j.kind === 'fork' ? 'waiting' : 'new');
  }
  return out;
}

/**
 * 2026-11-12 (Prompt 27) — EIN STRICH MIT HOF: erst derselbe Pfad breiter in der Farbe des Bodens, dann der Strich. So bleibt ein Zeichen
 * ohne Füllung lesbar, wo eine Spur durch es läuft (deckend — die Karte kennt keine Durchsichtigkeit).
 */
function haloStroke(ctx: CanvasRenderingContext2D, ground: Rgb, col: Rgb, width: number, path: () => void) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); path(); ctx.strokeStyle = rgbCss(ground); ctx.lineWidth = width + 3; ctx.stroke();
  ctx.beginPath(); path(); ctx.strokeStyle = rgbCss(col); ctx.lineWidth = width; ctx.stroke();
}

/** Der Stand als Strich: halber Bogen (unterwegs), kleiner Haken (gegangen). */
function stateMark(ctx: CanvasRenderingContext2D, ground: Rgb, col: Rgb, x: number, y: number, r: number, st: MarkState) {
  if (st === 'going') haloStroke(ctx, ground, col, 2.4, () => ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2));
  if (st === 'done') {
    const q = Math.max(2, r * 0.45), cx = x + r * 0.72, cy = y + r * 0.72;
    haloStroke(ctx, ground, col, 1.6, () => { ctx.moveTo(cx - q, cy); ctx.lineTo(cx - q * 0.25, cy + q * 0.75); ctx.lineTo(cx + q, cy - q * 0.8); });
  }
}

/** 2026-11-12 — die Farben der Karte kommen aus dem Licht (Tageszeit, hell, dunkel — `wmDaylight.ts`), nicht mehr aus dem Thema der App. */
type Palette = MapPalette;

/**
 * Die Farbe einer Spur nach ihrer Strichart (auf dem Boden und für ihre Teilwege gleich) — deckend als Mischung mit dem Land
 * (wie eine Deckkraft). 2026-12-04 (Eigentümer) — gegangen liegt in der Mitte zwischen gehbar (`new`) und gesperrt; mit Ziel das
 * Gegangene in der Mitte zwischen dem Weg und dem Grau.
 */
/** 2026-12-06 — die zwei Goldtöne der gegangenen Pfade (tief für helles Land, hell für dunkles oder graues). */
const GOLD_DEEP: Rgb = [167, 125, 20];
const GOLD_BRIGHT: Rgb = [255, 214, 92];
const relLum = (c: Rgb): number => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrastOf = (a: Rgb, b: Rgb): number => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const INK_OF: Readonly<Record<'new' | 'known' | 'walked' | 'locked' | 'grey', number>> = { new: 0.28, known: 0.5, walked: 0.51, locked: 0.74, grey: 0.7 };
export function laneColour(tone: LaneStroke['tone'], pal: Palette, land: Rgb): Rgb {
  if (tone === 'route' || tone === 'current') return pal.lit;
  /*
    2026-12-06 (Eigentümer: „die gegangenen Pfade golden — man sieht, was geschafft ist, und hat das Gefühl eines Erfolgs") — GEGANGEN IST GOLD:
    deckend, von zwei Goldtönen der, der sich stärker vom Land abhebt (ein dünner Strich muss in jedem Licht zu sehen sein: hell am
    Mittag ein tiefes Gold, in der Dämmerung auf grauem Land ein helles — Kontrast mindestens 2, `app-wm-lod-check`). Die Breite bleibt die des
    Gesperrten (`LANE_QUIET`).
  */
  if (tone === 'walked') return contrastOf(GOLD_DEEP, land) >= contrastOf(GOLD_BRIGHT, land) ? GOLD_DEEP : GOLD_BRIGHT;
  if (tone === 'done') return mix(pal.lit, mix(pal.ink, land, INK_OF.grey), 0.5);
  return mix(pal.ink, land, INK_OF[tone]);
}

/** Grau in einer Ansicht, die den Ort nicht meint — deckend, nur ohne Farbe (wie im Krajobraz). */
const greyOf = (c: Rgb, pal: Palette): Rgb => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return mix([l, l, l], pal.haze, 0.45); };

/** Das Portal (Verweise in andere Welten): zwei Ringe auf der Oberseite, oben rechts — Schirmpunkte, deckend. */
function drawPortal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, pal: Palette): void {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 1.45, 0, Math.PI * 2); ctx.fillStyle = rgbCss(pal.surface); ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.32); ctx.strokeStyle = rgbCss(pal.ink); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.fillStyle = rgbCss(pal.ink); ctx.fill();
  ctx.restore();
}

/** Ein laufendes Abspielen. */
interface Playing {
  readonly pb: WorldPlayback;
  readonly sched: PlaySchedule;
  readonly t0: number;
  readonly total: number;
  readonly fresh: ReadonlySet<string>;
  readonly changed: ReadonlySet<string>;
  conqSent: boolean;
  ptsSent: boolean;
}





/** Das Schloss nach dem Typ der fehlenden Bedingung (§4.4, §10.3) — klein, in Bodeneinheiten. */
function drawLock(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, symbol: LockSymbol, colour: string, bg: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(0, 0, size * 1.05, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.lineWidth = size * 0.22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const s = size * 0.62;
  switch (symbol) {
    case 'review':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.8, -Math.PI * 0.2, Math.PI * 1.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.75, -s * 0.75); ctx.lineTo(s * 0.68, -s * 0.05); ctx.lineTo(s * 0.05, -s * 0.35); ctx.stroke();
      break;
    case 'story':
      ctx.strokeRect(-s * 0.8, -s * 0.65, s * 1.6, s * 1.3); ctx.beginPath(); ctx.moveTo(0, -s * 0.65); ctx.lineTo(0, s * 0.65); ctx.stroke();
      break;
    case 'value':
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.8, 0); ctx.closePath(); ctx.fill();
      break;
    case 'time':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.lineTo(0, 0); ctx.lineTo(s * 0.4, s * 0.2); ctx.stroke();
      break;
    case 'place':
      ctx.beginPath(); ctx.arc(0, -s * 0.25, s * 0.5, Math.PI, 0); ctx.lineTo(0, s * 0.9); ctx.closePath(); ctx.fill();
      break;
    case 'unknown':
      ctx.beginPath(); ctx.arc(0, -s * 0.25, s * 0.42, Math.PI * 1.1, Math.PI * 0.35); ctx.lineTo(0, s * 0.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, s * 0.72, s * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, -s * 0.15, s * 0.42, Math.PI, 0); ctx.stroke();
      ctx.fillRect(-s * 0.62, -s * 0.15, s * 1.24, s * 0.95);
  }
  ctx.restore();
}

interface GroundLayer {
  /** Die Bäume flach im Boden (fern) — sonst stehen sie im Bild. */
  readonly flat: boolean;
  readonly canvas: HTMLCanvasElement;
  /** Bildpunkte je Einheit. */
  readonly k: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly w: number;
  readonly h: number;
  readonly stamp: string;
}

/** 2026-12-04 — so lange nach der letzten Bewegung der Kamera gilt sie noch als bewegt (kein neues Raster, das Bild bleibt leicht). */
const MOVING_MS = 150;
/** Die Grundlage des Bodens: die längere Seite in Bildpunkten (Telefon kleiner). */
const BASE_PX = 2048;
const BASE_PX_PHONE = 1536;
/**
 * 2026-12-24 (guardians order §6, the mood) — THE SHALLOW SHELF along the coast: rings beyond the beach (world units) and how far each is
 * lifted from the sea towards the shallow colour. Drawn opaque on the screen, each ring with the sea's own gradient lifted by its share
 * (the outermost almost the sea itself), so the water slowly becomes deep with no edge and no transparency (§4.2).
 */
const SHELF: readonly (readonly [number, number])[] = [[96, 0.08], [72, 0.17], [50, 0.28], [31, 0.4], [14, 0.55]];
/** Ein Ausschnitt des Bodens: die längere Seite höchstens (Speicher der Grafik). */
const DETAIL_PX = 3072;

const HOME_MARK = '~home';

/** Eine Fahne (das Ziel) oder ein Wimpel (der jetzige Schritt) auf einer Säule — Schirmpunkte, deckend. */
function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, pal: Palette, colour: string, pennant = false): void {
  const h = 26;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgbCss(pal.surface); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.beginPath();
  if (pennant) { ctx.moveTo(x + 1, y - h); ctx.lineTo(x + 13, y - h + 5); ctx.lineTo(x + 1, y - h + 10); }
  else { ctx.moveTo(x + 1, y - h); ctx.lineTo(x + 15, y - h); ctx.lineTo(x + 11, y - h + 5.5); ctx.lineTo(x + 15, y - h + 11); ctx.lineTo(x + 1, y - h + 11); }
  ctx.closePath();
  ctx.fillStyle = colour; ctx.fill();
  ctx.strokeStyle = rgbCss(pal.surface); ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}

/** Ein fünfzackiger Stern (Schirmpunkte, deckend). */
function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, edge: string): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke();
}


/** 2026-12-18 (round 4) — the map's short tower labels (above a tower too narrow for its name on the top). */
const RG_LABEL_FONT = '600 11px system-ui, sans-serif';
/**
 * 2026-12-18 (round 5) — a tower's drawn height now (map, world units): from → to after its start, over `ms`; through its
 * discs disc by disc (`stackHeight`), then its own part. Reduced motion: at once (the view fades instead).
 */
/** Round 5: a flat tower (island, outside the focus) — a stub this high at most (world units, before the height scale). */
const RG_FLAT_H = 2.6;
/** Round 5: the terrain's reference height (world units, before the height scale): a hill this high is as high as it gets. */
const RG_RELIEF_REF = 150;
/** Round 5: reduced motion — a changed tower fades in over this long (ms). */
const RG_FADE_MS = 320;
/** A badge's shares now, counting up to the new ones. */
const rgSharesAt = (e: { readonly from: readonly [number, number, number]; readonly to: readonly [number, number, number]; readonly t0: number }, now: number): [number, number, number] => {
  const k = e.t0 === 0 ? 1 : ease((now - e.t0) / COUNT_MS);
  return [0, 1, 2].map((i) => e.from[i]! + (e.to[i]! - e.from[i]!) * k) as [number, number, number];
};

/** 2D zoom freedom relative to the old limits (the painter keeps its detail levels by scale, so both stay safe). */
const ZOOM_IN_MORE = 1.8;
const ZOOM_OUT_MORE = 0.5;
const NO_INS = { top: 0, right: 0, bottom: 0, left: 0 } as const;
/** No names above things (the default). */
export const NO_NAMES: readonly MapBoxAt[] = [];

export const WorldPillars = forwardRef<PillarsHandle, PillarsProps>(function WorldPillars(props, ref) {
  const { scene, pillarWidth, heightScale, route = null, faint = null, chosen = null, t, onPick, onPickLane, box = null, arrow = null, trace = null, names = NO_NAMES, compact = false, full = false,
    lit = null, portals = null, goal = null, tasks = null, playback = null, onPlayback, focus = null, hold = false, playAfter = 0, hiddenLanes = null, onCamera, follow = null, following = false, regions,
    palette, light, onLight, paused = false, over = null, onFit, insetRef, outline = null, labStages, tools = true } = props;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  /* 2026-12-22 (order C.8) — the laboratories are drawn by `labMark.ts` (one symbol, three states: ruin, being built, finished; no
     seals, no defenders); the layer's other marks stay `drawMarks`'s. */
  const drawLayer = useMemo((): RegionLayer => (regions.buildings.some((b) => b.kind === 'lab') ? { ...regions, buildings: regions.buildings.filter((b) => b.kind !== 'lab') } : regions), [regions]);
  const labMarks = useMemo(() => regions.buildings.filter((b) => b.kind === 'lab'), [regions]);
  const onCameraRef = useRef(onCamera);
  onCameraRef.current = onCamera;
  const followingRef = useRef(following);
  followingRef.current = following;
  const motion = useMotion();
  const boxRef = useRef<HTMLDivElement | null>(null);
  /* Das Abspielen (Zeitplan, Anfang) und was zuletzt abgespielt wurde („Pokaż zmiany"). */
  const playRef = useRef<Playing | null>(null);
  const lastPb = useRef<WorldPlayback | null>(null);
  const playedId = useRef(0);
  const playRaf = useRef(0);
  const onPlaybackRef = useRef(onPlayback);
  onPlaybackRef.current = onPlayback;
  /* Das Raster der gezeichneten Säulen (Treffen, verdeckte Namen). */
  const gridRef = useRef<PickGrid | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxNow = useRef<readonly (MapBoxAt | null)[]>([]);
  boxNow.current = [box, arrow, ...names];
  const traceNow = useRef<MapTrace | null>(null);
  traceNow.current = trace;
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  /* Die Scheiben der Welt (Säulen und Haus) — für Einpassen und Zoomgrenze. */
  const disks = useMemo(() => [...scene.places.map((p) => ({ x: p.x, y: p.y, r: p.r })), ...(scene.home === null ? [] : [scene.home])], [scene]);
  /* Step 3 §2.8 — eingepasst nach der gedrehten, geneigten Gestalt (nicht nach einem Kreis). */
  const fitCam = useCallback((w: number, h: number, rot = -20, fore = FORE_FIRST): WorldCam => fitViewIn(disks, w, h, rot, fore, insetRef?.current ?? NO_INS), [disks, insetRef]);
  /** 2026-12-26 — the scale at which the whole world just fits (the guardians: nobody stands on that overview). */
  const wholeS = useMemo(() => (size.w === 0 ? 1 : fitCam(size.w, size.h).s), [fitCam, size.w, size.h]);
  /* Auf einem schmalen Schirm folgt die Höhe des Bildes der Gestalt der Welt (sonst bliebe es halb leer). */
  /* 2026-11-24 (Tryb prowadzony) — geführt füllt das Bild die Ansicht der Klasse (follow.css). */
  const narrow = !full && !following && size.w > 0 && size.w < 640;
  const stageH = narrow ? stageHeightFor(disks, size.w, -20, FORE_FIRST, 260, Math.round(window.innerHeight * 0.75)) : null;
  const zoomMax = useRef(40);
  /* r8 follow-up: more room both ways than before — closer (a tower may fill most of the picture) and further out. */
  zoomMax.current = size.w === 0 ? 40 : maxZoom(disks, pillarWidth, size.w, size.h) * ZOOM_IN_MORE;
  /* 2026-12-04 — und höchstens so weit hinaus, dass die ganze Welt gut das halbe Bild füllt (`wmLod.ts`). */
  const zoomMin = useRef(0.01);
  zoomMin.current = size.w === 0 ? 0.01 : Math.min(zoomMax.current, minZoom(scene.extent.radius, size.w, size.h) * ZOOM_OUT_MORE);
  /* Wann sich die Kamera zuletzt bewegte (solange sie sich bewegt: kein neues Raster des Bodens). */
  const camAt = useRef(0);
  /* Ein Telefon (grobe Zeiger, kleiner Schirm): die Auflösung des Bildes bei grossen Welten begrenzt. */
  const phone = useMemo(() => { try { return window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820; } catch { return false; } }, []);
  const camRef = useRef<WorldCam | null>(null);
  const groundRef = useRef<{ base: GroundLayer | null; detail: GroundLayer | null }>({ base: null, detail: null });
  const drawnRef = useRef<DrawnPillar[]>([]);
  /* 2026-12-18 — the map: where its buildings stand on the screen (for taps). */
  const buildingsRef = useRef<{ readonly id: string; readonly box: ScreenBox; readonly pick: boolean }[]>([]);
  /** 2026-12-19 (map round 3) — where the hubs stand on the screen (hover and taps). */
  const hubsRef = useRef<{ readonly key: string; readonly box: ScreenBox }[]>([]);
  /*
    2026-12-18 (round 4) — the map: per tower its animated height factor (from → to, starting at t0, staggered), the
    badges' shown shares counting up after a change, the regions whose conquered share just rose (a short pulse), and where the
    badges stand (taps, hover). One scalar per tower per frame; nothing else moves.
  */
  /* The height animation (round 5 rules, `wmRenderer.ts`) and the pillars as drawn (picking, label boxes). */
  const growRef = useRef(120);
  const rgAnim = useRef(new HeightAnimator(stackHeight, ease, (d) => growMs(d, growRef.current), staggerMs, RG_FADE_MS));
  const picked = useRef(new PickedPillars());
  /* Round 5: where the region view's things stand on the screen (hover and taps), the last hovered one, the helpers' start. */
  const rgHits = useRef<{ routes: RouteHits | null; conns: { key: string; x: number; y: number; r: number }[] }>({ routes: null, conns: [] });
  const rgHover = useRef<string>('');
  /* 2026-12-19 (owner): no names on the map (the one label is MapView's tooltip); the hovered unit's outline and the one fading out. */
  const olRef = useRef<{ now: MapOutline | null; t0: number; was: MapOutline | null; t1: number }>({ now: null, t0: -1e9, was: null, t1: -1e9 });
  if ((olRef.current.now?.key ?? '') !== (outline?.key ?? '')) {
    const tn = typeof performance === 'undefined' ? 0 : performance.now();
    olRef.current = { now: outline, t0: tn, was: olRef.current.now, t1: tn };
  }
  const rgCount = useRef(new Map<string, { from: readonly [number, number, number]; to: readonly [number, number, number]; t0: number }>());
  const rgPulse = useRef(new Map<string, number>());
  /*
    2026-12-24 (GUARDIANS-ORDER §3, §4, §6, §7) — THE GUARDIANS AND THE PEOPLE on the simple map: the same model as the 3D map's
    (`map3d/m3Guardians.ts`: who stands where, the gathering, the light on the paths, giving way; `m3Walkers.ts`: the people of the
    stories), drawn flat here (`regions/rgGuardians.ts`). A person stands still at her place (the simple map moves nobody along a
    way); only her sign says something (a bubble: one can talk to her; a lock: not yet). Where each stood is kept for taps.
  */
  const guardians = useMemo(() => guardiansFor(regions, scene, scene.places.map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r * pillarWidth,
    height: (pillarHeight(p.own, p.conquered) + Math.min(p.discs.length, DISC_MAX) * DISC_H) * heightScale })), undefined), [regions, scene, pillarWidth, heightScale]);
  const guards = useRef(new GuardianFrame());
  /** 2026-12-26 — won, but not fully yet (the learner's own map only): the empty star over the banner (`m3Banner.starOf`). */
  const starOpen = (q: ScenePlace | undefined): boolean => q !== undefined && regions.circles !== undefined && starOf(q) === 'open';
  const guardPole = useRef<HandPole>({ x: 0, y: 0, base: 0, P: 1 });
  const talks = useRef(new TalkTrack());
  const guardHits = useRef<(LifeSpot & { tower: string; i: number; fx: number; fy: number; tx: number; ty: number; h: number })[]>([]);
  const guardHitsN = useRef(0);
  const people = useMemo(() => {
    const at = new Set(scene.places.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
    const focusKey = regions.hubs?.find((h) => h.focused)?.key ?? null;
    return walkersOf((regions.wanderers ?? regions.routes).filter((r) => r.talk !== undefined), (x, y) => at.has(`${Math.round(x)},${Math.round(y)}`), null, phone ? 'phone' : 'desktop',
      storyHere(regions, scene, undefined, focusKey));
  }, [regions, scene, phone]);
  const peopleHits = useRef<{ id: string; fx: number; fy: number; tx: number; ty: number; top: number }[]>([]);
  const badgesRef = useRef<{ readonly key: string; readonly box: ScreenBox }[]>([]);
  const discsRef = useRef<DrawnDiscs[]>([]);
  const [hoverLane, setHoverLane] = useState<string | null>(null);
  /* 2026-12-04 — der Turm unter der Maus: nur er (und der gewählte) trägt die Namen seiner Scheiben. */
  const [hoverPlace, setHoverPlace] = useState<string | null>(null);
  /* 2026-11-12 (Prompt 27) — ein Knoten unter der Maus („j:<Knoten>"): er wird laut. */
  const [hoverMark, setHoverMark] = useState<string | null>(null);
  const markStates = useMemo(() => junctionStates(scene), [scene]);
  /* 2026-11-10 — wohin ein Klick auf eine Scheibe flog: der Weg zurück (die letzten Türme). */
  const frames = useRef<{ count: number; ms: number[] }>({ count: 0, ms: [] });
  const raf = useRef(0);
  const [cam, setCamState] = useState<WorldCam | null>(camRef.current);
  const followRaf = useRef(0);
  const followCamRef = useRef(follow);
  followCamRef.current = follow;

  /* Grösse und Farben (hell / dunkel). */
  useEffect(() => {
    const el = boxRef.current;
    if (el === null) return undefined;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => { ro.disconnect(); };
  }, []);
  /* 2026-11-12 — DAS LICHT: chosen by the host (r7: shared with the 3D map); here only its menu. */
  const [lightMenu, setLightMenu] = useState(false);
  const setLight = (l: MapLight) => { onLight(l); setLightMenu(false); };

  const sizeRef = useRef(size);
  sizeRef.current = size;
  const setCam = useCallback((c: WorldCam, by?: 'follow') => {
    /* Geführt bestimmt nur die Lehrerin die Kamera (kein Einpassen, kein Gleiten zum eigenen nächsten Schritt). */
    if (followingRef.current && by !== 'follow' && camRef.current !== null && followCamRef.current !== null) return;
    /* Geführt gilt die Grenze hinaus nicht: der Ausschnitt der Lehrerin bleibt ganz, auch auf einem kleinen Schirm. */
    const next = { ...c, fore: Math.max(FORE_LOW, Math.min(FORE_HIGH, c.fore)), s: Math.max(by === 'follow' ? 0.002 : zoomMin.current, Math.min(zoomMax.current, c.s)) };
    camAt.current = performance.now();
    camRef.current = next;
    setCamState(next);
    /* Geführt: die eigene gemerkte Kamera bleibt, wie sie war (nach der Stunde ist man, wo man war). */
    if (followingRef.current) return;
    /* Paused: the 3D map reports the camera. */
    const sz = sizeRef.current;
    if (!pausedRef.current && onCameraRef.current !== undefined && sz.w > 0 && sz.h > 0) onCameraRef.current({ cx: next.cx, cy: next.cy, rot: next.rot, fore: next.fore, spanW: sz.w / next.s, spanH: sz.h / next.s });
  }, []);
  /* 2026-11-24 (Tryb prowadzony) — die Kamera von aussen: derselbe Ausschnitt wie bei der Lehrerin, so gross wie dieses Bild erlaubt. */
  useEffect(() => {
    if (follow === null || size.w === 0 || size.h === 0) return;
    const was = camRef.current;
    const want = { cx: follow.cx, cy: follow.cy, rot: follow.rot, fore: follow.fore, s: zoomFor(follow, size.w, size.h) };
    if (was === null || motion !== 'full' || pausedRef.current) { setCam(want, 'follow'); return; }
    cancelAnimationFrame(followRaf.current);
    const t0 = performance.now();
    const tick = () => {
      const k = easeInOut(Math.min(1, (performance.now() - t0) / 450));
      setCam({ cx: was.cx + (want.cx - was.cx) * k, cy: was.cy + (want.cy - was.cy) * k, rot: was.rot + (want.rot - was.rot) * k, fore: was.fore + (want.fore - was.fore) * k, s: was.s * Math.pow(want.s / was.s, k) }, 'follow');
      if (k < 1) followRaf.current = requestAnimationFrame(tick);
    };
    followRaf.current = requestAnimationFrame(tick);
  }, [follow, size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancelAnimationFrame(followRaf.current), []);

  /* 2026-12-18 — the map: a flight asked for before the size was known starts there. */
  const pendingFly = useRef<readonly [number, number, number, number] | null>(null);
  useEffect(() => {
    if (size.w === 0 || camRef.current !== null) return;
    const box = pendingFly.current;
    pendingFly.current = null;
    if (box === null) { setCam(fitCam(size.w, size.h)); return; }
    const want = fitViewIn([{ x: box[0], y: box[1], r: 0 }, { x: box[2], y: box[1], r: 0 }, { x: box[0], y: box[3], r: 0 }, { x: box[2], y: box[3], r: 0 }], size.w, size.h, -20, FORE_FIRST, insetRef?.current ?? NO_INS);
    setCam({ ...fitCam(size.w, size.h), cx: want.cx, cy: want.cy, s: want.s });
  }, [size, fitCam, setCam]);

  /*
    2026-11-10 (Eigentümer: „ein Klick auf eine Scheibe gleitet dorthin, kein Sprung"; „die Kamera fährt zum ersten Schritt, dann
    zum zweiten") — DIE KAMERA GLEITET (0,7 s; ohne Bewegung: gleich dort). Jede Eingabe hält sie an.
  */
  const glideRaf = useRef(0);
  /** Until when a glide moves the camera (ms, performance.now) — `moving`. */
  const glideUntil = useRef(0);
  /** Where the running glide goes (null: none) — a tap puts the camera there at once. */
  const glideWant = useRef<WorldCam | null>(null);
  const glideTo = useCallback((cx: number, cy: number, s?: number) => {
    const c = camRef.current;
    if (c === null) return;
    cancelAnimationFrame(glideRaf.current);
    const want = { ...c, cx, cy, s: Math.max(zoomMin.current, Math.min(zoomMax.current, s ?? c.s)) };
    /* Paused (the 3D map shows): straight there, no frames. */
    if (motion !== 'full' || pausedRef.current) { setCam(want); return; }
    const t0 = performance.now();
    /* 2026-12-24 (MOTION-ORDER W1) — 700 ms nearby, never more than 900 ms (by how far it goes and how much the zoom changes). */
    const far = Math.hypot(want.cx - c.cx, want.cy - c.cy) * Math.min(c.s, want.s) / Math.max(1, Math.min(size.w, size.h)) + Math.abs(Math.log(want.s / Math.max(1e-6, c.s)));
    const MS = Math.round(700 + 200 * Math.min(1, far / 3));
    glideUntil.current = t0 + MS;
    glideWant.current = want;
    const from = c;
    const tick = () => {
      const k = easeInOut(Math.min(1, (performance.now() - t0) / MS));
      setCam({ ...from, cx: from.cx + (want.cx - from.cx) * k, cy: from.cy + (want.cy - from.cy) * k, s: from.s * Math.pow(want.s / from.s, k) });
      if (k < 1) glideRaf.current = requestAnimationFrame(tick); else glideWant.current = null;
    };
    glideRaf.current = requestAnimationFrame(tick);
  }, [motion, setCam, size.w, size.h]);
  useEffect(() => () => cancelAnimationFrame(glideRaf.current), []);
  const glidePlace = useCallback((id: string) => {
    const p = scene.byId.get(id);
    const c = camRef.current;
    if (p !== undefined && c !== null) glideTo(p.x, p.y, Math.max(c.s, 1.1));
  }, [scene, glideTo]);
  const glideSection = useCallback((id: string) => {
    const l = scene.lanes.find((x) => x.section === id);
    if (l === undefined) return;
    const m = along(l.points, 0.5);
    glideTo(m.x, m.y);
  }, [scene, glideTo]);

  /* Die Striche der Spuren hängen am Stand, am Ziel und an der Wahl für eine Klasse — einmal gerechnet, nicht je Bild. */
  const strokeOf = (l: SceneLane, f: LaneFocus, shown?: ReadonlySet<string>): LaneStroke =>
    hiddenLanes == null ? (regions.dimLanes !== null && f === null && l.sections.length > 0 && l.sections.every((id) => regions.dimLanes!.has(id)) && (shown === undefined || !laneOn(l, shown))
      ? { width: 0.85, dash: [], tone: 'grey', dots: false } : laneStroke(l, f, shown))
      /* Im Wahlmodus für eine Klasse: sichtbar = kräftig und durchgezogen, ausgeblendet = dünn, grau, gestrichelt — klar zu unterscheiden. */
      : l.sections.length > 0 && l.sections.every((id) => hiddenLanes.has(id)) ? { width: 1.2, dash: [2, 3.5], tone: 'grey', dots: false }
        : { width: 3, dash: [], tone: 'walked', dots: false };
  const laneStrokes = useMemo(() => scene.lanes.map((l) => strokeOf(l, focus)), [scene, focus, hiddenLanes, regions]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Je Strichart ein Schlüssel (dieselbe Art: derselbe Pfad im Bild). */
  const strokeKeys = useMemo(() => laneStrokes.map((k) => `${k.tone}|${k.width}|${k.dash.join(',')}`), [laneStrokes]);
  /* Umsteigeorte: deutlich nur, wo gerade ein offener Weg beginnt, der Neues bringt — je Stand einmal (fern zählen Vertiefungen nicht, sie sind dann nicht zu sehen). */
  const hubSets = useMemo(() => {
    const of = (withDeep: boolean): ReadonlySet<string> => {
      const strokes = scene.lanes.map((l, i) => ({ l, k: laneStrokes[i] })).filter((x) => withDeep || !x.l.deep);
      const hubs = new Set(strokes.filter((x) => x.k.tone === 'new' || x.k.tone === 'route' || x.k.tone === 'current').map((x) => x.l.fromId));
      return hubs;
    };
    return { near: of(true), far: of(false) };
  }, [scene, laneStrokes]);
  /* 2026-12-04 — die Spuren vorgerechnet: Punkte mit Rand, Rahmen, das Raster ihrer Strecken (`wmLod.ts`). */
  const lanesIx = useMemo(() => laneIndex(scene.lanes, pillarWidth), [scene, pillarWidth]);
  const loopLanes = useMemo(() => new Set(scene.loops.map((l) => l.section)), [scene]);
  /* Die Farben je Ort (Oberseite, Mantel, leiser Ring) als fertige Zeichenketten, solange Licht, Stand und Ferne gleich bleiben. */
  const colours = useRef(new Map<string, { readonly pal: string; readonly grey: boolean; readonly held: boolean; readonly sat: number; readonly farQ: number; readonly from: Rgb; readonly top: Rgb; readonly side: Rgb; readonly topCss: string; readonly sideCss: string; readonly restCss: string }>());
  /* Die Insel und ihre Bäume: einmal je Gestalt — immer die der ganzen Welt (2026-11-22: auch, wenn nur ein Ausschnitt gezeichnet ist). */
  const island = useMemo(() => islandOf(scene.ground), [scene.ground]);
  /* 2026-12-24 (guardians order §6, the mood): the coast's discs, for the shallow shelf. */
  const shelfDiscs = useMemo(() => coastDiscs(island.land), [island]);
  /* The sea and its shelf are painted at a quarter of the size and drawn up smoothly (cheap, and the shelf's steps melt into one gradient). */
  const seaRef = useRef<HTMLCanvasElement | null>(null);
  const sceneId = useRef(0);
  const lastScene = useRef<Scene | null>(null);
  if (lastScene.current !== scene) {
    /* 2026-12-18 — the map: a new scene with the same ground (a new state, a chosen tower) keeps the raster. */
    const sameGround = lastScene.current !== null && lastScene.current.ground === scene.ground && lastScene.current.extent === scene.extent && lastScene.current.blocks === scene.blocks;
    lastScene.current = scene;
    if (!sameGround) { sceneId.current += 1; groundRef.current = { base: null, detail: null }; }
  }
  /* 2026-12-04 — der Boden hängt nur an Gestalt, Licht und ob ein Ziel gewählt ist (dann grau); die Spuren liegen nicht mehr darin. */
  /* 2026-12-18 — the map: its tints are in the ground (a new tint, a new raster); per border the size of its parent and its box. */
  const rgTint = useMemo(() => tintKey(regions), [regions]);
  const rgEdge = useMemo(() => {
    const radius = new Map(regions.areas.map((a) => [a.key, a.radius] as const));
    const boxes: ScreenBox[] = regions.edges.map((e) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < e.points.length; i += 2) { x0 = Math.min(x0, e.points[i]); x1 = Math.max(x1, e.points[i]); y0 = Math.min(y0, e.points[i + 1]); y1 = Math.max(y1, e.points[i + 1]); } return [x0, y0, x1, y1]; });
    return { parentR: regions.edges.map((e) => (e.parent === null ? Infinity : radius.get(e.parent) ?? Infinity)), boxes };
  }, [regions]);
  /*
    2026-12-18 (round 5) — the map: THE TERRAIN OF EFFORT — per tower a hill as high as its classic height (own part +
    discs, the same numbers the pillars grow to), in the ground; a new terrain only when a height changes (a new key).
  */
  const rgReliefOn = regions.relief;
  const rgRelief: ReliefGrid | null = useMemo(() => {
    if (!rgReliefOn) return null;
    const e = scene.extent;
    const pts = scene.places.map((p) => ({ x: p.x, y: p.y, h: (pillarHeight(p.own, p.conquered) + Math.min(p.discs.length, DISC_MAX) * DISC_H) * heightScale }));
    return reliefOf(pts, [e.cx - e.radius - 40, e.cy - e.radius - 40, e.cx + e.radius + 40, e.cy + e.radius + 40], RG_RELIEF_REF * heightScale);
  }, [rgReliefOn, scene, heightScale]);
  const groundStamp = (pal: Palette): string => `${sceneId.current}:${pal.key}:${rgTint}:${rgRelief?.key ?? ''}`;
  /* Ein neuer Ausschnitt des Bodens wartet, bis die Kamera stillsteht. */
  const groundTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(groundTimer.current), []);

  /** Ein Stück des Bodens (Welt x0…x1, y0…y1) mit k Bildpunkten je Einheit; `css`: Einheiten je Bildpunkt des Schirms (Striche). */
  const rasterGround = (x0: number, y0: number, x1: number, y1: number, k: number, css: number, flat: boolean, pal: Palette, reuse: HTMLCanvasElement | null): GroundLayer | null => {
    if (!(x1 > x0 && y1 > y0 && k > 0)) return null;
    const cw = Math.max(1, Math.ceil((x1 - x0) * k)), ch = Math.max(1, Math.ceil((y1 - y0) * k));
    const canvas = reuse ?? document.createElement('canvas');
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const g = canvas.getContext('2d');
    if (g === null) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cw, ch);
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    const px = css;
    /* Das Wasser, der Strand, das Land (die Insel folgt der Gestalt der Welt) und die Bäume. The ground is never greyed (a focus fades towers per frame; no new raster, no pop). */
    const land = pal.land;
    /* 2026-11-12 — das Wasser malt der Boden nicht (sonst stünde sein Rechteck im Verlauf des Lichts): darunter liegen Himmel und Sonne. */
    /*
      2026-11-22 (C2, gemessen: ein Wechsel des Ausschnitts auf 600 Türmen verbrachte ~85 % in `fill`) — Land, Strand, Schatten und
      Kronen je als EIN Pfad aus allen Kreisen (eine Farbe, deckend: dasselbe Bild), nur was im gerasterten Ausschnitt liegt.
    */
    const inRaster = (x: number, y: number, r: number) => x + r >= x0 && x - r <= x1 && y + r >= y0 && y - r <= y1;
    const discs = (list: readonly (readonly [number, number, number])[], grow: number) => {
      g.beginPath();
      for (const d of list) { const r = d[2] + grow; if (!inRaster(d[0], d[1], r)) continue; g.moveTo(d[0] + r, d[1]); g.arc(d[0], d[1], r, 0, Math.PI * 2); }
      g.fill();
    };
    g.fillStyle = rgbCss(pal.sand);
    discs(island.land, BEACH);
    g.fillStyle = rgbCss(land);
    discs(island.land, 0);
    /* 2026-12-18 — the map: the tints of its territories, on the land, under the trees. */
    paintTints(g, regions, pal, island.land, (c) => c);
    if (rgRelief !== null) paintRelief(g, rgRelief, pal, island.land, px);
    /* Bäume: nah stehen sie aufrecht (im Bild, mit den Säulen); auf dem Boden nur ihr Schatten — fern die flache Krone. */
    /* 2026-12-24 (guardians order §6, the mood): LONG SOFT SHADOWS — each tree's shadow stretched away from the sun (longer when it is
       low: `pal.shadow`), a faint wider rim under a darker core. */
    const shL = Math.hypot(pal.shadow.dx, pal.shadow.dy), shA = Math.atan2(pal.shadow.dy, pal.shadow.dx), shU = [pal.shadow.dx / Math.max(shL, 1e-6), pal.shadow.dy / Math.max(shL, 1e-6)] as const;
    const shades = (grow: number) => {
      g.beginPath();
      for (const [tx, ty, ts] of island.trees) {
        const major = ts * (0.85 + 1.5 * shL) + grow * ts, minor = ts * 0.62 + grow * ts, off = major - ts * 0.55;
        const sx = tx + shU[0] * off, sy = ty + shU[1] * off;
        if (!inRaster(sx, sy, major)) continue;
        g.moveTo(sx + major * Math.cos(shA), sy + major * Math.sin(shA)); g.ellipse(sx, sy, major, minor, shA, 0, Math.PI * 2);
      }
      g.fill();
    };
    const shadeC = mix(pal.treeShade, pal.land, flat ? 0 : 0.45);
    g.fillStyle = rgbCss(mix(shadeC, pal.land, 0.55));
    shades(0.22);
    g.fillStyle = rgbCss(mix(shadeC, pal.land, 0.12));
    shades(0);
    if (flat) {
      g.fillStyle = rgbCss(pal.tree);
      g.beginPath();
      for (const [tx, ty, ts] of island.trees) { if (!inRaster(tx, ty, ts)) continue; g.moveTo(tx + ts * 0.86, ty); g.arc(tx, ty, ts * 0.86, 0, Math.PI * 2); }
      g.fill();
    }
    /* Scheiben der Blöcke, knapp über dem Boden. */
    for (const b of scene.blocks) {
      if (!inRaster(b.x, b.y, b.r)) continue;
      g.fillStyle = rgbCss(pal.floorDeep);
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = rgbCss(pal.casing); g.lineWidth = 2 * px; g.stroke();
    }
    /*
      2026-12-04 — DIE SPUREN, Umsteigeringe und das Haus liegen nicht mehr im Boden: der Zeichner zieht sie je Bild in Bildpunkten
      (ein Raster gab ihnen die Breite des Zooms, in dem es entstand — nach dem Zoomen erst zu dick oder zu dünn, dann ein Sprung).
    */
    return { canvas, k, x0, y0, x1, y1, w: cw, h: ch, stamp: groundStamp(pal), flat };
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const c = camRef.current;
    const pal = palette;
    /* Paused (the 3D map shows) or not on the page: nothing to draw. */
    if (canvas === null || c === null || size.w === 0 || pausedRef.current || !canvas.isConnected) return;
    const t0 = performance.now();
    const dpr = canvasDpr(window.devicePixelRatio, phone, scene.places.length);
    if (canvas.width !== Math.round(size.w * dpr) || canvas.height !== Math.round(size.h * dpr)) { canvas.width = Math.round(size.w * dpr); canvas.height = Math.round(size.h * dpr); }
    const octx = canvas.getContext('2d');
    if (octx === null) return;
    const ctx = octx;
    const v = viewOf(c, size.w, size.h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* Ringsum Wasser (die Insel liegt darin) — oben spiegelt sich der Himmel, von der Seite der Sonne (des Mondes) ein Schein. */
    /* Deckend (§4.2): ein Verlauf von der Seite der Sonne oben (Himmel + Schein) zum Wasser unten auf der anderen Seite. */
    const gx = size.w * (0.04 + 0.92 * pal.glow.x);
    const seaStops = [mix(mix(pal.water, pal.sky, 0.55), pal.glow.colour, Math.min(0.6, pal.glow.a * 1.4)), pal.water, mix(pal.water, pal.ink, pal.dark ? 0.04 : 0.06)] as const;
    /* 2026-12-24 (guardians order §6, the mood): with the shallow shelf (SHELF) from the coast's discs — a world circle is an upright
       ellipse on the screen (the view's foreshortening); off-screen discs skipped; painted small (seaRef) and drawn up smoothly. */
    const sc = seaRef.current ?? (seaRef.current = document.createElement('canvas'));
    const SW = Math.max(1, Math.ceil(size.w / 4)), SH = Math.max(1, Math.ceil(size.h / 4));
    if (sc.width !== SW || sc.height !== SH) { sc.width = SW; sc.height = SH; }
    const sg = sc.getContext('2d');
    const seaOn = (g2: CanvasRenderingContext2D, k: number, sh: Rgb) => {
      const gr = g2.createLinearGradient(gx, 0, size.w - gx, size.h);
      seaStops.forEach((c, i) => gr.addColorStop(i / 2, rgbCss(k > 0 ? mix(c, sh, k) : c)));
      return gr;
    };
    /* Shallow water: lighter than the sea, a little towards the sand and turquoise (the dark look: a lifted sea-green). */
    const shallow = pal.dark ? mix(mix(pal.water, pal.sand, 0.3), [74, 124, 132] as Rgb, 0.45) : mix(mix(pal.water, pal.sand, 0.3), [222, 243, 240] as Rgb, 0.5);
    if (sg !== null) {
      sg.setTransform(SW / size.w, 0, 0, SH / size.h, 0, 0);
      sg.fillStyle = seaOn(sg, 0, shallow);
      sg.fillRect(0, 0, size.w, size.h);
      if (shelfDiscs.length > 0) for (const [grow, k] of SHELF) {
        sg.fillStyle = seaOn(sg, k, shallow);
        sg.beginPath();
        for (const d of shelfDiscs) {
          const r = (d[2] + BEACH + grow) * v.s, ry = r * v.fore, [sx, sy] = toScr(v, d[0], d[1], 0);
          if (sx + r < 0 || sx - r > size.w || sy + ry < 0 || sy - ry > size.h) continue;
          sg.moveTo(sx + r, sy); sg.ellipse(sx, sy, r, ry, 0, 0, Math.PI * 2);
        }
        sg.fill();
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(sc, 0, 0, size.w, size.h);
    } else {
      ctx.fillStyle = seaOn(ctx, 0, shallow);
      ctx.fillRect(0, 0, size.w, size.h);
    }

    /*
      2026-12-04 — DER BODEN: die Grundlage über die ganze Welt (einmal je Stand und Licht, immer da); ist sie zu grob für das Bild
      oder stehen die Bäume aufrecht, in Ruhe dazu ein schärferer Ausschnitt. Bewegt sich die Kamera, wird nie gerastert: es gilt,
      was das Bild deckt (der alte Ausschnitt oder die Grundlage), und kurz nach dem Stillstand kommt der neue.
    */
    const gs = groundRef.current;
    const stamp = groundStamp(pal);
    const moving = performance.now() - camAt.current < MOVING_MS;
    /* Was in Bewegung wegblieb (ein schärferer Boden, die Namen der Scheiben), kommt kurz nach dem Stillstand: ein Bild mehr. */
    let settleLater = false;
    const flatNow = v.s * TREE_SIZE < TREE_UPRIGHT;
    if (gs.base === null || gs.base.stamp !== stamp) {
      const b = baseRaster(scene.extent, 140, phone ? BASE_PX_PHONE : BASE_PX);
      gs.base = rasterGround(b.x0, b.y0, b.x1, b.y1, b.k, 1 / Math.max(b.k, 1e-6), true, pal, gs.base?.canvas ?? null);
      gs.detail = null;
    }
    /* Was vom Boden im Bild liegt — nie mehr als die Welt (am Rand ist ringsum Wasser, das niemand rastert). */
    const view0 = groundView(v, size.w, size.h, 8);
    const ext = scene.extent;
    const seen = {
      x0: Math.max(ext.cx - ext.radius - 140, view0.x0), y0: Math.max(ext.cy - ext.radius - 140, view0.y0),
      x1: Math.min(ext.cx + ext.radius + 140, view0.x1), y1: Math.min(ext.cy + ext.radius + 140, view0.y1)
    };
    const covers = (l: GroundLayer) => seen.x0 >= l.x0 - 1 && seen.y0 >= l.y0 - 1 && seen.x1 <= l.x1 + 1 && seen.y1 <= l.y1 + 1;
    let gl: GroundLayer | null = gs.base;
    let groundKind = 'base';
    if (gs.base !== null && seen.x1 > seen.x0 && seen.y1 > seen.y0 && (wantsDetail(gs.base.k, v.s, dpr) || !flatNow)) {
      const d0 = gs.detail;
      const stale = (layer: GroundLayer) => layer.stamp !== stamp || layer.flat !== flatNow;
      const fits = d0 !== null && !stale(d0) && detailFits(d0, seen, v.s, dpr);
      if (!fits && !moving) {
        /* Der Ausschnitt: was im Bild liegt, ringsum ein Viertel mehr (kleine Verschiebungen brauchen keinen neuen), nie über die Welt hinaus. */
        const e = scene.extent;
        const mx = (seen.x1 - seen.x0) * 0.25, my = (seen.y1 - seen.y0) * 0.25;
        const x0 = Math.max(e.cx - e.radius - 140, seen.x0 - mx), x1 = Math.min(e.cx + e.radius + 140, seen.x1 + mx);
        const y0 = Math.max(e.cy - e.radius - 140, seen.y0 - my), y1 = Math.min(e.cy + e.radius + 140, seen.y1 + my);
        const k = Math.min(v.s * dpr, DETAIL_PX / Math.max(1, x1 - x0, y1 - y0));
        if (k > gs.base.k * 1.05 || !flatNow) gs.detail = rasterGround(x0, y0, x1, y1, k, 1 / v.s, flatNow, pal, d0?.canvas ?? null);
      } else if (!fits) settleLater = true;
      const d1 = gs.detail;
      if (d1 !== null && d1.stamp === stamp && covers(d1)) { gl = d1; groundKind = fits || !moving ? 'detail' : 'stale'; }
    }
    if (gl !== null) {
      /* Weltpunkt (u/k + x0, v/k + y0) → Schirm: eine affine Abbildung. */
      const a = (v.s * v.ca) / gl.k, cc = (-v.s * v.sa) / gl.k;
      const b = (-v.s * v.fore * v.sa) / gl.k, d = (-v.s * v.fore * v.ca) / gl.k;
      const dx = gl.x0 - v.cx, dy = gl.y0 - v.cy;
      const e = v.ox + v.s * (v.ca * dx - v.sa * dy), f = v.oy - v.s * v.fore * (v.sa * dx + v.ca * dy);
      ctx.setTransform(a * dpr, b * dpr, cc * dpr, d * dpr, e * dpr, f * dpr);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(gl.canvas, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    canvas.dataset.wmGround = groundKind;
    /* 2026-12-18 — the map: borders (by level of detail), Start's roads and the lens line, on the ground. */
    {
      const gv = groundView(v, size.w, size.h, 24);
      canvas.dataset.wmRgBorders = String(drawBorders(ctx, v, regions, rgEdge.parentR, rgEdge.boxes, [gv.x0, gv.y0, gv.x1, gv.y1], pal));
      drawRoads(ctx, v, regions, pal);
      /* 2026-12-19 (owner): the hovered unit's border lit (fading in, the previous one fading out). */
      const ol = olRef.current, tn = performance.now(), fd = motion !== 'off';
      if (ol.was !== null) drawOutline(ctx, v, ol.was.lines, 1 - outlineAlpha(tn - ol.t1, fd), pal);
      if (ol.now !== null) drawOutline(ctx, v, ol.now.lines, outlineAlpha(tn - ol.t0, fd), pal);
      canvas.dataset.wmRgOutline = ol.now === null ? '' : `${ol.now.key}:${ol.now.lines.length}`;
    }

    /*
      2026-11-10 (Eigentümer: „keine Farbe je Erzählung; Farbe nur für den Stand und den gewählten Weg") — DIE SPUREN nach ihrem
      Stand (`laneStroke`); mit gewähltem Ziel der offene Weg in der Farbe des Weges, der jetzige Schritt kräftiger, das Gegangene
      dünn, alles andere grau. Je Spur ein Winkel kurz vor dem Ende: die Richtung.
      2026-12-04 (Eigentümer: „beim Hinein- und Herauszoomen ändert sich die Breite der Wege nicht gleich — ein Verzug") — je Bild
      in BILDPUNKTEN gezogen: dieselbe Breite bei jedem Zoom, sofort. Nur Spuren, deren Rahmen im Bild liegt; je Strichart EIN
      Pfad (Punkte, die näher als 1,5 Bildpunkte am vorigen liegen, fallen weg — fern wird eine Spur von selbst einfach).
    */
    const neutralL = mix(pal.surface, pal.ink, 0.12);
    const landL = focus === null ? pal.land : mix(pal.land, neutralL, 0.55);
    const seenL = groundView(v, size.w, size.h, 24);
    const deepL = v.s >= DEEP_FROM;
    const groups = new Map<string, { readonly k: LaneStroke; readonly path: Path2D; readonly colour: string }>();
    const chev = new Map<string, { readonly path: Path2D; readonly width: number; readonly colour: string; readonly rank: number }>();
    const locks: { x: number; y: number; symbol: LockSymbol; colour: string }[] = [];
    const hubs = deepL ? hubSets.near : hubSets.far;
    let lanesShown = 0;
    const { ca, sa, fore, s: vs, ox, oy } = v;
    const vcx = v.cx, vcy = v.cy;
    /* Die Stufe der Vereinfachung: so grob, wie der Zoom erlaubt (unter einem halben Bildpunkt Abweichung). */
    const lvl = simplifyLevel(vs);
    const chevron = (path: Path2D, m: { readonly x: number; readonly y: number; readonly a: number }, size0: number) => {
      const [x, y] = toScr(v, m.x, m.y, 0);
      const [x2, y2] = toScr(v, m.x + Math.cos(m.a), m.y + Math.sin(m.a), 0);
      const an = Math.atan2(y2 - y, x2 - x), co = Math.cos(an), si = Math.sin(an);
      path.moveTo(x - co * size0 - si * size0, y - si * size0 + co * size0);
      path.lineTo(x + co * size0 * 0.8, y + si * size0 * 0.8);
      path.lineTo(x - co * size0 + si * size0, y - si * size0 - co * size0);
    };
    for (let i = 0; i < scene.lanes.length; i += 1) {
      const l = scene.lanes[i];
      const k = laneStrokes[i];
      if (l.deep && !deepL) continue;
      /* 2026-12-18 (round 5) — the map: at levels 1–2 every road very lightly (background); strong only the way shown. */
      const rgFaint = !regions.lanesShown.has(l.section);
      if (rgFaint && !regions.faintLanes) continue;
      /* 2026-12-25 ("these paths aren't everywhere"): a calm path is drawn only round the focus (`regions.pathFade`). */
      const chosenLane = regions.chosenPath != null && (l.section === regions.chosenPath || l.sections.includes(regions.chosenPath));
      const fade = !rgFaint || chosenLane || regions.pathFade === undefined ? 1 : regions.pathFade[scene.trails?.laneTrail[i] ?? -1] ?? 1;
      if (fade <= 0) continue;
      const geo = lanesIx.geo[i];
      if (!meets(geo, seenL)) continue;
      lanesShown += 1;
      /*
        2026-12-24 (order §5) — PATHS HAVE TWO STATES: without a goal and outside the class pick every lane is a path of its material —
        trodden earth (not walked yet) or paved stone (walked: `style === 'walked'`; an attack never paves), `rgDraw.strokePaths`. The
        shown way keeps its material, full, over a gold edge; the chosen path (its box open) wider with a light edge. Replaces the faint
        grey hairline of round 5.
      */
      const material = hiddenLanes == null && focus === null;
      const key = material ? `~rg:${rgFaint ? 'f' : 's'}:${Math.round(fade * 4)}:${l.style === 'walked' ? 'w' : 't'}${chosenLane ? ':c' : ''}` : strokeKeys[i];
      let gr = groups.get(key);
      if (gr === undefined) { gr = material ? { k: { width: PATH_PX.paved, dash: [], tone: rgFaint ? 'grey' : 'route', dots: false }, path: new Path2D(), colour: key } : { k, path: new Path2D(), colour: rgbCss(laneColour(k.tone, pal, landL)) }; groups.set(key, gr); }
      const p = geo.lods[lvl];
      let lx = 0, ly = 0;
      for (let q = 0; q < p.length; q += 2) {
        const dx = p[q] - vcx, dy = p[q + 1] - vcy;
        const sx = ox + (dx * ca - dy * sa) * vs, sy = oy - (dx * sa + dy * ca) * fore * vs;
        if (q === 0) gr.path.moveTo(sx, sy);
        else if (q === p.length - 2 || Math.abs(sx - lx) + Math.abs(sy - ly) >= 1.5) gr.path.lineTo(sx, sy);
        else continue;
        lx = sx; ly = sy;
      }
      /* Der Winkel der Richtung (und am Weg ein zweiter, grösserer) — nur, wo die Spur im Bild lang genug ist. */
      if (rgFaint || material || k.tone === 'grey' || geo.len * vs < 36) continue;
      const lead = k.tone === 'route' || k.tone === 'current';
      const cw = Math.max(1, k.width * 0.6);
      const ck = `${k.tone}|${cw}`;
      let ch = chev.get(ck);
      if (ch === undefined) { ch = { path: new Path2D(), width: cw, colour: gr.colour, rank: LANE_RANK[k.tone] }; chev.set(ck, ch); }
      chevron(ch.path, geo.at84, 2.2 + k.width * 0.4);
      if (lead) {
        let big = chev.get(`${k.tone}|lead`);
        if (big === undefined) { big = { path: new Path2D(), width: 1.8, colour: gr.colour, rank: LANE_RANK[k.tone] }; chev.set(`${k.tone}|lead`, big); }
        chevron(big.path, geo.at55, 4.5);
      }
      /* Gesperrt aus einem anderen Grund als einem Turm (Kenntnis, Wiederholung, …): sein Zeichen, erst nah. */
      if (k.tone === 'locked' && l.requires.length === 0 && l.symbol !== null && v.s >= LOCKS_FROM) {
        const [x, y] = toScr(v, geo.at20.x, geo.at20.y, 0);
        locks.push({ x, y, symbol: l.symbol, colour: gr.colour });
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const laneStyles: string[] = [];
    const weight = pathWeight(regions);
    for (const gr of [...groups.values()].sort((x, y) => LANE_RANK[x.k.tone] - LANE_RANK[y.k.tone] || (x.colour < y.colour ? -1 : 1))) {
      if (gr.colour.startsWith('~rg:')) {
        /* A material path: `~rg:<faint f | shown s>:<fade 1–4 quarters>:<trodden t | walked w>[:c chosen]` — sorted so the fainter lie
           under the stronger and the stone over the earth where trails share a trunk (2026-12-25). */
        const [, fs, fq, wt, ch] = gr.colour.split(':');
        const mt = wt === 'w' ? 'p' : 't';
        if (fs === 's' && ch === undefined) { ctx.setLineDash([]); ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = PATH_PX.paved * 1.25 + 3; ctx.stroke(gr.path); }
        strokePaths(ctx, pal, mt === 't' ? gr.path : null, mt === 'p' ? gr.path : null, fs === 's' ? 1 : weight * (Number(fq) / 4), ch === 'c');
        laneStyles.push(`${mt === 'p' ? 'paved' : 'trodden'}:${fs === 's' ? 'shown' : 'calm'}${ch === 'c' ? ':chosen' : ''}`);
        continue;
      }
      if (gr.k.tone === 'route' || gr.k.tone === 'current') { ctx.setLineDash([]); ctx.strokeStyle = rgbCss(pal.casing); ctx.lineWidth = gr.k.width + 3; ctx.stroke(gr.path); }
      ctx.setLineDash(gr.k.dash);
      ctx.strokeStyle = gr.colour;
      ctx.lineWidth = gr.k.width;
      ctx.stroke(gr.path);
      laneStyles.push(`${gr.k.tone}:${gr.k.width}:${gr.k.dash.length > 0 ? 'dash' : 'solid'}:${gr.colour}`);
    }
    ctx.setLineDash([]);
    for (const ch of [...chev.values()].sort((x, y) => x.rank - y.rank)) { ctx.strokeStyle = ch.colour; ctx.lineWidth = ch.width; ctx.stroke(ch.path); }
    for (const lk of locks) drawLock(ctx, lk.x, lk.y, 4.5, lk.symbol, lk.colour, rgbCss(pal.land));
    /* Umsteigeorte: ein Ring auf dem Boden — deutlich nur, wo gerade ein offener Weg beginnt, der Neues bringt. */
    {
      const ringOn = new Path2D(), ringOff = new Path2D();
      for (const p of scene.places) {
        if (!p.station) continue;
        const R = (p.r * pillarWidth + 7) * vs;
        const [x, y] = toScr(v, p.x, p.y, 0);
        if (x + R < 0 || x - R > size.w || y + R * fore < 0 || y - R * fore > size.h) continue;
        const on = hubs.has(p.id) && (focus === null || !greyPlace(focus, p.id));
        const path = on ? ringOn : ringOff;
        path.moveTo(x + R, y); path.ellipse(x, y, R, R * fore, 0, 0, Math.PI * 2);
      }
      ctx.strokeStyle = rgbCss(mix(pal.ink, pal.land, 0.85)); ctx.lineWidth = 0.8; ctx.stroke(ringOff);
      ctx.strokeStyle = rgbCss(mix(pal.ink, pal.land, 0.35)); ctx.lineWidth = 1.8; ctx.stroke(ringOn);
    }
    /* Das Haus: eine runde Platte (über den Spuren, die dort beginnen). */
    if (scene.home !== null) {
      const hm = scene.home;
      const [x, y] = toScr(v, hm.x, hm.y, 0);
      ctx.fillStyle = rgbCss(pal.floorDeep);
      ctx.beginPath(); ctx.ellipse(x, y, hm.r * vs, hm.r * vs * fore, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgbCss(pal.casing); ctx.lineWidth = 2; ctx.stroke();
    }
    canvas.dataset.wmLanesShown = String(lanesShown);
    canvas.dataset.wmMoving = moving ? '1' : '';
    canvas.dataset.wmLaneStyles = laneStyles.join(' ');

    /* Ein Weg leuchtet (Blase, Navigation): breit unter den Säulen. */
    const glowLanes = (ids: readonly string[] | null, strong: boolean) => {
      if (ids === null || ids.length === 0) return;
      const set = new Set(ids);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const lane of scene.lanes) {
        if (!laneOn(lane, set)) continue;
        ctx.strokeStyle = rgbCss(strong ? pal.lit : mix(pal.lit, pal.floor, 0.55));
        ctx.globalAlpha = 1;
        ctx.lineWidth = strong ? 7 : 3;
        ctx.beginPath();
        for (let i = 0; i < lane.points.length; i += 2) { const [sx, sy] = toScr(v, lane.points[i], lane.points[i + 1]); if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); }
        ctx.stroke();
        ctx.strokeStyle = rgbCss(strong ? mix(pal.lit, pal.ink, 0.25) : mix(pal.lit, pal.floor, 0.3));
        ctx.lineWidth = strong ? 3 : 1.6;
        ctx.stroke();
      }
    };
    glowLanes(faint, false);
    glowLanes(route, true);
    /* Der überfahrene Pfad: dezent, breit und weich unter ihm. */
    if (hoverLane !== null) {
      const lane = scene.lanes.find((l) => l.section === hoverLane);
      if (lane !== undefined) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = rgbCss(mix(pal.lit, pal.floor, 0.45));
        ctx.lineWidth = 9;
        ctx.beginPath();
        const pts = withRims(lane, pillarWidth);
        for (let i = 0; i < pts.length; i += 2) { const [sx, sy] = toScr(v, pts[i], pts[i + 1]); if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); }
        ctx.stroke();
      }
    }
    canvas.dataset.wmHoverLane = hoverLane ?? '';

    /* 2026-12-18 — the map: connectors and buildings on the ground (under the pillars); the region names of this zoom. */
    let rgNames: PlannedName[] = [];
    const rgPct = (n: number): string => t('cogitaRegions.badge.pct', { pct: n });
    let rgBuildings: { readonly id: string; readonly box: ScreenBox; readonly pick: boolean }[] = [];
    {
      const shownArea = new Map(regions.areas.map((a) => [a.key, a.force ? 1 : 0] as const));
      /* Round 5: the chosen tower's foundation on the ground (under the routes and the pillars). */
      drawGroundMarks(ctx, v, regions, pal);
      canvas.dataset.wmRgChain = regions.chain === null ? '' : String(drawChain(ctx, v, regions.chain, pal));
      /* 2026-12-19: the hubs (plaza, rings, spokes while focused) under the routes; the chosen lab's docking lines. */
      hubsRef.current = drawHubs(ctx, v, regions, pal, size.w, size.h);
      canvas.dataset.wmRgHubs = String(hubsRef.current.length);
      canvas.dataset.wmRgDocks = String(drawDocks(ctx, v, regions, pal));
      const rh = drawRoutes(ctx, v, regions, pal);
      canvas.dataset.wmRgRoutes = String(rh.count);
      canvas.dataset.wmRgRouteSigns = rh.signs.map((x) => x.id).join(' ');
      const conns: { key: string; x: number; y: number; r: number }[] = [];
      rgBuildings = [...drawMarks(ctx, v, drawLayer, shownArea, pal, size.w, size.h, conns), ...drawLabMarks(ctx, v, labMarks, labStages, pal, size.w, size.h, drawLayer.closed)];
      rgHits.current = { routes: rh, conns };
      /* 2026-12-19 (owner): no region names on the map — the one label is the tooltip next to the pointer (MapView). */
      rgNames = [];
    }
    buildingsRef.current = rgBuildings;
    /* Säulen von hinten nach vorn (welche im Bild stehen: unten, nach `look`). */
    /* Die Bäume im Bild (nah): wie das Haus aufrecht — Stamm, Krone mit Schatten und Licht; vor und hinter den Säulen. */
    const upright = v.s * TREE_SIZE >= TREE_UPRIGHT;
    const trees: { x: number; y: number; s: number; d: number }[] = [];
    if (upright) {
      for (const [tx, ty, ts] of island.trees) {
        const [sx, sy] = toScr(v, tx, ty, 0);
        const sz = ts * v.s;
        if (sx < -sz * 2 || sx > size.w + sz * 2 || sy < -sz * 3 || sy > size.h + sz * 2) continue;
        trees.push({ x: sx, y: sy, s: sz, d: depth(v, tx, ty) });
      }
      trees.sort((a, b) => a.d - b.d);
    }
    let ti = 0;
    const treesUpTo = (d: number) => {
      for (; ti < trees.length && trees[ti].d <= d; ti += 1) {
        const tr = trees[ti];
        const lift = tr.s * 1.25 * v.lift;
        ctx.fillStyle = rgbCss(pal.trunk);
        ctx.fillRect(tr.x - tr.s * 0.14, tr.y - lift, tr.s * 0.28, lift + tr.s * 0.1);
        const cy = tr.y - lift - tr.s * 0.35 * v.lift;
        ctx.fillStyle = rgbCss(pal.treeShade);
        ctx.beginPath(); ctx.ellipse(tr.x, cy, tr.s * 0.8, tr.s * (0.55 + 0.25 * v.lift), 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgbCss(pal.tree);
        ctx.beginPath(); ctx.ellipse(tr.x - tr.s * 0.12, cy - tr.s * 0.1, tr.s * 0.62, tr.s * (0.42 + 0.2 * v.lift), 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgbCss(pal.treeLight);
        ctx.beginPath(); ctx.ellipse(tr.x - tr.s * 0.3, cy - tr.s * 0.25, tr.s * 0.22, tr.s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      }
    };
    /* Wie fern ein Ort ist (blasser): über die Tiefe der ganzen Welt — gleich, welcher Ausschnitt im Bild ist (beim Ziehen bleibt die Farbe). */
    const dmid = depth(v, scene.extent.cx, scene.extent.cy);
    const dmin = dmid - scene.extent.radius, dmax = dmid + scene.extent.radius;
    /*
      Das Abspielen (`wmViews.ts`): je geändertem Ort Höhe, Sättigung, Stufe und Punkt zwischen vorher und jetzt; neue Stufen
      leuchten auf, ein eroberter Ort schickt einen Ring über den Boden. „ograniczone": nur ein kurzes Aufleuchten des Randes.
    */
    const play = playRef.current;
    const tau = play === null ? 0 : performance.now() - play.t0;
    const SATMIX = [0.65, 0.35, 0] as const;
    const look = (p: ScenePlace) => {
      const h = pillarHeight(p.own, p.conquered);
      const sat = p.sat === 'never' ? 0.65 : p.sat === 'partly' ? 0.35 : 0;
      const still = { h, sat, level: p.level, from: p.level, dot: p.dot, conquered: p.conquered, flash: 0, ring: -1, outline: 0 };
      if (play === null) return still;
      const { pb, sched } = play;
      if (sched.fade > 0) return play.changed.has(p.id) ? { ...still, outline: 1 - clamp01(tau / sched.fade) } : still;
      const k = easeInOut(clamp01((tau - (sched.delay.get(p.id) ?? 0)) / Math.max(1, sched.colMs)));
      if (pb.kind === 'first') return play.fresh.has(p.id) ? { ...still, h: h * k } : still;
      const b = pb.before.get(p.id);
      if (b === undefined) return still;
      /* Vorher: die Höhe zählte auch die Grundlage — was davon jetzt fehlt, fehlte dem Turm selbst. */
      const hb = pillarHeight(Math.max(0, p.own + b.missing - p.missing), b.conquered);
      const sb = SATMIX[b.sat];
      const q = tau >= sched.flash0 && tau < sched.flash0 + FLASH_MS ? (tau - sched.flash0) / FLASH_MS : -1;
      return {
        h: hb + (h - hb) * k, sat: sb + (sat - sb) * k, level: tau >= sched.flash0 ? p.level : b.level, from: b.level,
        dot: k < 1 ? DOT_OF[b.dot] : p.dot, conquered: k < 1 ? b.conquered : p.conquered,
        flash: q >= 0 && p.level > b.level ? 1 - q : 0, ring: q >= 0 && p.conquered && !b.conquered ? q : -1, outline: 0
      };
    };
    let litCount = 0;
    let portalSigns = 0;
    const discsDrawn: DrawnDiscs[] = [];
    let stripeCount = 0;
    let discNames = 0;
    let dueFlags = 0;
    /* 2026-12-25 (the conquered look) — banners drawn, the shortest pole (px), how many quiet (line art). */
    let banners = 0, bannerMin = Infinity, bannersQuiet = 0, carried = 0, circlesDrawn = 0, starsOpen = 0;
    const bannerIds: string[] = [];
    let placedRings = 0;
    /*
      2026-12-04 — ERST DIE LAGE, DANN DAS MALEN: welche Säulen im Bild stehen (die anderen kosten nichts weiter), von hinten nach
      vorn; daraus das Raster der gezeichneten Säulen — so weiss jeder Name schon beim Malen, ob eine nähere Säule ihn verdecken wird.
    */
    const discPx = DISC_H * heightScale * v.lift * v.s;
    const vis: { readonly p: ScenePlace; readonly d: number; readonly X: number; readonly Yb: number; readonly Yt: number; readonly rx: number; readonly ry: number; readonly hWorld: number; readonly nDisc: number; readonly a: ReturnType<typeof look> }[] = [];
    /*
      2026-12-18 (round 4) — the map: each tower's height follows the focus level (flat at the island, medium in a focused
      region, full in a region of towers), animated per tower; the width never changes. Discs only at full height. Classic: 1.
    */
    const nowMs = performance.now();
    let rgBusy = false;
    /* 2026-12-19 (owner): one label at a time — the hovered (or first-tapped) region's or tower's, fading in and out. */
    if (nowMs - Math.max(olRef.current.t0, olRef.current.t1) < OUTLINE_FADE_MS) rgBusy = true;
    /*
      2026-12-18 (round 5) — the map: REAL GROWTH. Each tower's target height is the classic one (own part + discs, exactly
      as below) times its focus factor (a flat stub at most RG_FLAT_H); whenever a target changes — focus, unfocus, a conquest, a new
      state — the tower grows or shrinks from where it stands, disc by disc and then its own part, 300–600 ms, eased; towers changing
      together are staggered (nearest the focus first). Reduced motion: the new height at once, faded in; off: at once.
    */
    {
      const an = rgAnim.current;
      growRef.current = 120 * heightScale;
      const byId = scene.byId;
      const targets: [string, { to: number; disc: number; discs: number }][] = [];
      for (const [id, f] of regions.heights) {
        const p = byId.get(id);
        if (p === undefined) continue;
        const nD = Math.min(p.discs.length, DISC_MAX);
        const full = (pillarHeight(p.own, p.conquered) + nD * DISC_H) * heightScale;
        targets.push([id, { to: f >= 0.999 ? full : f <= FLAT + 1e-6 ? Math.min(full, RG_FLAT_H * heightScale) : full * f, disc: DISC_H * heightScale, discs: nD }]);
      }
      /* Simple graphics: growth is a short fade (as reduced motion); off: at once. */
      const changed = an.set(targets, nowMs, motion === 'full' ? 'reduced' : motion);
      rgBusy = an.busy(nowMs);
      canvas.dataset.wmRgGrowing = String(changed);
    }
    /* 2026-12-24 (GUARDIANS-ORDER) — the guardians now, before the towers (a tower whose guardian gave way sinks a little); drawn below. */
    const gf = guards.current, gTier = phone ? 'phone' as const : 'desktop' as const;
    if (guardians !== undefined || gf.n > 0 || gf.nFlowers > 0 || gf.sink.size > 0 || gf.nRuns > 0) {
      gf.input(guardians, nowMs, motion);
      if (gf.until(guardians, motion) > nowMs) rgBusy = true;
      /* 2026-12-26 — how much of each shows: by his tower's radius on the screen; nobody while the whole world is in the picture, nothing for who is off it. */
      const whole = wholeWorld(regions.level, v.s / Math.max(1e-6, wholeS));
      gf.frame(guardians, nowMs, motion, (id) => { const p = scene.byId.get(id); return p === undefined ? null : { id, x: p.x, y: p.y, r: p.r * pillarWidth, top: rgAnim.current.at(id, nowMs) * (1 - (gf.sink.get(id) ?? 0)) }; }, () => 0, (q, r) => {
        const lod = guardLod(r * v.s, whole, !q.onTop);
        if (lod === 0) return 0;
        const [x, y] = toScr(v, q.x, q.y, q.foot);
        return x < -LIGHTS_MAX_PX || x > size.w + LIGHTS_MAX_PX || y < -20 || y > size.h + 90 ? 0 : lod;
      });
    }
    for (const p of scene.places) {
      const [X, Yb] = toScr(v, p.x, p.y, 0);
      const rx = p.r * pillarWidth * v.s, ry = rx * v.fore;
      if (X + rx < -40 || X - rx > size.w + 40 || Yb + ry < -40) continue;
      const a = look(p);
      /* Die Scheiben (je fehlende Voraussetzung eine, alle gleich hoch), darauf der Turm. */
      const rgH = rgAnim.current.at(p.id, nowMs) * (1 - (gf.sink.get(p.id) ?? 0));
      /* Round 5 (regions): the discs grow first — as many stripes as the drawn height has passed. */
      const nDisc = Math.min(p.discs.length, DISC_MAX, Math.floor((rgH + 1e-6) / (DISC_H * heightScale)));
      const hWorld = rgH;
      const Yt = Yb - hWorld * v.lift * v.s - (a.conquered ? 1.5 * v.lift * v.s : 0);
      if (Yt - ry > size.h + 40) continue;
      vis.push({ p, d: depth(v, p.x, p.y), X, Yb, Yt, rx, ry, hWorld, nDisc, a });
    }
    vis.sort((x, y) => x.d - y.d);
    /* 2026-12-18 (round 5) — for checks: one named tower's drawn height and disc stripes this frame (map only). */
    if (canvas.dataset.wmRgSampleId !== undefined) { const q = vis.find((x) => x.p.id === canvas.dataset.wmRgSampleId); canvas.dataset.wmRgSample = q === undefined ? '' : `${q.hWorld.toFixed(2)}/${q.nDisc}`; }
    const drawn: DrawnPillar[] = vis.map((q) => ({ id: q.p.id, x: q.X, top: q.Yt, bottom: q.Yb, rx: q.rx, ry: q.ry }));
    /* 2026-11-12 (Eigentümer: „die Texte richtig verdeckt von dem, was davor steht") — je gezeichnete Säule ihre Tiefe (für Zeichen am Boden). */
    const drawnDepth: number[] = vis.map((q) => q.d);
    /* Das Raster der gezeichneten Säulen (Treffen; `wmPick.ts`). */
    const grid = picked.current.keep(drawn);
    gridRef.current = grid;
    /*
      2026-11-12 (Eigentümer: „der Z-Index der Texte: richtig verdeckt von den Dingen davor") — WAS VOR EINEM ZEICHEN AM BODEN STEHT:
      Säulen und Bäume, die näher sind als sein Ort auf dem Boden. Zeichen, Namen und Linien, die nach den Säulen gezeichnet werden
      (Schlösser mit Namen, Gabelungen, Wegweiser, Punkte und Teilwege der Pfade), werden um diese Gestalten herum ausgeschnitten —
      eine nähere Säule oder Krone deckt sie wie den Boden.
    */
    type Occluder = { readonly d: number; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly kind: 0 | 1 | 2; readonly i: number };
    /*
      2026-12-04 — die Verdecker in einem Raster (64 Bildpunkte), erst gebaut, wenn das erste Zeichen sie braucht: ein Zeichen fragt
      nur die Felder unter sich, nicht jede Säule und jeden Baum.
    */
    const OCC = 64;
    let occGrid: Map<number, Occluder[]> | null = null;
    const occCell = (cx: number, cy: number) => (cx + 4096) * 8192 + (cy + 4096);
    const occluders = (): Map<number, Occluder[]> => {
      if (occGrid !== null) return occGrid;
      const g = new Map<number, Occluder[]>();
      const put = (o: Occluder) => {
        for (let cx = Math.floor(o.x0 / OCC); cx <= Math.floor(o.x1 / OCC); cx += 1) for (let cy = Math.floor(o.y0 / OCC); cy <= Math.floor(o.y1 / OCC); cy += 1) {
          const k = occCell(cx, cy);
          const at = g.get(k);
          if (at === undefined) g.set(k, [o]); else at.push(o);
        }
      };
      /* Ferne Säulen (Stäbe von wenigen Bildpunkten) verdecken nichts Nennenswertes: kein Ausschneiden um sie. */
      drawn.forEach((p, i) => { if (p.rx >= LOD_DOT) put({ d: drawnDepth[i] ?? 0, x0: p.x - p.rx, y0: p.top - p.ry, x1: p.x + p.rx, y1: p.bottom + p.ry, kind: 0, i }); });
      trees.forEach((tr, i) => {
        const lift = tr.s * 1.25 * v.lift;
        const cy = tr.y - lift - tr.s * 0.35 * v.lift;
        const ery = tr.s * (0.55 + 0.25 * v.lift);
        put({ d: tr.d, x0: tr.x - tr.s * 0.8, y0: cy - ery, x1: tr.x + tr.s * 0.8, y1: cy + ery, kind: 1, i });
        put({ d: tr.d, x0: tr.x - tr.s * 0.14, y0: tr.y - lift, x1: tr.x + tr.s * 0.14, y1: tr.y + tr.s * 0.1, kind: 2, i });
      });
      occGrid = g;
      return g;
    };
    const shapeOf = (o: Occluder) => {
      if (o.kind === 0) {
        const p = drawn[o.i];
        ctx.moveTo(p.x - p.rx, p.top); ctx.lineTo(p.x - p.rx, p.bottom); ctx.ellipse(p.x, p.bottom, p.rx, Math.max(0.5, p.ry), 0, Math.PI, 0, true);
        ctx.lineTo(p.x + p.rx, p.top); ctx.ellipse(p.x, p.top, p.rx, Math.max(0.5, p.ry), 0, 0, Math.PI, true); ctx.closePath();
        return;
      }
      const tr = trees[o.i];
      const lift = tr.s * 1.25 * v.lift;
      if (o.kind === 1) { const cy = tr.y - lift - tr.s * 0.35 * v.lift; ctx.ellipse(tr.x, cy, tr.s * 0.8, tr.s * (0.55 + 0.25 * v.lift), 0, 0, Math.PI * 2); }
      else ctx.rect(tr.x - tr.s * 0.14, tr.y - lift, tr.s * 0.28, lift + tr.s * 0.1);
    };
    /** Die Tiefe eines Punktes auf dem Boden (vom Schirm aus). */
    const groundDepth = (sx: number, sy: number): number => { const [gx, gy] = toGrd(v, sx, sy); return depth(v, gx, gy); };
    /** Zeichnet `paint` in `box` (Schirm), ausgeschnitten um alles, was näher steht als `d`. */
    const behind = (box: { x0: number; y0: number; x1: number; y1: number }, d: number, paint: () => void) => {
      const g = occluders();
      const hit: Occluder[] = [];
      for (let cx = Math.floor(box.x0 / OCC); cx <= Math.floor(box.x1 / OCC); cx += 1) for (let cy = Math.floor(box.y0 / OCC); cy <= Math.floor(box.y1 / OCC); cy += 1) {
        for (const o of g.get(occCell(cx, cy)) ?? []) if (o.d > d + 0.5 && o.x1 > box.x0 && o.x0 < box.x1 && o.y1 > box.y0 && o.y0 < box.y1 && !hit.includes(o)) hit.push(o);
      }
      if (hit.length === 0) { paint(); return; }
      ctx.save();
      for (const o of hit) {
        ctx.beginPath();
        ctx.rect(box.x0 - 40, box.y0 - 40, box.x1 - box.x0 + 80, box.y1 - box.y0 + 80);
        shapeOf(o);
        ctx.clip('evenodd');
      }
      paint();
      ctx.restore();
    };
    /* 2026-12-18 — the map: which tower names this screen shows (a budget, by priority, never under a region name or a building). */
    let rgTowerNames: Set<string> | null = null;
    const rgAbove = new Map<string, ScreenBox>();
    {
      const cands: { id: string; box: ScreenBox }[] = [];
      /* Round 4: a tower too narrow for its name on the top gets a short label just above it (drawn over the pillars, never overlapping). */
      ctx.font = RG_LABEL_FONT;
      vis.forEach((q, vi) => {
        if (!regions.nameable.has(q.p.id) || q.hWorld < 0.4 * q.a.h * heightScale || nameCovered(grid, vi, q.X, q.Yt, q.rx * 1.5)) return;
        if (nameOnTop(q.rx, q.ry)) { cands.push({ id: q.p.id, box: [q.X - q.rx * 0.8, q.Yt - q.ry * 0.8, q.X + q.rx * 0.8, q.Yt + q.ry * 0.8] }); return; }
        const tw = ctx.measureText(regions.towerLabel?.(q.p.id) ?? q.p.label).width;
        const box: ScreenBox = [q.X - tw / 2 - 2, q.Yt - q.ry - 15, q.X + tw / 2 + 2, q.Yt - q.ry - 2];
        rgAbove.set(q.p.id, box);
        cands.push({ id: q.p.id, box });
      });
      /* Owner 2026-12-19: no tower names on the map (the tooltip names the hovered one). */
      rgTowerNames = new Set<string>(); void cands;
    }
    /* 2026-12-26 (night order, part 2 point 1) — a won tower that warns stands on an amber patch, as its field is amber in 3D; it lies still here. */
    {
      const warn = roleColour('attention', pal.dark ? 'dark' : 'light');
      for (const q of vis) {
        if (regions.owner?.(q.p.id) !== 'contested') continue;
        ctx.beginPath(); ctx.ellipse(q.X, q.Yb, q.rx * WARN_PATCH, q.ry * WARN_PATCH, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${warn.map(Math.round).join(',')},0.45)`; ctx.fill();
        ctx.strokeStyle = rgbCss(warn); ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    const lods = { dot: 0, plain: 0, full: 0 };
    let namesHidden = 0;
    for (let vi = 0; vi < vis.length; vi += 1) {
      const { p, d: dp, X, Yb, Yt, rx, ry, hWorld, nDisc, a } = vis[vi];
      ctx.globalAlpha = 1;
      treesUpTo(dp);
      /* 2026-12-18 (round 5) — the map, reduced motion: a tower whose height changed fades in instead of growing. */
      const rgFade = rgAnim.current.fade.get(p.id);
      ctx.globalAlpha = rgFade === undefined ? 1 : 0.3 + 0.7 * clamp01((nowMs - rgFade) / RG_FADE_MS);
      /* 2026-12-04 — die Stufe nach der Grösse im Bild: fern ein flacher Stab mit Punkt (kein Verlauf, keine Stufen, keine Schrift). */
      const lod = lodOf(rx);
      lods[lod] += 1;
      /* Die Farbe: Thema; der Stand nur als Sättigung; fern blasser, nie durchsichtig; eine Ansicht, die den Ort nicht meint: grau. */
      const greyed = (lit !== null && !lit.has(p.id)) || (focus !== null && greyPlace(focus, p.id)) || (regions.dimmed !== null && regions.dimmed.has(p.id));
      /* In einer Ansicht steht, was sie meint, in voller Farbe und mit Rand (sonst ginge ein nie gesehener Ort im Grau unter). */
      const meant = lit !== null && !greyed;
      if (meant) litCount += 1;
      const farQ = Math.round((dmax > dmin ? (dmax - dp) / (dmax - dmin) : 0) * 64);
      const satMix = greyed || meant ? 0 : a.sat;
      /* 2026-12-04 — die Farben je Ort gemerkt, solange sich nichts an ihnen ändert (Mischen und Schreiben der Farben kostete fern am meisten). */
      let cc = colours.current.get(p.id);
      if (cc === undefined || cc.farQ !== farQ || cc.sat !== satMix || cc.grey !== greyed || cc.held !== a.conquered || cc.pal !== pal.key || cc.from !== p.color) {
        const own = greyed ? greyOf(p.color, pal) : p.color;
        const far = farQ / 64;
        const base = mix(mix(mix(own, pal.floor, satMix), pal.haze, far * 0.32), pal.tint, greyed ? pal.tintK * 0.5 : pal.tintK);
        /* 2026-12-25 (the conquered look, `m3Banner.ts`): a conquered tower is LIGHT — its top pale stone, its side the region's colour (a band). */
        const t1 = a.conquered ? mix(mix(stoneOf(pal.dark), pal.haze, far * 0.32), pal.floor, greyed ? 0.35 : 0) : mix(base, pal.dark ? pal.ink : pal.surface, 0.12);
        const s1 = mix(base, pal.dark ? pal.surface : pal.ink, a.conquered ? 0.06 : 0.2);
        cc = { pal: pal.key, grey: greyed, held: a.conquered, sat: satMix, farQ, from: p.color, top: t1, side: s1, topCss: rgbCss(t1), sideCss: rgbCss(s1), restCss: rgbCss(mix(t1, pal.ink, 0.16)) };
        colours.current.set(p.id, cc);
      }
      const { top, side } = cc;
      /* Eben erobert: ein Ring läuft über den Boden (hinter der Säule verdeckt, wie der Boden). */
      if (a.ring >= 0) {
        /* 2026-12-24 (the mood: light small and warm, no flashes): a fine ring that widens a little and fades into the land (was 3.6 px, 1.9 ×). */
        ctx.beginPath(); ctx.ellipse(X, Yb, rx * (1 + 0.45 * a.ring), ry * (1 + 0.45 * a.ring), 0, 0, Math.PI * 2);
        ctx.strokeStyle = rgbCss(mix(pal.lit, pal.land, 0.7 * a.ring)); ctx.lineWidth = 0.6 + 1.4 * (1 - a.ring); ctx.stroke();
      }
      if (hWorld > 0.5 && lod === 'dot') {
        /* Fern: der Mantel als flacher Stab (so schmal sieht niemand die Rundung). */
        ctx.fillStyle = cc.sideCss;
        ctx.fillRect(X - rx, Yt, rx * 2, Yb - Yt);
      } else if (hWorld > 0.5) {
        ctx.beginPath();
        ctx.moveTo(X - rx, Yt);
        ctx.lineTo(X - rx, Yb);
        ctx.ellipse(X, Yb, rx, ry, 0, Math.PI, 0, true);
        ctx.lineTo(X + rx, Yt);
        ctx.ellipse(X, Yt, rx, ry, 0, 0, Math.PI, true);
        ctx.closePath();
        if (rx > 7) {
          const gr = ctx.createLinearGradient(X - rx, 0, X + rx, 0);
          gr.addColorStop(0, rgbCss(mix(side, pal.ink, 0.18)));
          gr.addColorStop(0.38, rgbCss(mix(side, pal.surface, 0.1)));
          gr.addColorStop(1, rgbCss(mix(side, pal.ink, 0.28)));
          ctx.fillStyle = gr;
        } else ctx.fillStyle = cc.sideCss;
        ctx.fill();
        /*
          2026-11-10 (Eigentümer) — DIE SCHEIBEN: fern nur der Turm und seine Höhe; näher je Scheibe ein Streifen (der oberste,
          wo der Turm beginnt, kräftiger); nah auf jeder Scheibe, gebogen, der Name des Turms, für den sie steht.
        */
        if (nDisc > 0 && discPx >= DISC_STRIPE_PX && rx > 5) {
          for (let i = 1; i <= nDisc; i += 1) {
            ctx.strokeStyle = rgbCss(i === nDisc ? mix(side, pal.ink, 0.45) : mix(side, pal.surface, 0.4));
            ctx.lineWidth = i === nDisc ? 1.6 : 1;
            ctx.beginPath(); ctx.ellipse(X, Yb - i * discPx, rx, ry, 0, 0.04, Math.PI - 0.04); ctx.stroke();
          }
          discsDrawn.push({ id: p.id, x: X, base: Yb, rx, ry, step: discPx, n: nDisc });
          stripeCount += 1;
          /*
            2026-12-04 (Eigentümer: „auf jeder Säule stehen übereinander die Namen, vieles überdeckt sich") — die Namen der Scheiben nur am
            gewählten oder überfahrenen Turm, oder ganz nah (`discNamesShown`); sonst zeigen die Streifen, wie viel davor liegt.
          */
          /* In Bewegung (Ziehen, Zoomen, Gleiten) nur am gewählten Turm: gebogene Schrift ist teuer, sie kommt im Stillstand. */
          const namesNow = discPx >= DISC_NAME_PX && rx >= 30 && discNamesShown(rx, chosen === p.id, hoverPlace === p.id);
          if (namesNow && moving && chosen !== p.id) settleLater = true;
          if (namesNow && (!moving || chosen === p.id)) {
            const fs = Math.max(8, Math.min(11, discPx * 0.72));
            for (let i = 0; i < nDisc; i += 1) {
              const name = scene.byId.get(p.discs[i])?.label ?? '';
              curvedText(ctx, name, X, Yb - (i + 0.5) * discPx, rx, ry, `600 ${fs.toFixed(1)}px system-ui, sans-serif`, rgbCss(pal.ink), rgbCss(mix(side, pal.surface, 0.55)));
            }
            discNames += nDisc;
          }
        }
      }
      {
      ctx.fillStyle = cc.topCss;
      /* Fern (so klein ist die Ellipse ein Punkt): ein Rechteck, ausser sie trägt einen Rand. */
      if (lod === 'dot' && chosen !== p.id && a.outline <= 0 && !meant) ctx.fillRect(X - rx, Yt - ry, rx * 2, ry * 2);
      else { ctx.beginPath(); ctx.ellipse(X, Yt, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
      if (chosen === p.id) { ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 2.5; ctx.stroke(); }
      else if (a.outline > 0) { ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 0.5 + 2.5 * a.outline; ctx.stroke(); }
      else if (meant) { ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 1.8; ctx.stroke(); }
      /*
        2026-11-10 (Eigentümer) — DER RING DER OBERSEITE (die äussere Hälfte des Radius): vor der Eroberung die Stufen als breite
        Teile (erreicht leuchtet, eben erreicht leuchtet auf); erobert zeigt er, wie ALLE Karten sitzen (gekonnt grün, im Lernen
        gelb, verblasst orange) — kein Punkt mehr. Der Stern „Mistrzowsko" steht in der Mitte.
      */
      if (rx > 3.5) {
        const band = (a0: number, a1: number, colour: string, inner = RING_IN) => {
          ctx.beginPath();
          ctx.ellipse(X, Yt, rx * RING_OUT, ry * RING_OUT, 0, a0, a1);
          ctx.ellipse(X, Yt, rx * inner, ry * inner, 0, a1, a0, true);
          ctx.closePath();
          ctx.fillStyle = colour;
          ctx.fill();
        };
        const k = p.knowledge;
        const all = k.known + k.learning + k.faded;
        const circle = a.conquered ? regions.circles?.get(p.id) : undefined;
        if (circle !== undefined) {
          /* 2026-12-26 — the knowledge circle of a won tower (`m3Circle.ts`): a pie from the top clockwise, thin lines of the stone between the parts. */
          const parts = knowSectors(circle), R = rx * KNOW_R, Q = ry * KNOW_R;
          for (const s of parts) {
            const c = knowColour(s.part, pal.dark);
            ctx.beginPath();
            if (parts.length === 1) ctx.ellipse(X, Yt, R, Q, 0, 0, Math.PI * 2);
            else { ctx.moveTo(X, Yt); ctx.ellipse(X, Yt, R, Q, 0, s.a0 - Math.PI / 2, s.a1 - Math.PI / 2); ctx.closePath(); }
            ctx.fillStyle = rgbCss(greyed ? mix(c, top, 0.6) : c); ctx.fill();
          }
          if (parts.length > 1 && rx > 7) {
            ctx.strokeStyle = cc.topCss; ctx.lineWidth = Math.max(0.8, R * KNOW_LINE * 2);
            ctx.beginPath();
            for (const s of parts) { ctx.moveTo(X, Yt); ctx.lineTo(X + Math.sin(s.a0) * R, Yt - Math.cos(s.a0) * Q); }
            ctx.stroke();
          }
          circlesDrawn += 1;
        } else if (a.conquered && (all > 0 || p.levels > 0)) {
          /*
            2026-12-25 (the conquered look) — the ring of a conquered tower is FULLY LIT, unbroken (the star colour when masterly), as in 3D;
            how well it is held is the banner's colour (was: an arc as long as `share`, in `scoreColour`).
          */
          band(-Math.PI / 2, Math.PI * 1.5, rgbCss(p.perfect ? pal.star : pal.lit), HELD_RING_IN);
        } else if (p.levels > 0) {
          const gap = Math.min(0.08, Math.PI / (p.levels * 8));
          for (let i = 0; i < p.levels; i += 1) {
            const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / p.levels + gap, a1 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / p.levels - gap;
            const fresh = a.flash > 0 && i >= a.from && i < a.level;
            band(a0, a1, i < a.level ? rgbCss(fresh ? mix(pal.lit, pal.surface, 0.35 * a.flash) : pal.lit) : cc.restCss);
          }
        }
      }
      }
      const marks = () => {
      /*
        2026-12-18 (round 5) — the map: READY TO ATTACK (every prerequisite conquered, itself not yet) — a small bright dot
        with a soft glow on its top, at levels 1–2 (where towers are flat, too).
      */
      if (regions.level > 0 && regions.attackable.has(p.id) && !greyed) {
        const r0 = Math.max(2.6, Math.min(6, rx * 0.42));
        ctx.fillStyle = rgbCss(mix(READY, pal.surface, 0.55));
        ctx.beginPath(); ctx.ellipse(X, Yt, r0 * 1.9, r0 * 1.9 * Math.max(0.45, v.fore), 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgbCss(READY); ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(X, Yt, r0, r0 * Math.max(0.6, v.fore), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      /* 2026-12-04 — ein Name, den eine nähere Säule zu zwei Dritteln verdecken wird, fällt weg (halb lesbare Reste stören nur). */
      const fits = nameOnTop(rx, ry);
      const named = fits && !nameCovered(grid, vi, X, Yt, rx * 1.5) && (rgTowerNames === null || rgTowerNames.has(p.id));
      if (fits && !named) namesHidden += 1;
      /*
        2026-11-10 (Eigentümer: „der Stern schwebt über dem Turm, räumlich wie das Haus") — 2026-11-12: wirklich räumlich: er schwebt
        über der MITTE der Oberseite, in fester Höhe über ihr. Von oben gesehen steht er auf der Mitte, je flacher der Blick, desto
        höher über dem Turm (die Höhe wird wie jede Höhe mit v.lift abgebildet); sein Schatten liegt auf der Mitte der Oberseite.
      */
      /*
        2026-12-25 (the conquered look, `m3Banner.ts`) — THE BANNER, the one sign of a conquered tower: on the middle of its top, never
        shorter than BANNER_MIN_PX, in the held tone (the guardians' scale); quiet line art where the map is quiet (dimmed, or a dot).
        The masterly ★ stands on the pole's top (no longer floating over the top).
      */
      let poleTop: number | null = null;
      if (a.conquered) {
        const quiet = greyed || lod === 'dot', pole = bannerPx(rx, v.lift, phone ? 'phone' : 'desktop');
        /* 2026-12-26 — where his guardian stands as a figure the banner is in his hand (drawn with him, below): never a second one here. */
        const inHand = gf.carries(p.id);
        if (inHand) carried += 1;
        else poleTop = drawBannerSprite(ctx, X, Yt, pole, regions.held?.get(p.id) ?? heldOfPlace(p), quiet, { dark: pal.dark, ink: pal.ink });
        banners += 1; bannerMin = Math.min(bannerMin, pole); if (quiet) bannersQuiet += 1; bannerIds.push(p.id);
      }
      if (p.perfect && poleTop !== null) {
        const sr = Math.max(4.5, Math.min(10, rx * 0.3));
        drawStar(ctx, X, poleTop - sr * 1.05, sr, rgbCss(pal.star), rgbCss(pal.ink));
      } else if (poleTop !== null && !greyed && starOpen(p) && Yt - poleTop >= STAR_OPEN_PX) {
        /* 2026-12-26 — won, but not fully yet: the same star, pale and empty. */
        const sr = Math.max(4.5, Math.min(10, rx * 0.3));
        drawStarOpen(ctx, X, poleTop - sr * 1.2, sr, pal.dark); starsOpen += 1;
      } else if (p.perfect && rx > 3 && !(a.conquered && gf.carries(p.id))) {
        const sr = Math.max(5, Math.min(14, rx * 0.42));
        ctx.fillStyle = rgbCss(mix(top, pal.ink, 0.25));
        ctx.beginPath(); ctx.ellipse(X, Yt, sr * 0.8, sr * 0.8 * v.fore, 0, 0, Math.PI * 2); ctx.fill();
        drawStar(ctx, X, Yt - sr * 2.6 * v.lift, sr, rgbCss(pal.star), rgbCss(pal.ink));
      }
      /* 2026-11-12 (Einstufung) — gutgeschrieben: ein gestrichelter Ring um die Oberseite („vorläufig, durch Prüfung"). */
      if (p.placed && rx > 3) {
        ctx.save();
        ctx.setLineDash([4, 3]); ctx.lineWidth = 1.8; ctx.strokeStyle = rgbCss(pal.ink);
        ctx.beginPath(); ctx.ellipse(X, Yt, rx + 3, ry + 3 * v.fore, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        placedRings += 1;
      }
      /*
        2026-12-04 (Mitgewusst, `implied.ts`) — gekonnt durch das, was darauf aufbaut, nicht durch eigene Antworten: ein
        GEPUNKTETER Ring (runde Punkte) — anders als der gestrichelte der Einstufung und als die Farbe eigener Kenntnis.
      */
      if (p.implied && !p.placed && rx > 3) {
        ctx.save();
        ctx.setLineDash([0.1, 5]); ctx.lineCap = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = rgbCss(pal.ink);
        ctx.beginPath(); ctx.ellipse(X, Yt, rx + 3, ry + 3 * v.fore, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      /* Fällige Karten an einem eroberten Turm: ein kleines Fähnchen, auch von weit. 2026-12-25: the banner's colour says it now (only a tower not drawn as conquered keeps the flag). */
      if (p.due && !a.conquered) { drawDue(ctx, X + Math.max(3, rx * 0.55), Yt - Math.max(1, ry * 0.3), pal, DUE_COLOUR[dueLevel(p.dueShare)]); dueFlags += 1; }
      /* Das Portal: Verweise in andere Welten (nie eine Voraussetzung, nie in Höhe oder Weg). */
      if ((portals?.get(p.id) ?? 0) > 0 && rx > 7) { drawPortal(ctx, X + rx * 0.62, Yt - ry * 0.62, Math.max(2.5, rx * 0.11), pal); portalSigns += 1; }
      if (named) {
        /*
          2026-11-10 (Eigentümer) — DER NAME IN DER OBERSEITE: innerhalb ihres Kreises, mit ihr geneigt (gestaucht wie der Boden);
          passt er nicht, steht sein Anfang da, dann „…". Gezeichnet mit der Säule — eine nähere verdeckt ihn wie den Rest.
          Mit Stern steht er über ihm (der Stern bleibt in der Mitte).
        */
        const fsz = Math.max(9, Math.min(15, rx * 0.3));
        ctx.save();
        ctx.translate(X, Yt);
        ctx.scale(1, v.fore);
        ctx.font = `600 ${fsz.toFixed(1)}px system-ui, sans-serif`;
        /* 2026-11-10 (Eigentümer: „Namen brechen um") — bis zu drei Zeilen, in der Mitte der Oberseite (`wrapText` merkt sich das Ergebnis). */
        const rows = wrapText(ctx, p.label, rx * 1.6, rx > 40 ? 3 : 2);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        const lh = fsz * 1.15;
        rows.forEach((row, i) => {
          const y = (i - (rows.length - 1) / 2) * lh;
          ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(mix(top, pal.surface, 0.5)); ctx.strokeText(row, 0, y);
          ctx.fillStyle = rgbCss(pal.ink); ctx.fillText(row, 0, y);
        });
        ctx.restore();
      }
      };
      marks();
    }
    ctx.globalAlpha = 1;
    treesUpTo(Infinity);
    discsRef.current = discsDrawn;
    canvas.dataset.wmDiscStripes = String(stripeCount);
    canvas.dataset.wmDiscNames = String(discNames);
    canvas.dataset.wmDue = String(dueFlags);
    canvas.dataset.wmBanners = String(banners);
    canvas.dataset.wmBannerMin = Number.isFinite(bannerMin) ? bannerMin.toFixed(1) : '';
    canvas.dataset.wmBannersQuiet = String(bannersQuiet);
    canvas.dataset.wmBannerIds = bannerIds.join(' ');
    canvas.dataset.wmBannersCarried = String(carried);
    canvas.dataset.wmCircles = String(circlesDrawn);
    canvas.dataset.wmPlaced = String(placedRings);
    canvas.dataset.wmLod = `${lods.dot},${lods.plain},${lods.full}`;
    canvas.dataset.wmNamesHidden = String(namesHidden);
    canvas.dataset.wmTrees = String(trees.length);
    /* Das Haus: ein Zeichen auf seiner Platte, „Start". */
    if (scene.home !== null) {
      const [hx, hy] = toScr(v, scene.home.x, scene.home.y, 0);
      const s = Math.max(6, Math.min(16, scene.home.r * v.s * 0.55));
      ctx.fillStyle = rgbCss(pal.ink);
      ctx.beginPath(); ctx.moveTo(hx - s, hy); ctx.lineTo(hx - s, hy - s * 0.9); ctx.lineTo(hx, hy - s * 1.7); ctx.lineTo(hx + s, hy - s * 0.9); ctx.lineTo(hx + s, hy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgbCss(pal.floorDeep); ctx.fillRect(hx - s * 0.25, hy - s * 0.7, s * 0.5, s * 0.7);
      ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(pal.surface); ctx.strokeText(t('cogitaWorld.map.start'), hx, hy + 4);
      ctx.fillStyle = rgbCss(pal.ink); ctx.fillText(t('cogitaWorld.map.start'), hx, hy + 4);
    }
    const topOf = (id: string): [number, number] | null => {
      if (id === HOME_MARK && scene.home !== null) { const [hx, hy] = toScr(v, scene.home.x, scene.home.y, 0); return [hx, hy - Math.max(6, Math.min(16, scene.home.r * v.s * 0.55)) * 1.7]; }
      const jn = scene.junctions.find((x) => x.id === id);
      if (jn !== undefined) { const [jx, jy] = toScr(v, jn.x, jn.y, 0); return [jx, jy - 8]; }
      const d = drawn.find((x) => x.id === id);
      if (d !== undefined) return [d.x, d.top];
      const p = scene.byId.get(id);
      if (p === undefined) return null;
      const [x, y] = toScr(v, p.x, p.y, 0);
      return [x, y];
    };
    /* Das Ziel („Ustaw jako cel", wie im Krajobraz): eine Fahne in der Farbe des Ziels. */
    if (goal !== null) { const at = topOf(goal); if (at !== null) drawFlag(ctx, at[0], at[1], pal, rgbCss(pal.goal)); }
    /* 2026-11-22 (Part B) — die offenen Zadania der Klasse: ein Wimpel an ihrem Turm. */
    if (tasks !== null) for (const id of tasks) { if (id === goal) continue; const at = topOf(id); if (at !== null) drawFlag(ctx, at[0], at[1], pal, rgbCss(pal.lit), true); }
    /* Die Punkte steigen über ihren Orten (Abspielen nach der Rückkehr, nur mit Nagrody) — dann gehen sie in den Zähler. */
    /* 2026-12-24 (guardians order §6, the mood: "no counters flying around"): the points no longer rise — they stand still, small, where
       they were earned (the same schedule), and the text eases in from the surface colour. */
    if (play !== null && play.sched.fade === 0 && play.pb.points.size > 0 && tau >= play.sched.pts0 && tau < play.sched.pts0 + PTS_MS) {
      const q = clamp01((tau - play.sched.pts0) / PTS_MS);
      ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [id, n] of play.pb.points) {
        const d = drawn.find((x) => x.id === id);
        if (d === undefined) continue;
        const y = d.top - d.ry - 14;
        ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(pal.surface); ctx.strokeText(`+${n}`, d.x, y);
        ctx.fillStyle = rgbCss(mix(pal.surface, pal.lit, Math.min(1, q * 4))); ctx.fillText(`+${n}`, d.x, y);
      }
    }
    /* Die Namen der Türme stehen in ihrer Oberseite (oben); die Schrift bleibt für das Folgende gesetzt. */
    ctx.font = NAME_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    /*
      2026-11-10 (Eigentümer: „die Beschreibung des Pfades gehört an den Pfad") — DER NAME AM PFAD: bei jedem Pfad, der Neues
      bringt (kräftig), und bei den gezeigten (Hover, gewählt, Fahrplan); entlang seiner Mitte, aufrecht lesbar, in der Farbe
      des Pfades; nie über einem Turm, einem Turmnamen oder einem anderen Pfadnamen; nur, wo der Pfad lang genug ist.
    */
    {
      const shown = new Set(route ?? []);
      const deepNow = v.s >= DEEP_FROM;
      /* Die gezeigten zuerst (sie gewinnen), dann die längsten. */
      const lenOf = (pts: readonly number[]) => { let s = 0; for (let i = 2; i < pts.length; i += 2) s += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); return s; };
      const screenOf = (i: number) => { const pts = lanesIx.geo[i].lods[simplifyLevel(v.s)]; const out: number[] = []; for (let q = 0; q < pts.length; q += 2) { const [sx, sy] = toScr(v, pts[q], pts[q + 1], 0); out.push(sx, sy); } return out; };
      /*
        2026-11-10 (Eigentümer: „nicht gewählte Pfade grob, ohne Punkte; ein gewählter Pfad zeigt je Folie und Frage einen Punkt") —
        Punkte, Zeichen der Art und Przegląd nur auf gewählten Spuren (dem Weg); was in der Erzählung auseinandergeht und wieder
        zusammenkommt (Verpackungen, Abstecher), als Linien ohne Punkte — erst nah oder gewählt.
        2026-12-04 — nur die Spuren, die hier etwas tragen (Fortschritt, Punkte, Verpackungen nah, Abstecher) und im Bild liegen,
        werden auf den Schirm gerechnet (vorher jede Spur in jedem Bild — auf grossen Karten der grösste Teil der Zeit).
      */
      const near = v.s >= LOCKS_FROM;
      const seenM = groundView(v, size.w, size.h, 16);
      const every: { l: SceneLane; sp: number[]; len: number; k: LaneStroke }[] = [];
      for (let i = 0; i < scene.lanes.length; i += 1) {
        const l = scene.lanes[i];
        if (l.deep && !deepNow) continue;
        if (focus !== null && !laneOn(l, focus.remaining) && !laneOn(l, focus.done)) continue;
        const k = shown.size > 0 && laneOn(l, shown) ? strokeOf(l, focus, shown) : laneStrokes[i];
        const busy = (l.state !== 'travelled' && l.marks.length > 0 && l.seen.some(Boolean)) || k.dots || (l.variants !== null && near) || loopLanes.has(l.section);
        if (!busy || !meets(lanesIx.geo[i], seenM)) continue;
        const sp = screenOf(i);
        const len = lenOf(sp);
        if (len >= 14) every.push({ l, sp, len, k });
      }
      let markCount = 0;
      let variantCount = 0;
      let progressCount = 0;
      const halo0 = rgbCss(mix(pal.surface, pal.land, 0.1));
      for (const { l, sp, len, k: stroke } of every) {
        const col = stroke.tone === 'route' || stroke.tone === 'current' ? pal.lit : mix(pal.ink, pal.land, stroke.tone === 'locked' ? 0.6 : 0.3);
        /*
          2026-11-14 (Eigentümer: „eine begonnene Erzählung: der Pfad bis zur Folie, an der man steht, gefärbt") — DER FORTSCHRITT IN EINER
          SPUR: bis zum zuletzt gesehenen Schritt (dort, wo sein Punkt steht) kräftig in der Farbe des Weges — auch ohne Punkte.
        */
        if (l.state !== 'travelled' && l.marks.length > 0 && l.seen.some(Boolean)) {
          const upTo = (l.seen.lastIndexOf(true) + 1) / (l.marks.length + 1);
          /* 2026-12-04 — das Stück bis dorthin in einem Gang (nicht 25-mal von vorn gemessen). */
          const part = partLine(sp, upTo);
          const mid = along(sp, upTo / 2);
          behind(boxOf(part, 8), groundDepth(mid.x, mid.y), () => {
            ctx.setLineDash([]); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            const path = () => { ctx.beginPath(); for (let q = 0; q < part.length; q += 2) { if (q === 0) ctx.moveTo(part[0], part[1]); else ctx.lineTo(part[q], part[q + 1]); } };
            path(); ctx.strokeStyle = halo0; ctx.lineWidth = stroke.width + 4; ctx.stroke();
            path(); ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = stroke.width + 1.5; ctx.stroke();
          });
          progressCount += 1;
        }
        /* Dieselben Karten anders verpackt: der Pfad teilt sich sichtbar in N Teile und kommt wieder zusammen (nah oder gewählt). */
        if (l.variants !== null && len >= 30 && (near || stroke.dots)) { const vr = l.variants; behind(boxOf(sp, 14), groundDepth(along(sp, 0.5).x, along(sp, 0.5).y), () => {
          /* 2026-11-12 (Eigentümer: „alle Pfade gleich gezeichnet") — die Teilwege wie die Spur selbst: dieselbe Farbe, Breite und Strichelung. */
          ctx.strokeStyle = rgbCss(laneColour(stroke.tone, pal, pal.land)); ctx.lineWidth = stroke.width; ctx.lineCap = 'round'; ctx.setLineDash(stroke.dash);
          for (let k = 1; k <= vr.more; k += 1) {
            const off = (k % 2 === 1 ? 1 : -1) * (6 + 4 * Math.floor((k - 1) / 2));
            ctx.beginPath();
            for (let q = 0; q <= 16; q += 1) {
              const u = q / 16;
              const at = along(sp, vr.from + (vr.to - vr.from) * u);
              const bump = Math.sin(Math.PI * u) * off;
              const x = at.x - Math.sin(at.a) * bump, y = at.y + Math.cos(at.a) * bump;
              if (q === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
          ctx.setLineDash([]);
          variantCount += 1;
        }); }
        /* 2026-11-22 (Eigentümer) — das kleine Schloss am Tor eines Zweiges (mit den Namen der verlangten Türme) fällt weg; die Schlösser auf gesperrten Spuren bleiben. */
        if (!stroke.dots) continue;
        /* Je Folie ein Punkt, je Frage eine Raute, in ihrer Reihenfolge; gesehen gefüllt, sonst hohl; der nächste trägt einen Ring. */
        const n = l.marks.length;
        const room = Math.max(0, Math.floor((len - 26) / 10));
        const count = Math.min(n, room);
        for (let k = 0; k < count; k += 1) {
          const i = count === n ? k : Math.round((k * (n - 1)) / Math.max(1, count - 1));
          const at = along(sp, (k + 1) / (count + 1));
          /* Hinter (oder auf) einer Säule: nicht gezeichnet (die Spur liegt dort unter ihr). */
          if (pickAt(grid, at.x, at.y) !== null) continue;
          const seenHere = l.seen[i] === true;
          behind({ x0: at.x - 9, y0: at.y - 9, x1: at.x + 9, y1: at.y + 9 }, groundDepth(at.x, at.y), () => {
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            if (l.marks[i] === 'question') {
              const r = 4.4;
              ctx.moveTo(at.x, at.y - r); ctx.lineTo(at.x + r, at.y); ctx.lineTo(at.x, at.y + r); ctx.lineTo(at.x - r, at.y); ctx.closePath();
            } else ctx.arc(at.x, at.y, 3.3, 0, Math.PI * 2);
            ctx.fillStyle = seenHere ? rgbCss(col) : halo0;
            ctx.strokeStyle = seenHere ? halo0 : rgbCss(col);
            ctx.fill(); ctx.stroke();
            if (!seenHere && (i === 0 ? stroke.tone === 'current' : l.seen.slice(0, i).every(Boolean))) {
              ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(at.x, at.y, 7.5, 0, Math.PI * 2); ctx.stroke();
            }
          });
          markCount += 1;
        }
        if (l.review && len >= 44) {
          const at = along(sp, Math.max(0.65, 1 - 14 / len));
          ctx.fillStyle = halo0; ctx.strokeStyle = rgbCss(col); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(at.x, at.y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = rgbCss(mix(col, pal.ink, 0.35)); ctx.lineWidth = 1.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(at.x, at.y, 3, -Math.PI * 0.2, Math.PI * 1.45); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(at.x + 3 * Math.cos(-Math.PI * 0.2) + 1.6, at.y + 3 * Math.sin(-Math.PI * 0.2) - 1.2); ctx.lineTo(at.x + 3 * Math.cos(-Math.PI * 0.2), at.y + 3 * Math.sin(-Math.PI * 0.2)); ctx.lineTo(at.x + 3 * Math.cos(-Math.PI * 0.2) - 1.8, at.y + 3 * Math.sin(-Math.PI * 0.2) - 1.2); ctx.stroke();
          markCount += 1;
        }
      }
      canvas.dataset.wmPathMarks = String(markCount);
      canvas.dataset.wmVariants = String(variantCount);
      canvas.dataset.wmLaneProgress = String(progressCount);
      /*
        2026-11-10 (Eigentümer: „ein Abstecher ist eine Schleife an genau diesem Schritt") — DIE ABSTECHER: eine kleine Schleife neben
        dem Pfad an der Stelle des Schrittes; ihre Schritte als Punkte nur nah auf einem gewählten Pfad.
      */
      let loopCount = 0;
      const laneAt = new Map(every.map((x) => [x.l.section, x] as const));
      for (const lp of scene.loops) {
        const it = laneAt.get(lp.section);
        if (it === undefined || it.len < 30) continue;
        /* 2026-12-04 — fern (unter der Nähe der Zeichen) nur auf gewählten Spuren: sonst ist eine grosse Karte voller Kringel. */
        if (v.s < MARKS_FULL && !it.k.dots) continue;
        const at = along(it.sp, lp.at);
        const nx = -Math.sin(at.a), ny = Math.cos(at.a);
        const R0 = 10;
        const cx = at.x + nx * R0, cy = at.y + ny * R0;
        const lc = rgbCss(it.k.dots ? pal.lit : mix(pal.ink, pal.land, 0.4));
        ctx.strokeStyle = lc; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy, R0, 0, Math.PI * 2); ctx.stroke();
        const n = v.s >= 1.2 && it.k.dots ? Math.min(lp.marks.length, 9) : 0;
        const a0 = Math.atan2(-ny, -nx);
        for (let k = 0; k < n; k += 1) {
          const i = n === lp.marks.length ? k : Math.round((k * (lp.marks.length - 1)) / Math.max(1, n - 1));
          const ang = a0 + ((k + 1) / (n + 1)) * Math.PI * 2;
          const px = cx + Math.cos(ang) * R0, py = cy + Math.sin(ang) * R0;
          ctx.beginPath();
          if (lp.marks[i] === 'question') { const r = 3.2; ctx.moveTo(px, py - r); ctx.lineTo(px + r, py); ctx.lineTo(px, py + r); ctx.lineTo(px - r, py); ctx.closePath(); }
          else ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = halo0; ctx.strokeStyle = lc; ctx.lineWidth = 1.3;
          ctx.fill(); ctx.stroke();
        }
        loopCount += 1;
      }
      canvas.dataset.wmLoops = String(loopCount);
      /*
        2026-11-10 (Eigentümer: „eine Gabelung ist ein eigener Punkt zwischen den Türmen") — DIE KNOTEN: eine Gabelung (Gabelzeichen)
        oder ein Tor (Bogen); am Weg und nah steht dabei, wie viele Folien vor ihr liegen und wie viele Wege von ihr ausgehen.
      */
      let junctionCount = 0;
      for (const j of scene.junctions) {
        if (!regions.junctionsShown.has(j.id)) continue;
        const [x, y] = toScr(v, j.x, j.y, 0);
        if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
        const r = Math.max(5, Math.min(9, j.r * v.s * 1.1 + 2));
        /*
          2026-11-12 (Prompt 27) — STRICHZEICHNUNG STATT WEISSER SCHEIBE: ein Ring in der Farbe der Spuren (dunkel auf hellem Boden, hell auf
          dunklem), innen leer; das Gabel- oder Torzeichen im selben Strich, mit einem Hof in der Farbe des Bodens. Der Stand im Strich
          (dünn neu, halber Bogen unterwegs, Haken gegangen und gedämpft); nur eine Gabelung, die auf die Wahl wartet, kräftig in der
          Akzentfarbe. Laut (gefüllt und hell wie früher) nur beim Überfahren, gewählt, oder auf dem geführten Weg bzw. dem Weg zum Ziel.
          Fern: ein kleiner umrandeter Punkt ohne Zeichen. Die Klickfläche bleibt die ganze Form (hitJunction), auch fern.
        */
        const st = markStates.get(j.id) ?? 'new';
        const onWay = focus !== null && focus.nodes.has(j.id);
        const loud = onWay || chosen === j.id || hoverMark === `j:${j.id}`;
        const far = !loud && v.s < MARKS_FULL;
        const track = mix(pal.ink, pal.land, focus !== null ? 0.7 : st === 'locked' ? 0.6 : st === 'done' ? 0.45 : 0.28);
        const col = loud ? pal.lit : st === 'waiting' ? pal.goal : track;
        behind({ x0: x - r - 4, y0: y - r - 4, x1: x + r + 4, y1: y + r + 4 }, depth(v, j.x, j.y), () => {
          if (loud) {
            ctx.fillStyle = rgbCss(pal.surface); ctx.strokeStyle = rgbCss(col); ctx.lineWidth = chosen === j.id ? 3 : 2.2;
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          } else if (far) {
            haloStroke(ctx, pal.land, col, st === 'waiting' ? 2 : 1.4, () => ctx.arc(x, y, 3, 0, Math.PI * 2));
            return;
          } else {
            haloStroke(ctx, pal.land, col, st === 'waiting' ? 2.4 : st === 'locked' || st === 'new' ? 1.5 : 1.8, () => ctx.arc(x, y, r, 0, Math.PI * 2));
          }
          const glyph = () => {
            if (j.kind === 'fork') { const q = r * 0.55; ctx.moveTo(x - q, y); ctx.lineTo(x, y); ctx.lineTo(x + q * 0.8, y - q * 0.75); ctx.moveTo(x, y); ctx.lineTo(x + q * 0.8, y + q * 0.75); }
            else { const q = r * 0.48; ctx.moveTo(x - q, y + q); ctx.lineTo(x - q, y - q * 0.2); ctx.arc(x, y - q * 0.2, q, Math.PI, 0); ctx.lineTo(x + q, y + q); }
          };
          if (loud) { ctx.strokeStyle = rgbCss(mix(col, pal.ink, 0.3)); ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); glyph(); ctx.stroke(); }
          else { haloStroke(ctx, pal.land, col, 1.5, glyph); stateMark(ctx, pal.land, col, x, y, r, st); }
        });
        junctionCount += 1;
      }
      canvas.dataset.wmJunctions = String(junctionCount);
      /* 2026-11-11 (Eigentümer: „die Namen der Pfade stehen nicht auf der Karte — sie erscheinen beim Überfahren") */
      canvas.dataset.wmPathNames = '0';
    }
    /* 2026-12-18 — the map: the lens stops' numbers and the region names, over everything. */
    {
      /*
        2026-12-18 (round 5; r7 B10) — HELPERS: the chosen tower's foundation lies on the ground (`drawChain`); the simple map shows no
        figures (they are the 3D map's, off with reduced motion or by the menu) — only the "×N" label at the foot.
      */
      const ch = regions.chain;
      /* B10: no figures in the simple map (the helpers are counted for the panel and the checks). */
      if (ch !== null) {
        canvas.dataset.wmRgHelpers = `${ch.counts.full},${ch.counts.half},${ch.counts.hollow}`;
      } else canvas.dataset.wmRgHelpers = '';
      /*
        2026-12-24 (GUARDIANS-ORDER §3, §4, §6, §7) — the small warm light on the paths, the flowers on a given-way tower's land, the
        guardians (four round forms, their lights over the head at a fixed size) and the people of the stories (still, with their sign);
        each cut round what stands nearer (`behind`).
      */
      {
        const dark = pal.dark, lift = Math.max(v.lift, 0.6);
        for (let i = 0; i < gf.nRuns; i += 1) {
          const d = gf.runs[i]!, [x, y] = toScr(v, d.x, d.y, 0);
          behind({ x0: x - 9, y0: y - 9, x1: x + 9, y1: y + 9 }, depth(v, d.x, d.y), () => drawRunLight(ctx, x, y, d.a, d.s, dark));
        }
        for (let i = 0; i < gf.nFlowers; i += 1) {
          const f = gf.flowers[i]!, [x, y] = toScr(v, f.x, f.y, 0), r = Math.max(1.2, 1.9 * f.size * v.s);
          behind({ x0: x - r - 1, y0: y - r - 1, x1: x + r + 1, y1: y + r + 1 }, depth(v, f.x, f.y), () => drawFlower(ctx, x, y, r, f.tone, f.k));
        }
        const gh = guardHeightFlat(1 / Math.max(1e-6, v.s * lift), gTier), hits = guardHits.current;
        let nh = 0, dots = 0;
        /* On his tower he stands above it, also at the back of its top: its own body never hides him. */
        const guardD = (p: GuardianPose): number => { const at = p.onTop ? scene.byId.get(p.tower) : undefined; return at === undefined ? depth(v, p.x, p.y) : Math.max(depth(v, at.x, at.y), depth(v, p.x, p.y)); };
        for (let i = 0; i < gf.n; i += 1) {
          const p = gf.poses[i]!, mk = gf.marks[i] ?? null;
          if (p.here <= 0.01) continue;
          if (gf.lods[i] === 1) {
            /* Too small for a figure: a dot of his colour just over the tower (a won one's sign is its banner). */
            if (mk === null || mk.banner === true) continue;
            const [x, y] = toScr(v, p.x, p.y, p.foot), D = guardDotPx((scene.byId.get(p.tower)?.r ?? 0) * pillarWidth * v.s);
            behind({ x0: x - D, y0: y - D * 2, x1: x + D, y1: y + 1 }, guardD(p), () => drawGuardDot(ctx, x, y - D * 0.7, D, guardianColour(hueOf(mk), dark, mk.tone ?? null).body, dark));
            dots += 1;
            continue;
          }
          const [fx, fy] = toScr(v, p.x, p.y, p.foot), hPx = poseHeight(gh, p) * v.s * lift;
          if (fx < -LIGHTS_MAX_PX || fx > size.w + LIGHTS_MAX_PX || fy < -10 || fy - hPx > size.h + 20) continue;
          const u = lightUnit(hPx), ly = fy - hPx * GUARD_TOP - LIGHTS_UP - u * 0.5;
          const s = hits[nh] ?? (hits[nh] = { tower: '', i: 0, fx: 0, fy: 0, tx: 0, ty: 0, h: 0, x: 0, y: 0, u: 0, w: 0, fit: 0 });
          s.tower = p.tower; s.i = i; s.fx = fx; s.fy = fy; s.tx = fx; s.ty = ly - u; s.h = hPx;
          s.x = fx; s.y = ly; s.u = u; s.w = mk === null || mk.banner === true ? 0 : lightsWidth(gf.totals[i] ?? 0, u); nh += 1;
          /* With the banner in his hand his top is the pole's (and a masterly tower's star over it). */
          const pole = mk?.banner === true ? gf.bannerAt(p.tower, gh, guardPole.current) : null;
          if (pole !== null) s.ty = Math.min(fy - hPx, toScr(v, pole.x, pole.y, pole.base)[1] - pole.P * v.s * lift - (scene.byId.get(p.tower)?.perfect === true || starOpen(scene.byId.get(p.tower)) ? 14 : 3));
        }
        guardHitsN.current = nh;
        /* Lives side by side (the gathered circle) give way to each other; then each guardian is drawn, cut round what stands nearer. */
        fitLives(hits, nh);
        for (let k = 0; k < nh; k += 1) {
          const s = hits[k]!, i = s.i, p = gf.poses[i]!, mk = gf.marks[i] ?? null;
          const fx = s.fx, fy = s.fy, hPx = s.h, u = s.u, ly = s.y, fit = s.fit, half = Math.max(hPx * 0.4, fit / 2 + u * 1.5);
          /* 2026-12-25 — the dots may wrap into rows going up: the top (picking, the cut) is the top row's. */
          const holds = mk?.banner === true;
          const lt = mk === null || holds ? u : lightsTop(gf.totals[i] ?? 0, u, fit) + u * 0.5;
          if (!holds) s.ty = Math.min(s.ty, ly - lt);
          const face = toScr(v, p.x + Math.sin(p.yaw), p.y + Math.cos(p.yaw), p.foot)[0] >= fx ? 1 : -1;
          const col = guardianColour(hueOf(mk ?? { tower: p.tower, hue: Number.NaN }), dark, mk?.tone ?? null);
          if (holds) {
            const q = gf.bannerAt(p.tower, gh, guardPole.current), t0 = scene.byId.get(p.tower);
            if (q === null) continue;
            const [px, py] = toScr(v, q.x, q.y, q.base), len = q.P * v.s * lift, side = px >= fx ? 1 : -1;
            behind({ x0: Math.min(fx, px) - half, y0: s.ty - 6, x1: Math.max(fx, px) + len * 0.75 + 4, y1: Math.max(fy, py) + 3 }, guardD(p), () => {
              drawPerson(ctx, fx, fy, hPx, col, p.alpha, p.bow, p.step, face);
              const tip = drawBannerSprite(ctx, px, py, len, mk?.tone ?? 1, false, { dark, ink: pal.ink });
              /* His hand on the pole. */
              ctx.fillStyle = rgbCss(col.head); ctx.strokeStyle = rgbCss(col.feet); ctx.lineWidth = Math.max(0.6, hPx * 0.03);
              ctx.beginPath(); ctx.arc(px - side * 0.5, fy + (py - fy) - hPx * IN_HAND.hand, Math.max(1.2, hPx * IN_HAND.handR), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
              if (t0?.perfect === true) { const sr = Math.max(4.5, Math.min(10, hPx * 0.18)); drawStar(ctx, px, tip - sr * 1.05, sr, rgbCss(pal.star), rgbCss(pal.ink)); }
              else if (starOpen(t0) && len >= STAR_OPEN_PX) { const sr = Math.max(4.5, Math.min(10, hPx * 0.18)); drawStarOpen(ctx, px, tip - sr * 1.2, sr, dark); starsOpen += 1; }
            });
            continue;
          }
          behind({ x0: fx - half, y0: ly - Math.max(u * 2, lt + u), x1: fx + half, y1: fy + 3 }, guardD(p), () => {
            drawPerson(ctx, fx, fy, hPx, col, p.alpha, p.bow, p.step, face);
            if (mk !== null) drawLights(ctx, fx, ly, u, gf.lights[i] ?? 0, gf.totals[i] ?? 0, p.alpha * p.here, mk.bright ?? 0, dark, fit);
          });
        }
        canvas.dataset.wmGuardians = String(nh);
        canvas.dataset.wmStarsOpen = String(starsOpen);
        canvas.dataset.wmGuardDots = String(dots);
        /* For checks: where the guardians stand on the canvas (x0, y0, x1, y1 — feet to lights — and the canvas width in these px). */
        if (nh > 0) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < nh; i += 1) { const s = hits[i]!; x0 = Math.min(x0, s.fx); x1 = Math.max(x1, s.fx); y0 = Math.min(y0, s.ty); y1 = Math.max(y1, s.fy); } canvas.dataset.wmGuardBox = [x0, y0, x1, y1, size.w].map(Math.round).join(','); } else canvas.dataset.wmGuardBox = '';
        const ph: { id: string; fx: number; fy: number; tx: number; ty: number; top: number }[] = [];
        const wh = walkerHeight(1 / Math.max(1e-6, v.s), gTier) * v.s * lift, ink = inkOn(pal), halo = haloOn(pal);
        for (const w of people) {
          const q = walkerAt(w, nowMs, 'off'), [fx, fy] = toScr(v, q.x, q.y, 0), hy = fy - wh * GUARD_TOP;
          const shown = talkShown(w.talk, w.here === true, wh, rgHover.current === `walker:${w.id}`);
          /* Also off the picture: her box goes along with her (never jumps to the story's sign); its pointer ends over her sign, or her head. */
          ph.push({ id: w.id, fx, fy, tx: fx, ty: hy - TALK_UP - TALK_H / 2, top: shown && w.talk !== undefined ? hy - TALK_UP - TALK_H : hy - 2 });
          if (fx < -30 || fx > size.w + 30 || fy < -10 || hy > size.h + 30) continue;
          behind({ x0: fx - 10, y0: hy - TALK_UP - TALK_H, x1: fx + 10, y1: fy + 3 }, depth(v, q.x, q.y), () => {
            drawPerson(ctx, fx, fy, wh, PERSON_2D, 1, 0, -1, 1);
            if (shown && w.talk !== undefined) drawTalkNow(ctx, fx, hy - TALK_UP, talks.current.look(w.id, w.talk, nowMs, motion), ink, halo);
          });
        }
        peopleHits.current = ph;
        canvas.dataset.wmPeople = people.map((w) => `${w.id}:${w.talk ?? ''}`).join(' ');
      }
      drawStops(ctx, v, regions, pal);
      /* Round 4: short labels above towers too narrow for their name on the top. */
      ctx.font = RG_LABEL_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const [id, b] of rgAbove) {
        if (rgTowerNames === null || !rgTowerNames.has(id)) continue;
        const label = regions.towerLabel?.(id) ?? scene.byId.get(id)?.label ?? '';
        ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(haloOn(pal)); ctx.strokeText(label, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
        ctx.fillStyle = rgbCss(inkOn(pal)); ctx.fillText(label, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
      }
      /* Round 4: the badges count up to a new share; a region whose conquered share rose pulses once. */
      const cnt = rgCount.current;
      /* Every forced region counts and pulses (its label shows only on hover). */
      for (const n of regions.areas) {
        if (!n.force || n.badge === null) continue;
        const to = n.badge.shares;
        const e = cnt.get(n.key);
        if (e === undefined) { cnt.set(n.key, { from: to, to, t0: 0 }); continue; }
        if (e.to[0] === to[0] && e.to[1] === to[1] && e.to[2] === to[2]) continue;
        const now3 = rgSharesAt(e, nowMs);
        /* 2026-12-24 (MOTION-ORDER §5: no counters that run up, no flashing) — the share stands at once; the centre's basin rises
           instead (W9, drawHubs). */
        void now3;
        cnt.set(n.key, { from: to, to, t0: 0 });
      }
      for (const [k, t1] of rgPulse.current) { if (nowMs - t1 > PULSE_MS || motion !== 'full') rgPulse.current.delete(k); else rgBusy = true; }
      if (rgPulse.current.size > 0) drawPulse(ctx, v, regions, rgPulse.current, nowMs, pal);
      for (const e of cnt.values()) if (e.t0 > 0 && nowMs - e.t0 < COUNT_MS) rgBusy = true;
      drawNames(ctx, rgNames, pal, (k, b) => { const e = cnt.get(k); return e === undefined ? b.shares : rgSharesAt(e, nowMs); }, rgPct);
      /* Round 5: a region's name with its badge is one target (hover: one line; click: its panel). */
      badgesRef.current = rgNames.map((n) => ({ key: n.key, box: n.box }));
      canvas.dataset.wmRgNames = rgNames.map((n) => n.key).join(' ');
      canvas.dataset.wmRgTowerNames = [...(rgTowerNames ?? [])].join(' ');
    }
    drawnRef.current = drawn;
    window.clearTimeout(groundTimer.current);
    if (settleLater) groundTimer.current = window.setTimeout(() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => drawRef.current()); }, MOVING_MS + 20);
    /* 2026-12-18 (round 4) — the map: while towers grow or shrink, badges count or a region pulses, the next frame. */
    if (basins2D.busy(nowMs) || talks.current.busy(nowMs)) rgBusy = true;
    if (rgBusy) { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => drawRef.current()); }
    canvas.dataset.wmRgBusy = rgBusy ? '1' : '';
    canvas.dataset.wmGraphics = 'simple';
    frames.current.count += 1;
    frames.current.ms.push(performance.now() - t0);
    if (frames.current.ms.length > 600) frames.current.ms.splice(0, frames.current.ms.length - 600);
    canvas.dataset.wmFrame = String(frames.current.count);
    /* 2026-11-24 — für Prüfungen: wohin die Kamera schaut (geführt: dieselbe Mitte wie bei der Lehrerin). */
    canvas.dataset.wmCam = `${c.cx.toFixed(1)},${c.cy.toFixed(1)},${c.rot.toFixed(0)}`;
    canvas.dataset.wmCamFull = `${c.cx.toFixed(4)},${c.cy.toFixed(4)},${c.rot.toFixed(4)},${c.fore.toFixed(6)},${c.s.toFixed(6)}`;
    /*
      2026-12-24 (order "information above the thing", §3) — THE MAP'S ONE BOX over its thing (a tower's top, Start, a laboratory, a
      path's middle, a ground point), after every draw: it moves with the world and leaves the picture with its thing (never clamped).
    */
    for (const bx of boxNow.current) {
      const bel = bx?.el.current ?? null;
      if (bx === null || bel === null || pausedRef.current) continue;
      const a = bx.anchor;
      let at: [number, number] | null = null;
      if (a.kind === 'home') at = topOf(HOME_MARK);
      else if (a.kind === 'tower') {
        const d = drawn.find((x) => x.id === a.id); const t0 = topOf(a.id); at = t0 === null ? null : [t0[0], t0[1] - (d?.ry ?? 0)];
        /* 2026-12-26 — above the banner of a conquered one too (and its star), never over the tower. */
        const pl = d === undefined ? undefined : scene.places.find((q) => q.id === a.id);
        if (at !== null && d !== undefined && pl?.conquered === true) at = [at[0], Math.min(at[1], t0![1] - bannerPx(d.rx, v.lift, phone ? 'phone' : 'desktop') - (pl.perfect || starOpen(pl) ? 14 : 4))];
        /* 2026-12-24 (GUARDIANS §3): his guardian stands on the tower — the box and the arrow stand above his lights, never over his head. */
        const g = at === null ? undefined : guardHits.current.slice(0, guardHitsN.current).find((q) => q.tower === a.id && Math.abs(q.fx - at![0]) < 40);
        if (at !== null && g !== undefined) at = [at[0], Math.min(at[1], g.ty - 4)];
      }
      else if (a.kind === 'lab') { const b = buildingsRef.current.find((x) => x.id === a.id); at = b !== undefined ? [(b.box[0] + b.box[2]) / 2, b.box[1]] : toScr(v, a.x, a.y, 0); }
      else if (a.kind === 'lane') {
        const lane = scene.lanes.find((l) => l.section === a.id);
        if (lane !== undefined && lane.points.length >= 2) { const m = along(withRims(lane, pillarWidth), 0.5); at = toScr(v, m.x, m.y, 0); } else at = toScr(v, a.x, a.y, 0);
      } else if (a.kind === 'walker') {
        /* 2026-12-24 (GUARDIANS §7, found in the browser check): this map draws the story's person — her box hangs above her sign (lock or bubble), never over her. */
        const pp = peopleHits.current.find((q) => q.id === a.id);
        at = pp !== undefined ? [pp.fx, pp.top - 3] : toScr(v, a.x, a.y, 0);
      } else {
        at = toScr(v, a.x, a.y, 0);
        /* 2026-12-26 — the guardians gathered round a chosen centre stand under its box, never behind it (as far as the box is wide). */
        const half = bel.offsetWidth / 2 + 12, lift = Math.max(v.lift, 0.6), up = guardHeightFlat(1 / Math.max(1e-6, v.s * lift), phone ? 'phone' : 'desktop') * GUARD_TOP;
        let over = at[1];
        for (const s of gf.standRound(a.x, a.y)) { const [x, y] = toScr(v, s.x, s.y, 0); if (Math.abs(x - at[0]) < half) over = Math.min(over, y - up * v.s * lift - LIGHTS_UP - 14); }
        if (over < at[1]) at = [at[0], boxOver(at[0], at[1], over, bel.offsetWidth, bel.offsetHeight, size.w)];
      }
      const k = canvas.clientWidth / Math.max(1, size.w);
      /* While its thing is on screen the box shifts sideways to stay inside the stage (its pointer still on the thing); off screen it goes along. */
      placeAbove(bel, at === null ? null : { ...inParent(bel, canvas, at[0], at[1], k), on: true }, undefined, { width: (bel.offsetParent as HTMLElement | null)?.clientWidth ?? canvas.clientWidth });
      if (bx === boxNow.current[0]) canvas.dataset.wmBox = anchorKey(a);
    }
    /* 2026-12-25 (W8) — the next step's trace on the ground: its lane (with its rims) or a ring. */
    const tr = traceNow.current, trEl = tr?.el.current ?? null;
    if (tr !== null && trEl !== null && !pausedRef.current) {
      const a = tr.target, k = canvas.clientWidth / Math.max(1, size.w);
      const lane = a.kind === 'lane' ? scene.lanes.find((l) => l.section === a.id) : undefined;
      const raw = a.kind === 'ring' ? ringPoints(a.x, a.y, a.r).flat() : lane !== undefined && lane.points.length >= 2 ? withRims(lane, pillarWidth) : [...a.ends];
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i + 1 < raw.length; i += 2) { const [sx, sy] = toScr(v, raw[i]!, raw[i + 1]!, 0); pts.push({ x: sx, y: sy }); }
      writeTrace(trEl, canvas, pts, k);
    }
    if (boxNow.current.length > 2) declutterAbove(boxNow.current.slice(2).map((bx) => bx?.el.current ?? null), [boxNow.current[0]?.el.current ?? null, boxNow.current[1]?.el.current ?? null]);
    canvas.dataset.wmMs = (performance.now() - t0).toFixed(2);
    canvas.dataset.wmPillar = pillarWidth.toFixed(3);
    canvas.dataset.wmRadius = (scene.places.length === 0 ? 0 : scene.places[0].r * pillarWidth * v.s).toFixed(2);
    canvas.dataset.wmLit = lit === null ? '' : String(litCount);
    canvas.dataset.wmPortals = String(portalSigns);
    canvas.dataset.wmGoal = goal ?? '';
    canvas.dataset.wmTasks = String(tasks?.size ?? 0);
    canvas.dataset.wmRoute = (route ?? []).join(' ');
    canvas.dataset.wmFaint = (faint ?? []).join(' ');
    canvas.dataset.wmPlaying = play === null || play.t0 === Infinity ? '' : String(play.pb.id);
    canvas.dataset.wmHeld = play !== null && play.t0 === Infinity ? String(play.pb.id) : '';
    canvas.dataset.wmCovered = '0';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, size, scene, pillarWidth, heightScale, route, faint, chosen, t, lit, portals, goal, tasks, focus, hoverLane, hoverMark, markStates, hiddenLanes, laneStrokes, strokeKeys, hubSets, lanesIx, loopLanes, hoverPlace, phone, regions, drawLayer, labMarks, labStages, rgEdge, rgTint, motion, guardians, wholeS, people, shelfDiscs]);

  /* 2026-12-25 (the map at rest: 0 frames) — paused under the 3D map nothing is drawn, so no frame is asked for either (it followed
     every camera cut of the 3D map with an empty frame); coming back it draws at once (the `paused` effect below). */
  const request = useCallback(() => { if (pausedRef.current) return; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(draw); }, [draw]);
  useEffect(() => { request(); }, [request, cam]);
  /* 2026-12-19: a new hover outline fades in (the draw reads it from olRef). */
  useEffect(() => { request(); }, [request, outline?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Abspielen: was sich seit dem letzten Zeigen änderte (einmal je id; jede Eingabe überspringt den Rest) ---------- */
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const finish = useCallback((skipped: boolean) => {
    const play = playRef.current;
    if (play === null) return;
    cancelAnimationFrame(playRaf.current);
    playRef.current = null;
    const emit = onPlaybackRef.current;
    if (!play.conqSent && play.pb.conquered.length > 0) emit?.({ kind: 'conquered', id: play.pb.id, places: play.pb.conquered });
    if (!play.ptsSent && play.total > 0) emit?.({ kind: 'points', id: play.pb.id, n: play.total });
    emit?.({ kind: 'end', id: play.pb.id, skipped });
    drawRef.current();
  }, []);
  const tick = useCallback(() => {
    const play = playRef.current;
    if (play === null) return;
    const tau = performance.now() - play.t0;
    if (!play.conqSent && play.pb.conquered.length > 0 && tau >= play.sched.flash0) { play.conqSent = true; onPlaybackRef.current?.({ kind: 'conquered', id: play.pb.id, places: play.pb.conquered }); }
    if (!play.ptsSent && play.total > 0 && tau >= play.sched.pts0 + PTS_MS) { play.ptsSent = true; onPlaybackRef.current?.({ kind: 'points', id: play.pb.id, n: play.total }); }
    if (tau >= play.sched.end) { finish(false); return; }
    drawRef.current();
    playRaf.current = requestAnimationFrame(tick);
  }, [finish]);
  /* Ein Abspielen, das um `t0` beginnt (Infinity: angehalten — gezeichnet wird der Stand davor). */
  const prepared = useCallback((pb: WorldPlayback, t0: number): Playing => {
    const sched = scheduleOf(pb, motion, (id) => { const p = scene.byId.get(id); return p === undefined ? undefined : [p.x, p.y] as const; }, [scene.extent.cx, scene.extent.cy]);
    const total = [...pb.points.values()].reduce((s, n) => s + n, 0) + pb.rest;
    return { pb, sched, t0, total, fresh: new Set(pb.fresh), changed: new Set([...pb.before.keys(), ...pb.fresh]), conqSent: false, ptsSent: false };
  }, [motion, scene]);
  const start = useCallback((pb: WorldPlayback, after = 0) => {
    if (playRef.current !== null && playRef.current.t0 !== Infinity) finish(true);
    lastPb.current = pb;
    const play = prepared(pb, performance.now() + after);
    const canvas = canvasRef.current;
    if (canvas !== null) { canvas.dataset.wmPlayed = String(pb.id); canvas.dataset.wmPlayedKind = pb.kind; canvas.dataset.wmPlayedMs = play.sched.end.toFixed(0); }
    onPlaybackRef.current?.({ kind: 'start', id: pb.id, points: play.total });
    playRef.current = play;
    if (play.sched.end <= 0) { finish(false); return; }
    tick();
  }, [prepared, finish, tick]);
  useEffect(() => {
    if (size.w === 0) return;
    const play = playRef.current;
    const held = play !== null && play.t0 === Infinity;
    if (playback === null) { if (held) { playRef.current = null; drawRef.current(); } return; }
    /* Angehalten (unter der Tafel): der Stand davor steht still da; ein neuer Stand ersetzt ihn still. */
    if (hold) {
      if (held && play.pb.id === playback.id) return;
      if (play !== null && !held) finish(true);
      playRef.current = prepared(playback, Infinity);
      drawRef.current();
      return;
    }
    if (playedId.current === playback.id) return;
    playedId.current = playback.id;
    start(playback, held ? playAfter : 0);
  }, [playback, palette, size.w, start, hold, playAfter, prepared, finish]);
  useEffect(() => () => cancelAnimationFrame(playRaf.current), []);
  const skip = () => { if (playRef.current !== null) finish(true); };

  /* -- Zeigen und Wählen: über das Raster der gezeichneten Säulen (die vorderste gewinnt) ---------------------------- */
  const hit = (x: number, y: number, grid: PickGrid | null = gridRef.current): string | null => (grid === null ? null : pickAt(grid, x, y));
  const hitHome = (x: number, y: number): boolean => {
    const c = camRef.current;
    if (scene.home === null || c === null) return false;
    const [hx, hy] = toScr(viewOf(c, size.w, size.h), scene.home.x, scene.home.y, 0);
    return Math.hypot(x - hx, y - hy) < Math.max(14, scene.home.r * c.s);
  };
  /**
   * 2026-12-18 (round 5) — the map: WHAT IS UNDER THE POINTER, the topmost first — a region's name and badge, a route's
   * start flag, a building, a tower (levels 1–2), a connector, a route's line, a road (level 2), Start, else the ground. Its box in
   * the canvas's px.
   */
  const rgProbe = (x: number, y: number, touch: boolean): { readonly target: RgTarget; readonly box: ScreenBox } | null => {
    const m = touch ? 6 : 2;
    const inBox = (b: ScreenBox, mm: number) => x >= b[0] - mm && x <= b[2] + mm && y >= b[1] - mm && y <= b[3] + mm;
    /* 2026-12-24 (GUARDIANS-ORDER §3, §7): a guardian or a person — the nearest within reach of the body and what hangs over it (lights,
       sign) — before the towers (one tap, the nearest wins; the host maps a guardian to his tower where no challenge runs); while they
       stand gathered round a region's middle also before its name (`guardiansFirst`). */
    const figureAt = (): { readonly target: RgTarget; readonly box: ScreenBox } | null => {
      const reach = touch ? GUARD_REACH.touch : GUARD_REACH.mouse;
      let best: { readonly target: RgTarget; readonly d: number; readonly box: ScreenBox } | null = null;
      const consider = (s: { readonly fx: number; readonly fy: number; readonly tx: number; readonly ty: number }, target: RgTarget): void => {
        const dx = s.tx - s.fx, dy = s.ty - s.fy, l2 = dx * dx + dy * dy, u = l2 < 1e-9 ? 0 : clamp01(((x - s.fx) * dx + (y - s.fy) * dy) / l2);
        const d = Math.hypot(x - s.fx - u * dx, y - s.fy - u * dy);
        if (d <= reach && (best === null || d < best.d)) best = { target, d, box: [Math.min(s.fx, s.tx) - 8, s.ty, Math.max(s.fx, s.tx) + 8, s.fy] };
      };
      for (let i = 0; i < guardHitsN.current; i += 1) { const s = guardHits.current[i]!; consider(s, { kind: 'guardian', id: s.tower }); }
      for (const s of peopleHits.current) consider(s, { kind: 'walker', id: s.id });
      const b = best as { readonly target: RgTarget; readonly box: ScreenBox } | null;
      return b === null ? null : { target: b.target, box: b.box };
    };
    const early = guardiansFirst(regions.guardians) ? figureAt() : null;
    if (early !== null) return early;
    const nm = badgesRef.current.find((b) => inBox(b.box, m));
    if (nm !== undefined) return { target: { kind: 'region', key: nm.key }, box: nm.box };
    const rh = rgHits.current.routes;
    const sg = rh?.signs.find((b) => inBox(b.box, m));
    if (sg !== undefined) return { target: { kind: 'route', id: sg.id }, box: sg.box };
    const bd = buildingsRef.current.find((b) => inBox(b.box, m + 2));
    if (bd !== undefined) return { target: { kind: 'building', id: bd.id }, box: bd.box };
    const hb = hubsRef.current.find((b) => inBox(b.box, m + 2));
    if (hb !== undefined) return { target: hb.key === '~start' ? { kind: 'start' } : { kind: 'hub', key: hb.key }, box: hb.box };
    const fig = figureAt();
    if (fig !== null) return fig;
    if (regions.level > 0) {
      let id = hit(x, y);
      const g = gridRef.current;
      if (id === null && touch && g !== null) { const k = nearSmall(g.list, x, y); if (k >= 0) id = g.list[k].id; }
      const d = id === null ? undefined : drawnRef.current.find((q) => q.id === id);
      if (id !== null && d !== undefined) return { target: { kind: 'tower', id }, box: [d.x - d.rx, d.top - d.ry, d.x + d.rx, d.bottom + d.ry] };
    }
    /*
      2026-12-24 (order §5 "paths can be tapped only from a tower") — no connector is a target; a route or a lane only while it is one of
      the chosen tower's own paths (`pathPick`), with a small reach beside the line; everything above wins over it, the ground below.
    */
    const near: ScreenBox = [x - 6, y - 6, x + 6, y + 6];
    const pp = regions.pathPick;
    if (pp !== undefined && pp.size > 0) {
      if (rh !== null) {
        for (const ln of rh.lines) {
          if (!pp.has(ln.id)) continue;
          for (const [ax, ay, bx, by] of ln.segs) {
            const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
            const u = L2 === 0 ? 0 : clamp01(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2);
            if (Math.hypot(x - (ax + (bx - ax) * u), y - (ay + (by - ay) * u)) <= 3 + (touch ? 3 : 1)) return { target: { kind: 'route', id: ln.id }, box: near };
          }
        }
      }
      if (regions.level > 0) { const lane = hitLane(x, y); if (lane !== null && pp.has(lane)) return { target: { kind: 'lane', id: lane }, box: near }; }
    }
    if (hitHome(x, y)) return { target: { kind: 'start' }, box: [x - 12, y - 24, x + 12, y + 6] };
    const c = camRef.current;
    if (c === null) return null;
    const [gx, gy] = toGrd(viewOf(c, size.w, size.h), x, y);
    return { target: { kind: 'ground', x: gx, y: gy }, box: [x - 2, y - 2, x + 2, y + 2] };
  };
  /** The probe's box in CSS px of the stage (the canvas may be drawn smaller on a phone). */
  const rgCss = (b: ScreenBox): ScreenBox => { const k = (canvasRef.current?.clientWidth ?? size.w) / Math.max(1, size.w); return [b[0] * k, b[1] * k, b[2] * k, b[3] * k]; };
  const rgKey = (tg: RgTarget | null): string => (tg === null ? '' : tg.kind === 'ground' ? `g:${Math.round(tg.x / 12)},${Math.round(tg.y / 12)}` : tg.kind === 'region' || tg.kind === 'connector' || tg.kind === 'hub' ? `${tg.kind}:${tg.key}` : tg.kind === 'start' ? 'start' : `${tg.kind}:${tg.id}`);
  /** 2026-11-10 — eine Gabelung oder ein Tor unter dem Zeiger. */
  const hitJunction = (x: number, y: number): string | null => {
    const c = camRef.current;
    if (c === null) return null;
    const v = viewOf(c, size.w, size.h);
    let best: string | null = null;
    let bd = Infinity;
    for (const j of scene.junctions) {
      if (!regions.junctionsShown.has(j.id)) continue;
      const [jx, jy] = toScr(v, j.x, j.y, 0);
      const d = Math.hypot(x - jx, y - jy);
      if (d < Math.max(10, j.r * v.s * 1.1 + 6) && d < bd) { bd = d; best = j.id; }
    }
    return best;
  };
  const hitLane = (x: number, y: number): string | null => {
    const c = camRef.current;
    if (c === null) return null;
    const v = viewOf(c, size.w, size.h);
    const [gx, gy] = toGrd(v, x, y);
    /* 2026-12-04 — über das Raster der Strecken (`wmLod.ts`): nur die Spuren in Reichweite des Zeigers. */
    /* 2026-12-18 (round 4) — the map: roads only where they are drawn and tappable (a region of towers). */
    if (!regions.pickRoads) return null;
    const pp = regions.pathPick;
    const i = nearestLane(lanesIx, gx, gy, 5 / v.s, (k) => (scene.lanes[k].deep && v.s < DEEP_FROM) || (!regions.faintLanes && !regions.lanesShown.has(scene.lanes[k].section)) || (regions.onPoint !== undefined && (pp === undefined || !pp.has(scene.lanes[k].section))));
    return i < 0 ? null : scene.lanes[i].section;
  };

  /* -- Gesten ------------------------------------------------------------------------------------------------------------ */
  const drag = useRef<{ id: number; x: number; y: number; cam: WorldCam; turn: boolean; moved: boolean } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const two = useRef<{ d: number; a: number; cam: WorldCam; mx: number; my: number } | null>(null);
  const zoomAt = (factor: number, sx: number, sy: number) => {
    const c = camRef.current;
    if (c === null) return;
    /* §2.7 — höchstens bis eine Säule ein Drittel des Bildes ist; hinein zum nächsten Ort hin, nicht in leeren Boden. */
    const s = Math.max(zoomMin.current, Math.min(zoomMax.current, c.s * factor));
    if (Math.abs(s - c.s) < 1e-9) return;
    /* r8 follow-up: about the point under the cursor / the fingers — it stays where it is on the screen (no jump to the nearest tower). */
    setCam(holdPoint(c, { ...c, s }, size.w, size.h, sx, sy));
  };
  useEffect(() => {
    const el = canvasRef.current;
    if (el === null) return undefined;
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (followingRef.current) return; const r = el.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY / 400), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  const local = (e: React.PointerEvent) => { const r = canvasRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => {
    if (pausedRef.current) return;
    skip();
    cancelAnimationFrame(glideRaf.current);
    const c = camRef.current;
    if (c === null) return;
    canvasRef.current?.setPointerCapture(e.pointerId);
    const p = local(e);
    touches.current.set(e.pointerId, p);
    if (touches.current.size === 2) {
      const [a, b] = [...touches.current.values()];
      two.current = { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), cam: c, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      drag.current = null;
      return;
    }
    drag.current = { id: e.pointerId, x: p.x, y: p.y, cam: c, turn: e.ctrlKey || e.metaKey || e.button === 2, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const p = local(e);
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, p);
    const c = camRef.current;
    if (c === null) return;
    if (two.current !== null && touches.current.size === 2) {
      const [a, b] = [...touches.current.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      const s = Math.max(zoomMin.current, Math.min(zoomMax.current, two.current.cam.s * (d / Math.max(1, two.current.d))));
      const rot = two.current.cam.rot - ((ang - two.current.a) * 180) / Math.PI;
      /* 2026-11-10 — zwei Finger gemeinsam nach unten oder oben: neigen (wie Strg + Ziehen; nach unten neigt nach unten). */
      const fore = two.current.cam.fore + ((a.y + b.y) / 2 - two.current.my) * 0.004;
      /* About the fingers' midpoint at the start: the ground under it stays under it. */
      setCam(holdPoint(two.current.cam, { ...two.current.cam, s, rot, fore }, size.w, size.h, two.current.mx, two.current.my));
      return;
    }
    const dr = drag.current;
    if (dr === null || dr.id !== e.pointerId) {
      if (e.pointerType === 'mouse' && !pausedRef.current) {
        /* 2026-11-12 (Prompt 27) — ein Knoten liegt über allem: unter ihm erreicht der Zeiger weder Turm noch Spur. */
        const jn = hitJunction(p.x, p.y);
        const mark = jn !== null ? `j:${jn}` : null;
        if (mark !== hoverMark) setHoverMark(mark);
        const id0 = mark === null ? hit(p.x, p.y) : null;
        const id = id0 !== null && regions.pickTowers?.has(id0) !== true ? null : id0;
        /* 2026-12-18 (round 5) — the map: whatever is under the mouse explains itself in one line (once per thing). */
        if (regions.onPoint !== undefined) {
          const pr = rgProbe(p.x, p.y, false);
          const k = rgKey(pr?.target ?? null);
          if (k !== rgHover.current) {
            /* GUARDIANS-ORDER §7: a person's lock shows while the mouse is on her — drawn again when it comes or goes. */
            const sign = k.startsWith('walker:') || rgHover.current.startsWith('walker:');
            rgHover.current = k; regions.onPoint(pr?.target ?? null, pr === null ? null : rgCss(pr.box), 'hover');
            if (sign) request();
          }
        }
        const lane = id === null && mark === null ? hitLane(p.x, p.y) : null;
        if (lane !== hoverLane) setHoverLane(lane);
        if (id !== hoverPlace) setHoverPlace(id);
      }
      return;
    }
    const dx = p.x - dr.x, dy = p.y - dr.y;
    /* 2026-12-24 (MAP-USE-ORDER §4) — one limit per pointer type starts the drag and ends the tap (`mapFeel.ts`). */
    if (Math.hypot(dx, dy) >= tapSlop(e.pointerType)) dr.moved = true;
    if (!dr.moved) return;
    if (dr.turn) {
      /* Drehen und neigen um die Mitte des Bildes (sie bleibt stehen); nach unten ziehen neigt nach unten (flacher). */
      /* r8 follow-up: about the point where the drag began (the ground under it stays under it), not the middle of the picture. */
      setCam(holdPoint(dr.cam, { ...dr.cam, rot: dr.cam.rot + dx * 0.35, fore: dr.cam.fore + dy * 0.004 }, size.w, size.h, dr.x, dr.y));
      return;
    }
    const v = viewOf(dr.cam, size.w, size.h);
    const [ax, ay] = toGrd(v, dr.x, dr.y);
    const [bx, by] = toGrd(v, p.x, p.y);
    setCam({ ...dr.cam, cx: dr.cam.cx - (bx - ax), cy: dr.cam.cy - (by - ay) });
  };
  const up = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) two.current = null;
    const dr = drag.current;
    drag.current = null;
    if (dr === null || dr.id !== e.pointerId || dr.moved) return;
    const p = local(e);
    /* 2026-12-18 (round 5) — the map decides every tap itself: the mouse acts at once, a finger hints first, then acts. */
    if (regions.onPoint !== undefined) {
      const pr = rgProbe(p.x, p.y, e.pointerType !== 'mouse');
      rgHover.current = rgKey(pr?.target ?? null);
      regions.onPoint(pr?.target ?? null, pr === null ? null : rgCss(pr.box), e.pointerType === 'mouse' ? 'click' : 'touch');
      return;
    }
    /* Without `onPoint` (static uses): a tower where it can be tapped, a building, a road, else the ground. */
    let id = hit(p.x, p.y);
    if (id === null && e.pointerType === 'touch' && gridRef.current !== null) { const k = nearSmall(gridRef.current.list, p.x, p.y); if (k >= 0) id = gridRef.current.list[k].id; }
    if (id !== null && regions.pickTowers?.has(id) !== true) id = null;
    if (id !== null) { onPick?.(id); return; }
    if (regions.onBuilding !== undefined) {
      const b = buildingsRef.current.find((x) => x.pick && p.x >= x.box[0] - 4 && p.x <= x.box[2] + 4 && p.y >= x.box[1] - 4 && p.y <= x.box[3] + 4);
      if (b !== undefined) { regions.onBuilding(b.id); return; }
    }
    const lane = hitLane(p.x, p.y);
    if (lane !== null) { onPickLane?.(lane); return; }
    if (regions.onGround !== undefined) { const c = camRef.current; if (c !== null) { const [gx, gy] = toGrd(viewOf(c, size.w, size.h), p.x, p.y); regions.onGround(gx, gy); } }
    onPick?.(null);
  };
  const key = (e: React.KeyboardEvent) => {
    skip();
    const c = camRef.current;
    if (c === null) return;
    const step = 60 / c.s;
    if (e.key === '+' || e.key === '=') zoomAt(1.4, size.w / 2, size.h / 2);
    else if (e.key === '-') zoomAt(1 / 1.4, size.w / 2, size.h / 2);
    else if (e.key === 'ArrowLeft') setCam({ ...c, cx: c.cx - step });
    else if (e.key === 'ArrowRight') setCam({ ...c, cx: c.cx + step });
    else if (e.key === 'ArrowUp') setCam({ ...c, cy: c.cy + step });
    else if (e.key === 'ArrowDown') setCam({ ...c, cy: c.cy - step });
    else if (e.key === 'q' || e.key === 'Q') setCam({ ...c, rot: c.rot - 10 });
    else if (e.key === 'e' || e.key === 'E') setCam({ ...c, rot: c.rot + 10 });
    else return;
    e.preventDefault();
  };

  /*
    Für Klickpfade (scripts/wm-click-paths.mjs): wo auf dem Bild ein Ort, das Haus oder ein Abschnitt getroffen wird — ein
    Punkt, den dieselben Treffer-Prüfungen wie ein Klick wirklich ergeben (sonst null).
  */
  useEffect(() => {
    type Hooked = HTMLCanvasElement & {
      wmLocate?: (kind: string, id: string) => [number, number] | null;
      wmPlaces?: () => string[];
      wmCamNow?: () => WorldCam | null;
      wmLanes?: () => { section: string; line: string; state: string; symbol: string | null; from: string; to: string }[];
      wmJunctionList?: () => { id: string; kind: string; ways: number; before: number; open: boolean }[];
      wmDiscs?: () => { id: string; discs: readonly string[] }[];
      wmLookAt?: (place: string, zoom: number) => boolean;
      wmTurn?: (deg: number) => void;
      wmDrawn?: () => readonly DrawnPillar[];
    };
    const el = canvasRef.current as Hooked | null;
    if (el === null) return undefined;
    const label = (id: string) => (id === HOME_MARK ? HOME_MARK : scene.byId.get(id)?.label ?? id);
    el.wmLanes = () => scene.lanes.map((l) => ({ section: l.section, line: l.line, state: l.state, symbol: l.symbol, from: label(l.fromId), to: label(l.toId) }));
    el.wmJunctionList = () => scene.junctions.map((j) => ({ id: j.id, kind: j.kind, ways: j.ways.length, before: j.before.slides, open: j.open }));
    el.wmPlaces = () => scene.places.map((p) => p.id);
    el.wmCamNow = () => camRef.current;
    /* 2026-12-18 — for parity checks: the pillars as drawn this frame (the renderer's label boxes, the same in both modes). */
    el.wmDrawn = () => picked.current.labelBoxes();
    el.wmDiscs = () => scene.places.filter((p) => p.discs.length > 0).map((p) => ({ id: p.id, discs: p.discs }));
    /* Für Prüfungen: die Kamera auf einen Turm, mit diesem Zoom (die Grenzen gelten wie sonst). */
    el.wmLookAt = (place, zoom) => { const p = scene.byId.get(place); const c = camRef.current; if (p === undefined || c === null) return false; setCam({ ...c, cx: p.x, cy: p.y, s: zoom }); return true; };
    el.wmLocate = (kind, id) => {
      const c = camRef.current;
      if (c === null) return null;
      const v = viewOf(c, size.w, size.h);
      const inside = (x: number, y: number) => x > 4 && y > 4 && x < size.w - 4 && y < size.h - 4;
      if (kind === 'place' || kind === 'label') {
        const want = kind === 'label' ? scene.places.find((p) => p.label === id)?.id : id;
        const d = drawnRef.current.find((x) => x.id === want);
        if (d === undefined) return null;
        for (const y of [(d.top + d.bottom) / 2, d.top, d.bottom]) if (inside(d.x, y) && hit(d.x, y) === want && hitJunction(d.x, y) === null) return [d.x, y];
        return null;
      }
      if (kind === 'disc') {
        /* `<turm>#<i>`: die i-te Scheibe von unten, vorn in ihrer Mitte (nur, wenn die Streifen zu sehen sind). */
        const at = id.lastIndexOf('#');
        const place = id.slice(0, at), i = Number(id.slice(at + 1));
        const d = discsRef.current.find((x) => x.id === place);
        if (d === undefined) return null;
        const y = d.base + d.ry - (i + 0.5) * d.step;
        return inside(d.x, y) && hit(d.x, y) === place && hitJunction(d.x, y) === null && discAt(d, d.x, y) === i ? [d.x, y] : null;
      }
      if (kind === 'junction') {
        const j = scene.junctions.find((x) => x.id === id);
        if (j === undefined) return null;
        const [jx, jy] = toScr(v, j.x, j.y, 0);
        return inside(jx, jy) && hitJunction(jx, jy) === id ? [jx, jy] : null;
      }
      if (kind === 'home') {
        if (scene.home === null) return null;
        const [hx, hy] = toScr(v, scene.home.x, scene.home.y, 0);
        for (const [x, y] of [[hx, hy], [hx, hy + 4], [hx + 6, hy]]) if (inside(x, y) && hit(x, y) === null && hitHome(x, y)) return [x, y];
        return null;
      }
      const lane = scene.lanes.find((l) => l.section === id);
      if (lane === undefined) return null;
      const pts = withRims(lane, pillarWidth);
      for (const f of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
        const a = along(pts, f);
        const [x, y] = toScr(v, a.x, a.y, 0);
        if (inside(x, y) && hit(x, y) === null && !hitHome(x, y) && hitJunction(x, y) === null && hitLane(x, y) === id) return [x, y];
      }
      return null;
    };
    el.wmTurn = (deg) => { const c = camRef.current; if (c !== null) setCam({ ...c, rot: c.rot + deg }); };
    return () => { delete el.wmLocate; delete el.wmLanes; delete el.wmPlaces; delete el.wmCamNow; delete el.wmJunctionList; delete el.wmDiscs; delete el.wmLookAt; delete el.wmTurn; };
  });

  /*
    Der gewählte Ort bleibt im Bild (auch wenn die Karte für ein Feld niedriger wird): sonst schiebt sich die Karte zu ihm.
    Nur, wenn ein Ort neu gewählt wird oder die Karte niedriger wird — nicht bei jeder anderen Grössenänderung (sonst nähme
    eine Bildlaufleiste „Cały świat" gleich wieder zurück).
  */
  const keptView = useRef<{ chosen: string | null; h: number }>({ chosen: null, h: 0 });
  useEffect(() => {
    const was = keptView.current;
    keptView.current = { chosen, h: size.h };
    if (chosen === was.chosen && !(size.h < was.h)) return;
    const c = camRef.current;
    const p = chosen === null ? undefined : scene.byId.get(chosen);
    if (c === null || p === undefined || size.w === 0) return;
    const [x, y] = toScr(viewOf(c, size.w, size.h), p.x, p.y, 0);
    const m = 40;
    if (x < m || x > size.w - m || y < m * 1.5 || y > size.h - m) setCam({ ...c, cx: p.x, cy: p.y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, size.w, size.h]);

  useImperativeHandle(ref, () => ({
    fit: () => { if (size.w > 0) setCam(fitCam(size.w, size.h, camRef.current?.rot ?? -20, camRef.current?.fore ?? FORE_FIRST)); },
    flyTo: (box) => {
      const c = camRef.current;
      if (size.w === 0 || c === null) { pendingFly.current = box; return; }
      const want = fitViewIn([{ x: box[0], y: box[1], r: 0 }, { x: box[2], y: box[1], r: 0 }, { x: box[0], y: box[3], r: 0 }, { x: box[2], y: box[3], r: 0 }], size.w, size.h, c?.rot ?? -20, c?.fore ?? FORE_FIRST, insetRef?.current ?? NO_INS);
      glideTo(want.cx, want.cy, want.s);
    },
    replay: () => { if (lastPb.current !== null) start(lastPb.current); },
    glide: (kind, id) => { if (kind === 'place') glidePlace(id); else glideSection(id); },
    spot: (kind, id) => {
      const canvas = canvasRef.current;
      const c = camRef.current;
      if (canvas === null || c === null || size.w === 0) return null;
      let x: number, y: number;
      if (kind === 'home') {
        /* 2026-12-22 (order A) — the house */
        if (scene.home === null) return null;
        [x, y] = toScr(viewOf(c, size.w, size.h), scene.home.x, scene.home.y, 0);
      } else if (kind === 'place') {
        const d = drawnRef.current.find((q) => q.id === id);
        if (d === undefined) return null;
        x = d.x; y = d.top + Math.min(14, (d.bottom - d.top) / 3);
      } else {
        const lane = scene.lanes.find((l) => l.section === id);
        if (lane === undefined) return null;
        const a = along(withRims(lane, pillarWidth), 0.5);
        [x, y] = toScr(viewOf(c, size.w, size.h), a.x, a.y, 0);
      }
      if (x < 0 || y < 0 || x > size.w || y > size.h) return null;
      const r = canvas.getBoundingClientRect();
      return { x: r.left + (x * r.width) / size.w, y: r.top + (y * r.height) / size.h };
    },
    guardianSpot: (tower) => {
      const canvas = canvasRef.current, s = guardHits.current.slice(0, guardHitsN.current).find((q) => q.tower === tower);
      if (canvas === null || s === undefined || size.w === 0) return null;
      const r = canvas.getBoundingClientRect(), x = s.fx, y = s.fy - s.h * 0.45;
      return { x: r.left + (x * r.width) / size.w, y: r.top + (y * r.height) / size.h };
    },
    painted: () => {
      const canvas = canvasRef.current;
      return !pausedRef.current && canvas !== null && canvas.isConnected && canvas.width > 0 && canvas.height > 0 && frames.current.count > shownAt.current;
    },
    redraw: () => { if (!pausedRef.current) draw(); },
    frames: frames.current,
    view: () => {
      const c = camRef.current;
      if (c === null || size.w === 0) return null;
      const v = viewOf(c, size.w, size.h);
      const pts = [toGrd(v, 0, 0), toGrd(v, size.w, 0), toGrd(v, 0, size.h), toGrd(v, size.w, size.h)];
      const [cx, cy] = toGrd(v, size.w / 2, size.h / 2);
      return { x0: Math.min(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), x1: Math.max(...pts.map((q) => q[0])), y1: Math.max(...pts.map((q) => q[1])), cx, cy };
    },
    moving: () => drag.current !== null || two.current !== null || performance.now() < glideUntil.current,
    flyLeft: () => Math.max(0, glideUntil.current - performance.now()),
    slideTo: (x, y) => { glideTo(x, y); },
    groundAt: (sx, sy) => {
      const c = camRef.current, cv = canvasRef.current;
      if (c === null || cv === null || size.w === 0) return null;
      const k = cv.clientWidth / Math.max(1, size.w);
      const g = toGrd(viewOf(c, size.w, size.h), sx / Math.max(1e-6, k), sy / Math.max(1e-6, k));
      return [g[0], g[1]];
    },
    /* MOTION-ORDER §4 "one tap: everything at its end" — the camera too (2026-12-25, browser check 9: a skipped gathering's glide still
       drew under the first question). */
    skip: () => {
      const w = glideWant.current;
      if (w !== null) { cancelAnimationFrame(glideRaf.current); glideWant.current = null; glideUntil.current = 0; setCam(w); }
      guards.current.skip(performance.now()); if (!pausedRef.current) draw();
    }
  }), [scene, size, setCam, fitCam, draw, start, glidePlace, glideSection, pillarWidth]);

  /* Shown again (the 3D map gave up or simple was chosen): a frame at once, counted from here for `painted`. */
  const shownAt = useRef(0);
  useEffect(() => { if (!paused) { shownAt.current = frames.current.count; draw(); } }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Erscheint der Knopf (oder ändert er sich), gleich an seine Stelle. */
  useEffect(() => { if (box !== null || arrow !== null || trace !== null) draw(); }, [anchorKey(box?.anchor ?? null), anchorKey(arrow?.anchor ?? null), traceKey(trace)]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = cam;
  return (
    <div className={`cg-wm${compact ? ' is-compact' : ''}`} data-world-map={scene.places.length} data-world-lanes={scene.lanes.length}>
      <div ref={boxRef} className="cg-wm-stage" style={stageH === null ? undefined : { height: stageH, minHeight: 0 }} data-world-stage-h={stageH ?? ''}>
        <canvas ref={canvasRef} className={`cg-wm-canvas${paused ? ' is-hidden' : ''}`} tabIndex={0} aria-label={t('cogitaWorld.map.label', { count: scene.places.length })}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
          onPointerLeave={(e) => { if (regions.onPoint !== undefined && rgHover.current !== '' && e.pointerType === 'mouse') { /* a finger leaves on every lift: its line stays until the next tap */ rgHover.current = ''; regions.onPoint(null, null, 'hover'); } setHoverLane(null); setHoverMark(null); setHoverPlace(null); }} onContextMenu={(e) => e.preventDefault()} data-world-canvas="" data-world-paused={paused ? '1' : ''} />
        {over}
        {/* 2026-11-11 (Eigentümer: „die Leiste unter der Karte ist nicht nötig") — nur „ganze Welt" als kleines Zeichen auf der Karte (auch: Doppelklick auf freien Boden). */}
        {/* 2026-11-24 — geführt: nichts lässt sich bewegen oder anklicken (ein Schild über dem Bild). */}
        {following && <div className="cg-wm-followshield" aria-hidden="true" data-world-follow-shield="" />}
        {c !== null && !following && tools !== false && (
          <button type="button" className="cg-wm-fitbtn" onClick={() => { if (onFit !== undefined) onFit(); else setCam(fitCam(size.w, size.h, c.rot, c.fore)); }} aria-label={t('cogitaWorld.map.whole')} title={t('cogitaWorld.map.whole')} data-world-fit="">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
          </button>
        )}
        {/* 2026-11-12 — das Licht der Karte: Tageszeit nach der Uhr (Vorgabe), eine festgehaltene Tageszeit, hell, dunkel — ein Knopf mit Auswahl. */}
        {c !== null && lightMenu && tools !== false && (
          <div className="cg-wm-lightmenu" role="menu" aria-label={t('cogitaWorld.map.lightLabel')} data-world-light-menu="">
            {MAP_LIGHTS.map((l) => (
              <button key={l} type="button" role="menuitemradio" aria-checked={l === light} className={`cg-wm-lightitem${l === light ? ' is-on' : ''}${l === 'light' ? ' is-sep' : ''}`}
                onClick={() => setLight(l)} data-world-light-choose={l}>
                {l === 'day' || l === 'light' || l === 'dark' ? t(`cogitaWorld.map.light.${l}`) : t(`cogitaWorld.map.phaseFixed`, { phase: t(`cogitaWorld.map.phase.${l}`) })}
              </button>
            ))}
          </div>
        )}
        {c !== null && !following && tools !== false && (
          <button type="button" className="cg-wm-fitbtn cg-wm-lightbtn" onClick={() => setLightMenu((v) => !v)} aria-haspopup="menu" aria-expanded={lightMenu}
            aria-label={`${t('cogitaWorld.map.lightLabel')}: ${t(`cogitaWorld.map.light.${light === 'light' || light === 'dark' ? light : 'day'}`)}`}
            title={`${t('cogitaWorld.map.lightLabel')}: ${light === 'light' || light === 'dark' ? t(`cogitaWorld.map.light.${light}`) : `${t('cogitaWorld.map.light.day')}${palette.phase === null ? '' : ` — ${t(`cogitaWorld.map.phase.${palette.phase}`)}`}`}`}
            data-world-light={light} data-world-phase={palette.phase ?? ''}>
            {light === 'light' ? <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" /></svg>
              : light === 'dark' ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.8 10.4A5.5 5.5 0 0 1 5.6 3.2a5.5 5.5 0 1 0 7.2 7.2z" /></svg>
                : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 11.5h12M4.5 11.5a3.5 3.5 0 0 1 7 0M8 4v1.5M3.6 6.6l1 1M12.4 6.6l-1 1" /></svg>}
          </button>
        )}
      </div>

    </div>
  );
});

/** 2026-12-18 (r7) — the buttons over the chosen tower, the same markup in the 2D and the 3D map. */
export function TowerButtons({ buttons }: { readonly buttons: readonly TowerButton[] }) {
  return (
    <>
      {buttons.map((b) => (
        <button key={b.key} type="button" className={b.arrow === true ? 'cg-wm-tourarrow' : `wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small cg-wm-towermore' : ''}${b.pulse === true ? ' cg-wm-pulse' : ''}${b.score !== undefined ? ' cg-wm-need is-score' : b.tone === undefined ? '' : ` cg-wm-need is-${b.tone}`}`} title={b.title}
          ref={b.score === undefined ? undefined : (el) => { el?.style.setProperty('--score-h', scoreHue(b.score!).toFixed(1)); }}
          onClick={() => { b.peek?.(false); b.onClick(); }} onPointerEnter={() => b.peek?.(true)} onPointerLeave={() => b.peek?.(false)} onFocus={() => b.peek?.(true)} onBlur={() => b.peek?.(false)} {...Object.fromEntries(Object.entries(b.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{b.label}</button>
      ))}
    </>
  );
}

/** Der Rahmen einer Linie auf dem Schirm (mit Rand). */
function boxOf(pts: readonly number[], pad: number): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

