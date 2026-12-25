/**
 * "LAST CONTACT" — the second section of the person window (joint 6): the newest lines every module gives
 * (`traces.ts`). Without a source, or without a line, the section stays away.
 *
 * Stand-in: "not opened here" is a plain line until the common line for missing stores exists in `ui/` (joint 3).
 */

import { fmtDate, useT } from '../core/i18n';
import { closeSheet } from './personStore';
import { PERSON_ORDER, registerPersonSection, type SectionResult } from './sections';
import { lastContactOf, type LastContact } from './traces';

function LastContactView({ data }: { data: LastContact }) {
  const t = useT();
  return (
    <>
      {data.lines.length > 0 && (
        <ul className="wk-side-list" data-person-last="">
          {data.lines.map((line, at) => (
            <li key={`${line.source}-${at}`} data-trace={line.source}>
              <span className="wk-side-main"><a className="wk-link" href={line.open} onClick={closeSheet}>{line.what}</a></span>
              <span className="wk-side-quiet">{fmtDate(line.at, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang)}</span>
            </li>
          ))}
        </ul>
      )}
      {data.missing.length > 0 && <p className="wk-side-locked" data-trace-missing="">{t('people.lastContact.missing', { stores: data.missing.join(', ') })}</p>}
      {data.failed && <p className="wk-side-quiet">{t('people.lastContact.partly')}</p>}
    </>
  );
}

registerPersonSection<LastContact>({
  id: 'last-contact',
  order: PERSON_ORDER.lastContact,
  title: 'people.section.lastContact',
  load: async (input, signal): Promise<SectionResult<LastContact>> => {
    const found = await lastContactOf(input.refs, signal);
    if (found.lines.length === 0 && found.missing.length === 0) {
      if (found.failed) throw new Error('traces');
      return { state: 'none' };
    }
    return { state: 'shown', data: found, locked: false };
  },
  View: LastContactView
});
