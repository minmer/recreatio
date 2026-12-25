/**
 * "LAST CONTACT" — the second section of the person window (joint 6): the newest lines every module gives
 * (`traces.ts`). Without a source, or without a line and nothing missing, the section stays away.
 *
 * What was not looked at is said in one line (rule 10), with one button when a source can open it; then the lines are
 * asked again (joint 3, `ui/Missing.tsx`). Without anything that could open them, the line stands alone.
 */

import { useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { Missing } from '../ui/Missing';
import { closeSheet } from './personStore';
import type { PersonRef } from './refs';
import { PERSON_ORDER, registerPersonSection, type SectionResult } from './sections';
import { lastContactOf, type LastContact } from './traces';

interface Data {
  refs: PersonRef[];
  found: LastContact;
}

function LastContactView({ data }: { data: Data }) {
  const t = useT();
  const [found, setFound] = useState(data.found);
  const openRest = async () => {
    await Promise.all(found.openers.map((open) => open().catch(() => undefined)));
    setFound(await lastContactOf(data.refs, new AbortController().signal));
  };
  return (
    <>
      {found.lines.length > 0 && (
        <ul className="wk-side-list" data-person-last="">
          {found.lines.map((line, at) => (
            <li key={`${line.source}-${at}`} data-trace={line.source}>
              <span className="wk-side-main"><a className="wk-link" href={line.open} onClick={closeSheet}>{line.what}</a></span>
              <span className="wk-side-quiet">{fmtDate(line.at, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang)}</span>
            </li>
          ))}
        </ul>
      )}
      {found.lines.length === 0 && <p className="wk-side-quiet">{t('people.lastContact.none')}</p>}
      {found.missing.length > 0 && found.openers.length > 0 && <Missing stores={found.missing.map((name) => ({ name }))} onOpen={openRest} />}
      {found.missing.length > 0 && found.openers.length === 0 && (
        <p className="wk-side-locked" data-trace-missing="">{t('people.lastContact.missing', { stores: found.missing.join(', ') })}</p>
      )}
      {found.failed && <p className="wk-side-quiet">{t('people.lastContact.partly')}</p>}
    </>
  );
}

registerPersonSection<Data>({
  id: 'last-contact',
  order: PERSON_ORDER.lastContact,
  title: 'people.section.lastContact',
  load: async (input, signal): Promise<SectionResult<Data>> => {
    const found = await lastContactOf(input.refs, signal);
    if (found.lines.length === 0 && found.missing.length === 0) {
      if (found.failed) throw new Error('traces');
      return { state: 'none' };
    }
    return { state: 'shown', data: { refs: input.refs, found }, locked: false };
  },
  View: LastContactView
});
