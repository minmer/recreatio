/**
 * 2026-12-26 — ONE ROUND OF SINGING AGAIN (documentation/CANTORIUM.md "Control room"): the voice as it is now plays from a few bars
 * before the place and falls silent where the singer comes in; the others go on as chosen for the headphones; the recording begins
 * `REGIE.marginS` before the place and ends as much after it, by itself (`engine/transport.ts` `planRetake`, to the sample). The round is
 * saved as an ordinary take of the voice — a lane, with nothing put in its place. `playMelody` lets the written notes sound once
 * first. Browser glue over the record mode's rig.
 */

import type { Score } from '../../../music/score/score';
import { assembled } from '../../dsp/regie/versions';
import { REGIE } from '../../dsp/regie/constants';
import { guideSources, type MixSource } from '../../engine/headphoneMix';
import { startTake, type TakeRun } from '../../engine/takeRun';
import type { TakePlan } from '../../engine/transport';
import { studioIndex } from '../../store/docs';
import type { CompSegment } from '../../store/model';
import { sessionTracks } from '../../store/sessions';
import { loadHearing, takeLevels } from '../record/hearing';
import { holdTake, releaseTake } from '../record/inFlight';
import { headphoneSources, saveLanes, takeAt, type RecordRig } from '../record/rig';
import type { LibraryStore } from '../../../library/libraryStore';
import { roundPlan } from './roundPlan';

export interface RoundInput {
  readonly store: LibraryStore;
  readonly rig: RecordRig;
  readonly sessionId: string;
  readonly trackId: string;
  readonly score: Score | null;
  readonly timeline: Score;
  readonly end: number;
  readonly segments: readonly CompSegment[];
  readonly from: number;
  readonly to: number;
}

export interface Round {
  readonly run: TakeRun;
  readonly plan: TakePlan;
  readonly startAt: number;
  readonly latencyMs: number;
  /** The saved take. */
  readonly saved: Promise<string | null>;
}

const takeIdOf = (): string => crypto.randomUUID();
const FADE_S = 0.12;

/** The voice as it plays now, up to where the singer comes in, fading out there. */
async function voiceBefore(o: RoundInput, plan: TakePlan): Promise<MixSource | null> {
  const from = Math.max(0, plan.playFrom), sr = o.rig.sr, index = studioIndex(o.store);
  if (o.from - from < 0.3) return null;
  const held = new Map<string, { audio: Float32Array; sr: number; at: number }>();
  for (const s of o.segments) {
    const doc = index.takes.get(s.take);
    if (doc === undefined || s.to < from || s.from > o.from || held.has(s.take)) continue;
    const audio = (await takeAt(o.store, doc, sr))[0];
    if (audio !== undefined) held.set(s.take, { audio, sr, at: doc.doc.at });
  }
  const audio = assembled(o.segments, (id) => held.get(id) ?? null, from, o.from, sr), n = Math.min(audio.length, Math.round(FADE_S * sr));
  for (let i = 0; i < n; i += 1) audio[audio.length - n + i]! *= 1 - (i + 1) / n;
  return { id: 'before', kind: 'track', audio: [audio], at: from, levelDb: 0, pan: 0 };
}

export async function singRound(o: RoundInput): Promise<Round> {
  const session = studioIndex(o.store).sessions.get(o.sessionId)!.doc, rig = o.rig, profile = rig.profile;
  await rig.settle();
  const plan = roundPlan({ timeline: o.timeline, end: o.end, from: o.from, to: o.to, latencyS: profile.latencyMs / 1000, countInBars: session.settings.countInBars });
  const levels = { ...takeLevels(loadHearing()), ownTakeDb: null };
  const sources = await headphoneSources({
    store: o.store, session, tracks: sessionTracks(o.store, o.sessionId), score: o.score, timeline: o.timeline, armed: o.trackId, sr: rig.sr, levels,
    metronome: session.settings.click.on, from: Math.max(0, plan.playFrom), end: o.end, plan
  });
  const before = await voiceBefore(o, plan);
  rig.player.setSources(before === null ? sources : [...sources, before]);
  const takeId = takeIdOf();
  holdTake(takeId);
  let run: TakeRun;
  try {
    run = await startTake(rig.rec, rig.player, plan, { takeId, profile, live: { a4: session.settings.a4 }, session: o.sessionId, track: o.trackId });
  } catch (e) { releaseTake(takeId); throw e; }
  const saved = run.finished.then(async (fin) => {
    /* Stopped before the place was sung: nothing worth keeping. */
    if (fin.take.sr > 0 && (fin.lanes[0]?.lane.length ?? 0) / fin.take.sr < REGIE.marginS + 0.4) { await rig.rec.capture.discard(takeId).catch(() => undefined); releaseTake(takeId); return null; }
    const lanes = await saveLanes(o.store, rig, fin, { sessionId: o.sessionId, trackId: o.trackId, profile, plan, activate: false });
    return lanes[0]?.id ?? null;
  });
  return { run, plan, startAt: run.handle.startAt, latencyMs: profile.latencyMs, saved };
}

/** The written notes of the place, once; resolves when they have sounded (or `stopped`). */
export async function playMelody(o: RoundInput, stopped: () => boolean): Promise<void> {
  const part = studioIndex(o.store).tracks.get(o.trackId)?.doc.part, session = studioIndex(o.store).sessions.get(o.sessionId)?.doc;
  if (o.score === null || part === undefined || session === undefined) return;
  const { player, rec } = o.rig;
  player.setSources(guideSources(o.score, [{ partId: part.partId, voice: part.voice, levelDb: -9, pan: 0 }], o.rig.sr, { a4: session.settings.a4 }));
  const t0 = rec.ctx.currentTime + 0.1;
  player.play(Math.max(0, o.from), t0);
  while (!stopped() && rec.ctx.currentTime < t0 + (o.to - o.from) + 0.2) await new Promise((r) => setTimeout(r, 60));
  player.stop();
}
