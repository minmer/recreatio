/**
 * 2026-12-31 (0171, DECISIONS.md R30, R31) — A LINK THAT WAS HANDED OVER, OPENED FOR THE FIRST TIME: one press, and the person has a link of their own; the one in the
 * message opens nothing any more. And the closed door: another link has taken the place of this one, when, and what helps.
 */

import { useEffect, useRef, useState } from 'react';

import { fmtDate, rich, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import ComeBackHere from './ComeBack';
import { FirstOpen } from './FirstOpen';
import { useGoneAt } from './goneHere';
import { OwnLinkBox } from './OwnLinkBox';
import { openHanded, sayNotMe, takeLink, type LinkEnded, type LinkHere } from './ownLink';
import { openNamed } from './seat';
import { linkTo, passLink } from './seatKeep';

const bold = { b: (s: string, key: number) => <strong key={key}>{s}</strong> };

export default function LinkArrival({ token, said, path, onAgain, onPass }: { token: string; said: LinkHere | LinkEnded; path: string; onAgain: () => void; onPass: () => void }) {
  if (said.state === 'ended') return <Closed token={token} said={said} path={path} onPass={onPass} />;
  /* First the questions, as at every first opening (0046). */
  if (said.verify !== null) return <FirstOpen token={token} challenge={{ seatId: said.seatId, verify: said.verify }} onPassed={onAgain} />;
  return <TakeOver token={token} here={said} onPass={onPass} />;
}

function TakeOver({ token, here, onPass }: { token: string; here: LinkHere; onPass: () => void }) {
  const t = useT();
  /** `undefined`: being opened; `null`: the key in the address does not fit. */
  const [seatKey, setSeatKey] = useState<Uint8Array | null | undefined>(undefined);
  const [by, setBy] = useState<string | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const note = here.notes.find((one) => one.kind === 'leader') ?? null;

  useEffect(() => {
    let alive = true;
    void openHanded(token, here).then(async (key) => {
      if (!alive) return;
      setSeatKey(key);
      if (key === null || note === null) return;
      const name = await openNamed(key, here.seatId, note.bySealed, note.byRoleId);
      if (alive) setBy(name);
    });
    return () => { alive = false; };
  }, [token, here]); // eslint-disable-line react-hooks/exhaustive-deps

  const take = async () => {
    if (seatKey == null) return;
    setBusy(true);
    setFailed(null);
    try {
      const link = await takeLink(token, here.seatId, seatKey, { handed: true });
      passLink(link.token);
      setMine(linkTo(link.token));
    } catch (e) {
      const code = e instanceof WorkspaceError ? (e.detail as { readonly code?: unknown } | null)?.code : undefined;
      setFailed(code === 'link-ended' ? t('seats.arrival.tooLate') : e instanceof WorkspaceError ? e.message : t('seats.arrival.failed'));
    } finally { setBusy(false); }
  };

  if (mine !== null) {
    return (
      <section className="wk-narrow" data-link-mine="">
        <h1 className="wk-h1">{t('seats.arrival.yours')}</h1>
        <p className="wk-lede">{t('seats.arrival.yoursText')}</p>
        <OwnLinkBox url={mine} />
        <p>{t('seats.arrival.private')}</p>
        <div className="wk-actions"><button type="button" className="wk-btn" onClick={onPass} data-link-go="">{t('seats.arrival.go')}</button></div>
      </section>
    );
  }

  const date = note === null ? '' : fmtDate(new Date(note.at), { day: 'numeric', month: 'long' }, t.lang);
  return (
    <section className="wk-narrow" data-link-handed="">
      <h1 className="wk-h1">{t('seats.arrival.title')}</h1>
      {note !== null && <p className="wk-lede">{by === null ? t('seats.arrival.made', { date }) : t('seats.arrival.madeBy', { name: by, date })}</p>}
      {seatKey === null
        ? <p className="wk-error" role="alert">{t('seats.bar.locked')}</p>
        : <p>{rich(t('seats.arrival.says'), bold)}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {seatKey !== null && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || seatKey === undefined} onClick={() => void take()} data-link-take="">
            {busy ? t('seats.arrival.taking') : t('seats.arrival.take')}
          </button>
        </div>
      )}
    </section>
  );
}

function Closed({ token, said, path, onPass }: { token: string; said: LinkEnded; path: string; onPass: () => void }) {
  const t = useT();
  const [told, setTold] = useState<'asks' | 'busy' | 'done' | 'failed'>('asks');
  /* Whoever can come back with their account does that: one button for one wish, and that one lets them in. */
  const back = useRef(false);
  if (useGoneAt(path).length > 0) back.current = true;
  const maySay = said.maySay === true && !back.current;
  const say = async (): Promise<void> => {
    setTold('busy');
    try { await sayNotMe(token); setTold('done'); } catch { setTold('failed'); }
  };
  const date = fmtDate(new Date(said.at), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  /* What helps depends on whether an account holds the place: then whoever leads makes no new link (R30), except where two say that it is theirs (R36). */
  const advice = said.held !== true ? 'leader' : said.claimed === true ? 'claimed' : 'account';
  return (
    <section className="wk-narrow" data-link-ended={said.kind}>
      <h1 className="wk-h1">{t('seats.closed.title')}</h1>
      <p className="wk-lede">{said.kind === 'leader' ? t('seats.closed.leader', { date }) : said.kind === 'first' ? t('seats.closed.first', { date }) : t(said.kind === 'back' ? 'seats.closed.back' : 'seats.closed.person', { date })}</p>
      {/* R36 — whoever is signed in with an account that somebody took away can come back from here. */}
      <ComeBackHere path={path} onBack={onPass} />
      <ul>
        {said.kind === 'leader' ? <li>{t('seats.closed.newest')}</li> : <li>{t('seats.closed.wasYou')}</li>}
        {said.kind !== 'first' && <li>{t('seats.back.closed')}</li>}
        {said.held === true && <li>{t('seats.closed.account')}</li>}
        {!maySay && !back.current && <li data-link-advice={advice}>{advice === 'claimed' ? t('seats.closed.claimed') : advice === 'account' ? t('seats.noWay.closed') : said.kind === 'leader' ? t('seats.closed.askLost') : t('seats.closed.wasNotYou')}</li>}
      </ul>
      {maySay && (
        <div className="wk-note" data-link-not-me={told}>
          {told === 'done' ? <p role="status">{t('seats.closed.notMeDone')}</p> : <p>{t('seats.closed.notMe')}</p>}
          {told === 'failed' && <p className="wk-error" role="alert">{t('seats.closed.notMeFailed')}</p>}
          {told !== 'done' && <div className="wk-actions"><button type="button" className="wk-btn" disabled={told === 'busy'} onClick={() => void say()} data-link-not-me-yes="">{told === 'busy' ? t('seats.closed.notMeDoing') : t('seats.closed.notMeDo')}</button></div>}
        </div>
      )}
      <p>{t('seats.closed.nothingLost')}</p>
      <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" onClick={onPass} data-link-on="">{t('seats.closed.on')}</button></div>
    </section>
  );
}
