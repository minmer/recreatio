/**
 * ORBIS — DELETING A WORLD, from the start page ("More" at its row). Like deleting a Scriptorium: what goes is said, the name has to be
 * typed, then once more what builds on it (`refs/`). Worlds of one's areas that lie on it are named: they lose their base.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { deleteLibrary } from '../../library/library';
import { askBeforeGone } from '../../refs/BuildsOnThis';
import { partPath } from '../../routes';
import { dropLayer } from '../store/copy';

export function DeleteWorld({ id, name, above, onGone, onCancel }: {
  readonly id: string;
  readonly name: string;
  /** The readable worlds that lie on it. */
  readonly above: readonly { readonly id: string; readonly name: string }[];
  readonly onGone: () => void;
  readonly onCancel: () => void;
}) {
  const t = useT();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const same = typed.trim() === name.trim();

  const remove = async () => {
    if (!same || !(await askBeforeGone(t('orbisHome.delete.ask', { name }), { collections: [id] }))) return;
    setBusy(true);
    setFailed(null);
    try { await deleteLibrary(id); await dropLayer(id); onGone(); } catch (e) { setFailed(e instanceof WorkspaceError && e.message !== '' ? e.message : t('common.failed')); setBusy(false); }
  };

  return (
    <form className="wk-form orb-form" data-orbis="delete" onSubmit={(e) => { e.preventDefault(); void remove(); }}>
      <h2 className="wk-h2">{t('orbisHome.delete.title', { name })}</h2>
      <p>{t('orbisHome.delete.says')}</p>
      {above.length > 0 && (
        <div role="alert">
          <p>{t('orbisHome.delete.above')}</p>
          <ul>{above.map((w) => <li key={w.id}><a className="wk-link-btn" href={partPath('orbis', w.id, 'author')}>{w.name}</a></li>)}</ul>
        </div>
      )}
      <label className="wk-field"><span>{t('orbisHome.delete.type', { name })}</span><input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" /></label>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="submit" className="wk-btn lib-btn-danger" disabled={busy || !same}>{t('orbisHome.delete.do')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={onCancel}>{t('orbisHome.form.cancel')}</button>
      </div>
    </form>
  );
}
