/** FORMS — the addresses. Light: links load this and nothing else.
 *   #/workspace/library/brewiarz[/<library>[/<date>[/<hour>|caly-dzien[/ekran]]]]     the breviary as a form; without a date today, without an hour the one of the clock
 */
import { viewPath } from '../../routes';
import type { Hour } from '../liturgy/schema';

export const BREVIARY_STEP = 'brewiarz', WHOLE_DAY = 'caly-dzien', ON_SCREEN = 'ekran';
export type Office = Exclude<Hour, 'mass'>;
export const breviaryPath = (libraryId: string, date?: string, hour?: Office | 'all', screen = false): string =>
  viewPath('library', BREVIARY_STEP, libraryId, ...(date === undefined ? [] : [date, ...(hour === undefined ? [] : [hour === 'all' ? WHOLE_DAY : hour, ...(screen ? [ON_SCREEN] : [])])]));

/** The hour one is likely to pray now. The invitatory and the readings belong to no time of the clock; they are one tap away. */
export function officeAt(clock: number): Office {
  if (clock < 3) return 'compline';
  if (clock < 9) return 'lauds';
  if (clock < 11) return 'terce';
  if (clock < 14) return 'sext';
  if (clock < 16) return 'none';
  return clock < 20 ? 'vespers' : 'compline';
}
