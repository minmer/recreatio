/**
 * 2026-12-27 — THE THREE BUTTONS OF EVERYTHING THAT CAN BE SHOWN (documentation/LITURGY.md): „On the screen" (its own address, also for a second device of mine),
 * „Share by link" (2026-12-28, `ShareWindow.tsx`: for others, without an account) and „Second device" (that address as a QR code). One place for a text, an hour, a
 * songbook, and a piece or a score in the Library.
 */
import { lazy, Suspense, useState } from 'react';

import { useT } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import { Modal } from '../../../ui/Modal';
import { QrCode } from '../../../ui/QrCode';
import type { ShareProps } from './ShareWindow';
import '../liturgy.css';

const ShareWindow = lazy(() => import('./ShareWindow').then((m) => ({ default: m.ShareWindow })));

export interface ShowActionsProps extends ShareProps {
  /** The address of the screen view. */
  readonly href: string;
}
export function ShowActions({ href, ...share }: ShowActionsProps) {
  const t = useT();
  const [open, setOpen] = useState<'device' | 'share' | null>(null);
  const address = `${window.location.origin}${window.location.pathname}${href.startsWith('#') ? '' : '#'}${href}`;
  return (
    <div className="lit-show-actions" data-show-actions="">
      <a className="wk-btn" href={href} data-act="screen">{t('liturgy.show.open')}</a>
      <button type="button" className="wk-btn wk-btn-quiet" data-act="share" onClick={() => setOpen('share')}>{t('liturgy.share.name')}</button>
      <button type="button" className="wk-btn wk-btn-quiet" data-act="device" onClick={() => setOpen('device')}>{t('liturgy.show.device')}</button>
      {open === 'device' && <Modal title={t('liturgy.show.device')} onClose={() => setOpen(null)}><p>{t('liturgy.show.deviceNote')}</p><QrCode value={address} size={220} /></Modal>}
      {open === 'share' && <Modal title={t('liturgy.share.name')} onClose={() => setOpen(null)}><Suspense fallback={<Loading />}><ShareWindow {...share} /></Suspense></Modal>}
    </div>
  );
}
