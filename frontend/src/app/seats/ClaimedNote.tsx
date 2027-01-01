/**
 * 2026-12-31 (0171, DECISIONS.md R36) — TWO SAY THAT A PLACE IS THEIRS, for whoever leads: an account was taken away and came back, or somebody whose link ended says so at the closed door. Since when, which accounts
 * are connected, and the advice to talk to everybody. Here whoever leads can make a new link although an account is connected (`handLink.ts` `mayHandLink`),
 * unless they are in the place themselves.
 */

import { useEffect, useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { nameKey, ringOrNull } from '../core/names';
import { WorkspaceError } from '../core/session';
import { openIntakePrivate } from '../forms/intake';
import { askText } from '../ui/dialogs';
import { handLink, mayHandLink } from './handLink';
import { OwnLinkBox } from './OwnLinkBox';
import { loadSeatRows, loadSeats, officeSeatKey, openNamed, seatPath, type SeatRow } from './seat';

export default function ClaimedNote({ row, seatKey }: { row: Pick<SeatRow, 'seatId' | 'claims' | 'claimedAt' | 'claimHand'>; seatKey: () => Promise<Uint8Array> }) {
  const t = useT();
  const claims = row.claims ?? [];
  const mark = claims.map((one) => `${one.roleId}:${one.nameSealed ?? ''}`).join('|');
  const [names, setNames] = useState<readonly (string | null)[] | null>(null);
  useEffect(() => {
    let alive = true;
    void seatKey().catch(() => null).then((key) => Promise.all(claims.map((one) => openNamed(key, row.seatId, one.nameSealed, one.roleId)))).then((found) => { if (alive) setNames(found); });
    return () => { alive = false; };
  }, [row.seatId, mark]); // eslint-disable-line react-hooks/exhaustive-deps

  if (row.claimedAt == null || claims.length === 0 || names === null) return null;
  const called = names.map((name) => name ?? t('seats.own.who.account')).join(', ');
  const date = fmtDate(new Date(row.claimedAt), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  return (
    <div className="wk-note" data-seat-claimed={claims.length}>
      <p>{t('seats.back.lead', { names: called, date })}</p>
      <p data-seat-claim-hand={String(row.claimHand === true)}>{t(row.claimHand === true ? 'seats.back.leadHand' : 'seats.back.leadIn')}</p>
    </div>
  );
}

/** The key of a place, by the way whoever leads has to it. */
async function keyFor(areaId: string, row: SeatRow): Promise<Uint8Array> {
  const ring = await ringOrNull();
  const [area, intake] = await Promise.all([nameKey(areaId, row.epoch).then((k) => k ?? null, () => null), ring === null ? null : openIntakePrivate(areaId, ring).catch(() => null)]);
  const key = await officeSeatKey(row, area, intake);
  if (key === null) throw new Error('this place does not open here');
  return key;
}

/** On the page of a class that has no list of its people beside it: only the places two claim, with the name of each place and the button for a new link. */
export function ClaimedIn({ areaId }: { areaId: string }) {
  const [rows, setRows] = useState<readonly SeatRow[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const claimed = (await loadSeatRows(areaId)).seats.filter((row) => row.claimedAt != null && (row.claims?.length ?? 0) > 0 && row.revokedAt === null);
      const named = claimed.length === 0 ? [] : (await loadSeats(areaId, new Set(claimed.map((row) => row.seatId.toLowerCase())))).seats;
      if (alive) setRows(named);
    })().catch(() => undefined);
    return () => { alive = false; };
  }, [areaId]);
  return <>{rows.map((row) => <ClaimedPlace key={row.seatId} areaId={areaId} row={row} />)}</>;
}

function ClaimedPlace({ areaId, row }: { areaId: string; row: SeatRow }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const hand = async (): Promise<void> => {
    if (!(await askText(t('forms.links.theirsAsk')))) return;
    setBusy(true);
    setFailed(null);
    try { setUrl(seatPath(await handLink(row, await keyFor(areaId, row)), row.under)); }
    catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('seats.back.failed')); }
    finally { setBusy(false); }
  };
  return (
    <div data-seat-claimed-at={row.seatId}>
      {row.recipientName !== null && <h2 className="wk-h3">{row.recipientName}</h2>}
      <ClaimedNote row={row} seatKey={() => keyFor(areaId, row)} />
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {url !== null && <div data-seat-claim-link=""><p className="wk-done" role="status">{t('forms.links.theirsOnce')}</p><OwnLinkBox url={url} /></div>}
      {mayHandLink(row) && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void hand()} data-seat-claim-new="">{t('forms.links.theirsNew')}</button></div>}
    </div>
  );
}
