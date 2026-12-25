/**
 * 2026-12-25 — THE EDITOR'S PICTURE OF THE SESSION, PUT TOGETHER (documentation/CANTORIUM.md "Editor"): from the studio's documents,
 * the analyses and the edited take's state, what the roll draws (the selected track in front with its ghosts, the others dimmed in
 * their comp segments, solo and mute), the session's extent, and what the player plays. Take models are rebuilt only when what they
 * show changed (`ModelCache`), so the dimmed tracks keep their tiles while one take is edited. Pure.
 */

import type { EditList, TakeAnalysis, TargetNote } from '../../dsp/types';
import type { Doc } from '../../store/docs';
import type { TakeDoc, TrackDoc } from '../../store/model';
import type { Rgb } from './deviation';
import type { PlayTrack } from './player';
import type { RollTrack } from './RollCanvas';
import { pitchRange, takeModel, type ClipModel, type PreviewShape, type TakeModel } from './rollModel';
import { clipsOf, playedPieces } from './sessionPlan';
import type { Bounds } from './view';

/** Take models kept between drawings: rebuilt when their analysis, edits, targets, preview or place changed. */
export class ModelCache {
  private readonly models = new Map<string, { readonly deps: readonly unknown[]; readonly model: TakeModel }>();
  private readonly ids = new WeakMap<TakeModel, number>();
  private next = 1;

  get(takeId: string, deps: readonly unknown[], make: () => TakeModel): TakeModel {
    const known = this.models.get(takeId);
    if (known !== undefined && known.deps.length === deps.length && known.deps.every((d, i) => d === deps[i])) return known.model;
    const model = make();
    this.models.set(takeId, { deps, model });
    this.ids.set(model, this.next++);
    return model;
  }

  /** A number naming a model (for the dimmed layer's key). */
  idOf(m: TakeModel): number { return this.ids.get(m) ?? 0; }
}

interface AssembleInput {
  readonly tracks: readonly Doc<TrackDoc>[];
  readonly takesOf: (trackId: string) => readonly Doc<TakeDoc>[];
  readonly takes: ReadonlyMap<string, TakeDoc>;
  readonly selectedTrack: string | null;
  readonly editedOf: (track: Doc<TrackDoc>) => string | null;
  readonly analysis: (takeId: string) => TakeAnalysis | null;
  /** The targets a take is measured against: written (session time) or free (matched by id); null while they are read. */
  readonly targetsOf: (track: Doc<TrackDoc>, takeId: string) => readonly TargetNote[] | null;
  /** The edited take's present edits and preview. */
  readonly edited: { readonly takeId: string; readonly edits: EditList; readonly shape: PreviewShape | null } | null;
  readonly audible: (trackId: string) => boolean;
  readonly colorOf: (track: TrackDoc) => Rgb | null;
  /** The session's written length (s), 0 in free mode. */
  readonly written: number;
}

export interface Assembly {
  readonly selected: RollTrack | null;
  readonly editedModel: TakeModel | null;
  readonly others: readonly RollTrack[];
  readonly othersKey: string;
  readonly bounds: Bounds;
  readonly play: readonly PlayTrack[];
  /** The takes whose analyses are needed, the most wanted first. */
  readonly wanted: readonly string[];
}

const NO_TARGETS: readonly TargetNote[] = [];

export function assemble(cache: ModelCache, a: AssembleInput): Assembly {
  const wanted: string[] = [];
  const want = (id: string | null) => { if (id !== null && !wanted.includes(id)) wanted.push(id); };
  const selDoc = a.tracks.find((t) => t.id === a.selectedTrack) ?? null;
  const editedId = selDoc === null ? null : a.editedOf(selDoc);
  want(editedId);
  const modelOf = (track: Doc<TrackDoc>, takeId: string): TakeModel | null => {
    const take = a.takes.get(takeId);
    const analysis = a.analysis(takeId);
    if (take === undefined || analysis === null) return null;
    const targets = a.targetsOf(track, takeId) ?? NO_TARGETS;
    const mine = a.edited !== null && a.edited.takeId === takeId ? a.edited : null;
    const edits = mine?.edits ?? take.edits;
    const shape = mine?.shape ?? null;
    return cache.get(takeId, [analysis, edits, targets, shape, take.at], () => takeModel(takeId, take.at, analysis, edits, targets, shape));
  };
  const play: PlayTrack[] = [];
  const others: RollTrack[] = [];
  const all: TakeModel[] = [];
  let selected: RollTrack | null = null;
  let editedModel: TakeModel | null = null;
  let end = a.written;
  for (const tr of a.tracks) {
    const isSel = tr.id === a.selectedTrack;
    const edited = a.editedOf(tr);
    const pieces = playedPieces(tr.doc, a.takes, edited, isSel);
    for (const pc of pieces) { want(pc.take); end = Math.max(end, pc.to); }
    play.push({ id: tr.id, audible: a.audible(tr.id), pieces });
    if (isSel) {
      if (edited !== null) {
        const m = modelOf(tr, edited);
        if (m !== null) { editedModel = m; all.push(m); }
        const t = a.takes.get(edited);
        if (t !== undefined) end = Math.max(end, t.at + t.samples / Math.max(1, t.sampleRate));
      }
      selected = { id: tr.id, takes: editedModel === null ? [] : [{ model: editedModel, clip: null }], color: a.colorOf(tr.doc), silent: !a.audible(tr.id) };
      continue;
    }
    const clips: ClipModel[] = [];
    for (const c of clipsOf(pieces)) {
      const m = modelOf(tr, c.take);
      if (m !== null) { clips.push({ model: m, clip: c.clip }); all.push(m); }
    }
    others.push({ id: tr.id, takes: clips, color: a.colorOf(tr.doc), silent: !a.audible(tr.id) });
  }
  /* The selected track's other lanes come last (their scores and the comp need them). */
  if (selDoc !== null) for (const t of a.takesOf(selDoc.id)) want(t.id);
  const written = selDoc === null || editedId === null ? NO_TARGETS : (a.targetsOf(selDoc, editedId) ?? NO_TARGETS);
  const range = pitchRange(all, written);
  const othersKey = others.map((o) => `${o.id}:${o.silent ? 1 : 0}:${o.color?.join('.') ?? ''}:${o.takes.map((c) => `${cache.idOf(c.model)}@${c.clip?.join('-') ?? ''}`).join(',')}`).join('|');
  return {
    selected, editedModel, others, othersKey,
    bounds: { t0: 0, t1: Math.max(4, end + 1), lo: range.lo, hi: range.hi },
    play, wanted
  };
}
