/** 2026-12-29 — what stands beside a page in the editor: the draft nobody else sees, and the way from an older form into the new one. */

import { useState } from 'react';

import { slugOf } from '../../areas/kindCreate';
import { useT } from '../../core/i18n';
import { WorkspaceError, type Who } from '../../core/session';
import { pageSteps, viewPath } from '../../routes';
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

/** On a page in an older form. */
export function CopyLine({ path, who, unsaved }: { readonly path: string; readonly who: Who; readonly unsaved: boolean }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [word, setWord] = useState(() => t('pageDocEdit.copy.slug'));
  const step = word.trim() === '' ? t('pageDocEdit.copy.slug') : slugOf(word);
  const copy = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const { copyAsDocument } = await import('./docCopy');
      const made = await copyAsDocument(path, who, step);
      toast(made.left === 0 ? t('pageDocEdit.copy.done') : t('pageDocEdit.copy.doneLeft', { count: made.left }), { kind: 'ok', ms: 10000 });
      window.location.hash = viewPath('pages', ...pageSteps(made.path)).slice(1);
    } catch (e) {
      setFailed(said(e, t('pageDocEdit.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="wk-note" data-copy-doc="">
      <p>{t('pageDocEdit.copy.says')}</p>
      <label className="wk-field"><span>{t('pageDocEdit.copy.address')}</span><input value={word} maxLength={60} disabled={busy} data-copy-address="" onChange={(e) => setWord(e.target.value)} /></label>
      <p className="pd-says">{`recreatio.pl/${path === '' ? '' : `${path}/`}${step}`}</p>
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy || unsaved} onClick={() => void copy()}>{busy ? t('pageDocEdit.copy.busy') : t('pageDocEdit.copy.go')}</button>
      {unsaved && <span className="wk-blocker"> {t('pageDocEdit.copy.saveFirst')}</span>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
