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
 *
 * The guide voices are rendered once per voice, rate and A4; decoded takes are kept per take (resampled to the context's rate when
 * recorded at another). In free mode the click covers three minutes from the start of a take. Browser glue.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import type { Score } from '../../../music/score/score';
import type { LibraryStore } from '../../../library/libraryStore';
import { resample } from '../../dsp/resample';
import { learnedFor, profileFor } from '../../engine/devices';
import { clickSource, countInSource, firstNoteFrom, guideSources, referenceSource, type MixSource } from '../../engine/headphoneMix';
import { SoftMonitor } from '../../engine/monitor';
import { HeadphonePlayer } from '../../engine/player';
import { Recorder } from '../../engine/recorder';
import { outputDelayS, planTake, sessionAt, type TakePlan } from '../../engine/transport';
import { studioIndex, type Doc } from '../../store/docs';
import { targetsOf } from '../../analysis/inputs';
import { againstOf, sungAs } from '../../store/sung';
import type { DeviceProfile, SessionDoc, SungAs, TakeDoc, TrackDoc } from '../../store/model';
import { loadTakeAudio } from '../../store/takes';
import type { DeviceChoice } from '../devices/choice';
import type { LoopRegion, PlaybackDriver } from '../session/transport';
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
function guideOf(score: Score, sung: SungAs & { readonly part: NonNullable<SungAs['part']> }, sr: number, a4: number): MixSource {
  let byKey = guides.get(score);
  if (byKey === undefined) { byKey = new Map(); guides.set(score, byKey); }
  const { part, transpose = 0 } = sung, key = `${againstOf(sung)}@${sr}:${a4}`;
  let s = byKey.get(key);
  if (s === undefined) {
    s = guideSources(score, [{ partId: part.partId, voice: part.voice, levelDb: 0, pan: 0, transpose }], sr, { a4 })[0]!;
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

/** A finished voice of the base that is heard (`session/baseVoices.ts`). */
export interface BaseSource {
  readonly id: string;
  readonly part?: NonNullable<TrackDoc['part']>;
  readonly sound: (sr: number) => Promise<{ readonly audio: Float32Array; readonly at: number }>;
}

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
  /** Play only this take (a lane's play button), or only this voice of the base. */
  readonly solo?: Doc<TakeDoc> | BaseSource;
  /** Finished voices of the base heard with the session's own. */
  readonly base?: readonly BaseSource[];
}

const sameVoice = (a: Pick<TrackDoc, 'part'>, b: Pick<TrackDoc, 'part'>): boolean => a.part !== undefined && b.part !== undefined && a.part.partId === b.part.partId && a.part.voice === b.part.voice;
/** Another row of the same written voice, neither of them a double. Pure. */
export const otherSinger = (a: TrackDoc, b: TrackDoc): boolean => sameVoice(a, b) && a.role !== 'double' && b.role !== 'double';

const mono = (s: { readonly audio: Float32Array; readonly at: number }) => ({ at: s.at, audio: [s.audio] });

/** Every source of the headphone mix for a take or for playback. */
export async function headphoneSources(o: SourceInput): Promise<MixSource[]> {
  const out: MixSource[] = [];
  const { session, score, sr, levels } = o;
  const a4 = session.settings.a4;
  if (o.solo !== undefined && 'sound' in o.solo) {
    out.push({ id: o.solo.id, kind: 'track', levelDb: 0, pan: 0, ...mono(await o.solo.sound(sr)) });
    return out;
  }
  if (o.solo !== undefined) {
    out.push({ id: `take:${o.solo.id}`, kind: 'track', at: o.solo.doc.at, levelDb: 0, pan: 0, audio: await takeAt(o.store, o.solo, sr) });
    return out;
  }
  const armedTrack = o.armed === null ? undefined : o.tracks.find((x) => x.id === o.armed);
  /* A voice of the base that is sung now would only lie on the singer, as another row of it would. */
  const base = levels.tracksDb === null ? [] : (o.base ?? []).filter((b) => armedTrack === undefined || !sameVoice(armedTrack.doc, b));
  if (score !== null) {
    /* One guide per written voice, in the octave of the row it stands for: the armed row's own, else its first row. */
    const voiced = o.tracks.filter((x, i) => x.doc.part !== undefined && x.doc.role !== 'double' && o.tracks.findIndex((y) => y.doc.role !== 'double' && sameVoice(x.doc, y.doc)) === i);
    for (const [i, x] of voiced.entries()) {
      const own = armedTrack !== undefined && sameVoice(armedTrack.doc, x.doc);
      const db = own ? levels.ownGuideDb : levels.guideDb;
      if (db === null) continue;
      /* A recorded voice is heard as itself, not as its guide (during playback, and while another voice records) — unless the
         recorded tracks are switched off: then its guide stands in for it. */
      if (!own && levels.tracksDb !== null && (o.tracks.some((y) => sameVoice(x.doc, y.doc) && playingTake(o.store, y) !== null) || base.some((b) => sameVoice(x.doc, b)))) continue;
      const g = guideOf(score, { part: x.doc.part!, transpose: (own ? armedTrack : x).doc.transpose ?? 0 }, sr, a4);
      out.push({ ...g, id: `guide:${x.id}`, levelDb: db, pan: panOf(i, voiced.length) });
    }
  }
  for (const [i, x] of o.tracks.entries()) {
    /* The armed track's own take only when asked ("my earlier take"): it is the take being replaced. */
    const db = x.id === o.armed ? levels.ownTakeDb : levels.tracksDb;
    /* Another singer of the voice that is sung now would only lie on it (a double is meant to). */
    if (db === null || (armedTrack !== undefined && x.id !== o.armed && otherSinger(armedTrack.doc, x.doc))) continue;
    const take = playingTake(o.store, x);
    if (take === null) continue;
    try {
      out.push({ id: `track:${x.id}`, kind: 'track', at: take.doc.at, levelDb: db, pan: panOf(i, o.tracks.length) * 0.5, audio: await takeAt(o.store, take, sr) });
    } catch {
      /* An unreadable take is left out of the headphones; the lane says so when it is played. */
    }
  }
  for (const [i, b] of base.entries()) {
    /* One that cannot be loaded now is left out, as an unreadable take is. */
    const s = await b.sound(sr).catch(() => null);
    if (s !== null) out.push({ id: b.id, kind: 'track', levelDb: levels.tracksDb!, pan: panOf(i, base.length) * -0.5, ...mono(s) });
  }
  const clickTo = Number.isFinite(o.end) ? o.end : o.from + FREE_CLICK_S;
  const settings = { click: { ...session.settings.click, on: o.metronome } };
  if (clickTo > o.from) out.push(clickSource(o.timeline, sr, Math.max(0, o.from), clickTo, settings));
  if (o.plan !== undefined) {
    const ci = countInSource(o.timeline, session.settings.countInBars, sr, o.plan, { click: { ...session.settings.click, on: true } });
    if (ci !== null) out.push(ci);
    if (levels.reference && score !== null && armedTrack?.doc.part !== undefined) {
      const first = firstNoteFrom(targetsOf(score, sungAs(armedTrack.doc)), o.plan.playFrom);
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

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  decoded.clear();
});
