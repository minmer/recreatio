/**
 * 2026-12-25 — A SESSION FROM A FILE (order §7.5): a ZIP made by "Plik → Sesja jako plik" (the session and its recordings) or its
 * JSON (the structure only: takes without their audio are left out, the import says which). New ids, every link kept, one write
 * (`store/studioJson.ts` `importSession` / `importSessionZip`); its warnings in words (`ui/errors.ts` `importWarningWords`). Then
 * the new session opens. `SessionImport` is the button for the studio's home page (UI-A); `SessionImportDialog` its window, also
 * opened from the mix mode's "Plik" menu.
 */

import { useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { StudioError } from '../../store/docs';
import type { OpenStudio } from '../../store/studio';
import { importSession, importSessionZip, type ImportResult } from '../../store/studioJson';
import { errorWords, importWarningWords } from '../errors';
import './exports.css';

const isZip = async (file: Blob): Promise<boolean> => {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
};

async function importFile(studio: OpenStudio, file: File, onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<ImportResult> {
  if (await isZip(file)) return importSessionZip(studio.store, file, { onProgress, signal });
  let value: unknown;
  try { value = JSON.parse(await file.text()); } catch { throw new StudioError('brokenFile'); }
  return importSession(studio.store, value, new Map(), { onProgress, signal });
}

export function SessionImportDialog({ studio, onImported, onClose }: { studio: OpenStudio; onImported: (sessionId: string) => void; onClose: () => void }) {
  const t = useT();
  const [phase, setPhase] = useState<{ readonly kind: 'pick' } | { readonly kind: 'running'; readonly done: number; readonly total: number } | { readonly kind: 'done'; readonly result: ImportResult }>({ kind: 'pick' });
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);

  const start = async (file: File) => {
    setError(null);
    const ctl = new AbortController();
    stop.current = ctl;
    setPhase({ kind: 'running', done: 0, total: 0 });
    try {
      const result = await importFile(studio, file, (done, total) => setPhase({ kind: 'running', done, total }), ctl.signal);
      setPhase({ kind: 'done', result });
      if (result.warnings.length === 0) onImported(result.session);
    } catch (e) {
      setPhase({ kind: 'pick' });
      if (!ctl.signal.aborted) setError(errorWords(e, t));
    } finally {
      stop.current = null;
    }
  };

  const close = () => { stop.current?.abort(); onClose(); };

  return (
    <Modal title={t('cantoriumMix.import.title')} onClose={close}>
      <div className="ct-ex" data-ct-import="">
        {error !== null && <p className="wk-error" role="alert">{error}</p>}
        {phase.kind === 'pick' && (
          <>
            <p className="ct-mx-quiet">{t('cantoriumMix.import.note')}</p>
            <p className="wk-actions">
              <label className="wk-btn">
                {t('cantoriumMix.import.file')}
                <input
                  type="file" accept=".zip,.json,application/zip,application/json" hidden data-ct-import-file=""
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f !== undefined) void start(f); }}
                />
              </label>
            </p>
          </>
        )}
        {phase.kind === 'running' && (
          <div className="ct-ex-progress" role="status">
            <progress max={Math.max(1, phase.total)} value={phase.done} />
            <span>{phase.total > 0 ? t('cantoriumMix.import.progress', { done: phase.done, total: phase.total }) : t('cantoriumMix.import.reading')}</span>
            <button type="button" className="wk-btn wk-btn-quiet" onClick={() => stop.current?.abort()}>{t('cantoriumMix.import.stop')}</button>
          </div>
        )}
        {phase.kind === 'done' && (
          <div className="ct-ex-done" data-ct-imported={phase.result.session}>
            <p>{t('cantoriumMix.import.done', { tracks: phase.result.tracks, takes: phase.result.takes })}</p>
            {phase.result.warnings.length > 0 && (
              <ul className="ct-ex-warnings" data-ct-import-warnings={phase.result.warnings.length}>
                {phase.result.warnings.map((w, i) => <li key={i}>{importWarningWords(w, t)}</li>)}
              </ul>
            )}
            <p className="wk-actions">
              <button type="button" className="wk-btn" onClick={() => onImported(phase.result.session)}>{t('cantoriumMix.import.open')}</button>
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function SessionImport({ studio, onImported }: { studio: OpenStudio; onImported: (sessionId: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="wk-btn wk-btn-line" onClick={() => setOpen(true)} data-ct="import-session">{t('cantoriumMix.import.button')}</button>
      {open && <SessionImportDialog studio={studio} onClose={() => setOpen(false)} onImported={(id) => { setOpen(false); onImported(id); }} />}
    </>
  );
}
