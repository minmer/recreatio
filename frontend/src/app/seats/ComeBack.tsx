/**
 * 2026-12-31 (0171, DECISIONS.md R36) — SOMEBODY TOOK YOUR ACCOUNT AWAY FROM THIS PLACE: until when it can come back, and one button, "I did not do this".
 * The same in the list of places (`Account.tsx`), on the page of the place and at the closed door (`ComeBackHere`).
 *
 * Afterwards it shows the new link, and says that another account may be connected as well: coming back takes nobody away.
 */

import { useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { comeBack, whyNotBack, type CameBack } from './wayBack';
import { useGoneAt, type Returnable } from './goneHere';
import { OwnLinkBox } from './OwnLinkBox';

export function ComeBack({ gone, onBack }: { gone: Returnable; onBack?: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [came, setCame] = useState<CameBack | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const day = (iso: string): string => fmtDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);

  const back = async (): Promise<void> => {
    setBusy(true);
    setFailed(null);
    try { setCame(await comeBack(gone.seatId)); }
    catch (e) {
      const why = whyNotBack(e);
      setFailed(why !== null ? t(`seats.back.${why}`) : e instanceof WorkspaceError ? e.message : t('seats.back.failed'));
    } finally { setBusy(false); }
  };

  if (came !== null) {
    return (
      <div className="wk-note wk-own-link" data-seat-back="done">
        <p className="wk-done" role="status">{t('seats.back.done', { group: gone.areaName })}</p>
        {came.url !== null && <><p>{t('seats.back.link')}</p><OwnLinkBox url={came.url} /></>}
        {came.others > 0 && <p data-seat-back-others={came.others}>{t('seats.back.others')}</p>}
        {onBack !== undefined && <div className="wk-actions"><button type="button" className="wk-btn" onClick={onBack} data-seat-back-on="">{t('seats.arrival.go')}</button></div>}
      </div>
    );
  }

  return (
    <div className="wk-note wk-own-link" data-seat-back="offer">
      <p>{t('seats.back.says', { group: gone.areaName, date: day(gone.at) })}</p>
      <p>{t('seats.back.until', { date: day(gone.until) })}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} onClick={() => void back()} data-seat-back-yes="">{busy ? t('seats.back.doing') : t('seats.back.do')}</button>
      </div>
    </div>
  );
}

/** On the page of the place, and at the closed door. What was offered stays until the person goes on: the new link is shown in it. */
export default function ComeBackHere({ path, onBack }: { path: string; onBack?: () => void }) {
  const now = useGoneAt(path);
  const [seen, setSeen] = useState<readonly Returnable[]>([]);
  const all = [...seen, ...now.filter((one) => !seen.some((had) => had.seatId === one.seatId))];
  if (all.length !== seen.length) setSeen(all);
  return <>{all.map((one) => <ComeBack key={one.seatId} gone={one} onBack={() => { setSeen([]); onBack?.(); }} />)}</>;
}
