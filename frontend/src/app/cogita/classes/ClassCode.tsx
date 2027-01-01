/**
 * 2026-12-30 — THE CODE OF A CLASS THAT LEARNS ONLY WITH WORLDS OF ORBIS. With a knowledge base the code stands in its classes (`TeacherConsole.tsx`);
 * without one it stands here, on the page of the class: to show, to copy, to make anew. The same code and the same dialog.
 */

import { lazy, Suspense, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { QrCode } from '../../ui/QrCode';
import type { ClassOf } from './classModel';
import { classJoinLink, renewJoinLink } from './classes';

const ShareDialog = lazy(() => import('../../links/Share').then((m) => ({ default: m.ShareDialog })));

/** 0171 — what this code gives to whoever has no account; one of the old kind goes on working, and beside it stands "New QR code". */
export function CodeKind({ kind }: { readonly kind: 'learning' | 'old' | null }) {
  const t = useT();
  return kind === null ? null : <p className={kind === 'old' ? 'wk-warn' : 'cl-note'} data-class-code-kind={kind}>{t(kind === 'old' ? 'cogitaClass.card.oldKind' : 'cogitaClass.card.onlyLearning')}</p>;
}

export default function ClassCode({ me, klass, onChanged }: { readonly me: Me; readonly klass: ClassOf; readonly onChanged: () => void }) {
  const t = useT();
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [kind, setKind] = useState<'learning' | 'old' | null>(null);
  const [renewing, setRenewing] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    void classJoinLink(me, klass).then((found) => { if (alive) { setUrl(found?.url ?? null); setKind(found?.kind ?? null); } }, () => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [me, klass]);
  if (url === undefined) return <Loading lines={2} />;
  return (
    <div className="cl-join" data-class-code-here="">
      {url === null ? <p className="cl-note">{t('cogitaClass.console.joinClosed')}</p> : <div className="cl-own-qr"><QrCode value={url} size={200} marginSize={2} /></div>}
      <CodeKind kind={kind} />
      <div className="wk-actions">
        {url !== null && (
          <button type="button" className="wk-btn" onClick={() => { void navigator.clipboard?.writeText(url).then(() => setCopied(true), () => undefined); }}>
            <Icon name="copy" />{copied ? t('common.copied') : t('cogitaClass.roster.copy')}
          </button>
        )}
        <button type="button" className="wk-btn wk-btn-line" onClick={() => setRenewing(true)}><Icon name="refresh" />{t(url === null ? 'cogitaClass.card.open' : 'cogitaClass.card.renew')}</button>
      </div>
      {renewing && (
        <Suspense fallback={null}>
          <ShareDialog target={{ title: klass.name, aim: null, areaIds: [klass.areaId] }} only={['group']} make={(terms) => renewJoinLink(me, klass, terms)}
            note={url === null ? undefined : t('cogitaClass.card.renewSays')} onClose={() => setRenewing(false)}
            onMade={(made) => { setRenewing(false); setUrl(made.url); onChanged(); }} />
        </Suspense>
      )}
    </div>
  );
}
