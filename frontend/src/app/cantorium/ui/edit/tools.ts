/**
 * 2026-12-25 — WHAT A TOOL DOES TO THE NOTES (documentation/CANTORIUM.md "Editor"): a drag from where it began, turned into the
 * fields of the notes' `NoteEdit`s (`dsp/editList.ts` `setNoteEdit` writes them, marked as changed by hand). Every selected note moves
 * by the same amount as the one under the pointer.
 *
 *   center      up/down: the pitch. Snapped (`snap`) to the note's target when near it, else to the semitone grid, or to whole
 *               cents; Alt: free. A double click puts the note on its target.
 *   drift       up/down: how much of the slow wandering stays (×0 straight … ×2).
 *   vibrato     up/down: the vibrato's depth; with Shift its rate.
 *   transition  up/down: the depth of the scoop or glide into the note; left/right: its length.
 *   timing      left/right: the onset (left half of the note) or the end (right half); snapped to the written times within 20 ms.
 *   level       up/down: the note's level, dB.   formant  up/down: the formant shift, semitones.
 *
 * Nudges (arrow keys) and the inspector's fields come here too. Pure.
 */

import type { NoteEditPatch } from '../../dsp/editList';
import type { NoteEdit } from '../../dsp/types';
import type { Tool } from './keys';

export type Snap = 'target' | 'cents';

/** A note as a drag starts on it. */
export interface DragNote {
  readonly id: string;
  readonly edit: NoteEdit | undefined;
  /** Its own center (cents) and target (cents or null). */
  readonly center: number;
  readonly target: number | null;
  /** Its onset and end as written (session s), or null. */
  readonly writtenStart: number | null;
  readonly writtenEnd: number | null;
  /** Where it sounds now (session s, timing edits included). */
  readonly start: number;
  readonly end: number;
}

export interface Drag {
  readonly tool: Tool;
  readonly notes: readonly DragNote[];
  /** The note under the pointer when the drag began. */
  readonly primary: string;
  /** Which end the timing tool moves. */
  readonly part: 'onset' | 'end';
}

/** What the pointer says while dragging: a value and its unit (the view writes it in words). */
export interface Tip {
  readonly unit: 'cents' | 'ms' | 'db' | 'scale' | 'st';
  readonly value: number;
}

interface Mods { readonly alt: boolean; readonly shift: boolean }

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const round = (x: number, step: number): number => Math.round(x / step) * step;

/** Where a moved body pitch lands. */
export function snapCents(body: number, target: number | null, snap: Snap, free: boolean): number {
  if (free) return round(body, 0.1);
  if (snap === 'cents') return Math.round(body);
  if (target !== null && Math.abs(body - target) <= 30) return target;
  return round(body, 100);
}

const patchOf = (fields: NoteEditPatch): NoteEditPatch => fields;

/**
 * The patches of a drag by (dx, dy) screen pixels, at `pps` pixels per second and `pxs` pixels per semitone. Patches are against the
 * edits the drag began with.
 */
export function dragPatches(d: Drag, dx: number, dy: number, pps: number, pxs: number, mods: Mods, snap: Snap): { readonly patches: ReadonlyMap<string, NoteEditPatch>; readonly tip: Tip | null } {
  const out = new Map<string, NoteEditPatch>();
  const lead = d.notes.find((n) => n.id === d.primary) ?? d.notes[0];
  if (lead === undefined) return { patches: out, tip: null };
  const up = -dy;
  switch (d.tool) {
    case 'center': {
      const was = lead.edit?.centerOffsetCents ?? 0;
      const raw = lead.center + was + (up / pxs) * 100;
      const landed = Number.isFinite(lead.center) ? snapCents(raw, lead.target, snap, mods.alt) : raw;
      const delta = landed - (lead.center + was);
      for (const n of d.notes) {
        const v = round((n.edit?.centerOffsetCents ?? 0) + delta, 0.1);
        out.set(n.id, patchOf({ centerOffsetCents: Math.abs(v) < 0.05 ? null : v }));
      }
      return { patches: out, tip: { unit: 'cents', value: round(was + delta, 0.1) } };
    }
    case 'drift':
    case 'vibrato':
    case 'level':
    case 'formant': {
      const field = d.tool === 'drift' ? 'driftScale' : d.tool === 'vibrato' ? (mods.shift ? 'vibratoRateScale' : 'vibratoDepthScale') : d.tool === 'level' ? 'gainDb' : 'formantSemitones';
      const per = d.tool === 'level' ? 8 : d.tool === 'formant' ? 24 : 120;
      const neutral = field === 'gainDb' || field === 'formantSemitones' ? 0 : 1;
      const [lo, hi] = field === 'gainDb' ? [-24, 12] : field === 'formantSemitones' ? [-6, 6] : field === 'vibratoRateScale' ? [0.5, 1.5] : [0, 2];
      const step = field === 'gainDb' ? 0.1 : field === 'formantSemitones' ? 0.05 : 0.01;
      const amount = up / per;
      const leadV = (lead.edit?.[field] as number | undefined) ?? neutral;
      for (const n of d.notes) {
        const v = clamp(round(((n.edit?.[field] as number | undefined) ?? neutral) + amount, step), lo, hi);
        out.set(n.id, patchOf({ [field]: Math.abs(v - neutral) < step / 2 ? null : v } as NoteEditPatch));
      }
      const shown = clamp(round(leadV + amount, step), lo, hi);
      return { patches: out, tip: { unit: field === 'gainDb' ? 'db' : field === 'formantSemitones' ? 'st' : 'scale', value: shown } };
    }
    case 'transition': {
      const horizontal = Math.abs(dx) > Math.abs(dy);
      const amount = horizontal ? dx / 120 : up / 120;
      let shown = 1;
      for (const n of d.notes) {
        const tr = n.edit?.transition ?? {};
        const key = horizontal ? 'timeScale' : 'depthScale';
        const v = clamp(round((tr[key] ?? 1) + amount, 0.01), 0, 2);
        if (n.id === lead.id) shown = v;
        const next = { ...tr, [key]: v };
        const empty = (next.timeScale ?? 1) === 1 && (next.depthScale ?? 1) === 1 && next.retuneMs === undefined;
        out.set(n.id, patchOf({ transition: empty ? null : next }));
      }
      return { patches: out, tip: { unit: 'scale', value: shown } };
    }
    case 'timing': {
      const field = d.part === 'onset' ? 'onsetShiftMs' : 'endShiftMs';
      const was = lead.edit?.[field] ?? 0;
      let ms = was + (dx / pps) * 1000;
      /* Snapped to the written time within 20 ms (Alt: free). */
      const written = d.part === 'onset' ? lead.writtenStart : lead.writtenEnd;
      const sounding = d.part === 'onset' ? lead.start : lead.end;
      if (!mods.alt && written !== null) {
        const landed = sounding - was / 1000 + ms / 1000;
        if (Math.abs(landed - written) <= 0.02) ms = (written - (sounding - was / 1000)) * 1000;
      }
      ms = Math.round(clamp(ms, -400, 400));
      const delta = ms - was;
      for (const n of d.notes) {
        const v = Math.round(clamp((n.edit?.[field] ?? 0) + delta, -400, 400));
        out.set(n.id, patchOf({ [field]: v === 0 ? null : v } as NoteEditPatch));
      }
      return { patches: out, tip: { unit: 'ms', value: ms } };
    }
    default:
      return { patches: out, tip: null };
  }
}

/** The arrow keys: pitch by `step` cents, or the whole note by `step` ms. */
export function nudgePatch(edit: NoteEdit | undefined, axis: 'pitch' | 'time', step: number): NoteEditPatch {
  if (axis === 'pitch') {
    const v = round((edit?.centerOffsetCents ?? 0) + step, 0.1);
    return { centerOffsetCents: Math.abs(v) < 0.05 ? null : v };
  }
  const on = clamp((edit?.onsetShiftMs ?? 0) + step, -400, 400), off = clamp((edit?.endShiftMs ?? 0) + step, -400, 400);
  return { onsetShiftMs: on === 0 ? null : on, endShiftMs: off === 0 ? null : off };
}

/** A double click with the center tool: the note onto its target (or the nearest semitone without one). */
export function toTarget(n: DragNote): NoteEditPatch {
  if (!Number.isFinite(n.center)) return {};
  const goal = n.target ?? round(n.center, 100);
  const v = round(goal - n.center, 0.1);
  return { centerOffsetCents: Math.abs(v) < 0.05 ? null : v };
}

/** The kind of a new region (the region tool's choice) and the value it starts with. */
export type RegionKind = 'breath' | 'sibilance' | 'level' | 'formant';

export const REGION_START: Readonly<Record<RegionKind, { readonly field: 'breathDb' | 'sibilanceDb' | 'gainDb' | 'formantSemitones'; readonly value: number }>> = {
  breath: { field: 'breathDb', value: -6 },
  sibilance: { field: 'sibilanceDb', value: -4 },
  level: { field: 'gainDb', value: -3 },
  formant: { field: 'formantSemitones', value: 0.5 }
};
