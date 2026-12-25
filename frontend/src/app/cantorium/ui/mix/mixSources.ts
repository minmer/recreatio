/**
 * 2026-12-25 — WHAT GOES INTO EACH TRACK OF THE MIX (documentation/CANTORIUM.md "Mix"): the takes a track plays — the comp's
 * segments, else its active take — each decoded from the studio (`store/takes.ts`), CORRECTED when its edit list changes anything:
 * a finished render kept in the take's render cache (`store/renders.ts`; any tier of the same edits, the highest first), else a
 * final render asked of the caller's renderer (the editor's render client, `analysis/renderClient.ts` `renderFinal`), else the raw
 * take, said so (`state`). The mixer loads every track without new renders first (it plays at once), then with them. With each take
 * its analysis from the cache (`store/analysisCache.ts`, of the main thread's `ANALYSIS_VERSION`): breaths, the corrected pitch for
 * the bass's sub-octave layer and the VP hits. The session's room tone goes along for the denoiser. `takeInput` is one take alone
 * (at 0 s), for the export of takes. Browser glue (it reads the store).
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { ANALYSIS_VERSION, type TakeAnalysis, type Tier } from '../../dsp/types';
import { isEmpty } from '../../dsp/editList';
import { loadAnalysis } from '../../store/analysisCache';
import { loadRoomTone, loadTakeAudio } from '../../store/takes';
import { loadRender, renderKey } from '../../store/renders';
import type { Doc } from '../../store/docs';
import type { SessionDoc, TakeDoc, TrackDoc } from '../../store/model';
import { monoOf, type PlacedAnalysis, type TrackPiece } from './mixAudio';
import type { TrackInput } from './mixEngine';

/** How the track's audio was made: every take as recorded (no edits), corrected, or (some) edits not rendered — the raw take plays. */
export type SourceState = 'raw' | 'corrected' | 'unrendered' | 'empty';

/** A final render of a take's edits from elsewhere (the editor's render client); `null` when it cannot. */
export type FinalRenderer = (takeId: string) => Promise<{ readonly audio: Float32Array; readonly sr: number } | null>;

interface TrackSource {
  readonly track: string;
  readonly input: TrackInput;
  readonly state: SourceState;
  /** Takes the track plays. */
  readonly takes: readonly string[];
  /** Takes whose audio could not be opened (left out). */
  readonly failed: readonly string[];
}

type RoomTone = { readonly audio: Float32Array; readonly sr: number } | null;

const TIER_ORDER: readonly Tier[] = ['C', 'B', 'A'];

/** The takes a track plays and where: the comp's segments, else the active take whole. */
export function playedTakes(track: TrackDoc): { readonly take: string; readonly from?: number; readonly to?: number; readonly fadeMs?: number }[] {
  if (track.comp !== undefined && track.comp.segments.length > 0) {
    return track.comp.segments.map((s) => ({ take: s.take, from: s.from, to: s.to, fadeMs: s.fadeMs }));
  }
  return track.active === undefined ? [] : [{ take: track.active }];
}

/** A kept render of exactly these edits (any tier, the highest first), or null. */
async function keptRender(store: LibraryStore, take: TakeDoc): Promise<Float32Array | null> {
  for (const tier of TIER_ORDER) {
    const r = await loadRender(store, take, renderKey(take.edits, tier, ANALYSIS_VERSION));
    if (r !== null && r.sr === take.sampleRate) return monoOf(r.channels);
  }
  return null;
}

/** The pitch corrections of a take's notes (take seconds), for the sub-octave layer. */
function offsetsOf(take: TakeDoc, analysis: TakeAnalysis): { from: number; to: number; cents: number }[] {
  const out: { from: number; to: number; cents: number }[] = [];
  for (const n of analysis.align.notes) {
    const c = take.edits.notes[n.id]?.centerOffsetCents;
    if (c !== undefined && c !== 0) out.push({ from: n.pre, to: n.end, cents: c });
  }
  return out;
}

interface OpenedTake {
  readonly audio: Float32Array;
  readonly sr: number;
  readonly analysis: TakeAnalysis | null;
  /** Its edit list changes something. */
  readonly edited: boolean;
  /** The edits are in the audio. */
  readonly corrected: boolean;
}

/** One take's audio (corrected where a render is kept or can be made) and its analysis. */
async function openTake(store: LibraryStore, take: Doc<TakeDoc>, render?: FinalRenderer): Promise<OpenedTake> {
  const raw = await loadTakeAudio(store, take.doc);
  const cached = await loadAnalysis(store, take.doc, ANALYSIS_VERSION).catch(() => null);
  const analysis = cached !== null && cached.state === 'ok' ? cached.analysis : null;
  const edited = !isEmpty(take.doc.edits);
  if (!edited) return { audio: monoOf(raw.channels), sr: raw.sr, analysis, edited, corrected: false };
  const kept = await keptRender(store, take.doc).catch(() => null);
  const made = kept ?? (render === undefined ? null : (await render(take.id).catch(() => null))?.audio ?? null);
  return made === null
    ? { audio: monoOf(raw.channels), sr: raw.sr, analysis, edited, corrected: false }
    : { audio: made, sr: raw.sr, analysis, edited, corrected: true };
}

/** EVERYTHING ONE TRACK PLAYS, read from the studio. `render` makes a final render where none is kept (optional). */
export async function loadTrackSource(
  store: LibraryStore, session: SessionDoc, track: Doc<TrackDoc>, takes: ReadonlyMap<string, Doc<TakeDoc>>,
  options: { readonly render?: FinalRenderer; readonly roomTone?: RoomTone; readonly quarters?: Float64Array } = {}
): Promise<TrackSource> {
  const pieces: TrackPiece[] = [];
  const placed: PlacedAnalysis[] = [];
  const failed: string[] = [];
  const used: string[] = [];
  let corrected = false, unrendered = false;
  const opened = new Map<string, OpenedTake>();
  for (const seg of playedTakes(track.doc)) {
    const take = takes.get(seg.take);
    if (take === undefined) { failed.push(seg.take); continue; }
    let one = opened.get(seg.take);
    if (one === undefined) {
      try { one = await openTake(store, take, options.render); } catch { failed.push(seg.take); continue; }
      if (one.edited && one.corrected) corrected = true;
      if (one.edited && !one.corrected) unrendered = true;
      opened.set(seg.take, one);
      used.push(seg.take);
    }
    pieces.push({ audio: one.audio, sr: one.sr, at: take.doc.at, ...(seg.from === undefined ? {} : { from: seg.from }), ...(seg.to === undefined ? {} : { to: seg.to }), ...(seg.fadeMs === undefined ? {} : { fadeMs: seg.fadeMs }) });
    if (one.analysis !== null) {
      placed.push({
        analysis: one.analysis, at: take.doc.at,
        ...(seg.from === undefined ? {} : { from: seg.from }), ...(seg.to === undefined ? {} : { to: seg.to }),
        ...(one.corrected ? { offsets: offsetsOf(take.doc, one.analysis) } : {})
      });
    }
  }
  const state: SourceState = pieces.length === 0 ? 'empty' : unrendered ? 'unrendered' : corrected ? 'corrected' : 'raw';
  const input: TrackInput = {
    pieces, placed, a4: session.settings.a4,
    ...(options.roomTone === undefined || options.roomTone === null ? {} : { roomTone: options.roomTone }),
    ...(options.quarters === undefined ? {} : { quarters: options.quarters })
  };
  return { track: track.id, input, state, takes: used, failed };
}

/** ONE TAKE ALONE, at 0 s (for the export of takes): corrected where it can be, with its context for a chain. */
export async function takeInput(
  store: LibraryStore, session: SessionDoc, take: Doc<TakeDoc>, options: { readonly render?: FinalRenderer; readonly roomTone?: RoomTone } = {}
): Promise<{ readonly input: TrackInput; readonly corrected: boolean; readonly edited: boolean }> {
  const one = await openTake(store, take, options.render);
  const input: TrackInput = {
    pieces: [{ audio: one.audio, sr: one.sr, at: 0 }],
    placed: one.analysis === null ? [] : [{ analysis: one.analysis, at: 0, ...(one.corrected ? { offsets: offsetsOf(take.doc, one.analysis) } : {}) }],
    a4: session.settings.a4,
    ...(options.roomTone === undefined || options.roomTone === null ? {} : { roomTone: options.roomTone })
  };
  return { input, corrected: one.corrected, edited: one.edited };
}

/** The session's room tone (mono), if it has one. */
export async function loadSessionRoomTone(store: LibraryStore, session: SessionDoc): Promise<RoomTone> {
  try {
    const tone = await loadRoomTone(store, session);
    return tone === null ? null : { audio: monoOf(tone.channels), sr: tone.sr };
  } catch {
    return null;
  }
}

/** A take's analysis from the cache (`null` when it must be recomputed first — the editor does that). */
export async function takeAnalysis(store: LibraryStore, take: TakeDoc): Promise<TakeAnalysis | null> {
  const cached = await loadAnalysis(store, take, ANALYSIS_VERSION).catch(() => null);
  return cached !== null && cached.state === 'ok' ? cached.analysis : null;
}

/** What a track's input depends on — when it changes, the mixer loads the track again. */
export function sourceSignature(track: TrackDoc, takes: ReadonlyMap<string, Doc<TakeDoc>>): string {
  return JSON.stringify(playedTakes(track).map((s) => {
    const tk = takes.get(s.take)?.doc;
    return [s.take, s.from ?? null, s.to ?? null, s.fadeMs ?? null, tk?.file.file ?? null, tk?.at ?? null,
      tk === undefined ? null : renderKey(tk.edits, 'A'), (tk?.renders ?? []).map((r) => r.key).join('|'), tk?.analysis?.file.file ?? null];
  }));
}
