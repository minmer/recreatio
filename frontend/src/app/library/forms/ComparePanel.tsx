/** FORMS — "Compare with the present breviary": the check of the code (`compare.ts`), run here over the real texts. It stores nothing and sends nothing. */
import { useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { addDays } from '../liturgy/calendar';
import { composeAllHours, composeOffice } from '../liturgy/compose';
import { OFFICE_HOURS } from '../liturgy/defaults';
import type { CalendarContext, LitEntity } from '../liturgy/schema';
import { slotTitle } from '../liturgy/slotTitle';
import type { Ground } from '../versions/load';
import { differences, type Difference } from './compare';
import { hourForm, type Shelf } from './hour';

interface Props { readonly date: string; readonly context: CalendarContext; readonly entities: readonly LitEntity[]; readonly shelf: Shelf; readonly ground: Ground; readonly choices: Readonly<Record<string, string>> }
interface State { readonly days: number; readonly done: number; readonly hours: number; readonly lines: number; readonly found: readonly Difference[]; readonly running: boolean }
/** More than so many are not listed; that they are more is said. */
const AT_MOST = 200;

/** Every hour of one day, by itself and as "the whole day" shows it, and the little hours with the other psalms. */
export function* comparedDay(date: string, { context, entities, shelf, ground, choices }: Omit<Props, 'date'>): Generator<{ readonly lines: number; readonly found: readonly Difference[] }> {
  const all = [...OFFICE_HOURS.map((h) => () => composeOffice(date, h, context, entities, { psalmody: 'current', choices })), ...(['terce', 'sext', 'none'] as const).map((h) => () => composeOffice(date, h, context, entities, { psalmody: 'complementary', choices }))];
  for (const make of all) { const c = make(); yield { lines: c.slots.reduce((n, s) => n + s.parts.reduce((k, p) => k + p.lines.length, 0), 0), found: differences(c, hourForm(c, shelf), ground) }; }
  for (const c of composeAllHours(date, context, entities, choices)) yield { lines: 0, found: differences(c, hourForm(c, shelf), ground) };
}

export default function ComparePanel(props: Props) {
  const t = useT(), [state, setState] = useState<State | null>(null), stop = useRef(false);
  const run = async (days: number) => {
    stop.current = false;
    let s: State = { days, done: 0, hours: 0, lines: 0, found: [], running: true };
    setState(s);
    for (let n = 0; n < days && !stop.current; n += 1) {
      for (const one of comparedDay(addDays(props.date, n), props)) {
        s = { ...s, hours: s.hours + 1, lines: s.lines + one.lines, found: one.found.length === 0 ? s.found : [...s.found, ...one.found] };
        /* the page stays usable: after every hour the browser may do something else */
        await new Promise((go) => setTimeout(go, 0));
        if (stop.current) break;
      }
      s = { ...s, done: n + 1 };
      setState(s);
    }
    setState({ ...s, running: false });
  };
  const seen = new Set<string>(), rows = (state?.found ?? []).filter((d) => { const key = [d.date, d.hour, d.place, d.present, d.form].join('\n'); return seen.has(key) ? false : seen.add(key) !== undefined; });
  return (
    <section className="brv-compare" data-compare={state === null ? '' : state.running ? 'running' : 'done'}>
      <h2 className="wk-h3">{t('arrangements.compare.title')}</h2>
      <p className="brv-quiet">{t('arrangements.compare.says')} {t('arrangements.compare.fetched')}</p>
      <p className="brv-row">
        <button type="button" className="wk-btn" disabled={state?.running === true} onClick={() => void run(1)}>{t('arrangements.compare.day')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={state?.running === true} onClick={() => void run(31)}>{t('arrangements.compare.month')}</button>
        {state?.running === true && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => { stop.current = true; }}>{t('arrangements.compare.stop')}</button>}
      </p>
      {state !== null && (
        <div role="status">
          <p>{state.running ? t('arrangements.compare.running', { done: state.done, days: state.days }) : rows.length === 0 ? t('arrangements.compare.same', { days: state.done, hours: state.hours, lines: state.lines }) : t('arrangements.compare.differs', { count: rows.length, days: state.done })}</p>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="brv-differences">
          {rows.slice(0, AT_MOST).map((d, i) => (
            <li key={i}><strong>{d.date} · {t(`liturgy.hours.${d.hour}`)}{d.label === '' ? '' : ` · ${slotTitle(d.label, t)}`}</strong>
              <dl><dt>{t('arrangements.compare.present')}</dt><dd>{d.present || t('arrangements.compare.nothing')}</dd><dt>{t('arrangements.compare.form')}</dt><dd>{d.form || t('arrangements.compare.nothing')}</dd></dl></li>
          ))}
        </ul>
      )}
      {rows.length > AT_MOST && <p className="brv-quiet">{t('arrangements.compare.more', { count: rows.length - AT_MOST })}</p>}
    </section>
  );
}
