/**
 * SOMEBODY WANTS TO GET INTO THIS ACCOUNT — above every page of the signed-in app, on every device that is signed in, with the button to object. It hangs on no switch: whoever
 * must be warned is warned. Asked at the start, when the tab is looked at again, and every minute.
 */
import { useCallback, useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { call, type Who } from '../core/session';
import { dayOf, Failed, useDoing } from './bits';
import { cameBackIn, forgetBackIn, loadRecovery, objectTo, openHelpers, type OpenRequest } from './flow';
import { helpersPath } from './paths';
import { viewPath } from '../routes';

interface Open { readonly here: boolean; readonly request: OpenRequest | null; readonly helping: number }

export default function Watch({ who }: { readonly who: Who }) {
  const t = useT();
  const [open, setOpen] = useState<Open | null>(null), [name, setName] = useState<string | null>(null), [stopped, setStopped] = useState<{ readonly id: string; readonly late: boolean } | null>(null);
  const [back, setBack] = useState(() => cameBackIn(who.accountId));
  const { busy, failed, run } = useDoing();
  const look = useCallback(() => { void call<Open>('/recovery/open').then(setOpen, () => undefined); }, []);
  useEffect(() => {
    look();
    const every = window.setInterval(() => { if (document.visibilityState === 'visible') look(); }, 60_000);
    const seen = () => { if (document.visibilityState === 'visible') look(); };
    document.addEventListener('visibilitychange', seen);
    return () => { window.clearInterval(every); document.removeEventListener('visibilitychange', seen); };
  }, [look, who.accountId]);

  const request = open?.request ?? null, by = request?.byHelperId ?? null;
  useEffect(() => {
    setName(null);
    if (by !== null) void loadRecovery().then((s) => openHelpers(who, s.helpers)).then((all) => setName(all.find((h) => h.row.id === by)?.name ?? null), () => undefined);
  }, [by, who]);

  /* An open request comes before everything else, also before what was stopped or what is left to do after coming back. */
  if (request !== null && request.id !== stopped?.id) return (
    <div className="wk-warn" role="alert" data-recovery-watch={request.id}>
      <p><strong>{t('recovery.watch.title')}</strong></p>
      <p>{t(`recovery.watch.${request.agreed.length >= request.needed ? 'both' : name === null ? 'saysSomebody' : 'says'}`, { name: name ?? '', asked: dayOf(request.askedAt), until: dayOf(request.effectiveAt) })}</p>
      <Failed text={failed} />
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} data-recovery-object="" onClick={() => { void run(async () => { const { late } = await objectTo(request.id); setStopped({ id: request.id, late: late === true }); }).then(look); }}>{t('recovery.watch.object')}</button>
        <a className="wk-btn wk-btn-line" href={helpersPath()}>{t('recovery.watch.look')}</a>
      </div>
      <p>{t('recovery.watch.mine')}</p>
    </div>
  );
  if (stopped !== null) return <div className="wk-warn" role="status" data-recovery-stopped=""><p>{t(stopped.late ? 'recovery.watch.late' : 'recovery.watch.stopped')} <a className="wk-link" href={helpersPath()}>{t('recovery.watch.look')}</a></p></div>;
  if (back) return (
    <div className="wk-warn" role="status" data-recovery-after="">
      <p><strong>{t('recovery.after.title')}</strong></p><p>{t('recovery.after.helpers')}</p><p>{t('recovery.after.links')}</p>
      <div className="wk-actions"><a className="wk-btn" href={helpersPath()}>{t('recovery.after.toHelpers')}</a><a className="wk-btn wk-btn-line" href={viewPath('account')}>{t('recovery.after.toPlaces')}</a>
        <button type="button" className="wk-link-btn" onClick={() => { forgetBackIn(); setBack(false); }}>{t('recovery.after.close')}</button></div>
    </div>
  );
  if ((open?.helping ?? 0) > 0) return <div className="wk-warn" role="status" data-recovery-helping=""><p>{t('recovery.watch.helping')} <a className="wk-link" href={helpersPath()}>{t('recovery.watch.look')}</a></p></div>;
  return null;
}
