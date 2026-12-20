/**
 * WORTE ALS MARKEN (2026-12-20) — Rodzaj, Hörer, Themen eines Kazanie. Bekannte Werte sind Schalter (ein Tippen an, ein Tippen
 * aus — auf dem Telefon schneller als eine Liste), eigene Worte tippt man; die schon gebrauchten schlägt das Feld vor.
 */

import { useId, useState } from 'react';

import { useT } from '../core/i18n';

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function TagsInput({ value, options = [], suggestions = [], disabled = false, label, placeholder, onChange }: {
  value: readonly string[];
  /** Die bekannten Werte — immer zu sehen, als Schalter. */
  options?: readonly { readonly value: string; readonly label: string }[];
  /** Worte, die anderswo schon stehen. */
  suggestions?: readonly string[];
  disabled?: boolean;
  label: string;
  placeholder?: string;
  onChange: (next: string[]) => void;
}) {
  const t = useT();
  const list = useId();
  const [text, setText] = useState('');
  const own = value.filter((v) => !options.some((o) => o.value === v));
  const add = (raw: string) => {
    const words = raw.split(/[,;]/).map((w) => w.replace(/\s+/g, ' ').trim()).filter((w) => w !== '')
      /* Wer den Namen eines bekannten Werts tippt, meint ihn; ein schon gebrauchtes Wort behält seine Schreibweise. */
      .map((w) => options.find((o) => same(o.label, w) || same(o.value, w))?.value ?? suggestions.find((s) => same(s, w)) ?? w);
    const next = [...value];
    for (const w of words) if (!next.some((v) => same(v, w))) next.push(w);
    setText('');
    if (next.length !== value.length) onChange(next);
  };
  const drop = (word: string) => onChange(value.filter((v) => v !== word));
  return (
    <div className="ui-tags" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return <button key={o.value} type="button" className={on ? 'ui-tag is-on' : 'ui-tag'} aria-pressed={on} disabled={disabled} onClick={() => (on ? drop(o.value) : onChange([...value, o.value]))}>{o.label}</button>;
      })}
      {own.map((word) => (
        <span key={word} className="ui-tag is-on is-own">
          {word}
          {!disabled && <button type="button" className="ui-tag-x" aria-label={t('ui.tags.remove', { word })} onClick={() => drop(word)}>×</button>}
        </span>
      ))}
      {!disabled && (
        <input className="ui-tag-new" value={text} list={suggestions.length > 0 ? list : undefined} aria-label={t('ui.tags.addTo', { label })} placeholder={placeholder ?? t('ui.tags.add')}
          onChange={(e) => setText(e.target.value)} onBlur={() => add(text)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',' || e.key === ';') { e.preventDefault(); add(text); }
            else if (e.key === 'Backspace' && text === '' && own.length > 0) drop(own[own.length - 1]!);
          }} />
      )}
      {suggestions.length > 0 && <datalist id={list}>{suggestions.filter((s) => !value.some((v) => same(v, s))).map((s) => <option key={s} value={s} />)}</datalist>}
    </div>
  );
}
