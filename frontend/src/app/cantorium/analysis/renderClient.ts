/**
 * 2026-12-25 — RENDERING, AS PROMISES ON THE PAGE (documentation/CANTORIUM.md "Rendering tiers", order §0.5 "an edit plays at once
 * with a fast renderer, while the high-quality render follows in the background"). Two render workers (`render.worker.ts`): the
 * PREVIEW lane (tier A, milliseconds) and the FINAL lane (tiers B and C, seconds), so a final render never holds back a preview.
 *
 *   renderPreview(store, takeId, edits)     the instant preview: only the stretches that differ from the original come back
 *                                           (`applyPreview` lays them over a copy), with the corrected pitch curve, the time map,
 *                                           the gates; a newer preview of the same take replaces one still waiting (`null`);
 *   renderFinal(store, takeId, { edits })   THE RENDER CLIENT OF THE MIX (UI-C) and the editor's background render: the kept render
 *                                           of this edit list when the take has one (`store/renders.ts`), else rendered with the
 *                                           chosen tiers and kept (`keepRender`); an edit list that changes nothing gives the take
 *                                           itself — bypass is the original, sample for sample;
 *   tierCReady()                            whether tier C may run here: PC-NSF-HiFiGAN allowed by this device's model settings
 *                                           (non-commercial switch) and its files installed.
 *
 * Tier C runs on the page side through `models/ortClient.ts` (its own worker, reading the device's settings); the final lane asks
 * for it per segment, only when the edit list asks for tier C and `tierCReady()`. Without it those notes get tier B and the result
 * says so (`lowered`). Browser glue around the workers.
 */

import type { LibraryStore } from '../../library/libraryStore';
import { applySplits, isEmpty } from '../dsp/editList';
import { ANALYSIS_VERSION, type EditList, type Tier } from '../dsp/types';
import { usableNow } from '../models/fetching';
import { vocoderTier } from '../models/ortClient';
import { modelById } from '../models/registry';
import { isAllowed, readSettings } from '../models/settings';
import { mustGet, studioIndex } from '../store/docs';
import { keepRender, loadRender, renderKey } from '../store/renders';
import { Channel } from './channel';
import { freeTargets, openAnalysis, takeAudio, takeTargets } from './client';
import { pitchTargets } from './inputs';
import type { FinalResult, PreviewResult, RenderJob, RenderReply } from './protocol';
import { renderWorker } from './spawn';

/* -- the two lanes -------------------------------------------------------------------------------------------------------------- */

interface Lane {
  readonly channel: Channel<RenderJob, RenderReply>;
  /** Takes loaded in this lane's worker (forgotten when it ends). */
  readonly loaded: Set<string>;
  /** Takes on their way into it: asked twice, they are sent once. */
  readonly loading: Map<string, Promise<void>>;
}

function answerTierC(reply: RenderReply, worker: Worker): void {
  const c = reply.tierCall;
  if (c === undefined) return;
  void vocoderTier()(c.segment, c.sr, c.hop, c.cents, c.target, c.formantSemitones, c.a4).then(
    (audio) => worker.postMessage({ op: 'tierAnswer', call: c.call, audio }, [audio.buffer]),
    (e: unknown) => worker.postMessage({ op: 'tierAnswer', call: c.call, error: e instanceof Error ? e.message : String(e) })
  );
}

const makeLane = (idleMs: number): Lane => ({ channel: new Channel<RenderJob, RenderReply>(renderWorker, answerTierC, idleMs), loaded: new Set(), loading: new Map() });
const preview = makeLane(120_000);
const final = makeLane(30_000);

function load(lane: Lane, store: LibraryStore, takeId: string): Promise<void> {
  if (lane.loaded.has(takeId) && lane.channel.alive) return Promise.resolve();
  let p = lane.loading.get(takeId);
  if (p === undefined) { p = loadNow(lane, store, takeId).finally(() => lane.loading.delete(takeId)); lane.loading.set(takeId, p); }
  return p;
}
async function loadNow(lane: Lane, store: LibraryStore, takeId: string): Promise<void> {
  const [a, analysis] = await Promise.all([takeAudio(store, takeId), openAnalysis(store, takeId)]);
  const audio = a.audio.slice();
  await lane.channel.ask({ op: 'load', take: takeId, audio, sr: a.sr, analysis }, [audio.buffer]);
  lane.loaded.add(takeId);
  if (lane.loaded.size > 3) lane.loaded.delete(lane.loaded.values().next().value!);
}

/** The render workers load a take (its samples and analysis) again before its next job — after the take was analysed anew. */
export function reloadForRender(takeId: string): void {
  preview.loaded.delete(takeId);
  final.loaded.delete(takeId);
}

/** A job of a lane, loading the take first (again, when the worker was restarted). */
async function run(lane: Lane, store: LibraryStore, takeId: string, job: RenderJob): Promise<RenderReply> {
  await load(lane, store, takeId);
  let r = await lane.channel.ask(job);
  if (r.notLoaded === true) {
    lane.loaded.delete(takeId);
    await load(lane, store, takeId);
    r = await lane.channel.ask(job);
  }
  return r;
}

/** The score's pitch per note for the robot effect — only when the edit list holds it (`track.hard`). */
async function hardTargets(store: LibraryStore, takeId: string, edits: EditList): Promise<Readonly<Record<string, number>> | undefined> {
  if (edits.track?.hard !== true) return undefined;
  const take = mustGet(studioIndex(store).takes, takeId).doc;
  const analysis = await openAnalysis(store, takeId);
  const written = await takeTargets(store, takeId);
  const local = written.length > 0 ? written.map((t) => ({ ...t, start: t.start - take.at, end: t.end - take.at })) : await freeTargets(store, takeId);
  return pitchTargets(applySplits(analysis.align, edits).notes, local);
}

/* -- previews ------------------------------------------------------------------------------------------------------------------- */

const waitingPreview = new Map<string, { edits: EditList; fresh: boolean; resolve: (r: PreviewResult | null) => void; reject: (e: unknown) => void }>();
const busyPreview = new Set<string>();

async function previewNow(store: LibraryStore, takeId: string, edits: EditList, fresh: boolean): Promise<PreviewResult> {
  const targets = await hardTargets(store, takeId, edits);
  const job: RenderJob = { op: 'preview', take: takeId, edits, ...(targets === undefined ? {} : { targets }), ...(fresh ? { fresh } : {}) };
  const r = await run(preview, store, takeId, job);
  if (r.preview === undefined) throw new Error('cantorium: no preview');
  return r.preview;
}

function nextPreview(store: LibraryStore, takeId: string): void {
  const w = waitingPreview.get(takeId);
  if (w === undefined || busyPreview.has(takeId)) return;
  waitingPreview.delete(takeId);
  busyPreview.add(takeId);
  previewNow(store, takeId, w.edits, w.fresh).then(w.resolve, w.reject).finally(() => {
    busyPreview.delete(takeId);
    nextPreview(store, takeId);
  });
}

/**
 * THE INSTANT PREVIEW of an edit list (tier A); `null` when a newer one for the same take came before this one started. Every result
 * that comes back must be laid over the copy of the one before (`applyPreview`), in order; `fresh` starts again from the original
 * (a page that has no copy of the last preview, e.g. after it threw one away).
 */
export function renderPreview(store: LibraryStore, takeId: string, edits: EditList, options: { readonly fresh?: boolean } = {}): Promise<PreviewResult | null> {
  const before = waitingPreview.get(takeId);
  before?.resolve(null);
  const fresh = options.fresh === true || before?.fresh === true;
  return new Promise<PreviewResult | null>((resolve, reject) => {
    waitingPreview.set(takeId, { edits, fresh, resolve, reject });
    nextPreview(store, takeId);
  });
}

/** The page's corrected copy of a take: the samples, and the sample ranges where they differ from the original. */
export interface CorrectedCopy {
  readonly audio: Float32Array;
  patched: [number, number][];
}

function mergeRanges(r: readonly [number, number][]): [number, number][] {
  const s = [...r].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const g of s) {
    const top = out[out.length - 1];
    if (top !== undefined && g[0] <= top[1]) top[1] = Math.max(top[1], g[1]); else out.push([g[0], g[1]]);
  }
  return out;
}

/**
 * A preview laid over the page's corrected copy IN PLACE (no copy of the take per edit): an incremental preview over the copy as it
 * is, any other over the original (the stretches patched before are restored first); after a time edit the full render is the new
 * copy. The first time (`copy` null) the copy is made from the original. An incremental preview without a copy cannot happen when
 * every result is applied in order; it then gives null (ask again with `fresh`).
 */
export function applyPreview(original: Float32Array, copy: CorrectedCopy | null, p: PreviewResult): CorrectedCopy | null {
  if (p.full !== null) return { audio: p.full, patched: [[0, p.full.length]] };
  let c = copy !== null && copy.audio.length === original.length ? copy : null;
  if (p.incremental && c === null) return null;
  if (c === null) c = { audio: original.slice(), patched: [] };
  if (!p.incremental) {
    for (const [a, b] of c.patched) c.audio.set(original.subarray(a, b), a);
    c.patched = [];
  }
  for (const patch of p.patches ?? []) {
    const len = Math.min(patch.data.length, c.audio.length - patch.from);
    if (len <= 0) continue;
    c.audio.set(patch.data.subarray(0, len), patch.from);
    c.patched.push([patch.from, patch.from + len]);
  }
  if (c.patched.length > 64) c.patched = mergeRanges(c.patched);
  return c;
}

/* -- final renders -------------------------------------------------------------------------------------------------------------- */

/** The last final renders of this tab, by take and key: a card that plays a piece of one cuts it out. Few: the player holds them too. */
const FINALS_KEPT = 4;
const finals = new Map<string, { readonly audio: Float32Array; readonly sr: number }>();
function rememberFinal(takeId: string, key: string, f: { readonly audio: Float32Array; readonly sr: number }): void {
  finals.delete(`${takeId} ${key}`);
  finals.set(`${takeId} ${key}`, f);
  while (finals.size > FINALS_KEPT) finals.delete(finals.keys().next().value!);
}

let tierC: Promise<boolean> | null = null;
let tierCAt = 0;

/**
 * Whether tier C may run on this device now (allowed by the model settings, offered here, its files local or fetched without asking,
 * `models/fetching.ts` `usableNow`). Checked at most every 10 s.
 */
export function tierCReady(): Promise<boolean> {
  if (tierC === null || performance.now() - tierCAt > 10_000) {
    tierCAt = performance.now();
    tierC = (async () => {
      const m = modelById('pc-nsf-hifigan');
      if (!isAllowed(m, readSettings())) return false;
      return usableNow(m.id);
    })().catch(() => false);
  }
  return tierC;
}

const asksTierC = (edits: EditList): boolean => edits.track?.tier === 'C' || Object.values(edits.notes).some((e) => e.tier === 'C');

export interface FinalRender {
  readonly audio: Float32Array;
  readonly sr: number;
  /** `renderKey(edits, tier, ANALYSIS_VERSION)` — the key it is kept under. */
  readonly key: string;
  /** `original`: nothing to render (the take itself); `kept`: a kept render; `rendered`: rendered now. */
  readonly from: 'original' | 'kept' | 'rendered';
  /** What the render did (only when `rendered`). */
  readonly result: FinalResult | null;
  readonly tier: Tier;
}

interface FinalOptions {
  /** The edit list (default: the take's own). */
  readonly edits?: EditList;
  /** Keep the result in the studio (default true; refused writes are ignored). */
  readonly keep?: boolean;
}

/** THE CORRECTED TAKE IN FINAL QUALITY (see the header). */
export async function renderFinal(store: LibraryStore, takeId: string, options: FinalOptions = {}): Promise<FinalRender> {
  const take = mustGet(studioIndex(store).takes, takeId).doc;
  const edits = options.edits ?? take.edits;
  if (isEmpty(edits)) {
    const a = await takeAudio(store, takeId);
    return { audio: a.audio, sr: a.sr, key: renderKey(edits, 'A', ANALYSIS_VERSION), from: 'original', result: null, tier: 'A' };
  }
  const useC = asksTierC(edits) && (await tierCReady());
  const tier: Tier = useC ? 'C' : 'B';
  const key = renderKey(edits, tier, ANALYSIS_VERSION);
  const kept = await loadRender(store, take, key);
  if (kept !== null && kept.channels[0] !== undefined) { rememberFinal(takeId, key, { audio: kept.channels[0], sr: kept.sr }); return { audio: kept.channels[0], sr: kept.sr, key, from: 'kept', result: null, tier }; }
  const targets = await hardTargets(store, takeId, edits);
  const r = await run(final, store, takeId, { op: 'final', take: takeId, edits, tierC: useC, ...(targets === undefined ? {} : { targets }) });
  if (r.final === undefined) throw new Error('cantorium: no render');
  const sr = take.sampleRate;
  rememberFinal(takeId, key, { audio: r.final.audio, sr });
  if (options.keep !== false) {
    try { await keepRender(store, takeId, key, { channels: [r.final.audio], sr }); } catch { /* read-only or offline: a render is only a cache */ }
  }
  return { audio: r.final.audio, sr, key, from: 'rendered', result: r.final, tier };
}

/**
 * A STRETCH OF THE CORRECTED TAKE (`from`–`to`, take s) in final quality, without rendering the rest: what a card of the control room
 * plays. Runs in the preview lane, so a whole render in the background never holds it back. `at`: where the first sample lies.
 * 2026-12-29 — A finished render is used when this tab has it; a kept one is no longer fetched for it (a whole take on its way, for four
 * seconds of it), only when the piece cannot be rendered here.
 */
export async function renderPart(store: LibraryStore, takeId: string, edits: EditList, from: number, to: number): Promise<{ readonly audio: Float32Array; readonly sr: number; readonly at: number }> {
  const take = mustGet(studioIndex(store).takes, takeId).doc, sr = take.sampleRate, first = Math.max(0, Math.floor(Math.max(0, from) * sr));
  if (isEmpty(edits)) { const a = await takeAudio(store, takeId); return { audio: a.audio, sr: a.sr, at: 0 }; }
  const useC = asksTierC(edits) && (await tierCReady());
  const key = renderKey(edits, useC ? 'C' : 'B', ANALYSIS_VERSION), known = finals.get(`${takeId} ${key}`);
  if (known !== undefined) return { ...known, at: 0 };
  try {
    const targets = await hardTargets(store, takeId, edits);
    const r = await run(preview, store, takeId, { op: 'part', take: takeId, edits, tierC: useC, from: Math.max(0, from), to, ...(targets === undefined ? {} : { targets }) });
    if (r.part === undefined) throw new Error('cantorium: no render');
    return { audio: r.part, sr, at: first / sr };
  } catch (e) {
    const kept = await loadRender(store, take, key);
    if (kept?.channels[0] === undefined) throw e;
    return { audio: kept.channels[0], sr: kept.sr, at: 0 };
  }
}

/** Keep a final render made earlier with `keep: false` (the editor keeps its background render when leaving). */
export async function keepFinal(store: LibraryStore, takeId: string, f: FinalRender): Promise<void> {
  if (f.from !== 'rendered') return;
  const take = mustGet(studioIndex(store).takes, takeId).doc;
  if ((take.renders ?? []).some((r) => r.key === f.key)) return;
  await keepRender(store, takeId, f.key, { channels: [f.audio], sr: f.sr });
}
