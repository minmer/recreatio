/**
 * 2026-12-27 — KEEP IT OR THROW IT AWAY (documentation/CANTORIUM.md "Keep or discard"): every new recording waits here until the singer says
 * so. It is heard and judged at once (`store/drafts.ts`), but it lies only on this device; "keep" is written down first and uploads it
 * then, "discard" can be taken back for `BACK_S`, after which its sound and its measurements are gone. Nothing decides by itself.
 *   register(…)    a finished recording waits for its decision (its chunks stay on the device);
 *   restore(…)     what a closed tab left: undecided ones wait again, kept ones are uploaded, discarded ones go when their time is over;
 *   keep / discard / takeBack   by lane (a cycle has one per pass).
 * Module state of the tab over the device's recording folder. Browser glue.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useSyncExternalStore } from 'react';
import type { LibraryStore } from '../../../library/libraryStore';
import type { TakeAbout, ChunkStore } from '../../engine/chunks';
import { readJournal } from '../../engine/chunks';
import { BACK_S, isOver, readDecisions, readTold, silence, writeDecisions, writeTold, type Decision } from '../../engine/decisions';
import type { MixSource } from '../../engine/headphoneMix';
import { recoveryStores } from '../../engine/opfs';
import { discardTake, findTakes, lanesOfTake, recoverTake, type RecordedTake } from '../../engine/recovery';
import type { FinishedLane } from '../../engine/takeRun';
import { punchComp } from '../../engine/transport';
import { EMPTY_EDITS } from '../../dsp/types';
import { studioIndex } from '../../store/docs';
import { addDraft, draftFile, dropDraft, isDraft, tellDraft } from '../../store/drafts';
import type { CompSegment, DeviceProfile, SungAs } from '../../store/model';
import { updateTrack } from '../../store/sessions';
import { sameSung, sungAs, sungOf } from '../../store/sung';
import { laneTakeId, saveTake } from '../../store/takes';
import { analyseInBackground, forgetAnalysis, keepAnalysis } from '../session/analyse';
import { takeInFlight } from './inFlight';
import { uncalibratedProfile } from './recordPlan';

/** `waiting`: kept, and uploaded as soon as that works. */
type LaneState = 'open' | 'saving' | 'waiting' | 'kept' | 'discarded';

export interface UndecidedLane {
  /** The id it has as a take. */
  readonly id: string;
  readonly pass: number;
  readonly at: number;
  readonly channels: Float32Array[];
  readonly bleed: FinishedLane['bleed'];
  readonly state: LaneState;
  /** When a discarded one can no longer be taken back (ms). */
  readonly until: number | null;
  /** 0–1 while it is saved. */
  readonly done: number;
  readonly error?: unknown;
}

export interface Undecided {
  readonly takeId: string;
  readonly session: string;
  readonly track: string;
  readonly take: RecordedTake;
  readonly profile: DeviceProfile;
  readonly about: TakeAbout;
  /** What the headphones played (this tab only). */
  readonly sources: readonly MixSource[];
  readonly lanes: readonly UndecidedLane[];
}

let groups: readonly Undecided[] = [];
const listeners = new Set<() => void>();
const spans = new Map<string, { readonly start: number; readonly frames: number }>();
function set(next: readonly Undecided[]): void { groups = next; for (const fn of [...listeners]) fn(); schedule(); }
const change = (id: string, patch: Partial<UndecidedLane>): void => set(groups.map((g) => (g.lanes.some((l) => l.id === id) ? { ...g, lanes: g.lanes.map((l) => (l.id === id ? { ...l, ...patch } : l)) } : g)));
const groupOf = (id: string): Undecided | undefined => groups.find((g) => g.lanes.some((l) => l.id === id));

const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const undecidedNow = (): readonly Undecided[] => groups;
/** The recordings of this tab that wait (the newest first), and those that can still be taken back. */
export const useUndecided = (): readonly Undecided[] => useSyncExternalStore(subscribe, undecidedNow, undecidedNow);
export const undecidedOf = (takeId: string): Undecided | null => groups.find((g) => g.takeId === takeId) ?? null;

/** Every store of this device that holds something of the recording. */
async function holding(takeId: string): Promise<ChunkStore[]> {
  const out: ChunkStore[] = [];
  for (const s of await recoveryStores()) if ((await readJournal(s, takeId).catch(() => null)) !== null) out.push(s);
  return out;
}

/** The decisions of a recording, written beside its sound before anything else happens. */
async function write(takeId: string, lanes: readonly UndecidedLane[], say: Decision | null): Promise<void> {
  for (const s of await holding(takeId)) {
    const next: Record<string, Decision> = { ...await readDecisions(s, takeId) };
    for (const l of lanes) if (say === null) delete next[String(l.pass)]; else next[String(l.pass)] = say;
    await writeDecisions(s, takeId, next);
  }
}

const removeChunks = async (takeId: string): Promise<void> => { for (const s of await holding(takeId)) await discardTake(s, takeId).catch(() => undefined); };

/** Everything of a recording is decided and done: its folder on this device goes. */
async function settle(takeId: string): Promise<void> {
  const g = undecidedOf(takeId);
  if (g === null || g.lanes.some((l) => l.state !== 'kept')) return;
  set(groups.filter((x) => x.takeId !== takeId));
  await removeChunks(takeId);
}

/* -- a new recording --------------------------------------------------------------------------------------------------------------- */

function add(store: LibraryStore, g: Omit<Undecided, 'lanes'>, lanes: readonly { readonly lane: FinishedLane['lane']; readonly channels: Float32Array[]; readonly bleed: FinishedLane['bleed']; readonly decision?: Decision }[]): Undecided {
  const { take } = g, one = lanes.length === 1;
  const made: UndecidedLane[] = lanes.map(({ lane, channels, bleed, decision }) => {
    const id = laneTakeId(g.takeId, lane.pass);
    spans.set(id, { start: lane.start, frames: lane.length });
    addDraft(id, {
      v: 1, session: g.session, track: g.track, sampleRate: take.sr, samples: channels[0]?.length ?? 0, bits: 24, at: lane.at, latencyMs: take.latencyMs, driftPpm: take.driftPpm,
      device: g.profile, peakDb: one ? take.peakDb : 0, clipped: one && take.clipped, recordedAt: take.journal.started, edits: EMPTY_EDITS, accepted: [], rejected: [],
      ...(g.about.sung === undefined ? {} : { sung: g.about.sung })
    }, channels);
    return {
      id, pass: lane.pass, at: lane.at, channels, bleed, state: decision === undefined ? 'open' : decision.say === 'keep' ? 'waiting' : 'discarded',
      until: decision?.say === 'discard' ? Date.parse(decision.at) + BACK_S * 1000 : null, done: 0
    };
  });
  const whole: Undecided = { ...g, lanes: made };
  set([whole, ...groups.filter((x) => x.takeId !== g.takeId)]);
  for (const l of made) if (l.state !== 'discarded') analyseInBackground(store, l.id);
  return whole;
}

/** A FINISHED RECORDING waits for its decision; null: nothing was recorded. */
export function register(store: LibraryStore, fin: { readonly take: RecordedTake; readonly lanes: readonly FinishedLane[] }, o: { readonly session: string; readonly track: string; readonly profile: DeviceProfile; readonly sources: readonly MixSource[] }): Undecided | null {
  const lanes = fin.lanes.filter((l) => l.lane.length > 0);
  if (lanes.length === 0) { void removeChunks(fin.take.takeId); return null; }
  return add(store, { takeId: fin.take.takeId, session: o.session, track: o.track, take: fin.take, profile: o.profile, about: fin.take.journal.about ?? {}, sources: o.sources }, lanes);
}

/* -- the decision -------------------------------------------------------------------------------------------------------------------- */

/** The segments a punch cuts into: the track's comp, else its playing take whole; null: what plays was sung as something else, and the
 *  app never joins the two. */
function compBase(store: LibraryStore, trackId: string, punched: string): CompSegment[] | null {
  const segments = playsNow(store, trackId, punched), { takes, tracks } = studioIndex(store), mine = takes.get(punched)?.doc, track = tracks.get(trackId)?.doc;
  return mine === undefined || track === undefined || segments.every((s) => { const x = takes.get(s.take)?.doc; return x === undefined || sameSung(sungOf(x, track), sungOf(mine, track)); }) ? segments : null;
}
function playsNow(store: LibraryStore, trackId: string, punched: string): CompSegment[] {
  const index = studioIndex(store), track = index.tracks.get(trackId)?.doc;
  if (track?.comp !== undefined) return [...track.comp.segments];
  const id = track?.active ?? track?.takes.filter((x) => x !== punched).pop(), take = id === undefined ? undefined : index.takes.get(id)?.doc;
  return id === undefined || take === undefined || id === punched ? [] : [{ take: id, from: take.at, to: take.at + take.samples / take.sampleRate, fadeMs: 10 }];
}

async function upload(store: LibraryStore, g: Undecided, l: UndecidedLane): Promise<boolean> {
  const { take } = g, punch = take.journal.plan?.plan.punch ?? null, words = g.about.words !== undefined;
  change(l.id, { state: 'saving', done: 0, error: undefined });
  try {
    const file = isDraft(l.id) ? await draftFile(l.id) : undefined;
    await saveTake(store, {
      id: l.id, session: g.session, track: g.track, channels: l.channels, sr: take.sr, at: l.at, latencyMs: take.latencyMs, driftPpm: take.driftPpm, device: g.profile,
      ...(file === undefined ? {} : { file }), ...(g.about.sung === undefined ? {} : { sung: g.about.sung }), recordedAt: take.journal.started,
      ...(g.lanes.length === 1 ? { peakDb: take.peakDb, clipped: take.clipped } : {}), ...(l.bleed === null ? {} : { bleed: { correlation: l.bleed.correlation, removed: false } })
    }, {
      ...(punch !== null || words ? { activate: false } : g.lanes.length > 1 ? {} : { activate: true }),
      onProgress: (done, total) => change(l.id, { done: total > 0 ? done / total : 0 })
    });
  } catch (error) {
    change(l.id, { state: 'waiting', error });
    return false;
  }
  if (punch !== null && !words && l.pass === 0 && studioIndex(store).tracks.has(g.track)) {
    const base = compBase(store, g.track, l.id);
    if (base !== null) await updateTrack(store, g.track, { comp: { segments: punchComp(base, l.id, punch.from, punch.to, punch.fadeMs), auto: false } }).catch(() => undefined);
  }
  keepAnalysis(store, l.id);
  dropDraft(l.id);
  change(l.id, { state: 'kept', done: 1 });
  return true;
}

/** KEEP these lanes: written down on this device first, then uploaded. Gives the ids that are in the studio now. */
export async function keep(store: LibraryStore, ids: readonly string[]): Promise<string[]> {
  const out: string[] = [], touched = new Set<string>();
  for (const id of ids) {
    const g = groupOf(id), l = g?.lanes.find((x) => x.id === id);
    if (g === undefined || l === undefined || l.state === 'saving' || l.state === 'discarded') continue;
    if (l.state === 'kept') { out.push(id); continue; }
    if (l.state === 'open') { change(id, { state: 'saving', done: 0 }); await write(g.takeId, [l], { say: 'keep', at: new Date().toISOString() }); }
    if (await upload(store, g, l)) out.push(id);
    touched.add(g.takeId);
  }
  for (const takeId of touched) await settle(takeId);
  return out;
}

/** WHAT IT WAS SUNG AS, corrected before the decision: it is measured again against that. */
export async function tell(store: LibraryStore, id: string, patch: Partial<SungAs>): Promise<void> {
  const g = groupOf(id), track = g === undefined ? undefined : studioIndex(store).tracks.get(g.track)?.doc;
  if (g === undefined || track === undefined) return;
  const sung: SungAs = { ...(g.about.sung ?? sungAs(track)), ...patch };
  for (const l of g.lanes) tellDraft(l.id, sung);
  set(groups.map((x) => (x.takeId === g.takeId ? { ...x, about: { ...x.about, sung } } : x)));
  for (const s of await holding(g.takeId)) await writeTold(s, g.takeId, sung);
}

export async function discard(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    const g = groupOf(id), l = g?.lanes.find((x) => x.id === id);
    if (g === undefined || l === undefined || l.state !== 'open') continue;
    const at = Date.now();
    change(id, { state: 'discarded', until: at + BACK_S * 1000 });
    await write(g.takeId, [l], { say: 'discard', at: new Date(at).toISOString() });
  }
}

export async function takeBack(id: string): Promise<void> {
  const g = groupOf(id), l = g?.lanes.find((x) => x.id === id);
  if (g === undefined || l === undefined || l.state !== 'discarded') return;
  change(id, { state: 'open', until: null });
  await write(g.takeId, [l], null);
}

/** The time to take it back is over: nothing of it remains. */
async function wipe(g: Undecided, l: UndecidedLane): Promise<void> {
  const rest = g.lanes.filter((x) => x.id !== l.id), span = spans.get(l.id);
  dropDraft(l.id);
  spans.delete(l.id);
  void forgetAnalysis(l.id);
  const last = rest.every((x) => x.state === 'kept');
  set(last ? groups.filter((x) => x.takeId !== g.takeId) : groups.map((x) => (x.takeId === g.takeId ? { ...x, lanes: rest } : x)));
  if (last) { await removeChunks(g.takeId); return; }
  for (const s of await holding(g.takeId)) {
    const j = await readJournal(s, g.takeId);
    if (j !== null && span !== undefined) await silence(s, j, span.start, span.frames);
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
function schedule(): void {
  if (timer !== null) { clearTimeout(timer); timer = null; }
  const next = Math.min(...groups.flatMap((g) => g.lanes.map((l) => l.until ?? Infinity)));
  if (!Number.isFinite(next)) return;
  timer = setTimeout(() => {
    timer = null;
    const t = Date.now();
    void (async () => { for (const g of [...groups]) for (const l of g.lanes) if (l.until !== null && l.until <= t) { const cur = undecidedOf(g.takeId); if (cur !== null) await wipe(cur, l).catch(() => undefined); } schedule(); })();
  }, Math.max(200, next - Date.now()));
}

/* -- after a closed tab --------------------------------------------------------------------------------------------------------------- */

/** What is still open of a recording on this device: null when nothing is (then its folder is already gone). */
export async function lookAt(store: LibraryStore, found: { readonly store: ChunkStore; readonly takeId: string }): Promise<{ readonly take: RecordedTake; readonly lanes: readonly { readonly lane: FinishedLane['lane']; readonly channels: Float32Array[]; readonly decision?: Decision }[] } | null> {
  const say = await readDecisions(found.store, found.takeId), t = Date.now(), { takes } = studioIndex(store);
  const take = await recoverTake(found);
  if (take === null) return null;
  const over: FinishedLane['lane'][] = [];
  const lanes = lanesOfTake(take).flatMap(({ lane, channels }) => {
    const d = say[String(lane.pass)];
    if (d !== undefined && isOver(d, t)) { over.push(lane); return []; }
    return takes.has(laneTakeId(found.takeId, lane.pass)) ? [] : [{ lane, channels, ...(d === undefined ? {} : { decision: d }) }];
  });
  if (lanes.length === 0) { await discardTake(found.store, found.takeId).catch(() => undefined); return null; }
  for (const l of over) await silence(found.store, take.journal, l.start, l.length).catch(() => undefined);
  return { take, lanes };
}

let restoring: Promise<void> = Promise.resolve();
/** What lies on this device for one session: undecided recordings wait again; kept ones go on into the account. */
export function restore(store: LibraryStore, session: string, canWrite: boolean): Promise<void> {
  restoring = restoring.then(async () => {
    for (const f of await findTakes(await recoveryStores())) {
      const j = f.journal, track = j?.track;
      if (j === null || j.session !== session || track === undefined || !studioIndex(store).tracks.has(track) || takeInFlight(f.takeId) || undecidedOf(f.takeId) !== null) continue;
      const left = await lookAt(store, f).catch(() => null);
      if (left === null) continue;
      const profile = j.device ?? uncalibratedProfile({ inputId: null, outputId: null, channel: j.inputChannels[0] ?? 0 }, left.take.sr, left.take.latencyMs);
      const told = await readTold(f.store, f.takeId);
      add(store, { takeId: f.takeId, session, track, take: left.take, profile, about: { ...j.about, sung: told ?? j.about?.sung ?? sungAs(studioIndex(store).tracks.get(track)!.doc) }, sources: [] }, left.lanes.map((l) => ({ ...l, bleed: null })));
    }
    if (canWrite) await resume(store, session);
  }).catch(() => undefined);
  return restoring;
}

/** Kept recordings that could not be uploaded yet. */
export async function resume(store: LibraryStore, session: string): Promise<void> {
  const ids = groups.filter((g) => g.session === session).flatMap((g) => g.lanes.filter((l) => l.state === 'waiting').map((l) => l.id));
  if (ids.length > 0) await keep(store, ids);
}

/** Saved or thrown away elsewhere (the studio's page). */
export function forget(takeId: string): void {
  const g = undecidedOf(takeId);
  if (g === null) return;
  for (const l of g.lanes) { dropDraft(l.id); spans.delete(l.id); }
  set(groups.filter((x) => x.takeId !== takeId));
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  spans.clear(); set([]); /* groups */
});
