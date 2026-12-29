/**
 * 2026-12-25 — THE ANALYSIS, AS PROMISES ON THE PAGE (documentation/CANTORIUM.md "Analysis"): the take's FLAC goes to the analysis
 * worker (`analysis.worker.ts`), which decodes it, draws its waveform and runs the pipeline; the result is kept sealed in the studio
 * (`store/analysisCache.ts` `saveAnalysis`) with its algorithm version, and read back from there next time (`openAnalysis`).
 *
 *   analyseTake(store, takeId, { onProgress })   THE ENTRY AFTER A RECORDING (UI-A): analyse now, keep the cache, give the analysis;
 *   openAnalysis(store, takeId)                  the cached analysis of the current version and position, else analysed again;
 *   takeAudio(store, takeId)                     the take's samples and waveform peaks (decoded in the worker, kept on the page);
 *   takeScores / autoCompOf / ensembleOf / alignToGuide / freeTargets   the session's computations across analyses (in the worker).
 *
 *   analysisQueue / subscribeQueue / analyseFirst                    what runs and waits, for the eye; the take on screen first.
 *
 * A queue: one take is analysed at a time, and a take asked twice is analysed once. Leaving a screen drops what waits for it; the one
 * running goes on and is kept. What a take is analysed against — the score's voice in session time, the beats, A4, the
 * thresholds — is read from its session (`inputs.ts`; the score file parsed once per file). A neural pitch tracker is fused with
 * pYIN only when one is allowed and installed on this device (`models/`): SwiftF0 without WebGPU (≈ 2–4 s per minute), the
 * offline choice (FCPE …) with WebGPU; anything failing there leaves pYIN alone. The same holds for lyrics option A (the MMS aligner,
 * `dsp/align/lyricCheck.ts`): its vowel onsets go with the job when it is allowed and installed. Browser glue around the workers.
 */

import type { Score } from '../../music/score/score';
import { readScoreFile } from '../../music/score/mxl';
import type { LibraryStore } from '../../library/libraryStore';
import type { AlignedDouble, DoubleOptions } from '../dsp/doubles';
import type { CompOptions, Phrase, TakeScore } from '../dsp/takes';
import type { Facts, Tone } from '../dsp/regie/types';
import { ANALYSIS_VERSION, STACK_THRESHOLDS, type F0Track, type Suggestion, type TakeAnalysis, type TargetNote } from '../dsp/types';
import { usableNow, usableSet } from '../models/fetching';
import { MODELS, type ModelId } from '../models/registry';
import { pickModel, readSettings } from '../models/settings';
import { alignLyricsModel, trackF0Model } from '../models/ortClient';
import { placesIn, placesOfNotes } from '../dsp/regie/places';
import type { LyricVowel } from '../dsp/align/lyricCheck';
import { loadAnalysis, saveAnalysis } from '../store/analysisCache';
import { mustGet, refOf, studioIndex } from '../store/docs';
import { draftFileId, isDraft, takeBytes, takeDocOf } from '../store/drafts';
import type { Comp, CompSegment, ScoreSource, SessionDoc, TakeDoc, TrackDoc } from '../store/model';
import { loadScoreFile, scoreOfTake } from '../store/score';
import { againstOf, sungAs, sungOf } from '../store/sung';
import { Channel } from './channel';
import { beatsOf, bordersOf, targetsOf, thresholdsOf } from './inputs';
import type { Peaks } from './peaks';
import type { AnalysisJob, AnalysisReply, AnalyseParams, HeldTake } from './protocol';
import { analysisWorker } from './spawn';

const channel = new Channel<AnalysisJob, AnalysisReply>(analysisWorker);
/** 2026-12-29 — A second worker for what somebody waits for in front of the screen (a take's samples, a cut, a place from another take)
 *  while the first is busy with a whole analysis: seconds to minutes in one piece. Without an analysis everything stays in the first. */
const beside = new Channel<AnalysisJob, AnalysisReply>(analysisWorker);
const freeOne = (): Channel<AnalysisJob, AnalysisReply> => (runningJob === null ? channel : beside);

/* -- the score of a session ---------------------------------------------------------------------------------------------------- */

const scores = new Map<string, Promise<Score | null>>();

/** The session's score, parsed (once per stored file); `null` in free mode or when the file cannot be read. */
export const sessionScore = (store: LibraryStore, session: SessionDoc): Promise<Score | null> => scoreAt(store, session.score);
/** … and the version a take was sung with. */
const takeScore = (store: LibraryStore, session: SessionDoc, take: TakeDoc): Promise<Score | null> => scoreAt(store, scoreOfTake(session, take));

function scoreAt(store: LibraryStore, source: ScoreSource | undefined): Promise<Score | null> {
  const ref = refOf(source?.file);
  if (ref === null) return Promise.resolve(null);
  let p = scores.get(ref.file);
  if (p === undefined) {
    p = (async () => {
      const blob = await loadScoreFile(store, source);
      if (blob === null) return null;
      return readScoreFile(new Uint8Array(await blob.arrayBuffer()), source?.fileName ?? '');
    })().catch(() => null);
    scores.set(ref.file, p);
    /* Not here now (no network yet): asked again next time. */
    void p.then((s) => { if (s === null) scores.delete(ref.file); });
  }
  return p;
}

interface TakeContext {
  readonly take: TakeDoc;
  readonly track: TrackDoc;
  readonly session: SessionDoc;
}

function contextOf(store: LibraryStore, takeId: string): TakeContext {
  const index = studioIndex(store);
  const take = takeDocOf(store, takeId);
  const track = mustGet(index.tracks, take.track).doc;
  const session = mustGet(index.sessions, take.session).doc;
  return { take, track, session };
}

async function paramsOf(store: LibraryStore, c: TakeContext): Promise<AnalyseParams> {
  const score = await takeScore(store, c.session, c.take);
  const thresholds = thresholdsOf(c.session);
  /* The singer's profile makes a suggestion that matches a known tendency surer. */
  const sung = sungOf(c.take, c.track), profile = sung.voice === undefined ? undefined : studioIndex(store).voices.get(sung.voice)?.doc;
  return {
    role: c.track.role, a4: c.session.settings.a4, targets: targetsOf(score, sung), beats: beatsOf(score), offset: c.take.at,
    ...(thresholds === undefined ? {} : { thresholds }),
    ...(profile === undefined ? {} : { profile })
  };
}

/* -- samples and peaks on the page ---------------------------------------------------------------------------------------------- */

interface TakeAudio {
  readonly sr: number;
  readonly audio: Float32Array;
  readonly peaks: Peaks;
}

const AUDIO_KEPT = 12;
const audios = new Map<string, TakeAudio>();
const opening = new Map<string, Promise<TakeAudio>>();

function rememberAudio(file: string, a: TakeAudio): void {
  audios.delete(file);
  audios.set(file, a);
  while (audios.size > AUDIO_KEPT) audios.delete(audios.keys().next().value!);
}

/** Decode in the worker (it keeps the samples for an analysis that follows). */
async function openInWorker(store: LibraryStore, takeId: string, take: TakeDoc, worker?: Channel<AnalysisJob, AnalysisReply>): Promise<TakeAudio> {
  const bytes = await takeBytes(store, take);
  const r = await (worker ?? freeOne()).ask({ op: 'open', key: takeId, bytes, samples: take.samples }, [bytes.buffer as ArrayBuffer]);
  if (r.opened === undefined) throw new Error('cantorium: take not opened');
  const a: TakeAudio = { sr: r.opened.sr, audio: r.opened.audio, peaks: r.opened.peaks };
  rememberAudio(take.file.file, a);
  return a;
}

/** Whether this page has a take's samples already. */
export const audioHere = (store: LibraryStore, takeId: string): boolean => audios.has(takeDocOf(store, takeId).file.file);

/** A TAKE'S SAMPLES AND WAVEFORM PEAKS, exactly as stored (decoded once, then kept on the page). */
export function takeAudio(store: LibraryStore, takeId: string): Promise<TakeAudio> {
  const take = takeDocOf(store, takeId);
  const known = audios.get(take.file.file);
  if (known !== undefined) return Promise.resolve(known);
  let p = opening.get(take.file.file);
  if (p === undefined) {
    p = openInWorker(store, takeId, take).finally(() => opening.delete(take.file.file));
    opening.set(take.file.file, p);
  }
  return p;
}

/* -- neural pitch tracks (optional) --------------------------------------------------------------------------------------------- */

let installedF0: Promise<Set<ModelId>> | null = null;
let installedAt = 0;

/**
 * The f0 models and the lyrics aligner usable here now (`models/fetching.ts` `usableNow`: allowed, offered on this device, and
 * local — or fetched from the origin or the account without asking, or with a yes given). Looked at again after 10 s.
 */
function installedModels(): Promise<Set<ModelId>> {
  if (installedF0 === null || performance.now() - installedAt > 10_000) {
    installedAt = performance.now();
    installedF0 = usableSet(MODELS.filter((m) => (m.task === 'f0' || m.task === 'align') && m.available).map((m) => m.id)).catch(() => new Set<ModelId>());
  }
  return installedF0;
}

/** The model this task would pick were every file here: when it is not the one used now, offer its first download (`ModelOffers`). */
function offerBetter(task: 'f0' | 'align', used: ModelId | null, role?: 'live' | 'offline'): void {
  const best = pickModel(task, readSettings(), new Set(MODELS.map((m) => m.id)), role);
  if (best !== null && best.id !== used) void usableNow(best.id).catch(() => false);
}

const hasWebGpu = (): boolean => typeof navigator !== 'undefined' && 'gpu' in navigator && (navigator as { gpu?: unknown }).gpu !== undefined;

/** A neural pitch track to fuse with pYIN, when a model is allowed and installed here; `null` otherwise or when it fails. */
async function neuralTrack(audio: Float32Array, sr: number, a4: number, onStart: (model: string) => void): Promise<F0Track | null> {
  try {
    const role = hasWebGpu() ? 'offline' : 'live';
    const m = pickModel('f0', readSettings(), await installedModels(), role);
    offerBetter('f0', m?.id ?? null, role);
    if (m === null) return null;
    onStart(m.name);
    return (await trackF0Model(m.id, audio, sr, a4)).track;
  } catch {
    return null;
  }
}

/** Lyrics option A: the vowel onsets of the take's syllables (MMS aligner), when it is allowed and installed here; `null` otherwise
 *  or when it fails — option B (the frame classes) then stands alone. */
async function lyricVowels(audio: Float32Array, sr: number, params: AnalyseParams, onStart: (model: string) => void): Promise<LyricVowel[] | null> {
  try {
    const m = pickModel('align', readSettings(), await installedModels());
    offerBetter('align', m?.id ?? null);
    if (m === null) return null;
    const length = audio.length / sr;
    const sung = params.targets.filter((t) => t.unpitched !== true && t.lyric !== undefined && t.lyric.trim() !== ''
      && t.end > params.offset - 0.5 && t.start < params.offset + length + 0.5);
    if (sung.length === 0) return null;
    onStart(m.name);
    const r = await alignLyricsModel(audio, sr, sung.map((t) => t.lyric!));
    if (r === null) return null;
    const out: LyricVowel[] = [];
    for (const span of r.spans) {
      const t = sung[span.syllable];
      if (t !== undefined && span.vowel !== null) out.push({ target: t.index, at: span.vowel });
    }
    return out;
  } catch {
    return null;
  }
}

/* -- the queue ------------------------------------------------------------------------------------------------------------------ */

interface AnalyseTakeOptions {
  /** What is being worked on now (`cantoriumEdit.stage.<stage>`: `decode`, `model`, `lyrics`, the pipeline's stages, `save`, `done`) and
   *  the share of the whole run done. A listener that joins a running analysis is told at once where it is. */
  readonly onProgress?: (stage: string, fraction: number) => void;
  /** Stop waiting: an analysis that has not started and that no one else waits for is dropped; one that runs goes on and is kept. */
  readonly signal?: AbortSignal;
  /** Analyse even when the cache is current. */
  readonly force?: boolean;
  /** Fuse an installed neural pitch tracker (default true). */
  readonly models?: boolean;
}

interface Job {
  readonly takeId: string;
  readonly store: LibraryStore;
  readonly models: boolean;
  readonly listeners: Set<(stage: string, fraction: number) => void>;
  waiters: number;
  now: AnalysisNow | null;
  readonly promise: Promise<TakeAnalysis>;
  resolve: (a: TakeAnalysis) => void;
  reject: (e: unknown) => void;
}

/** The analysis running now, as the editor's overview shows it. */
export interface AnalysisNow {
  readonly takeId: string;
  readonly stage: string;
  readonly fraction: number;
  /** The neural model working in this stage (its proper name), if one is. */
  readonly model: string | null;
  /** When the analysis of this take began and when this stage did (`Date.now()`). */
  readonly startedAt: number;
  readonly since: number;
}

export interface AnalysisQueue {
  readonly running: AnalysisNow | null;
  /** The takes that wait, in the order they will run. */
  readonly waiting: readonly string[];
}

const queue: Job[] = [];
const jobs = new Map<string, Job>();
let runningJob: Job | null = null;

let queueView: AnalysisQueue = { running: null, waiting: [] };
const queueListeners = new Set<() => void>();
function queueChanged(): void {
  queueView = { running: runningJob?.now ?? null, waiting: inOrder().map((j) => j.takeId) };
  for (const fn of [...queueListeners]) fn();
}

/** What is analysed now and what waits (a stable object between changes). */
export const analysisQueue = (): AnalysisQueue => queueView;

export function subscribeQueue(fn: () => void): () => void {
  queueListeners.add(fn);
  return () => { queueListeners.delete(fn); };
}

/** The take to analyse before the others that wait (the take on screen), whenever it comes into the queue. */
let firstTake: string | null = null;
export function analyseFirst(takeId: string): void {
  firstTake = takeId;
  queueChanged();
}

/** The queue in the order it will run. */
const inOrder = (): Job[] => [...queue.filter((j) => j.takeId === firstTake), ...queue.filter((j) => j.takeId !== firstTake)];

/** Analyses of this tab by take id (the store's cache holds them sealed; this keeps them at hand). */
const PAGE_KEPT = 32;
const pageAnalyses = new Map<string, { readonly file: string; readonly analysis: TakeAnalysis }>();
function rememberAnalysis(takeId: string, file: string, analysis: TakeAnalysis): void {
  pageAnalyses.delete(takeId);
  pageAnalyses.set(takeId, { file, analysis });
  while (pageAnalyses.size > PAGE_KEPT) pageAnalyses.delete(pageAnalyses.keys().next().value!);
}

class AnalysisCancelled extends Error {
  constructor() { super('cantorium: analysis cancelled'); }
}

/** The pipeline says which stage ended (`dsp/pipeline.ts`); shown is the one worked on now: the next. */
const PIPELINE = ['pyin', 'features', 'hits', 'align', 'fuse', 'realign', 'decompose', 'key', 'measure', 'suggest'];
const afterStage = (ended: string): string => PIPELINE[PIPELINE.indexOf(ended) + 1] ?? 'save';

function say(job: Job, stage: string, fraction: number, model: string | null = null): void {
  const t = Date.now(), before = job.now;
  const same = before !== null && before.stage === stage && before.model === model;
  job.now = { takeId: job.takeId, stage, fraction, model, startedAt: before?.startedAt ?? t, since: same ? before.since : t };
  for (const l of [...job.listeners]) l(stage, fraction);
  queueChanged();
}

async function runJob(job: Job): Promise<TakeAnalysis> {
  say(job, 'decode', 0.02);
  const c = contextOf(job.store, job.takeId);
  const params = await paramsOf(job.store, c);
  const opened = await openInWorker(job.store, job.takeId, c.take, channel);
  let extra: F0Track[] = [];
  let lyrics: LyricVowel[] | null = null;
  if (job.models) {
    const t = await neuralTrack(opened.audio, opened.sr, params.a4, (model) => say(job, 'model', 0.03, model));
    if (t !== null) extra = [t];
    lyrics = await lyricVowels(opened.audio, opened.sr, params, (model) => say(job, 'lyrics', 0.04, model));
  }
  say(job, 'pyin', 0.05);
  const ask = () => channel.ask({ op: 'analyse', key: job.takeId, params, extra, ...(lyrics === null ? {} : { lyrics }) }, [], (r) => {
    if (r.stage !== undefined && r.fraction !== undefined) say(job, afterStage(r.stage), 0.05 + 0.9 * r.fraction);
  });
  let r = await ask();
  if (r.notOpen === true) { await openInWorker(job.store, job.takeId, c.take, channel); r = await ask(); }
  if (r.analysis === undefined) throw new Error('cantorium: no analysis');
  const analysis: TakeAnalysis = { ...r.analysis, against: againstOf(sungOf(c.take, c.track)) };
  /* The take was moved or told otherwise meanwhile: its notes meet others now. */
  if (!placedAt(job.store, analysis, contextOf(job.store, job.takeId).take)) return runJob(job);
  say(job, 'save', 0.97);
  let file = `mem:${c.take.file.file}`;
  try {
    /* An undecided recording: its measurements stay in this tab. */
    if (!isDraft(job.takeId)) file = (await saveAnalysis(job.store, job.takeId, analysis)).analysis?.file.file ?? file;
  } catch {
    /* Read-only studio or offline: the analysis stays in this tab and is made again next time. */
  }
  rememberAnalysis(job.takeId, file, analysis);
  say(job, 'done', 1);
  return analysis;
}

async function pump(): Promise<void> {
  if (runningJob !== null) return;
  const job = inOrder()[0];
  if (job === undefined) { queueChanged(); return; }
  queue.splice(queue.indexOf(job), 1);
  runningJob = job;
  try {
    job.resolve(await runJob(job));
  } catch (e) {
    job.reject(e);
  } finally {
    jobs.delete(job.takeId);
    runningJob = null;
    void pump();
  }
}

function enqueue(store: LibraryStore, takeId: string, options: AnalyseTakeOptions): Promise<TakeAnalysis> {
  let job = jobs.get(takeId);
  if (job === undefined) {
    let resolve!: (a: TakeAnalysis) => void, reject!: (e: unknown) => void;
    const promise = new Promise<TakeAnalysis>((res, rej) => { resolve = res; reject = rej; });
    /* A failure no one waits for any more is not an error of the page. */
    promise.catch(() => undefined);
    job = { takeId, store, models: options.models ?? true, listeners: new Set(), waiters: 0, now: null, promise, resolve, reject };
    jobs.set(takeId, job);
    queue.push(job);
    queueChanged();
  }
  const j = job;
  j.waiters += 1;
  const listen = options.onProgress;
  if (listen !== undefined) {
    j.listeners.add(listen);
    if (j.now !== null) listen(j.now.stage, j.now.fraction);
  }
  void pump();
  if (options.signal === undefined) return j.promise;
  const signal = options.signal;
  return new Promise<TakeAnalysis>((resolve, reject) => {
    const onAbort = () => {
      if (listen !== undefined) j.listeners.delete(listen);
      j.waiters -= 1;
      if (j.waiters <= 0) dropWaiting(j);
      reject(new AnalysisCancelled());
    };
    if (signal.aborted) { onAbort(); return; }
    signal.addEventListener('abort', onAbort, { once: true });
    j.promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

/** No one waits for this analysis any more: it leaves the queue. One that runs already goes on (its result is kept, and a screen
 *  opened again finds it as far as it is — minutes of a neural model are not thrown away). */
function dropWaiting(job: Job): void {
  const i = queue.indexOf(job);
  if (i < 0) return;
  queue.splice(i, 1);
  jobs.delete(job.takeId);
  job.reject(new AnalysisCancelled());
  queueChanged();
}

/**
 * ANALYSE A TAKE — the call after a recording (UI-A): decode, analyse (progress per stage), keep the analysis sealed in the studio
 * (`saveAnalysis`; a refused save keeps it in this tab), and give it. A current cache is used unless `force`.
 */
export async function analyseTake(store: LibraryStore, takeId: string, options: AnalyseTakeOptions = {}): Promise<TakeAnalysis> {
  if (options.force !== true) {
    const known = await cachedAnalysis(store, takeId);
    if (known !== null) return known;
  }
  return enqueue(store, takeId, options);
}

/** An analysis made where the take sits now and against what it was sung as (a take moved or told otherwise since is analysed again:
 *  its notes meet other written ones). */
function placedAt(store: LibraryStore, analysis: TakeAnalysis, take: TakeDoc): boolean {
  if (analysis.offset !== undefined && Math.abs(analysis.offset - take.at) >= 1e-6) return false;
  const track = studioIndex(store).tracks.get(take.track)?.doc, sung = track === undefined ? take.sung : sungOf(take, track);
  return sung === undefined || (analysis.against === undefined ? (sung.transpose ?? 0) === 0 : analysis.against === againstOf(sung));
}

/** The analysis of the current version (and of where the take sits) if this tab or the studio has it. */
async function cachedAnalysis(store: LibraryStore, takeId: string): Promise<TakeAnalysis | null> {
  const take = takeDocOf(store, takeId);
  const mine = pageAnalyses.get(takeId);
  const file = take.analysis?.file.file;
  if (mine !== undefined && mine.analysis.v === ANALYSIS_VERSION && placedAt(store, mine.analysis, take) && (mine.file === file || (file === undefined && mine.file.startsWith('mem:')))) return mine.analysis;
  const cached = await loadAnalysis(store, take, ANALYSIS_VERSION);
  if (cached.state !== 'ok' || !placedAt(store, cached.analysis, take)) return null;
  rememberAnalysis(takeId, file ?? '', cached.analysis);
  return cached.analysis;
}

/** A recording that was judged before it was kept: its analysis goes into the studio with it. */
export async function keepAnalysis(store: LibraryStore, takeId: string): Promise<void> {
  const analysis = await analyseTake(store, takeId), take = studioIndex(store).takes.get(takeId)?.doc, heard = audios.get(draftFileId(takeId));
  if (take !== undefined && heard !== undefined) { audios.delete(draftFileId(takeId)); rememberAudio(take.file.file, heard); }
  if (take === undefined || take.analysis !== undefined || !placedAt(store, analysis, take)) return;
  const saved = await saveAnalysis(store, takeId, analysis);
  rememberAnalysis(takeId, saved.analysis?.file.file ?? `mem:${take.file.file}`, analysis);
}

/** Nothing of a discarded recording stays in this tab: not its sound, not its measurements. */
export async function forgetTake(takeId: string): Promise<void> {
  const waiting = jobs.get(takeId);
  if (waiting !== undefined) dropWaiting(waiting);
  await jobs.get(takeId)?.promise.catch(() => undefined);
  audios.delete(draftFileId(takeId));
  pageAnalyses.delete(takeId);
  await Promise.all([channel, beside].filter((x) => x.alive).map((x) => x.ask({ op: 'drop', keys: [takeId] })));
}

/** THE ANALYSIS OF A TAKE: the cache when it is of this version, otherwise analysed again (queued like `analyseTake`). */
export function openAnalysis(store: LibraryStore, takeId: string, options: Omit<AnalyseTakeOptions, 'force'> = {}): Promise<TakeAnalysis> {
  return analyseTake(store, takeId, options);
}

/* -- across analyses (in the worker) ------------------------------------------------------------------------------------------- */

/** Ask the worker; analyses it does not hold are handed over first (it may have been restarted). */
async function across(store: LibraryStore, job: AnalysisJob, keys: readonly string[]): Promise<AnalysisReply> {
  const worker = freeOne();
  let r = await worker.ask(job);
  if (r.missing !== undefined && r.missing.length > 0) {
    for (const key of r.missing) {
      const analysis = await openAnalysis(store, key);
      await worker.ask({ op: 'hold', key, analysis });
    }
    r = await worker.ask(job);
  }
  if (r.missing !== undefined && r.missing.length > 0) throw new Error(`cantorium: analyses missing (${keys.join(', ')})`);
  return r;
}

const heldOf = (store: LibraryStore, takeId: string): HeldTake => ({ key: takeId, at: takeDocOf(store, takeId).at });

/** The free-mode targets of a take (snapped to its key's scale), take-relative. */
export async function freeTargets(store: LibraryStore, takeId: string): Promise<readonly TargetNote[]> {
  const r = await across(store, { op: 'freeTargets', key: takeId }, [takeId]);
  return r.targets ?? [];
}

/** The written notes a take was sung to (session time), in its own octave — none in free mode. */
export async function takeTargets(store: LibraryStore, takeId: string): Promise<readonly TargetNote[]> {
  const { take, track, session } = contextOf(store, takeId);
  return targetsOf(await takeScore(store, session, take), sungOf(take, track));
}

/** The written notes a row sings (session time), in its octave — none in free mode. */
export async function trackTargets(store: LibraryStore, trackId: string): Promise<readonly TargetNote[]> {
  const index = studioIndex(store);
  const track = mustGet(index.tracks, trackId).doc;
  const session = mustGet(index.sessions, track.session).doc;
  return targetsOf(await sessionScore(store, session), sungAs(track));
}

/** THE PLACES OF A TRACK (`dsp/regie/places.ts`): of its written voice, or, singing freely, of its first take. */
export async function trackPlaces(store: LibraryStore, trackId: string, takeIds: readonly string[]): Promise<readonly Phrase[]> {
  const index = studioIndex(store), session = mustGet(index.sessions, mustGet(index.tracks, trackId).doc.session).doc;
  const borders = bordersOf(session, await sessionScore(store, session)), targets = await trackTargets(store, trackId);
  if (targets.length > 0) return placesIn(targets, borders);
  const first = takeIds[0];
  return first === undefined ? [] : placesOfNotes((await openAnalysis(store, first)).align.notes, takeDocOf(store, first).at, borders);
}

/** EVERY TAKE OF A TRACK SCORED PER PHRASE (the same phrases for all: the track's places). */
export async function takeScores(store: LibraryStore, trackId: string, takeIds: readonly string[]): Promise<{ readonly phrases: readonly Phrase[]; readonly takes: readonly TakeScore[] }> {
  const index = studioIndex(store);
  const session = mustGet(index.sessions, mustGet(index.tracks, trackId).doc.session).doc;
  const targets = await trackTargets(store, trackId);
  const thresholds = thresholdsOf(session);
  const r = await across(store, { op: 'scores', takes: takeIds.map((id) => heldOf(store, id)), targets, phrases: await trackPlaces(store, trackId, takeIds), ...(thresholds === undefined ? {} : { thresholds }) }, takeIds);
  return r.scores ?? { phrases: [], takes: [] };
}

/** THE AUTO-COMP of a track over these takes and phrases (session time). */
export async function autoCompOf(store: LibraryStore, trackId: string, takeIds: readonly string[], phrases: readonly Phrase[]): Promise<Comp> {
  const index = studioIndex(store);
  const session = mustGet(index.sessions, mustGet(index.tracks, trackId).doc.session).doc;
  const thresholds = thresholdsOf(session);
  const r = await across(store, { op: 'comp', takes: takeIds.map((id) => ({ ...heldOf(store, id), id })), phrases, ...(thresholds === undefined ? {} : { thresholds }) }, takeIds);
  if (r.comp === undefined) throw new Error('cantorium: no comp');
  return r.comp;
}

/** THE CONTROL ROOM'S FACTS of a track over these takes: every phrase of every take, and the choice (`dsp/takes.ts` `factsOf`). `phrases`:
 *  other stretches than the track's places (a few words sung again). */
export async function regieFacts(store: LibraryStore, trackId: string, takeIds: readonly string[], options: CompOptions, phrases?: readonly Phrase[]): Promise<Facts> {
  const index = studioIndex(store);
  const thresholds = thresholdsOf(mustGet(index.sessions, mustGet(index.tracks, trackId).doc.session).doc);
  const r = await across(store, { op: 'regie', takes: takeIds.map((id) => heldOf(store, id)), phrases: phrases ?? await trackPlaces(store, trackId, takeIds), options: { ...(thresholds === undefined ? {} : { thresholds }), ...options } }, takeIds);
  if (r.facts === undefined) throw new Error('cantorium: no facts');
  return r.facts;
}

/** A stretch of the comp from another take, cut cleanly, and from where to where that take plays; null without a clean place. */
export async function patchFrom(store: LibraryStore, segments: readonly CompSegment[], donor: string, from: number, to: number, lo: number, hi: number): Promise<{ readonly segments: readonly CompSegment[]; readonly from: number; readonly to: number } | null> {
  const keys = [...new Set([...segments.map((s) => s.take), donor])];
  const r = await across(store, { op: 'patch', takes: keys.map((k) => heldOf(store, k)), segments, donor, from, to, lo, hi }, keys);
  const p = r.patch ?? null;
  return p === null ? null : { segments: p.segments, from: p.from ?? from, to: p.to ?? to };
}

/** The cut near `at` moved to its next best place; null without one. */
export async function recutNear(store: LibraryStore, segments: readonly CompSegment[], at: number, lo: number, hi: number): Promise<{ readonly segments: readonly CompSegment[]; readonly cost: number; readonly was: number; readonly to: number } | null> {
  const keys = [...new Set(segments.map((s) => s.take))];
  const p = (await across(store, { op: 'recut', takes: keys.map((k) => heldOf(store, k)), segments, at, lo, hi }, keys)).patch ?? null;
  return p === null ? null : { segments: p.segments, cost: p.cost, was: p.was ?? 0, to: p.to ?? at };
}

/** Where a take matched to the wrong place belongs: the shift in s (0: no better place). */
export async function rematch(store: LibraryStore, takeId: string): Promise<number> {
  const targets = await trackTargets(store, mustGet(studioIndex(store).takes, takeId).doc.track);
  return (await across(store, { op: 'rematch', take: heldOf(store, takeId), targets }, [takeId])).shift ?? 0;
}

/** How a stretch of a take sounds (session s). */
export async function toneOfTake(store: LibraryStore, takeId: string, from: number, to: number): Promise<Tone | null> {
  return (await across(store, { op: 'tone', take: heldOf(store, takeId), from, to }, [takeId])).tone ?? null;
}

/** ENSEMBLE INTONATION between the given (track, take) voices of a session: interval suggestions per track. */
export async function ensembleOf(store: LibraryStore, sessionId: string, voices: readonly { readonly track: string; readonly take: string }[]): Promise<ReadonlyMap<string, readonly Suggestion[]>> {
  const index = studioIndex(store);
  const session = mustGet(index.sessions, sessionId).doc;
  const list = voices.map((v) => ({ ...heldOf(store, v.take), track: v.track, role: mustGet(index.tracks, v.track).doc.role }));
  /* Between stacked voices the stricter thresholds (unless the session judges every voice as a solo). */
  const thresholds = thresholdsOf(session) ?? STACK_THRESHOLDS;
  const r = await across(store, { op: 'ensemble', voices: list, options: { pureIntervals: session.settings.pureIntervals, thresholds } }, voices.map((v) => v.take));
  return new Map(r.ensemble ?? []);
}

/** A DOUBLE ALIGNED TO ITS GUIDE take: the warp and the pitch pulls (`EditList.warp` via `withWarp`). */
export async function alignToGuide(store: LibraryStore, guideTake: string, doubleTake: string, options: DoubleOptions): Promise<AlignedDouble> {
  const r = await across(store, { op: 'double', guide: heldOf(store, guideTake), double: heldOf(store, doubleTake), options }, [guideTake, doubleTake]);
  if (r.double === undefined) throw new Error('cantorium: no alignment');
  return r.double;
}
