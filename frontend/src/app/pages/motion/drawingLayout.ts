/**
 * 2026-12-06 — DIE LAGE EINES RYSUNEK, OHNE BROWSER: wo jeder Text, jede Zahl und jeder Titel der Achsen, jedes Teil und jedes
 * Element der Bedienung steht — so, wie `LiveDrawing` (liveBuild.tsx) es zeichnet und eine Folie (SlideDrawing.tsx,
 * slideDrawing.css) es einbettet —, für ein Gerät und die Werte der Schieber. Dazu, was daran nicht stimmt:
 * <code>
 *   text.overlap          zwei Texte liegen übereinander (auch ein Text über einer Zahl einer Achse)
 *   text.axisTitle        ein Text liegt auf dem Titel einer Achse
 *   element.outsideDrawing  ein Teil geht über den Rand der Zeichnung (eine Folie schneidet es ab)
 *   element.outsideFrame  ein Teil eines Rahmens geht über dessen Fläche (ohne clip: über die Achsen; mit clip: abgeschnitten)
 *   controls.phone        Zeichnung und Bedienung passen auf einem Telefon nicht auf einen Bildschirm
 *   text.small            ein Text ist auf dem Gerät kleiner als 11 px
 *   name.builtin          ein eigener Name (vars, let, sim.state, set …) ist ein eingebauter — die App lässt ihn fallen (2026-12-10)
 *   question.answerShown  (2026-12-10, only from `questionDrawingCheck.ts`) the picture of a question shows its answer as text
 *   scene.*               (2026-12-18, only for drawings with a scene — `scene/sceneCheck.ts`) ports, connections, network, layout, steps and the texts at every camera position
 * </code>
 * Rein (kein DOM): läuft in node (`scripts/app-drawing-layout-check.mjs`), im Import (`interactiveCheck.ts`) und im Dienst mit
 * Jint (`importCheck/server.ts` → MCP `check_drawing`). Geprüft wird bei den Anfangswerten, bei Minimum und Maximum jedes
 * eingestellten Werts (Schieber, Zahl, Wahl, Schalter), nach dem Drücken jedes Knopfs, der Werte setzt, kurz nach dem Start,
 * auf halbem Weg und am Ende einer Simulation (eine Schleife: bei t = 1 s und 3 s) — 2026-12-10: gestartet so, wie eine Person
 * es tut (der Knopf „run"/„toggle"; sonst der Knopf oder Schalter, ohne den sie gleich wieder steht; ein Bild zum Vermuten
 * losgelassen) — und, wenn das Bild die Uhr `time` liest, bei time = 1 s und 3 s; höchstens `MAX_CASES` Wertesätze.
 *
 * <b>Schätzungen</b> (das Bild selbst misst der Browser): die Breite eines Textes aus Schriftgrösse und Zeichen
 * (`axesLayout.ts` textWidth), seine Höhe eine Schriftgrösse um die Mitte (`dominant-baseline: central`); eine Drehung als
 * Box um die gedrehten Ecken; die Bedienung aus den CSS-Massen (motion.css, tokens.css). Nicht gelegt: die Dinge einer
 * Welt (`world`), Spuren (`trace`) und Bewegungen (`motion`).
 */

import { t } from '../../core/i18n';
import { toNum, truth, type Env, type Expr } from './expr';
import { axesBounds, axesLayout, textBox, textWidth, type AxesRect, type AxesView } from './axesLayout';
import { drawingOf, type Drawing, type Shape } from './drawing';
import { Program } from './liveRun';
import { reservedNameHits, type ControlSpec, type Num, type ReservedHit, type VarSpec } from './liveModel';
import { readSolved } from './scene/solved';
import { sceneRunProblems, sceneSolutionProblems, sceneStaticProblems, type SceneCode, type SceneHelpers } from './scene/sceneCheck';

/* -- Geräte -------------------------------------------------------------------------------------------------------- */

export const DEVICES = {
  phone: { width: 390, height: 844, coarse: true },
  'phone-landscape': { width: 844, height: 390, coarse: true },
  desktop: { width: 1280, height: 800, coarse: false }
} as const;
export type Device = keyof typeof DEVICES;
export const DEVICE_NAMES = Object.keys(DEVICES) as Device[];

/** Unter dieser Grösse (CSS px) ist ein Text auf dem Telefon schwer zu lesen. */
export const MIN_TEXT_PX = 11;
/** Mehr Wörter als so viele auf einer Folie mit Bedienung: die Bedienung steht auf dem Telefon weit unter dem Text. */
export const LONG_SLIDE_WORDS = 60;

const REM = 16;

/**
 * WO DAS BILD AUF EINER FOLIE STEHT (CSS px) bei einem Gerät — die Kette der Regeln: Seitenleiste 15rem ab 64rem
 * (ui/frames.css .wk-app), Rand des Inhalts 1rem (ab 64rem 2rem, frames.css .wk-main), der Ablauf höchstens 46rem
 * (cogita.css .cg-flow), die Folie mit 1px Rand und 1,25rem Innenrand (cogita.css .cg-flow-step); ab 34rem Text und Bild
 * nebeneinander mit 0,75rem Abstand (slideDrawing.css). Niedrig (höchstens 32rem hoch, ein Telefon quer): Text und Bild
 * untereinander, die Bedienung NEBEN dem Bild (Spalten 3fr : 2fr, die Bedienung mindestens 12rem — slideDrawing.css).
 */
export function slideSlot(device: Device): { readonly width: number; readonly beside: boolean; readonly panelBeside: boolean; readonly inner: number } {
  const d = DEVICES[device];
  const wide = d.width >= 64 * REM;
  const main = d.width - (wide ? 15 * REM : 0) - 2 * (wide ? 2 * REM : REM);
  const inner = Math.min(main, 46 * REM) - 2 * 1.25 * REM - 2;
  const twoColumns = inner >= 34 * REM;
  if (twoColumns && d.height <= 32 * REM) {
    const free = inner - 0.75 * REM;
    const panel = Math.max(12 * REM, (free * 2) / 5);
    return { width: free - panel, beside: false, panelBeside: true, inner };
  }
  return { width: twoColumns ? (inner - 0.75 * REM) / 2 : inner, beside: twoColumns, panelBeside: false, inner };
}

/** Die Leiste „Wstecz / Dalej" (story.css .cg-flow-controls: 0,75rem + Rand + ein Knopf `--wk-control-h`) und die Leiste unten am Telefon (frames.css .wk-phone-bar, unter 64rem). */
const barH = (device: Device): number => 12 + 1 + (DEVICES[device].coarse ? 44 : 36);
const phoneBarH = (device: Device): number => (DEVICES[device].width < 64 * REM ? 58 : 0);
/** Wie SlideDrawing.tsx (useStageFit): nie niedriger als MIN_STAGE, AIR Luft. */
const MIN_STAGE = 140;
const AIR = 12;

/**
 * DIE HÖHE, DIE DAS BILD HÖCHSTENS BEKOMMT (SlideDrawing.tsx useStageFit, `--slide-stage-max`): der Bildschirm ohne die Leiste
 * „Wstecz / Dalej", ohne die Leiste unten am Telefon, ohne die Bedienung, wenn sie UNTER dem Bild steht, und ohne 12 px Luft —
 * nie weniger als 140 px. Passt das Bild in seiner Breite nicht hinein, wird es kleiner (mit ihm seine Texte).
 */
export function stageMax(device: Device, panelUnder: number): { readonly max: number; readonly floor: boolean } {
  const raw = DEVICES[device].height - barH(device) - phoneBarH(device) - panelUnder - AIR;
  return { max: Math.max(MIN_STAGE, Math.floor(raw)), floor: raw < MIN_STAGE };
}

/**
 * 2026-12-10 — WHERE THE PICTURE OF A QUESTION STANDS (CardDrawing.tsx, slideDrawing.css): on a card (`.cg-face`: as wide as the
 * slide's column, at most 34rem; its controls under it) at most 45 % of the screen high; on an option of `one`/`many` in one of two
 * columns of options (gap 0.5rem, the option's padding 0.75rem and border), at most 9rem high, still (no controls).
 */
export function cardSlot(device: Device, place: 'card' | 'option'): { readonly width: number; readonly beside: boolean; readonly panelBeside: boolean; readonly inner: number } {
  const inner = slideSlot(device).inner;
  const card = Math.min(inner, 34 * REM);
  return { width: place === 'card' ? card : (card - 0.5 * REM) / 2 - 1.5 * REM - 2, beside: false, panelBeside: false, inner };
}
/** The height the picture of a question gets at most (slideDrawing.css: `max-height: 45dvh` on a card, 9rem on an option). */
export function cardStageMax(device: Device, place: 'card' | 'option'): { readonly max: number; readonly floor: boolean } {
  return { max: place === 'card' ? Math.floor(DEVICES[device].height * 0.45) : 9 * REM, floor: false };
}
/** A card's picture with its controls should leave room for the prompt and the answer: at most this share of a phone's height. */
const CARD_SHARE = 0.7;

/* -- Was herauskommt ----------------------------------------------------------------------------------------------- */

export type BoxKind = 'drawing' | 'frame' | 'text' | 'tick' | 'axisTitle' | 'shape' | 'plot';

export interface LayoutBox {
  readonly kind: BoxKind;
  /** Wie das Teil heisst (der Text, sonst Art und Stelle). */
  readonly name: string;
  /** Die Stelle im JSON (`elements[2].children[0]`). */
  readonly path: string;
  /** Einheiten der Zeichnung (wie `size`); y nach unten. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Texte: Schriftgrösse (Einheiten) und Inhalt. */
  readonly size?: number;
  readonly text?: string;
  /** Teile in einem Rahmen: dessen Nummer (in der Reihenfolge der Rahmen). */
  readonly frame?: number;
  /** Rahmen: schneidet er ab (`clip`)? */
  readonly clip?: boolean;
}

export type ProblemCode = 'text.overlap' | 'text.axisTitle' | 'element.outsideDrawing' | 'element.outsideFrame' | 'controls.phone' | 'text.small' | 'slide.longText' | 'name.builtin' | 'question.answerShown' | 'text.away' | 'text.task' | SceneCode;

export interface LayoutProblem {
  readonly code: ProblemCode;
  readonly message: string;
  readonly a: string;
  readonly b?: string;
  /** Bei welchen Werten (`start` oder „k = 3"). */
  readonly at: string;
  readonly device?: Device;
  /** Die Stellen im JSON (`elements[2]`, `elements[0].axes.y`) — bei Texten, deren Inhalt sich mit den Werten ändert, der feste Teil. */
  readonly paths?: readonly string[];
}

export interface ControlBox {
  readonly kind: ControlSpec['type'] | 'predict' | 'task' | 'say';
  readonly label: string;
  /** CSS px, links oben am Feld der Bedienung (unter dem Bild). */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LayoutCase {
  readonly label: string;
  readonly values: Readonly<Record<string, number>>;
  readonly boxes: readonly LayoutBox[];
  readonly boxesTotal: number;
  readonly problems: readonly LayoutProblem[];
}

export interface DeviceLayout {
  readonly device: Device;
  readonly viewport: readonly [number, number];
  /** Folie: Text und Bild nebeneinander (`beside`) oder untereinander (`stacked`). */
  readonly slide: 'beside' | 'stacked';
  /** Die Bedienung unter dem Bild oder daneben (ein Telefon quer). */
  readonly panel: 'under' | 'beside';
  /** Wie breit die Spalte des Bildes ist (CSS px). */
  readonly columnPx: number;
  /** Wie gross das Bild gezeichnet wird (CSS px) — nach dem Einpassen in die Höhe. */
  readonly drawingPx: readonly [number, number];
  /** So viele CSS px ist eine Einheit der Zeichnung. */
  readonly unitPx: number;
  /** Wie stark das Einpassen in die Höhe das Bild verkleinert (1: gar nicht). */
  readonly shrunk: number;
  readonly controls: readonly ControlBox[];
  readonly controlRows: number;
  readonly panelPx: number;
  /** Höhe für Bild und Bedienung (über der Leiste „Dalej“) und was sie in voller Breite bräuchten. */
  readonly screen: { readonly free: number; readonly needed: number; readonly fits: boolean };
  readonly smallestTextPx: number | null;
  readonly problems: readonly LayoutProblem[];
}

export interface DrawingLayoutReport {
  readonly ok: boolean;
  /** Was die Zeichnung in Einheiten ist (`size`) und was das SVG zeigt (mit dem Platz der Achsen). */
  readonly size: readonly [number, number];
  readonly viewBox: readonly [number, number, number, number];
  readonly devices: readonly DeviceLayout[];
  readonly cases: readonly LayoutCase[];
  /** Alle Probleme, jedes einmal (beim ersten Wertesatz, bei dem es auftritt). */
  readonly problems: readonly LayoutProblem[];
  /** Fehler in Ausdrücken, Werte, die es nicht gibt, was nicht gelegt wird. */
  readonly notes: readonly string[];
  readonly error?: string;
}

/* -- Rechnen ------------------------------------------------------------------------------------------------------- */

type Mat = readonly [number, number, number, number, number, number];
const ID: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
];
const move = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
const turn = (deg: number): Mat => { const r = (deg * Math.PI) / 180; return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]; };
const grow = (k: number): Mat => [k, 0, 0, k, 0, 0];
const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function boxThrough(m: Mat, b: AxesRect): AxesRect {
  const pts = [apply(m, b.x, b.y), apply(m, b.x + b.w, b.y), apply(m, b.x, b.y + b.h), apply(m, b.x + b.w, b.y + b.h)];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

function boxOfPoints(pts: readonly (readonly [number, number])[]): AxesRect | null {
  const ok = pts.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (ok.length === 0) return null;
  const xs = ok.map((p) => p[0]);
  const ys = ok.map((p) => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

/** Die Punkte eines Pfads (nur absolute Befehle; ein relativer: unbekannt). */
function pathBox(d: string): AxesRect | null {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const pts: [number, number][] = [];
  let cmd = '';
  let nums: number[] = [];
  const flush = () => {
    if (cmd === 'H') for (const x of nums) pts.push([x, pts.length > 0 ? pts[pts.length - 1][1] : 0]);
    else if (cmd === 'V') for (const y of nums) pts.push([pts.length > 0 ? pts[pts.length - 1][0] : 0, y]);
    else if (cmd === 'A') for (let i = 0; i + 6 < nums.length; i += 7) pts.push([nums[i + 5], nums[i + 6]]);
    else for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
    nums = [];
  };
  for (const tok of tokens) {
    if (/^[A-Za-z]$/.test(tok)) {
      if (tok !== tok.toUpperCase() && tok !== 'z') return null;
      flush();
      cmd = tok;
    } else nums.push(Number(tok));
  }
  flush();
  return boxOfPoints(pts);
}

interface World {
  readonly rect: AxesRect;
  readonly view: AxesView;
  readonly dx: number;
  readonly dy: number;
}
const worldAt = (w: World, x: number, y: number): [number, number] => {
  const sx = w.rect.w / (w.view[2] - w.view[0] || 1);
  const sy = w.rect.h / (w.view[3] - w.view[1] || 1);
  return [w.rect.x + (x + w.dx - w.view[0]) * sx, w.rect.y + w.rect.h - (y + w.dy - w.view[1]) * sy];
};
const worldScale = (w: World): [number, number] => [Math.abs(w.rect.w / (w.view[2] - w.view[0] || 1)), Math.abs(w.rect.h / (w.view[3] - w.view[1] || 1))];

/** Die übersetzten Ausdrücke eines Teils (je Programm). */
interface Compiled {
  readonly num: (key: string, env: Env) => number;
  readonly text: (env: Env) => string;
  readonly show: (env: Env) => boolean;
  readonly expr: (source: string, where: string, extra?: readonly string[]) => Expr | null;
}

class Walker {
  readonly boxes: LayoutBox[] = [];
  readonly frames: { readonly index: number; readonly rect: AxesRect; readonly clip: boolean; readonly axes: boolean; readonly path: string }[] = [];
  /** Wie in `liveBuild.tsx` (Builder.offset): nur fest verschobene, vergrösserte Rahmen dehnen das SVG. */
  reach: { x0: number; y0: number; x1: number; y1: number };
  private readonly cache = new Map<Shape, Compiled>();
  skippedWorld = false;

  constructor(private readonly drawing: Drawing, private readonly program: Program) {
    this.reach = { x0: 0, y0: 0, x1: drawing.w, y1: drawing.h };
  }

  private compiled(s: Shape): Compiled {
    const had = this.cache.get(s);
    if (had !== undefined) return had;
    const p = this.program;
    const where = `${s.type}${s.label === '' ? '' : ` „${s.label}"`}`;
    const exprs: Record<string, Expr | null> = {};
    for (const [key, source] of Object.entries(s.bind ?? {})) exprs[key] = key === 'text' ? p.compileText(source, `${where}.text`) : p.compile(source, `${where}.${key}`);
    const showExpr = s.show === null ? null : p.compile(s.show, `${where}.show`);
    const made: Compiled = {
      num: (key, env) => {
        const e = exprs[key];
        if (e === undefined || e === null) return (s as unknown as Record<string, number>)[key];
        const v = toNum(e.run(env));
        return Number.isFinite(v) ? v : NaN;
      },
      text: (env) => (exprs.text === undefined || exprs.text === null ? s.text : String(exprs.text.run(env))),
      show: (env) => (showExpr === null ? true : truth(showExpr.run(env))),
      expr: (source, at, extra = []) => p.compile(source, at, extra)
    };
    this.cache.set(s, made);
    return made;
  }

  private numOf(n: Num, c: Compiled, env: Env, where: string): number {
    if (typeof n === 'number') return n;
    const e = c.expr(n.expr, where);
    return e === null ? 0 : toNum(e.run(env));
  }

  /** Alle Ausdrücke einmal übersetzen — damit das Programm weiss, ob es die Uhr liest. */
  prepare(list: readonly Shape[] = this.drawing.elements, depth = 0): void {
    if (depth > 8) return;
    for (const s of list) {
      const c = this.compiled(s);
      if (s.type === 'plot') for (const e of [s.fn, s.fx, s.fy]) if (e !== null) c.expr(e, 'plot', [s.var]);
      this.prepare(s.type === 'use' ? this.drawing.symbols.get(s.use ?? '') ?? [] : s.children, depth + 1);
    }
  }

  run(): void {
    this.walk(this.drawing.elements, ID, null, null, 'elements', 0, { x: 0, y: 0, k: 1 });
  }

  private walk(list: readonly Shape[], m: Mat, world: World | null, frame: number | null, path: string, depth: number, offset: { x: number; y: number; k: number } | null): void {
    if (depth > 8) return;
    const env = this.program.env;
    list.forEach((s, i) => {
      for (let r = 0; r < s.repeat; r += 1) {
        const at = `${path}[${i}]${s.repeat > 1 ? `#${r}` : ''}`;
        const was = [env.i, env.n] as const;
        if (s.repeat > 1) { env.i = r; env.n = s.repeat; }
        try { this.shape(s, m, world, frame, at, depth, offset); } finally { if (s.repeat > 1) { env.i = was[0]; env.n = was[1]; } }
      }
    });
  }

  private add(kind: BoxKind, name: string, path: string, b: AxesRect | null, m: Mat, frame: number | null, extra: Partial<LayoutBox> = {}): void {
    if (b === null || ![b.x, b.y, b.w, b.h].every(Number.isFinite)) return;
    const r = boxThrough(m, b);
    this.boxes.push({ kind, name, path, x: r.x, y: r.y, w: r.w, h: r.h, ...(frame === null ? {} : { frame }), ...extra });
  }

  private shape(s: Shape, m: Mat, world: World | null, frame: number | null, path: string, depth: number, offset: { x: number; y: number; k: number } | null): void {
    if (s.type === 'world') { this.skippedWorld = true; return; }
    if (s.type === 'trace') return;
    const env = this.program.env;
    const c = this.compiled(s);
    if (!c.show(env)) return;
    const at = (x: number, y: number): [number, number] => (world === null ? [x, y] : worldAt(world, x, y));
    const [wsx, wsy] = world === null ? [1, 1] : worldScale(world);
    const name = `${s.type}${s.label === '' ? '' : ` „${s.label}"`} (${path})`;
    const n = (key: string) => c.num(key, env);
    switch (s.type) {
      case 'rect':
      case 'image': {
        const [X, Y] = at(n('x'), n('y'));
        const w = Math.max(0, n('w')) * wsx;
        const h = Math.max(0, n('h')) * wsy;
        this.add('shape', name, path, { x: X, y: world === null ? Y : Y - h, w, h }, m, frame);
        return;
      }
      case 'circle': {
        const [X, Y] = at(n('x'), n('y'));
        const r = Math.max(0, n('r'));
        this.add('shape', name, path, { x: X - r, y: Y - r, w: 2 * r, h: 2 * r }, m, frame);
        return;
      }
      case 'ellipse': {
        const [X, Y] = at(n('x'), n('y'));
        const rx = Math.max(0, n('w') / 2) * wsx;
        const ry = Math.max(0, n('h') / 2) * wsy;
        this.add('shape', name, path, { x: X - rx, y: Y - ry, w: 2 * rx, h: 2 * ry }, m, frame);
        return;
      }
      case 'line':
      case 'arrow':
        this.add('shape', name, path, boxOfPoints([at(n('x'), n('y')), at(n('x2'), n('y2'))]), m, frame);
        return;
      case 'path':
        if (s.d !== null) this.add('shape', name, path, pathBox(s.d), m, frame);
        return;
      case 'poly':
        this.add('shape', name, path, boxOfPoints(s.points.map(([a, b], k) => at(this.numOf(a, c, env, `poly.points[${k}][0]`), this.numOf(b, c, env, `poly.points[${k}][1]`)))), m, frame);
        return;
      case 'plot': {
        const fn = s.fn === null ? null : c.expr(s.fn, 'plot.fn', [s.var]);
        const fx = s.fx === null ? null : c.expr(s.fx, 'plot.fx', [s.var]);
        const fy = s.fy === null ? null : c.expr(s.fy, 'plot.fy', [s.var]);
        const a = this.numOf(s.from, c, env, 'plot.from');
        const b = this.numOf(s.to, c, env, 'plot.to');
        const had = Object.prototype.hasOwnProperty.call(env, s.var);
        const was = env[s.var];
        const pts: [number, number][] = [];
        for (let k = 0; k < s.samples; k += 1) {
          const u = a + ((b - a) * k) / (s.samples - 1);
          env[s.var] = u;
          const x = fx === null ? u : toNum(fx.run(env));
          const y = fn !== null ? toNum(fn.run(env)) : fy === null ? 0 : toNum(fy.run(env));
          if (Number.isFinite(x) && Number.isFinite(y)) pts.push(at(x, y));
        }
        if (had) env[s.var] = was; else delete env[s.var];
        this.add('plot', name, path, boxOfPoints(pts), m, frame);
        return;
      }
      case 'text': {
        const text = c.text(env);
        if (text.trim() === '') return;
        const [X, Y] = at(n('x'), n('y'));
        const size = Math.max(1, n('size'));
        this.add('text', `„${text.length > 60 ? `${text.slice(0, 59)}…` : text}”`, path, textBox({ x: X, y: Y, size, anchor: s.anchor, text, weight: s.weight }), m, frame, { size, text });
        return;
      }
      case 'group':
      case 'use':
      case 'frame': {
        const inner = s.type === 'use' ? this.drawing.symbols.get(s.use ?? '') ?? [] : s.children;
        if (s.type === 'frame' && world === null && s.view !== null) {
          const rect = { x: s.x, y: s.y, w: Math.max(1, s.w), h: Math.max(1, s.h) };
          const view: AxesView = [0, 1, 2, 3].map((k) => this.numOf(s.view![k], c, env, `frame.view[${k}]`)) as unknown as AxesView;
          const index = this.frames.length;
          this.frames.push({ index, rect: boxThrough(m, rect), clip: s.clip, axes: s.axes !== null, path });
          this.add('frame', `frame (${path})`, path, rect, m, null, { clip: s.clip, frame: index });
          if (s.axes !== null) {
            const lay = axesLayout(rect, view, s.axes);
            for (const tx of lay.texts) {
              const label = tx.kind === 'title' ? t('pageMotion.layout.titleName', { text: tx.text }) : t('pageMotion.layout.tickName', { text: tx.text });
              this.add(tx.kind === 'title' ? 'axisTitle' : 'tick', label, `${path}.axes.${tx.axis}`, textBox(tx), m, index, { size: tx.size, text: tx.text });
            }
            if (offset !== null) {
              const b = axesBounds(rect, lay);
              this.reach = {
                x0: Math.min(this.reach.x0, offset.x + b.x * offset.k), y0: Math.min(this.reach.y0, offset.y + b.y * offset.k),
                x1: Math.max(this.reach.x1, offset.x + (b.x + b.w) * offset.k), y1: Math.max(this.reach.y1, offset.y + (b.y + b.h) * offset.k)
              };
            }
          }
          this.walk(inner, m, { rect, view, dx: 0, dy: 0 }, index, `${path}.children`, depth + 1, null);
          return;
        }
        const kids = s.type === 'use' ? `${path}<${s.use ?? ''}>` : `${path}.children`;
        if (world !== null) {
          const gx = n('x');
          const gy = n('y');
          const [X, Y] = at(gx, gy);
          const rot = n('rotate');
          const k = n('scale');
          const mm = rot === 0 && k === 1 ? m : mul(m, mul(move(X, Y), mul(turn(-rot), mul(grow(k), move(-X, -Y)))));
          this.walk(inner, mm, { ...world, dx: world.dx + gx, dy: world.dy + gy }, frame, kids, depth + 1, null);
          return;
        }
        const x = n('x');
        const y = n('y');
        const rot = n('rotate');
        const k = n('scale');
        const mm = mul(m, mul(move(x, y), mul(turn(rot), grow(k))));
        const fixed = s.bind === null || (s.bind.x === undefined && s.bind.y === undefined && s.bind.rotate === undefined && s.bind.scale === undefined);
        const next = offset === null || !fixed || s.rotate !== 0 || s.repeat > 1 ? null : { x: offset.x + s.x * offset.k, y: offset.y + s.y * offset.k, k: offset.k * s.scale };
        this.walk(inner, mm, null, frame, kids, depth + 1, next);
        return;
      }
      default:
    }
  }
}

/* -- Prüfen -------------------------------------------------------------------------------------------------------- */

const overlap = (a: AxesRect, b: AxesRect): { w: number; h: number } => ({
  w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x),
  h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
});

/** Zwei Texte liegen übereinander: in der Breite mehr als 0,1, in der Höhe mehr als 0,2 der kleineren Schrift. */
function textsMeet(a: LayoutBox, b: LayoutBox): boolean {
  const o = overlap(a, b);
  const s = Math.min(a.size ?? a.h, b.size ?? b.h);
  return o.w > Math.max(1, 0.1 * s) && o.h > 0.2 * s;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Was von einer Box in einem Rechteck liegt (`null`: nichts). */
function cutTo(b: AxesRect, r: AxesRect): AxesRect | null {
  const x0 = Math.max(b.x, r.x), y0 = Math.max(b.y, r.y), x1 = Math.min(b.x + b.w, r.x + r.w), y1 = Math.min(b.y + b.h, r.y + r.h);
  return x1 < x0 || y1 < y0 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function caseProblems(boxes: readonly LayoutBox[], frames: Walker['frames'], vb: AxesRect, at: string): LayoutProblem[] {
  const out: LayoutProblem[] = [];
  const own = boxes.filter((b) => b.kind === 'text').slice(0, 200);
  const ticks = boxes.filter((b) => b.kind === 'tick');
  const titles = boxes.filter((b) => b.kind === 'axisTitle');
  const said = (code: ProblemCode, a: LayoutBox, b: LayoutBox | string | undefined, message: string) =>
    out.push({ code, a: a.name, ...(b === undefined ? {} : { b: typeof b === 'string' ? b : b.name }), at, message, paths: [a.path, ...(b === undefined ? [] : [typeof b === 'string' ? b : b.path])] });
  for (let i = 0; i < own.length; i += 1) {
    for (let j = i + 1; j < own.length; j += 1) {
      if (textsMeet(own[i], own[j])) said('text.overlap', own[i], own[j], t('pageMotion.layout.textOverlap', { a: own[i].name, b: own[j].name, at }));
    }
    for (const tick of ticks) if (textsMeet(own[i], tick)) said('text.overlap', own[i], tick, t('pageMotion.layout.textOverlap', { a: own[i].name, b: tick.name, at }));
    for (const title of titles) if (textsMeet(own[i], title)) said('text.axisTitle', own[i], title, t('pageMotion.layout.textAxisTitle', { a: own[i].name, b: title.name, at }));
  }
  /* Über den Rand der Zeichnung (was das SVG zeigt): eine Folie schneidet es ab. */
  const tol = 0.5;
  for (const b of boxes) {
    if (b.kind === 'drawing') continue;
    /* In einem Rahmen mit clip zählt nur, was von ihm zu sehen bleibt. */
    const fr = b.frame === undefined || b.kind === 'frame' || b.kind === 'tick' || b.kind === 'axisTitle' ? undefined : frames[b.frame];
    const seen = fr === undefined || !fr.clip ? b : cutTo(b, fr.rect);
    if (seen === null) continue;
    const by = Math.max(vb.x - seen.x, vb.y - seen.y, seen.x + seen.w - (vb.x + vb.w), seen.y + seen.h - (vb.y + vb.h));
    if (by > tol) said('element.outsideDrawing', b, undefined, t('pageMotion.layout.outsideDrawing', { a: b.name, by: round1(by), at }));
  }
  /* Über die Fläche ihres Rahmens: ohne clip über die Achsen gezeichnet, mit clip ein abgeschnittener Text. */
  for (const b of boxes) {
    if (b.frame === undefined || b.kind === 'frame' || b.kind === 'tick' || b.kind === 'axisTitle') continue;
    const f = frames[b.frame];
    /* Ohne clip zählt es nur bei einem Rahmen mit Achsen (es läge über ihren Zahlen) — ohne Achsen ist ein Rahmen nur ein Massstab. */
    if (f === undefined || (f.clip ? b.kind !== 'text' : !f.axes)) continue;
    const r = f.rect;
    const by = Math.max(r.x - b.x, r.y - b.y, b.x + b.w - (r.x + r.w), b.y + b.h - (r.y + r.h));
    if (by > Math.max(tol, 0.01 * Math.min(r.w, r.h))) {
      said('element.outsideFrame', b, f.path, t(f.clip ? 'pageMotion.layout.cutByFrame' : 'pageMotion.layout.outsideFrame', { a: b.name, frame: f.path, by: round1(by), at }));
    }
  }
  return out;
}

/* -- Die Bedienung ------------------------------------------------------------------------------------------------- */

/** Wie `rangeOf` in LivePanel.tsx: die Grenzen eines Schiebers (offene Grenzen ein Stück um den Wert). */
function rangeOf(spec: VarSpec | undefined): { min: number; max: number } {
  const value = spec?.value ?? 0;
  const min = spec?.min ?? Math.min(0, value - Math.max(1, Math.abs(value)));
  const max = spec?.max ?? Math.max(min + 1, value + Math.max(1, Math.abs(value)));
  return { min, max };
}

/**
 * Die Bedienung unter dem Bild (motion.css .lv-controls: eine Reihe, die umbricht, 0,5rem zwischen den Zeilen, 1rem
 * dazwischen; .lv-panel: 0,5rem bis zur Meldung) — Höhen aus den CSS-Massen: ein Name 14 px × 1,55 Zeile, ein Feld
 * `--wk-control-h` (2,25rem, mit dem Finger 2,75rem — tokens.css), ein Schieber mindestens 11rem breit (`flex: 1 1 11rem`).
 */
function panelLayout(program: Program, width: number, coarse: boolean, says: readonly string[]): { boxes: ControlBox[]; rows: number; height: number } {
  const H = coarse ? 44 : 36;
  const NAME = Math.round(14 * 1.55);
  const tw = (s: string, w = 400) => textWidth(s, 14, w);
  const items: { kind: ControlBox['kind']; label: string; w: number; h: number; grow: boolean }[] = [];
  const live = program;
  if (live.predict !== null && live.world === null) items.push({ kind: 'predict', label: live.predict.check, w: Math.max(128, tw(live.predict.check, 600) + 34), h: H, grow: false });
  if (live.redraws() && live.world === null) items.push({ kind: 'task', label: live.task?.again ?? '', w: tw(live.task?.again ?? '', 600) + 34, h: H, grow: false });
  for (const c of live.controls) {
    const spec = 'var' in c ? live.varOf(c.var) : undefined;
    const label = c.label || spec?.label || ('var' in c ? c.var : '');
    switch (c.type) {
      case 'slider': items.push({ kind: c.type, label, w: Math.min(width, 11 * REM), h: NAME + H, grow: true }); break;
      case 'number': items.push({ kind: c.type, label, w: Math.max(tw(label), 6.5 * REM + 4 + tw(c.unit || spec?.unit || '')), h: NAME + 4 + H, grow: false }); break;
      case 'toggle': items.push({ kind: c.type, label, w: 18 + 8 + tw(label), h: H, grow: false }); break;
      case 'choice': items.push({ kind: c.type, label, w: Math.max(tw(label), c.options.reduce((s, o) => s + 24 + 1 + tw(o.label), 2)), h: NAME + 4 + H, grow: false }); break;
      case 'button': items.push({ kind: c.type, label, w: tw(label, 600) + 34, h: H, grow: false }); break;
      case 'readout': items.push({ kind: c.type, label, w: Math.max(6 * REM, tw(label)), h: NAME + Math.round(18 * 1.55), grow: false }); break;
    }
  }
  const boxes: ControlBox[] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  let rows = 0;
  let row: ControlBox[] = [];
  const close = () => {
    /* Was wächst (ein Schieber), nimmt den Rest der Zeile. */
    const free = width - (row.length === 0 ? 0 : row[row.length - 1].x + row[row.length - 1].w);
    const growers = row.filter((_b, k) => items[boxes.length - row.length + k]?.grow === true);
    if (growers.length > 0 && free > 0) {
      let shift = 0;
      row = row.map((b, k) => {
        const g = items[boxes.length - row.length + k]?.grow === true ? free / growers.length : 0;
        const out = { ...b, x: b.x + shift, w: b.w + g };
        shift += g;
        return out;
      });
      boxes.splice(boxes.length - row.length, row.length, ...row);
    }
    y += rowH + 8;
    rows += row.length > 0 ? 1 : 0;
    x = 0; rowH = 0; row = [];
  };
  for (const it of items) {
    const w = Math.min(width, it.w);
    if (row.length > 0 && x + 16 + w > width) close();
    const bx = row.length === 0 ? 0 : x + 16;
    const box: ControlBox = { kind: it.kind, label: it.label, x: bx, y, w, h: it.h };
    boxes.push(box);
    row.push(box);
    x = bx + w;
    rowH = Math.max(rowH, it.h);
  }
  if (row.length > 0) close();
  let height = boxes.length === 0 ? 0 : y - 8;
  /* Die Meldung (eine Regel, ein Ereignis, das Vermuten): 0,5rem Innenrand, 14 px × 1,55 je Zeile. */
  const longest = says.reduce((a, s) => (s.length > a.length ? s : a), '');
  if (longest !== '') {
    const lines = Math.max(1, Math.ceil(tw(longest) / Math.max(40, width - 24 - 3)));
    const h = 16 + lines * NAME;
    boxes.push({ kind: 'say', label: longest, x: 0, y: height === 0 ? 0 : height + 8, w: width, h });
    height = (height === 0 ? 0 : height + 8) + h;
  }
  return { boxes, rows, height };
}

/* -- Der Bericht --------------------------------------------------------------------------------------------------- */

export interface LayoutOptions {
  readonly devices?: readonly Device[];
  /** Werte, die statt der Anfangswerte gelten (Name → Zahl; auch `time`). */
  readonly vars?: Readonly<Record<string, number>>;
  /** So viele Wörter Text hat die Folie neben dem Bild (`null`: unbekannt). */
  readonly slideWords?: number | null;
  /** Höchstens so viele Boxen je Wertesatz (die übrigen nur gezählt). */
  readonly maxBoxes?: number;
  /**
   * 2026-12-06 — RASCH (die Vorschau des Imports, über viele Zeichnungen): ohne die Simulation bis zur Mitte und zum Ende laufen zu lassen
   * (das kostet je Zeichnung bis zu 4 000 Schritte); Start, die Enden der Regler und `time` bleiben. `check_drawing` prüft alles.
   */
  readonly quick?: boolean;
  /** 2026-12-10 — where the drawing stands: a slide (default), the picture above a question (`card`), the picture of an option (`option`). */
  readonly place?: 'slide' | 'card' | 'option';
  /** 2026-12-18 — a scene task's solution (`sceneTask.solved`: `{connect:[{kind,a,b}], remove:[ids]}`; also read from the drawing's own `solved`): its network is checked. */
  readonly solved?: unknown;
}

/** Ein fester Same (dieselben Zufallswerte bei jeder Prüfung). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const valuesText = (values: Readonly<Record<string, number>>): string =>
  Object.entries(values).map(([k, v]) => `${k} = ${Math.round(v * 1000) / 1000}`).join(', ');

/**
 * 2026-12-10 — HÖCHSTENS SO VIELE WERTESÄTZE je Zeichnung (`cases`): Start, je Knopf mit `set` einer (höchstens `MAX_PRESS`),
 * die Simulation (3: kurz nach dem Start, Mitte, Ende — eine Schleife 2: t = 1 s, 3 s), die Uhr (2: time = 1 s, 3 s); was
 * bleibt, füllen Minimum und Maximum der Regler (höchstens 12 Regler) — was nicht mehr passt, nennt eine Notiz.
 */
export const MAX_CASES = 24;
export const MAX_PRESS = 6;

/** Wann eine Simulation gelegt wird: kurz nach dem Start, Mitte, Ende — oder nach so vielen Sekunden (eine Schleife). */
type SimAt = 'start' | 'half' | 'end' | number;
/** Was die Simulation startet: ein Knopf (seine Nummer in `controls`) oder ein Schalter auf einen Wert. */
interface Starter {
  readonly label: string;
  readonly button?: number;
  readonly toggle?: { readonly name: string; readonly value: number };
}

/** 2026-12-10 — ein eigener Name, der ein eingebauter ist (`reservedNameHits`), als Problem `name.builtin`. */
function builtinProblem(hit: ReservedHit, world: boolean, program: Program): LayoutProblem {
  const taken = (n: string) => program.varOf(n) !== undefined || Object.prototype.hasOwnProperty.call(program.env, n);
  let suggest = `${hit.name}1`;
  for (let k = 1; k < 50 && taken(suggest); k += 1) suggest = `${hit.name}${k + 1}`;
  const what = hit.group === 'builtin' || hit.group === 'thing' ? t(`pageMotion.layout.builtinWhat.${hit.name}`) : t(`pageMotion.layout.builtinWhat.${hit.group}`);
  const key = hit.group === 'builtin' ? 'nameBuiltin' : hit.group === 'thing' ? (world ? 'nameThingWorld' : 'nameThing') : 'nameWorldWord';
  return { code: 'name.builtin', a: hit.name, at: hit.where, paths: [hit.where], message: t(`pageMotion.layout.${key}`, { name: hit.name, where: hit.where, what, suggest }) };
}

/** Die Zeichnung aus einem Objekt oder einem JSON-Text — `null`: keine (oder keine mit Teilen). */
export function drawingFromValue(value: unknown): Drawing | null {
  let v = value;
  if (typeof v === 'string') { try { v = JSON.parse(v) as unknown; } catch { return null; } }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const d = drawingOf(v);
  return d.elements.length === 0 ? null : d;
}

/**
 * DIE LAGE EINES RYSUNEK für Geräte und Werte. `value`: das JSON der Zeichnung (Objekt oder Text). Geräte: Vorgabe alle drei.
 */
export function layoutDrawing(value: unknown, options: LayoutOptions = {}): DrawingLayoutReport {
  const drawing = drawingFromValue(value);
  if (drawing === null) {
    return { ok: false, size: [0, 0], viewBox: [0, 0, 0, 0], devices: [], cases: [], problems: [], notes: [], error: t('pageMotion.layout.noDrawing') };
  }
  const devices = (options.devices ?? DEVICE_NAMES).filter((d) => d in DEVICES);
  const overrides = options.vars ?? {};
  const maxBoxes = options.maxBoxes ?? 400;
  const notes: string[] = [];

  /* Ein Programm je Wertesatz: die Anfangswerte, darauf die gegebenen, darauf der geprüfte Wert. */
  const fresh = (set: Readonly<Record<string, number>>): Program => {
    const p = new Program(drawing.live, { random: seeded(7) });
    for (const [k, v] of Object.entries({ ...overrides, ...set })) {
      if (k === 'time') { p.env.time = v; continue; }
      p.set(k, v);
    }
    p.settle();
    return p;
  };
  const base = fresh({});
  for (const k of Object.keys(overrides)) if (k !== 'time' && base.varOf(k) === undefined) notes.push(t('pageMotion.layout.unknownVar', { name: k }));
  const probe = new Walker(drawing, base);
  probe.prepare();
  for (const p of base.problems.slice(0, 8)) notes.push(`${p.where}: ${p.error}`);

  /* 2026-12-10 — eigene Namen, die eingebaute sind: die App lässt sie still fallen (`nameOf`). */
  const raw = typeof value === 'string' ? (() => { try { return JSON.parse(value) as unknown; } catch { return null; } })() : value;
  const sceneStatic = sceneStaticProblems(raw);
  const sceneHelpers: SceneHelpers = {
    minTextPx: MIN_TEXT_PX,
    meet: (a, b) => { const o = overlap(a, b); const s = Math.min(a.size, b.size); return o.w > Math.max(1, 0.1 * s) && o.h > 0.2 * s; }
  };
  const builtinProblems = reservedNameHits(raw).map((hit) => builtinProblem(hit, drawing.live?.world !== null && drawing.live?.world !== undefined, base));

  /* Die Wertesätze. */
  type CaseSet = { label: string; values: Record<string, number>; run?: SimAt; press?: number };
  const sets: CaseSet[] = [{ label: 'start', values: {} }];
  const ranged = new Map<string, number[]>();
  for (const c of base.controls) {
    if (!('var' in c) || overrides[c.var] !== undefined) continue;
    const spec = base.varOf(c.var);
    if (spec === undefined) continue;
    if (c.type === 'slider' || c.type === 'number') { const r = rangeOf(spec); ranged.set(c.var, [r.min, r.max]); }
    else if (c.type === 'toggle') ranged.set(c.var, [0, 1]);
    else if (c.type === 'choice' && c.options.length > 0) ranged.set(c.var, [Math.min(...c.options.map((o) => o.value)), Math.max(...c.options.map((o) => o.value))]);
  }
  for (const v of base.vars) if (!ranged.has(v.name) && overrides[v.name] === undefined && v.min !== null && v.max !== null && v.random === null) ranged.set(v.name, [v.min, v.max]);
  const rangedSets: CaseSet[] = [];
  for (const [name, [lo, hi]] of [...ranged].slice(0, 12)) {
    const now = base.value(name);
    if (lo !== now) rangedSets.push({ label: `${name} = ${Math.round(lo * 1000) / 1000}`, values: { [name]: lo } }); // i18n-ignore
    if (hi !== now && hi !== lo) rangedSets.push({ label: `${name} = ${Math.round(hi * 1000) / 1000}`, values: { [name]: hi } }); // i18n-ignore
  }

  /*
   * 2026-12-10 — WIE EINE PERSON DIE SIMULATION STARTET: der Knopf „run"/„toggle"; ohne ihn — steht sie gleich nach dem Start
   * wieder (ein `until`, das auf einen Wert wartet) — der erste Knopf mit `set` oder Schalter, mit dem sie läuft. Ein Bild zum
   * Vermuten wird losgelassen („Sprawdź"). Eine Schleife hat kein Ende: sie wird bei t = 1 s und 3 s gelegt.
   */
  const starterOf = (s: Starter | null): string => (s === null ? '' : s.label);
  const startRun = (p: Program, s: Starter | null): void => {
    if (s?.button !== undefined) {
      const c = p.controls[s.button];
      p.press(p.controlSets[s.button] ?? [], c.type === 'button' ? c.do : null, null);
    }
    if (s?.toggle !== undefined) p.set(s.toggle.name, s.toggle.value);
    if (p.held) p.release();
    if (p.status !== 'running') p.act('run');
  };
  /* Wie lange die Simulation läuft (bis zu ihrem Ende, höchstens eine Minute). */
  const runFor = (p: Program, seconds: number, s: Starter | null): void => {
    startRun(p, s);
    for (let k = 0; k < 4000 && p.status === 'running' && toNum(p.env.t) < seconds; k += 1) p.advance(1 / 30, false);
    p.settle();
  };
  const simSets: CaseSet[] = [];
  let starter: Starter | null = null;
  let simEnd = 0;
  if (base.sim !== null && options.quick !== true) {
    const controls = base.controls;
    const runButton = controls.findIndex((c) => c.type === 'button' && (c.do === 'run' || c.do === 'toggle'));
    if (runButton >= 0) starter = { label: controls[runButton].label, button: runButton };
    if (base.sim.loop) {
      simSets.push({ label: 'sim-1s', values: {}, run: 1 }, { label: 'sim-3s', values: {}, run: 3 });
    } else {
      const endWith = (s: Starter | null): number => { const p = fresh({}); runFor(p, 60, s); return toNum(p.env.t); };
      simEnd = endWith(starter);
      /* Steht sie nach einem, zwei Schritten wieder: wer startet sie? */
      if (simEnd <= 2 * base.sim.dt + 1e-9) {
        const tries: Starter[] = [];
        controls.forEach((c, i) => { if (c.type === 'button' && Object.keys(c.set).length > 0) tries.push({ label: c.label, button: i }); });
        controls.forEach((c) => {
          if (c.type !== 'toggle' || overrides[c.var] !== undefined) return;
          const flip = base.value(c.var) === 0 ? 1 : 0;
          tries.push({ label: `${c.label || c.var} = ${flip}`, toggle: { name: c.var, value: flip } }); // i18n-ignore
        });
        for (const s of tries.slice(0, 8)) {
          const end = endWith(s);
          if (end > simEnd + 1e-9 && end > 2 * base.sim.dt + 1e-9) { starter = s; simEnd = end; break; }
        }
      }
      simSets.push({ label: 'sim-start', values: {}, run: 'start' }, { label: 'sim-half', values: {}, run: 'half' }, { label: 'sim-end', values: {}, run: 'end' });
    }
  }
  /* Jeder Knopf, der Werte setzt, einmal gedrückt (der Startknopf steckt in den Sätzen der Simulation). */
  const pressSets: CaseSet[] = [];
  base.controls.forEach((c, i) => {
    if (c.type !== 'button' || Object.keys(c.set).length === 0 || starter?.button === i || pressSets.length >= MAX_PRESS) return;
    pressSets.push({ label: `press: ${c.label}`, values: {}, press: i }); // i18n-ignore
  });
  const timeSets: CaseSet[] = base.usesTime && overrides.time === undefined
    ? [{ label: 'time = 1', values: { time: 1 } }, { label: 'time = 3', values: { time: 3 } }] : []; // i18n-ignore
  /* Höchstens MAX_CASES: die Enden der Regler füllen auf, was Start, Knöpfe, Simulation und Uhr übrig lassen. */
  const room = Math.max(0, MAX_CASES - 1 - pressSets.length - simSets.length - timeSets.length);
  if (rangedSets.length > room) notes.push(t('pageMotion.layout.casesCut', { n: rangedSets.length - room, max: MAX_CASES }));
  sets.push(...rangedSets.slice(0, room), ...pressSets, ...simSets, ...timeSets);

  let viewBox: [number, number, number, number] = [0, 0, drawing.w, drawing.h];
  const cases: LayoutCase[] = [];
  const all = new Map<string, LayoutProblem>();
  for (const pr of builtinProblems) all.set(`${pr.code}|${(pr.paths ?? []).join('|')}|${pr.a}`, pr);
  const solved = readSolved(options.solved ?? (typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).solved : undefined));
  if (solved !== null) for (const pr of sceneSolutionProblems(raw, solved, () => seeded(7))) all.set(`${pr.code}|${(pr.paths ?? []).join('|')}|solution`, pr);
  for (const pr of sceneStatic) all.set(`${pr.code}|${(pr.paths ?? []).join('|')}|${pr.a}`, pr);
  let caseBoxesForSize: LayoutBox[] = [];
  for (const set of sets) {
    const p = fresh(set.values);
    if (set.run !== undefined) {
      const seconds = set.run === 'end' ? Math.max(simEnd, 0.001) : set.run === 'half' ? simEnd / 2
        : set.run === 'start' ? Math.max(Math.min(1, simEnd / 10), 0.001) : set.run;
      runFor(p, seconds, starter);
    }
    let pressed: Record<string, number> = {};
    if (set.press !== undefined) {
      const c = p.controls[set.press];
      p.press(p.controlSets[set.press] ?? [], c.type === 'button' ? c.do : null, null);
      pressed = Object.fromEntries(p.vars.filter((v) => p.value(v.name) !== base.value(v.name)).map((v) => [v.name, p.value(v.name)]));
    }
    const w = new Walker(drawing, p);
    w.run();
    if (set.label === 'start') {
      viewBox = [w.reach.x0, w.reach.y0, w.reach.x1 - w.reach.x0, w.reach.y1 - w.reach.y0];
      if (w.skippedWorld) notes.push(t('pageMotion.layout.worldSkipped'));
    }
    const vb = { x: viewBox[0], y: viewBox[1], w: viewBox[2], h: viewBox[3] };
    const boxes: LayoutBox[] = [{ kind: 'drawing', name: t('pageMotion.layout.drawingName'), path: '', ...vb }, ...w.boxes];
    const values: Record<string, number> = set.run !== undefined ? { t: Math.round(toNum(p.env.t) * 1000) / 1000 }
      : set.press !== undefined ? pressed : { ...set.values };
    const at = set.label === 'start' && Object.keys(overrides).length === 0 ? t('pageMotion.layout.atStart')
      : set.press !== undefined ? t('pageMotion.layout.atPress', { control: p.controls[set.press].label })
      : set.run !== undefined && starter !== null ? t('pageMotion.layout.atRun', { control: starterOf(starter), values: valuesText({ ...overrides, ...values }) })
      : t('pageMotion.layout.atValues', { values: valuesText({ ...overrides, ...values }) || set.label });
    const problems: LayoutProblem[] = caseProblems(boxes, w.frames, vb, at);
    /* 2026-12-18 — a scene: network, layout and the texts in every step (only drawings with a scene get anything here). */
    if (p.world?.scene != null) {
      problems.push(...sceneRunProblems(drawing, p, at, sceneHelpers, { steps: set.label === 'start' || options.quick !== true, seed: () => seeded(7), first: set.label === 'start' }));
    }
    for (const pr of problems) { const key = `${pr.code}|${(pr.paths ?? [pr.a, pr.b ?? '']).join('|')}${pr.code === 'scene.text.cut' || pr.code === 'scene.text.overlap' ? `|${pr.at}` : ''}`; if (!all.has(key)) all.set(key, pr); }
    if (set.label === 'start') caseBoxesForSize = boxes;
    cases.push({ label: set.label, values, boxes: boxes.slice(0, maxBoxes), boxesTotal: boxes.length, problems });
  }

  /* Je Gerät: wie gross, die Bedienung, ob alles auf einen Bildschirm passt, kleine Texte. */
  const says = [
    ...(drawing.live?.rules ?? []).map((r) => r.say), ...(drawing.live?.sim?.events ?? []).map((e) => e.say),
    ...(drawing.live?.predict === null || drawing.live?.predict === undefined ? [] : [drawing.live.predict.say])
  ].filter((s) => s !== '');
  const out: DeviceLayout[] = [];
  for (const device of devices) {
    const spec = DEVICES[device];
    /* 2026-12-10 — on a question card (`place`): its own place, not the slide's (cardSlot). */
    const place = options.place ?? 'slide';
    const slot = place === 'slide' ? slideSlot(device) : cardSlot(device, place);
    const width = drawing.max === null ? slot.width : Math.min(slot.width, drawing.max * REM);
    /* Die Bedienung: unter dem Bild (so breit wie es) — auf einem Telefon quer daneben (die zweite Spalte). An einer Möglichkeit: keine (still). */
    const panelWidth = slot.panelBeside ? slot.inner - 0.75 * REM - slot.width : width;
    const panel = place === 'option' ? { height: 0, boxes: [], rows: 0 } : panelLayout(base, panelWidth, spec.coarse, says);
    const under = !slot.panelBeside && panel.height > 0 ? 12 + panel.height : 0;
    /* So gross, wie die Breite erlaubt — und höchstens so hoch, wie der Bildschirm über der Leiste „Dalej" lässt (useStageFit). */
    const natural = width / (viewBox[2] || 1);
    const stage = place === 'slide' ? stageMax(device, under) : cardStageMax(device, place);
    const unitPx = Math.min(natural, stage.max / (viewBox[3] || 1));
    const drawingPx: [number, number] = [Math.round(viewBox[2] * unitPx), Math.round(viewBox[3] * unitPx)];
    const needed = Math.round(viewBox[3] * natural + under);
    const free = Math.round(stage.max + under);
    const problems: LayoutProblem[] = [];
    const count = base.controls.length;
    /* Zu viel Bedienung: das Bild wird unter zwei Drittel seiner Grösse gedrückt (oder an die Untergrenze von 140 px). */
    if (place === 'card' && device === 'phone' && count > 0 && drawingPx[1] + under > spec.height * CARD_SHARE) {
      problems.push({ code: 'controls.phone', a: '', at: t('pageMotion.layout.atStart'), device, message: t('pageMotion.layout.tooManyControlsCard', { count, panel: Math.round(panel.height), drawing: drawingPx[1], pct: Math.round(((drawingPx[1] + under) / spec.height) * 100), max: Math.round(CARD_SHARE * 100) }) });
    }
    if (place === 'slide' && device === 'phone' && count > 0 && (unitPx < natural * (2 / 3) || stage.floor)) {
      problems.push({ code: 'controls.phone', a: '', at: t('pageMotion.layout.atStart'), device, message: t('pageMotion.layout.tooManyControls', { count, panel: Math.round(panel.height), free: stage.max, pct: Math.round((unitPx / natural) * 100), drawing: drawingPx[1] }) });
    }
    let smallest: number | null = null;
    const smallSeen = new Set<string>();
    for (const b of caseBoxesForSize) {
      if (b.size === undefined || (b.kind !== 'text' && b.kind !== 'tick' && b.kind !== 'axisTitle')) continue;
      const px = b.size * unitPx;
      smallest = smallest === null ? px : Math.min(smallest, px);
      if (px < MIN_TEXT_PX && device !== 'desktop' && !smallSeen.has(b.name) && smallSeen.size < 12) {
        smallSeen.add(b.name);
        problems.push({ code: 'text.small', a: b.name, at: t('pageMotion.layout.atStart'), device, message: t('pageMotion.layout.smallText', { a: b.name, px: round1(px), device: t(`pageMotion.layout.device.${device === 'phone-landscape' ? 'phoneLandscape' : device}`), min: MIN_TEXT_PX, size: Math.ceil(MIN_TEXT_PX / unitPx) }) });
      }
    }
    if (count > 0 && options.slideWords !== undefined && options.slideWords !== null && options.slideWords > LONG_SLIDE_WORDS && device === 'phone') {
      problems.push({ code: 'slide.longText', a: '', at: t('pageMotion.layout.atStart'), device, message: t('pageMotion.layout.longText', { words: options.slideWords, max: LONG_SLIDE_WORDS }) });
    }
    for (const pr of problems) { const key = `${pr.code}|${pr.a}|${device}`; if (!all.has(key)) all.set(key, pr); }
    out.push({
      device, viewport: [spec.width, spec.height], slide: slot.beside ? 'beside' : 'stacked', panel: slot.panelBeside ? 'beside' : 'under',
      columnPx: Math.round(width), drawingPx, unitPx: Math.round(unitPx * 1000) / 1000, shrunk: Math.round((unitPx / natural) * 100) / 100,
      controls: panel.boxes.map((b) => ({ ...b, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })),
      controlRows: panel.rows, panelPx: Math.round(panel.height), screen: { free, needed, fits: needed <= free },
      smallestTextPx: smallest === null ? null : round1(smallest), problems
    });
  }
  const problems = [...all.values()];
  return { ok: problems.length === 0, size: [drawing.w, drawing.h], viewBox: viewBox.map(round1) as unknown as [number, number, number, number], devices: out, cases, problems, notes };
}

/** Die Probleme, die eine Warnung des Imports werden (ohne kleine Texte — die zeigt `check_drawing`). */
export function layoutWarnings(report: DrawingLayoutReport, options: { readonly slide: boolean }): string[] {
  /* Was die ganze Folie betrifft (zu viel Bedienung, langer Text) zuerst — es geht sonst unter den Einzelheiten unter;
     davor noch ein eingebauter Name (2026-12-10): die App lässt die Definition fallen, das Bild rechnet dann falsch. */
  const slideWide = (p: LayoutProblem) => (p.code === 'controls.phone' || p.code === 'slide.longText' ? 0 : 1);
  const rank = (p: LayoutProblem) => (p.code === 'name.builtin' ? -1 : slideWide(p));
  return report.problems
    .filter((p) => p.code !== 'text.small' && p.code !== 'scene.text.small' && (options.slide || slideWide(p) === 1))
    .sort((a, b) => rank(a) - rank(b))
    .map((p) => p.message);
}
