/**
 * 2026-12-30 — THE ACCOUNT OF THE AUTHOR, beside a report whose content is blocked: the operator blocks it, or opens it again. One quiet line;
 * nothing at all where there is no single account behind the content, or the service is older.
 */
import { useEffect, useState } from 'react';
import type { Ring } from '../core/keys';
import { useT } from '../core/i18n';
import { ask, toast } from '../ui/dialogs';
import { authorOf, decideAuthor, said, type AuthorState, type ChainHead } from './reports';

export function AuthorAccount({ reportId, ring, opRole, head, secret, onDecided }: {
  reportId: string;
  ring: Ring;
  opRole: string;
  head: ChainHead;
  /** `null`: the text of the report is gone after half a year; opening the account again still works. */
  secret: string | null;
  onDecided: () => void;
}) {
  const t = useT();
  const [author, setAuthor] = useState<AuthorState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    authorOf(reportId).then((a) => { if (alive) setAuthor(a); }, () => { if (alive) setAuthor(null); });
    return () => { alive = false; };
  }, [reportId, head]);

  if (author === null || author.accountId === null || (author.state === 'open' && secret === null)) return null;
  const { accountId } = author;
  const blocked = author.state === 'blocked';

  const act = async () => {
    const yes = await ask({
      title: t(blocked ? 'reports.authorAccount.askRestore' : 'reports.authorAccount.askBlock'),
      body: t(blocked ? 'reports.authorAccount.askRestoreBody' : 'reports.authorAccount.askBlockBody'),
      confirm: t(blocked ? 'reports.authorAccount.restore' : 'reports.authorAccount.block'),
      danger: !blocked
    });
    if (!yes) return;
    setBusy(true);
    setFailed(null);
    try {
      await decideAuthor(ring, opRole, reportId, accountId, blocked ? 'restore' : 'block', secret, head);
      toast(t(blocked ? 'reports.authorAccount.doneRestore' : 'reports.authorAccount.doneBlock'), { kind: 'ok' });
    } catch (e) {
      setFailed(said(e, t('reports.sprawy.decideFailed')));
    } finally {
      setBusy(false);
      /* Also after a refusal: the chain may have moved on, the next try signs the next step. */
      onDecided();
    }
  };

  return (
    <div className="wk-case-author" data-report-author={author.state}>
      {blocked && <p className="wk-case-meta">{t('reports.authorAccount.blocked')}</p>}
      <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void act()} data-author-action={blocked ? 'restore' : 'block'}>
        {t(blocked ? 'reports.authorAccount.restore' : 'reports.authorAccount.block')}
      </button>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
