/**
 * PEOPLE-AND-GROUPS.md §9, Abschnitt 3 — DIE EINSENDUNGEN eines Menschen im Personenfenster: je Formular, das der
 * Betrachter in der Kanzlei führt (der Dienst prüft es, `Where.cs` R3), der Name, das Datum, die Antworten (das
 * Panel der Kanzlei selbst, `EntryDeskPanel`) und der Weg in die Liste an genau diesen Menschen. Eine Einsendung in
 * einem Formular, dessen Bereich er liest, aber nicht führt: „hier ist etwas — nicht für Dich geöffnet".
 */

import { fmtDate, t as tr, useT } from '../core/i18n';
import { registerPersonSection, PERSON_ORDER, resultOf, type SectionResult } from '../people/sections';
import { dateOf, deskEntries, type DeskEntry } from '../people/sheetData';
import { closeSheet } from '../people/personStore';
import { registerTraces } from '../people/traces';
import { whereOfAll } from '../people/where';
import { formNewsPath } from '../routes';
import { entryQueryString, NO_FILTER } from './entryDesk';
import { EntryDeskPanel } from './FormPeople';

/** Der Weg in die Kanzlei, an diesen Menschen (`?wpis=`). */
export const officeEntryPath = (formId: string, registrationId: string): string =>
  `${formNewsPath(formId)}${entryQueryString({ id: registrationId, filter: NO_FILTER, from: null })}`;

function EntriesView({ data }: { data: DeskEntry[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-person-entries="">
      {data.map((e) => {
        const at = dateOf(e.item.at);
        return (
          <li key={e.row.s.registrationId} data-entry={e.row.s.registrationId}>
            <span className="wk-side-main"><strong>{e.desk.module?.name ?? t('people.forms.unnamed')}</strong></span>
            {at !== null && <span className="wk-side-quiet">{fmtDate(at, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang)}</span>}
            <a className="wk-link" href={officeEntryPath(e.desk.formId, e.row.s.registrationId)} onClick={closeSheet}>{t('people.forms.open')}</a>
            <details className="wk-fold">
              <summary>{t('people.forms.answers')}</summary>
              <EntryDeskPanel desk={e.desk} row={e.row} ring={e.ring} sections={['answers', 'extensions']} />
            </details>
          </li>
        );
      })}
    </ul>
  );
}

registerPersonSection<DeskEntry[]>({
  id: 'forms',
  order: PERSON_ORDER.forms,
  title: 'people.section.forms',
  load: async (input): Promise<SectionResult<DeskEntry[]>> => {
    const { entries, locked } = await deskEntries(input.where);
    return resultOf(entries, locked);
  },
  View: EntriesView
});

/* Joint 6 — last contact: each form entry of this person in an office the viewer leads, on the day it came in. */
registerTraces({
  id: 'forms',
  load: async (refs) => {
    const { entries } = await deskEntries(await whereOfAll(refs));
    return {
      lines: entries.flatMap((e) => {
        const at = dateOf(e.item.at ?? e.row.s.submittedAt);
        return at === null ? [] : [{ at, what: tr('people.trace.form', { form: e.desk.module?.name ?? tr('people.forms.unnamed') }), open: officeEntryPath(e.desk.formId, e.row.s.registrationId) }];
      })
    };
  }
});
