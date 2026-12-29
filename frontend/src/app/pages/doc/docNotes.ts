/**
 * 2026-12-29 — WHAT A PAGE TELLS ITS AUTHOR: this date has passed, this form is closed, this no longer exists, this has no content — each with
 * the one press that puts it right. Pure; the words stand in `pageDocEdit.json` (`note.<key>`), the presses in `PageNotes.tsx` and `DocEditor.tsx`.
 */

import type { DraftPart } from '../page';
import { text } from '../part';
import { typedContent } from './docContent';
import type { Seen } from './docLive';

export type NoteKey =
  | 'past' | 'cancelled' | 'closed' | 'gone' | 'lostSome' | 'unset' | 'blank'
  | 'nameless' | 'noMasses' | 'noDates' | 'noEvents' | 'noGroups' | 'noSource' | 'ownPast';

/** What one press does. `choose`/`write`: opens the thing where this is asked. */
export type Fix = 'remove' | 'reopen' | 'choose' | 'write' | 'name' | 'why' | 'masses' | 'calendar' | 'after';

export interface Note {
  readonly key: NoteKey;
  readonly fix: Fix;
  /** Visitors do not see the thing as it is. A closed form or a cancelled date they do see. */
  readonly hidden: boolean;
}

const note = (key: NoteKey, fix: Fix, hidden = true): Note => ({ key, fix, hidden });

/**
 * `own`: the page of this event itself; its head says that it is over. `about`: the page is about one event, so its form needs no name; anywhere
 * else "Sign-up" alone leaves open for what. The name of a form is sealed: a visitor sees it only once the author puts it there.
 */
export function noteOf(part: Pick<DraftPart, 'kind' | 'config'>, seen: Seen | undefined, own = false, about = own): Note | null {
  if (typedContent(part) === false) return note(part.kind === 'writing' ? 'unset' : 'blank', part.kind === 'writing' ? 'choose' : 'write');
  if (seen === undefined) return null;
  switch (seen.state) {
    case 'past': return own ? (seen.faces?.[0]?.after == null ? note('ownPast', 'after', false) : null) : note('past', 'remove');
    case 'cancelled': return own ? null : note('cancelled', 'remove', false);
    case 'closed': return note('closed', 'reopen', false);
    case 'gone': return note('gone', 'choose');
    case 'unset': return note('unset', 'choose');
    case 'empty':
      if (part.kind === 'masses') return note('noMasses', 'masses');
      if (part.kind === 'calendar') return note('noDates', 'calendar');
      if (part.kind === 'events') {
        if (text(part.config, 'areas') === '') return note('noSource', 'choose');
        return ['', 'event'].includes(text(part.config, 'type')) ? note('noEvents', 'why') : note('noGroups', 'why');
      }
      return null;
    case 'there':
      if (part.kind === 'form' && !about && text(part.config, 'title') === '') return note('nameless', 'name', false);
      return (seen.lost?.length ?? 0) > 0 ? note('lostSome', 'choose', false) : null;
    default: return null;
  }
}
