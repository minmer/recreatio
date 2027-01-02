/** ORBIS — what this device does not ask just now (`run/later.ts`), until when, and the way to have it asked after all. Nothing put off: nothing here. */

import { useT } from '../../../core/i18n';
import type { Session } from '../../run/session';
import { useRevision } from './common';

export function PutOffNote({ session, onAsk }: { readonly session: Session; readonly onAsk?: () => void }) {
  const t = useT();
  useRevision(session);
  const { putOff } = session;
  if (putOff === null) return null;
  const time = new Date(putOff.until).toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="orl-putoff" data-orl-putoff={putOff.count}>
      <p>{[putOff.count > 0 ? t('orbisLearn.later.waiting', { count: putOff.count }) : '', putOff.sound ? t('orbisLearn.later.silent') : '', t('orbisLearn.later.until', { time })].filter(Boolean).join(' ')}</p>
      <button type="button" className="wk-btn wk-btn-line" onClick={() => { session.askNow(); onAsk?.(); }} data-orl-asknow="">{t('orbisLearn.later.now')}</button>
    </div>
  );
}
