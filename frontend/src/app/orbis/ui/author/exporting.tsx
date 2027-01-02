/** ORBIS — take a document out: shown, copied, downloaded. */

import { useState } from 'react';

import { useT } from '../../../core/i18n';

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TakeDocument({ label, fileName, make }: { readonly label: string; readonly fileName: string; readonly make: () => Promise<unknown> }) {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const get = async (): Promise<string | null> => {
    if (text !== null) return text;
    setBusy(true);
    setSaid(null);
    try {
      const doc = await make();
      if (doc === null || doc === undefined) { setSaid(t('orbisAuthor.export.nothing')); return null; }
      const made = JSON.stringify(doc, null, 2);
      setText(made);
      return made;
    } catch (e) {
      setSaid(e instanceof Error && e.message !== '' ? e.message : t('orbisAuthor.export.failed'));
      return null;
    } finally { setBusy(false); }
  };

  const copy = async () => {
    const made = await get();
    if (made === null) return;
    /* A phone may refuse after the loading: then the text stands below, to be selected. */
    try { await navigator.clipboard.writeText(made); setSaid(t('orbisAuthor.export.copied')); } catch { setSaid(t('orbisAuthor.export.copyBelow')); }
  };
  const download = async () => {
    const made = await get();
    if (made !== null) saveBlob(new Blob([made], { type: 'application/json' }), fileName);
  };

  return (
    <div className="aut-take" role="group" aria-label={label}>
      <div className="wk-actions">
        <button type="button" className="wk-btn aut-tap" disabled={busy} onClick={() => void copy()} data-aut-copy="">{t('orbisAuthor.export.copy', { what: label })}</button>
        <button type="button" className="wk-btn wk-btn-line aut-tap" disabled={busy} onClick={() => void download()}>{t('orbisAuthor.export.download')}</button>
      </div>
      {said !== null && <p className="wk-note" role="status">{said}</p>}
      {text !== null && (
        <details>
          <summary>{t('orbisAuthor.export.show')}</summary>
          <textarea className="wk-json-text" readOnly rows={10} value={text} aria-label={label} spellCheck={false} />
        </details>
      )}
    </div>
  );
}

export const fileNameOf = (...parts: readonly string[]): string => `${parts.join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'orbis'}.json`;
