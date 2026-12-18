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
 */

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef } from 'react';

import type { T } from '../../core/i18n';
import { useMotion } from '../../ui/motion';
import type { WorldCam } from '../worldView';
import { mix, rgbCss, type Rgb } from './wmColors';
import type { LockSymbol } from './wmConditions';
import { nameCovered, pickAt, type DrawnPillar, type PickGrid } from './wmPick';
import { depth, fitView, FORE_HIGH, FORE_LOW, maxZoom, stageHeightFor, toGrd, toScr, viewOf, zoomAnchor } from './wmCamera';
import { BEACH, islandOf } from './wmIsland';
import { greyPlace, type RouteFocus } from './wmFocus';
import { dueLevel, laneOn, laneStroke, LANE_RANK, nameOnTop, type LaneStroke, type Scene, type ScenePlace, type SceneLane } from './wmScene';
import { along, baseRaster, LOD_DOT, nearSmall, partLine, simplifyLevel, canvasDpr, detailFits, discNamesShown, groundView, laneIndex, lodOf, meets, minZoom, nearestLane, wantsDetail, withRims } from './wmLod';
import { pillarHeight } from './wmState';
import { scoreColour, scoreHue } from '../scoreColour';
import { hourOf, keepLight, keptLight, mapPalette, MAP_LIGHTS, type MapLight, type MapPalette } from './wmDaylight';
import { clamp01, DOT_OF, easeInOut, FLASH_MS, PTS_MS, scheduleOf, type PlaySchedule, type WorldPlayback } from './wmViews';
import { zoomFor, type SharedCam } from '../follow/followModel';
import type { Ghost, Outline } from './wmParts';
import { COUNT_MS, drawBorders, drawChain, drawHelpers, drawMarks, drawNames, drawPulse, drawRoads, drawRoutes, drawStops, ease, FLAT, helperSlot, HELPER_STEP_MS, HELPER_WAIT_MAX, HELPER_WALK_MS, haloOn, inkOn, paintRelief, paintTints, planNames, PULSE_MS, READY, stopBoxes, tintKey, towerNameSet, type PlannedName, type RegionLayer, type RgTarget, type RouteHits, type ScreenBox } from './regions/rgDraw';
import { growMs, reliefOf, stackHeight, staggerMs, type ReliefGrid } from './regions/rgEffort';
import { fullRenderer, glSupport, HeightAnimator, oklchRgb, reliefLift, simpleRenderer, type FrameGround, type FrameHelpers, type FrameLane, type FramePillar, type FrameRelief, type FrameSea, type MapRenderer, type Rgb3 } from './wmRenderer';
import { reportFrame, useGraphics, type GlFailure } from './wmGraphics';
import { GraphicsNotice, GraphicsQuestion } from './GraphicsQuestion';
import type { GlRenderer } from './gl/wmGl';

const NO_GHOSTS: readonly Ghost[] = [];
const NO_OUTLINES: readonly Outline[] = [];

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

/** Ab diesem Zoom tragen gesperrte Wege ihr Schloss (fern bleibt die Karte ruhig). */
const LOCKS_FROM = 0.9;

/**
 * 2026-11-10 — DIE SCHEIBEN unter einem Turm: jede gleich hoch (Einheiten); höchstens so viele gezeichnet. Streifen ab so vielen
 * Bildpunkten je Scheibe, ihre Namen ab so vielen.
 */
const DISC_H = 7;
const DISC_MAX = 40;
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
  /** 2026-12-18 (the regions view) — glide the camera so a ground box [x0, y0, x1, y1] fills the picture. */
  flyTo(box: readonly [number, number, number, number]): void;
  /** 2026-11-14 — nah an einen Turm (der Rundgang: Scheiben sichtbar). */
  lookAt(place: string, zoom: number): void;
  /** Zu einem Ort fliegen. */
  focus(place: string): void;
  /** Für Messungen: die Kamera drehen (Grad) und neu zeichnen. */
  rotate(deg: number): void;
  /** Das letzte Abspielen noch einmal („Pokaż zmiany"). */
  replay(): void;
  /** 2026-11-10 — gleitend zu einem Turm oder zur Mitte einer Spur (der geführte Weg: Schritt um Schritt). */
  glide(kind: 'place' | 'section', id: string): void;
  /**
   * 2026-11-12 — wo ein Turm (oben an seinem Schaft) oder die Mitte eines Pfades gerade im Fenster steht (Bildschirmpunkte,
   * wie getBoundingClientRect) — dorthin fliegt, was der Abschluss gebracht hat. Ausserhalb des Bildes: null.
   */
  spot(kind: 'place' | 'section', id: string): { readonly x: number; readonly y: number } | null;
  readonly frames: { count: number; ms: number[] };
}

/** Was beim Abspielen geschieht: der Anfang (mit den Punkten), die Punkte kommen an, Orte sind erobert, das Ende. */
export type PlayEvent =
  | { readonly kind: 'start'; readonly id: number; readonly points: number }
  | { readonly kind: 'points'; readonly id: number; readonly n: number }
  | { readonly kind: 'conquered'; readonly id: number; readonly places: readonly string[] }
  | { readonly kind: 'end'; readonly id: number; readonly skipped: boolean };

interface PillarsProps {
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
  /** Die Navigation auf der Karte (§8.3): ein Wimpel am jetzigen Schritt, eine Fahne am Ziel, Gabeln, wo man abbiegen kann. */
  readonly marks?: { readonly start: string | null; readonly target: string | null; readonly forks: readonly string[] } | null;
  readonly memoryKey: string;
  readonly t: T;
  readonly onHover?: (place: string | null, at: { x: number; y: number } | null) => void;
  readonly onPick?: (place: string | null) => void;
  readonly onPickLane?: (section: string) => void;
  readonly onPickHome?: () => void;
  /** 2026-11-10 — eine Gabelung oder ein Tor angeklickt. */
  readonly onPickJunction?: (id: string) => void;
  /** Doppelklick (Doppeltippen) auf eine Säule: „Prowadź mnie tutaj". */
  readonly onLead?: (place: string) => void;
  /** 2026-11-11 — ein Pfad unter dem Zeiger (Maus): seine Beschreibung in einer Blase; er leuchtet dezent. */
  readonly onHoverLane?: (section: string | null, at: { x: number; y: number } | null) => void;
  /** 2026-11-10 — Doppelklick auf freien Boden: die ganze Karte, ohne Weg (die Karte passt sich selbst ein). */
  readonly onPlain?: () => void;
  /** 2026-11-10 — direkt unter dem Bild der Karte (der Weg Schritt für Schritt): die Karte bleibt ganz zu sehen. */
  readonly under?: React.ReactNode;
  /**
   * 2026-11-14 (Eigentümer: „einfacher — nur die zwei Möglichkeiten als Knöpfe über dem Turm") — Knöpfe über einem Turm (folgen der
   * Kamera wie `startAction`); `line`: umrandet.
   */
  readonly towerActions?: { readonly place: string; readonly kind?: 'place' | 'section' | 'sign'; readonly buttons: readonly TowerButton[] } | null;
  /**
   * 2026-11-14 (Eigentümer: „über dem Turm fliegt ein Knopf: Start") — ein Knopf über dem Ort des jetzigen Schrittes (`marks.start`,
   * sonst das Ziel); er folgt der Kamera (in jedem Bild gesetzt, ohne React). null: keiner.
   */
  readonly startAction?: { readonly label: string; readonly onClick: () => void; /** 2026-11-14 (Eigentümer) — wo der nächste Schritt liegt: sein Turm oder die Mitte seiner Spur (nicht das Ziel). */ readonly at: { readonly kind: 'place' | 'section'; readonly id: string } } | null;
  readonly compact?: boolean;
  /** Vollbild: die Bühne nimmt das ganze Fenster (keine eigene Höhe). */
  readonly full?: boolean;
  /** Ein Feld steht unter der Karte (schmal): die Karte wird niedriger, damit beides zu sehen ist — nichts liegt verdeckt. */
  readonly squeeze?: boolean;
  /**
   * 2026-11-10 (Eigentümer: „ist ein Ziel gewählt, zeigt die Karte den Weg, alles andere grau") — der Weg zum gewählten Ziel: was
   * noch zu gehen ist kräftig mit Punkten, was gegangen ist dünn und gedämpft, alles andere grau (auch die Landschaft).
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
   * `hold` wieder false ist — dann nach `playAfter` ms (so lange fliegt, was die Tafel gebracht hat, zu den Türmen).
   */
  readonly hold?: boolean;
  readonly playAfter?: number;
  /**
   * 2026-11-12 (Prompt 25) — WEGWEISER der Wege zu einer Frage (`wmPaths.ts` `signsOf`): ein kleiner Pfosten mit einem Schild „?"
   * neben seinem Anker, ohne eigene Karten; sein Stand als Zeichen am Schild (leer · halb · Haken). Ein Klick: `onPickSign`.
   */
  readonly signs?: readonly MapSign[];
  readonly chosenSign?: string | null;
  readonly onPickSign?: (key: string) => void;
  /**
   * 2026-11-24 (Klasse wählen) — Abschnitte, die die Klasse nicht sieht: grau und gestrichelt (die Lehrerin kann sie wieder
   * einschalten). Eine Spur ist grau, wenn alle ihre Abschnitte darin sind.
   */
  readonly hiddenLanes?: ReadonlySet<string> | null;
  /**
   * 2026-11-24 (Tryb prowadzony) — die Kamera als Ausschnitt nach jeder Änderung (die Lehrerin führt: ihr Gerät schickt sie), und
   * GEFÜHRT: die Kamera kommt von aussen (`follow`), keine Eingabe, keine Knöpfe — die Karte der Schüler und der Leinwand.
   */
  readonly onCamera?: (cam: SharedCam) => void;
  readonly follow?: SharedCam | null;
  readonly following?: boolean;
  /**
   * 2026-12-10 (eine Welt in Teilen, `wmParts.ts`) — graue Türme ausserhalb der geladenen Teile (an ihrer gespeicherten Stelle, nur zum
   * Sehen; ein Klick: `onPickGhost`) und die Umrisse der geladenen Teile mit ihren Namen.
   */
  readonly ghosts?: readonly Ghost[];
  readonly outlines?: readonly Outline[];
  readonly onPickGhost?: (id: string) => void;
  /**
   * 2026-12-18 (the regions view, `regions/rgScene.ts`) — a plainer look on the same pillars: a flag in the place's colour on
   * conquered towers, an ink outline on met ones, small marks at the foot towards neighbouring regions, small houses (labs) on the
   * ground. Absent (the classic map): nothing of it is drawn.
   */
  readonly plainLook?: PlainLook | null;
  /** Remember the camera between openings (localStorage, per `memoryKey`). The regions view passes false: it stores nothing. */
  readonly keepCamera?: boolean;
  /**
   * 2026-12-18 (round 3, `regions/rgDraw.ts`) — the regions view on the same island: territories, borders, names by level of detail,
   * connectors, buildings, Start's roads, a lens line, dimmed towers and lanes, a budget of tower names. Absent (the classic map):
   * nothing of it is drawn and nothing else changes.
   */
  readonly regions?: RegionLayer | null;
}

/** See `plainLook`. Angles in world radians (0 = +x). */
export interface PlainLook {
  readonly flags: ReadonlySet<string>;
  readonly outlined: ReadonlySet<string>;
  readonly sides: ReadonlyMap<string, readonly number[]>;
  readonly houses: readonly { readonly x: number; readonly y: number }[];
}

interface MapSign {
  readonly key: string; readonly x: number; readonly y: number; readonly paths: readonly string[]; readonly status: 'new' | 'going' | 'done';
  /** 2026-11-12 (Prompt 27) — ein Weg hier wartet auf die Wahl (alle Schritte gegangen, der Abschluss offen): kräftiger Strich in der Akzentfarbe. */
  readonly ready?: boolean;
  /** Ein Weg hier ist das Ziel oder wird gerade geführt: laut (gefüllt und hell). */
  readonly loud?: boolean;
  /** 2026-11-24 — die Klasse sieht ihn nicht (beim Wählen): blass. */
  readonly off?: boolean;
}

/** 2026-11-12 (Prompt 27) — unter dieser Nähe sind Knoten nur ein umrandeter Punkt und Wegweiser ein kleines Quadrat mit „?". */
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

const camKey = (k: string) => `cg-wm2-cam:${k}`;
function keptCam(k: string): WorldCam | null {
  try {
    const raw = localStorage.getItem(camKey(k));
    if (raw === null) return null;
    const c = JSON.parse(raw) as WorldCam;
    return [c.s, c.cx, c.cy, c.rot, c.fore].every((v) => typeof v === 'number' && Number.isFinite(v)) ? c : null;
  } catch { return null; }
}
function keepCam(k: string, c: WorldCam): void { try { localStorage.setItem(camKey(k), JSON.stringify(c)); } catch { /* ohne Speicher */ } }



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

/** Das Gabelzeichen an einem Umsteigeort, an dem man abbiegen kann (§8.3). */
/**
 * 2026-12-10 — EINE WELT IN TEILEN: je geladener Teil ein gestrichelter Umriss mit seinem Namen; ausserhalb graue Scheiben (die Türme
 * anderer Teile, die hier vorausgesetzt werden), ihr Name erst, wenn sie gross genug sind.
 */
function drawParts(ctx: CanvasRenderingContext2D, v: ReturnType<typeof viewOf>, outlines: readonly Outline[], ghosts: readonly Ghost[], pal: Palette, w: number, h: number): void {
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = rgbCss(mix(pal.ink, pal.land, 0.35));
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const o of outlines) {
    ctx.beginPath();
    for (let i = 0; i < o.points.length; i += 2) { const [x, y] = toScr(v, o.points[i]!, o.points[i + 1]!, 0); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.closePath();
    ctx.stroke();
    const [lx, ly] = toScr(v, o.label.x, o.label.y, 0);
    if (lx < -200 || lx > w + 200 || ly < -40 || ly > h + 40) continue;
    const tw = ctx.measureText(o.name).width;
    ctx.fillStyle = rgbCss(pal.surface);
    ctx.fillRect(lx - tw / 2 - 6, ly - 18, tw + 12, 18);
    ctx.fillStyle = rgbCss(pal.ink);
    ctx.fillText(o.name, lx, ly - 5);
  }
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  for (const g of ghosts) {
    const [x, y] = toScr(v, g.x, g.y, 0);
    const R = Math.max(5, g.r * v.s);
    if (x + R < 0 || x - R > w || y + R < 0 || y - R > h) continue;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = rgbCss(mix(pal.land, pal.ink, 0.18));
    ctx.beginPath(); ctx.ellipse(x, y, R, R * v.fore, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = rgbCss(mix(pal.ink, pal.land, 0.5));
    ctx.stroke();
    if (R >= 14 && g.label !== '') { ctx.globalAlpha = 0.75; ctx.fillStyle = rgbCss(pal.ink); ctx.font = '500 11px system-ui, sans-serif'; ctx.fillText(g.label, x, y + R * v.fore + 13); }
  }
  ctx.restore();
}

function drawFork(ctx: CanvasRenderingContext2D, x: number, y: number, pal: Palette): void {
  ctx.save();
  ctx.fillStyle = rgbCss(pal.surface);
  ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 4.5); ctx.lineTo(x, y); ctx.lineTo(x - 3.8, y - 4); ctx.moveTo(x, y); ctx.lineTo(x + 3.8, y - 4); ctx.stroke();
  ctx.restore();
}

/** 2026-12-18 (round 4) — the regions view's short tower labels (above a tower too narrow for its name on the top). */
const RG_LABEL_FONT = '600 11px system-ui, sans-serif';
/**
 * 2026-12-18 (round 5) — a tower's drawn height now (regions view, world units): from → to after its start, over `ms`; through its
 * discs disc by disc (`stackHeight`), then its own part. Reduced motion: at once (the view fades instead).
 */
/** Round 5: a flat tower (island, outside the focus) — a stub this high at most (world units, before the height scale). */
const RG_FLAT_H = 2.6;
/** Round 5: the terrain's reference height (world units, before the height scale): a hill this high is as high as it gets. */
const RG_RELIEF_REF = 150;
/** Round 5: reduced motion — a changed tower fades in over this long (ms). */
const RG_FADE_MS = 320;
/** Full graphics: the hills of the terrain of effort at levels 0–1 (world units, before the height scale) and how fast they rise or sink (ms). */
const RG_HILL = 18;
const RG_HILL_MS = 500;
/** Whether this device can draw the full map — asked once per page load (it opens two short-lived WebGL contexts). */
let glWhyCache: ReturnType<typeof glSupport> | undefined;
const glSupportOnce = (): ReturnType<typeof glSupport> => (glWhyCache === undefined ? (glWhyCache = glSupport()) : glWhyCache);
/** A stable number per object (keys of GPU buffers). */
const objIds = new WeakMap<object, number>();
let objNext = 1;
const objId = (o: object | null): number => { if (o === null) return 0; let n = objIds.get(o); if (n === undefined) { n = objNext; objNext += 1; objIds.set(o, n); } return n; };
/** A badge's shares now, counting up to the new ones. */
const rgSharesAt = (e: { readonly from: readonly [number, number, number]; readonly to: readonly [number, number, number]; readonly t0: number }, now: number): [number, number, number] => {
  const k = e.t0 === 0 ? 1 : ease((now - e.t0) / COUNT_MS);
  return [0, 1, 2].map((i) => e.from[i]! + (e.to[i]! - e.from[i]!) * k) as [number, number, number];
};

export const WorldPillars = forwardRef<PillarsHandle, PillarsProps>(function WorldPillars(props, ref) {
  const { scene, pillarWidth, heightScale, route = null, faint = null, chosen = null, marks = null, memoryKey, t, onHover, onPick, onPickLane, onPickHome, onPickJunction, onHoverLane, onLead, onPlain, under = null, startAction = null, towerActions = null, compact = false, full = false, squeeze = false,
    lit = null, portals = null, goal = null, tasks = null, playback = null, onPlayback, focus = null, hold = false, playAfter = 0, signs = [], chosenSign = null, onPickSign, hiddenLanes = null, onCamera, follow = null, following = false, ghosts = NO_GHOSTS, outlines = NO_OUTLINES, onPickGhost, plainLook = null, keepCamera = true, regions = null } = props;
  const keepCameraRef = useRef(keepCamera);
  keepCameraRef.current = keepCamera;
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
  const startBtn = useRef<HTMLButtonElement | null>(null);
  const startAt = useRef<{ readonly kind: 'place' | 'section'; readonly id: string } | null>(null);
  startAt.current = startAction?.at ?? null;
  const towerBox = useRef<HTMLDivElement | null>(null);
  const towerAt = useRef<string | null>(null);
  towerAt.current = towerActions === null ? null : `${towerActions.kind ?? 'place'}:${towerActions.place}`;
  /* Bei einer anderen Wahl beginnt die Reihe unten (am Gewählten), wie lang sie auch ist. */
  const towerSeen = useRef<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [palette, setPalette] = useState<Palette | null>(null);
  /* Die Scheiben der Welt (Säulen und Haus) — für Einpassen und Zoomgrenze. */
  const disks = useMemo(() => [...scene.places.map((p) => ({ x: p.x, y: p.y, r: p.r })), ...(scene.home === null ? [] : [scene.home])], [scene]);
  /* Step 3 §2.8 — eingepasst nach der gedrehten, geneigten Gestalt (nicht nach einem Kreis). */
  const fitCam = useCallback((w: number, h: number, rot = -20, fore = FORE_FIRST): WorldCam => fitView(disks, w, h, rot, fore), [disks]);
  /* Auf einem schmalen Schirm folgt die Höhe des Bildes der Gestalt der Welt (sonst bliebe es halb leer). */
  /* 2026-11-24 (Tryb prowadzony) — geführt füllt das Bild die Ansicht der Klasse (follow.css). */
  const narrow = !full && !following && size.w > 0 && size.w < 640;
  const stageH = !full && !following && squeeze && size.w > 0 && size.w < 800 ? Math.max(220, Math.round(window.innerHeight * 0.42))
    : narrow ? stageHeightFor(disks, size.w, -20, FORE_FIRST, 260, Math.round(window.innerHeight * 0.75)) : null;
  const zoomMax = useRef(40);
  zoomMax.current = size.w === 0 ? 40 : maxZoom(disks, pillarWidth, size.w, size.h);
  /* 2026-12-04 — und höchstens so weit hinaus, dass die ganze Welt gut das halbe Bild füllt (`wmLod.ts`). */
  const zoomMin = useRef(0.01);
  zoomMin.current = size.w === 0 ? 0.01 : Math.min(zoomMax.current, minZoom(scene.extent.radius, size.w, size.h));
  /* Wann sich die Kamera zuletzt bewegte (solange sie sich bewegt: kein neues Raster des Bodens). */
  const camAt = useRef(0);
  /* Ein Telefon (grobe Zeiger, kleiner Schirm): die Auflösung des Bildes bei grossen Welten begrenzt. */
  const phone = useMemo(() => { try { return window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820; } catch { return false; } }, []);
  const camRef = useRef<WorldCam | null>(keepCamera ? keptCam(memoryKey) : null);
  const groundRef = useRef<{ base: GroundLayer | null; detail: GroundLayer | null }>({ base: null, detail: null });
  const drawnRef = useRef<DrawnPillar[]>([]);
  /* 2026-11-12 (Prompt 25) — wo die Schilder der Wegweiser gezeichnet sind (für den Klick). */
  const signsRef = useRef<{ key: string; x0: number; y0: number; x1: number; y1: number }[]>([]);
  /* 2026-12-18 — the regions view: where its buildings stand on the screen (for taps). */
  const buildingsRef = useRef<{ readonly id: string; readonly box: ScreenBox; readonly pick: boolean }[]>([]);
  /*
    2026-12-18 (round 4) — the regions view: per tower its animated height factor (from → to, starting at t0, staggered), the
    badges' shown shares counting up after a change, the regions whose conquered share just rose (a short pulse), and where the
    badges stand (taps, hover). One scalar per tower per frame; nothing else moves.
  */
  /* 2026-12-18 (renderer interface) — the height animation shared by both renderers (round 5 rules, now in wmRenderer.ts). */
  const growRef = useRef(120);
  const rgAnim = useRef(new HeightAnimator(stackHeight, ease, (d) => growMs(d, growRef.current), staggerMs, RG_FADE_MS));
  /*
    2026-12-18 — GRAPHICS: "full" (WebGL, `gl/wmGl.ts`, imported only here and only in full mode) or "simple" (this file's Canvas 2D
    painter). The painter always prepares the frame; the renderer behind `rendererRef` (the interface, `wmRenderer.ts`) draws it and
    keeps picking. Context lost: simple at once, one fresh canvas a second later; lost again → simple with a notice.
  */
  const glWhy = useMemo(() => glSupportOnce(), []);
  const [glFailure, setGlFailure] = useState<GlFailure | null>(null);
  const graphics = useGraphics(glWhy === null, glFailure ?? glWhy);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const underRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<MapRenderer>(simpleRenderer(rgAnim.current));
  const glRaw = useRef<GlRenderer | null>(null);
  const [glLive, setGlLive] = useState(false);
  const [glGen, setGlGen] = useState(0);
  const glLost = useRef(0);
  const treeData = useRef<{ key: object | null; data: Float32Array }>({ key: null, data: new Float32Array(0) });
  const hillRef = useRef<{ from: number; to: number; t0: number }>({ from: 0, to: 0, t0: 0 });
  useEffect(() => {
    if (graphics.mode !== 'full') return undefined;
    const canvas = glCanvasRef.current;
    if (canvas === null) return undefined;
    let alive = true;
    let mine: MapRenderer | null = null;
    let retry = 0;
    const back = () => { rendererRef.current = simpleRenderer(rgAnim.current); glRaw.current = null; setGlLive(false); };
    void import('./gl/wmGl').then((mod) => {
      if (!alive) return;
      const gl = mod.createGlRenderer(canvas, () => {
        /* Lost: the simple map at once; one fresh canvas (a new context) a second later, then give up with a notice. */
        if (!alive) return;
        back();
        glLost.current += 1;
        if (glLost.current > 1) setGlFailure('lost');
        else retry = window.setTimeout(() => setGlGen((g) => g + 1), 1000);
      });
      if (typeof gl === 'string') { setGlFailure(gl); return; }
      mine = fullRenderer(gl, rgAnim.current);
      const own = mine;
      /* The simple map until the shaders are compiled. */
      return gl.ready.then(() => {
        if (!alive) return;
        glRaw.current = gl;
        rendererRef.current = own;
        setGlLive(true);
      });
    }).catch(() => { if (alive) setGlFailure('nowebgl'); });
    return () => {
      alive = false;
      window.clearTimeout(retry);
      if (mine !== null) { mine.dispose(); if (rendererRef.current === mine) back(); }
    };
  }, [graphics.mode, glGen]);
  /* Round 5: where the region view's things stand on the screen (hover and taps), the last hovered one, the helpers' start. */
  const rgHits = useRef<{ routes: RouteHits | null; conns: { key: string; x: number; y: number; r: number }[] }>({ routes: null, conns: [] });
  const rgHover = useRef<string>('');
  /* The helpers' clock: time walked so far, at most 64 ms per frame (a stalled frame — the first GPU frame compiles its shaders — does not eat the walk). */
  const rgChainAt = useRef<{ key: string; last: number; walked: number }>({ key: '', last: 0, walked: 0 });
  const rgCount = useRef(new Map<string, { from: readonly [number, number, number]; to: readonly [number, number, number]; t0: number }>());
  const rgPulse = useRef(new Map<string, number>());
  const badgesRef = useRef<{ readonly key: string; readonly box: ScreenBox }[]>([]);
  const discsRef = useRef<DrawnDiscs[]>([]);
  const [hoverLane, setHoverLane] = useState<string | null>(null);
  /* 2026-12-04 — der Turm unter der Maus: nur er (und der gewählte) trägt die Namen seiner Scheiben. */
  const [hoverPlace, setHoverPlace] = useState<string | null>(null);
  /* 2026-11-12 (Prompt 27) — ein Zeichen unter der Maus („j:<Knoten>" oder „s:<Wegweiser>"): es wird laut. */
  const [hoverMark, setHoverMark] = useState<string | null>(null);
  const markStates = useMemo(() => junctionStates(scene), [scene]);
  /* 2026-11-10 — wohin ein Klick auf eine Scheibe flog: der Weg zurück (die letzten Türme). */
  const [trail, setTrail] = useState<readonly string[]>([]);
  const frames = useRef<{ count: number; ms: number[] }>({ count: 0, ms: [] });
  const raf = useRef(0);
  const settle = useRef(0);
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
  /*
    2026-11-12 — DAS LICHT (Vorgabe: Tageszeit): die Farben neu, sobald sich das Licht merklich ändert (jede Minute geprüft, neu
    nur bei einem anderen Schlüssel — etwa alle zehn Minuten; dann auch der Boden).
  */
  const [light, setLightState] = useState<MapLight>(keptLight);
  const [lightMenu, setLightMenu] = useState(false);
  const setLight = (l: MapLight) => { keepLight(l); setLightState(l); setLightMenu(false); };
  useEffect(() => {
    const repaint = () => setPalette((was) => { const next = mapPalette(light, hourOf(new Date())); return was !== null && was.key === next.key ? was : next; });
    repaint();
    if (light !== 'day') return undefined;
    const id = window.setInterval(repaint, 60_000);
    const vis = () => { if (!document.hidden) repaint(); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [light]);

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
    window.clearTimeout(settle.current);
    if (keepCameraRef.current) settle.current = window.setTimeout(() => keepCam(memoryKey, next), 300);
    const sz = sizeRef.current;
    if (onCameraRef.current !== undefined && sz.w > 0 && sz.h > 0) onCameraRef.current({ cx: next.cx, cy: next.cy, rot: next.rot, fore: next.fore, spanW: sz.w / next.s, spanH: sz.h / next.s });
  }, [memoryKey]);
  /* 2026-11-24 (Tryb prowadzony) — die Kamera von aussen: derselbe Ausschnitt wie bei der Lehrerin, so gross wie dieses Bild erlaubt. */
  useEffect(() => {
    if (follow === null || size.w === 0 || size.h === 0) return;
    const was = camRef.current;
    const want = { cx: follow.cx, cy: follow.cy, rot: follow.rot, fore: follow.fore, s: zoomFor(follow, size.w, size.h) };
    if (was === null || motion !== 'full') { setCam(want, 'follow'); return; }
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

  /* 2026-12-18 — the regions view: a flight asked for before the size was known starts there. */
  const pendingFly = useRef<readonly [number, number, number, number] | null>(null);
  useEffect(() => {
    if (size.w === 0 || camRef.current !== null) return;
    const box = pendingFly.current;
    pendingFly.current = null;
    if (box === null) { setCam(fitCam(size.w, size.h)); return; }
    const want = fitView([{ x: box[0], y: box[1], r: 0 }, { x: box[2], y: box[1], r: 0 }, { x: box[0], y: box[3], r: 0 }, { x: box[2], y: box[3], r: 0 }], size.w, size.h, -20, FORE_FIRST);
    setCam({ ...fitCam(size.w, size.h), cx: want.cx, cy: want.cy, s: want.s });
  }, [size, fitCam, setCam]);

  /*
    2026-11-10 (Eigentümer: „ein Klick auf eine Scheibe gleitet dorthin, kein Sprung"; „die Kamera fährt zum ersten Schritt, dann
    zum zweiten") — DIE KAMERA GLEITET (0,7 s; ohne Bewegung: gleich dort). Jede Eingabe hält sie an.
  */
  const glideRaf = useRef(0);
  const glideTo = useCallback((cx: number, cy: number, s?: number) => {
    const c = camRef.current;
    if (c === null) return;
    cancelAnimationFrame(glideRaf.current);
    const want = { ...c, cx, cy, s: Math.max(zoomMin.current, Math.min(zoomMax.current, s ?? c.s)) };
    if (motion !== 'full') { setCam(want); return; }
    const t0 = performance.now();
    const MS = 700;
    const from = c;
    const tick = () => {
      const k = easeInOut(Math.min(1, (performance.now() - t0) / MS));
      setCam({ ...from, cx: from.cx + (want.cx - from.cx) * k, cy: from.cy + (want.cy - from.cy) * k, s: from.s * Math.pow(want.s / from.s, k) });
      if (k < 1) glideRaf.current = requestAnimationFrame(tick);
    };
    glideRaf.current = requestAnimationFrame(tick);
  }, [motion, setCam]);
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
    hiddenLanes == null ? (regions !== null && regions.dimLanes !== null && f === null && l.sections.length > 0 && l.sections.every((id) => regions.dimLanes!.has(id)) && (shown === undefined || !laneOn(l, shown))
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
  const colours = useRef(new Map<string, { readonly pal: string; readonly grey: boolean; readonly sat: number; readonly farQ: number; readonly from: Rgb; readonly top: Rgb; readonly side: Rgb; readonly topCss: string; readonly sideCss: string; readonly restCss: string }>());
  /* Die Insel und ihre Bäume: einmal je Gestalt — immer die der ganzen Welt (2026-11-22: auch, wenn nur ein Ausschnitt gezeichnet ist). */
  const island = useMemo(() => islandOf(scene.ground), [scene.ground]);
  const sceneId = useRef(0);
  const lastScene = useRef<Scene | null>(null);
  if (lastScene.current !== scene) {
    /* 2026-12-18 — the regions view: a new scene with the same ground (a new state, a chosen tower) keeps the raster. */
    const sameGround = regions !== null && lastScene.current !== null && lastScene.current.ground === scene.ground && lastScene.current.extent === scene.extent && lastScene.current.blocks === scene.blocks;
    lastScene.current = scene;
    if (!sameGround) { sceneId.current += 1; groundRef.current = { base: null, detail: null }; }
  }
  /* 2026-12-04 — der Boden hängt nur an Gestalt, Licht und ob ein Ziel gewählt ist (dann grau); die Spuren liegen nicht mehr darin. */
  /* 2026-12-18 — the regions view: its tints are in the ground (a new tint, a new raster); per border the size of its parent and its box. */
  const rgTint = useMemo(() => (regions === null ? '' : tintKey(regions)), [regions]);
  const rgEdge = useMemo(() => {
    if (regions === null) return null;
    const radius = new Map(regions.areas.map((a) => [a.key, a.radius] as const));
    const boxes: ScreenBox[] = regions.edges.map((e) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < e.points.length; i += 2) { x0 = Math.min(x0, e.points[i]); x1 = Math.max(x1, e.points[i]); y0 = Math.min(y0, e.points[i + 1]); y1 = Math.max(y1, e.points[i + 1]); } return [x0, y0, x1, y1]; });
    return { parentR: regions.edges.map((e) => (e.parent === null ? Infinity : radius.get(e.parent) ?? Infinity)), boxes };
  }, [regions]);
  /*
    2026-12-18 (round 5) — the regions view: THE TERRAIN OF EFFORT — per tower a hill as high as its classic height (own part +
    discs, the same numbers the pillars grow to), in the ground; a new terrain only when a height changes (a new key).
  */
  const rgReliefOn = regions !== null && regions.relief;
  const rgRelief: ReliefGrid | null = useMemo(() => {
    if (!rgReliefOn) return null;
    const e = scene.extent;
    const pts = scene.places.map((p) => ({ x: p.x, y: p.y, h: (pillarHeight(p.own, p.conquered) + Math.min(p.discs.length, DISC_MAX) * DISC_H) * heightScale }));
    return reliefOf(pts, [e.cx - e.radius - 40, e.cy - e.radius - 40, e.cx + e.radius + 40, e.cy + e.radius + 40], RG_RELIEF_REF * heightScale);
  }, [rgReliefOn, scene, heightScale]);
  const groundStamp = (pal: Palette): string => `${sceneId.current}:${pal.key}:${focus === null || regions !== null ? 0 : 1}${regions === null ? '' : `:${rgTint}:${rgRelief?.key ?? ''}`}`;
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
    /* Das Wasser, der Strand, das Land (die Insel folgt der Gestalt der Welt) und die Bäume — bei gewähltem Ziel grau. */
    /* 2026-12-18 — the regions view never greys its ground (a focus fades towers per frame; no new raster, no pop). */
    const fx = regions !== null ? null : focus;
    const neutral = mix(pal.surface, pal.ink, 0.12);
    const calm = (c: Rgb, q: number): Rgb => (fx === null ? c : mix(c, neutral, q));
    const land = calm(pal.land, 0.55);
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
    g.fillStyle = rgbCss(calm(pal.sand, 0.55));
    discs(island.land, BEACH);
    g.fillStyle = rgbCss(land);
    discs(island.land, 0);
    /* 2026-12-18 — the regions view: the tints of its territories, on the land, under the trees. */
    if (regions !== null) paintTints(g, regions, pal, island.land, (c) => calm(c, 0.55));
    if (rgRelief !== null) paintRelief(g, rgRelief, pal, island.land, px);
    /* Bäume: nah stehen sie aufrecht (im Bild, mit den Säulen); auf dem Boden nur ihr Schatten — fern die flache Krone. */
    g.fillStyle = rgbCss(calm(mix(pal.treeShade, pal.land, flat ? 0 : 0.45), 0.6));
    g.beginPath();
    for (const [tx, ty, ts] of island.trees) {
      const sx = tx + ts * pal.shadow.dx, sy = ty + ts * pal.shadow.dy;
      if (!inRaster(sx, sy, ts)) continue;
      g.moveTo(sx + ts, sy); g.ellipse(sx, sy, ts, ts * 0.8, 0, 0, Math.PI * 2);
    }
    g.fill();
    if (flat) {
      g.fillStyle = rgbCss(calm(pal.tree, 0.6));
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
    if (canvas === null || c === null || pal === null || size.w === 0) return;
    const t0 = performance.now();
    const dpr = canvasDpr(window.devicePixelRatio, phone, scene.places.length);
    if (canvas.width !== Math.round(size.w * dpr) || canvas.height !== Math.round(size.h * dpr)) { canvas.width = Math.round(size.w * dpr); canvas.height = Math.round(size.h * dpr); }
    const octx = canvas.getContext('2d');
    if (octx === null) return;
    /*
      2026-12-18 — full graphics: the GPU draws sea, ground, lanes, pillars, trees and helpers under this canvas, which keeps text,
      symbols and flags (transparent); what the painter draws ON the ground goes to `under` (a screen-sized layer the GPU lays over
      the lanes, under the pillars). Simple: everything here, as before.
    */
    const R = rendererRef.current;
    const gpu = R.kind === 'full' ? R : null;
    let under: HTMLCanvasElement | null = null;
    let uctx: CanvasRenderingContext2D = octx;
    if (gpu !== null) {
      under = underRef.current ?? (underRef.current = document.createElement('canvas'));
      if (under.width !== canvas.width || under.height !== canvas.height) { under.width = canvas.width; under.height = canvas.height; }
      uctx = under.getContext('2d') ?? octx;
      uctx.setTransform(1, 0, 0, 1, 0, 0);
      uctx.clearRect(0, 0, under.width, under.height);
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, canvas.width, canvas.height);
    }
    let ctx = uctx;
    const v = viewOf(c, size.w, size.h);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* Ringsum Wasser (die Insel liegt darin) — oben spiegelt sich der Himmel, von der Seite der Sonne (des Mondes) ein Schein. */
    /* Deckend (§4.2): ein Verlauf von der Seite der Sonne oben (Himmel + Schein) zum Wasser unten auf der anderen Seite. */
    const gx = size.w * (0.04 + 0.92 * pal.glow.x);
    const sea = ctx.createLinearGradient(gx, 0, size.w - gx, size.h);
    const seaC: readonly [Rgb3, Rgb3, Rgb3] = [mix(mix(pal.water, pal.sky, 0.55), pal.glow.colour, Math.min(0.6, pal.glow.a * 1.4)), pal.water, mix(pal.water, pal.ink, pal.dark ? 0.04 : 0.06)];
    const frameSea: FrameSea = { g0: [gx, 0], g1: [size.w - gx, size.h], c0: seaC[0], c1: seaC[1], c2: seaC[2] };
    if (gpu === null) {
      sea.addColorStop(0, rgbCss(seaC[0]));
      sea.addColorStop(0.5, rgbCss(seaC[1]));
      sea.addColorStop(1, rgbCss(seaC[2]));
      ctx.fillStyle = sea;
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
    let frameGround: FrameGround | null = null;
    if (gl !== null && gpu !== null) frameGround = { canvas: gl.canvas, x0: gl.x0, y0: gl.y0, x1: gl.x0 + gl.w / gl.k, y1: gl.y0 + gl.h / gl.k, w: gl.w, h: gl.h, ver: gl };
    else if (gl !== null) {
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
    /* 2026-12-18 — the regions view: borders (by level of detail), Start's roads and the lens line, on the ground. */
    if (regions !== null && rgEdge !== null) {
      const gv = groundView(v, size.w, size.h, 24);
      canvas.dataset.wmRgBorders = String(drawBorders(ctx, v, regions, rgEdge.parentR, rgEdge.boxes, [gv.x0, gv.y0, gv.x1, gv.y1], pal));
      drawRoads(ctx, v, regions, pal);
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
    /* Full graphics: every lane (not only those in the picture — the GPU clips) as ground points; rebuilt only when the key changes. */
    const glLanes: FrameLane[] = [];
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
      /* 2026-12-18 (round 5) — the regions view: at levels 1–2 every road very lightly (background); strong only the way shown. */
      const rgFaint = regions !== null && !regions.lanesShown.has(l.section);
      if (rgFaint && !regions.faintLanes) continue;
      const geo = lanesIx.geo[i];
      if (gpu !== null) {
        const tone = rgFaint ? 'grey' : k.tone;
        glLanes.push({ pts: geo.lods[lvl], colour: rgFaint ? mix(pal.land, pal.ink, 0.16) : laneColour(k.tone, pal, landL), width: rgFaint ? 0.9 : k.width, dash: rgFaint ? [] : k.dash, casing: !rgFaint && (k.tone === 'route' || k.tone === 'current') ? pal.casing : null, rank: LANE_RANK[tone] });
      }
      if (!meets(geo, seenL)) continue;
      lanesShown += 1;
      const key = rgFaint ? '~rgfaint' : strokeKeys[i];
      let gr = groups.get(key);
      if (gr === undefined) { gr = rgFaint ? { k: { width: 0.9, dash: [], tone: 'grey', dots: false }, path: new Path2D(), colour: rgbCss(mix(pal.land, pal.ink, 0.16)) } : { k, path: new Path2D(), colour: rgbCss(laneColour(k.tone, pal, landL)) }; groups.set(key, gr); }
      const p = geo.lods[lvl];
      let lx = 0, ly = 0;
      for (let q = 0; q < (gpu === null ? p.length : 0); q += 2) {
        const dx = p[q] - vcx, dy = p[q + 1] - vcy;
        const sx = ox + (dx * ca - dy * sa) * vs, sy = oy - (dx * sa + dy * ca) * fore * vs;
        if (q === 0) gr.path.moveTo(sx, sy);
        else if (q === p.length - 2 || Math.abs(sx - lx) + Math.abs(sy - ly) >= 1.5) gr.path.lineTo(sx, sy);
        else continue;
        lx = sx; ly = sy;
      }
      /* Der Winkel der Richtung (und am Weg ein zweiter, grösserer) — nur, wo die Spur im Bild lang genug ist. */
      if (rgFaint || k.tone === 'grey' || geo.len * vs < 36) continue;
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
    for (const gr of [...groups.values()].sort((x, y) => LANE_RANK[x.k.tone] - LANE_RANK[y.k.tone])) {
      if (gpu !== null) { laneStyles.push(`${gr.k.tone}:${gr.k.width}:${gr.k.dash.length > 0 ? 'dash' : 'solid'}:${gr.colour}`); continue; }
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
    /* 2026-12-10 — eine Welt in Teilen: die Umrisse der geladenen Teile und die grauen Türme ausserhalb (`wmParts.ts`). */
    if (outlines.length > 0 || ghosts.length > 0) drawParts(ctx, v, outlines, ghosts, pal, size.w, size.h);
    canvas.dataset.wmGhosts = String(ghosts.length);
    canvas.dataset.wmOutlines = outlines.map((o) => o.key).join('|');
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

    /* 2026-12-18 — the regions view: connectors and buildings on the ground (under the pillars); the region names of this zoom. */
    let rgNames: PlannedName[] = [];
    const rgPct = (n: number): string => t('cogitaRegions.badge.pct', { pct: n });
    let rgBuildings: { readonly id: string; readonly box: ScreenBox; readonly pick: boolean }[] = [];
    if (regions !== null) {
      const shownArea = new Map(regions.areas.map((a) => [a.key, a.force ? 1 : 0] as const));
      /* Round 5: the chosen tower's foundation on the ground (under the routes and the pillars). */
      canvas.dataset.wmRgChain = regions.chain === null ? '' : String(drawChain(ctx, v, regions.chain, pal));
      const rh = drawRoutes(ctx, v, regions, pal);
      canvas.dataset.wmRgRoutes = String(rh.count);
      canvas.dataset.wmRgRouteSigns = rh.signs.map((x) => x.id).join(' ');
      const conns: { key: string; x: number; y: number; r: number }[] = [];
      rgBuildings = drawMarks(ctx, v, regions, shownArea, pal, size.w, size.h, conns);
      rgHits.current = { routes: rh, conns };
      rgNames = planNames(ctx, v, regions, size.w, size.h, rgPct);
    }
    buildingsRef.current = rgBuildings;
    /* Full graphics: from here on the overlay (text, symbols, flags over the GPU picture). */
    ctx = octx;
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
    let placedRings = 0;
    /*
      2026-12-04 — ERST DIE LAGE, DANN DAS MALEN: welche Säulen im Bild stehen (die anderen kosten nichts weiter), von hinten nach
      vorn; daraus das Raster der gezeichneten Säulen — so weiss jeder Name schon beim Malen, ob eine nähere Säule ihn verdecken wird.
    */
    const discPx = DISC_H * heightScale * v.lift * v.s;
    const vis: { readonly p: ScenePlace; readonly d: number; readonly X: number; readonly Yb: number; readonly Yt: number; readonly rx: number; readonly ry: number; readonly hWorld: number; readonly nDisc: number; readonly a: ReturnType<typeof look> }[] = [];
    /*
      2026-12-18 (round 4) — the regions view: each tower's height follows the focus level (flat at the island, medium in a focused
      region, full in a region of towers), animated per tower; the width never changes. Discs only at full height. Classic: 1.
    */
    const nowMs = performance.now();
    let rgBusy = false;
    /*
      2026-12-18 (round 5) — the regions view: REAL GROWTH. Each tower's target height is the classic one (own part + discs, exactly
      as below) times its focus factor (a flat stub at most RG_FLAT_H); whenever a target changes — focus, unfocus, a conquest, a new
      state — the tower grows or shrinks from where it stands, disc by disc and then its own part, 300–600 ms, eased; towers changing
      together are staggered (nearest the focus first). Reduced motion: the new height at once, faded in; off: at once.
    */
    if (regions !== null) {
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
      /* Simple graphics: growth is a short fade (as reduced motion); reduced motion and off as before in both modes. */
      const changed = an.set(targets, nowMs, gpu === null && motion === 'full' ? 'reduced' : motion);
      rgBusy = an.busy(nowMs);
      canvas.dataset.wmRgGrowing = String(changed);
    }
    /*
      2026-12-18 (full graphics) — THE RELIEF AS HILLS: at levels 0–1 the terrain of effort rises gently under the flat towers; at
      level 2 (towers at full height) it sinks back flat — eased, over RG_HILL_MS; reduced motion: at once. Pillars, labels and picking
      stand on the same hill (`reliefLift` = what the GPU samples). Simple graphics: no hills (the flat relief of round 5).
    */
    let frameRelief: FrameRelief | null = null;
    if (gpu !== null && rgRelief !== null && regions !== null) {
      const want = regions.level <= 1 ? RG_HILL * heightScale : 0;
      const hr = hillRef.current;
      const nowAmp = hr.from + (hr.to - hr.from) * ease(clamp01((nowMs - hr.t0) / RG_HILL_MS));
      if (Math.abs(hr.to - want) > 1e-6) hillRef.current = motion === 'full' ? { from: nowAmp, to: want, t0: nowMs } : { from: want, to: want, t0: 0 };
      const h2 = hillRef.current;
      const amp = h2.from + (h2.to - h2.from) * ease(clamp01((nowMs - h2.t0) / RG_HILL_MS));
      if (nowMs - h2.t0 < RG_HILL_MS && h2.from !== h2.to) rgBusy = true;
      frameRelief = { key: rgRelief.key, x0: rgRelief.x0, y0: rgRelief.y0, cell: rgRelief.cell, nx: rgRelief.nx, ny: rgRelief.ny, h: rgRelief.h, amp };
      canvas.dataset.wmRgHill = amp.toFixed(2);
    } else { hillRef.current = { from: 0, to: 0, t0: 0 }; canvas.dataset.wmRgHill = ''; }
    const glPillars: FramePillar[] = [];
    for (const p of scene.places) {
      const hill = frameRelief === null ? 0 : reliefLift(frameRelief, p.x, p.y);
      const [X, Yb] = toScr(v, p.x, p.y, hill);
      const rx = p.r * pillarWidth * v.s, ry = rx * v.fore;
      if (X + rx < -40 || X - rx > size.w + 40 || Yb + ry < -40) continue;
      const a = look(p);
      /* Die Scheiben (je fehlende Voraussetzung eine, alle gleich hoch), darauf der Turm. */
      const rgH = regions === null ? -1 : rgAnim.current.at(p.id, nowMs);
      /* Round 5 (regions): the discs grow first — as many stripes as the drawn height has passed. */
      const nDisc = regions === null ? Math.min(p.discs.length, DISC_MAX) : Math.min(p.discs.length, DISC_MAX, Math.floor((rgH + 1e-6) / (DISC_H * heightScale)));
      const hWorld = regions === null ? a.h * heightScale + nDisc * DISC_H * heightScale : rgH;
      const Yt = Yb - hWorld * v.lift * v.s - (a.conquered ? 1.5 * v.lift * v.s : 0);
      if (Yt - ry > size.h + 40) continue;
      vis.push({ p, d: depth(v, p.x, p.y), X, Yb, Yt, rx, ry, hWorld, nDisc, a });
    }
    vis.sort((x, y) => x.d - y.d);
    /* 2026-12-18 (round 5) — for checks: one named tower's drawn height and disc stripes this frame (regions view only). */
    if (regions !== null && canvas.dataset.wmRgSampleId !== undefined) { const q = vis.find((x) => x.p.id === canvas.dataset.wmRgSampleId); canvas.dataset.wmRgSample = q === undefined ? '' : `${q.hWorld.toFixed(2)}/${q.nDisc}`; }
    const drawn: DrawnPillar[] = vis.map((q) => ({ id: q.p.id, x: q.X, top: q.Yt, bottom: q.Yb, rx: q.rx, ry: q.ry }));
    /* 2026-11-12 (Eigentümer: „die Texte richtig verdeckt von dem, was davor steht") — je gezeichnete Säule ihre Tiefe (für Zeichen am Boden). */
    const drawnDepth: number[] = vis.map((q) => q.d);
    /* Das Raster der gezeichneten Säulen (Treffen; `wmPick.ts`). */
    const grid = R.keep(drawn);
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
    /* 2026-12-18 — the regions view: which tower names this screen shows (a budget, by priority, never under a region name or a building). */
    let rgTowerNames: Set<string> | null = null;
    const rgAbove = new Map<string, ScreenBox>();
    if (regions !== null) {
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
      rgTowerNames = towerNameSet(cands, regions.namePrio, regions.nameBudget, [...rgNames.map((n) => n.box), ...rgBuildings.map((b) => b.box), ...stopBoxes(v, regions)], [size.w / 2, size.h / 2]);
    }
    const lods = { dot: 0, plain: 0, full: 0 };
    let namesHidden = 0;
    for (let vi = 0; vi < vis.length; vi += 1) {
      const { p, d: dp, X, Yb, Yt, rx, ry, hWorld, nDisc, a } = vis[vi];
      ctx.globalAlpha = 1;
      if (gpu === null) treesUpTo(dp);
      /* 2026-12-18 (round 5) — the regions view, reduced motion: a tower whose height changed fades in instead of growing. */
      const rgFade = regions === null ? undefined : rgAnim.current.fade.get(p.id);
      ctx.globalAlpha = rgFade === undefined ? 1 : 0.3 + 0.7 * clamp01((nowMs - rgFade) / RG_FADE_MS);
      /* 2026-12-04 — die Stufe nach der Grösse im Bild: fern ein flacher Stab mit Punkt (kein Verlauf, keine Stufen, keine Schrift). */
      const lod = lodOf(rx);
      lods[lod] += 1;
      /* Die Farbe: Thema; der Stand nur als Sättigung; fern blasser, nie durchsichtig; eine Ansicht, die den Ort nicht meint: grau. */
      const greyed = (lit !== null && !lit.has(p.id)) || (focus !== null && greyPlace(focus, p.id)) || (regions !== null && regions.dimmed !== null && regions.dimmed.has(p.id));
      /* In einer Ansicht steht, was sie meint, in voller Farbe und mit Rand (sonst ginge ein nie gesehener Ort im Grau unter). */
      const meant = lit !== null && !greyed;
      if (meant) litCount += 1;
      const farQ = Math.round((dmax > dmin ? (dmax - dp) / (dmax - dmin) : 0) * 64);
      const satMix = greyed || meant ? 0 : a.sat;
      /* 2026-12-04 — die Farben je Ort gemerkt, solange sich nichts an ihnen ändert (Mischen und Schreiben der Farben kostete fern am meisten). */
      let cc = colours.current.get(p.id);
      if (cc === undefined || cc.farQ !== farQ || cc.sat !== satMix || cc.grey !== greyed || cc.pal !== pal.key || cc.from !== p.color) {
        const own = greyed ? greyOf(p.color, pal) : p.color;
        const far = farQ / 64;
        const base = mix(mix(mix(own, pal.floor, satMix), pal.haze, far * 0.32), pal.tint, greyed ? pal.tintK * 0.5 : pal.tintK);
        const t1 = mix(base, pal.dark ? pal.ink : pal.surface, 0.12), s1 = mix(base, pal.dark ? pal.surface : pal.ink, 0.2);
        cc = { pal: pal.key, grey: greyed, sat: satMix, farQ, from: p.color, top: t1, side: s1, topCss: rgbCss(t1), sideCss: rgbCss(s1), restCss: rgbCss(mix(t1, pal.ink, 0.16)) };
        colours.current.set(p.id, cc);
      }
      const { top, side } = cc;
      const plainOutline = plainLook !== null && plainLook.outlined.has(p.id);
      /*
        2026-12-18 (full graphics) — the pillar goes to the GPU as one instance (body, discs, top, ring, outline — the same numbers as
        below); only what carries text or symbols stays on the 2D layer, cut around nearer pillars and trees (`behind`).
      */
      if (gpu !== null) {
        const kn = p.knowledge;
        const allK = kn.known + kn.learning + kn.faded;
        const share = Math.max(0, Math.min(1, p.share));
        const ring: 0 | 1 | 2 = a.conquered && allK > 0 ? 2 : p.levels > 0 ? 1 : 0;
        const outline = chosen === p.id ? [pal.lit, 2.5] as const : a.outline > 0 ? [pal.lit, 0.5 + 2.5 * a.outline] as const : meant ? [pal.ink, 1.8] as const : plainOutline ? [pal.ink, 2] as const : null;
        glPillars.push({
          x: p.x, y: p.y, r: p.r * pillarWidth, h: hWorld, nDisc: hWorld > 0.5 && nDisc > 0 && discPx >= DISC_STRIPE_PX && rx > 5 ? nDisc : 0, lifted: a.conquered,
          dot: lod === 'dot', plainTop: lod === 'dot' && chosen !== p.id && a.outline <= 0 && !meant && !plainOutline,
          top, side, rest: mix(top, pal.ink, 0.16), ring, levels: p.levels, level: a.level, from: a.from, flash: a.flash, share, band: ring === 2 ? oklchRgb(scoreColour(share)) : pal.lit,
          outline: outline === null ? null : outline[0], outlineW: outline === null ? 0 : outline[1], alpha: ctx.globalAlpha, depth: dp
        });
      }
      /* Eben erobert: ein Ring läuft über den Boden (hinter der Säule verdeckt, wie der Boden). */
      if (a.ring >= 0) {
        const rc = gpu === null ? ctx : uctx;
        rc.beginPath(); rc.ellipse(X, Yb, rx * (1 + 0.9 * a.ring), ry * (1 + 0.9 * a.ring), 0, 0, Math.PI * 2);
        rc.strokeStyle = rgbCss(pal.lit); rc.lineWidth = 0.6 + 3 * (1 - a.ring); rc.stroke();
      }
      if (gpu !== null) {
        if (hWorld > 0.5 && lod !== 'dot' && nDisc > 0 && discPx >= DISC_STRIPE_PX && rx > 5) {
          discsDrawn.push({ id: p.id, x: X, base: Yb, rx, ry, step: discPx, n: nDisc });
          stripeCount += 1;
          const namesNow = discPx >= DISC_NAME_PX && rx >= 30 && discNamesShown(rx, chosen === p.id, hoverPlace === p.id);
          if (namesNow && moving && chosen !== p.id) settleLater = true;
          if (namesNow && (!moving || chosen === p.id)) {
            const fs = Math.max(8, Math.min(11, discPx * 0.72));
            behind({ x0: X - rx - 2, y0: Yt, x1: X + rx + 2, y1: Yb + ry + 2 }, dp, () => {
              for (let i = 0; i < nDisc; i += 1) curvedText(ctx, scene.byId.get(p.discs[i])?.label ?? '', X, Yb - (i + 0.5) * discPx, rx, ry, `600 ${fs.toFixed(1)}px system-ui, sans-serif`, rgbCss(pal.ink), rgbCss(mix(side, pal.surface, 0.55)));
            });
            discNames += nDisc;
          }
        }
      } else if (hWorld > 0.5 && lod === 'dot') {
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
      if (gpu === null) {
      ctx.fillStyle = cc.topCss;
      /* Fern (so klein ist die Ellipse ein Punkt): ein Rechteck, ausser sie trägt einen Rand. */
      if (lod === 'dot' && chosen !== p.id && a.outline <= 0 && !meant && !plainOutline) ctx.fillRect(X - rx, Yt - ry, rx * 2, ry * 2);
      else { ctx.beginPath(); ctx.ellipse(X, Yt, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
      if (chosen === p.id) { ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 2.5; ctx.stroke(); }
      else if (a.outline > 0) { ctx.strokeStyle = rgbCss(pal.lit); ctx.lineWidth = 0.5 + 2.5 * a.outline; ctx.stroke(); }
      else if (meant) { ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 1.8; ctx.stroke(); }
      else if (plainOutline) { ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 2; ctx.stroke(); }
      /*
        2026-11-10 (Eigentümer) — DER RING DER OBERSEITE (die äussere Hälfte des Radius): vor der Eroberung die Stufen als breite
        Teile (erreicht leuchtet, eben erreicht leuchtet auf); erobert zeigt er, wie ALLE Karten sitzen (gekonnt grün, im Lernen
        gelb, verblasst orange) — kein Punkt mehr. Der Stern „Mistrzowsko" steht in der Mitte.
      */
      if (rx > 3.5) {
        const band = (a0: number, a1: number, colour: string) => {
          ctx.beginPath();
          ctx.ellipse(X, Yt, rx * RING_OUT, ry * RING_OUT, 0, a0, a1);
          ctx.ellipse(X, Yt, rx * RING_IN, ry * RING_IN, 0, a1, a0, true);
          ctx.closePath();
          ctx.fillStyle = colour;
          ctx.fill();
        };
        const k = p.knowledge;
        const all = k.known + k.learning + k.faded;
        if (a.conquered && all > 0) {
          /*
            2026-11-20 (Eigentümer: „Grün, Gelb und Rot als Verlauf: 87 % fast grün, 25 % dunkles Orangerot") — EIN BOGEN, so lang wie
            der Ort sitzt (`share`), in der Farbe dieses Anteils (`scoreColour`, dieselbe Skala wie überall); der Rest leise.
          */
          const share = Math.max(0, Math.min(1, p.share));
          band(-Math.PI / 2, Math.PI * 1.5, cc.restCss);
          if (share > 0.004) band(-Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2, scoreColour(share));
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
        2026-12-18 (round 5) — the regions view: READY TO ATTACK (every prerequisite conquered, itself not yet) — a small bright dot
        with a soft glow on its top, at levels 1–2 (where towers are flat, too).
      */
      if (regions !== null && regions.level > 0 && regions.attackable.has(p.id) && !greyed) {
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
      if (p.perfect && rx > 3) {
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
      /* Fällige Karten an einem eroberten Turm: ein kleines Fähnchen, auch von weit. */
      if (p.due) { drawDue(ctx, X + Math.max(3, rx * 0.55), Yt - Math.max(1, ry * 0.3), pal, DUE_COLOUR[dueLevel(p.dueShare)]); dueFlags += 1; }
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
      if (gpu === null) marks();
      else behind({ x0: X - rx - 34, y0: Yt - ry - 64, x1: X + rx + 34, y1: Yt + ry + 8 }, dp, marks);
    }
    ctx.globalAlpha = 1;
    if (gpu === null) treesUpTo(Infinity);
    /*
      2026-11-10 (Eigentümer: „bei einem gewählten Weg graue Pfeile, woher das nötige Wissen kommt — nicht auf dem Boden, sondern als
      Bogen in der Luft: das ist kein Weg, sondern eine Abhängigkeit") — von jedem verlangten Turm (Tor oder Voraussetzung auf dem Weg)
      ein Bogen zum Tor, gestrichelt, solange er nicht erobert ist; am Ende ein Pfeil.
    */
    let arcs = 0;
    if (focus !== null) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      /* Die Tore des Weges und (ein gewählter Knoten oder eroberter Turm) was er verlangt — jedes Paar einmal. */
      const at = (id: string): { p: readonly [number, number]; r: number } | null => {
        const p = scene.byId.get(id);
        if (p !== undefined) return { p: [p.x, p.y], r: p.r };
        const j = scene.junctions.find((x) => x.id === id);
        if (j !== undefined) return { p: [j.x, j.y], r: j.r };
        return null;
      };
      const pairs = new Set<string>();
      const list: { a: readonly [number, number]; b: readonly [number, number]; ra: number; rb: number; met: boolean }[] = [];
      for (const lk of scene.links) if (focus.gates.has(lk.id) && !pairs.has(`${lk.from}>${lk.to}`)) { pairs.add(`${lk.from}>${lk.to}`); list.push(lk); }
      for (const [from, to] of focus.arcs ?? []) {
        const a = at(from), b = at(to);
        if (a === null || b === null || pairs.has(`${from}>${to}`)) continue;
        pairs.add(`${from}>${to}`);
        list.push({ a: a.p, b: b.p, ra: a.r, rb: b.r, met: scene.byId.get(from)?.conquered === true });
      }
      for (const lk of list) {
        const [ax, ay] = lk.a, [bx, by] = lk.b;
        const d = Math.hypot(bx - ax, by - ay) || 1;
        const ux = (bx - ax) / d, uy = (by - ay) / d;
        const ra = lk.ra * pillarWidth, rb = lk.rb > 10 ? lk.rb * pillarWidth : lk.rb;
        const sx = ax + ux * ra, sy = ay + uy * ra, ex = bx - ux * rb, ey = by - uy * rb;
        const H = Math.min(120, 0.35 * d + 20);
        const pts: [number, number][] = [];
        for (let q = 0; q <= 24; q += 1) { const u = q / 24; pts.push(toScr(v, sx + (ex - sx) * u, sy + (ey - sy) * u, H * Math.sin(Math.PI * u))); }
        ctx.strokeStyle = rgbCss(mix(pal.ink, pal.surface, lk.met ? 0.6 : 0.4));
        ctx.lineWidth = 1.5;
        ctx.setLineDash(lk.met ? [] : [5, 4]);
        ctx.beginPath(); pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
        ctx.setLineDash([]);
        const [x1, y1] = pts[pts.length - 1], [x0, y0] = pts[pts.length - 3];
        const aa = Math.atan2(y1 - y0, x1 - x0);
        ctx.beginPath(); ctx.moveTo(x1 - Math.cos(aa - 0.45) * 7, y1 - Math.sin(aa - 0.45) * 7); ctx.lineTo(x1, y1); ctx.lineTo(x1 - Math.cos(aa + 0.45) * 7, y1 - Math.sin(aa + 0.45) * 7); ctx.stroke();
        arcs += 1;
      }
    }
    canvas.dataset.wmArcs = String(arcs);
    discsRef.current = discsDrawn;
    canvas.dataset.wmDiscStripes = String(stripeCount);
    canvas.dataset.wmDiscNames = String(discNames);
    canvas.dataset.wmDue = String(dueFlags);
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
    /* 2026-12-18 — the regions view (`plainLook`): flags of conquered towers, marks towards neighbouring regions, labs. */
    if (plainLook !== null) {
      for (const hs of plainLook.houses) {
        const [hx, hy] = toScr(v, hs.x, hs.y, 0);
        const s = Math.max(5, Math.min(11, 9 * v.s));
        ctx.fillStyle = rgbCss(pal.surface); ctx.strokeStyle = rgbCss(pal.ink); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(hx - s, hy); ctx.lineTo(hx - s, hy - s * 0.9); ctx.lineTo(hx, hy - s * 1.7); ctx.lineTo(hx + s, hy - s * 0.9); ctx.lineTo(hx + s, hy); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      for (const [id, angles] of plainLook.sides) {
        const p = scene.byId.get(id);
        if (p === undefined) continue;
        for (const an of angles) {
          const r0 = p.r * pillarWidth + 4 / Math.max(0.05, v.s), r1 = r0 + 10 / Math.max(0.05, v.s);
          const ux = Math.cos(an), uy = Math.sin(an), w = 4 / Math.max(0.05, v.s);
          const [ax, ay] = toScr(v, p.x + ux * r1, p.y + uy * r1, 0);
          const [bx, by] = toScr(v, p.x + ux * r0 - uy * w, p.y + uy * r0 + ux * w, 0);
          const [cx2, cy2] = toScr(v, p.x + ux * r0 + uy * w, p.y + uy * r0 - ux * w, 0);
          ctx.fillStyle = rgbCss(pal.ink);
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx2, cy2); ctx.closePath(); ctx.fill();
        }
      }
      for (const id of plainLook.flags) {
        if (id === goal) continue;
        const at = topOf(id);
        const p = scene.byId.get(id);
        if (at !== null && p !== undefined) drawFlag(ctx, at[0], at[1], pal, rgbCss(p.color), true);
      }
    }
    /* Die Navigation (§8.3): Gabeln am Ring, die Fahne am Ziel, der Wimpel am jetzigen Schritt („Tu zacznij"). */
    if (marks !== null) {
      for (const id of marks.forks) {
        const p = scene.byId.get(id);
        const r = p === undefined ? (scene.home?.r ?? 0) : p.r * pillarWidth + 7;
        const at = p ?? scene.home;
        if (at === null || at === undefined) continue;
        const [fx, fy] = toScr(v, at.x + r * 0.71, at.y - r * 0.71, 0);
        drawFork(ctx, fx, fy, pal);
      }
      /* Ist das Ziel der Navigation auch das gesetzte Ziel, steht dort eine Fahne (die des Ziels). */
      if (marks.target !== null && marks.target !== goal) { const at = topOf(marks.target); if (at !== null) drawFlag(ctx, at[0], at[1], pal, rgbCss(pal.lit)); }
      if (marks.start !== null && marks.start !== marks.target && startBtn.current === null) {
        const at = topOf(marks.start);
        if (at !== null) {
          drawFlag(ctx, at[0], at[1], pal, rgbCss(pal.ink), true);
          ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(pal.surface); ctx.strokeText(t('cogitaWorld.nav.startHere'), at[0] + 14, at[1] - 22);
          ctx.fillStyle = rgbCss(pal.ink); ctx.fillText(t('cogitaWorld.nav.startHere'), at[0] + 14, at[1] - 22);
        }
      }
    }
    /* Die Punkte steigen über ihren Orten (Abspielen nach der Rückkehr, nur mit Nagrody) — dann gehen sie in den Zähler. */
    if (play !== null && play.sched.fade === 0 && play.pb.points.size > 0 && tau >= play.sched.pts0 && tau < play.sched.pts0 + PTS_MS) {
      const q = easeInOut((tau - play.sched.pts0) / PTS_MS);
      ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [id, n] of play.pb.points) {
        const d = drawn.find((x) => x.id === id);
        if (d === undefined) continue;
        const y = d.top - d.ry - 14 - 22 * q;
        ctx.lineWidth = 3; ctx.strokeStyle = rgbCss(pal.surface); ctx.strokeText(`+${n}`, d.x, y);
        ctx.fillStyle = rgbCss(pal.lit); ctx.fillText(`+${n}`, d.x, y);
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
        if (regions !== null && !regions.junctionsShown.has(j.id)) continue;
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
      /*
        2026-11-12 (Prompt 25) — DIE WEGWEISER: ein Pfosten vom Boden nach oben (die Höhe wie jede Höhe mit v.lift), oben ein Schild mit
        „?" (mehrere Fragen: ihre Zahl); rechts oben der Stand. Gewählt: kräftiger Rand in der Farbe des Weges.
      */
      const signBoxes: { key: string; x0: number; y0: number; x1: number; y1: number }[] = [];
      for (const sg of signs) {
        const [gx, gy] = toScr(v, sg.x, sg.y, 0);
        if (gx < -30 || gy < -40 || gx > size.w + 30 || gy > size.h + 30) continue;
        /*
          2026-11-12 (Prompt 27) — etwa 30 % grösser (Pfosten, Schild und „?" zusammen) und als Strichzeichnung: das Schild ein umrandetes
          Rechteck ohne Füllung, „?" (mehrere Wege: ihre Zahl klein daneben) im selben Strich, mit Hof in der Farbe des Bodens. Der Stand am
          Rand des Schildes (halber Bogen unterwegs, Haken erledigt und gedämpft); ein Weg, der auf seinen Abschluss wartet, kräftig in der
          Akzentfarbe. Laut (gefüllt und hell) nur beim Überfahren, gewählt, als Ziel oder geführt. Fern: ein kleines Quadrat mit „?".
          Die Klickfläche ist immer die des vollen Wegweisers.
        */
        /*
          2026-11-14 (Eigentümer: „statt des Fragezeichens etwas, das einen Weg zeigt — ein Pfosten mit zwei Richtungsschildern") — ein
          Wegweiser: oben ein Schild nach rechts, darunter eines nach links, als Strichzeichnung mit Hof; mehrere Fragen: ihre Zahl klein
          über dem Pfosten. Fern: Pfosten mit zwei kurzen Pfeilen. Der Stand an der oberen rechten Ecke; die Klickfläche bleibt ganz.
        */
        /* 2026-11-14 (Eigentümer: „die Wegweiser kleiner") — etwa zwei Drittel der bisherigen Grösse. */
        const post = Math.max(10, 20 * v.lift + 6);
        const sh = 6, gap = 2, reach = 11;
        const bh = sh * 2 + gap, bw = (reach + 6) * 2;
        const bx = gx - bw / 2, by = gy - post - bh;
        const loud = chosenSign === sg.key || sg.loud === true || hoverMark === `s:${sg.key}`;
        const far = !loud && v.s < MARKS_FULL;
        const st: MarkState = sg.status === 'done' ? 'done' : sg.status;
        const col = loud ? pal.lit : sg.off === true ? mix(pal.ink, pal.land, 0.72) : sg.ready === true ? pal.goal : mix(pal.ink, pal.land, st === 'done' ? 0.45 : 0.25);
        const w = sg.ready === true ? 2.2 : 1.5;
        /* Ein Schild: ein Rechteck mit Spitze in seine Richtung (dir 1: rechts, -1: links), am Pfosten beginnend. */
        const board = (top: number, dir: 1 | -1, len: number, hgt: number) => {
          const x0 = gx - dir * 4, x1 = gx + dir * len;
          ctx.moveTo(x0, top); ctx.lineTo(x1, top); ctx.lineTo(x1 + dir * hgt * 0.55, top + hgt / 2); ctx.lineTo(x1, top + hgt); ctx.lineTo(x0, top + hgt); ctx.closePath();
        };
        behind({ x0: bx - 8, y0: by - 12, x1: bx + bw + 8, y1: gy + 3 }, depth(v, sg.x, sg.y), () => {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const pole = loud ? pal.lit : mix(pal.trunk, pal.ink, 0.2);
          if (far) {
            const top = gy - 12;
            haloStroke(ctx, pal.land, pole, 1.6, () => { ctx.moveTo(gx, gy); ctx.lineTo(gx, top); });
            haloStroke(ctx, pal.land, col, w, () => { board(top, 1, 4, 3); board(top + 4.5, -1, 4, 3); });
            return;
          }
          haloStroke(ctx, pal.land, pole, 2, () => { ctx.moveTo(gx, gy); ctx.lineTo(gx, by - 3); });
          if (loud) {
            ctx.fillStyle = rgbCss(pal.surface); ctx.strokeStyle = rgbCss(col); ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
            ctx.beginPath(); board(by, 1, reach, sh); board(by + sh + gap, -1, reach, sh); ctx.fill(); ctx.stroke();
          } else haloStroke(ctx, pal.land, col, w, () => { board(by, 1, reach, sh); board(by + sh + gap, -1, reach, sh); });
          if (sg.paths.length > 1) {
            ctx.font = '700 10px system-ui, sans-serif';
            if (!loud) { ctx.strokeStyle = rgbCss(pal.land); ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeText(String(sg.paths.length), gx, by - 8); }
            ctx.fillStyle = rgbCss(loud ? pal.ink : col); ctx.fillText(String(sg.paths.length), gx, by - 8);
          }
          /* Der Stand an der rechten oberen Ecke: leer (keiner begonnen) zeigt nichts. */
          if (st !== 'new') stateMark(ctx, pal.land, loud ? pal.lit : col, gx + reach + 4, by, 4.5, st);
        });
        signBoxes.push({ key: sg.key, x0: bx - 5, y0: by - 7, x1: bx + bw + 7, y1: gy + 3 });
      }
      signsRef.current = signBoxes;
      canvas.dataset.wmSigns = String(signBoxes.length);
      canvas.dataset.wmSignKeys = signBoxes.map((b) => b.key).join(' ');
      /* 2026-11-11 (Eigentümer: „die Namen der Pfade stehen nicht auf der Karte — sie erscheinen beim Überfahren") */
      canvas.dataset.wmPathNames = '0';
    }
    /* 2026-12-18 — the regions view: the lens stops' numbers and the region names, over everything. */
    let frameHelpers: FrameHelpers | null = null;
    if (regions !== null) {
      /*
        2026-12-18 (round 5) — HELPERS COME: from every tower of the chosen tower's foundation a figure walks along its links to the
        tower's foot (full: conquered, half: begun, hollow: untouched) and stays there. Reduced motion: they simply stand there.
      */
      const ch = regions.chain;
      if (ch !== null) {
        /* The renderer in the key: when the full picture arrives (it loads lazily), the helpers walk from the start. */
        const key = `${ch.tower}:${ch.helpers.length}:${R.kind}`;
        const ca = rgChainAt.current;
        if (ca.key !== key) rgChainAt.current = { key, last: nowMs, walked: 0 };
        else { ca.walked += Math.max(0, Math.min(64, nowMs - ca.last)); ca.last = nowMs; }
        const d = drawn.find((x) => x.id === ch.tower);
        const [fx, fy] = d !== undefined ? [d.x, d.bottom] : toScr(v, ch.at[0], ch.at[1], 0);
        const frx = d?.rx ?? 8, fry = d?.ry ?? 4;
        /* Simple graphics: they stand at the foot at once (a still highlight); full: the GPU walks them (only the "×N" label here). */
        const walkT = motion === 'full' && gpu !== null ? rgChainAt.current.walked : Infinity;
        if (gpu !== null) {
          const paths = ch.helpers.map((hp, i) => {
            const slot = helperSlot(i, fx, fy, frx, fry);
            const g = toGrd(v, slot[0], slot[1]);
            const path = hp.path.length >= 2 ? [...hp.path] : [];
            if (path.length >= 2) { path[path.length - 2] = g[0]; path[path.length - 1] = g[1]; } else path.push(g[0], g[1]);
            return path;
          });
          frameHelpers = { key, paths, states: ch.helpers.map((hp) => (hp.state === 'full' ? 0 : hp.state === 'half' ? 1 : 2)), t: Number.isFinite(walkT) ? walkT : 1e9, fill: pal.lit, ink: inkOn(pal), empty: pal.surface };
        }
        const walking = drawHelpers(ctx, v, ch, walkT, [fx, fy, frx, fry], pal, gpu === null);
        if (walking && Number.isFinite(walkT)) rgBusy = true;
        void HELPER_WALK_MS; void HELPER_STEP_MS; void HELPER_WAIT_MAX;
        canvas.dataset.wmRgHelpers = `${ch.counts.full},${ch.counts.half},${ch.counts.hollow}`;
      } else { rgChainAt.current = { key: '', last: 0, walked: 0 }; canvas.dataset.wmRgHelpers = ''; }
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
      for (const n of rgNames) {
        if (n.badge === null) continue;
        const to = n.badge.shares;
        const e = cnt.get(n.key);
        if (e === undefined) { cnt.set(n.key, { from: to, to, t0: 0 }); continue; }
        if (e.to[0] === to[0] && e.to[1] === to[1] && e.to[2] === to[2]) continue;
        const now3 = rgSharesAt(e, nowMs);
        if (to[2] > e.to[2]) rgPulse.current.set(n.key, nowMs);
        cnt.set(n.key, motion === 'full' ? { from: now3, to, t0: nowMs } : { from: to, to, t0: 0 });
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
    /* 2026-12-18 (round 4) — the regions view: while towers grow or shrink, badges count or a region pulses, the next frame. */
    if (rgBusy) { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => drawRef.current()); }
    if (regions !== null) canvas.dataset.wmRgBusy = rgBusy ? '1' : '';
    /* 2026-12-18 — full graphics: the frame to the GPU (the same numbers the painter used). */
    if (gpu !== null) {
      const td = treeData.current;
      if (td.key !== island) {
        const data = new Float32Array(island.trees.length * 3);
        island.trees.forEach((tr, i) => { data[i * 3] = tr[0]; data[i * 3 + 1] = tr[1]; data[i * 3 + 2] = tr[2]; });
        treeData.current = { key: island, data };
      }
      gpu.draw({
        view: v, w: size.w, h: size.h, dpr, sea: frameSea, ground: frameGround, under,
        lanes: { key: `${lvl}|${deepL ? 1 : 0}|${pal.key}|${focus === null ? 0 : 1}|${objId(laneStrokes)}|${objId(regions)}|${objId(lanesIx)}`, lanes: glLanes },
        pillars: glPillars, discPx, trees: { data: treeData.current.data, key: island }, treesUpright: upright, helpers: frameHelpers, relief: frameRelief,
        dmid, dspan: scene.extent.radius + 200,
        colours: { ink: pal.ink, surface: pal.surface, lit: pal.lit, trunk: pal.trunk, tree: pal.tree, treeShade: pal.treeShade, treeLight: pal.treeLight }
      });
      const st = glRaw.current?.stats;
      if (st !== undefined) canvas.dataset.wmGl = `${st.pillars},${st.lanes},${st.trees},${st.helpers}`;
    } else canvas.dataset.wmGl = '';
    canvas.dataset.wmGraphics = R.kind;
    /* Frame times while something moves feed the power check ("slow frames", `wmGraphics.ts`). */
    if (moving || rgBusy || play !== null) reportFrame(performance.now() - t0, nowMs);
    frames.current.count += 1;
    frames.current.ms.push(performance.now() - t0);
    if (frames.current.ms.length > 600) frames.current.ms.splice(0, frames.current.ms.length - 600);
    canvas.dataset.wmFrame = String(frames.current.count);
    /* 2026-11-24 — für Prüfungen: wohin die Kamera schaut (geführt: dieselbe Mitte wie bei der Lehrerin). */
    canvas.dataset.wmCam = `${c.cx.toFixed(1)},${c.cy.toFixed(1)},${c.rot.toFixed(0)}`;
    /* Der fliegende Knopf über dem Ort des jetzigen Schrittes: an seine Stelle (ausserhalb des Bildes: verborgen). */
    const tb = towerBox.current;
    if (tb !== null) {
      /*
        2026-11-14 (Eigentümer: „die Knöpfe etwas höher, damit sie Türme und Texte nicht verdecken; sind es zu viele, oben abgeschnitten
        statt über dem Turm") — DER ANKER: über dem Deckel des Turms (seine obere Kante), über der Mitte eines Pfades, über einem
        Wegweiser; die Reihe wächst nach oben und rollt in sich, wenn sie nicht bis zum oberen Rand passt.
      */
      const ref = towerAt.current;
      const cut = ref === null ? -1 : ref.indexOf(':');
      const kind = ref === null ? '' : ref.slice(0, cut), id = ref === null ? '' : ref.slice(cut + 1);
      let at: [number, number] | null = null;
      if (kind === 'place') {
        const d = drawn.find((x) => x.id === id);
        const t0 = topOf(id);
        at = t0 === null ? null : [t0[0], t0[1] - (d?.ry ?? 0)];
      } else if (kind === 'section') {
        const lane = scene.lanes.find((l) => l.section === id);
        const mid = lane === undefined ? null : along(withRims(lane, pillarWidth), 0.5);
        at = mid === null ? null : toScr(v, mid.x, mid.y, 0);
      } else if (kind === 'sign') {
        const b = signsRef.current.find((x) => x.key === id);
        at = b === undefined ? null : [(b.x0 + b.x1) / 2, b.y0];
      }
      const k = canvas.clientWidth / Math.max(1, size.w);
      const shown = at !== null && at[0] >= 0 && at[0] <= size.w && at[1] >= 0 && at[1] <= size.h;
      tb.hidden = !shown;
      if (shown && at !== null) {
        const half = Math.min(tb.offsetWidth, canvas.clientWidth) / 2 + 8;
        const x = Math.max(half, Math.min(canvas.clientWidth - half, at[0] * k));
        const y = at[1] * k;
        tb.style.left = `${Math.round(x)}px`;
        tb.style.top = `${Math.round(y)}px`;
        tb.style.maxHeight = `${Math.max(48, Math.round(y - 28))}px`;
        if (towerSeen.current !== ref) { towerSeen.current = ref; tb.scrollTop = tb.scrollHeight; }
      }
    }
    const sb = startBtn.current;
    if (sb !== null) {
      const where = startAt.current;
      const lane = where?.kind === 'section' ? scene.lanes.find((l) => l.section === where.id) : undefined;
      const mid = lane === undefined ? null : along(withRims(lane, pillarWidth), 0.5);
      const at = where === null ? null : where.kind === 'place' ? topOf(where.id) : mid === null ? null : toScr(v, mid.x, mid.y, 0);
      const k = canvas.clientWidth / Math.max(1, size.w);
      const shown = at !== null && at[0] >= 0 && at[0] <= size.w && at[1] >= 0 && at[1] <= size.h;
      sb.hidden = !shown;
      if (shown) { sb.style.left = `${Math.round(at[0] * k)}px`; sb.style.top = `${Math.round(at[1] * k)}px`; }
    }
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
  }, [palette, size, scene, pillarWidth, heightScale, route, faint, chosen, marks, t, lit, portals, goal, tasks, focus, hoverLane, signs, chosenSign, hoverMark, markStates, hiddenLanes, laneStrokes, strokeKeys, hubSets, lanesIx, loopLanes, hoverPlace, phone, ghosts, outlines, plainLook, regions, rgEdge, rgTint, motion, glLive]);

  const request = useCallback(() => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(draw); }, [draw]);
  useEffect(() => { request(); }, [request, cam]);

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
    if (palette === null || size.w === 0) return;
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
  /* Das Bild, das beim Drücken zu sehen war (ein Druck überspringt das Abspielen — getroffen wird, was man sah). */
  const seenGrid = useRef<PickGrid | null>(null);
  const hitHome = (x: number, y: number): boolean => {
    const c = camRef.current;
    if (scene.home === null || c === null) return false;
    const [hx, hy] = toScr(viewOf(c, size.w, size.h), scene.home.x, scene.home.y, 0);
    return Math.hypot(x - hx, y - hy) < Math.max(14, scene.home.r * c.s);
  };
  /** 2026-12-10 — ein grauer Turm unter dem Zeiger (eine Welt in Teilen). */
  const hitGhost = (x: number, y: number): string | null => {
    const c = camRef.current;
    if (c === null || ghosts.length === 0) return null;
    const v = viewOf(c, size.w, size.h);
    for (const g of ghosts) { const [gx, gy] = toScr(v, g.x, g.y, 0); const R = Math.max(10, g.r * c.s); if (Math.hypot((x - gx) / R, (y - gy) / (R * v.fore)) <= 1) return g.id; }
    return null;
  };
  /**
   * 2026-12-18 (round 5) — the regions view: WHAT IS UNDER THE POINTER, the topmost first — a region's name and badge, a route's
   * start flag, a building, a tower (levels 1–2), a connector, a route's line, a road (level 2), Start, else the ground. Its box in
   * the canvas's px.
   */
  const rgProbe = (x: number, y: number, touch: boolean): { readonly target: RgTarget; readonly box: ScreenBox } | null => {
    if (regions === null) return null;
    const m = touch ? 6 : 2;
    const inBox = (b: ScreenBox, mm: number) => x >= b[0] - mm && x <= b[2] + mm && y >= b[1] - mm && y <= b[3] + mm;
    const nm = badgesRef.current.find((b) => inBox(b.box, m));
    if (nm !== undefined) return { target: { kind: 'region', key: nm.key }, box: nm.box };
    const rh = rgHits.current.routes;
    const sg = rh?.signs.find((b) => inBox(b.box, m));
    if (sg !== undefined) return { target: { kind: 'route', id: sg.id }, box: sg.box };
    const bd = buildingsRef.current.find((b) => inBox(b.box, m + 2));
    if (bd !== undefined) return { target: { kind: 'building', id: bd.id }, box: bd.box };
    if (regions.level > 0) {
      let id = hit(x, y);
      const g = gridRef.current;
      if (id === null && touch && g !== null) { const k = nearSmall(g.list, x, y); if (k >= 0) id = g.list[k].id; }
      const d = id === null ? undefined : drawnRef.current.find((q) => q.id === id);
      if (id !== null && d !== undefined) return { target: { kind: 'tower', id }, box: [d.x - d.rx, d.top - d.ry, d.x + d.rx, d.bottom + d.ry] };
    }
    const cn = rgHits.current.conns.find((c) => Math.hypot(c.x - x, c.y - y) <= c.r + m);
    if (cn !== undefined) return { target: { kind: 'connector', key: cn.key }, box: [cn.x - cn.r, cn.y - cn.r, cn.x + cn.r, cn.y + cn.r] };
    const near: ScreenBox = [x - 6, y - 6, x + 6, y + 6];
    if (rh !== null) {
      for (const ln of rh.lines) for (const [ax, ay, bx, by] of ln.segs) {
        const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
        const u = L2 === 0 ? 0 : clamp01(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2);
        if (Math.hypot(x - (ax + (bx - ax) * u), y - (ay + (by - ay) * u)) <= 4 + m) return { target: { kind: 'route', id: ln.id }, box: near };
      }
    }
    if (regions.level > 0) { const lane = hitLane(x, y); if (lane !== null) return { target: { kind: 'lane', id: lane }, box: near }; }
    if (hitHome(x, y)) return { target: { kind: 'start' }, box: [x - 12, y - 24, x + 12, y + 6] };
    const c = camRef.current;
    if (c === null) return null;
    const [gx, gy] = toGrd(viewOf(c, size.w, size.h), x, y);
    return { target: { kind: 'ground', x: gx, y: gy }, box: [x - 2, y - 2, x + 2, y + 2] };
  };
  /** The probe's box in CSS px of the stage (the canvas may be drawn smaller on a phone). */
  const rgCss = (b: ScreenBox): ScreenBox => { const k = (canvasRef.current?.clientWidth ?? size.w) / Math.max(1, size.w); return [b[0] * k, b[1] * k, b[2] * k, b[3] * k]; };
  const rgKey = (tg: RgTarget | null): string => (tg === null ? '' : tg.kind === 'ground' ? `g:${Math.round(tg.x / 12)},${Math.round(tg.y / 12)}` : tg.kind === 'region' || tg.kind === 'connector' ? `${tg.kind}:${tg.key}` : tg.kind === 'start' ? 'start' : `${tg.kind}:${tg.id}`);
  const hitSign = (x: number, y: number): string | null => signsRef.current.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)?.key ?? null;
  /** 2026-11-10 — eine Gabelung oder ein Tor unter dem Zeiger. */
  const hitJunction = (x: number, y: number): string | null => {
    const c = camRef.current;
    if (c === null) return null;
    const v = viewOf(c, size.w, size.h);
    let best: string | null = null;
    let bd = Infinity;
    for (const j of scene.junctions) {
      if (regions !== null && !regions.junctionsShown.has(j.id)) continue;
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
    /* 2026-12-18 (round 4) — the regions view: roads only where they are drawn and tappable (a region of towers). */
    if (regions !== null && !regions.pickRoads) return null;
    const i = nearestLane(lanesIx, gx, gy, 7 / v.s, (k) => (scene.lanes[k].deep && v.s < DEEP_FROM) || (regions !== null && !regions.faintLanes && !regions.lanesShown.has(scene.lanes[k].section)));
    return i < 0 ? null : scene.lanes[i].section;
  };

  /* -- Gesten ------------------------------------------------------------------------------------------------------------ */
  const drag = useRef<{ id: number; x: number; y: number; cam: WorldCam; turn: boolean; moved: boolean } | null>(null);
  const lastTap = useRef<{ id: string; at: number } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const two = useRef<{ d: number; a: number; cam: WorldCam; mx: number; my: number } | null>(null);
  const zoomAt = (factor: number, sx: number, sy: number) => {
    const c = camRef.current;
    if (c === null) return;
    const v = viewOf(c, size.w, size.h);
    /* §2.7 — höchstens bis eine Säule ein Drittel des Bildes ist; hinein zum nächsten Ort hin, nicht in leeren Boden. */
    const s = Math.max(zoomMin.current, Math.min(zoomMax.current, c.s * factor));
    if (Math.abs(s - c.s) < 1e-9) return;
    const [ax, ay] = factor > 1 ? zoomAnchor(v, disks, sx, sy) : [sx, sy];
    const [gx, gy] = toGrd(v, ax, ay);
    const after = viewOf({ ...c, s }, size.w, size.h);
    const [hx, hy] = toGrd(after, ax, ay);
    setCam({ ...c, s, cx: c.cx + gx - hx, cy: c.cy + gy - hy });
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
    seenGrid.current = gridRef.current;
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
      setCam({ ...two.current.cam, s, rot, fore });
      return;
    }
    const dr = drag.current;
    if (dr === null || dr.id !== e.pointerId) {
      if (e.pointerType === 'mouse') {
        /* 2026-11-12 (Prompt 27) — ein Zeichen (Wegweiser, Knoten) liegt über allem: unter ihm erreicht der Zeiger weder Turm noch Spur. */
        const sg = hitSign(p.x, p.y), jn = sg === null ? hitJunction(p.x, p.y) : null;
        const mark = sg !== null ? `s:${sg}` : jn !== null ? `j:${jn}` : null;
        if (mark !== hoverMark) setHoverMark(mark);
        const id0 = mark === null ? hit(p.x, p.y) : null;
        const id = id0 !== null && regions !== null && regions.pickTowers?.has(id0) !== true ? null : id0;
        /* 2026-12-18 (round 5) — the regions view: whatever is under the mouse explains itself in one line (once per thing). */
        if (regions !== null && regions.onPoint !== undefined) {
          const pr = rgProbe(p.x, p.y, false);
          const k = rgKey(pr?.target ?? null);
          if (k !== rgHover.current) { rgHover.current = k; regions.onPoint(pr?.target ?? null, pr === null ? null : rgCss(pr.box), 'hover'); }
        }
        onHover?.(id, id === null ? null : { x: p.x, y: p.y });
        const lane = id === null && mark === null ? hitLane(p.x, p.y) : null;
        if (lane !== hoverLane) setHoverLane(lane);
        if (id !== hoverPlace) setHoverPlace(id);
        onHoverLane?.(lane, lane === null ? null : { x: p.x, y: p.y });
      }
      return;
    }
    const dx = p.x - dr.x, dy = p.y - dr.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) dr.moved = true;
    if (!dr.moved) return;
    if (dr.turn) {
      /* Drehen und neigen um die Mitte des Bildes (sie bleibt stehen); nach unten ziehen neigt nach unten (flacher). */
      setCam({ ...dr.cam, rot: dr.cam.rot + dx * 0.35, fore: dr.cam.fore + dy * 0.004 });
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
    /* 2026-12-18 (round 5) — the regions view decides every tap itself: the mouse acts at once, a finger hints first, then acts. */
    if (regions !== null && regions.onPoint !== undefined) {
      const pr = rgProbe(p.x, p.y, e.pointerType !== 'mouse');
      rgHover.current = rgKey(pr?.target ?? null);
      regions.onPoint(pr?.target ?? null, pr === null ? null : rgCss(pr.box), e.pointerType === 'mouse' ? 'click' : 'touch');
      return;
    }
    /* 2026-11-12 (Prompt 25) — ein Wegweiser steht über allem: sein Schild gewinnt. */
    const sign0 = hitSign(p.x, p.y);
    if (sign0 !== null && onPickSign !== undefined) { onPickSign(sign0); return; }
    /* Eine Gabelung oder ein Tor ist über den Säulen gezeichnet: ihr Zeichen gewinnt. */
    const jn0 = hitJunction(p.x, p.y);
    if (jn0 !== null && onPickJunction !== undefined) { onPickJunction(jn0); return; }
    const gh0 = onPickGhost === undefined ? null : hitGhost(p.x, p.y);
    if (gh0 !== null) { onPickGhost!(gh0); return; }
    const seenNow = seenGrid.current ?? gridRef.current;
    let id = hit(p.x, p.y, seenNow);
    /* 2026-12-04 — ein Finger neben einer fernen, schmalen Säule trifft sie trotzdem (`nearSmall`): fern sind Säulen nur Stäbe. */
    if (id === null && e.pointerType === 'touch' && seenNow !== null) { const k = nearSmall(seenNow.list, p.x, p.y); if (k >= 0) id = seenNow.list[k].id; }
    /* 2026-12-18 (round 4) — the regions view: towers are tappable only where they stand at full height (a region of towers). */
    if (id !== null && regions !== null && regions.pickTowers?.has(id) !== true) id = null;
    if (id !== null) {
      /* Eine Scheibe (nah, als Streifen zu sehen): zu dem Turm, für den sie steht — gleitend, mit dem Weg zurück. */
      const dd = discsRef.current.find((d) => d.id === id);
      const di = dd === undefined ? -1 : discAt(dd, p.x, p.y);
      const to = di < 0 ? undefined : scene.byId.get(id)?.discs[di];
      if (to !== undefined) {
        lastTap.current = null;
        setTrail((tr) => [...tr.filter((x) => x !== id && x !== to), id].slice(-4));
        glidePlace(to);
        onPick?.(to);
        return;
      }
      /* Zweimal kurz nacheinander auf dieselbe Säule (Maus oder Finger): „Prowadź mnie tutaj". */
      const now = performance.now();
      const last = lastTap.current;
      lastTap.current = { id, at: now };
      if (last !== null && last.id === id && now - last.at < 380 && onLead !== undefined) { lastTap.current = null; onLead(id); return; }
      onPick?.(id); onHover?.(id, { x: p.x, y: p.y }); return;
    }
    /* 2026-12-18 — the regions view: a building (lab, lesson, gate) under the finger. */
    if (regions !== null && regions.onBuilding !== undefined) {
      const b = buildingsRef.current.find((x) => x.pick && p.x >= x.box[0] - 4 && p.x <= x.box[2] + 4 && p.y >= x.box[1] - 4 && p.y <= x.box[3] + 4);
      if (b !== undefined) { regions.onBuilding(b.id); return; }
    }
    if (hitHome(p.x, p.y)) { onPickHome?.(); return; }
    const lane = hitLane(p.x, p.y);
    if (lane !== null) { onPickLane?.(lane); return; }
    const now = performance.now();
    const last = lastTap.current;
    lastTap.current = { id: '~ground', at: now };
    if (last !== null && last.id === '~ground' && now - last.at < 380) {
      lastTap.current = null;
      setTrail([]);
      /* 2026-11-14 (Eigentümer: „ein Doppelklick ins Leere zeigt nicht die ganze Karte, er beendet nur die Navigation“) — die Kamera bleibt. */
      onPlain?.();
      return;
    }
    /* 2026-12-18 — the regions view: where on the ground (the region there). */
    if (regions !== null && regions.onGround !== undefined) { const c = camRef.current; if (c !== null) { const [gx, gy] = toGrd(viewOf(c, size.w, size.h), p.x, p.y); regions.onGround(gx, gy); } }
    onPick?.(null);
    onHover?.(null, null);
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
    el.wmDrawn = () => rendererRef.current.labelBoxes();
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
        const onSign = (x: number, y: number) => signsRef.current.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
        for (const y of [(d.top + d.bottom) / 2, d.top, d.bottom]) if (inside(d.x, y) && hit(d.x, y) === want && hitJunction(d.x, y) === null && !onSign(d.x, y)) return [d.x, y];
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
      if (kind === 'sign') {
        const b = signsRef.current.find((x) => x.key === id);
        if (b === undefined) return null;
        const cx = (b.x0 + b.x1) / 2, cy = b.y0 + 9;
        return inside(cx, cy) && hitSign(cx, cy) === id ? [cx, cy] : null;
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
      const want = fitView([{ x: box[0], y: box[1], r: 0 }, { x: box[2], y: box[1], r: 0 }, { x: box[0], y: box[3], r: 0 }, { x: box[2], y: box[3], r: 0 }], size.w, size.h, c?.rot ?? -20, c?.fore ?? FORE_FIRST);
      glideTo(want.cx, want.cy, want.s);
    },
    focus: (id: string) => {
      const p = scene.byId.get(id);
      const c = camRef.current;
      if (p === undefined || c === null) return;
      setCam({ ...c, cx: p.x, cy: p.y, s: Math.max(c.s, 1.1) });
    },
    rotate: (deg: number) => { const c = camRef.current; if (c !== null) { setCam({ ...c, rot: c.rot + deg }); draw(); } },
    replay: () => { if (lastPb.current !== null) start(lastPb.current); },
    glide: (kind, id) => { if (kind === 'place') glidePlace(id); else glideSection(id); },
    lookAt: (place, zoom) => { const q = scene.byId.get(place); const c = camRef.current; if (q !== undefined && c !== null) setCam({ ...c, cx: q.x, cy: q.y, s: zoom }); },
    spot: (kind, id) => {
      const canvas = canvasRef.current;
      const c = camRef.current;
      if (canvas === null || c === null || size.w === 0) return null;
      let x: number, y: number;
      if (kind === 'place') {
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
    frames: frames.current
  }), [scene, size, setCam, fitCam, draw, start, glidePlace, glideSection, pillarWidth]);

  /* Erscheint der Knopf (oder ändert er sich), gleich an seine Stelle. */
  useEffect(() => { if (towerActions !== null) draw(); }, [towerActions?.place, towerActions?.kind, towerActions?.buttons.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (startAction !== null) draw(); }, [startAction !== null, startAction?.label, startAction?.at.kind, startAction?.at.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = cam;
  return (
    <div className={`cg-wm${compact ? ' is-compact' : ''}`} data-world-map={scene.places.length} data-world-lanes={scene.lanes.length}>
      <div ref={boxRef} className="cg-wm-stage" style={stageH === null ? undefined : { height: stageH, minHeight: 0 }} data-world-stage-h={stageH ?? ''}>
        {/* 2026-12-18 — full graphics: the GPU picture under the 2D canvas (which then carries only text and symbols). */}
        {graphics.mode === 'full' && <canvas key={glGen} ref={glCanvasRef} className={`cg-wm-glcanvas${glLive ? '' : ' is-off'}`} aria-hidden="true" data-world-gl={glLive ? '1' : ''} />}
        <canvas ref={canvasRef} className={`cg-wm-canvas${glLive ? ' is-over' : ''}`} tabIndex={0} aria-label={t('cogitaWorld.map.label', { count: scene.places.length })}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
          onPointerLeave={(e) => { if (regions !== null && regions.onPoint !== undefined && rgHover.current !== '' && e.pointerType === 'mouse') { /* a finger leaves on every lift: its line stays until the next tap */ rgHover.current = ''; regions.onPoint(null, null, 'hover'); } onHover?.(null, null); setHoverLane(null); setHoverMark(null); setHoverPlace(null); onHoverLane?.(null, null); }} onContextMenu={(e) => e.preventDefault()} data-world-canvas="" />
        {/* 2026-11-11 (Eigentümer: „die Leiste unter der Karte ist nicht nötig") — nur „ganze Welt" als kleines Zeichen auf der Karte (auch: Doppelklick auf freien Boden). */}
        {/* 2026-11-24 — geführt: nichts lässt sich bewegen oder anklicken (ein Schild über dem Bild). */}
        {graphics.ask && !following && <GraphicsQuestion t={t} onAnswer={graphics.answer} />}
        {graphics.notice !== null && graphics.choice !== 'simple' && <GraphicsNotice t={t} why={graphics.notice} />}
        {following && <div className="cg-wm-followshield" aria-hidden="true" data-world-follow-shield="" />}
        {c !== null && !following && (
          <button type="button" className="cg-wm-fitbtn" onClick={() => setCam(fitCam(size.w, size.h, c.rot, c.fore))} aria-label={t('cogitaWorld.map.whole')} title={t('cogitaWorld.map.whole')} data-world-fit="">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
          </button>
        )}
        {/* 2026-11-12 — das Licht der Karte: Tageszeit nach der Uhr (Vorgabe), eine festgehaltene Tageszeit, hell, dunkel — ein Knopf mit Auswahl. */}
        {c !== null && palette !== null && lightMenu && (
          <div className="cg-wm-lightmenu" role="menu" aria-label={t('cogitaWorld.map.lightLabel')} data-world-light-menu="">
            {MAP_LIGHTS.map((l) => (
              <button key={l} type="button" role="menuitemradio" aria-checked={l === light} className={`cg-wm-lightitem${l === light ? ' is-on' : ''}${l === 'light' ? ' is-sep' : ''}`}
                onClick={() => setLight(l)} data-world-light-choose={l}>
                {l === 'day' || l === 'light' || l === 'dark' ? t(`cogitaWorld.map.light.${l}`) : t(`cogitaWorld.map.phaseFixed`, { phase: t(`cogitaWorld.map.phase.${l}`) })}
              </button>
            ))}
          </div>
        )}
        {c !== null && palette !== null && !following && (
          <button type="button" className="cg-wm-fitbtn cg-wm-lightbtn" onClick={() => setLightMenu((v) => !v)} aria-haspopup="menu" aria-expanded={lightMenu}
            aria-label={`${t('cogitaWorld.map.lightLabel')}: ${t(`cogitaWorld.map.light.${light === 'light' || light === 'dark' ? light : 'day'}`)}`}
            title={`${t('cogitaWorld.map.lightLabel')}: ${light === 'light' || light === 'dark' ? t(`cogitaWorld.map.light.${light}`) : `${t('cogitaWorld.map.light.day')}${palette.phase === null ? '' : ` — ${t(`cogitaWorld.map.phase.${palette.phase}`)}`}`}`}
            data-world-light={light} data-world-phase={palette.phase ?? ''}>
            {light === 'light' ? <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" /></svg>
              : light === 'dark' ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.8 10.4A5.5 5.5 0 0 1 5.6 3.2a5.5 5.5 0 1 0 7.2 7.2z" /></svg>
                : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 11.5h12M4.5 11.5a3.5 3.5 0 0 1 7 0M8 4v1.5M3.6 6.6l1 1M12.4 6.6l-1 1" /></svg>}
          </button>
        )}
        {trail.length > 0 && !following && (
          <nav className="cg-wm-trail" aria-label={t('cogitaWorld.map.trail')} data-world-trail={trail.length}>
            {trail.map((id, i) => (
              <button key={id} type="button" className="cg-wm-trailbtn" onClick={() => { setTrail(trail.slice(0, i)); glidePlace(id); onPick?.(id); }} data-world-trail-to={id}>
                ‹ {scene.byId.get(id)?.label ?? id}
              </button>
            ))}
            <button type="button" className="cg-wm-trailbtn is-close" onClick={() => setTrail([])} aria-label={t('cogitaWorld.map.trailClose')} title={t('cogitaWorld.map.trailClose')}>×</button>
          </nav>
        )}
        {towerActions !== null && !following && (
          <div ref={towerBox} className="cg-wm-towerbtns" hidden data-world-tower-actions={towerActions.place}>
            {towerActions.buttons.map((b) => (
              <button key={b.key} type="button" className={b.arrow === true ? 'cg-wm-tourarrow' : `wk-btn${b.line === true ? ' wk-btn-line' : ''}${b.small === true ? ' is-small cg-wm-towermore' : ''}${b.pulse === true ? ' cg-wm-pulse' : ''}${b.score !== undefined ? ' cg-wm-need is-score' : b.tone === undefined ? '' : ` cg-wm-need is-${b.tone}`}`} title={b.title}
                ref={b.score === undefined ? undefined : (el) => { el?.style.setProperty('--score-h', scoreHue(b.score!).toFixed(1)); }}
                onClick={() => { b.peek?.(false); b.onClick(); }} onPointerEnter={() => b.peek?.(true)} onPointerLeave={() => b.peek?.(false)} onFocus={() => b.peek?.(true)} onBlur={() => b.peek?.(false)} {...Object.fromEntries(Object.entries(b.data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{b.label}</button>
            ))}
          </div>
        )}
        {startAction !== null && !following && (
          <button ref={startBtn} type="button" className="cg-wm-startbtn" hidden onClick={startAction.onClick} data-world-start-btn="">
            <span aria-hidden="true">▶</span> {startAction.label}
          </button>
        )}
      </div>
      {under}
    </div>
  );
});

/** Der Rahmen einer Linie auf dem Schirm (mit Rand). */
function boxOf(pts: readonly number[], pad: number): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

