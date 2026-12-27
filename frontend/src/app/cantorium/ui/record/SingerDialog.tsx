/**
 * 2026-12-27 — A SINGER (documentation/CANTORIUM.md "Rows"): the name of a voice profile and whether it is a child's voice. A new one is made
 * here; what the profile learns comes from the takes.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import type { LibraryStore } from '../../../library/libraryStore';
import { Modal } from '../../../ui/Modal';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import { studioIndex } from '../../store/docs';
import type { VoiceDoc } from '../../store/model';
import { saveVoice } from '../../store/sessions';
import { errorWords } from '../errors';

const NEW: VoiceDoc = { v: 1, name: '', tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0 };

/** `voice`: the profile to change; undefined: a new singer. `onSaved` gets its id. */
export function SingerDialog({ store, voice, onSaved, onClose }: { store: LibraryStore; voice?: string; onSaved: (id: string) => Promise<void> | void; onClose: () => void }) {
  const t = useT();
  const was = voice === undefined ? NEW : studioIndex(store).voices.get(voice)?.doc ?? NEW;
  const [name, setName] = useState(was.name);
  const [child, setChild] = useState(was.child === true);
  const [failed, setFailed] = useState<string | null>(null);
  const save = async () => {
    const { child: _child, ...rest } = was;
    void _child;
    await onSaved(await saveVoice(store, { ...rest, name: name.trim(), ...(child ? { child: true } : {}) }, voice));
    onClose();
  };
  const title = t(voice === undefined ? 'cantorium.row.newSinger' : 'cantorium.row.editSinger');
  return (
    <Modal title={title} onClose={onClose}>
      <form className="wk-form" onSubmit={(e) => e.preventDefault()} data-ct="singer-dialog">
        <label className="wk-field">
          <span>{t('cantorium.row.singerName')}</span>
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-ct="singer-name" />
        </label>
        <Switch on={child} onChange={setChild} label={t('cantorium.row.child')} note={t('cantorium.row.childNote')} attrs={{ 'data-ct': 'singer-child' }} />
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.cancel')}</button>
          <WorkButton label={t('common.save')} icon="check" run={save} disabled={name.trim() === ''} onError={(e) => setFailed(errorWords(e, t))} attrs={{ 'data-ct': 'singer-save' }} />
        </div>
      </form>
    </Modal>
  );
}
