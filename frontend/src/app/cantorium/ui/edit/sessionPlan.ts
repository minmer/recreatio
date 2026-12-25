/**
 * 2026-12-25 — WHICH TAKES THE EDITOR SHOWS AND PLAYS (documentation/CANTORIUM.md "Data model", "Editor"): per track the take being
 * edited (chosen in its lanes; else the active take, the comp's first take, the newest take), the pieces the track plays (the comp's
 * segments with their equal-power crossfades, as the mix plays them — or one take; the selected track plays the take being edited
 * when the comp does not use it, so what is edited is heard), and what the dimmed tracks draw. Comp edits (moving a border, choosing a
 * take for a phrase) give a new comp. Pure.
 */

import type { Phrase } from '../../dsp/takes';
import type { Comp, CompSegment, TakeDoc, TrackDoc } from '../../store/model';
import type { Doc } from '../../store/docs';
import type { PlayPiece } from './player';

/** The take a track shows for editing when none was chosen. */
export function defaultTake(track: TrackDoc, takes: readonly Doc<TakeDoc>[]): string | null {
  const ids = new Set(takes.map((t) => t.id));
  if (track.active !== undefined && ids.has(track.active)) return track.active;
  const seg = track.comp?.segments.find((s) => ids.has(s.take));
  if (seg !== undefined) return seg.take;
  return takes[takes.length - 1]?.id ?? null;
}

const hasComp = (track: TrackDoc): boolean => (track.comp?.segments.length ?? 0) > 0;

const lengthOf = (t: TakeDoc): number => t.samples / Math.max(1, t.sampleRate);

/** The pieces a track plays. `edited`: the take shown for editing (the selected track plays it alone when the comp does not hold it). */
export function playedPieces(track: TrackDoc, takes: ReadonlyMap<string, TakeDoc>, edited: string | null, selected: boolean): PlayPiece[] {
  const whole = (id: string): PlayPiece[] => {
    const t = takes.get(id);
    return t === undefined ? [] : [{ take: id, at: t.at, from: t.at, to: t.at + lengthOf(t), fadeIn: 0, fadeOut: 0 }];
  };
  if (hasComp(track)) {
    const segs = track.comp!.segments;
    if (selected && edited !== null && !segs.some((s) => s.take === edited)) return whole(edited);
    const out: PlayPiece[] = [];
    segs.forEach((s, i) => {
      const t = takes.get(s.take);
      if (t === undefined) return;
      const next = segs[i + 1];
      out.push({ take: s.take, at: t.at, from: s.from, to: s.to, fadeIn: i === 0 ? 0 : s.fadeMs / 1000, fadeOut: next === undefined ? 0 : next.fadeMs / 1000 });
    });
    return out;
  }
  const id = (selected ? edited : null) ?? track.active ?? edited;
  return id === null ? [] : whole(id);
}

/** What a dimmed track draws: its pieces' takes, each within its piece. */
export const clipsOf = (pieces: readonly PlayPiece[]): { readonly take: string; readonly clip: readonly [number, number] | null }[] =>
  pieces.map((p) => ({ take: p.take, clip: p.fadeIn === 0 && p.fadeOut === 0 && p.from === p.at ? null : [p.from, p.to] as const }));

/* -- comp edits ---------------------------------------------------------------------------------------------------------------- */

const MIN = 0.05;

/** Move the border between segment `i` and `i + 1` to session time `at` (kept inside both). */
export function moveBorder(comp: Comp, i: number, at: number): Comp {
  const a = comp.segments[i], b = comp.segments[i + 1];
  if (a === undefined || b === undefined) return comp;
  const t = Math.min(b.to - MIN, Math.max(a.from + MIN, at));
  const segments = comp.segments.map((s, k) => (k === i ? { ...s, to: t } : k === i + 1 ? { ...s, from: t } : s));
  return { segments, auto: false };
}

/** The borders of a comp (session s) — between consecutive segments. */
export const bordersOf = (comp: Comp | undefined): number[] => (comp?.segments ?? []).slice(1).map((s) => s.from);

/**
 * Use `take` for the phrase [from, to): the comp's segments there are cut out and the take's segment put in (a new comp starts from
 * the track's playing take around it). Neighbouring segments of the same take are joined.
 */
export function pickForPhrase(track: TrackDoc, takes: ReadonlyMap<string, TakeDoc>, take: string, phrase: Pick<Phrase, 'from' | 'to'>, fadeMs = 30): Comp {
  let segs: CompSegment[];
  if (hasComp(track)) segs = [...track.comp!.segments];
  else {
    const base = track.active ?? take;
    const t = takes.get(base);
    segs = t === undefined ? [] : [{ take: base, from: t.at, to: t.at + lengthOf(t), fadeMs }];
  }
  const out: CompSegment[] = [];
  for (const s of segs) {
    if (s.to <= phrase.from || s.from >= phrase.to) { out.push(s); continue; }
    if (s.from < phrase.from) out.push({ ...s, to: phrase.from });
    if (s.to > phrase.to) out.push({ ...s, from: phrase.to, fadeMs });
  }
  out.push({ take, from: phrase.from, to: phrase.to, fadeMs });
  out.sort((a, b) => a.from - b.from);
  const joined: CompSegment[] = [];
  for (const s of out) {
    const top = joined[joined.length - 1];
    if (top !== undefined && top.take === s.take && Math.abs(top.to - s.from) < 1e-6) joined[joined.length - 1] = { ...top, to: s.to };
    else joined.push(s);
  }
  return { segments: joined, auto: false };
}

/** Every segment's crossfade set to `fadeMs`. */
export const withFades = (comp: Comp, fadeMs: number): Comp => ({ ...comp, segments: comp.segments.map((s) => ({ ...s, fadeMs })) });
