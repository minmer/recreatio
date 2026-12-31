/**
 * 2026-12-29 (documentation/recreatio/DECISIONS.md R1, R2) — `#/moje`: MY GROUPS, and `#/moje/<area>`: THE ENTRANCE OF ONE GROUP.
 *
 * Every group has its entrance without anybody setting anything up: it is built from what the group has, for whoever stands there
 * (`caller.ts`). The same address serves a member with a link, one with an account, a parent, a leader, and somebody who does not belong
 * (`AskPage.tsx`). Hiding something here protects nothing: what is shown is what the service gave.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

import { knowWho, type Who } from '../core/session';
import { useT } from '../core/i18n';
import { Loading } from '../ui/Loading';
import { AskPage } from './AskPage';
import { entrancePath, isAreaId, spotOf } from './arrange';
import { Away } from './bits';
import { callerId } from './caller';
import { EntrancePage } from './EntrancePage';
import { entryFeatures, offersEntry } from './entry/model';
import { MyGroups } from './MyGroups';
import { useEntrance } from './useEntrance';
import './groupspace.css';

/* 0170 — how one enters, and who sees what: loaded only by whoever opens it. */
const EditEntry = lazy(() => import('./entry/EditEntry').then((m) => ({ default: m.EditEntry })));
const WhoSeesPage = lazy(() => import('./entry/WhoSees').then((m) => ({ default: m.WhoSeesPage })));
const HandPage = lazy(() => import('./entry/EnterPage').then((m) => ({ default: m.HandPage })));
const PartPage = lazy(() => import('./entry/PartPage').then((m) => ({ default: m.PartPage })));
const OlderGroup = lazy(() => import('./entry/OlderGroup').then((m) => ({ default: m.OlderGroup })));
const GroupsPage = lazy(() => import('./entry/GroupsPage').then((m) => ({ default: m.GroupsPage })));
const ENTRY_PAGES: readonly (string | undefined)[] = ['wejscie', 'kto-widzi', 'dodaj', 'czesc', 'czesci', 'grupy'];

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
  const [offered, setOffered] = useState<boolean | null>(null);
  const page = ENTRY_PAGES.includes(tail[0]) ? tail[0] : null;
  useEffect(() => { if (page !== null) void entryFeatures().then((f) => setOffered(offersEntry(f))); }, [page]);
  const signedIn = useCallback((one: Who) => { knowWho(one); onWho?.(one); setEntered(true); again(); }, [again, onWho]);

  if (at.state === 'asking') return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={3} /></div>;
  if (at.state === 'away') return <Away onAgain={again} />;
  if (at.state === 'failed') return <Away onAgain={again} why={at.why} />;
  if (at.state === 'stranger') return <AskPage key={at.stranger.who?.accountId ?? 'nobody'} areaId={areaId} stranger={at.stranger} onSignedIn={signedIn} again={again} entered={entered} />;
  if (page !== null && offered !== false) {
    const waiting = <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={4} /></div>;
    if (offered === null) return waiting;
    if (page === 'kto-widzi') return <Suspense fallback={waiting}><WhoSeesPage caller={at.caller} back={entrancePath(areaId)} again={again} /></Suspense>;
    if (page === 'grupy') return <Suspense fallback={waiting}><GroupsPage caller={at.caller} back={entrancePath(areaId)} again={again} /></Suspense>;
    if (page === 'czesc' && at.caller.kind === 'account' && tail[1] !== undefined) return <Suspense fallback={waiting}><PartPage key={tail[1]} caller={at.caller} part={tail[1]} back={entrancePath(areaId)} /></Suspense>;
    if (page === 'czesci' && at.caller.kind === 'account') return <Suspense fallback={waiting}><OlderGroup caller={at.caller} back={entrancePath(areaId)} /></Suspense>;
    if (page === 'dodaj' && who !== null) return <Suspense fallback={waiting}><HandPage areaId={areaId} who={who} back={entrancePath(areaId)} /></Suspense>;
    if (page === 'wejscie' && who !== null) return <Suspense fallback={waiting}><EditEntry areaId={areaId} who={who} back={entrancePath(areaId)} /></Suspense>;
  }
  return <EntrancePage key={callerId(at.caller)} entrance={entrance} caller={at.caller} spot={spotOf(tail[0])} item={tail[1]} alone={alone} />;
}

export default GroupSpace;
