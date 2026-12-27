/**
 * 2026-12-25 — ONE TAKE RENDERED WITH ITS EDITS, as the render worker does it (documentation/CANTORIUM.md "Rendering tiers", order
 * §0.1, §0.5, §5.3). The render frame (`dsp/render/render.ts`) renders only the edited notes and splices them into the untouched take;
 * here around it:
 *
 *   notes     the edit list's splits and merges applied (`applySplits`) and the changed notes decomposed again, kept per take until
 *             the splits change;
 *   preview   tier A everywhere; what travels back to the page is only the stretches that differ from the original (`patchesOf` —
 *             the page lays them over its copy of the take), plus the corrected pitch curve (`pitchCurves`) and the time map for
 *             drawing, and the level of the result against the original (A/B at matched loudness). INCREMENTAL: when only some
 *             notes' pitch, level or formant edits changed since the last preview (no timing edit anywhere, the same regions, warp,
 *             track and splits), only those notes (and edited notes whose spans or level windows reach them) are rendered and laid
 *             over the last result — a one-note change costs the note, not the
 *             take (`incremental: true`: the patches lie over the page's last corrected copy);
 *   final     the chosen tier per note (`renderEditsAsync`): tier B (WORLD) always loaded, tier C only when the page may run it; a
 *             note that asks for C without it is rendered with B and listed in `lowered` — and so is every C note when the page's
 *             tier C failed (the wrapper falls back to B per segment).
 * Pure: the render worker and Node.
 */

import { decompose } from '../dsp/decompose';
import { applySplits, editsKey, isEmpty } from '../dsp/editList';
import { pitchCurves } from '../dsp/render/curve';
import { renderEdits, renderEditsAsync, type AsyncTierRenderer, type TierRenderer } from '../dsp/render/render';
import { buildTimeMap } from '../dsp/render/timemap';
import type { Alignment, EditList, NoteEdit, NoteShape, TakeAnalysis, Tier } from '../dsp/types';
import type { FinalResult, Patch, PreviewResult } from './protocol';

/** A take as the render worker holds it. */
export interface HeldRender {
  readonly audio: Float32Array;
  readonly sr: number;
  readonly analysis: TakeAnalysis;
  /** The notes after the last splits/merges, and the key of those splits. */
  split?: { readonly key: string; readonly align: Alignment; readonly shapes: readonly NoteShape[] };
  /** The last preview (the incremental path starts from it). */
  last?: LastPreview | undefined;
}

type Span = PreviewResult['spans'][number];

interface LastPreview {
  readonly edits: EditList;
  readonly out: Float32Array;
  readonly spans: readonly Span[];
  readonly gates: PreviewResult['gates'];
  /** Sum of squares of `out` and of the original (the level against the original, kept up to date per stretch). */
  energy: number;
  readonly energy0: number;
}

const splitKey = (e: EditList): string => JSON.stringify([e.splits ?? [], e.merges ?? []]);

/** The notes as edited (splits, merges) and their shapes: the analysis's own when nothing was split or merged. */
export function editedNotes(take: HeldRender, edits: EditList): { readonly align: Alignment; readonly shapes: readonly NoteShape[]; readonly changed: boolean } {
  const a = take.analysis;
  if ((edits.splits ?? []).length === 0 && (edits.merges ?? []).length === 0) return { align: a.align, shapes: a.shapes, changed: false };
  const key = splitKey(edits);
  if (take.split?.key === key) return { align: take.split.align, shapes: take.split.shapes, changed: true };
  const align = applySplits(a.align, edits);
  /* Shapes of the notes that kept their bounds come from the analysis; the others (pieces, merged notes) are decomposed again. */
  const known = new Map(a.align.notes.map((n) => [n.id, n]));
  const shapeOf = new Map(a.shapes.map((s) => [s.id, s]));
  const sorted = [...align.notes].sort((x, y) => x.start - y.start);
  const fresh = decompose(a.f0, a.features, sorted);
  const shapes = sorted.map((n, i) => {
    const was = known.get(n.id);
    const same = was !== undefined && was.start === n.start && was.end === n.end;
    return same ? (shapeOf.get(n.id) ?? fresh[i]!) : fresh[i]!;
  });
  const out = { key, align: { ...align, notes: sorted }, shapes };
  take.split = out;
  return { align: out.align, shapes, changed: true };
}

/** The stretches where `out` differs from `x` (same length), joined across gaps shorter than `join` samples. */
function patchesOf(x: Float32Array, out: Float32Array, join = 2048): Patch[] {
  const patches: Patch[] = [];
  const n = Math.min(x.length, out.length);
  let i = 0;
  while (i < n) {
    if (x[i] === out[i]) { i += 1; continue; }
    const from = i;
    let last = i;
    let j = i + 1;
    while (j < n && j - last <= join) {
      if (x[j] !== out[j]) last = j;
      j += 1;
    }
    patches.push({ from, data: out.slice(from, last + 1) });
    i = last + 1;
  }
  return patches;
}

const sumSq = (x: Float32Array, a = 0, b = x.length): number => {
  let e = 0;
  for (let i = a; i < b; i += 1) e += x[i]! * x[i]!;
  return e;
};

/** The level of a result against the original from their mean squares, dB (0 for silence). */
const levelOf = (meanSq: number, meanSq0: number): number => (meanSq <= 0 || meanSq0 <= 0 ? 0 : 10 * Math.log10(meanSq / meanSq0));

/** The level of `out` against `x` over the whole take, dB (0 for silence or equal energy). */
const levelDiffDb = (x: Float32Array, out: Float32Array): number => levelOf(sumSq(out) / Math.max(1, out.length), sumSq(x) / Math.max(1, x.length));

/** The corrected pitch curve and the time map of an edit list (for drawing). */
function curvesOf(take: HeldRender, edits: EditList, notes: { readonly align: Alignment; readonly shapes: readonly NoteShape[] }, targets?: Readonly<Record<string, number>>) {
  const a = take.analysis;
  const sorted = [...notes.align.notes].sort((x, y) => x.start - y.start);
  const delta = pitchCurves(a.f0, sorted, notes.shapes, edits, targets).delta;
  const tm = buildTimeMap(sorted, edits, take.audio.length / take.sr);
  return { delta, map: tm === null ? null : { src: tm.src, dst: tm.dst } };
}

const timed = (e: NoteEdit | undefined): boolean => e !== undefined && ((e.onsetShiftMs ?? 0) !== 0 || (e.endShiftMs ?? 0) !== 0);
const MAX_INCREMENTAL = 24;

/** The notes whose edits differ between two lists that agree in everything else; null when anything else differs or time moves. */
function changedNotes(was: EditList, now: EditList): string[] | null {
  const rest = (e: EditList) => JSON.stringify([e.regions, e.warp ?? null, e.track ?? null, e.splits ?? [], e.merges ?? []]);
  if (rest(was) !== rest(now)) return null;
  const ids = new Set([...Object.keys(was.notes), ...Object.keys(now.notes)]);
  const out: string[] = [];
  for (const id of ids) {
    const a = was.notes[id], b = now.notes[id];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    if (timed(a) || timed(b)) return null;
    out.push(id);
  }
  return out.length > MAX_INCREMENTAL ? null : out;
}

const meets = (a: { readonly from: number; readonly to: number }, b: { readonly from: number; readonly to: number }): boolean => a.from < b.to && b.from < a.to;

/** Room around a note for its splice fades and its level ramps (s). */
const REACH = 0.08;

/**
 * The incremental preview (see the header), or null when it does not apply. Only the AREAS of the changed notes are laid over the last
 * result — their old spans, their own bounds with room for splices and level ramps, and their new spans; everything edited that
 * reaches into those areas (a span, or a level window) is rendered again with them, so the areas come out as a full render would.
 */
function incremental(take: HeldRender, edits: EditList, notes: { readonly align: Alignment; readonly shapes: readonly NoteShape[] }) {
  const last = take.last;
  if (last === undefined || last.out.length !== take.audio.length) return null;
  /* Moved time (a warp, any timing edit) puts spans and level windows elsewhere: rendered whole. */
  if (edits.warp !== undefined || Object.values(edits.notes).some(timed)) return null;
  const changed = changedNotes(last.edits, edits);
  if (changed === null) return null;
  const sr = take.sr, dur = take.audio.length / sr;
  const byId = new Map(notes.align.notes.map((n) => [n.id, n]));
  const clip = (from: number, to: number) => ({ from: Math.max(0, from), to: Math.min(dur, to) });
  /* Where a note's edit may sound: its last span and its own bounds with room around them. */
  const reach = (id: string): { from: number; to: number }[] => {
    const n = byId.get(id);
    const out = last.spans.filter((s) => s.note === id).map((s) => clip(s.from, s.to));
    if (n !== undefined) out.push(clip(n.pre - REACH, n.end + REACH));
    return out;
  };
  const areas = changed.flatMap(reach);
  /* A span of several notes there cannot be taken apart: render everything. */
  for (const s of last.spans) if (s.note === null && areas.some((a) => meets(a, s))) return null;
  /* Every edited note reaching into the areas is rendered again with the changed ones. */
  const job = new Set(changed.filter((id) => edits.notes[id] !== undefined));
  for (const id of Object.keys(edits.notes)) if (!job.has(id) && reach(id).some((x) => areas.some((a) => meets(a, x)))) job.add(id);
  const sub: Record<string, NoteEdit> = {};
  for (const id of job) sub[id] = edits.notes[id]!;
  const a = take.analysis;
  const r = Object.keys(sub).length === 0
    ? { audio: take.audio, spans: [] as Span[], gates: [] as PreviewResult['gates'] }
    : renderEdits({ audio: take.audio, sr, f0: a.f0, features: a.features, align: notes.align, shapes: notes.shapes, edits: { ...edits, notes: sub }, quality: 'preview' });
  if (r.audio.length !== take.audio.length) return null;
  const changedSet = new Set(changed);
  const newSpans = r.spans.filter((s) => s.note === null || changedSet.has(s.note));
  /* A new span of a changed note reaching an edited note that was not rendered again: render everything. */
  for (const s of newSpans) for (const id of Object.keys(edits.notes)) if (!job.has(id) && reach(id).some((x) => meets(s, x))) return null;
  const touched = new Set([...changed, ...job]);
  /* The stretches laid over the last result: the areas and the new spans of the changed notes. */
  const parts = [...areas, ...newSpans];
  const ranges = parts
    .map((s) => [Math.max(0, Math.floor(s.from * sr)), Math.min(take.audio.length, Math.ceil(s.to * sr))] as [number, number])
    .filter(([x, y]) => y > x)
    .sort((p, q) => p[0] - q[0]);
  const merged: [number, number][] = [];
  for (const g of ranges) {
    const top = merged[merged.length - 1];
    if (top !== undefined && g[0] <= top[1]) top[1] = Math.max(top[1], g[1]); else merged.push([g[0], g[1]]);
  }
  const patches: Patch[] = [];
  let energy = last.energy;
  for (const [x, y] of merged) {
    energy -= sumSq(last.out, x, y);
    last.out.set(r.audio.subarray(x, y), x);
    energy += sumSq(last.out, x, y);
    patches.push({ from: x, data: last.out.slice(x, y) });
  }
  const spans = [...last.spans.filter((s) => s.note === null || !touched.has(s.note)), ...r.spans].sort((p, q) => p.from - q.from);
  const gates = [...last.gates.filter((g) => !touched.has(g.note)), ...r.gates];
  take.last = { edits, out: last.out, spans, gates, energy, energy0: last.energy0 };
  const n = Math.max(1, take.audio.length);
  return { patches, spans, gates, levelDb: levelOf(energy / n, last.energy0 / n) };
}

/** THE INSTANT PREVIEW (tier A): see the header. */
export function previewOf(take: HeldRender, edits: EditList, targets?: Readonly<Record<string, number>>): PreviewResult {
  const t0 = performance.now();
  const key = editsKey(edits, 'A');
  const notes = editedNotes(take, edits);
  const { delta, map } = curvesOf(take, edits, notes, targets);
  const common = { key, delta, map, notes: notes.changed ? notes.align.notes : null, shapes: notes.changed ? notes.shapes : null };
  if (isEmpty(edits)) {
    take.last = undefined;
    return { ...common, patches: [], full: null, length: take.audio.length, spans: [], gates: [], levelDb: 0, incremental: false, ms: performance.now() - t0 };
  }
  /* The robot effect (hard targets) pulls every note: always rendered whole. */
  const inc = targets === undefined ? incremental(take, edits, notes) : null;
  if (inc !== null) return { ...common, ...inc, full: null, length: take.audio.length, incremental: true, ms: performance.now() - t0 };
  const a = take.analysis;
  const r = renderEdits({
    audio: take.audio, sr: take.sr, f0: a.f0, features: a.features, align: notes.align, shapes: notes.shapes, edits, quality: 'preview',
    ...(targets === undefined ? {} : { targets })
  });
  const same = r.audio.length === take.audio.length;
  const energy0 = take.last?.energy0 ?? sumSq(take.audio);
  const energy = sumSq(r.audio);
  take.last = same && targets === undefined ? { edits, out: r.audio.slice(), spans: r.spans, gates: r.gates, energy, energy0 } : undefined;
  return {
    ...common,
    patches: same ? patchesOf(take.audio, r.audio) : null,
    full: same ? null : r.audio,
    length: r.audio.length,
    spans: r.spans, gates: r.gates,
    levelDb: levelOf(energy / Math.max(1, r.audio.length), energy0 / Math.max(1, take.audio.length)),
    incremental: false, ms: performance.now() - t0
  };
}

/** Room around a stretch: a note that only touches it is corrected too (splices, level ramps), s. */
const PART_ROOM = 0.4;

/** The edits a stretch of a take needs: everything on the notes in it; of the others only what moves time, so that it stays in place. */
export function editsWithin(take: HeldRender, edits: EditList, from: number, to: number): EditList {
  const near = new Set(editedNotes(take, edits).align.notes.filter((n) => n.end > from - PART_ROOM && n.pre < to + PART_ROOM).map((n) => n.id));
  const notes: Record<string, NoteEdit> = {};
  for (const [id, e] of Object.entries(edits.notes)) {
    if (near.has(id)) notes[id] = e;
    else if (timed(e)) notes[id] = { ...(e.onsetShiftMs === undefined ? {} : { onsetShiftMs: e.onsetShiftMs }), ...(e.endShiftMs === undefined ? {} : { endShiftMs: e.endShiftMs }) };
  }
  return { ...edits, notes, regions: edits.regions.filter((r) => r.to > from - PART_ROOM && r.from < to + PART_ROOM) };
}

/** The tier each edited note asks for by its edit or the track (absent: chosen by size in the frame). */
function askedTiers(edits: EditList): Map<string, Tier> {
  const out = new Map<string, Tier>();
  for (const [id, e] of Object.entries(edits.notes)) {
    const t = e.tier ?? edits.track?.tier;
    if (t !== undefined) out.set(id, t);
  }
  return out;
}

/**
 * THE FINAL RENDER: tier B always, tier C when given (`tierC`, which may fail per segment and then answers with B — `cFailed()`
 * says whether it did). The render key uses the best tier present (`C` with tier C, else `B`).
 */
export async function finalOf(
  take: HeldRender, edits: EditList, tiers: { readonly B: TierRenderer; readonly C?: AsyncTierRenderer; readonly cFailed?: () => boolean },
  targets?: Readonly<Record<string, number>>
): Promise<FinalResult> {
  const t0 = performance.now();
  const top: Tier = tiers.C === undefined ? 'B' : 'C';
  const key = editsKey(edits, top);
  const notes = editedNotes(take, edits);
  const a = take.analysis;
  const r = await renderEditsAsync({
    audio: take.audio, sr: take.sr, f0: a.f0, features: a.features, align: notes.align, shapes: notes.shapes, edits, quality: 'final',
    tiers: tiers.C === undefined ? { B: tiers.B } : { B: tiers.B, C: tiers.C },
    ...(targets === undefined ? {} : { targets })
  });
  const lowered: { note: string; want: Tier; got: Tier }[] = [];
  const cMissing = tiers.C === undefined || tiers.cFailed?.() === true;
  if (cMissing) for (const [note, want] of askedTiers(edits)) if (want === 'C') lowered.push({ note, want, got: 'B' });
  return {
    key, audio: r.audio, spans: r.spans, gates: r.gates, fallbacks: r.fallbacks ?? [], lowered,
    levelDb: levelDiffDb(take.audio, r.audio), ms: performance.now() - t0
  };
}
