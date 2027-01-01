/** `#/pomoc/<secret>` — somebody asks me to be one of their helpers. */
import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { Loading } from '../ui/Loading';
import { Failed, useDoing } from './bits';
import { acceptInvite, showInvite } from './flow';
import { NewPassword } from './NewPassword';
import { helpersPath } from './paths';

export default function Accept({ secret, who }: { readonly secret: string; readonly who: Who }) {
  const t = useT();
  const [asked, setAsked] = useState<Awaited<ReturnType<typeof showInvite>> | null>(null), [gone, setGone] = useState<string | null>(null), [done, setDone] = useState(false);
  const { busy, failed, run } = useDoing();
  const look = () => { showInvite(secret).then(setAsked, (e: unknown) => setGone(e instanceof WorkspaceError ? e.message : t('recovery.accept.broken'))); };
  useEffect(look, [secret, who]); // eslint-disable-line react-hooks/exhaustive-deps
  if (gone !== null) return <Failed text={gone} />;
  if (asked === null) return <Loading />;
  if (done) return <div data-recovery-accepted=""><h1 className="wk-h1">{t('recovery.accept.done')}</h1><p>{t('recovery.accept.doneSays', { name: asked.from })}</p><p><a className="wk-link" href={helpersPath()}>{t('recovery.accept.list')}</a></p></div>;
  return (
    <div data-recovery-accept="">
      <h1 className="wk-h1">{t('recovery.accept.title', { name: asked.from })}</h1>
      <p>{t('recovery.accept.what', { name: asked.from })}</p>
      <ul className="wk-security-how">{(['two', 'meet', 'alone', 'group'] as const).map((k) => <li key={k}>{t(`recovery.accept.${k}`, { name: asked.from })}</li>)}</ul>
      {asked.mine ? <p className="wk-warn">{t('recovery.accept.mine')}</p>
        : !asked.ownKeys ? <><p className="wk-warn">{t('recovery.accept.ownKeys')}</p><NewPassword who={who} open onDone={look} /></>
          : <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} onClick={() => { void run(() => acceptInvite(who, secret)).then(setDone); }}>{t('recovery.accept.yes')}</button></div>}
      <Failed text={failed} />
    </div>
  );
}
