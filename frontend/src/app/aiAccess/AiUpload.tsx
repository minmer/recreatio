/**
 * 2026-12-10 (Fizyka) — EINE GROSSE DATEI FÜR `check_import`, VOM MENSCHEN GESCHICKT: `#/ai-plik/<geheimnis>`.
 *
 * Ein Assistent ohne Shell (oder in einer Sitzung, die api.recreatio.pl nicht erreicht) ruft `start_upload` und gibt dem
 * Eigentümer diesen Link. Der Eigentümer wählt hier die JSON-Datei, sein Browser schickt sie an die Adresse des Uploads
 * (`POST {API}/ai/upload/<geheimnis>`, dieselbe wie mit curl), und der Assistent prüft sie mit `check_import(format, upload)`.
 * Ohne Konto: der Link selbst ist die Erlaubnis, eine halbe Stunde, einmal; gespeichert wird in Recreatio nichts.
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { API } from '../core/session';

type State =
  | { readonly step: 'pick' }
  | { readonly step: 'sending'; readonly name: string }
  | { readonly step: 'sent'; readonly name: string; readonly upload: string; readonly characters: number }
  | { readonly step: 'failed'; readonly message: string };

export function AiUpload({ secret }: { secret: string }) {
  const t = useT();
  const [state, setState] = useState<State>({ step: 'pick' });
  const token = secret.trim();

  const send = async (file: File) => {
    setState({ step: 'sending', name: file.name });
    try {
      /* 2026-12-11 (Schichten) — ein ZIP-Paket (course.json + Medien) geht unverändert hin; der Dienst liest nur course.json und die Dateinamen. */
      const zip = /\.zip$/i.test(file.name) || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';
      const text = zip ? '' : await file.text();
      if (!zip) { try { JSON.parse(text); } catch { setState({ step: 'failed', message: t('aiAccess.upload.notJson') }); return; } }
      const res = await fetch(`${API}/ai/upload/${encodeURIComponent(token)}`, { method: 'POST', body: zip ? file : text, headers: { 'Content-Type': zip ? 'application/zip' : 'application/json' } });
      const body = await res.json().catch(() => null) as { upload?: string; characters?: number } | null;
      if (res.status === 404) { setState({ step: 'failed', message: t('aiAccess.upload.expired') }); return; }
      if (res.status === 413) { setState({ step: 'failed', message: t('aiAccess.upload.tooLarge') }); return; }
      if (!res.ok || body === null || typeof body.upload !== 'string') { setState({ step: 'failed', message: t('aiAccess.upload.failed') }); return; }
      setState({ step: 'sent', name: file.name, upload: body.upload, characters: body.characters ?? text.length });
    } catch {
      setState({ step: 'failed', message: t('aiAccess.upload.failed') });
    }
  };

  if (token === '') return <p className="wk-error">{t('aiAccess.upload.expired')}</p>;
  return (
    <section className="wk-stack" data-ai-upload="">
      <h1>{t('aiAccess.upload.title')}</h1>
      <p>{t('aiAccess.upload.lede')}</p>
      {(state.step === 'pick' || state.step === 'failed') && (
        <label className="wk-btn">
          {t('aiAccess.upload.choose')}
          <input type="file" accept=".json,application/json,.zip,application/zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f !== undefined) void send(f); e.target.value = ''; }} />
        </label>
      )}
      {state.step === 'sending' && <p role="status">{t('aiAccess.upload.sending', { name: state.name })}</p>}
      {state.step === 'sent' && (
        <div className="wk-note" role="status" data-ai-upload-sent={state.upload}>
          <p>{t('aiAccess.upload.sent', { name: state.name, count: state.characters })}</p>
          <p>{t('aiAccess.upload.next', { upload: state.upload })}</p>
        </div>
      )}
      {state.step === 'failed' && <p className="wk-error">{state.message}</p>}
      <p className="wk-muted">{t('aiAccess.upload.privacy')}</p>
    </section>
  );
}
