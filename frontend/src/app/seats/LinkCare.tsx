/**
 * 2026-12-31 (0171, DECISIONS.md R30, R36) — YOUR LINK, on the page of the place: the address with which this person comes back, and who can open the place
 * (`PlaceAccess.tsx`). Folded: a secret that stands on the screen without being asked for is what the page wants to avoid. That accounts are connected, and
 * that one of them leads the group, stands outside of it: nobody has to look for that. That two say the place is theirs stands there too, until it was read.
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { OwnLinkBox } from './OwnLinkBox';
import { PlaceAccess } from './PlaceAccess';
import type { SeatView } from './seatContext';
import { linkTo } from './seatKeep';

/** The places of which this browser has shown in full that two say they are theirs. A mark is for good, so the place is enough. */
const READ = 'recreatio.seat-two-read';
const readHere = (): readonly string[] => {
  try { const kept: unknown = JSON.parse(window.localStorage.getItem(READ) ?? '[]'); return Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string') : []; } catch { return []; }
};
const noteRead = (seatId: string): void => {
  try { window.localStorage.setItem(READ, JSON.stringify([...readHere().filter((one) => one !== seatId), seatId].slice(-50))); } catch { /* Nothing is kept here: then it is said again. */ }
};

/** One sentence, and one way to read more. Opened once, it is gone at the next opening; the line in the fold stays (`PlaceAccess.tsx`). */
function TwoSay({ seatId }: { seatId: string }) {
  const t = useT();
  const [shown] = useState(() => !readHere().includes(seatId));
  if (!shown) return null;
  return (
    <div className="wk-note" data-place-told="">
      <p>{t('seats.back.told')}</p>
      <details className="wk-fold" onToggle={(e) => { if (e.currentTarget.open) noteRead(seatId); }}><summary>{t('seats.back.toldMore')}</summary><p>{t('seats.back.toldSays')}</p></details>
    </div>
  );
}

export function LinkCare({ seat, under }: { seat: Pick<SeatView, 'token' | 'seatId' | 'seatKey' | 'accounts' | 'leaderHolds' | 'claimed'>; under?: string | null }) {
  const t = useT();
  const { token, seatId, seatKey } = seat, accounts = seat.accounts ?? 0;
  const [shown, setShown] = useState(false);

  const local = linkTo(token, under);
  if (local === null) return null;

  return (
    <>
      {seat.claimed === true && <TwoSay key={seatId} seatId={seatId} />}
      <details className="wk-fold" onToggle={(e) => setShown(e.currentTarget.open)} data-link-care="">
        <summary>{t('seats.link.title')}</summary>
        {shown && (
          <>
            <p>{t('seats.link.hint')}</p>
            <OwnLinkBox url={local} paper={t('seats.page.yourPlace')} />
            <PlaceAccess seatId={seatId} token={token} seatKey={seatKey} />
          </>
        )}
      </details>
      {accounts > 0 && <p data-link-accounts={accounts}>{t('seats.own.connected', { count: accounts })}{seat.leaderHolds === true ? ` ${t('seats.own.connectedLeads')}` : ''}</p>}
    </>
  );
}
