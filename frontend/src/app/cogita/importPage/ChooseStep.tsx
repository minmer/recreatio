/**
 * 2026-12-26 — CHOOSE THE FILE (documentation/COGITA-ORDER.md §3, step 1): drop it, pick it, or paste its text; a package (ZIP) brings its
 * pictures, sounds and subtitles along, and these can also be added one by one. How such a file is written, and the prompt for one's own
 * AI chat, stand folded below. The text of a chosen file is not put into a field (a whole world is megabytes): it is drawn only when
 * somebody opens it.
 */

import { useMemo, useRef, useState, type DragEvent } from 'react';

import { useT } from '../../core/i18n';
import { aiPrompt, courseDescription } from '../json';
import { sizeLabel } from '../media/mediaStore';
import type { CogitaLibrary } from '../store';

/** `name`: "" for a pasted text. `size`: bytes. */
export interface ChosenFile { readonly name: string; readonly text: string; readonly size: number }

const ACCEPT = '.json,application/json,.zip,application/zip,.vtt,text/vtt,audio/*,video/*,image/*';

export function ChooseStep({ lib, file, busy, error, onFiles, onText, onClear }: {
  lib: CogitaLibrary; file: ChosenFile | null; busy: boolean; error: string | null;
  onFiles: (files: readonly File[]) => void; onText: (text: string) => void; onClear: () => void;
}) {
  const t = useT();
  const [over, setOver] = useState(false);
  const [draft, setDraft] = useState('');
  const [text, setText] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  /* Also while it is busy: a file the page does not take would be opened by the browser in its place. */
  const hasFiles = (e: DragEvent): boolean => [...e.dataTransfer.types].includes('Files');
  return (
    <div className="ip-choose">
      <div className={`ip-drop${over ? ' is-over' : ''}${file === null ? '' : ' has-file'}`} data-import-drop=""
        onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); if (!busy) setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(false); if (!busy) onFiles([...e.dataTransfer.files]); }}>
        {file !== null && <p className="ip-file" data-import-file=""><strong>{file.name === '' ? t('cogitaImport.choose.pasted') : file.name}</strong> <span className="cg-muted">{sizeLabel(file.size, t.locale)}</span></p>}
        {file === null && <p className="ip-line ip-drop-word">{t('cogitaImport.choose.drop')}</p>}
        <div className="cg-row">
          <button type="button" className={file === null ? 'wk-btn' : 'wk-btn wk-btn-line'} disabled={busy} onClick={() => input.current?.click()} data-import-pick="">{file === null ? t('cogitaImport.choose.pick') : t('cogitaImport.choose.another')}</button>
          {file !== null && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => { setText(false); onClear(); }} data-import-clear="">{t('cogitaImport.choose.clear')}</button>}
          <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; if (list.length > 0) onFiles(list); }} />
        </div>
        <p className="ip-line">{t('cogitaImport.choose.kinds')}</p>
      </div>
      {error !== null && <p className="wk-error" role="alert" data-import-error="">{error}</p>}
      {file === null ? (
        <details className="ip-more" data-import-paste="">
          <summary>{t('cogitaImport.choose.paste')}</summary>
          <textarea className="wk-json-text" rows={8} spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('cogitaImport.choose.pasteHere')} aria-label={t('cogitaImport.choose.paste')} data-import-text="" />
          <p><button type="button" className="wk-btn" disabled={busy || draft.trim() === ''} onClick={() => { onText(draft); setDraft(''); }} data-import-read="">{t('cogitaImport.choose.read')}</button></p>
        </details>
      ) : (
        <details className="ip-more" open={text} onToggle={(e) => { const on = e.currentTarget.open; setText(on); if (on) setDraft(file.text); }} data-import-show="">
          <summary>{t('cogitaImport.choose.text')}</summary>
          {text && (
            <>
              <textarea className="wk-json-text" rows={12} spellCheck={false} value={draft} disabled={busy} onChange={(e) => setDraft(e.target.value)} aria-label={t('cogitaImport.choose.text')} data-import-text="" />
              <p><button type="button" className="wk-btn wk-btn-line" disabled={busy || draft === file.text} onClick={() => { onText(draft); setText(false); }}>{t('cogitaImport.choose.readAgain')}</button></p>
            </>
          )}
        </details>
      )}
      <Format lib={lib} />
      <Prompt lib={lib} />
    </div>
  );
}

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  return [copied, (text) => { void navigator.clipboard?.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); }); }];
}

/** How such a file is written: long, so it is made only when it is opened. */
function Format({ lib }: { lib: CogitaLibrary }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [copied, copy] = useCopied();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the description names the kinds of the base: as they are when it is opened
  const text = useMemo(() => (open ? courseDescription(lib) : ''), [open, lib, t.lang]);
  return (
    <details className="ip-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-import-format="">
      <summary>{t('cogitaImport.choose.format')}</summary>
      {open && (
        <>
          <p><button type="button" className="wk-btn wk-btn-line" onClick={() => copy(text)}>{copied ? t('common.copied') : t('cogitaImport.choose.formatCopy')}</button></p>
          <pre className="wk-json-pre">{text}</pre>
        </>
      )}
    </details>
  );
}

const WHAT = ['statements', 'entities', 'questions', 'flow', 'schema'] as const;

/** The prompt for one's own chat: the app sends nothing to an AI. */
function Prompt({ lib }: { lib: CogitaLibrary }) {
  const t = useT();
  const [what, setWhat] = useState<(typeof WHAT)[number]>('statements');
  const [source, setSource] = useState('');
  const [copied, copy] = useCopied();
  return (
    <details className="ip-more" data-import-prompt="">
      <summary>{t('cogitaData.json.aiTitle')}</summary>
      <p className="ip-line">{t('cogitaImport.choose.aiHint')}</p>
      <label className="wk-field"><span>{t('cogitaImport.choose.aiWhat')}</span>
        <select value={what} onChange={(e) => setWhat(e.target.value as typeof what)}>{WHAT.map((w) => <option key={w} value={w}>{t(`cogitaData.json.what.${w}`)}</option>)}</select>
      </label>
      <textarea className="ip-source" rows={6} value={source} onChange={(e) => setSource(e.target.value)} placeholder={t('cogitaData.json.sourcePlaceholder')} aria-label={t('cogitaData.json.sourcePlaceholder')} />
      <p><button type="button" className="wk-btn wk-btn-line" disabled={source.trim() === ''} onClick={() => copy(aiPrompt(lib, what, source))}>{copied ? t('cogitaData.json.copied') : t('cogitaData.json.copyPrompt')}</button></p>
    </details>
  );
}
