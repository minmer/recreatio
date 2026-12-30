/**
 * 0169 — WHOSE A BOOKING WITH ONLY A NAME IS. The office entered somebody by name; here it says which person of its own list that is.
 * A note for the office: that person gets no booking and no right from it, and nothing is ever proposed because names look alike — the
 * office searches and chooses. Afterwards the booking stands in the window of that person (`personSection.tsx`).
 */

import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { filterPeople, peopleNow, type PeopleRow } from '../people/peopleList';
import type { PersonRef } from '../people/refs';
import { officeNotes } from './resource';
import { isNoted, type Tied } from './tied';

/** So many matches at once. */
const OFFERED = 6;

/** What the service can note: a link or a person — never a contact of the own address book. Pure. */
export const notable = (row: Pick<PeopleRow, 'refs'>): PersonRef | null => row.refs.find((r) => r.kind === 'seat' || r.kind === 'person') ?? null;

export function WhoseBooking({ claim, onDone }: { readonly claim: Tied & { readonly claimId: string }; readonly onDone: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<readonly PeopleRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    void peopleNow().then((list) => { if (alive) setRows(list.rows.filter((r) => notable(r) !== null)); }, () => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [open]);

  const note = async (ref: PersonRef | null) => {
    setBusy(true);
    setFailed(null);
    try {
      await officeNotes(claim.claimId, ref);
      setOpen(false);
      setQuery('');
      onDone();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('common.failed'));
    } finally {
      setBusy(false);
    }
  };

  const hits = rows === null || query.trim() === '' ? [] : filterPeople(rows, query, undefined, t.lang).slice(0, OFFERED);
  const noted = isNoted(claim);

  if (!open) {
    return (
      <span data-whose="">
        <button type="button" className="wk-link-btn" disabled={busy} onClick={() => (noted ? void note(null) : setOpen(true))}>
          {noted ? t('bookings.whose.undo') : t('bookings.whose.ask')}
        </button>
        {failed !== null && <span className="wk-error" role="alert">{failed}</span>}
      </span>
    );
  }
  return (
    <span className="wk-appt-add" data-whose="open">
      <span className="wk-inline">
        <input type="search" value={query} autoFocus aria-label={t('bookings.whose.ask')} placeholder={t('bookings.whose.search')} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="wk-link-btn" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
      </span>
      {rows === null && <span role="status">{t('common.loading')}</span>}
      {hits.length > 0 && (
        <span className="wk-appt-hits">
          {hits.map((row) => (
            <button key={row.key} type="button" className="wk-appt-hit" disabled={busy} onClick={() => void note(notable(row))}>{row.name}</button>
          ))}
        </span>
      )}
      {rows !== null && query.trim() !== '' && hits.length === 0 && <span role="status">{t('bookings.whose.nobody')}</span>}
      <span className="wk-res-state">{t('bookings.whose.says')}</span>
      {failed !== null && <span className="wk-error" role="alert">{failed}</span>}
    </span>
  );
}
