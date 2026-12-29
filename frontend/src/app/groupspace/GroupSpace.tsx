/**
 * 2026-12-29 (documentation/recreatio/DECISIONS.md R1, R2) — `#/moje`: MY GROUPS, and `#/moje/<area>`: THE ENTRANCE OF ONE GROUP.
 *
 * Every group has its entrance without anybody setting anything up: it is built from what the group has, for whoever stands there
 * (`caller.ts`). The same address serves a member with a link, one with an account, a parent, a leader, and somebody who does not belong
 * (`AskPage.tsx`). Hiding something here protects nothing: what is shown is what the service gave.
 */

import { useCallback, useEffect, useState } from 'react';

import { knowWho, type Who } from '../core/session';
import { useT } from '../core/i18n';
import { Loading } from '../ui/Loading';
import { AskPage } from './AskPage';
import { isAreaId, spotOf } from './arrange';
import { Away } from './bits';
import { callerId } from './caller';
import { EntrancePage } from './EntrancePage';
import { MyGroups } from './MyGroups';
import { useEntrance } from './useEntrance';
import './groupspace.css';

export function GroupSpace({ tail, onWho }: { readonly tail: readonly string[]; readonly onWho?: (who: Who) => void }) {
  const areaId = tail[0];
  return isAreaId(areaId)
    ? <GroupEntrance key={areaId.toLowerCase()} areaId={areaId} tail={tail.slice(1)} onWho={onWho} />
    : <MyGroups only={(id) => <GroupEntrance areaId={id} tail={[]} onWho={onWho} alone />} onWho={onWho} />;
}

function GroupEntrance({ areaId, tail, onWho, alone = false }: {
  readonly areaId: string; readonly tail: readonly string[]; readonly onWho?: (who: Who) => void;
  /** The only group of this browser: there is no list to go back to. */
  readonly alone?: boolean;
}) {
  const t = useT();
  const entrance = useEntrance(areaId);
  const { at, again } = entrance;
  const who = at.state === 'here' ? (at.caller.kind === 'account' ? at.caller.who : null) : at.state === 'stranger' ? at.stranger.who : null;
  useEffect(() => { if (who !== null) onWho?.(who); }, [who, onWho]);
  const [entered, setEntered] = useState(false);
  const signedIn = useCallback((one: Who) => { knowWho(one); onWho?.(one); setEntered(true); again(); }, [again, onWho]);

  if (at.state === 'asking') return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={3} /></div>;
  if (at.state === 'away') return <Away onAgain={again} />;
  if (at.state === 'failed') return <Away onAgain={again} why={at.why} />;
  if (at.state === 'stranger') return <AskPage key={at.stranger.who?.accountId ?? 'nobody'} areaId={areaId} stranger={at.stranger} onSignedIn={signedIn} again={again} entered={entered} />;
  return <EntrancePage key={callerId(at.caller)} entrance={entrance} caller={at.caller} spot={spotOf(tail[0])} item={tail[1]} alone={alone} />;
}

export default GroupSpace;
