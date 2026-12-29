/**
 * 2026-12-25 — THE FIRST DOWNLOAD OF A MODEL ON THIS DEVICE (documentation/CANTORIUM.md "Models and licences"), on the page side.
 * Before the models' worker builds a session (`ortClient.ts` `prepareModel`), every file the model needs — its own and the runtime
 * build the worker will load — is made local here: from the cache, else the app's origin, else the person's account (`loader.ts`
 * load order; the account copies are read only on a page, where the keys are). Loading stays lazy: a part asks for a model only when
 * it needs it.
 *
 * - The size is said before a first download, and a download above `ASK_ABOVE` (about 20 MB, the runtime included) waits for a
 *   yes: the part that wanted the model goes on without it (its fallback), and an OFFER stays for the banner (`ModelOffers.tsx`)
 *   and the models panel. A yes is kept per device (`recreatio.cantorium.models.fetch`), so a copy the browser threw away comes
 *   back on its own, with its size shown; "not now" is kept too, and the panel still offers the download.
 * - Running downloads are listed with their progress for the same banner.
 * - On a phone only what phones use is offered (`settings.ts` `offeredHere`), and the runtime there is the WASM build.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { detectCaps } from '../engine/caps';
import { isCached, loadFileFrom, ModelLoadError, onServer, type AccountReader, type Progress, type Source, type Wanted } from './loader';
import { MODELS, modelById, runtimeFiles, type ModelEntry, type ModelId, type OrtBuild } from './registry';
import { isAllowed, offeredHere, readSettings, subscribeSettings } from './settings';

/** Ask before a first download larger than this (bytes, the runtime included). */
export const ASK_ABOVE = 20_000_000;

/* -- What the device is ---------------------------------------------------------------------------------------------------------- */

let phoneNow: boolean | null = null;
/** Is this a phone (`engine/caps.ts`)? */
export const isPhone = (): boolean => (phoneNow ??= detectCaps().phone);

/** The checks say what device this is (`null`: ask the browser again). */
export function deviceIs(phone: boolean | null): void {
  phoneNow = phone;
  buildNow = null;
}

let buildNow: Promise<OrtBuild> | null = null;
let watching = false;

/**
 * The runtime build the models' worker loads here: WebGPU when the settings allow it and the browser gives an adapter (never on a
 * phone), else WASM. The worker is told the same build (`ortProtocol.ts`), so the files made local are the ones it reads.
 */
export function runtimeBuild(): Promise<OrtBuild> {
  if (!watching) { watching = true; subscribeSettings(() => { buildNow = null; }); }
  buildNow ??= (async (): Promise<OrtBuild> => {
    if (readSettings().backend === 'wasm' || isPhone()) return 'wasm';
    const gpu = (globalThis.navigator as (Navigator & { readonly gpu?: { requestAdapter(): Promise<unknown> } }) | undefined)?.gpu;
    if (gpu === undefined) return 'wasm';
    try { return (await gpu.requestAdapter()) !== null ? 'webgpu' : 'wasm'; } catch { return 'wasm'; }
  })();
  return buildNow;
}

/* -- The account (registered by `studioModels.ts`) ------------------------------------------------------------------------------ */

let account: () => AccountReader | null = () => null;

/** Where the account's copies are read; `null` without an account. Changing it forgets what was looked up. */
export function setAccountSource(source: () => AccountReader | null): void {
  account = source;
  reach.clear();
}

/* -- A yes or a "not now", per device --------------------------------------------------------------------------------------------- */

const CONSENT = 'recreatio.cantorium.models.fetch';

interface Consent { readonly ok: readonly ModelId[]; readonly later: readonly ModelId[] }

function readConsent(): Consent {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(CONSENT) ?? 'null') as Partial<Record<keyof Consent, unknown>> | null;
    const ids = new Set<string>(MODELS.map((m) => m.id));
    const list = (x: unknown): ModelId[] => (Array.isArray(x) ? x.filter((y): y is ModelId => typeof y === 'string' && ids.has(y)) : []);
    return { ok: list(v?.ok), later: list(v?.later) };
  } catch {
    return { ok: [], later: [] };
  }
}

function writeConsent(c: Consent): void {
  try { globalThis.localStorage?.setItem(CONSENT, JSON.stringify(c)); } catch { /* private mode: for this page */ }
}

/** Yes: this model may load here without asking again (also after the browser lost its copy). */
export function allowFetch(id: ModelId): void {
  const c = readConsent();
  writeConsent({ ok: [...new Set([...c.ok, id])], later: c.later.filter((x) => x !== id) });
  offers.delete(id);
  tell();
}

/** Not now: no offer for it any more on this device (the panel still has its download). */
export function laterFetch(id: ModelId): void {
  const c = readConsent();
  writeConsent({ ok: c.ok.filter((x) => x !== id), later: [...new Set([...c.later, id])] });
  offers.delete(id);
  tell();
}

/* -- Offers and running downloads, for the banner ---------------------------------------------------------------------------------- */

export interface Offer {
  readonly model: ModelId;
  /** Bytes to download (the runtime included). */
  readonly bytes: number;
  /** Where most of it comes from. */
  readonly from: 'origin' | 'account';
}

export interface Running {
  /** A model, or ONNX Runtime. */
  readonly model: ModelId | 'runtime';
  readonly file: string;
  readonly loaded: number;
  readonly total: number;
}

const offers = new Map<ModelId, Offer>();
const running = new Map<string, Running>();
const listeners = new Set<() => void>();
let snapshot: { readonly offers: readonly Offer[]; readonly running: readonly Running[] } = { offers: [], running: [] };

function tell(): void {
  snapshot = { offers: [...offers.values()], running: [...running.values()] };
  for (const fn of listeners) fn();
}

/** Offers and downloads now (a stable object between changes). */
export const fetchingNow = (): typeof snapshot => snapshot;

export function subscribeFetching(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/* -- Where the files would come from ---------------------------------------------------------------------------------------------- */

const REACH_MS = 5 * 60_000;
const reach = new Map<string, { readonly at: number; readonly where: Promise<'origin' | 'account' | null> }>();

/** Where a file not in the cache would come from (the origin first), looked up at most every five minutes. */
function whereFrom(file: Wanted): Promise<'origin' | 'account' | null> {
  const known = reach.get(file.sha256);
  if (known !== undefined && Date.now() - known.at < REACH_MS) return known.where;
  const where = (async (): Promise<'origin' | 'account' | null> => {
    if (await onServer(file)) return 'origin';
    const reader = account();
    if (reader === null) return null;
    return (await reader.find(file).catch(() => null)) !== null ? 'account' : null;
  })();
  reach.set(file.sha256, { at: Date.now(), where });
  return where;
}

/** Forget the looked-up places (after an upload or removal in the account). */
export function forgetPlaces(): void { reach.clear(); }

export interface Plan {
  readonly model: ModelId;
  readonly build: OrtBuild;
  /** Files not in the cache. */
  readonly missing: readonly Wanted[];
  /** Their bytes. */
  readonly bytes: number;
  /** Every missing file can be fetched (origin or account). */
  readonly reachable: boolean;
  /** The model's own files are here or reachable, but the runtime build is not. */
  readonly runtimeLacking: boolean;
  readonly from: 'origin' | 'account';
}

/** What a first use of model `id` with runtime `build` still needs here, and from where. */
export async function planFor(id: ModelId, build: OrtBuild): Promise<Plan> {
  const m = modelById(id);
  const runtime = runtimeFiles(build);
  const missing: Wanted[] = [];
  let modelOk = true, runtimeOk = true, account = 0, origin = 0;
  for (const [file, isRuntime] of [...runtime.map((f) => [f, true] as const), ...m.files.map((f) => [f, false] as const)]) {
    if (await isCached(file)) continue;
    missing.push(file);
    const where = await whereFrom(file);
    if (where === null) { if (isRuntime) runtimeOk = false; else modelOk = false; } else if (where === 'account') account += file.bytes; else origin += file.bytes;
  }
  return {
    model: id, build, missing, bytes: missing.reduce((s, f) => s + f.bytes, 0),
    reachable: modelOk && runtimeOk, runtimeLacking: modelOk && !runtimeOk, from: account > origin ? 'account' : 'origin'
  };
}

/* -- Making it local ------------------------------------------------------------------------------------------------------------- */

const inflight = new Map<string, Promise<Source>>();

/** One file made local (one download per file at a time, whoever asks). */
function fetchOne(model: ModelId | 'runtime', file: Wanted, onProgress?: (p: Progress) => void): Promise<Source> {
  const known = inflight.get(file.sha256);
  if (known !== undefined) return known;
  const key = file.sha256;
  const job = (async (): Promise<Source> => {
    running.set(key, { model, file: file.name, loaded: 0, total: file.bytes });
    tell();
    let last = 0;
    try {
      const got = await loadFileFrom(file, (p) => {
        onProgress?.(p);
        const now = Date.now();
        if (now - last < 150 && p.loaded < p.total) return;
        last = now;
        running.set(key, { model, file: file.name, loaded: p.loaded, total: p.total });
        tell();
      }, account());
      return got.from;
    } finally {
      running.delete(key);
      tell();
    }
  })();
  inflight.set(key, job);
  void job.catch(() => undefined).finally(() => inflight.delete(key));
  return job;
}

/**
 * Every file model `id` needs with runtime `build`, made local. Above `ASK_ABOVE` without a yes on this device (or `asked` — the
 * person pressed the download themselves) it throws `askFirst` and leaves an offer. Throws `notInstalled` when a file is nowhere,
 * `runtimeMissing` when only the runtime build is (its `file` is the build), `notOnPhone` / `ncOff` / `unavailable` when the model
 * may not run here.
 */
export async function ensureLocal(id: ModelId, build: OrtBuild, onProgress?: (p: Progress) => void, asked = false): Promise<void> {
  const m = modelById(id);
  refuseHere(m);
  const plan = await planFor(id, build);
  if (plan.missing.length === 0) return;
  if (!plan.reachable) throw new ModelLoadError(plan.runtimeLacking ? 'runtimeMissing' : 'notInstalled', plan.runtimeLacking ? build : id);
  if (!asked && plan.bytes > ASK_ABOVE && !readConsent().ok.includes(id)) {
    if (!readConsent().later.includes(id) && !offers.has(id)) { offers.set(id, { model: id, bytes: plan.bytes, from: plan.from }); tell(); }
    throw new ModelLoadError('askFirst', id);
  }
  if (asked) allowFetch(id);
  for (const file of plan.missing) await fetchOne(id, file, onProgress);
  if (offers.delete(id)) tell();
}

/** The runtime build made local alone (the panel's "load onto this device" of ONNX Runtime); throws like `ensureLocal`. */
export async function ensureRuntime(build: OrtBuild, onProgress?: (p: Progress) => void): Promise<void> {
  for (const file of runtimeFiles(build)) {
    if (await isCached(file)) continue;
    if ((await whereFrom(file)) === null) throw new ModelLoadError('runtimeMissing', build);
    await fetchOne('runtime', file, onProgress);
  }
}

/** Throws when the model may not run on this device at all. */
function refuseHere(m: ModelEntry): void {
  const s = readSettings();
  if (!m.available) throw new ModelLoadError('unavailable', m.id);
  if (m.nonCommercial && !s.allowNonCommercial) throw new ModelLoadError('ncOff', m.id);
  if (!offeredHere(m, isPhone())) throw new ModelLoadError('notOnPhone', m.id);
}

/**
 * May model `id` run here now without asking: allowed, offered on this device, and its files (and the runtime's) local, or
 * reachable within `ASK_ABOVE` or with a yes. A model that is reachable but needs a yes is not usable yet, and — when `offer` (the
 * caller really wants this one) — leaves an offer for the banner.
 */
export async function usableNow(id: ModelId, offer = true): Promise<boolean> {
  const m = modelById(id);
  if (!isAllowed(m, readSettings()) || !offeredHere(m, isPhone())) return false;
  const plan = await planFor(id, await runtimeBuild());
  if (plan.missing.length === 0) return true;
  if (!plan.reachable) return false;
  const c = readConsent();
  if (plan.bytes <= ASK_ABOVE || c.ok.includes(id)) return true;
  if (offer && !c.later.includes(id) && !offers.has(id)) { offers.set(id, { model: id, bytes: plan.bytes, from: plan.from }); tell(); }
  return false;
}

/** The models of `ids` usable now (see `usableNow`; no offers — the caller offers the one it would pick). */
export async function usableSet(ids: readonly ModelId[]): Promise<Set<ModelId>> {
  const out = new Set<ModelId>();
  for (const id of ids) if (await usableNow(id, false).catch(() => false)) out.add(id);
  return out;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  offers.clear(); reach.clear(); tell();
});
