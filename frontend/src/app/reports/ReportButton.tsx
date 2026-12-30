/** "Report" beside something somebody reads and cannot change (an appointment, an entry of a library): the same form as beside a message. */
import { lazy, Suspense, useState } from 'react';
import { useT } from '../core/i18n';
import type { ReportWhat } from './ReportForm';

const ReportDialog = lazy(() => import('./ReportDialog'));

/** `what` is asked for on opening: the words that go along are those the person sees then. */
export function ReportButton({ what }: { what: () => ReportWhat }) {
  const t = useT();
  const [open, setOpen] = useState<ReportWhat | null>(null);
  return (
    <>
      <button type="button" className="wk-link-btn" data-report-open="" onClick={() => setOpen(what())}>{t('areas.clause.report')}</button>
      {open !== null && <Suspense fallback={null}><ReportDialog what={open} onClose={() => setOpen(null)} /></Suspense>}
    </>
  );
}
