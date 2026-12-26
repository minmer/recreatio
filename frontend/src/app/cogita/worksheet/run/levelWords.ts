/**
 * 2026-12-26 (night order, part 2 point 16) — THE LEVELS IN WORDS (`workspace/taskLevels.ts`): how a task was done, whether doing it again
 * counts now, what a try gave. The same words on the bench, in a worksheet without one, and on the map.
 */

import { fmtDate, type T } from '../../../core/i18n';
import { countsAt, countsFrom, type RepeatEnd, type TaskLevel, type TaskStanding } from '../../workspace/taskLevels';

/** "done" · "without help" · "without help and without mistakes". */
export const levelWord = (level: TaskLevel, t: T): string => t(`bench.level.l${level}`);

/** From when a repeat counts again: the time, tomorrow with its day. */
export function whenWord(at: number, now: number, t: T): string {
  const sameDay = new Date(at).toDateString() === new Date(now).toDateString();
  return fmtDate(new Date(at), { ...(sameDay ? {} : { weekday: 'long' as const }), hour: '2-digit', minute: '2-digit' }, t.lang);
}

/** What doing it again gives, said before it begins: it counts, it is practice until …, or the highest level is reached. */
export function againSays(s: TaskStanding, now: number, t: T): string {
  if (s.level === 3) return t('bench.again.best');
  return countsAt(s, now) ? t('bench.again.counts') : t('bench.again.practice', { time: whenWord(countsFrom(s), now, t) });
}

/** What stands on the sign of a finished task: the level of this try, and what it means. */
export function trySays(i: { readonly standing: TaskStanding | null; readonly end: RepeatEnd | null; readonly now: number; readonly t: T }): { readonly level: TaskLevel; readonly says: string } | null {
  const { standing, end, now, t } = i;
  if (standing === null || standing.level === 0) return null;
  if (end === null) {
    return { level: standing.level, says: standing.level === 3 ? t('bench.again.best') : t('bench.again.first', { time: whenWord(countsFrom(standing), now, t) }) };
  }
  const best = levelWord(end.best, t);
  return {
    level: end.level,
    says: !end.counted && end.best < 3 ? t('bench.again.wasPractice', { level: best, time: whenWord(countsFrom(standing), now, t) })
      : end.counted && end.level > end.before ? t('bench.again.higher') : t('bench.again.stays', { level: best })
  };
}
