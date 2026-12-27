/**
 * 2026-12-27 (owner: "on some devices there are huge problems to load and to navigate through the map … telemetry, data that is
 * informing what is going wrong or how long the different types are loaded") — WHAT THE MAP COSTS ON THIS DEVICE (0164).
 * <code>
 *   load     the map stands: each phase, what was fetched, the build, the 3D programs, the first frame (4 s after the gate opened)
 *   move     the map was moved: frames, drawing, tasks that blocked the page, slow taps (after 20 s of it, and when the page is left)
 *   error    the 3D map gave up, a phase failed, the map's program did not arrive, or nothing stood after 45 s
 *   left     the page was left (or hidden) while the map still loaded, after more than 3 s
 *   crash    the page died without a word while the map loaded or stood (the browser ended it): told by the next page of this tab
 * </code>
 * Anonymous: numbers and technical words only. No account, no name, no base, no answer, no address of the page. `visit` is a random
 * number of this page load, kept in memory only. Sent without cookies; a failure of any kind is silent, the map never waits for it.
 * Not in development and not under automation (`localStorage['wm-telemetry'] = 'on'` for a check).
 */

import { API } from '../../core/session';
import type { M3Ready, M3Stats } from './map3d/m3Types';
import { gpuName } from './wmGraphics';
import { phaseMs, sessionOf, type LoadFacts, type LoadSession } from './worldLoad';

export type ReportKind = 'load' | 'move' | 'error' | 'left' | 'crash';
type Fields = Record<string, number | string | boolean | null | undefined>;

const SETTLE_MS = 4000;
const STUCK_MS = 45_000;
const LEFT_MS = 3000;
/** A load under this has no problem worth naming. */
const FAST_LOAD_MS = 3000;
/** This much moving makes a report of its own before the page is left. */
const MOVED_MS = 20_000;
const MAX_REPORTS = 12;
const MAX_SAMPLES = 3000;
const MARK = 'wm-telemetry-open';

/* -- Pure (read by scripts/app-wm-telemetry-check.mjs) ------------------------------------------------------------------------ */

/** Average, middle, 95 %, worst of some times. */
export function spread(ms: readonly number[]): { readonly n: number; readonly avg: number; readonly p50: number; readonly p95: number; readonly max: number } | null {
  if (ms.length === 0) return null;
  const s = [...ms].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
  return { n: s.length, avg: s.reduce((a, b) => a + b, 0) / s.length, p50: at(0.5), p95: at(0.95), max: s[s.length - 1]! };
}

/** The time during which at least one of the spans ran (they run beside each other: a sum would count twice). */
export function covered(spans: readonly (readonly [number, number])[]): number {
  let end = -Infinity, sum = 0;
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (b <= end) continue;
    sum += b - Math.max(a, end);
    end = b;
  }
  return sum;
}

/** What made the load long: the longest phase, or the start of the app before it. */
export function loadProblem(f: { readonly totalMs: number; readonly sinceOpenMs?: number | null; readonly phases: Readonly<Record<string, number | null>> }): string {
  const before = f.sinceOpenMs === undefined || f.sinceOpenMs === null ? 0 : f.sinceOpenMs - f.totalMs;
  if (f.totalMs < FAST_LOAD_MS && before < 5000) return 'none';
  let id = 'app', most = before;
  for (const [k, ms] of Object.entries(f.phases)) if (ms !== null && ms > most) { id = k; most = ms; }
  return `slow-${id}`;
}

/** What made moving hard. */
export function moveProblem(f: { readonly frameP95?: number; readonly slowShare?: number; readonly drawP95?: number; readonly longMax?: number; readonly tapMax?: number }): string {
  if ((f.frameP95 ?? 0) > 100 || (f.slowShare ?? 0) > 0.3) return 'slow-frames';
  if ((f.drawP95 ?? 0) > 50) return 'slow-drawing';
  if ((f.longMax ?? 0) > 500) return 'blocked';
  if ((f.tapMax ?? 0) > 500) return 'slow-taps';
  return 'none';
}

/** The system and the browser as families, never the whole text of the browser. */
export function familyOf(ua: string, touch: boolean): { readonly os: string; readonly browser: string } {
  const v = (re: RegExp) => re.exec(ua)?.[1] ?? '';
  const os = /Android/.test(ua) ? `Android ${v(/Android (\d+)/)}` : /iPhone|iPad|iPod/.test(ua) ? `iOS ${v(/OS (\d+)/)}` : /Macintosh/.test(ua) ? (touch ? 'iPadOS' : 'macOS')
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  const browser = /EdgA?\//.test(ua) ? `Edge ${v(/EdgA?\/(\d+)/)}` : /SamsungBrowser\//.test(ua) ? `Samsung ${v(/SamsungBrowser\/(\d+)/)}` : /OPR\//.test(ua) ? `Opera ${v(/OPR\/(\d+)/)}`
    : /(Firefox|FxiOS)\//.test(ua) ? `Firefox ${v(/(?:Firefox|FxiOS)\/(\d+)/)}` : /(Chrome|CriOS)\//.test(ua) ? `Chrome ${v(/(?:Chrome|CriOS)\/(\d+)/)}`
    : /Safari\//.test(ua) ? `Safari ${v(/Version\/(\d+)/)}` : 'other';
  return { os: os.trim(), browser: browser.trim() };
}

/* -- The device --------------------------------------------------------------------------------------------------------------- */

const wanted = ((): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  try { if (window.localStorage.getItem('wm-telemetry') === 'on') return true; } catch { /* no storage */ }
  /* A relative address of the service is a development server or a local preview; a page from a file is a check. */
  return !import.meta.env.DEV && !API.startsWith('/') && window.location.protocol !== 'file:' && navigator.webdriver !== true;
})();

const visit = ((): string => {
  if (!wanted) return '';
  const b = crypto.getRandomValues(new Uint8Array(16));
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
})();

function device(): Fields {
  const n = navigator as Navigator & {
    readonly deviceMemory?: number;
    readonly connection?: { readonly effectiveType?: string; readonly downlink?: number; readonly saveData?: boolean };
  };
  const touch = n.maxTouchPoints > 0;
  const heap = (performance as Performance & { readonly memory?: { readonly usedJSHeapSize: number } }).memory?.usedJSHeapSize;
  return {
    /* the file this code runs from names the build */
    build: /([^/]+)\.js/.exec(import.meta.url)?.[1] ?? 'dev',
    app: (window as { readonly Capacitor?: { readonly isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true,
    ...familyOf(n.userAgent, touch), gpu: gpuName(), memoryGb: n.deviceMemory, cores: n.hardwareConcurrency, touch,
    screenW: window.innerWidth, screenH: window.innerHeight, dpr: window.devicePixelRatio,
    net: n.connection?.effectiveType, downMbit: n.connection?.downlink, saveData: n.connection?.saveData, offline: !n.onLine,
    heapMb: heap === undefined ? undefined : heap / 1048576
  };
}

/* -- Sending ------------------------------------------------------------------------------------------------------------------ */

let sent = 0;
function send(kind: ReportKind, problem: string, fields: Fields): void {
  if (!wanted || sent >= MAX_REPORTS) return;
  sent += 1;
  try {
    const all: Fields = { visit, kind, problem, ...device(), ...fields };
    const body: Record<string, number | string | boolean> = {};
    for (const [k, v] of Object.entries(all)) {
      if (v === undefined || v === null || v === '') continue;
      if (typeof v === 'number') { if (Number.isFinite(v)) body[k] = Math.round(v * 100) / 100; } else body[k] = typeof v === 'string' ? v.slice(0, 120) : v;
    }
    /* Text, not JSON, by its type: no question to the server beforehand, so it still leaves while the page goes. */
    void fetch(`${API}/telemetry/map`, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', keepalive: true }).catch(() => undefined);
  } catch { /* never the map's trouble */ }
}

/* -- The mark of a page that is alive with a map: still there on the next page = the page before died ------------------------- */

function mark(stage: string | null): void {
  if (!wanted) return;
  try {
    if (stage === null) window.sessionStorage.removeItem(MARK);
    else window.sessionStorage.setItem(MARK, stage);
  } catch { /* no storage */ }
}
let looked = false;
function lookForCrash(): void {
  if (looked) return;
  looked = true;
  try {
    const had = window.sessionStorage.getItem(MARK);
    if (had !== null) send('crash', `crash-${had === 'stands' ? 'map' : 'load'}`, { phase: had });
  } catch { /* no storage */ }
}

/* -- The load ----------------------------------------------------------------------------------------------------------------- */

interface Running {
  readonly id: string; readonly session: LoadSession;
  /** the page was hidden meanwhile: its times say nothing about the device */
  hidden: boolean;
  over: boolean; leftSent: boolean; readonly stuck: number;
}
let run: Running | null = null;
let firstLoad = true;
let waiting: { readonly timer: number; readonly go: () => void } | null = null;
let ready: M3Ready | null = null;
let asked: (() => { readonly mode: string; readonly choice: string; readonly notice: string; readonly stats: M3Stats | null }) | null = null;
let picture: Fields = {};

const phaseNow = (s: LoadSession): string => (['world', 'map', 'progress', 'draw'].filter((p) => s.times[p] !== undefined && s.times[p]?.to === null).join('+') || 'start');
const phaseFields = (s: LoadSession): Fields => ({ worldMs: phaseMs(s, 'world'), mapMs: phaseMs(s, 'map'), progressMs: phaseMs(s, 'progress'), drawMs: phaseMs(s, 'draw') });

/** What came over the network since `from` (ms of this page), by its sort; only counts and times, never an address. */
function fetched(from: number): Fields {
  const sorts: Record<'code' | 'api' | 'image', { spans: [number, number][]; kb: number; max: number }> = {
    code: { spans: [], kb: 0, max: 0 }, api: { spans: [], kb: 0, max: 0 }, image: { spans: [], kb: 0, max: 0 }
  };
  const api = new URL(API, window.location.href).href;
  for (const e of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
    if (e.startTime < from) continue;
    const path = e.name.split(/[?#]/)[0]!;
    const sort = e.name.startsWith(api) ? 'api' : /\.(m?js|css|wasm)$/.test(path) ? 'code' : /\.(png|jpe?g|webp|avif|svg|ktx2|glb)$/.test(path) ? 'image' : null;
    if (sort === null) continue;
    const s = sorts[sort];
    s.spans.push([e.startTime, e.startTime + e.duration]);
    s.kb += e.transferSize / 1024;
    s.max = Math.max(s.max, e.duration);
  }
  const out: Fields = {};
  for (const [k, s] of Object.entries(sorts)) {
    if (s.spans.length === 0) continue;
    out[`${k}N`] = s.spans.length; out[`${k}Ms`] = covered(s.spans); out[`${k}MaxMs`] = s.max;
    if (s.kb > 0) out[`${k}Kb`] = s.kb;
  }
  return out;
}

function pictureNow(): Fields {
  const a = asked?.() ?? null;
  if (a === null) return picture;
  const s = a.stats;
  picture = {
    mode: a.mode, choice: a.choice, notice: a.notice, tier: s === null ? null : String(s.tier), tierWhy: s?.tierWhy, compileMs: ready?.compileMs, firstFrameMs: ready?.firstFrameMs,
    triangles: s?.triangles, calls: s?.calls, samples: s?.samples, canvasW: s?.backingW, canvasH: s?.backingH, msMoving: s?.msMoving, msSharp: s?.msSharp
  };
  return picture;
}

/** A loading layer of the world screen is there (every level of it calls this; one session is one load). */
export function loadBegun(id: string): (() => void) | undefined {
  if (!wanted) return undefined;
  watch();
  lookForCrash();
  const session = sessionOf(id);
  if (run === null || run.session !== session) {
    if (run !== null) window.clearTimeout(run.stuck);
    const mine: Running = {
      id, session, hidden: document.hidden, over: false, leftSent: false,
      stuck: window.setTimeout(() => { if (!mine.over && !mine.hidden) send('error', 'stuck', { why: 'stuck', phase: phaseNow(session), totalMs: Date.now() - session.startedAt, ...phaseFields(session), ...fetched(startOf(session)) }); }, STUCK_MS)
    };
    run = mine;
    ready = null;
    mark('loads');
  }
  const mine = run;
  return () => {
    /* Away inside the app: another level takes over within a moment, otherwise the load was left. */
    window.setTimeout(() => { if (run === mine && !mine.over && mine.session.mounted === 0) leave('away'); }, 2000);
  };
}

const startOf = (s: LoadSession): number => (firstLoad ? 0 : s.startedAt - performance.timeOrigin);

function leave(why: string): void {
  if (run === null || run.over) return;
  const s = run.session;
  const totalMs = Date.now() - s.startedAt;
  if (!run.leftSent && totalMs > LEFT_MS) {
    run.leftSent = true;
    send('left', `left-${phaseNow(s).split('+')[0]!}`, { why, phase: phaseNow(s), totalMs, ...phaseFields(s), ...fetched(startOf(s)) });
  }
  if (why === 'away') { run.over = true; window.clearTimeout(run.stuck); mark(null); }
}

/** The gate opened: everything stands. The report follows a moment later, with what the 3D map needed. */
export function loadDone(session: LoadSession, facts: LoadFacts, buildMs: number | null): void {
  if (!wanted || run === null || run.session !== session || run.over) return;
  run.over = true;
  window.clearTimeout(run.stuck);
  mark('stands');
  const totalMs = Date.now() - session.startedAt;
  const sinceOpenMs = firstLoad ? performance.now() : null;
  const phases = phaseFields(session);
  const map = typeof facts.map === 'object' ? facts.map : null;
  const net = fetched(startOf(session));
  const hidden = run.hidden;
  const long = taken();
  firstLoad = false;
  const go = () => {
    waiting = null;
    send('load', hidden ? 'none' : loadProblem({ totalMs, sinceOpenMs, phases: { world: phases.worldMs as number | null, map: phases.mapMs as number | null, progress: phases.progressMs as number | null, draw: phases.drawMs as number | null } }), {
      totalMs, sinceOpenMs, ...phases, buildMs, entries: facts.store.entries, cards: typeof facts.cards === 'number' ? facts.cards : null, towers: map?.towers, regions: map?.regions,
      ...net, ...long, ...pictureNow(), ...(hidden ? { why: 'hidden' } : {})
    });
  };
  waiting = { timer: window.setTimeout(go, SETTLE_MS), go };
}

/* -- Moving ------------------------------------------------------------------------------------------------------------------- */

let frames: number[] = [];
let draws: number[] = [];
let long = { n: 0, ms: 0, max: 0 };
let taps = { n: 0, max: 0 };
let movedMs = 0;

function taken(): Fields {
  const out: Fields = long.n === 0 ? {} : { longN: long.n, longMs: long.ms, longMax: long.max };
  long = { n: 0, ms: 0, max: 0 };
  return out;
}

const push = (into: number[], ms: number): void => { if (into.length < MAX_SAMPLES) into.push(ms); };
/** The time between two frames while the 3D map moves. */
export function mapFrame(ms: number): void {
  if (!wanted) return;
  push(frames, ms);
  movedMs += Math.min(ms, 1000);
  if (movedMs >= MOVED_MS) window.setTimeout(moved, 0);
}
/** What one picture of the simple map cost to draw. */
export function mapDraw(ms: number): void {
  if (!wanted) return;
  push(draws, ms);
  movedMs += 16;
  if (movedMs >= MOVED_MS) window.setTimeout(moved, 0);
}

function moved(): void {
  /* A slow device draws few pictures in a long time: the time counts too, otherwise the worst ones would never be told. */
  if (run === null || !run.over || (frames.length + draws.length < 30 && movedMs < 1000)) return;
  const f = spread(frames), d = spread(draws);
  const slow = frames.length === 0 ? undefined : frames.filter((x) => x > 50).length / frames.length;
  const fields = {
    frames: f?.n, frameAvg: f?.avg, frameP50: f?.p50, frameP95: f?.p95, frameMax: f?.max, slowShare: slow, draws: d?.n, drawAvg: d?.avg, drawP95: d?.p95, drawMax: d?.max,
    longN: long.n, longMs: long.ms, longMax: long.max, tapN: taps.n, tapMax: taps.max, seconds: movedMs / 1000
  };
  frames = []; draws = []; movedMs = 0; taps = { n: 0, max: 0 }; long = { n: 0, ms: 0, max: 0 };
  send('move', moveProblem({ frameP95: fields.frameP95, slowShare: slow, drawP95: fields.drawP95, longMax: fields.longMax, tapMax: fields.tapMax }), { ...fields, ...pictureNow() });
}

/* -- What the stage tells ------------------------------------------------------------------------------------------------------ */

/** The stage answers which picture it draws, as long as it is there. */
export function mapDraws(tell: NonNullable<typeof asked>): () => void {
  asked = tell;
  return () => {
    if (asked !== tell) return;
    if (waiting !== null) { window.clearTimeout(waiting.timer); waiting.go(); }
    moved();
    asked = null;
    if (run?.over !== false) mark(null);
  };
}
export function mapReady(r: M3Ready): void { ready = r; }

const told = new Set<string>();
/** Something gave up (each reason once per page). `detail`: a technical text of the graphics program only. */
export function mapFailed(why: string, detail?: string): void {
  if (!wanted || told.has(why)) return;
  told.add(why);
  send('error', why, { why, detail: detail ?? null, ...(run === null ? {} : { phase: run.over ? 'stands' : phaseNow(run.session), totalMs: Date.now() - run.session.startedAt }), ...pictureNow() });
}

/* -- The page ------------------------------------------------------------------------------------------------------------------ */

let watching = false;
function watch(): void {
  if (watching) return;
  watching = true;
  const observe = (type: string, more: object, on: (e: PerformanceEntry) => void) => {
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) on(e); }).observe({ type, buffered: true, ...more } as PerformanceObserverInit); } catch { /* this browser does not measure it */ }
  };
  observe('longtask', {}, (e) => { long = { n: long.n + 1, ms: long.ms + e.duration, max: Math.max(long.max, e.duration) }; });
  observe('event', { durationThreshold: 200 }, (e) => { if (/^(click|pointerup|keydown)$/.test(e.name)) taps = { n: taps.n + 1, max: Math.max(taps.max, e.duration) }; });
  const away = (why: string) => {
    if (waiting !== null) { window.clearTimeout(waiting.timer); waiting.go(); }
    leave(why);
    moved();
    mark(null);
  };
  window.addEventListener('pagehide', () => away('closed'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (run !== null) run.hidden = true; away('hidden'); } else if (run !== null && (!run.over || asked !== null)) mark(run.over ? 'stands' : 'loads');
  });
}
