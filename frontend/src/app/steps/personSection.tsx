/**
 * PEOPLE-AND-GROUPS.md §9, Abschnitte 4 und 5 — AUFGABEN UND SCHRITTE eines Menschen, und SEIN NÄCHSTES TREFFEN.
 *
 * Beides kommt aus der Kanzlei der Formulare, die der Betrachter führt (`people/sheetData.ts` `deskEntries`):
 * die Schritte zeigt das Panel der Kanzlei selbst (abhaken wie dort), das nächste Treffen ist der früheste kommende
 * Tag einer Aufgabe mit Terminen (`nextDay`) oder ein gewählter Termin („Wybierz termin").
 */

import { dayText, nextDay } from './candidateTasks';
import { keyOf } from '../core/dayMath';
import { fmtDate, useT } from '../core/i18n';
import { EntryDeskPanel } from '../forms/FormPeople';
import { registerPersonSection, PERSON_ORDER, resultOf, type SectionResult } from '../people/sections';
import { deskEntries, type DeskEntry } from '../people/sheetData';

/* -- Schritte ---------------------------------------------------------------------------------------------- */

function StepsView({ data }: { data: DeskEntry[] }) {
  const t = useT();
  return (
    <div className="wk-side-sections" data-person-steps="">
      {data.map((e) => (
        <div key={e.row.s.registrationId}>
          {data.length > 1 && <p className="wk-side-quiet">{e.desk.module?.name ?? t('people.forms.unnamed')}</p>}
          <EntryDeskPanel desk={e.desk} row={e.row} ring={e.ring} sections={['steps']} />
        </div>
      ))}
    </div>
  );
}

registerPersonSection<DeskEntry[]>({
  id: 'steps',
  order: PERSON_ORDER.steps,
  title: 'people.section.steps',
  load: async (input): Promise<SectionResult<DeskEntry[]>> => {
    const { entries, locked } = await deskEntries(input.where);
    return resultOf(entries.filter((e) => e.row.states.length > 0), locked);
  },
  View: StepsView
});

/* -- Das nächste Treffen ----------------------------------------------------------------------------------- */

export interface Meeting {
  key: string;
  /** `YYYY-MM-DD` — oder, bei einem gewählten Termin, sein Anfang. */
  day: string;
  startsAt: string | null;
  label: string;
  form: string | null;
}

/** Rein — `app-people-check`: die kommenden Tage aus den Aufgaben und gewählten Terminen, der früheste zuerst. */
export function meetingsOf(entries: readonly Pick<DeskEntry, 'row' | 'desk'>[], today: string, now: Date = new Date()): Meeting[] {
  const out: Meeting[] = [];
  for (const e of entries) {
    for (const state of e.row.states) {
      const task = state.task;
      if (task !== undefined && (task.phase === 'upcoming' || task.phase === 'active')) {
        const day = nextDay(task.plan, today);
        if (day !== null) out.push({ key: `${e.row.s.registrationId}:${state.key}`, day, startsAt: null, label: state.label, form: e.desk.module?.name ?? null });
      }
      const chosen = state.booking?.chosen ?? null;
      if (chosen !== null && new Date(chosen.startsAt) > now) {
        out.push({ key: `${e.row.s.registrationId}:${state.key}:b`, day: keyOf(new Date(chosen.startsAt)), startsAt: chosen.startsAt, label: state.label, form: e.desk.module?.name ?? null });
      }
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.startsAt ?? '').localeCompare(b.startsAt ?? '')).slice(0, 3);
}

function MeetingView({ data }: { data: Meeting[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-person-meeting="">
      {data.map((m) => (
        <li key={m.key}>
          <span className="wk-side-main"><strong>{m.startsAt === null ? dayText(m.day) : fmtDate(new Date(m.startsAt), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }, t.lang)}</strong></span>
          <span className="wk-side-quiet">{m.form === null ? m.label : t('people.meeting.of', { what: m.label, form: m.form })}</span>
        </li>
      ))}
    </ul>
  );
}

registerPersonSection<Meeting[]>({
  id: 'meeting',
  order: PERSON_ORDER.meeting,
  title: 'people.section.meeting',
  load: async (input): Promise<SectionResult<Meeting[]>> => {
    const { entries } = await deskEntries(input.where);
    /* Verschlossenes sagt schon „Einsendungen": hier nur, was offen ist. */
    return resultOf(meetingsOf(entries, keyOf(new Date())), false);
  },
  View: MeetingView
});
