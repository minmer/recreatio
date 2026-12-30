/** 2026-12-29 — what stands beside a page in the editor: the draft nobody else sees. */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError, type Who } from '../../core/session';
import { toast } from '../../ui/dialogs';
import { areasNow, useLoaded } from '../../workspace/viewData';
import type { DraftPart } from '../page';

const said = (e: unknown, other: string): string => (e instanceof WorkspaceError ? e.message : other);

/** "Only you see this page" and who will, with the one press that publishes it. */
export function DraftLine({ path, areaIds, who, title, parts }: {
  readonly path: string; readonly areaIds: readonly string[]; readonly who: Who; readonly title: string; readonly parts: readonly DraftPart[];
}) {
  const t = useT();
  const mine = useLoaded(async () => (await areasNow()).find((a) => a.personal === true)?.areaId ?? null, []);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (mine == null || areaIds.length !== 1 || areaIds[0].toLowerCase() !== mine.toLowerCase()) return null;
  const open = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const { publishPage } = await import('./startRun');
      await publishPage(who, path, title, parts);
      toast(t('pageDocEdit.draft.opened'), { kind: 'ok' });
    } catch (e) {
      setFailed(said(e, t('pageDocEdit.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="wk-note pd-draft" data-draft="">
      <p>{t('pageDocEdit.draft.only')}</p>
      <button type="button" className="wk-btn" disabled={busy} data-draft-open="" onClick={() => void open()}>{t('pageDocEdit.draft.open')}</button>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
