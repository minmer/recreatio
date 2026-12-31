/**
 * Somebody stands at the entrance of a group and the group does not know them. The page never says what the group is called, nor whether
 * there is one: the service does not tell either. It says what one can do: sign in, open one's link, or ask to be let in.
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

import { ControllerClause } from '../areas/ControllerClause';
import { useT } from '../core/i18n';
import { loadMe, type Me } from '../core/me';
import { Unreachable, WorkspaceError, type Who } from '../core/session';
import { Loading } from '../ui/Loading';
import { loadAsk, MESSAGE_MAX, NAME_MAX, sendAsk, type Ask } from './ask';
import type { Stranger } from './caller';
import { useLookAgain } from './lookAgain';

const EnterBox = lazy(() => import('./entry/EnterPage').then((m) => ({ default: m.EnterBox })));
const SignIn = lazy(() => import('../shell/SignIn').then((m) => ({ default: m.SignIn })));
const Unlock = lazy(() => import('../shell/Unlock').then((m) => ({ default: m.Unlock })));

export function AskPage({ areaId, stranger, onSignedIn, again, entered }: {
  readonly areaId: string; readonly stranger: Stranger; readonly onSignedIn: (who: Who) => void; readonly again: () => void; readonly entered: boolean;
}) {
  const t = useT();
  const { who, locked, linkToAdd, linkThatAsks, holds } = stranger;
  /* 0170 — a link of this browser leads into this group, through its questions. */
  useEffect(() => { if (linkThatAsks !== null && !locked) window.location.replace(`#/dolacz/${encodeURIComponent(linkThatAsks)}`); }, [linkThatAsks, locked]);
  const [signing, setSigning] = useState(false);

  if (who !== null && locked) {
    return <div className="gs-page gs-plain" data-group-stranger="locked"><Suspense fallback={<Loading />}><Unlock who={who} onDone={again} why={t('groupHome.stranger.unlock')} /></Suspense></div>;
  }
  if (who === null && signing) {
    return <div className="gs-page gs-plain" data-group-stranger="signin"><Suspense fallback={<Loading />}><SignIn onDone={onSignedIn} /></Suspense></div>;
  }
  if (linkThatAsks !== null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={3} /></div>;
  return (
    <div className="gs-page gs-plain" data-group-stranger={who === null ? 'nobody' : 'signed-in'}>
      <h1 className="wk-h1">{t('groupHome.stranger.title')}</h1>
      {who === null ? (
        <Suspense fallback={<Loading lines={4} />}><EnterBox areaId={areaId} who={null} link={null} onIn={again} waiting={<p className="gs-hint">{t('groupEntry.enter.waitingKeep')}</p>} below={<p className="gs-signin">{t('links.join.haveAccount')} <button type="button" className="wk-link-btn" data-group-signin="" onClick={() => setSigning(true)}>{t('common.signIn')}</button></p>} none={<>
          <p className="gs-say">{t(holds ? 'groupHome.stranger.otherLink' : 'groupHome.stranger.nobody')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" data-group-signin="" onClick={() => setSigning(true)}>{t('groupHome.stranger.signIn')}</button>
            {holds && <a className="wk-btn wk-btn-line" href="#/moje">{t('groupHome.title')}</a>}
          </div>
          <p className="gs-hint">{t('groupHome.stranger.afterSignIn')}</p>
        </>} /></Suspense>
      ) : linkToAdd !== null ? (
        <>
          <p className="gs-say">{t('groupHome.stranger.linkHere')}</p>
          <div className="wk-actions"><a className="wk-btn" href={`#/dolacz/${encodeURIComponent(linkToAdd)}`}>{t('groupHome.stranger.addLink')}</a></div>
        </>
      ) : (
        <>
          <Suspense fallback={<Loading lines={4} />}><EnterBox areaId={areaId} who={who} link={null} onIn={again} none={<>
            <p className="gs-say">{t(entered ? 'groupHome.stranger.stillNot' : 'groupHome.stranger.signedIn')}</p>
            <AskBox areaId={areaId} who={who} onIn={again} />
          </>} /></Suspense>
          <p className="wk-actions"><a className="wk-btn wk-btn-line" href="#/moje">{t('groupHome.title')}</a></p>
        </>
      )}
    </div>
  );
}

/** While a request waits: `onAnswer` as soon as it does not any more. */
function useAnswered(areaId: string, waits: boolean, onAnswer: (ask: Ask | null) => void) {
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useLookAgain(waits, () => { void loadAsk(areaId).then((ask) => { if (live.current && ask?.mine !== 'waiting') onAnswer(ask); }, () => undefined); });
}

/** Asking to be let in by name: for a stranger, and for somebody who is here only through a link and wants to write. */
export function AskBox({ areaId, who, toWrite = false, onIn }: {
  readonly areaId: string; readonly who: Who; readonly toWrite?: boolean;
  /** The request does not wait any more: perhaps somebody let this person in. */
  readonly onIn: () => void;
}) {
  const t = useT();
  const [found, setFound] = useState<{ ask: Ask | null; me: Me | null } | 'away' | undefined>(undefined);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const look = useCallback(() => {
    void Promise.all([loadAsk(areaId), loadMe(who)]).then(([ask, me]) => {
      setFound({ ask, me });
      setName((n) => (n !== '' || me === null ? n : me.names.get(me.person.id) ?? ''));
    }, () => setFound('away'));
  }, [areaId, who]);
  useEffect(look, [look]);

  const waits = typeof found === 'object' && found.ask?.mine === 'waiting';
  useAnswered(areaId, waits, (ask) => { setFound((was) => (typeof was === 'object' ? { ...was, ask } : was)); onIn(); });

  if (found === undefined) return <Loading lines={2} />;
  if (found === 'away') return <p className="gs-missing" role="alert">{t('groupHome.away.body')} <button type="button" className="wk-btn wk-btn-line" onClick={() => { setFound(undefined); look(); }}>{t('groupHome.away.again')}</button></p>;
  const { ask, me } = found;
  if (ask === null || me === null) return <p className="gs-hint" data-group-ask="none">{t(toWrite ? 'groupHome.ask.noneWrite' : 'groupHome.ask.none')}</p>;
  if (ask.mine === 'waiting') return <p className="gs-note" role="status" data-group-ask="waiting">{t('groupHome.ask.waiting')}</p>;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === '') return;
    setBusy(true); setFailed(null);
    try {
      await sendAsk(ask, me, name, message);
      setFound({ ask: { ...ask, mine: 'waiting' }, me });
    } catch (err) {
      const verdict = err instanceof WorkspaceError ? err.verdict : null;
      if (verdict === 'waiting') setFound({ ask: { ...ask, mine: 'waiting' }, me });
      else setFailed(t(err instanceof Unreachable ? 'groupHome.away.body' : verdict === 'enough' ? 'groupHome.ask.enough' : verdict === 'member' ? 'groupHome.ask.member' : 'groupHome.ask.failed'));
    } finally { setBusy(false); }
  };

  return (
    <form className="wk-form gs-ask" data-group-ask="open" onSubmit={(e) => { void send(e); }}>
      <h2 className="wk-h2">{t(toWrite ? 'groupHome.ask.titleWrite' : 'groupHome.ask.title')}</h2>
      {ask.mine === 'closed' && <p className="gs-hint">{t('groupHome.ask.closed')}</p>}
      <p className="gs-hint">{t('groupHome.ask.lede')}</p>
      <label className="wk-field"><span>{t('groupHome.ask.name')}</span>
        <input value={name} maxLength={NAME_MAX} required autoComplete="name" data-ask-name="" onChange={(e) => setName(e.target.value)} /></label>
      <label className="wk-field"><span>{t('groupHome.ask.message')}</span>
        <textarea value={message} maxLength={MESSAGE_MAX} rows={3} data-ask-message="" onChange={(e) => setMessage(e.target.value)} /></label>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || name.trim() === ''} data-ask-send="">{t(busy ? 'groupHome.ask.sending' : 'groupHome.ask.send')}</button></div>
      <ControllerClause controller={ask.controller} context="collect" />
    </form>
  );
}
