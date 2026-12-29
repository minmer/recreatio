/** 2026-12-29 — one note for the author, with the one press that puts it right. Used in the editor and in the list of pages. */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { viewPath } from '../../routes';
import { updateModule } from '../../modules/module';
import { Icon } from '../../ui/icons';
import type { DraftPart } from '../page';
import { idsOf, text } from '../part';
import type { Note } from './docNotes';
import { whyEmpty, type Waiting } from './docWhy';

export function DocNote({ note, part, name, onFix, onCalendar, onDone }: {
  readonly note: Note;
  readonly part: DraftPart;
  /** In a list of pages: which thing is meant. */
  readonly name?: string;
  /** `remove`, `choose`, `write`: the page itself changes. */
  readonly onFix: (fix: Note['fix']) => void;
  /** Show the dates of these calendars in place of the empty list of events. */
  readonly onCalendar?: (calendars: readonly string[]) => void;
  /** Something outside the page was put right: ask again. */
  readonly onDone: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [why, setWhy] = useState<{ waiting: readonly Waiting[]; calendars: readonly string[] } | null>(null);

  const press = async () => {
    if (note.fix !== 'reopen' && note.fix !== 'why') { onFix(note.fix); return; }
    setBusy(true);
    setFailed(null);
    try {
      if (note.fix === 'why') setWhy(await whyEmpty(part.config));
      else { await updateModule(part.moduleId ?? part.id, { closed: false }); onDone(); }
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed'));
    } finally {
      setBusy(false);
    }
  };
  const events = ['', 'event'].includes(text(part.config, 'type'));
  /* What lies in another view is a link, not a button. */
  const link = note.fix === 'masses' ? viewPath('calendar')
    : note.fix === 'calendar' ? viewPath('calendar')
      : note.fix === 'after' && text(part.config, 'area') !== '' ? viewPath('areas', text(part.config, 'area'), 'profil') : null;
  return (
    <div className="pd-note" data-note={note.key}>
      <Icon name="alert" />
      <div>
        <p>{name !== undefined && <strong>{name}: </strong>}{t(`pageDocEdit.note.${note.key}`)}{note.hidden && name === undefined && <> <small>{t('pageDocEdit.note.hidden')}</small></>}</p>
        {why === null ? (link !== null
          ? <a className="wk-btn wk-btn-quiet" href={link} data-fix={note.fix}>{t(`pageDocEdit.fix.${note.fix}`)}</a>
          : <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-fix={note.fix} onClick={() => void press()}>{t(`pageDocEdit.fix.${note.fix}`)}</button>) : (
          <div className="pd-why" data-why="">
            <p>{t(`pageDocEdit.why.${events ? 'rule' : 'ruleGroups'}`)}</p>
            {why.waiting.length > 0 && (
              <ul>{why.waiting.slice(0, 8).map((w) => (
                <li key={w.areaId}><a className="wk-link" href={viewPath('areas', w.areaId, 'profil')}>{w.name}</a>: {t(`pageDocEdit.why.${w.why}`)}</li>
              ))}</ul>
            )}
            {why.waiting.length === 0 && <p>{t(idsOf(text(part.config, 'areas')).length === 0 ? 'pageDocEdit.why.noAreas' : events ? 'pageDocEdit.why.none' : 'pageDocEdit.why.noneGroups')}</p>}
            {events && why.calendars.length > 0 && onCalendar !== undefined && (
              <button type="button" className="wk-btn wk-btn-quiet" data-why-calendar="" onClick={() => onCalendar(why.calendars)}>{t('pageDocEdit.why.calendar')}</button>
            )}
          </div>
        )}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      </div>
    </div>
  );
}
