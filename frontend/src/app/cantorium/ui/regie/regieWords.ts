/**
 * 2026-12-26 — THE CONTROL ROOM IN WORDS (documentation/CANTORIUM.md "Control room"): where a place is, what is wrong with a note in one
 * plain sentence, why a place is to be sung again and how, what a remedy does. Only what was measured surely is said. Browser glue
 * over `cantoriumRegie`.
 */

import type { useT } from '../../../core/i18n';
import type { Heard } from '../../dsp/regie/marks';
import { suspects } from '../../dsp/regie/marks';
import type { Remedy } from '../../dsp/regie/remedies';
import type { Reason } from '../../dsp/regie/retakes';
import type { NoteFact } from '../../dsp/regie/types';
import { wordAt } from '../../dsp/regie/words';
import type { VersionRef, QuestionKind } from '../../store/model';
import type { ControlRoom, RoomView } from './room';

export type T = ReturnType<typeof useT>;

export const quoted = (t: T, words: string): string => (words === '' ? t('cantoriumRegie.place.noWords') : words);
export const barWords = (t: T, room: ControlRoom, at: number): string => t('cantoriumRegie.place.bar', { bar: room.bar(at) });
export const takeWords = (t: T, view: RoomView, take: string | null): string => (take === null ? '' : t('cantoriumRegie.place.take', { n: view.numbers.get(take) ?? 0 }));

/** The word a written note is sung on, else "here". */
function wordOf(t: T, view: RoomView, target: number | null | undefined): string {
  const w = target === null || target === undefined ? '' : wordAt(view.targets, target);
  return w === '' ? t('cantoriumRegie.place.here') : t('cantoriumRegie.place.word', { word: w });
}

/** What the Cantorium thinks is wrong with a note, one sentence. */
export function faultWords(t: T, view: RoomView, note: NoteFact | null, heard: Heard | null): string {
  if (heard !== null && heard.cut !== null) return t('cantoriumRegie.fault.cut');
  if (heard !== null && heard.edited) return t('cantoriumRegie.fault.edited');
  if (note === null) return t('cantoriumRegie.fault.none');
  const chip = suspects(note)[0], word = wordOf(t, view, note.target);
  if (chip === undefined) return t('cantoriumRegie.fault.nothing', { word });
  const sinks = chip === 'low' && note.sag <= -15 && Math.abs(note.cents) < 12;
  const key = sinks ? 'sag' : chip;
  const size = Math.round(Math.abs(sinks ? note.sag : chip === 'early' || chip === 'late' ? note.ms : chip === 'tone' ? note.drift : note.cents));
  return t(`cantoriumRegie.fault.${key}`, { word, size });
}

/** Why a place is to be sung again, and how. */
export function reasonWords(t: T, view: RoomView, reason: Reason, takes: number): string {
  return t(`cantoriumRegie.retake.reason.${reason.key}`, { word: wordOf(t, view, reason.note), count: Math.max(1, takes) });
}

/** One hint after a round. */
export const hintWords = (t: T, view: RoomView, reason: Reason): string => t(`cantoriumRegie.retake.hint.${reason.key}`, { word: wordOf(t, view, reason.note) });

export function remedyWords(t: T, view: RoomView, r: Remedy): string {
  if (r.kind === 'take' || r.kind === 'part') return t(`cantoriumRegie.remedy.${r.kind}`, { n: view.numbers.get(r.take) ?? 0 });
  return t(`cantoriumRegie.remedy.${r.kind}`);
}

/** A take that reaches beyond its line, because nothing can be cut nearer. */
export const reachWords = (t: T, room: ControlRoom, reach: { readonly from: number; readonly to: number }): string => t('cantoriumRegie.place.reach', { from: room.bar(Math.max(0, reach.from)), to: room.bar(reach.to - 0.05) });

/** What a version of a question was (said after the answer). */
export function versionWords(t: T, view: RoomView, kind: QuestionKind, v: VersionRef, other: VersionRef): string {
  if (kind === 'take') return takeWords(t, view, v.take);
  if (kind === 'cut') { const key = (v.cut ?? 0) < (other.cut ?? 0) ? 'cutEarlier' : 'cutLater'; return t(`cantoriumRegie.version.${key}`); }
  const s = v.strength ?? 0, key = s === 0 ? 'asSung' : s === 1 ? 'corrected' : 'lightly';
  return t(`cantoriumRegie.version.${key}`);
}
