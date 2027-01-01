/**
 * 2026-12-30 — THE CODE OF A CLASS THAT LEARNS ONLY WITH WORLDS OF ORBIS. With a knowledge base the code stands in its classes (`TeacherConsole.tsx`);
 * without one it stands here, on the page of the class: to show, to copy, to make anew. The same code and the same dialog.
 */

import { lazy, Suspense, useEffect, useState } from 'react';

import { WorkspaceError } from '../../core/session';

import { fmtDate, useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { QrCode } from '../../ui/QrCode';
import type { ClassOf } from './classModel';
import { classJoinLink, oldCodesOf, renewJoinLink, replaceOldCodes, type OpenCode } from './classes';

const ShareDialog = lazy(() => import('../../links/Share').then((m) => ({ default: m.ShareDialog })));

/** 0171 — what this code gives to whoever has no account; one of the old kind goes on working, and beside it stands "New QR code". */
export function CodeKind({ kind }: { readonly kind: 'learning' | 'old' | null }) {
  const t = useT();
  return kind === null ? null : <p className={kind === 'old' ? 'wk-warn' : 'cl-note'} data-class-code-kind={kind}>{t(kind === 'old' ? 'cogitaClass.card.oldKind' : 'cogitaClass.card.onlyLearning')}</p>;
}

/**
 * 2027-01-01 (owner) — IS A CODE OF THE OLD KIND STILL OPEN HERE? Said for every class, also when somebody else made the code or an older one was left open
 * behind the one that is shown. One press puts a code that is only for learning in its place. Nothing ends by itself, and whoever has joined keeps everything.
 * `kind`: what is known of the code that is shown, for a service that does not answer. `again`: asked anew when it changes.
 */
export function OldCodes({ me, klass, kind, again = 0, onReplaced }: {
  readonly me: Me | null; readonly klass: ClassOf; readonly kind: 'learning' | 'old' | null; readonly again?: number; readonly onReplaced: (url: string | null) => void;
}) {
  const t = useT();
  const [old, setOld] = useState<readonly OpenCode[] | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ readonly ok: boolean; readonly words: string } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    void oldCodesOf(klass).then((found) => { if (alive) setOld(found); });
    return () => { alive = false; };
  }, [klass, again, round]);
  if (old === undefined) return null;
  if (old === null) return kind === 'old' ? <CodeKind kind={kind} /> : null;
  const done = said === null ? null : <p className={said.ok ? 'wk-done' : 'wk-error'} role={said.ok ? 'status' : 'alert'} data-class-old-said={String(said.ok)}>{said.words}</p>;
  if (old.length === 0) return <>{done ?? <p className="cl-note" data-class-old-codes="0">{t('cogitaClass.card.noOld')}</p>}</>;
  const day = (one: OpenCode): string => fmtDate(new Date(one.createdAt), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  const mine = old.filter((one) => one.mayEnd), theirs = old.length - mine.length;
  const shown = klass.joinInvitationId !== null && old.some((one) => one.invitationId.toLowerCase() === klass.joinInvitationId!.toLowerCase());
  const replace = async (): Promise<void> => {
    if (me === null) return;
    setBusy(true);
    setSaid(null);
    try {
      const { url, left } = await replaceOldCodes(me, klass);
      setSaid(left > 0 ? { ok: false, words: t('cogitaClass.card.oldLeft', { count: left }) } : { ok: true, words: t(url === null ? 'cogitaClass.card.oldEnded' : 'cogitaClass.card.oldReplaced') });
      onReplaced(url);
    } catch (e) { setSaid({ ok: false, words: e instanceof WorkspaceError ? e.message : t('cogitaClass.err.failed') }); } finally { setBusy(false); setRound((n) => n + 1); }
  };
  return (
    <div className="wk-warn" data-class-old-codes={old.length}>
      <p>{t('cogitaClass.card.oldOpen', { count: old.length, date: [...new Set(old.map(day))].join(', ') })}</p>
      <p>{t('cogitaClass.card.oldMeans')}</p>
      {mine.length > 0 && me !== null && <>
        <p>{t(shown ? 'cogitaClass.card.replaceSays' : 'cogitaClass.card.endSays')}</p>
        <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} onClick={() => { void replace(); }} data-class-old-replace={klass.areaId}><Icon name="refresh" />{t(shown ? 'cogitaClass.card.replace' : 'cogitaClass.card.end', { count: mine.length })}</button></div>
      </>}
      {theirs > 0 && <p>{t('cogitaClass.card.oldTheirs', { count: theirs })}</p>}
      {done}
    </div>
  );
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
      {kind === 'learning' && <CodeKind kind={kind} />}
      <OldCodes me={me} klass={klass} kind={kind} onReplaced={(made) => { if (made !== null) { setUrl(made); setKind('learning'); } onChanged(); }} />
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
            onMade={(made) => { setRenewing(false); setUrl(made.url); setKind('learning'); onChanged(); }} />
        </Suspense>
      )}
    </div>
  );
}
