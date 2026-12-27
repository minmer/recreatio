/**
 * 0163 — EINE MESSE ABSAGEN, und was die Leute davon erfahren.
 *
 * Ein Fenster für beides: beim Absagen und später an der abgesagten Messe. Der
 * Tag selbst bleibt in der Reihe stehen (zurückholbar); gewählt wird, ob der
 * Plan auf den Seiten und der gedruckte Bogen ihn als abgesagt nennen oder gar
 * nicht — und ob ein Grund dabeisteht. Wer wie jeden Freitag um sieben kommen
 * will, soll auf der Seite lesen können, warum heute nichts ist; auf dem Blatt
 * im Schaukasten steht dagegen gewöhnlich nur, was stattfindet. Daher die
 * Vorgaben beim Absagen: Seite ja, Bogen nein.
 */

import { useState } from 'react';

import { setOccurrence } from '../calendar/calendar';
import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { Modal } from '../ui/Modal';
import { dayLabel, hour, isMass, REASON_MAX, SERVICE_LABEL, type OfficeMass } from './mass';

export function CancelDialog({ mass, onClose, onSaved }: { mass: OfficeMass; onClose: () => void; onSaved: (said: string) => void }) {
  const t = useT();
  const already = mass.skipped === true;
  const [reason, setReason] = useState(mass.reason ?? '');
  const [onPage, setOnPage] = useState(already ? mass.offPage !== true : true);
  const [onPaper, setOnPaper] = useState(already ? mass.offPaper !== true : false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const words = { what: SERVICE_LABEL[mass.kind] ?? t('masses.office.entry'), when: `${dayLabel(mass.startsAt, new Date(), t.lang)} ${hour(mass.startsAt)}` };

  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await setOccurrence(mass.itemId, mass.occurrenceAt, {
        ...(already ? {} : { cancelled: true }),
        /* Der Bogen führt nur Messen: an einer Beichte ist dort nichts zu wählen. */
        ...(isMass(mass) ? { offPaper: !onPaper } : {}),
        offPage: !onPage,
        reason: reason.trim()
      });
      onSaved(already ? t('masses.cancel.saved', words) : t('masses.office.cancelled', words));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('masses.cancel.failed'));
      setBusy(false);
    }
  };

  return (
    <Modal title={already ? t('masses.cancel.shownTitle', words) : t('masses.cancel.title', words)} onClose={onClose}>
      <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {!already && <p>{t('masses.cancel.stays')}</p>}

        <label className="wk-field">
          <span>{t('masses.cancel.reason')}</span>
          <input type="text" value={reason} maxLength={REASON_MAX} placeholder={t('masses.cancel.reasonExample')}
            onChange={(e) => setReason(e.target.value)} />
        </label>

        <label className="wk-check">
          <input type="checkbox" checked={onPage} onChange={(e) => setOnPage(e.target.checked)} />
          <span>{t('masses.cancel.onPage')}</span>
        </label>

        {isMass(mass) && (
          <label className="wk-check">
            <input type="checkbox" checked={onPaper} onChange={(e) => setOnPaper(e.target.checked)} />
            <span>{t('masses.cancel.onPaper')}</span>
          </label>
        )}

        {failed !== null && <p className="wk-error">{failed}</p>}

        <div className="wk-actions">
          <button type="submit" className={already ? 'wk-btn' : 'wk-btn wk-btn-danger'} disabled={busy}>
            {already ? t('common.save') : t('masses.cancel.confirm')}
          </button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={onClose}>
            {already ? t('common.close') : t('masses.cancel.keep')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
