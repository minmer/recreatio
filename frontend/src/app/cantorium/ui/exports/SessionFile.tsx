/**
 * 2026-12-25 — THE SESSION AS A FILE (documentation/CANTORIUM.md "Data model", order §7.5): JSON — the session, its tracks, takes,
 * edit lists and mix, without the recordings (an import of it brings the structure; takes without their audio are left out) — or a
 * ZIP with every file it names, the takes' FLAC bit for bit. The analysis caches and the undo histories go along when chosen.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import type { Doc } from '../../store/docs';
import type { SessionDoc } from '../../store/model';
import type { OpenStudio } from '../../store/studio';
import { exportName, exportSession, sessionJsonText, sessionZip } from '../../store/studioJson';
import { errorWords } from '../errors';
import { saveFile } from './download';
import './exports.css';

export default function SessionFile({ studio, session, onClose }: { studio: OpenStudio; session: Doc<SessionDoc>; onClose: () => void }) {
  const t = useT();
  const [analysis, setAnalysis] = useState(true);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const files = exportSession(studio.store, session.id, { analysis, history }).files.size;

  return (
    <Modal title={t('cantoriumMix.session.title')} onClose={onClose}>
      <div className="ct-ex" data-ct-session-file="">
        {made !== null && <p className="ct-ex-made" role="status">{t('cantoriumMix.exports.madeFile', { name: made })}</p>}
        {error !== null && <p className="wk-error" role="alert">{error}</p>}
        <Switch on={analysis} onChange={setAnalysis} label={t('cantoriumMix.session.analysis')} note={t('cantoriumMix.session.analysisNote')} />
        <Switch on={history} onChange={setHistory} label={t('cantoriumMix.session.history')} note={t('cantoriumMix.session.historyNote')} />
        <div className="ct-ex-choice">
          <div>
            <WorkButton
              label={t('cantoriumMix.session.zip')} counts={files} attrs={{ 'data-ct-session': 'zip' }} onError={(e) => setError(errorWords(e, t))}
              run={async (report) => {
                setError(null);
                const blob = await sessionZip(studio.store, session.id, { analysis, history, onProgress: report });
                const name = exportName(session.doc.title, 'zip');
                saveFile(blob, name);
                setMade(name);
              }}
            />
            <p className="ct-mx-quiet">{t('cantoriumMix.session.zipNote', { count: files })}</p>
          </div>
          <div>
            <WorkButton
              label={t('cantoriumMix.session.json')} className="wk-btn wk-btn-line" attrs={{ 'data-ct-session': 'json' }} onError={(e) => setError(errorWords(e, t))}
              run={async () => {
                setError(null);
                const { doc } = exportSession(studio.store, session.id, { analysis, history });
                const name = exportName(session.doc.title, 'json');
                saveFile(new Blob([sessionJsonText(doc)], { type: 'application/json' }), name);
                setMade(name);
              }}
            />
            <p className="ct-mx-quiet">{t('cantoriumMix.session.jsonNote')}</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
