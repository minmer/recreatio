/** Who waits to be let into a described group (0170), in the strip of whoever leads: the name, what else they answered, one press. */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { whenWords } from '../bits';
import type { AccountCaller } from '../caller';
import { saidDay } from './model';
import { givable, letInByEntry, putEntryAside, type EntryPeople, type EntryRequest } from './requests';

export function EntryRequests({ caller, people, requests, busy, act }: {
  readonly caller: AccountCaller; readonly people: EntryPeople; readonly requests: readonly EntryRequest[]; readonly busy: boolean;
  readonly act: (work: () => Promise<unknown>, done: string | null, changed?: boolean) => Promise<void>;
}) {
  const t = useT();
  const roles = givable(caller, people);
  const [picked, setPicked] = useState<string | null>(null);
  const roleId = picked ?? roles[0] ?? null;
  return (
    <section aria-label={t('groupHome.lead.requests', { count: requests.length })} data-entry-requests="">
      <h3>{t('groupHome.lead.requests', { count: requests.length })}</h3>
      {people.formId === null && <p className="gs-hint">{t('groupEntry.lead.sealed')}</p>}
      {/* Whoever asked with an account gets the group itself; a role is chosen only for a personal link. */}
      {roles.length > 1 && requests.some((r) => r.row.roleId === null) && (
        <label className="wk-field"><span>{t('groupEntry.edit.roles')}</span>
          <select value={roleId ?? ''} onChange={(e) => setPicked(e.target.value)}>{roles.map((id) => <option key={id} value={id}>{caller.me.names.get(id) ?? id.slice(0, 8)}</option>)}</select>
        </label>
      )}
      <ul className="gs-requests">
        {requests.map((r) => (
          <li key={r.row.registrationId} data-entry-request={r.row.registrationId}>
            <div className="gs-request-who">
              <b>{r.name ?? t('groupHome.lead.someone')}</b> <time dateTime={r.row.at}>{whenWords(r.row.at, new Date(), t.locale)}</time>
              {r.answers.length > 0 && <dl className="ge-answers">{r.answers.map((a, i) => <div key={i}><dt>{a.label}</dt><dd>{saidDay(a.value, t.locale)}</dd></div>)}</dl>}
              {r.name !== null && <p className="gs-hint">{t(r.row.group === true ? 'groupGoing.lead.typed' : 'groupHome.lead.typed')}</p>}
            </div>
            <div className="wk-actions">
              {/* Nobody is let in unread: one would not know whom. */}
              {r.name !== null && (roleId !== null || r.row.roleId !== null) && <button type="button" className="wk-btn" disabled={busy} data-entry-let-in="" onClick={() => { void act(() => letInByEntry(caller, people, r, roleId), t('groupHome.lead.isIn', { name: r.name! }), true); }}>{t('groupHome.lead.letIn')}</button>}
              {people.formId !== null && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-entry-aside="" onClick={() => { void act(() => putEntryAside(r), null); }}>{t('groupHome.lead.aside')}</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
