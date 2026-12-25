/**
 * 2026-12-25 — THE SUGGESTIONS OF A TAKE (documentation/CANTORIUM.md "Suggestions"): grouped by kind, each with its reason in plain
 * words (`dsp/suggest/words.ts` `reasonText`), its size and how sure the analysis is. Accept or reject one, the selected notes'
 * (Enter / Shift+Enter), the phrase of the selected note, a whole kind, a kind above a size, or everything; the decisions are kept
 * in the take (`accepted` / `rejected`) with the edits. The ensemble's chord-tuning suggestions come in as their own kind. On phones
 * this is the whole editor, besides listening. View.
 */

import { useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { Selector } from '../../dsp/editList';
import { reasonText } from '../../dsp/suggest/words';
import type { Suggestion, SuggestionKind } from '../../dsp/types';
import type { Marks } from './takeEditor';
import { sizeText } from './words';

interface SuggestionsProps {
  readonly suggestions: readonly Suggestion[];
  readonly marks: Marks;
  /** Note ids of the selection (in the edited take). */
  readonly selectedNotes: readonly string[];
  /** The phrase of the first selected note (take seconds), or null. */
  readonly phrase: { readonly from: number; readonly to: number } | null;
  readonly editable: boolean;
  readonly onReview: (selector: Selector, accept: boolean) => void;
  readonly onFocus: (s: Suggestion) => void;
  /** The suggestion opened from the roll's lane. */
  readonly focused: string | null;
}

const ORDER: readonly SuggestionKind[] = ['pitch', 'interval', 'drift', 'timing', 'vp-timing', 'release', 'level', 'clip', 'plosive', 'sibilance', 'breath', 'noise', 'missing', 'extra', 'syllable'];

/** Kinds whose sizes are cents, milliseconds or decibels (the threshold slider's range). */
const RANGE: Partial<Record<SuggestionKind, readonly [number, number]>> = {
  pitch: [0, 60], interval: [0, 40], drift: [0, 60], timing: [0, 150], 'vp-timing': [0, 100], release: [0, 200], level: [0, 12],
  sibilance: [0, 12], breath: [0, 18], plosive: [0, 18], noise: [0, 24]
};

function Group({ kind, items, marks, editable, onReview, onFocus, focused }: {
  kind: SuggestionKind;
  items: readonly Suggestion[];
  marks: { readonly accepted: ReadonlySet<string>; readonly rejected: ReadonlySet<string> };
  editable: boolean;
  onReview: SuggestionsProps['onReview'];
  onFocus: SuggestionsProps['onFocus'];
  focused: string | null;
}) {
  const t = useT();
  const range = RANGE[kind];
  const [above, setAbove] = useState(range === undefined ? 0 : Math.round((range[0] + range[1]) / 4));
  const open = items.filter((s) => !marks.accepted.has(s.id) && !marks.rejected.has(s.id)).length;
  const sorted = useMemo(() => [...items].sort((a, b) => a.at - b.at), [items]);
  const hasFocus = focused !== null && items.some((s) => s.id === focused);
  return (
    <details className="ct-ed-sg-group" open={hasFocus || items.length <= 12 || undefined} data-kind={kind}>
      <summary className="ct-ed-sg-head">
        <span className="ct-ed-sg-kind">{t(`cantoriumWords.kind.${kind}`)}</span>
        <span className="wk-tab-n">{t('cantoriumEdit.sugg.open', { count: open })}</span>
      </summary>
      {editable && (
        <div className="ct-ed-sg-tools">
          <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => onReview({ by: 'all', kinds: [kind] }, true)}>{t('cantoriumEdit.sugg.acceptKind')}</button>
          <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => onReview({ by: 'all', kinds: [kind] }, false)}>{t('cantoriumEdit.sugg.rejectKind')}</button>
          {range !== undefined && (
            <span className="ct-ed-sg-above">
              <input
                type="range" min={range[0]} max={range[1]} step={kind === 'level' || kind === 'sibilance' ? 0.5 : 1} value={above}
                aria-label={t('cantoriumEdit.sugg.aboveLabel')}
                aria-valuetext={sizeText(t, kind, above)}
                onChange={(e) => setAbove(Number(e.target.value))}
              />
              <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => onReview({ by: 'above', size: above, kinds: [kind] }, true)}>
                {t('cantoriumEdit.sugg.acceptAbove', { size: sizeText(t, kind, above) })}
              </button>
            </span>
          )}
        </div>
      )}
      <ul className="ct-ed-sg-list">
        {sorted.map((s) => {
          const done = marks.accepted.has(s.id), no = marks.rejected.has(s.id);
          return (
            <li key={s.id} className={`ct-ed-sg-item${done ? ' is-accepted' : ''}${no ? ' is-rejected' : ''}${focused === s.id ? ' is-focused' : ''}`} data-sugg={s.id}>
              <button type="button" className="ct-ed-sg-text" onClick={() => onFocus(s)}>
                <span>{reasonText(s.reason, t.lang)}</span>
                <span className="ct-ed-sg-meta">
                  <span className={`wk-tag${s.strength === 'clear' ? ' wk-tag-warn' : ''}`}>{t(`cantoriumWords.strength.${s.strength}`)}</span>
                  {s.size > 0 && <span>{sizeText(t, s.kind, s.size)}</span>}
                  <span>{t('cantoriumEdit.sugg.sure', { pct: Math.round(s.confidence * 100) })}</span>
                  {done && <span className="ct-ed-sg-state"><Icon name="check" />{t('cantoriumEdit.sugg.accepted')}</span>}
                  {no && <span className="ct-ed-sg-state"><Icon name="x" />{t('cantoriumEdit.sugg.rejected')}</span>}
                </span>
              </button>
              {editable && (
                <span className="ct-ed-sg-act">
                  <button type="button" className="wk-icon-btn" aria-pressed={done} disabled={done} onClick={() => onReview({ by: 'ids', ids: [s.id] }, true)}>
                    <Icon name="check" label={t('cantoriumEdit.sugg.accept')} />
                  </button>
                  <button type="button" className="wk-icon-btn" aria-pressed={no} disabled={no} onClick={() => onReview({ by: 'ids', ids: [s.id] }, false)}>
                    <Icon name="x" label={t('cantoriumEdit.sugg.reject')} />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export function SuggestionsPanel(p: SuggestionsProps) {
  const t = useT();
  const marks = useMemo(() => ({ accepted: new Set(p.marks.accepted), rejected: new Set(p.marks.rejected) }), [p.marks]);
  const groups = useMemo(() => {
    const by = new Map<SuggestionKind, Suggestion[]>();
    for (const s of p.suggestions) {
      const list = by.get(s.kind) ?? [];
      list.push(s);
      by.set(s.kind, list);
    }
    return ORDER.filter((k) => by.has(k)).map((k) => ({ kind: k, items: by.get(k)! }));
  }, [p.suggestions]);
  const open = p.suggestions.filter((s) => !marks.accepted.has(s.id) && !marks.rejected.has(s.id)).length;
  const forNotes = p.suggestions.filter((s) => s.note !== null && p.selectedNotes.includes(s.note)).map((s) => s.id);
  if (p.suggestions.length === 0) return <p className="wk-note ct-ed-empty">{t('cantoriumEdit.sugg.none')}</p>;
  return (
    <div className="ct-ed-sg">
      <p className="ct-ed-sg-sum">
        {t('cantoriumEdit.sugg.summary', { open, accepted: p.marks.accepted.length, rejected: p.marks.rejected.length })}
      </p>
      {p.editable && (
        <div className="ct-ed-sg-tools">
          <button type="button" className="wk-btn wk-btn-small" disabled={open === 0} onClick={() => p.onReview({ by: 'all' }, true)}>{t('cantoriumEdit.sugg.acceptAll')}</button>
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={open === 0} onClick={() => p.onReview({ by: 'all' }, false)}>{t('cantoriumEdit.sugg.rejectAll')}</button>
          {forNotes.length > 0 && (
            <>
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => p.onReview({ by: 'ids', ids: forNotes }, true)}>{t('cantoriumEdit.sugg.acceptNotes', { count: p.selectedNotes.length })}</button>
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => p.onReview({ by: 'ids', ids: forNotes }, false)}>{t('cantoriumEdit.sugg.rejectNotes', { count: p.selectedNotes.length })}</button>
            </>
          )}
          {p.phrase !== null && (
            <>
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => p.onReview({ by: 'phrase', from: p.phrase!.from, to: p.phrase!.to }, true)}>{t('cantoriumEdit.sugg.acceptPhrase')}</button>
              <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => p.onReview({ by: 'phrase', from: p.phrase!.from, to: p.phrase!.to }, false)}>{t('cantoriumEdit.sugg.rejectPhrase')}</button>
            </>
          )}
        </div>
      )}
      {groups.map((g) => (
        <Group key={g.kind} kind={g.kind} items={g.items} marks={marks} editable={p.editable} onReview={p.onReview} onFocus={p.onFocus} focused={p.focused} />
      ))}
    </div>
  );
}
