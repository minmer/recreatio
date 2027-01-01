/** A new password with the old one. Every other session ends; the keys in the account stay the same. */
import { useState } from 'react';

import { useT } from '../core/i18n';
import { changePassword, type Who } from '../core/session';
import { Failed, goodPassword, NewPasswordFields, Password, useDoing } from './bits';

export function NewPassword({ who, open, onDone }: { readonly who: Who; readonly open?: boolean; readonly onDone?: () => void }) {
  const t = useT();
  const { busy, failed, run } = useDoing();
  const [old, setOld] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState(''), [done, setDone] = useState(false);
  const go = async () => { if (await run(() => changePassword(who, old, next))) { setOld(''); setNext(''); setAgain(''); setDone(true); onDone?.(); } };
  return (
    <details className="wk-fold" data-new-password="" open={open}>
      <summary>{t('recovery.password.title')}</summary>
      <form onSubmit={(e) => { e.preventDefault(); if (!busy && old !== '' && goodPassword(next, again)) void go(); }}>
        <p>{t('recovery.password.says')}</p>
        <Password label={t('recovery.password.old')} value={old} onChange={(v) => { setOld(v); setDone(false); }} />
        <NewPasswordFields value={next} again={again} onValue={setNext} onAgain={setAgain} />
        <Failed text={failed} />
        {done && <p className="wk-done" role="status">{t('recovery.password.done')}</p>}
        <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || old === '' || !goodPassword(next, again)}>{t(busy ? 'recovery.password.busy' : 'recovery.password.go')}</button></div>
      </form>
    </details>
  );
}
