/**
 * 2026-12-26 — ONE CHANGED FIELD (out of `ImportReviewPanel.tsx`): what stands there now beside what the file says, the members a list
 * loses by name, and the proposed value to correct before it is taken over. With `on`: a tick to leave it out (a plain change); without,
 * the choice stands under it (`WhatItDoes.tsx`).
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { editedValue, editText, type ImportChange } from '../importReview';

/** So many lost members are named; the rest is counted. */
const NAMED = 12;

export function ChangeRow({ change, on, edited, onToggle, onEdit }: { change: ImportChange; on?: boolean; edited: string | undefined; onToggle?: (on: boolean) => void; onEdit: (text: string | null) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const problem = edited === undefined ? null : (() => { const read = editedValue(change, edited); return 'error' in read ? read.error : null; })();
  const name = change.fieldLabel ?? t('cogitaImport.row.whole');
  const lost = change.lost ?? [];
  const Row = onToggle === undefined ? 'div' : 'li';
  return (
    <Row className="ip-field" data-review-change={change.id}>
      {onToggle === undefined ? <p className="ip-name">{name}</p> : (
        <label className="ip-check">
          <input type="checkbox" checked={on === true} onChange={(e) => onToggle(e.target.checked)} aria-label={t('cogitaImport.row.take', { name: `${change.title}, ${name}` })} />
          <span className="ip-name">{name}</span>
        </label>
      )}
      {change.target === 'kind' ? change.afterText !== '' && <p className="ip-line">{change.afterText}</p> : (
        <div className="ip-values">
          <div className="ip-value"><span className="ip-when">{t('cogitaImport.row.now')}</span><span className="ip-words">{change.beforeText || t('cogitaImport.row.empty')}</span></div>
          <div className={`ip-value is-new${change.after === undefined && edited === undefined ? ' is-gone' : ''}`}><span className="ip-when">{edited === undefined ? t('cogitaImport.row.then') : t('cogitaImport.row.corrected')}</span><span className="ip-words">{edited ?? (change.after === undefined ? t('cogitaImport.row.empty') : change.afterText)}</span></div>
        </div>
      )}
      {lost.length > 0 && (
        <div className="ip-lost" data-review-lost={lost.length}>
          <p className="ip-line">{t('cogitaImport.row.lost', { count: lost.length })}</p>
          <ul>{lost.slice(0, NAMED).map((x, i) => <li key={i}><TexText text={x} /></li>)}{lost.length > NAMED && <li className="cg-muted">{t('cogitaImport.row.lostMore', { count: lost.length - NAMED })}</li>}</ul>
        </div>
      )}
      {problem !== null && <p className="wk-error">{problem}</p>}
      {change.edit !== null && !open && (
        <div className="cg-row">
          <button type="button" className="wk-link-btn" onClick={() => { setDraft(edited ?? editText(change)); setOpen(true); }}>{t('cogitaImport.row.correct')}</button>
          {edited !== undefined && <button type="button" className="wk-link-btn" onClick={() => onEdit(null)}>{t('cogitaImport.row.back')}</button>}
        </div>
      )}
      {open && (
        <div className="ip-edit">
          <textarea rows={change.edit === 'json' ? 6 : change.edit === 'blocks' ? 5 : 2} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={t('cogitaImport.row.value', { name })} spellCheck={change.edit !== 'json'} />
          {change.edit === 'blocks' && <p className="ip-line">{t('cogitaImport.row.paragraphs')}</p>}
          <div className="cg-row">
            <button type="button" className="wk-btn wk-btn-line" onClick={() => { onEdit(draft); setOpen(false); }}>{t('common.done')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
    </Row>
  );
}
