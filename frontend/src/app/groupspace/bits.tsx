/** Small parts more than one page of the entrance needs. */

import type { ReactNode } from 'react';

import { useT } from '../core/i18n';
import type { ThingLine } from '../people/things';
import { farWords } from '../ui/trail/far';
import { Stop } from '../ui/trail/Trail';
import { viewPath } from '../routes';

/** The service could not be asked: that is said, and never shown as "there is nothing". */
export function Away({ onAgain, why }: { readonly onAgain: () => void; readonly why?: string }) {
  const t = useT();
  return (
    <div className="gs-page gs-plain" role="alert" data-group-away="">
      <h1 className="wk-h1">{t(why === undefined ? 'groupHome.away.title' : 'groupHome.away.failed')}</h1>
      <p className="gs-say">{why === undefined || why === '' ? t('groupHome.away.body') : why}</p>
      <div className="wk-actions"><button type="button" className="wk-btn" onClick={onAgain}>{t('groupHome.away.again')}</button></div>
    </div>
  );
}

/** One line under everything when a part is missing because it could not be asked. */
export function PartsMissing({ onAgain }: { readonly onAgain: () => void }) {
  const t = useT();
  return (
    <p className="gs-missing" role="status" data-group-missing="">
      {t('groupHome.away.parts')} <button type="button" className="wk-btn wk-btn-line" onClick={onAgain}>{t('groupHome.away.again')}</button>
    </p>
  );
}

const DAY: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
const HOUR: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

export const dayWords = (iso: string, locale: string): string => new Date(iso).toLocaleDateString(locale, DAY);

/** "Sunday, 11 January, 18:00, parish hall". */
export function dateWords(line: ThingLine, locale: string, withDay = true): string {
  const d = line.date!;
  const start = new Date(d.start);
  return [withDay ? start.toLocaleDateString(locale, DAY) : null, d.allDay ? null : start.toLocaleTimeString(locale, HOUR), d.place].filter(Boolean).join(', ');
}

export function DateStop({ line, hue, now, end }: { readonly line: ThingLine; readonly hue: number; readonly now: Date; readonly end?: ReactNode }) {
  const t = useT();
  const d = line.date!;
  const start = new Date(d.start);
  return (
    <Stop hue={hue} title={line.label} href={line.href === null || !line.href.startsWith(viewPath('calendar')) ? undefined : line.href} state={d.cancelled ? 'gone' : undefined} end={end}
      sub={<>{dateWords(line, t.locale)}{d.cancelled ? `, ${t('groupHome.dates.cancelled')}` : start > now ? ` (${farWords(start, now, t.locale, d.allDay)})` : ''}</>} />
  );
}

/** When something was said: the hour today, else the day. */
export function whenWords(iso: string, now: Date, locale: string): string {
  const at = new Date(iso);
  return at.toDateString() === now.toDateString() ? at.toLocaleTimeString(locale, HOUR) : at.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
