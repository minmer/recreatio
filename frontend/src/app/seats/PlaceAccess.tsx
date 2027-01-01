/**
 * 2026-12-31 (0171, DECISIONS.md R30, R36) — WHO CAN OPEN THIS PLACE, for the person whose place it is: who has the link, which accounts are connected, a new
 * link, and what happened. The same on the page of the place (`LinkCare.tsx`, with the link) and in the account (`Account.tsx`, without one).
 *
 * <b>Every account is shown</b>, by name where it left one, and whether it leads the group. Nothing is refused because of that: whoever leads may have a
 * place of their own.
 *
 * <b>A new link asks about each account</b>: stays or goes. Nobody is chosen beforehand; an account that stays unnoticed would go on opening the place,
 * and one that goes unnoticed would lose it.
 *
 * <b>One's own account</b> can be disconnected here. If nobody else has a way in, the link is put before the person's eyes first.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { fmtDate, useT, type T } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { holdingOf, letGo, linkOfMine, newLinkOfMine, stateOfMine, type Holding } from './accountSeats';
import { OwnLinkBox } from './OwnLinkBox';
import { linkState, takeLink, type LinkNote, type PlaceAccount } from './ownLink';
import { openNamed, seatPath, type Link, type MySeatRow } from './seat';

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const codeOf = (e: unknown): unknown => (e instanceof WorkspaceError ? (e.detail as { readonly code?: unknown } | null)?.code : undefined);
const day = (iso: string, t: T): string => fmtDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);

interface Account extends PlaceAccount { readonly name: string | null; readonly mine: boolean }
interface Line { readonly key: string; readonly when: string; readonly who: string; readonly what: string }
interface Here {
  readonly own: boolean;
  readonly ownAt: string | null;
  readonly over: boolean;
  readonly exposed: boolean;
  readonly waits: boolean;
  readonly accounts: readonly Account[];
  readonly lines: readonly Line[];
  /** Two say that the place is theirs: an account that was taken away came back, or somebody with an old link said so. */
  readonly claimed: boolean;
  readonly holding: Holding | null;
  /** The link in force, if this account has it. */
  readonly kept: { readonly link: Link; readonly under: string | null } | null;
}

async function linesOf(notes: readonly LinkNote[], seatKey: Uint8Array | null, seatId: string, me: string | null, t: T): Promise<Line[]> {
  return Promise.all(notes.map(async (note, i) => {
    const [name, about] = await Promise.all([openNamed(seatKey, seatId, note.bySealed, note.byRoleId), openNamed(seatKey, seatId, note.aboutSealed, note.aboutRoleId)]);
    const who = note.byRoleId != null && me !== null && same(note.byRoleId, me) ? t('seats.own.who.you')
      : note.kind === 'leader' ? (name === null ? t('seats.own.who.leader') : t('seats.own.who.leaderNamed', { name }))
        : name ?? (note.byRoleId != null ? t('seats.own.who.account') : note.kind === 'away' ? t('seats.own.who.linkOut') : note.kind === 'claim' ? t('seats.own.who.linkOld') : t('seats.own.who.link'));
    const what = note.kind === 'away'
      ? note.aboutRoleId != null && me !== null && same(note.aboutRoleId, me) ? t('seats.own.was.awayYou') : about === null ? t('seats.own.was.awayUnknown') : t('seats.own.was.away', { name: about })
      : t(`seats.own.was.${note.kind}`);
    return { key: `${i}:${note.at}`, when: day(note.at, t), who, what };
  }));
}

async function look(seatId: string, token: string | null, row: MySeatRow | undefined, key: Uint8Array | null, t: T): Promise<Here | null> {
  const holding = await holdingOf(seatId, row).catch(() => null);
  const said = token !== null ? await linkState(token) : await stateOfMine(seatId);
  if (!said.ready || said.state === 'ended') return null;
  const seatKey = key ?? holding?.seatKey ?? null, me = holding?.seat.roleId ?? null;
  return {
    own: said.state === 'own', ownAt: said.ownAt, over: said.state === 'over', exposed: said.exposed, waits: said.waits === true,
    accounts: await Promise.all((said.holders ?? []).map(async (one) => ({ ...one, name: await openNamed(seatKey, seatId, one.nameSealed, one.roleId), mine: me !== null && same(one.roleId, me) }))),
    lines: await linesOf(said.notes, seatKey, seatId, me, t),
    claimed: said.claimedAt != null,
    holding, kept: holding === null ? null : await linkOfMine(holding).catch(() => null)
  };
}

export function PlaceAccess({ seatId, token = null, row, seatKey = null, start = null, onGone, onMade }: {
  seatId: string;
  /** The link of the page this stands on; without it everything goes through the account. */
  token?: string | null;
  row?: MySeatRow;
  seatKey?: Uint8Array | null;
  /** `link`: opened to make a new link, and nothing else is asked for (`BindSeat.tsx`). */
  start?: 'link' | null;
  /** The account of whoever is signed in has let the place go. */
  onGone?: () => void;
  onMade?: () => void;
}) {
  const t = useT();
  const [here, setHere] = useState<Here | null | undefined>(undefined);
  const [step, setStep] = useState<'link' | 'leave' | null>(start);
  /** Who is chosen: `true` stays, `false` goes; nobody is until somebody says so. */
  const [stays, setStays] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [made, setMade] = useState<{ readonly url: string; readonly link: Link } | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  /* After a new link the page comes again with it, while the old one is still being asked about. Only what is asked for now counts, whichever answer comes last. */
  const now = useRef('');
  now.current = `${seatId} ${token ?? ''}`;
  const load = useCallback(async () => {
    const got = await look(seatId, token, row, seatKey, t).catch(() => null);
    if (now.current === `${seatId} ${token ?? ''}`) setHere(got);
  }, [seatId, token, row, seatKey, t]);
  useEffect(() => { void load(); }, [load]);

  if (here == null) return here === null ? <p>{t('seats.own.unread')}</p> : null;

  const { holding, accounts } = here, others = accounts.filter((one) => !one.mine), mine = accounts.find((one) => one.mine);
  const called = (one: Account): string => one.name ?? t('seats.own.who.account');
  const mayMake = !here.over && (token !== null ? seatKey !== null : holding !== null && holding.seat.mayRenew === true);
  const decided = others.every((one) => stays.has(one.roleId));
  const lastWay = !here.over && !here.waits && !others.some((one) => one.person) && !(here.own && here.kept === null && made === null);
  const link = made?.link ?? here.kept?.link ?? null;
  const url = made?.url ?? (here.kept === null ? null : seatPath(here.kept.link, here.kept.under));

  const attempt = async (work: () => Promise<void>, wrong: string): Promise<void> => {
    setBusy(true);
    setFailed(null);
    try { await work(); }
    catch (e) { setFailed(codeOf(e) === 'last-way' ? t('seats.own.leave.last') : e instanceof WorkspaceError ? e.message : wrong); }
    finally { setBusy(false); }
  };
  const open = (which: 'link' | 'leave', away?: Account): void => {
    setFailed(null);
    setSaved(false);
    setStays(new Map(away === undefined ? [] : others.map((one) => [one.roleId, one.roleId !== away.roleId])));
    setStep(which);
  };
  const renew = (): Promise<void> => attempt(async () => {
    const choice = { away: others.filter((one) => stays.get(one.roleId) === false).map((one) => one.roleId), stay: others.filter((one) => stays.get(one.roleId) === true) };
    if (token !== null && seatKey !== null) {
      /* Whoever is signed in and holds the place gets the new link as well. */
      await takeLink(token, seatId, seatKey, { accounts: { away: choice.away, stay: mine === undefined ? choice.stay : [...choice.stay, mine] } });
    } else if (holding !== null) setMade(await newLinkOfMine(holding, choice));
    setStep(null);
    onMade?.();
    await load();
  }, t('seats.own.failed'));
  const firstLink = (): Promise<void> => attempt(async () => {
    if (holding === null) return;
    setMade(await newLinkOfMine(holding, { away: [], stay: others }));
    await load();
  }, t('seats.own.failed'));
  const leave = (): Promise<void> => attempt(async () => {
    if (holding === null) return;
    await letGo(holding, link);
    setStep(null);
    if (onGone !== undefined) onGone(); else await load();
  }, t('seats.own.leave.failed'));

  const whose: ReactNode = here.over ? null : (
    <p data-link-whose={here.own ? 'own' : 'known'}>
      {here.own && here.ownAt !== null
        ? t(others.length === 0 ? 'seats.own.onlyYou' : 'seats.own.youAndThey', { date: day(here.ownAt, t) })
        : t(here.exposed ? 'seats.own.exposed' : 'seats.own.known')}
    </p>
  );

  return (
    <div className="wk-own-link" data-place-access={accounts.length}>
      {whose}
      {here.waits && !here.over && <p className="wk-note" data-place-waits="">{t('seats.own.waits')}</p>}
      {here.claimed && !here.over && <p className="wk-note" data-place-two="">{t('seats.back.two')}{others.length > 0 ? ` ${t('seats.back.twoOther')}` : ''}</p>}

      {accounts.length > 0 && (
        <div>
          <h3 className="wk-h3">{t('seats.own.accounts')}</h3>
          <p>{t('seats.own.accountsSay')}</p>
          <ul className="wk-list">
            {accounts.map((one) => (
              <li className="wk-row" key={one.roleId} data-place-account={one.mine ? 'mine' : one.leads ? 'leads' : 'other'}>
                <span>
                  <strong>{one.mine ? t('seats.own.yours', { name: called(one) }) : called(one)}</strong>
                  <span className="wk-row-side"> · {t('seats.own.since', { date: day(one.since, t) })}{one.leads ? ` · ${t('seats.own.leads')}` : ''}</span>
                </span>
                {step === null && (one.mine
                  ? <button type="button" className="wk-link-btn" onClick={() => open('leave')} data-place-leave="">{t('seats.own.leave.do')}</button>
                  : mayMake && <button type="button" className="wk-link-btn" onClick={() => open('link', one)} data-place-away="">{t('seats.own.takeAway')}</button>)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {made !== null && step === null && <div data-link-made=""><p className="wk-done" role="status">{t('seats.own.made')}</p><OwnLinkBox url={made.url} /></div>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}

      {step === 'link' && (
        <div className="wk-note wk-own-link" role="group" aria-label={t('seats.own.new')}>
          <p>{t('seats.own.newSays')}</p>
          {others.length > 0 && <p>{t('seats.own.each')}</p>}
          {others.map((one) => (
            <fieldset className="wk-whom" key={one.roleId} data-place-choice={one.leads ? 'leads' : 'other'}>
              <legend>{called(one)}</legend>
              {[true, false].map((stay) => (
                <label key={String(stay)} className={stays.get(one.roleId) === stay ? 'is-on' : undefined}>
                  <input type="radio" name={`stays-${one.roleId}`} checked={stays.get(one.roleId) === stay} onChange={() => setStays(new Map([...stays, [one.roleId, stay]]))} data-place-stays={String(stay)} />
                  <span>{t(stay ? 'seats.own.stays' : 'seats.own.goes')}</span>
                </label>
              ))}
              <p>{t(one.leads ? 'seats.own.adviceLeads' : 'seats.own.advice')}</p>
            </fieldset>
          ))}
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy || !decided} onClick={() => void renew()} data-link-new-yes="">{busy ? t('seats.own.making') : t('seats.own.newYes')}</button>
            <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setStep(null)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}

      {step === 'leave' && holding !== null && (
        <div className="wk-note wk-own-link" role="group" aria-label={t('seats.own.leave.do')} data-place-leaving={lastWay ? 'last' : 'free'}>
          <p>{t('seats.own.leave.says')}</p>
          {lastWay && link === null ? (
            <>
              <p>{t('seats.own.leave.first')}</p>
              <div className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy} onClick={() => void firstLink()} data-place-first-link="">{busy ? t('seats.own.making') : t('seats.own.new')}</button>
                <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setStep(null)}>{t('common.cancel')}</button>
              </div>
            </>
          ) : (
            <>
              {url !== null && !here.over && (
                <>
                  <p>{t(lastWay ? 'seats.own.leave.keep' : 'seats.own.leave.mayKeep')}</p>
                  <OwnLinkBox url={url} />
                  {lastWay && <div className="wk-whom"><label className={saved ? 'is-on' : undefined}><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} data-place-saved="" /><span>{t('seats.own.leave.saved')}</span></label></div>}
                </>
              )}
              {!lastWay && url === null && !here.over && <p>{t('seats.own.leave.elsewhere')}</p>}
              <div className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy || (lastWay && !saved)} onClick={() => void leave()} data-place-leave-yes="">{busy ? t('seats.own.leave.doing') : t('seats.own.leave.do')}</button>
                <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setStep(null)}>{t('common.cancel')}</button>
              </div>
            </>
          )}
        </div>
      )}

      {step === null && mayMake && (
        <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" onClick={() => open('link')} data-link-new="">{t('seats.own.new')}</button></div>
      )}

      {here.lines.length > 0 && (
        <div>
          <h3 className="wk-h3">{t('seats.own.history')}</h3>
          <ul data-link-history="">{here.lines.map((line) => <li key={line.key}>{line.when} · {line.who}: {line.what}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export default PlaceAccess;
