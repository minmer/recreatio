/**
 * 2026-12-25 — WHAT THIS BROWSER CAN DO FOR THE STUDIO (documentation/CANTORIUM.md "Desktop first"): AudioWorklet, SharedArrayBuffer
 * (only with `crossOriginIsolated` — the app is not isolated, so recording normally passes blocks by MessagePort), OPFS and its
 * sync handles (only in workers: the writer reports them, `workerCaps`), IndexedDB, WebGPU, WebCodecs, the choice of the output
 * device (`AudioContext.setSinkId`, else an audio element's `setSinkId`, `selectAudioOutput` in Firefox), WebAssembly threads,
 * persistent storage — and whether this is a phone (play, comment and rough takes only). `detectCaps` reads a global object
 * (the browser's, or a stand-in in the checks); `capGaps` names what is missing as i18n keys. Pure.
 */

export type BrowserFamily = 'chromium' | 'firefox' | 'safari' | 'other';

/** What the studio can use here: everything, a desktop without some speed-ups, or a phone. */
export type StudioMode = 'studio' | 'reduced' | 'rough';

export interface Caps {
  readonly browser: BrowserFamily;
  readonly phone: boolean;
  /** Inside the Android app (Capacitor). */
  readonly app: boolean;
  readonly secure: boolean;
  readonly getUserMedia: boolean;
  readonly worklet: boolean;
  readonly isolated: boolean;
  /** SharedArrayBuffer usable (needs `isolated`): the ring path of the recorder. */
  readonly sab: boolean;
  readonly opfs: boolean;
  readonly opfsWritable: boolean;
  /** Sync access handles — known only from a worker (`workerCaps`); null until then. */
  readonly opfsSync: boolean | null;
  readonly idb: boolean;
  readonly webgpu: boolean;
  readonly webcodecs: boolean;
  readonly wasm: boolean;
  readonly wasmThreads: boolean;
  /** `AudioContext.setSinkId` (the whole context to a chosen output). */
  readonly contextSink: boolean;
  /** An audio element's `setSinkId` (the fallback route to a chosen output). */
  readonly elementSink: boolean;
  /** `navigator.mediaDevices.selectAudioOutput` (Firefox: outputs are listed only after it). */
  readonly selectOutput: boolean;
  readonly storageEstimate: boolean;
  readonly persist: boolean;
  readonly offlineContext: boolean;
}

/** The globals `detectCaps` reads (the browser's `globalThis`; a plain object in the checks). */
export type CapsEnv = Readonly<Record<string, unknown>>;

const has = (o: unknown, key: string): boolean => o !== null && o !== undefined && (typeof o === 'object' || typeof o === 'function') && key in (o as object);
const proto = (ctor: unknown): unknown => (typeof ctor === 'function' ? (ctor as { prototype?: unknown }).prototype : undefined);

function familyOf(ua: string): BrowserFamily {
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/(Chrome|Chromium|CriOS|Edg)\//.test(ua)) return 'chromium';
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'safari';
  return 'other';
}

export function detectCaps(env: CapsEnv = globalThis as unknown as CapsEnv): Caps {
  const nav = env.navigator as Record<string, unknown> | undefined;
  const ua = typeof nav?.userAgent === 'string' ? nav.userAgent : '';
  const uaData = nav?.userAgentData as { mobile?: boolean } | undefined;
  const media = nav?.mediaDevices as Record<string, unknown> | undefined;
  const storage = nav?.storage as Record<string, unknown> | undefined;
  const isolated = env.crossOriginIsolated === true;
  const capacitor = env.Capacitor as { isNativePlatform?: () => boolean } | undefined;
  const app = typeof capacitor?.isNativePlatform === 'function' ? capacitor.isNativePlatform() === true : false;
  const touch = typeof nav?.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;
  /* iPadOS Safari calls itself a Macintosh; only the touch points tell (a Mac has none). */
  const phone = app || uaData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  const wasm = typeof env.WebAssembly === 'object' && env.WebAssembly !== null;
  const fileHandle = proto(env.FileSystemFileHandle);
  return {
    browser: familyOf(ua),
    phone,
    app,
    secure: env.isSecureContext === true,
    getUserMedia: has(media, 'getUserMedia'),
    worklet: typeof env.AudioWorkletNode === 'function',
    isolated,
    sab: isolated && typeof env.SharedArrayBuffer === 'function',
    opfs: has(storage, 'getDirectory'),
    opfsWritable: has(fileHandle, 'createWritable'),
    /* On the main thread the sync handle is never exposed; a worker tells (`workerCaps`). */
    opfsSync: has(fileHandle, 'createSyncAccessHandle') ? true : null,
    idb: has(env, 'indexedDB') && env.indexedDB !== undefined && env.indexedDB !== null,
    webgpu: has(nav, 'gpu') && nav?.gpu !== undefined,
    webcodecs: typeof env.AudioEncoder === 'function' && typeof env.AudioDecoder === 'function',
    wasm,
    wasmThreads: wasm && isolated && typeof env.SharedArrayBuffer === 'function',
    contextSink: has(proto(env.AudioContext), 'setSinkId'),
    elementSink: has(proto(env.HTMLMediaElement), 'setSinkId'),
    selectOutput: has(media, 'selectAudioOutput'),
    storageEstimate: has(storage, 'estimate'),
    persist: has(storage, 'persist'),
    offlineContext: typeof env.OfflineAudioContext === 'function'
  };
}

/** What a worker reports about itself (the writer answers `{ type: 'caps' }` with this). */
export interface WorkerCaps {
  readonly opfsSync: boolean;
  readonly opfs: boolean;
  readonly idb: boolean;
}

export const withWorkerCaps = (caps: Caps, w: WorkerCaps): Caps => ({ ...caps, opfsSync: w.opfsSync, opfs: caps.opfs || w.opfs, idb: caps.idb || w.idb });

export type GapLevel = 'block' | 'warn' | 'info';

export interface CapGap {
  readonly id: string;
  readonly level: GapLevel;
  /** i18n key under `cantoriumEngine.caps`. */
  readonly key: string;
}

/** What is missing here and what it means, worst first. */
export function capGaps(caps: Caps): CapGap[] {
  const gaps: CapGap[] = [];
  const add = (id: string, level: GapLevel): void => { gaps.push({ id, level, key: `cantoriumEngine.caps.${id}` }); };
  if (!caps.secure) add('insecure', 'block');
  if (!caps.getUserMedia) add('noMicrophone', 'block');
  if (!caps.worklet) add('noWorklet', 'block');
  if (!caps.opfs && !caps.idb) add('noStorage', 'block');
  if (caps.phone) add('phone', 'warn');
  if (!caps.opfs && caps.idb) add('noOpfs', 'warn');
  if (caps.opfs && caps.opfsSync === false) add('noOpfsSync', 'info');
  if (!caps.contextSink && !caps.elementSink) add('noOutputChoice', 'warn');
  else if (!caps.contextSink) add('outputByElement', 'info');
  if (!caps.webgpu) add('noWebgpu', 'info');
  if (!caps.webcodecs) add('noWebcodecs', 'info');
  if (!caps.sab) add('noSab', 'info');
  if (!caps.persist) add('noPersist', 'info');
  const order: Readonly<Record<GapLevel, number>> = { block: 0, warn: 1, info: 2 };
  return gaps.sort((a, b) => order[a.level] - order[b.level]);
}

/** Desktop with everything that matters (worklet, OPFS, output choice) → studio; desktop with less → reduced; phone → rough takes. */
export function studioMode(caps: Caps): StudioMode {
  if (caps.phone) return 'rough';
  if (!caps.worklet || !caps.getUserMedia) return 'rough';
  return caps.opfs && caps.contextSink ? 'studio' : 'reduced';
}

/** How the capture worklet hands its frames to the writer. */
export const capturePath = (caps: Pick<Caps, 'sab'>): 'sab' | 'port' => (caps.sab ? 'sab' : 'port');
