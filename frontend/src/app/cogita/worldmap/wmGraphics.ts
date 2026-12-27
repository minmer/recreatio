/**
 * 2026-12-18 — GRAPHICS OF THE WORLD MAP, per device: "full" (the WebGL renderer) or "simple" (Canvas 2D). The choice
 * („pełna / uproszczona / automatycznie", in the map menu) and the answer to the power-saving question stay in this
 * browser's localStorage only; nothing is sent anywhere.
 *
 * Automatic: no WebGL → simple; power saving on (low battery, data saver, reduced motion, the phone's saver) → the remembered
 * answer, or ask once (simple while asking). The question comes again only when the situation went off and then on again
 * (`noteSituation`). Pattern: `ui/motion.ts`.
 * 2026-12-18 (r7, Part E) — SLOW FRAMES are no question: when the 3D map's frames stay slow in automatic mode it falls back to the
 * simple map at once (a notice says why) and STAYS simple until the next load or a choice in the menu (`slowFallback`, memory only).
 * The 3D map reports only frames of a running animation or gesture — never the compile time or its first verified frame.
 * Figures (knights, defenders, helpers): a switch in the menu, kept in memory only (`figuresWanted`).
 */

import { useEffect, useSyncExternalStore } from 'react';
import { forgetTried } from './map3d/m3Pace';

export type GraphicsChoice = 'auto' | 'full' | 'simple';
export type GraphicsMode = 'full' | 'simple';
/** Why the full graphics are not running: no WebGL2, a blocklisted/software GPU, the context lost twice, a shader rejected, a draw
 *  that threw, a first frame read back blank, the lazy part failed to load, the canvas left the page, slow frames (auto only). */
export type GlFailure = 'nowebgl' | 'lost' | 'blocked' | 'compile' | 'draw' | 'blank' | 'load' | 'detached' | 'slow';
export interface PowerSignals { readonly battery: boolean; readonly saveData: boolean; readonly reducedMotion: boolean; readonly nativeSaver: boolean; readonly slowFrames: boolean }

const CHOICE_KEY = 'cg-wm-graphics';
const POWER_KEY = 'cg-wm-power';

/* -- The choice ------------------------------------------------------------------------------------------------------------------ */

const choiceListeners = new Set<() => void>();
const subscribeChoice = (f: () => void): (() => void) => { choiceListeners.add(f); return () => { choiceListeners.delete(f); }; };

export function graphicsChoice(): GraphicsChoice {
  try {
    const v = localStorage.getItem(CHOICE_KEY);
    if (v === 'full' || v === 'simple') return v;
  } catch { /* no storage */ }
  return 'auto';
}

export function setGraphicsChoice(c: GraphicsChoice): void {
  /* A choice in the menu ends a fallback for slow frames (and the streaks behind it). */
  slowSticky = false; slowSince = null; fastSince = null; lastFrame = null;
  if (signals.slowFrames) setSignal('slowFrames', false);
  /* … and what the device failed at before: the full map is tried as on a new device. */
  if (c !== 'simple') forgetTried();
  try { if (c === 'auto') localStorage.removeItem(CHOICE_KEY); else localStorage.setItem(CHOICE_KEY, c); } catch { /* no storage */ }
  for (const f of [...choiceListeners]) f();
}

export function useGraphicsChoice(): GraphicsChoice {
  return useSyncExternalStore(subscribeChoice, graphicsChoice, () => 'auto' as GraphicsChoice);
}

/* -- The decision ---------------------------------------------------------------------------------------------------------------- */

/** Power saving (asks the question in auto). Slow frames are not part of it: they fall back at once (`slowFallback`). */
export function powerSaving(s: PowerSignals): boolean {
  return s.battery || s.saveData || s.reducedMotion || s.nativeSaver;
}

/** Pure decision. choice 'full' or 'simple' wins (but 'full' without WebGL → simple). 'auto': no WebGL → simple; power saving on → the remembered answer, or ask (mode simple while asking); otherwise full. */
export function decideGraphics(o: { readonly choice: GraphicsChoice; readonly glOk: boolean; readonly saving: boolean; readonly answer: GraphicsMode | null }): { readonly mode: GraphicsMode; readonly ask: boolean } {
  if (o.choice === 'simple') return { mode: 'simple', ask: false };
  if (!o.glOk) return { mode: 'simple', ask: false };
  if (o.choice === 'full') return { mode: 'full', ask: false };
  if (!o.saving) return { mode: 'full', ask: false };
  if (o.answer !== null) return { mode: o.answer, ask: false };
  return { mode: 'simple', ask: true };
}

/* -- The power question: answer + armed ------------------------------------------------------------------------------------------- */

interface PowerState { readonly answer: GraphicsMode | null; readonly armed: boolean }

const powerListeners = new Set<() => void>();
const subscribePower = (f: () => void): (() => void) => { powerListeners.add(f); return () => { powerListeners.delete(f); }; };

function readPower(): PowerState {
  try {
    const raw = localStorage.getItem(POWER_KEY);
    if (raw !== null) {
      const v = JSON.parse(raw) as { answer?: unknown; armed?: unknown } | null;
      const answer = v?.answer === 'full' || v?.answer === 'simple' ? v.answer : null;
      return { answer, armed: v?.armed === true };
    }
  } catch { /* no storage or broken value */ }
  return { answer: null, armed: false };
}

function writePower(s: PowerState): void {
  try { localStorage.setItem(POWER_KEY, JSON.stringify({ answer: s.answer, armed: s.armed })); } catch { /* no storage */ }
  for (const f of [...powerListeners]) f();
}

/** The answer to the power question for THIS device: localStorage 'cg-wm-power' = {"answer":"full"|"simple"|null,"armed":boolean}. */
export function savingAnswer(): GraphicsMode | null {
  return readPower().answer;
}

export function answerSaving(m: GraphicsMode): void {
  writePower({ answer: m, armed: false });
}

/** Call with the current situation: when it is OFF, arm (armed=true); when it is ON and armed and an answer exists, forget the answer (so the question comes again: it asks again only when the situation changes from off to on). */
export function noteSituation(on: boolean): void {
  const s = readPower();
  if (!on) { if (!s.armed) writePower({ answer: s.answer, armed: true }); return; }
  if (s.armed && s.answer !== null) writePower({ answer: null, armed: false });
}

/* -- Live power signals ----------------------------------------------------------------------------------------------------------- */

/** How long a power situation must hold before it counts (arms or re-asks the question). */
const SETTLE_MS = 2000;
const SLOW_MS = 40;
const FAST_MS = 30;
const HOLD_MS = 3000;
/** A pause between frames longer than this: nothing moved in between, it does not count (and a fast streak starts anew). */
const GAP_MS = 1000;

let signals: PowerSignals = { battery: false, saveData: false, reducedMotion: false, nativeSaver: false, slowFrames: false };
const signalListeners = new Set<() => void>();
let started = false;
let slowSince: number | null = null;
let fastSince: number | null = null;
let lastFrame: number | null = null;
/** Set when the frames turned slow; cleared only by a menu choice (or a new page load). */
let slowSticky = false;

function setSignal<K extends keyof PowerSignals>(k: K, v: boolean): void {
  if (signals[k] === v) return;
  if (k === 'slowFrames' && v) slowSticky = true;
  signals = { ...signals, [k]: v };
  for (const f of [...signalListeners]) f();
}

/**
 * Frame times reported by the 3D map while something moves (gestures, flights, growth; never compile time or the first frame);
 * slowFrames becomes true when frames stayed above 40 ms for 3 s (rolling), false again after 3 s under 30 ms. Its first turn to
 * true also sets the sticky fallback (`slowFallback`). 2026-12-27 (telemetry: a phone with 157 ms per picture never got the simple map) —
 * short moves add up: the pause between them is left out instead of starting anew, and one picture counts as one second at most.
 */
export function reportFrame(ms: number, now: number): void {
  if (!Number.isFinite(ms) || !Number.isFinite(now)) return;
  if (lastFrame !== null && now - lastFrame > GAP_MS) { if (slowSince !== null) slowSince += now - lastFrame - Math.min(ms, GAP_MS); fastSince = null; }
  lastFrame = now;
  if (ms > SLOW_MS) {
    fastSince = null;
    if (slowSince === null) slowSince = now;
    if (!signals.slowFrames && now - slowSince >= HOLD_MS) setSignal('slowFrames', true);
  } else if (ms < FAST_MS) {
    slowSince = null;
    if (fastSince === null) fastSince = now;
    if (signals.slowFrames && now - fastSince >= HOLD_MS) setSignal('slowFrames', false);
  } else {
    slowSince = null;
    fastSince = null;
  }
}

/** The map is drawn with fewer pixels from now on (`map3d/m3Pace.ts`): only what is still slow afterwards counts. */
export function slowAnew(): void { slowSince = null; }

interface BatteryLike extends EventTarget { readonly level: number; readonly charging: boolean }
interface ConnectionLike extends EventTarget { readonly saveData?: boolean }

function startSignals(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  // prefers-reduced-motion
  try {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) {
      setSignal('reducedMotion', mq.matches);
      mq.addEventListener?.('change', () => setSignal('reducedMotion', mq.matches));
    }
  } catch { /* older browsers */ }
  // Data saver
  try {
    const c = (navigator as Navigator & { connection?: ConnectionLike }).connection;
    if (c) {
      setSignal('saveData', c.saveData === true);
      c.addEventListener?.('change', () => setSignal('saveData', c.saveData === true));
    }
  } catch { /* no Network Information API */ }
  // Battery (Chromium only): low and not charging
  try {
    const get = (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }).getBattery;
    if (typeof get === 'function') {
      get.call(navigator).then((b) => {
        const read = () => setSignal('battery', !b.charging && b.level <= 0.2);
        read();
        b.addEventListener('levelchange', read);
        b.addEventListener('chargingchange', read);
      }).catch(() => { /* blocked */ });
    }
  } catch { /* no Battery API */ }
  // Android power saver: the app has NO Capacitor power plugin (none in package.json), so this is only a guarded probe
  // of `Capacitor.Plugins.PowerSaver.isPowerSaveMode()` — absent today, then nativeSaver simply stays false.
  const probe = () => {
    try {
      const fn = (window as Window & { Capacitor?: { Plugins?: { PowerSaver?: { isPowerSaveMode?: () => unknown } } } }).Capacitor?.Plugins?.PowerSaver?.isPowerSaveMode;
      if (typeof fn !== 'function') return;
      Promise.resolve(fn()).then((r) => {
        const on = r === true || (typeof r === 'object' && r !== null && ((r as { value?: unknown }).value === true || (r as { enabled?: unknown }).enabled === true));
        setSignal('nativeSaver', on);
      }).catch(() => { /* plugin failed */ });
    } catch { /* no Capacitor */ }
  };
  probe();
  try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') probe(); }); } catch { /* no document */ }
}

function subscribeSignals(f: () => void): () => void {
  startSignals();
  signalListeners.add(f);
  return () => { signalListeners.delete(f); };
}

const NO_SIGNALS: PowerSignals = { battery: false, saveData: false, reducedMotion: false, nativeSaver: false, slowFrames: false };

/** React: the live power signals (Battery API, data saver, reduced motion, the phone's saver if reachable, slow frames). Feature-detected, never throwing. */
export function usePowerSignals(): PowerSignals {
  /* Read the synchronous signals (reduced motion, data saver) before the first snapshot: the first picture is already right. */
  startSignals();
  return useSyncExternalStore(subscribeSignals, () => signals, () => NO_SIGNALS);
}

/** React: everything together for the map. glFailure set by the renderer (then mode is simple and `notice` names why). */
export function useGraphics(glOk: boolean, glFailure: GlFailure | null): { readonly choice: GraphicsChoice; readonly mode: GraphicsMode; readonly ask: boolean; readonly notice: GlFailure | null; readonly answer: (m: GraphicsMode) => void } {
  const choice = useGraphicsChoice();
  const sig = usePowerSignals();
  const saving = powerSaving(sig);
  const answer = useSyncExternalStore(subscribePower, savingAnswer, () => null);
  /*
    Note the situation only once it held for a moment: the first render (before the battery answers) or a short blip must not count
    as "off" — otherwise every load with power saving on would forget the answer and ask again.
  */
  useEffect(() => { const id = window.setTimeout(() => noteSituation(saving), SETTLE_MS); return () => window.clearTimeout(id); }, [saving]);
  if (glFailure !== null) return { choice, mode: 'simple', ask: false, notice: glFailure, answer: answerSaving };
  /* `sig` changes when slowFrames turns: the sticky flag is read in the same render. */
  if (choice === 'auto' && glOk && slowFallback()) return { choice, mode: 'simple', ask: false, notice: 'slow', answer: answerSaving };
  const d = decideGraphics({ choice, glOk, saving, answer });
  return { choice, mode: d.mode, ask: d.ask, notice: null, answer: answerSaving };
}

/** For checks only: the slow-frames signal as it stands (React reads it through `usePowerSignals`). */
export function slowFramesForCheck(): boolean {
  return signals.slowFrames;
}

/** For checks only: forget the frame streaks and the slow-frames signal. */
export function resetFramesForCheck(): void {
  slowSince = null; fastSince = null; lastFrame = null;
  setSignal('slowFrames', false);
  slowSticky = false;
}

/** Whether automatic mode fell back for slow frames (sticky until a menu choice or a new load). */
export function slowFallback(): boolean {
  return slowSticky;
}

/* -- Can the device draw the full map (no three.js needed to ask) ------------------------------------------------------------ */

/** Test harnesses (headless browsers render WebGL in software): accept a software context there. */
const softwareOk = (): boolean => (globalThis as { __wmGlSoftware?: boolean }).__wmGlSoftware === true;

/** The graphics chip's name as the browser tells it (2026-12-27, `wmTelemetry.ts`); read while `glSupport` has a context anyway. */
let gpu = '';
export const gpuName = (): string => gpu;
function gpuOf(gl: WebGL2RenderingContext): string {
  try {
    const plain = String(gl.getParameter(gl.RENDERER) ?? '');
    if (plain !== '' && !/^(webkit )?webgl$/i.test(plain)) return plain;
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    return more === null ? plain : String(gl.getParameter(more.UNMASKED_RENDERER_WEBGL) ?? plain);
  } catch { return ''; }
}

/** Can this device draw the full map? null: yes; otherwise why not (asked once per page load: it opens short-lived contexts). */
export function glSupport(): 'nowebgl' | 'blocked' | null {
  try {
    const c = document.createElement('canvas');
    const strict = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (strict !== null) { gpu = gpuOf(strict); strict.getExtension('WEBGL_lose_context')?.loseContext(); return null; }
    const c2 = document.createElement('canvas');
    const any = c2.getContext('webgl2');
    if (any === null) return 'nowebgl';
    gpu = gpuOf(any);
    any.getExtension('WEBGL_lose_context')?.loseContext();
    /* Only a software (or blocklisted) GPU: the simple map is smoother there. */
    return softwareOk() ? null : 'blocked';
  } catch { return 'nowebgl'; }
}
let glWhy: ReturnType<typeof glSupport> | undefined;
export const glSupportOnce = (): ReturnType<typeof glSupport> => (glWhy === undefined ? (glWhy = glSupport()) : glWhy);

/* -- Figures (B10): knights, defenders and helpers as figures — on by default, a menu switch kept in memory only ----------- */

let figuresOn = true;
const figureListeners = new Set<() => void>();
export const figuresWanted = (): boolean => figuresOn;
export function setFiguresWanted(on: boolean): void {
  if (figuresOn === on) return;
  figuresOn = on;
  for (const f of [...figureListeners]) f();
}
export function useFiguresWanted(): boolean {
  return useSyncExternalStore((f) => { figureListeners.add(f); return () => { figureListeners.delete(f); }; }, figuresWanted, () => true);
}
