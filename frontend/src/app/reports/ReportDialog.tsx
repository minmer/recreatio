/**
 * 0130 — ZGŁOŚ an Ort und Stelle, mit dem, was der Meldende gerade sieht (eine
 * Nachricht in einer Rozmowa): der Betreiber hat zu ihr keinen Schlüssel, er bekommt
 * nur, was der Meldende mitschickt.
 */

import { Modal } from '../ui/Modal';
import { ReportForm, type ReportWhat } from './ReportForm';
import { isHumanKind } from './reportPath';
import { useT } from '../core/i18n';

export function ReportDialog({ what, onClose }: { what: ReportWhat; onClose: () => void }) {
  const t = useT();
  return (
    <Modal title={isHumanKind(what.itemKind) ? t('reports.person.title') : t('reports.reportContent')} onClose={onClose}>
      <ReportForm what={what} onDone={onClose} />
    </Modal>
  );
}

export default ReportDialog;
