/**
 * 2026-12-25 — THE EDIT LIST, PURELY (documentation/CANTORIUM.md §0.1 "non-destructive", §3.3, §4.3 "unlimited undo"): every correction
 * of a take is a value in its `EditList`; these operations make a new list and never touch the old one.
 *
 *   review      accept or reject suggestions — by ids, per note, per phrase (a time span), all, or everything above a size —
 *               giving a new list and the accepted/rejected ids (`TakeDoc.accepted`, `.rejected`). Accepting writes the suggestion's
 *               edit into the note (field by field) or adds its region; rejecting an accepted one takes back exactly the values it
 *               wrote (a value changed since by hand stays);
 *   by hand     set or clear a note's edit (`byHand: true`, macros then leave the note alone), set or remove a region, set a double's
 *               warp with its pitch pulls;
 *   notes       split and merge notes; `applySplits` turns an `Alignment` into the edited note list with stable ids: a split of
 *               `t3` makes `t3.1`, the next split of anything that came from `t3` makes `t3.2` …, in the order the splits were made,
 *               so existing ids never move;
 *   history     undo/redo as a pure, JSON-serialisable structure (`past`/`future` stacks of whole lists, the last element is the
 *               next to restore), with a coalescing key for drags, compacted to at most 200 steps and ~2.5 MB of JSON (one sealed
 *               entry holds 4 MB);
 *   identity    `isEmpty` (renders as the original — the null test), `editsKey(edits, tier)`: FNV-1a 64 over canonical JSON (keys
 *               sorted, neutral values and the `byHand` marks left out, region ids left out) — the render cache key.
 * Pure.
 */

import type { Alignment, EditList, NoteEdit, RegionEdit, SungNote, Suggestion, SuggestionKind, Tier, TimeWarp } from './types';

/* -- Neutral values ------------------------------------------------------------------------------------------------------- */

const NEUTRAL: Readonly<Record<string, number>> = {
  centerOffsetCents: 0, driftScale: 1, vibratoRateScale: 1, vibratoDepthScale: 1, onsetShiftMs: 0, endShiftMs: 0, formantSemitones: 0,
  gainDb: 0, timeScale: 1, depthScale: 1, sibilanceDb: 0, breathDb: 0
};
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

/** A note edit that changes nothing a renderer does (a retune time alone changes nothing: there is no offset to reach). */
function neutralNote(e: NoteEdit): boolean {
  for (const k of ['centerOffsetCents', 'driftScale', 'vibratoRateScale', 'vibratoDepthScale', 'onsetShiftMs', 'endShiftMs', 'formantSemitones', 'gainDb'] as const) {
    const v = e[k];
    if (v !== undefined && !near(v, NEUTRAL[k]!)) return false;
  }
  const t = e.transition;
  if (t !== undefined && ((t.timeScale !== undefined && !near(t.timeScale, 1)) || (t.depthScale !== undefined && !near(t.depthScale, 1)))) return false;
  return true;
}

const neutralRegion = (r: RegionEdit): boolean =>
  (r.gainDb ?? 0) === 0 && (r.sibilanceDb ?? 0) === 0 && (r.breathDb ?? 0) === 0 && (r.formantSemitones ?? 0) === 0;

const identityWarp = (w: TimeWarp): boolean => w.source.every((s, i) => near(s, w.target[i] ?? NaN));

/** True when the list renders as the original, sample for sample (§11.2 null test): only neutral values, or nothing. */
export function isEmpty(edits: EditList): boolean {
  if (!Object.values(edits.notes).every(neutralNote)) return false;
  if (!edits.regions.every(neutralRegion)) return false;
  if (edits.warp !== undefined && !identityWarp(edits.warp)) return false;
  const t = edits.track;
  if (t !== undefined && ((t.gainDb ?? 0) !== 0 || (t.formantSemitones ?? 0) !== 0 || t.hard === true)) return false;
  return true;
}

/* -- Canonical JSON and the render key ----------------------------------------------------------------------------------- */

const num = (x: number): number => {
  const r = Number(x.toPrecision(7));
  return r === 0 ? 0 : r;
};

/** The canonical form of a value: object keys sorted, numbers to 7 digits, undefined dropped. */
function canon(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return JSON.stringify(Number.isFinite(v) ? num(v) : null);
  if (typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(',')}}`;
}

/** What of a note edit reaches the audio: neutral fields and `byHand` left out. */
function audible(e: NoteEdit): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(e)) {
    if (k === 'byHand' || k === 'transition' || v === undefined) continue;
    if (typeof v === 'number' && k in NEUTRAL && near(v, NEUTRAL[k]!)) continue;
    out[k] = v;
  }
  const t = e.transition;
  if (t !== undefined) {
    const tt: Record<string, number> = {};
    if (t.timeScale !== undefined && !near(t.timeScale, 1)) tt.timeScale = t.timeScale;
    if (t.depthScale !== undefined && !near(t.depthScale, 1)) tt.depthScale = t.depthScale;
    if (t.retuneMs !== undefined && (e.centerOffsetCents ?? 0) !== 0) tt.retuneMs = t.retuneMs;
    if (Object.keys(tt).length > 0) out.transition = tt;
  }
  if (e.tier !== undefined && Object.keys(out).length === 1) return null;
  return Object.keys(out).length === 0 ? null : out;
}

/** FNV-1a, 64 bits, over UTF-8 bytes — four 16-bit limbs, so it is exact without BigInt. */
function fnv64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let h0 = 0x2325, h1 = 0x8422, h2 = 0x9ce4, h3 = 0xcbf2;
  for (let i = 0; i < bytes.length; i += 1) {
    h0 ^= bytes[i]!;
    /* × 0x100000001b3: low limb 0x01b3, and 0x0100 in limb 2. */
    const a0 = h0 * 0x1b3, a1 = h1 * 0x1b3, a2 = h2 * 0x1b3 + h0 * 0x100, a3 = h3 * 0x1b3 + h1 * 0x100;
    h0 = a0 & 0xffff;
    const c1 = a1 + (a0 >>> 16);
    h1 = c1 & 0xffff;
    const c2 = a2 + Math.floor(c1 / 65536);
    h2 = c2 & 0xffff;
    h3 = (a3 + Math.floor(c2 / 65536)) & 0xffff;
  }
  return [h3, h2, h1, h0].map((x) => x.toString(16).padStart(4, '0')).join('');
}

/** A stable key of what a render of `edits` with `tier` sounds like: equal for lists that differ only in key order or neutral values. */
export function editsKey(edits: EditList, tier: Tier): string {
  const notes: Record<string, unknown> = {};
  for (const id of Object.keys(edits.notes).sort()) {
    const a = audible(edits.notes[id]!);
    if (a !== null) notes[id] = a;
  }
  const regions = edits.regions.filter((r) => !neutralRegion(r))
    .map(({ id: _id, ...rest }) => rest)
    .sort((a, b) => a.from - b.from || a.to - b.to || canon(a).localeCompare(canon(b)));
  const t = edits.track;
  const track = t === undefined ? undefined : { gainDb: (t.gainDb ?? 0) === 0 ? undefined : t.gainDb, formantSemitones: (t.formantSemitones ?? 0) === 0 ? undefined : t.formantSemitones, hard: t.hard === true ? true : undefined, tier: t.tier };
  const warp = edits.warp === undefined || identityWarp(edits.warp) ? undefined : edits.warp;
  const body = canon({ v: edits.v, notes, regions, track, warp, splits: edits.splits?.length ? edits.splits : undefined, merges: edits.merges?.length ? edits.merges : undefined });
  return `${tier}-${fnv64(body)}`;
}

/* -- Note edits ---------------------------------------------------------------------------------------------------------- */

/** Write `add` over `base`, field by field (transition fields one by one). */
function mergeEdit(base: NoteEdit | undefined, add: NoteEdit): NoteEdit {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(add)) if (v !== undefined && k !== 'transition') out[k] = v;
  if (add.transition !== undefined) out.transition = { ...base?.transition, ...add.transition };
  return out as NoteEdit;
}

/** Take back the fields of `sub` that `base` still holds with the same value. */
function unmergeEdit(base: NoteEdit, sub: NoteEdit): NoteEdit | null {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(sub)) if (k !== 'transition' && v !== undefined && out[k] === v) delete out[k];
  if (sub.transition !== undefined && base.transition !== undefined) {
    const t: Record<string, unknown> = { ...base.transition };
    for (const [k, v] of Object.entries(sub.transition)) if (v !== undefined && t[k] === v) delete t[k];
    if (Object.keys(t).length === 0) delete out.transition; else out.transition = t;
  }
  return Object.keys(out).length === 0 ? null : (out as NoteEdit);
}

function withNote(edits: EditList, id: string, e: NoteEdit | null): EditList {
  const notes = { ...edits.notes };
  if (e === null) delete notes[id]; else notes[id] = e;
  return { ...edits, notes };
}

/** A change by hand: fields given replace, `null` removes a field; the note is marked `byHand`. */
export type NoteEditPatch = { readonly [K in keyof NoteEdit]?: NoteEdit[K] | null };

export function setNoteEdit(edits: EditList, note: string, patch: NoteEditPatch): EditList {
  const out: Record<string, unknown> = { ...edits.notes[note] };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (k === 'transition' && typeof v === 'object') out.transition = { ...(out.transition as object | undefined), ...v };
    else if (v !== undefined) out[k] = v;
  }
  out.byHand = true;
  return withNote(edits, note, out as NoteEdit);
}

/** Remove a note's edit altogether (also its `byHand` mark). */
export function clearNoteEdit(edits: EditList, note: string): EditList {
  return note in edits.notes ? withNote(edits, note, null) : edits;
}

/** Add a region or replace the one with the same id. */
export function setRegion(edits: EditList, region: RegionEdit): EditList {
  return { ...edits, regions: [...edits.regions.filter((r) => r.id !== region.id), region].sort((a, b) => a.from - b.from) };
}

export function removeRegion(edits: EditList, id: string): EditList {
  return edits.regions.some((r) => r.id === id) ? { ...edits, regions: edits.regions.filter((r) => r.id !== id) } : edits;
}

/** A double aligned to its guide (`doubles.ts`): the warp, and the pitch pulls merged into the notes (none by hand are touched). */
export function withWarp(edits: EditList, warp: TimeWarp, pitch: Readonly<Record<string, NoteEdit>> = {}): EditList {
  const notes = { ...edits.notes };
  for (const [id, e] of Object.entries(pitch)) if (notes[id]?.byHand !== true) notes[id] = mergeEdit(notes[id], e);
  return { ...edits, notes, warp };
}

/* -- Accepting and rejecting suggestions ------------------------------------------------------------------------------- */

/** Which suggestions a review action is about. */
export type Selector =
  | { readonly by: 'ids'; readonly ids: readonly string[] }
  | { readonly by: 'note'; readonly note: string }
  | { readonly by: 'phrase'; readonly from: number; readonly to: number }
  | { readonly by: 'all'; readonly kinds?: readonly SuggestionKind[] }
  | { readonly by: 'above'; readonly size: number; readonly kinds?: readonly SuggestionKind[] };

export function select(suggestions: readonly Suggestion[], s: Selector): Suggestion[] {
  switch (s.by) {
    case 'ids': { const ids = new Set(s.ids); return suggestions.filter((x) => ids.has(x.id)); }
    case 'note': return suggestions.filter((x) => x.note === s.note);
    case 'phrase': return suggestions.filter((x) => x.at >= s.from && x.at < s.to);
    case 'all': return suggestions.filter((x) => s.kinds === undefined || s.kinds.includes(x.kind));
    case 'above': return suggestions.filter((x) => x.size >= s.size && (s.kinds === undefined || s.kinds.includes(x.kind)));
  }
}

/** A take's edits with its decisions on the suggestions. */
export interface ReviewState {
  readonly edits: EditList;
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
}

const applyOne = (edits: EditList, s: Suggestion): EditList => {
  let out = edits;
  if (s.edit !== null && s.note !== null) out = withNote(out, s.note, mergeEdit(out.notes[s.note], s.edit));
  if (s.region !== undefined) out = setRegion(out, s.region);
  return out;
};

const revertOne = (edits: EditList, s: Suggestion): EditList => {
  let out = edits;
  if (s.edit !== null && s.note !== null && out.notes[s.note] !== undefined) out = withNote(out, s.note, unmergeEdit(out.notes[s.note]!, s.edit));
  if (s.region !== undefined) {
    const r = out.regions.find((x) => x.id === s.region!.id);
    if (r !== undefined && canon(r) === canon(s.region)) out = removeRegion(out, r.id);
  }
  return out;
};

/** Accept the selected suggestions: their edits are written, their ids move to `accepted`. */
export function accept(state: ReviewState, suggestions: readonly Suggestion[], selector: Selector): ReviewState {
  const picked = select(suggestions, selector);
  const done = new Set(state.accepted);
  let edits = state.edits;
  for (const s of picked) if (!done.has(s.id)) edits = applyOne(edits, s);
  const ids = new Set(picked.map((s) => s.id));
  return { edits, accepted: [...state.accepted, ...picked.map((s) => s.id).filter((id) => !done.has(id))], rejected: state.rejected.filter((id) => !ids.has(id)) };
}

/** Reject the selected suggestions: an accepted one is taken back, their ids move to `rejected`. */
export function reject(state: ReviewState, suggestions: readonly Suggestion[], selector: Selector): ReviewState {
  const picked = select(suggestions, selector);
  const was = new Set(state.accepted);
  let edits = state.edits;
  for (const s of picked) if (was.has(s.id)) edits = revertOne(edits, s);
  const ids = new Set(picked.map((s) => s.id));
  const known = new Set(state.rejected);
  return { edits, accepted: state.accepted.filter((id) => !ids.has(id)), rejected: [...state.rejected, ...picked.map((s) => s.id).filter((id) => !known.has(id))] };
}

/* -- Splits and merges ------------------------------------------------------------------------------------------------- */

export function splitNote(edits: EditList, note: string, at: number): EditList {
  return { ...edits, splits: [...(edits.splits ?? []), { note, at }] };
}

/** Merge `second` into `first` (neighbours); the edit of `second` is dropped. */
export function mergeNotes(edits: EditList, first: string, second: string): EditList {
  const notes = { ...edits.notes };
  delete notes[second];
  return { ...edits, notes, merges: [...(edits.merges ?? []), [first, second] as const] };
}

const rootOf = (id: string): string => id.split('.')[0]!;

/**
 * The note list as edited: splits and merges applied in the order they were made (an operation whose notes do not exist yet waits
 * until an earlier one made them; one that never fits is dropped). The other fields of the alignment stay.
 */
export function applySplits(align: Alignment, edits: EditList): Alignment {
  const splits = edits.splits ?? [], merges = edits.merges ?? [];
  if (splits.length === 0 && merges.length === 0) return align;
  let notes: SungNote[] = [...align.notes].sort((a, b) => a.start - b.start);
  const pieces = new Map<string, number>();
  for (const n of notes) {
    const m = /^(.*)\.(\d+)$/.exec(n.id);
    if (m !== null) pieces.set(m[1]!, Math.max(pieces.get(m[1]!) ?? 0, Number(m[2])));
  }
  type Op = { readonly split?: (typeof splits)[number]; readonly merge?: readonly [string, string] };
  let pending: Op[] = [...splits.map((s) => ({ split: s })), ...merges.map((m) => ({ merge: m }))];
  /* Splits and merges are kept in two lists; their relative order is restored by applying whatever fits, until nothing does. */
  for (let pass = 0; pending.length > 0 && pass < splits.length + merges.length + 1; pass += 1) {
    const left: Op[] = [];
    for (const op of pending) {
      if (op.split !== undefined) {
        const { note, at } = op.split;
        const i = notes.findIndex((n) => n.id === note);
        const n = notes[i];
        if (n === undefined || !(at > n.start + 0.01 && at < n.end - 0.01)) { left.push(op); continue; }
        const root = rootOf(note), k = (pieces.get(root) ?? 0) + 1;
        pieces.set(root, k);
        const leftNote: SungNote = { ...n, end: at, stable: [Math.min(n.stable[0], at), Math.min(n.stable[1], at)] };
        const { syllable: _syl, ...rest } = n;
        const rightNote: SungNote = { ...rest, id: `${root}.${k}`, pre: at, start: at, stable: [Math.max(n.stable[0], at), Math.max(n.stable[1], at)] };
        notes = [...notes.slice(0, i), leftNote, rightNote, ...notes.slice(i + 1)];
      } else if (op.merge !== undefined) {
        const [a, b] = op.merge;
        const i = notes.findIndex((n) => n.id === a), j = notes.findIndex((n) => n.id === b);
        if (i < 0 || j < 0 || j !== i + 1) { left.push(op); continue; }
        const x = notes[i]!, y = notes[j]!;
        const merged: SungNote = { ...x, end: y.end, stable: [x.stable[0], Math.max(x.stable[1], y.stable[1])], confidence: Math.min(x.confidence, y.confidence) };
        notes = [...notes.slice(0, i), merged, ...notes.slice(j + 1)];
      }
    }
    if (left.length === pending.length) break;
    pending = left;
  }
  return { ...align, notes };
}

/* -- Undo history ------------------------------------------------------------------------------------------------------ */

/** The undo history of a take: `past` and `future` are stacks (the last element is the next to restore). JSON-serialisable. */
export interface History {
  readonly past: readonly EditList[];
  readonly future: readonly EditList[];
  /** The coalescing key of the last recorded step (a drag records one step, not one per move). */
  readonly key?: string;
}

export const EMPTY_HISTORY: History = { past: [], future: [] };

const MAX_STEPS = 200;
const MAX_BYTES = 2_500_000;
const sizes = new WeakMap<EditList, number>();
const sizeOf = (e: EditList): number => {
  let s = sizes.get(e);
  if (s === undefined) { s = JSON.stringify(e).length; sizes.set(e, s); }
  return s;
};

/** Drop the oldest steps beyond `maxSteps` and beyond `maxBytes` of JSON. */
function compact(past: readonly EditList[], maxSteps: number, maxBytes: number): EditList[] {
  let out = past.length > maxSteps ? past.slice(past.length - maxSteps) : [...past];
  let total = 0;
  for (const e of out) total += sizeOf(e);
  let cut = 0;
  while (total > maxBytes && cut < out.length - 1) { total -= sizeOf(out[cut]!); cut += 1; }
  if (cut > 0) out = out.slice(cut);
  return out;
}

/**
 * Record a step: `before` is the list as it was before the change being made. A change with the same `key` as the last step (the
 * moves of one drag) does not add another step; a step equal to the last one is not added either. The redo stack is cleared.
 */
export function record(h: History, before: EditList, options: { readonly key?: string; readonly maxSteps?: number; readonly maxBytes?: number } = {}): History {
  const key = options.key;
  if (key !== undefined && h.key === key && h.past.length > 0) return { past: h.past, future: [], key };
  const last = h.past[h.past.length - 1];
  if (last !== undefined && (last === before || canon(last) === canon(before))) return { past: h.past, future: [], ...(key === undefined ? {} : { key }) };
  const past = compact([...h.past, before], options.maxSteps ?? MAX_STEPS, options.maxBytes ?? MAX_BYTES);
  return { past, future: [], ...(key === undefined ? {} : { key }) };
}

/** Undo: the list to show now and the new history; `null` when there is nothing to undo. */
export function undo(h: History, current: EditList): { readonly edits: EditList; readonly history: History } | null {
  const edits = h.past[h.past.length - 1];
  if (edits === undefined) return null;
  return { edits, history: { past: h.past.slice(0, -1), future: [...h.future, current] } };
}

/** Redo: the list to show now and the new history; `null` when there is nothing to redo. */
export function redo(h: History, current: EditList): { readonly edits: EditList; readonly history: History } | null {
  const edits = h.future[h.future.length - 1];
  if (edits === undefined) return null;
  return { edits, history: { past: [...h.past, current], future: h.future.slice(0, -1) } };
}
