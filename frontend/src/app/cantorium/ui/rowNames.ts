/**
 * 2026-12-27 — A ROW IN WORDS (documentation/CANTORIUM.md "Rows"): the name of a track, and whose it is as soon as its written voice has
 * more than one row — „Sopran · Michał · an octave lower”. Every screen, file name and export names rows here.
 */

import type { useT } from '../../core/i18n';
import type { StudioIndex } from '../store/docs';
import type { SungAs } from '../store/model';
import { OCTAVE, rowsOfVoice } from '../store/sung';

type T = ReturnType<typeof useT>;

/** „as written”, „an octave lower”, „3 semitones higher”. */
export function whereWords(t: T, transpose: number): string {
  if (transpose === 0) return t('cantorium.row.written');
  const side = transpose < 0 ? 'lower' : 'higher', size = Math.abs(transpose), whole = size % OCTAVE === 0;
  return t(`cantorium.row.${whole ? 'octave' : 'semitones'}.${side}`, { count: whole ? size / OCTAVE : size });
}

/** A note to sing; sung elsewhere than written, both are said: „E4, an octave lower than the written E5”. */
export const targetWords = (t: T, note: string, written: string | null, transpose: number): string =>
  (written === null ? note : t('cantorium.row.under', { note, written, where: whereWords(t, transpose) }));

export const singerName = (index: StudioIndex, voice: string | undefined): string => (voice === undefined ? '' : index.voices.get(voice)?.doc.name.trim() ?? '');

/** Who and where, without the voice's name: „Michał · an octave lower”. */
export const sungWords = (t: T, index: StudioIndex, sung: SungAs): string =>
  [singerName(index, sung.voice) || t('cantorium.row.noSinger'), whereWords(t, sung.transpose ?? 0)].join(' · ');

export function rowName(t: T, index: StudioIndex, trackId: string): string {
  const own = index.tracks.get(trackId)?.doc;
  if (own === undefined) return '';
  const rows = rowsOfVoice(index, trackId), moved = rows.some((x) => (x.doc.transpose ?? 0) !== 0);
  const named = (id: string): string => {
    const d = index.tracks.get(id)!.doc, singer = rows.length > 1 ? singerName(index, d.voice) : '';
    const where = (d.transpose ?? 0) !== 0 || (rows.length > 1 && moved) ? whereWords(t, d.transpose ?? 0) : '';
    return [d.name, singer, where].filter((x) => x !== '').join(' · ');
  };
  const name = named(trackId), alike = rows.filter((x) => named(x.id) === name);
  return alike.length > 1 ? `${name} · ${alike.findIndex((x) => x.id === trackId) + 1}` : name;
}
