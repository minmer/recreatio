/** 2026-12-27 — WHAT A ROW IS: in work · finished on … · changed since then, with its one button (documentation/CANTORIUM.md "Finished voices"). */
import { fmtDate, useT } from '../../../core/i18n';
import type { LibraryStore } from '../../../library/libraryStore';
import { toast } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { WorkButton } from '../../../ui/WorkButton';
import { studioIndex } from '../../store/docs';
import { finishedState } from '../../store/finished';
import { errorWords } from '../errors';
import { finishRow } from './finishVoice';
import { usePassOn } from './passOn';

export function FinishedLine({ store, trackId, canWrite, big = false }: { store: LibraryStore; trackId: string; canWrite: boolean; big?: boolean }) {
  const t = useT(), passOn = usePassOn(), state = finishedState(studioIndex(store), trackId);
  if (state.kind === 'none') return null;
  const day = state.kind === 'work' ? '' : fmtDate(new Date(state.voice.at), { dateStyle: 'medium' }, t.lang);
  const words = t(`cantorium.finished.${state.kind}`, { day }), press = t(state.kind === 'work' ? 'cantorium.finished.finish' : 'cantorium.finished.renew');
  return (
    <div className="ct-finished" data-ct="finished" data-state={state.kind}>
      <span className={state.kind === 'changed' ? 'ct-finished-words is-changed' : 'ct-finished-words'}><Icon name={state.kind === 'finished' ? 'check' : state.kind === 'changed' ? 'alert' : 'edit'} /> {words}</span>
      {canWrite && state.kind !== 'finished' && (
        <WorkButton className={big ? 'wk-btn ct-finish-big' : 'wk-btn wk-btn-line'} label={press} title={t('cantorium.finished.note')} run={async (report) => { await finishRow(store, trackId, report); }} onError={(e) => toast(errorWords(e, t), { kind: 'error' })} attrs={{ 'data-ct': 'finish' }} />
      )}
      {canWrite && passOn !== null && state.kind !== 'work' && <button type="button" className={big ? 'wk-btn wk-btn-quiet ct-finish-big' : 'wk-btn wk-btn-quiet'} onClick={() => passOn(trackId)} data-ct="pass-on"><Icon name="share" /> {t('cantoriumOut.passOn')}</button>}
    </div>
  );
}
