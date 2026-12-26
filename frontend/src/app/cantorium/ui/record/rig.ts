/**
 * 2026-12-25 — THE RECORDING RIG OF THE RECORD MODE (documentation/CANTORIUM.md "Recording engine", order §1.5/§1.6): the glue
 * between the screen and the engine.
 *
 *   RecordRig.open(choice)       the microphone (chosen input and channel), the context at its native rate, the headphone player and
 *                                the soft monitor on the chosen output (`engine/recorder.ts`, `player.ts`, `monitor.ts`); `settle()`
 *                                waits until 1.5 s after opening (a stream's first half second can glitch upstream of the engine);
 *   rig.profile                  the calibrated profile of these devices at this rate, else the latency learned from a take moved
 *                                onto its notes (`engine/devices.ts` `learnedFor`), else the browser's latency hint (both undated);
 *                                `deviceProfile` the same for the practice page;
 *   headphoneSources(…)          what the headphones play: the score's other voices from the guide synth (the armed voice's own
 *                                guide only when asked), the recorded tracks (their playing take, dry; the armed track's own only
 *                                when asked), the click, the count-in, the reference tone — each with its level, or left out
 *                                (`HeadphoneLevels`, made from the singer's choice in `hearing.ts`);
 *   SessionPlayback              the record mode's transport driver: the same sources from the playhead, looped in a loop region;
 *                                its playhead is what is heard (the output latency the browser reports taken off);
 *   saveLanes(…)                 every lane of a finished take saved as a take (`store/takes.ts` `saveTake`, the lane id fixed by
 *                                `laneTakeId`), a punch written into the track's comp (`engine/transport.ts` `punchComp`), and only
 *                                then the take's chunks on this device deleted (`Capture.discard`, which also frees its lock).
 *
 * The guide voices are rendered once per voice, rate and A4; decoded takes are kept per take (resampled to the context's rate when
 * recorded at another). In free mode the click covers three minutes from the start of a take. Browser glue.
 */

import { timedNotes } from '../../../music/score/tempo';
import type { Score } from '../../../music/score/score';
import type { LibraryStore } from '../../../library/libraryStore';
import { resample } from '../../dsp/resample';
import { learnedFor, profileFor } from '../../engine/devices';
import { clickSource, countInSource, firstNoteFrom, guideSources, referenceSource, type MixSource } from '../../engine/headphoneMix';
import { SoftMonitor } from '../../engine/monitor';
import { HeadphonePlayer } from '../../engine/player';
import { Recorder } from '../../engine/recorder';
import type { FinishedTake } from '../../engine/takeRun';
import { outputDelayS, planTake, punchComp, sessionAt, type TakePlan } from '../../engine/transport';
import { studioIndex, type Doc } from '../../store/docs';
import type { CompSegment, DeviceProfile, SessionDoc, TakeDoc, TrackDoc } from '../../store/model';
import { updateTrack } from '../../store/sessions';
import { laneTakeId, loadTakeAudio, saveTake } from '../../store/takes';
import type { DeviceChoice } from '../devices/choice';
import type { LoopRegion, PlaybackDriver } from '../session/transport';
import { releaseTake } from './inFlight';
import { uncalibratedProfile } from './recordPlan';

/** How long after opening the input before a take's first sample, ms. */
const SETTLE_MS = 1500;
/** The click of a free session reaches this far from where a take or playback starts, s. */
const FREE_CLICK_S = 180;

/* -- the rig -------------------------------------------------------------------------------------------------------------------- */

/** Where a take's latency comes from: the calibration, a take moved onto its notes, or the browser's estimate. */
export type LatencySource = 'calibrated' | 'learned' | 'estimate';

/** The profile these devices record with at rate `sr`, and where its latency comes from (`hintMs`: the browser's estimate). */
export function deviceProfile(c: DeviceChoice, sr: number, hintMs: number): { readonly profile: DeviceProfile; readonly source: LatencySource } {
  const stored = profileFor(c.inputId, c.outputId, c.inputLabel, c.outputLabel)?.profile;
  if (stored !== undefined && stored.sampleRate === sr && stored.channel === c.channel) return { profile: stored, source: 'calibrated' };
  const learned = learnedFor(c.inputId, c.outputId, c.inputLabel, c.outputLabel);
  if (learned !== null && learned.sampleRate === sr) return { profile: uncalibratedProfile(c, sr, learned.latencyMs), source: 'learned' };
  return { profile: uncalibratedProfile(c, sr, hintMs), source: 'estimate' };
}

export class RecordRig {
  readonly player: HeadphonePlayer;
  readonly monitor: SoftMonitor;
  private readonly opened = performance.now();

  private constructor(readonly rec: Recorder, readonly choice: DeviceChoice) {
    this.player = new HeadphonePlayer(rec.ctx, rec.out);
    this.monitor = new SoftMonitor(rec, choice.channel);
  }

  /** Open it from a click (the context must be allowed to start). */
  static async open(choice: DeviceChoice, path?: 'sab' | 'port'): Promise<RecordRig> {
    const rec = await Recorder.open({ inputId: choice.inputId, channels: [choice.channel], outputId: choice.outputId, ...(path === undefined ? {} : { path }) });
    return new RecordRig(rec, choice);
  }

  get sr(): number { return this.rec.sr; }

  /** The calibrated profile of these devices at this rate; otherwise a learned latency or the browser's latency hint, undated. */
  get profile(): DeviceProfile {
    return deviceProfile(this.choice, this.sr, this.rec.latencyHintMs()).profile;
  }

  /** Where `profile`'s latency comes from. */
  get latencySource(): LatencySource {
    return deviceProfile(this.choice, this.sr, this.rec.latencyHintMs()).source;
  }

  /** Resolves 1.5 s after the input was opened. */
  settle(): Promise<void> {
    const wait = SETTLE_MS - (performance.now() - this.opened);
    return wait > 0 ? new Promise((r) => setTimeout(r, wait)) : Promise.resolve();
  }

  async close(): Promise<void> {
    this.monitor.dispose();
    this.player.dispose();
    await this.rec.close();
  }
}

/* -- what the headphones play -------------------------------------------------------------------------------------------------- */

export interface HeadphoneLevels {
  /** The score's other voices, dB (null: not heard). */
  readonly guideDb: number | null;
  /** The armed voice's own guide (null: off). */
  readonly ownGuideDb: number | null;
  /** The other tracks already recorded, dB (null: not heard; a recorded voice is then heard as its guide, if guides are on). */
  readonly tracksDb: number | null;
  /** The armed track's own playing take, dB (null: off). */
  readonly ownTakeDb: number | null;
  /** A reference tone before the count-in. */
  readonly reference: boolean;
}

export const DEFAULT_LEVELS: HeadphoneLevels = { guideDb: -12, ownGuideDb: null, tracksDb: -6, ownTakeDb: null, reference: false };

const guides = new WeakMap<Score, Map<string, MixSource>>();

/** The guide synth of one voice (rendered once per score, voice, rate and A4). */
function guideOf(score: Score, part: { readonly partId: string; readonly voice: string }, sr: number, a4: number): MixSource {
  let byKey = guides.get(score);
  if (byKey === undefined) { byKey = new Map(); guides.set(score, byKey); }
  const key = `${part.partId}/${part.voice}@${sr}:${a4}`;
  let s = byKey.get(key);
  if (s === undefined) {
    s = guideSources(score, [{ partId: part.partId, voice: part.voice, levelDb: 0, pan: 0 }], sr, { a4 })[0]!;
    byKey.set(key, s);
  }
  return s;
}

const decoded = new Map<string, Promise<Float32Array[]>>();

/** A take's audio at the rate `sr` (decoded once per take and rate). */
export function takeAt(store: LibraryStore, take: Doc<TakeDoc>, sr: number): Promise<Float32Array[]> {
  const key = `${take.id}@${sr}`;
  let p = decoded.get(key);
  if (p === undefined) {
    p = loadTakeAudio(store, take.doc).then((a) => (a.sr === sr ? a.channels : a.channels.map((x) => resample(x, a.sr, sr))));
    p.catch(() => decoded.delete(key));
    decoded.set(key, p);
  }
  return p;
}

/** The take a track plays: its active one, else the first segment of its comp, else its newest. */
export function playingTake(store: LibraryStore, track: Doc<TrackDoc>): Doc<TakeDoc> | null {
  const index = studioIndex(store);
  const id = track.doc.active ?? track.doc.comp?.segments[0]?.take ?? track.doc.takes[track.doc.takes.length - 1];
  return id === undefined ? null : index.takes.get(id) ?? null;
}

/** Spread the guide voices over the stereo field (−0.6 … 0.6). Pure. */
const panOf = (i: number, n: number): number => (n <= 1 ? 0 : -0.6 + (1.2 * i) / (n - 1));

interface SourceInput {
  readonly store: LibraryStore;
  readonly session: SessionDoc;
  readonly tracks: readonly Doc<TrackDoc>[];
  /** The session's score (null in free mode or while unreadable) and its time line (the free meter's bars without one). */
  readonly score: Score | null;
  readonly timeline: Score;
  /** The track being recorded (null: playback, every voice and track sounds). */
  readonly armed: string | null;
  readonly sr: number;
  readonly levels: HeadphoneLevels;
  readonly metronome: boolean;
  /** Session time the sound starts at (the click is rendered from there). */
  readonly from: number;
  readonly end: number;
  /** A take's plan: the count-in and the reference tone are added. */
  readonly plan?: TakePlan;
  /** Play only this take (a lane's play button). */
  readonly solo?: Doc<TakeDoc>;
}

/** Every source of the headphone mix for a take or for playback. */
export async function headphoneSources(o: SourceInput): Promise<MixSource[]> {
  const out: MixSource[] = [];
  const { session, score, sr, levels } = o;
  const a4 = session.settings.a4;
  if (o.solo !== undefined) {
    out.push({ id: `take:${o.solo.id}`, kind: 'track', at: o.solo.doc.at, levelDb: 0, pan: 0, audio: await takeAt(o.store, o.solo, sr) });
    return out;
  }
  const armedTrack = o.armed === null ? undefined : o.tracks.find((x) => x.id === o.armed);
  if (score !== null) {
    const voiced = o.tracks.filter((x) => x.doc.part !== undefined && x.doc.role !== 'double');
    for (const [i, x] of voiced.entries()) {
      const own = armedTrack?.doc.part !== undefined && armedTrack.doc.part.partId === x.doc.part!.partId && armedTrack.doc.part.voice === x.doc.part!.voice;
      const db = own ? levels.ownGuideDb : levels.guideDb;
      if (db === null) continue;
      /* A recorded voice is heard as itself, not as its guide (during playback, and while another voice records) — unless the
         recorded tracks are switched off: then its guide stands in for it. */
      if (!own && levels.tracksDb !== null && playingTake(o.store, x) !== null) continue;
      const g = guideOf(score, x.doc.part!, sr, a4);
      out.push({ ...g, id: `guide:${x.id}`, levelDb: db, pan: panOf(i, voiced.length) });
    }
  }
  for (const [i, x] of o.tracks.entries()) {
    /* The armed track's own take only when asked ("my earlier take"): it is the take being replaced. */
    const db = x.id === o.armed ? levels.ownTakeDb : levels.tracksDb;
    if (db === null) continue;
    const take = playingTake(o.store, x);
    if (take === null) continue;
    try {
      out.push({ id: `track:${x.id}`, kind: 'track', at: take.doc.at, levelDb: db, pan: panOf(i, o.tracks.length) * 0.5, audio: await takeAt(o.store, take, sr) });
    } catch {
      /* An unreadable take is left out of the headphones; the lane says so when it is played. */
    }
  }
  const clickTo = Number.isFinite(o.end) ? o.end : o.from + FREE_CLICK_S;
  const settings = { click: { ...session.settings.click, on: o.metronome } };
  if (clickTo > o.from) out.push(clickSource(o.timeline, sr, Math.max(0, o.from), clickTo, settings));
  if (o.plan !== undefined) {
    const ci = countInSource(o.timeline, session.settings.countInBars, sr, o.plan, { click: { ...session.settings.click, on: true } });
    if (ci !== null) out.push(ci);
    if (levels.reference && score !== null && armedTrack?.doc.part !== undefined) {
      const first = firstNoteFrom(timedNotes(score, armedTrack.doc.part.partId, armedTrack.doc.part.voice), o.plan.playFrom);
      const ref = first === null ? null : referenceSource(first.midi, sr, o.plan, a4);
      if (ref !== null) out.push(ref);
    }
  }
  return out;
}

/** The session time where the last source ends (Infinity when nothing ends: a free session without audio). Pure. */
export function sourcesEnd(sources: readonly MixSource[], sr: number, fallback: number): number {
  let end = 0;
  for (const s of sources) if (s.kind !== 'click') end = Math.max(end, s.at + (s.audio[0]?.length ?? 0) / sr);
  return end > 0 ? Math.max(end, Number.isFinite(fallback) ? fallback : 0) : fallback;
}

/* -- playback (the transport driver) -------------------------------------------------------------------------------------------- */

/** Plays on the rig's context when it is open (the chosen headphones), else on a context of its own. */
export class SessionPlayback implements PlaybackDriver {
  private player: HeadphonePlayer | null = null;
  private playerCtx: AudioContext | null = null;
  private clock: (() => number | null) | null = null;
  private own: AudioContext | null = null;

  constructor(private readonly where: () => { readonly ctx: AudioContext; readonly out: AudioNode } | null, private readonly sources: (from: number, sr: number) => Promise<{ readonly list: MixSource[]; readonly end: number }>) {}

  private place(): { ctx: AudioContext; out: AudioNode } {
    const rig = this.where();
    if (rig !== null) return { ctx: rig.ctx, out: rig.out };
    this.own ??= new AudioContext({ latencyHint: 'interactive' });
    return { ctx: this.own, out: this.own.destination };
  }

  async start(from: number, loop: LoopRegion | null): Promise<void> {
    const { ctx, out } = this.place();
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    if (this.player === null || this.playerCtx !== ctx) {
      this.player?.dispose();
      this.player = new HeadphonePlayer(ctx, out);
      this.playerCtx = ctx;
    }
    const { list, end } = await this.sources(loop?.from ?? from, ctx.sampleRate);
    const player = this.player;
    player.setSources(list);
    const t0 = ctx.currentTime + 0.08;
    if (loop !== null) {
      const plan = planTake({ from: loop.from, to: loop.to, end: loop.to, preRollS: 0, countInS: 0, cycle: true });
      player.playPlan(plan, t0);
      /* Into the loop where the playhead stood: the plan starts at the loop's start. */
      this.clock = () => sessionAt(plan, ctx.currentTime - t0 - outputDelayS(ctx)).session;
      return;
    }
    player.play(from, t0);
    this.clock = () => {
      const t = from + Math.max(0, ctx.currentTime - t0 - outputDelayS(ctx));
      return t >= end ? null : t;
    };
  }

  stop(): void {
    this.player?.stop();
    this.clock = null;
  }

  now(): number | null {
    return this.clock === null ? null : this.clock();
  }

  dispose(): void {
    this.stop();
    this.player?.dispose();
    this.player = null;
    void this.own?.close().catch(() => undefined);
    this.own = null;
  }
}

/* -- saving a finished take ------------------------------------------------------------------------------------------------------ */

export interface SavedLane {
  readonly id: string;
  readonly pass: number;
  readonly at: number;
  readonly channels: Float32Array[];
  readonly bleed: FinishedTake['lanes'][number]['bleed'];
}

/** Every lane of a finished take as a take of the track; a punch goes into the track's comp. Then the chunks are deleted. */
export async function saveLanes(store: LibraryStore, rig: RecordRig, fin: FinishedTake, o: {
  readonly sessionId: string;
  readonly trackId: string;
  readonly profile: DeviceProfile;
  readonly plan: TakePlan;
  /** False: what the track plays stays as it is (a retake is only a proposal). */
  readonly activate?: boolean;
  readonly onProgress?: (done: number, total: number) => void;
}): Promise<SavedLane[]> {
  const take = fin.take;
  const saved: SavedLane[] = [];
  const lanes = fin.lanes.filter((l) => l.lane.length > 0);
  try {
    for (const [i, lane] of lanes.entries()) {
      const id = laneTakeId(take.takeId, lane.lane.pass);
      await saveTake(store, {
        id, session: o.sessionId, track: o.trackId, channels: lane.channels, sr: take.sr, at: lane.lane.at,
        latencyMs: take.latencyMs, driftPpm: take.driftPpm, device: o.profile,
        ...(lanes.length === 1 ? { peakDb: take.peakDb, clipped: take.clipped } : {}),
        ...(lane.bleed === null ? {} : { bleed: { correlation: lane.bleed.correlation, removed: false } })
      }, {
        ...(o.plan.punch !== null || o.activate === false ? { activate: false } : lanes.length > 1 ? {} : { activate: true }),
        onProgress: (done, total) => o.onProgress?.(i * total + done, lanes.length * total)
      });
      saved.push({ id, pass: lane.lane.pass, at: lane.lane.at, channels: lane.channels, bleed: lane.bleed });
    }
    const punch = o.plan.punch;
    const first = saved[0];
    if (punch !== null && first !== undefined) {
      const index = studioIndex(store);
      const track = index.tracks.get(o.trackId);
      if (track !== undefined) {
        await updateTrack(store, o.trackId, { comp: { segments: punchComp(compBase(store, track, first.id), first.id, punch.from, punch.to, punch.fadeMs), auto: false } });
      }
    }
  } finally {
    if (saved.length === lanes.length) {
      /* Sealed in the studio: the plaintext chunks on this device go (a failure leaves them to the recovery, which only discards). */
      await rig.rec.capture.discard(take.takeId).catch(() => undefined);
    }
    releaseTake(take.takeId);
  }
  return saved;
}

/** The segments a punch cuts into: the track's comp, else its playing take whole. */
function compBase(store: LibraryStore, track: Doc<TrackDoc>, punched: string): CompSegment[] {
  if (track.doc.comp !== undefined) return [...track.doc.comp.segments];
  const take = playingTake(store, track);
  if (take === null || take.id === punched) return [];
  return [{ take: take.id, from: take.doc.at, to: take.doc.at + take.doc.samples / take.doc.sampleRate, fadeMs: 10 }];
}
