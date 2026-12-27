/**
 * 2026-12-25 — A NEW SESSION, THE CHOICES BEFORE IT IS MADE (documentation/CANTORIUM.md "Data model", order §7, §9): the tracks a
 * score suggests — one per score voice, the role guessed from the voice's name (Lead/Solo/Melodie → lead; S/A/T → harmony, the
 * first of them lead when no voice says it is; B/Bas/Bass → bass; a percussion part or VP/Beatbox → vocal percussion) — and the
 * extras added by hand (a double of a track, VP without a score part, a harmony not in the score); the address word
 * `?nuty=<library>~<entry>~<item>` that opens the dialog with a Library score chosen. Names of extras are words of the screen,
 * given by the caller. Pure.
 */

import type { Score } from '../../music/score/score';
import { voicesOf } from '../../music/score/tempo';
import type { TrackRole } from '../dsp/types';

/** A track as the dialog edits it; `key` is local to the dialog (ids are made when the session is). */
export interface DraftTrack {
  readonly key: string;
  readonly name: string;
  readonly role: TrackRole;
  readonly part?: { readonly partId: string; readonly voice: string };
  /** A double: the key of the track it doubles (its guide once made). */
  readonly doubleOf?: string;
}

const LEAD = /\b(lead|solo|melod\w*|prowadz\w*|główn\w*|glown\w*|haupt\w*)\b/i;
const BASS = /^(b|bs|bas|bass|basso|bassi|basse|bariton\w*|baritone)\b|\bbas(s|so)?\b/i;
const VP = /\b(vp|perc\w*|perkus\w*|beat\s?box\w*|drums?|schlag\w*)\b/i;
const UPPER = /^(s|a|t|sop\w*|alt\w*|ten\w*|mezzo\w*|countert\w*)\b/i;

/** The role a voice of this name suggests (without the "first upper voice is lead" rule). Pure. */
export function roleOfVoice(name: string, percussion = false): TrackRole {
  const n = name.trim();
  if (percussion || VP.test(n)) return 'vp';
  if (LEAD.test(n)) return 'lead';
  if (BASS.test(n)) return 'bass';
  return 'harmony';
}

/** One track per voice of the score, with roles; the first upper voice leads when no voice is named lead. Pure. */
export function tracksFromScore(score: Score): DraftTrack[] {
  const percussive = new Set(score.parts.filter((p) => p.percussion).map((p) => p.id));
  const tracks = voicesOf(score).map((v, i): DraftTrack => ({
    key: `v${i}`, name: v.name.trim() === '' ? `${i + 1}` : v.name.trim(), role: roleOfVoice(v.name, percussive.has(v.partId)),
    part: { partId: v.partId, voice: v.voice }
  }));
  if (!tracks.some((t) => t.role === 'lead')) {
    const first = tracks.findIndex((t) => t.role === 'harmony' && UPPER.test(t.name));
    const at = first >= 0 ? first : tracks.findIndex((t) => t.role === 'harmony');
    if (at >= 0) tracks[at] = { ...tracks[at]!, role: 'lead' };
  }
  return tracks;
}

let serial = 0;
/** A fresh local key for a track added by hand. */
export const draftKey = (): string => `x${(serial += 1)}`;

/** The order of a score source in the address `?nuty=<library>~<entry>~<item>`; null when it is not one. Pure. */
export function parseNuty(value: string | null): { readonly libraryId: string; readonly entryId: string; readonly itemId: string } | null {
  if (value === null) return null;
  const parts = value.split('~').map((s) => s.trim());
  if (parts.length !== 3 || parts.some((p) => p === '' || !/^[A-Za-z0-9_-]+$/.test(p))) return null;
  return { libraryId: parts[0]!, entryId: parts[1]!, itemId: parts[2]! };
}

/** A title for a session from its score (the score's title, else the file name without extension). Pure. */
export function titleFrom(score: Score | null, fileName: string): string {
  const own = score?.title.trim() ?? '';
  return own !== '' ? own : fileName.replace(/\.(musicxml|mxl|xml)$/i, '').trim();
}

/** Score files a session can use, by name. Pure. */
export const isScoreName = (name: string): boolean => /\.(musicxml|mxl|xml)$/i.test(name.trim());

/** The tracks in the order they are made, with doubles pointing at the index of their track. Pure. */
export function orderedTracks(drafts: readonly DraftTrack[]): { readonly track: DraftTrack; readonly guide: number | null }[] {
  return drafts.map((track) => {
    const g = track.doubleOf === undefined ? -1 : drafts.findIndex((d) => d.key === track.doubleOf);
    return { track, guide: g >= 0 ? g : null };
  });
}
