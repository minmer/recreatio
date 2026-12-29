/**
 * VOM DATUM ZUM LITURGISCHEN TAG (2026-12-20) — mit dem Kalender der Liturgia (`library/liturgy/calendar.ts`): gerechnet, nicht
 * getippt. Eigene Feiern des Besitzers (seine Liturgia-Bibliothek) zählen mit. Nur im Arbeitsbereich — die Veröffentlichung
 * trägt den fertigen Schlüssel, die öffentliche Seite braucht keinen Kalender.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { addDays, isDate, resolveLiturgicalDay, temporal, weekdayOf } from '../../library/liturgy/calendar';
import { effectiveEntities } from '../../library/liturgy/defaults';
import { DEFAULT_CONTEXT } from '../../library/liturgy/schema';
import { entitiesOf } from '../../library/liturgy/resources';
import type { LibEntry } from '../../library/libraryKinds';

export interface LitDay {
  readonly key: string;
  readonly cycle: string;
  /** Der Name aus dem Kalender — für eine eigene Feier, die `litDay.ts` nicht kennt. */
  readonly title: string;
}

type Entities = ReturnType<typeof effectiveEntities>;
let kept: { source: readonly LibEntry[]; sig: string; all: Entities } | null = null;

/** Die Feiern: die eingebauten und die eigenen dieser Einträge (einmal je Stand gerechnet). */
function entitiesFrom(own: readonly LibEntry[]): Entities {
  const sig = `${own.length}:${own[0]?.id ?? ''}`;
  if (kept === null || kept.sig !== sig || kept.source !== own) kept = { source: own, sig, all: effectiveEntities(entitiesOf(own)) };
  return kept.all;
}

const days = new WeakMap<Entities, Map<string, LitDay | null>>();

/** Der Tag eines Datums — `null`: kein Datum. */
export function litDayOf(date: string, own: readonly LibEntry[] = NONE): LitDay | null {
  if (!isDate(date)) return null;
  const entities = entitiesFrom(own);
  let seen = days.get(entities);
  if (seen === undefined) { seen = new Map(); days.set(entities, seen); }
  const hit = seen.get(date);
  if (hit !== undefined) return hit;
  const made = compute(date, entities);
  seen.set(date, made);
  return made;
}
const NONE: readonly LibEntry[] = [];

function compute(date: string, entities: Entities): LitDay | null {
  try {
    const base = temporal(date);
    const day = resolveLiturgicalDay(date, DEFAULT_CONTEXT, entities);
    const feast = day.selected.id !== base.base.id;
    const sunday = base.weekday === 7 || (feast && (day.selected.rank === 'solemnity' || day.selected.rank === 'feast'));
    const cycle = sunday ? base.sundayCycle : base.weekdayCycle;
    if (feast) return { key: day.selected.id, cycle, title: day.selected.title };
    const md = date.slice(5);
    const fixed = base.weekday !== 7 && ((base.season === 'advent' && md >= '12-17') || base.season === 'christmas');
    return { key: fixed ? md : `${base.season}-${base.week}-${base.weekday}`, cycle, title: base.base.title };
  } catch {
    return null;
  }
}

/** Samstagabend ist oft schon die Messe vom Sonntag: der Sonntag danach zur Wahl — sonst nichts. */
export function sundayAfterSaturday(date: string, own: readonly LibEntry[] = NONE): LitDay | null {
  return isDate(date) && weekdayOf(date) === 6 ? litDayOf(addDays(date, 1), own) : null;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  kept = null;
});
