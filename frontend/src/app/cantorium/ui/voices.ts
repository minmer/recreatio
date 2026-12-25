/**
 * 2026-12-25 — THE VOICES' COLOURS AND ROLES ON SCREEN (documentation/CANTORIUM.md "Data model"): a track keeps a palette slot in
 * `TrackDoc.color` (`'v1'` … `'v8'`, given in order when a session is made); without one its place in the session decides. The
 * colours themselves live in `ui/cantorium.css` (`.ct-v1` … `.ct-v8` set `--ct-voice` and `--ct-voice-soft`, light and dark), so
 * every screen — the track rows, the karaoke line, the editor's blobs, the mixer's strips — draws a voice in the same colour; a
 * canvas reads `--ct-voice` from an element carrying the class. Pure.
 */

import type { TrackRole } from '../dsp/types';
import type { TrackDoc } from '../store/model';

/** The roles in the order a chooser offers them. */
export const ROLES: readonly TrackRole[] = ['lead', 'harmony', 'bass', 'vp', 'double', 'extra'];

const VOICE_SLOTS = 8;

/** The palette slot (1 … 8) of a track: its stored `v<n>`, else its place in the session. */
export function voiceSlot(track: Pick<TrackDoc, 'color'>, index: number): number {
  const m = /^v([1-8])$/.exec(track.color ?? '');
  return m !== null ? Number(m[1]) : (((index % VOICE_SLOTS) + VOICE_SLOTS) % VOICE_SLOTS) + 1;
}

/** The class that gives an element the voice's colours. */
export const voiceClass = (slot: number): string => `ct-v${slot}`;

/** The stored colour of the n-th track of a new session. */
export const slotColor = (index: number): string => `v${(index % VOICE_SLOTS) + 1}`;
