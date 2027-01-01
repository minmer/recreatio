/**
 * THE NEW DEVICE OF SOMEBODY WHO FORGOT THE PASSWORD. It shows sixteen digits and the same as a QR code; a helper types them. Then it waits, and after the
 * waiting time the person chooses a new password here. Closing the page loses nothing: the device remembers that it waits.
 */
import { useCallback, useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { Loading } from '../ui/Loading';
import { QrCode } from '../ui/QrCode';
import { dayOf, Failed, goodPassword, inFours, NewPasswordFields, useDoing } from './bits';
import { deviceState, finishRecovery, forgetDevice, giveUp, keptDevice, makeDevice, type DeviceState, type NewDevice } from './flow';
import { helpersPath } from './paths';

export default function BackIn({ onDone, onBack }: { readonly onDone: (who: Who) => void; readonly onBack: () => void }) {
  const t = useT();
  const [device, setDevice] = useState<NewDevice | null>(() => keptDevice()), [said, setSaid] = useState<DeviceState | null>(null), [lost, setLost] = useState<string | null>(null);
  const [sure, setSure] = useState(false), [next, setNext] = useState(''), [again, setAgain] = useState('');
  const { busy, failed, run } = useDoing();
  const look = useCallback(() => {
    if (device !== null) deviceState(device).then((s) => { setSaid(s); setLost(null); }, (e: unknown) => setLost(e instanceof WorkspaceError ? e.message : t('recovery.err.failed')));
  }, [device, t]);
  useEffect(() => { look(); const every = window.setInterval(look, 15_000); return () => window.clearInterval(every); }, [look]);
  const clean = () => { setDevice(null); setSaid(null); setLost(null); setSure(false); };

  const state = said?.state ?? null, over: boolean = state === 'objected' || state === 'used' || state === 'ended' || state === 'expired';
  return (
    <div className="wk-signin" data-recovery-device={device === null ? 'start' : state ?? 'asking'}>
      <h1 className="wk-h1">{t('recovery.back.title')}</h1>
      {device === null ? <>
        <p className="wk-lede">{t('recovery.back.only')}</p>
        <ol className="wk-security-how">{(['meet', 'second', 'wait', 'then'] as const).map((k) => <li key={k}>{t(`recovery.back.${k}`)}</li>)}</ol>
        <p>{t('recovery.back.without')}</p>
        <Failed text={failed} />
        <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} data-recovery-start="" onClick={() => { void run(async () => setDevice(await makeDevice())); }}>{t(busy ? 'recovery.back.making' : 'recovery.back.start')}</button></div>
      </> : said === null ? (lost === null ? <Loading /> : <Failed text={lost} />) : over ? <p className="wk-warn" role="status">{t(`recovery.back.${state}`)}</p>
        : state === 'ready' ? (
          <form onSubmit={(e) => { e.preventDefault(); if (!busy && goodPassword(next, again)) void run(async () => onDone(await finishRecovery(device, said, next))); }}>
            <p>{t('recovery.back.ready', { login: said.loginId ?? '' })}</p>
            <NewPasswordFields value={next} again={again} onValue={setNext} onAgain={setAgain} />
            <p>{t('recovery.back.ends')}</p>
            <Failed text={failed} />
            <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || !goodPassword(next, again)}>{t(busy ? 'recovery.password.busy' : 'recovery.back.go')}</button></div>
          </form>
        ) : <>
          {state !== 'waiting' && <>
            <p className="wk-lede">{t(state === 'new' ? 'recovery.back.show' : 'recovery.back.showSecond')}</p>
            <p className="wk-h1" data-recovery-digits={device.number}>{inFours(device.number)}</p>
            <QrCode value={`${location.origin}${location.pathname}${helpersPath(device.number)}`} size={200} marginSize={2} />
          </>}
          {said.effectiveAt !== undefined && <p role="status">{t('recovery.back.until', { agreed: said.agreed ?? 0, needed: said.needed ?? 2, date: dayOf(said.effectiveAt) })}</p>}
          <p>{t('recovery.back.stays')}</p>
        </>}
      <p className="wk-swap">
        {device !== null && (over ? <><button type="button" className="wk-link-btn" onClick={() => { forgetDevice(); clean(); }}>{t('recovery.back.anew')}</button> · </>
          : sure ? <>{t('recovery.back.sure')} <button type="button" className="wk-link-btn" disabled={busy} data-recovery-giveup="" onClick={() => { void run(async () => { await giveUp(device); clean(); }); }}>{t('recovery.back.sureGo')}</button> · </>
            : <><button type="button" className="wk-link-btn" onClick={() => setSure(true)}>{t('recovery.back.anew')}</button> · </>)}
        <button type="button" className="wk-link-btn" onClick={onBack}>{t('recovery.back.signIn')}</button>
      </p>
    </div>
  );
}
