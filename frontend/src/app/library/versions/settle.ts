/**
 * VERSIONS — WHAT AN IMPORT WROTE, MADE WHOLE before it is stored: the words tidied, a pointer without its hash or beside own words left out, the
 * pieces of a division laid on the words. What does not fit is said and left out, never guessed. Pure.
 */
import { t } from '../../core/i18n';
import type { EntryData } from '../libraryKinds';
import { placeUnits, type PieceUnit } from '../liturgy/text';
import { divisionProblem, readUnits } from './divide';
import { isRev, revOf, tidy } from './revision';
import { readCarrier } from './types';

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x));

/** The divisions of a wording with these words ('': it only points at them; then a division must say itself for which words it is). */
export function settleDivisions(raw: unknown, text: string, warn: (n: number) => void): Record<string, unknown>[] {
  const rev = text === '' ? '' : revOf(text);
  return list(raw).flatMap((d, i) => {
    const pieces = list(d.units) as unknown as PieceUnit[], written = pieces.length > 0 && pieces.every((p) => typeof p.text === 'string');
    const placed = written && text !== '' ? placeUnits(text, pieces) : null;
    const units = written ? (placed !== null && 'units' in placed ? placed.units : []) : readUnits(pieces), on = written || !isRev(d.on) ? rev : d.on;
    if (units.length === 0 || on === '' || (on === rev && divisionProblem(text, units) !== null)) { warn(i + 1); return []; }
    return [{ ...d, on, units: units.map((u, k) => ({ ...u, id: u.id ?? `u${k + 1}` })) }];
  });
}

export function settleWording(data: EntryData, warn: (line: string) => void, where: string): EntryData {
  const out: Record<string, unknown> = { ...data }, text = tidy(typeof data.text === 'string' ? data.text : '');
  if (text === '') delete out.text; else out.text = text;
  if (data.from !== undefined) {
    const from = readCarrier(data.from);
    if (from === null) warn(t('versionKinds.warn.from', { where }));
    if (from !== null && text !== '') warn(t('versionKinds.warn.both', { where }));
    if (from === null || text !== '') delete out.from; else out.from = from;
  }
  if (out.text === undefined && out.from === undefined) warn(t('versionKinds.warn.empty', { where }));
  if (data.own === 'yes' && data.translates === undefined) warn(t('versionKinds.warn.own', { where }));
  if (data.divisions !== undefined) {
    const divisions = settleDivisions(data.divisions, text, (n) => warn(t('versionKinds.warn.division', { where, n })));
    if (divisions.length === 0) delete out.divisions; else out.divisions = divisions;
  }
  return out;
}
