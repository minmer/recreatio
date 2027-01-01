/**
 * 2026-12-31 (0171, DECISIONS.md R30, R31) — A LINK WAS JUST OPENED: does it open the place, does it wait to be taken over, or has another one taken its
 * place? Asked once before the page is drawn, at one spot for every page a personal link can lead to (a page, a class, the place itself).
 *
 * What works goes on to the page. What does not is said by `LinkArrival.tsx` and by nothing else: no page stands half open behind it, and nobody reads
 * the places of somebody else that this browser may hold too. If the service cannot be asked, or is one of before, the page goes on as ever.
 */

import { useEffect, useState } from 'react';

import { Loading } from '../ui/Loading';
import LinkArrival from './LinkArrival';
import { followNext, linkState, type LinkEnded, type LinkHere } from './ownLink';
import { noteEnded, noteSeat, noteWaits, passLink, seatsExactly } from './seatKeep';

/** Longer than this nobody waits for the answer: the page says itself what does not open. */
const PATIENCE = 6000;

type Stopped = LinkEnded | LinkHere;

/** `null`: go on. */
async function look(token: string, path: string): Promise<Stopped | null> {
  const said = await Promise.race([linkState(token).catch(() => null), new Promise<null>((done) => { setTimeout(() => done(null), PATIENCE); })]);
  if (said === null || !said.ready) return null;
  if (said.state === 'handed') { noteWaits(token); return said; }
  if (said.state !== 'ended') { noteSeat(token, said.seatId); return null; }
  /* Its successor is in this browser, or in the account of whoever is signed in: then nothing is closed. */
  if (await followNext(token)) return null;
  noteEnded(token);
  await import('./accountSeats').then((m) => m.placesOfWhoever()).catch(() => undefined);
  return path !== '' && seatsExactly(path).length > 0 ? null : said;
}

/** `onHold`: it stops here until `onPass`. Which link is asked about: `seatKeep.ts` `linkToAsk`. */
export default function LinkGate({ token, path, onHold, onPass }: { token: string; path: string; onHold: () => void; onPass: () => void }) {
  const [said, setSaid] = useState<Stopped | null>(null);
  const [round, setRound] = useState(0);
  const pass = () => { passLink(token); onPass(); };
  useEffect(() => {
    let alive = true;
    void look(token, path).then((found) => {
      if (!alive) return;
      if (found === null) { pass(); return; }
      onHold();
      setSaid(found);
    });
    return () => { alive = false; };
  }, [token, path, round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (said === null) return <Loading />;
  return <LinkArrival key={`${said.state}:${round}`} token={token} said={said} path={path} onAgain={() => setRound((n) => n + 1)} onPass={pass} />;
}
