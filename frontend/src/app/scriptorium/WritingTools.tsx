/**
 * SCHREIBEN MIT QUELLEN (0064; 2026-10-21 aus `LibraryTextForm.tsx` hierher) —
 * das Schreibfeld mit seinen Knöpfen und der Wähler für Quellen und Zitate.
 * Die Treść eines Textes, der Plan (`PlanEditor.tsx`) und der Zapis eines
 * Wygłoszenia (`DeliveryForm.tsx`) schreiben mit denselben Werkzeugen.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { originOf } from '../library/libraryCite';
import { calledIn, kindOf, str } from '../library/libraryKinds';
import { RefPicker } from '../library/LibraryPick';
import { entryLine } from '../library/refLabels';
import type { Entry, LibraryStore } from '../library/libraryStore';
import { BasePicker } from '../library/BasePicker';
import { PassagePick } from '../library/pick/PickButton';
import { useTrial } from '../core/trials';

/** Das Schreibfeld — mit Knöpfen, die an der Schreibmarke einfügen. */
export function WritingArea({ store, value, readOnly, placeholder, onChange, min = 320 }: {
  store: LibraryStore;
  value: string;
  readOnly: boolean;
  placeholder: string;
  onChange: (next: string) => void;
  /** 2026-12-20 — wie hoch ein leeres Feld ist (ein Konspekt braucht weniger als eine Treść). */
  min?: number;
}) {
  const t = useT();
  const area = useRef<HTMLTextAreaElement | null>(null);
  /* a field nobody has been in yet has its mark before the first word; what is put in then belongs at the end */
  const been = useRef(false);
  const [picker, setPicker] = useState<'cite' | 'embed' | 'base' | 'passage' | null>(null), onePicker = useTrial('sources');

  /* Das Feld wächst mit dem Text. */
  useEffect(() => {
    const el = area.current;
    if (el === null) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(min, el.scrollHeight + 4)}px`;
  }, [value, min]);

  const edit = (make: (before: string, chosen: string, after: string) => { text: string; caret: [number, number] }) => {
    const el = area.current;
    const from = been.current ? el?.selectionStart ?? value.length : value.length;
    const to = been.current ? el?.selectionEnd ?? value.length : value.length;
    const done = make(value.slice(0, from), value.slice(from, to), value.slice(to));
    onChange(done.text);
    window.requestAnimationFrame(() => {
      if (el === null) return;
      el.focus();
      el.setSelectionRange(done.caret[0], done.caret[1]);
    });
  };

  const wrap = (mark: string) => edit((b, s, a) => ({ text: `${b}${mark}${s || t('scriptorium.tools.sample')}${mark}${a}`, caret: [b.length + mark.length, b.length + mark.length + (s || t('scriptorium.tools.sample')).length] }));
  const line = (prefix: string) => edit((b, s, a) => {
    const start = b.lastIndexOf('\n') + 1;
    const text = `${b.slice(0, start)}${prefix}${b.slice(start)}${s}${a}`;
    return { text, caret: [b.length + prefix.length, b.length + prefix.length + s.length] };
  });
  const insert = (text: string, block = false, apart = false) => edit((b, _s, a) => {
    const lead = apart && !block && /\S$/.test(b) ? ' ' : block && b !== '' && !b.endsWith('\n\n') ? (b.endsWith('\n') ? '\n' : '\n\n') : '';
    const tail = block && !a.startsWith('\n') ? '\n\n' : '';
    const out = `${b}${lead}${text}${tail}${a}`;
    const caret = b.length + lead.length + text.length + tail.length;
    return { text: out, caret: [caret, caret] };
  });

  const selection = () => {
    const el = area.current;
    return el === null ? '' : value.slice(el.selectionStart, el.selectionEnd);
  };

  return (
    <div className="lib-writing">
      {!readOnly && (
        <div className="lib-tools" role="toolbar" aria-label={t('scriptorium.tools.toolbar')}>
          <button type="button" title={t('scriptorium.tools.bold')} onClick={() => wrap('**')}><b>B</b></button>
          <button type="button" title={t('scriptorium.tools.italic')} onClick={() => wrap('*')}><i>I</i></button>
          <button type="button" title={t('scriptorium.tools.heading')} onClick={() => line('## ')}>{t('scriptorium.tools.heading')}</button>
          <button type="button" title={t('scriptorium.tools.blockquote')} onClick={() => line('> ')}>„ ”</button>
          <button type="button" title={t('scriptorium.tools.list')} onClick={() => line('- ')}>{t('scriptorium.tools.listButton')}</button>
          <button type="button" title={t('scriptorium.tools.footnoteTitle')} onClick={() => edit((b, s, a) => ({ text: `${b}^[${s}]${a}`, caret: [b.length + 2, b.length + 2 + s.length] }))}>{t('scriptorium.tools.footnote')}</button>
          {/* 2026-12-31 — one way to a passage of anything that has words, while the new sources are tried out. */}
          {onePicker ? <button type="button" className={picker === 'passage' ? 'is-on' : ''} data-pick-open="" onClick={() => setPicker(picker === 'passage' ? null : 'passage')}>{t('passagePick.button')}</button> : <>
          <button type="button" className={picker === 'cite' ? 'is-on' : ''} onClick={() => setPicker(picker === 'cite' ? null : 'cite')}>{t('scriptorium.plan.source')}</button>
          <button type="button" className={picker === 'embed' ? 'is-on' : ''} onClick={() => setPicker(picker === 'embed' ? null : 'embed')}>{t('scriptorium.plan.quote')}</button></>}
          {/* 2026-10-22 (Schritt 11) — ein Słowo eines Słownik verlinken, einen Widok einbetten. */}
          <button type="button" className={picker === 'base' ? 'is-on' : ''} onClick={() => setPicker(picker === 'base' ? null : 'base')}>{t('scriptorium.plan.fromBase')}</button>
        </div>
      )}
      {picker === 'base' && (
        <BasePicker
          onClose={() => setPicker(null)}
          onLink={(id, name) => { const chosen = selection().trim(); insert(`[[${(chosen || name).replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim()}|@${id}]]`); setPicker(null); }}
          onEmbed={(id) => { insert(`![@${id}]`, true); setPicker(null); }}
        />
      )}
      {picker === 'passage' && (
        <PassagePick store={store} marked={selection().trim()} onClose={() => setPicker(null)} {...(selection().trim().length > 10 ? { onKeep: () => setPicker('embed') } : {})}
          onMarkup={(text, block) => {
            /* marked words stay as they are; the place goes behind them */
            if (selection().trim() !== '') edit((b, s, a) => { const said = s.trimEnd(), out = `${b}${said} ${text}`; return { text: `${out}${s.slice(said.length)}${a}`, caret: [out.length, out.length] }; });
            else insert(text, block, true);
            setPicker(null);
          }} />
      )}
      {picker !== null && picker !== 'base' && picker !== 'passage' && (
        <CitePicker
          store={store}
          mode={picker}
          selection={selection()}
          onClose={() => setPicker(null)}
          onCite={(key, locator) => { insert(locator === '' ? `[@${key}]` : `[@${key}, ${locator}]`); setPicker(null); }}
          onEmbed={(key, replaceSelection) => {
            if (replaceSelection) edit((b, _s, a) => ({ text: `${b}![@${key}]${a}`, caret: [b.length + key.length + 4, b.length + key.length + 4] }));
            else insert(`![@${key}]`, true);
            setPicker(null);
          }}
        />
      )}
      <textarea
        ref={area}
        onFocus={() => { been.current = true; }}
        className="lib-textarea"
        value={value}
        placeholder={placeholder}
        readOnly={readOnly}
        spellCheck
        lang="pl"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**'); }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); wrap('*'); }
        }}
      />
    </div>
  );
}

/** Eine Quelle wählen — oder aus dem markierten Absatz gleich ein Zitat machen. */
export function CitePicker({ store, mode, selection, onClose, onCite, onEmbed }: {
  store: LibraryStore;
  mode: 'cite' | 'embed';
  selection: string;
  onClose: () => void;
  onCite: (key: string, locator: string) => void;
  onEmbed: (key: string, replaceSelection: boolean) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Entry | null>(null);
  const [locator, setLocator] = useState('');
  const [making, setMaking] = useState(false);
  const [work, setWork] = useState<string[]>([]);
  const [quoteLocator, setQuoteLocator] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const kinds = mode === 'cite' ? ['work', 'quote', 'text'] : ['quote'];
  /* 2026-10-22 — getippt wird der Schlüssel, wo er von hier aus genau diesen Eintrag findet; sonst die Kennung (gespeichert wird ohnehin die Kennung). */
  const tokenOf = (entry: Entry): string => calledIn(entry, store);

  const found = useMemo(() => (query.trim() === ''
    ? store.all().filter((e) => kinds.includes(e.kind)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : store.search(query, kinds)).slice(0, 10),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [query, store, store.revision, mode]);

  const makeQuote = async () => {
    setFailed(null);
    try {
      const saved = await store.save({ kind: 'quote', data: { text: selection.trim(), work: work[0] ?? '', locator: quoteLocator } });
      onEmbed(tokenOf(saved), true);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('scriptorium.tools.quoteFailed'));
    }
  };

  return (
    <div className="lib-cite-picker" role="dialog" aria-label={mode === 'cite' ? t('scriptorium.tools.insertSource') : t('scriptorium.tools.insertQuote')}>
      <div className="lib-cite-head">
        <strong>{mode === 'cite' ? t('scriptorium.tools.insertSourceTitle') : t('scriptorium.tools.insertQuoteTitle')}</strong>
        <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.close')}</button>
      </div>

      {mode === 'embed' && selection.trim().length > 10 && !making && (
        <button type="button" className="wk-link-btn" onClick={() => setMaking(true)}>{t('scriptorium.tools.saveSelection')}</button>
      )}
      {making ? (
        <div className="lib-cite-make">
          <blockquote className="lib-blockquote">{selection.trim().slice(0, 400)}{selection.trim().length > 400 ? '…' : ''}</blockquote>
          <div className="wk-field"><span>{t('scriptorium.tools.source')}</span><RefPicker store={store} kinds={['work']} value={work} multiple={false} onChange={setWork} /></div>
          <label className="wk-field"><span>{t('scriptorium.tools.place')}</span><input value={quoteLocator} placeholder={t('scriptorium.tools.placePlaceholder')} onChange={(e) => setQuoteLocator(e.target.value)} /></label>
          {failed !== null && <p className="wk-error">{failed}</p>}
          <div className="wk-actions">
            <button type="button" className="wk-btn" onClick={() => void makeQuote()}>{t('scriptorium.tools.saveQuote')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setMaking(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : chosen === null ? (
        <>
          <input autoFocus type="search" value={query} placeholder={mode === 'cite' ? t('scriptorium.tools.searchSource') : t('scriptorium.tools.searchQuote')} onChange={(e) => setQuery(e.target.value)} />
          <ul className="lib-cite-list">
            {found.map((entry) => (
              <li key={entry.id}>
                <button type="button" onClick={() => {
                  if (mode === 'embed') onEmbed(tokenOf(entry), false);
                  else if (entry.kind === 'work') setChosen(entry);
                  else onCite(tokenOf(entry), '');
                }}>
                  <span className="lib-option-kind">{kindOf(entry.kind)?.label}</span> {entry.kind === 'quote' ? t('scriptorium.tools.quoteLine', { text: store.title(entry), origin: originOf(entry, store) }) : entryLine(entry, store)}
                </button>
              </li>
            ))}
            {found.length === 0 && <li className="wk-hint">{t('scriptorium.tools.nothingFound')}</li>}
          </ul>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); onCite(tokenOf(chosen), locator.trim()); }}>
          <p>{entryLine(chosen, store)}</p>
          <label className="wk-field"><span>{t('scriptorium.tools.locator')}</span>
            <input autoFocus value={locator} placeholder={str(chosen.data, 'workType') === 'bible' ? t('scriptorium.tools.locatorBible') : t('scriptorium.tools.locatorPage')} onChange={(e) => setLocator(e.target.value)} />
          </label>
          <div className="wk-actions">
            <button type="submit" className="wk-btn">{t('scriptorium.tools.insert', { mark: `[@${tokenOf(chosen)}${locator.trim() === '' ? '' : `, ${locator.trim()}`}]` })}</button>
            <button type="button" className="wk-link-btn" onClick={() => setChosen(null)}>{t('scriptorium.tools.otherSource')}</button>
          </div>
        </form>
      )}
    </div>
  );
}
