/**
 * 2026-12-27 — THE WORD A CARD IS ABOUT (documentation/CANTORIUM.md "Places"): large, with the word before and after it small beside it;
 * nothing else of the text. The line number opens the line (with the lines around it), and there a tap between two words corrects the
 * border of a place, once for all voices of the session. `Widths`: just the word, with its neighbours, the whole line — remembered on
 * this device. `RangePick`: which words are sung again, by a tap on the first and the last.
 */

import { Fragment, useState, type ReactNode } from 'react';
import { useT, type T } from '../../../core/i18n';
import { Segment } from '../../../ui/Segment';
import { WIDTHS, wordsIn, type Width } from '../../dsp/regie/window';
import type { Word } from '../../dsp/regie/words';
import { noteName } from '../exports/report';
import type { RoomSound } from './roomSound';
import type { ControlRoom, RoomView, WordRange } from './room';

/** A word as it is written, else the note it is. */
export const wordText = (t: T, w: Word | undefined): string =>
  (w === undefined ? '' : w.text !== '' ? w.text : Number.isFinite(w.midi) ? noteName(w.midi * 100, t('cantoriumMix.notes.names')) : t('cantoriumRegie.place.note'));

export const rangeText = (t: T, view: RoomView, r: WordRange): string => view.words.slice(r[0], r[1] + 1).map((w) => wordText(t, w)).join(' ');

/** The word, or the words from `focus` to `to`, large; one small on either side. */
export function WordHead({ view, focus, to = focus }: { view: RoomView; focus: number; to?: number }) {
  const t = useT();
  const near = (i: number, j: number): string => { const a = view.words[i], b = view.words[j]; return a === undefined || b === undefined || b.from - a.to > 1 ? '' : wordText(t, view.words[i === focus || i === to ? j : i]); };
  return (
    <h2 className="ct-rg-word" data-ct="rg-word">
      <span className="ct-rg-beside">{near(focus - 1, focus)}</span>
      <span className="ct-rg-words" data-ct="rg-focus">{rangeText(t, view, [focus, to])}</span>
      <span className="ct-rg-beside">{near(to, to + 1)}</span>
    </h2>
  );
}

/** Line and bar; pressed, the line is open. */
export function LineButton({ room, index, at, open, onOpen }: { room: ControlRoom; index: number; at: number; open: boolean; onOpen: () => void }) {
  const t = useT();
  return <button type="button" className="wk-link-btn ct-rg-line" aria-expanded={open} onClick={onOpen} data-ct="rg-line">{t('cantoriumRegie.place.line', { n: index + 1, bar: room.bar(at) })}</button>;
}

/** The open line: the words of this place and the two beside it. */
export function LineText({ room, view, index, focus, canWrite, fail }: { room: ControlRoom; view: RoomView; index: number; focus: number; canWrite: boolean; fail: (e: unknown) => void }) {
  const t = useT();
  const [edit, setEdit] = useState(false);
  const rows = view.places.slice(Math.max(0, index - 1), index + 2).map((p) => ({ p, range: wordsIn(view.words, p.from, p.to) }));
  const border = (word: number, on: boolean): ReactNode => (
    <button type="button" className="ct-rg-border" aria-pressed={on} onClick={() => { room.toggleBorder(word).catch(fail); }} data-ct="rg-border" data-word={word}
      aria-label={t(on ? 'cantoriumRegie.border.take' : 'cantoriumRegie.border.set', { word: wordText(t, view.words[word]) })}
    />
  );
  return (
    <div className="ct-rg-text" data-ct="rg-text">
      {rows.map(({ p, range }) => (
        <p key={p.index} className={p.index === index ? 'is-here' : undefined}>
          <span className="ct-rg-text-n">{p.index + 1}</span>
          {view.words.slice(range[0], range[1] + 1).map((w, k) => {
            const i = range[0] + k;
            return <Fragment key={i}>{edit && i > 0 && border(i, k === 0)}{i === focus ? <b>{wordText(t, w)}</b> : <span>{wordText(t, w)}</span>} </Fragment>;
          })}
        </p>
      ))}
      {canWrite && (
        <p className="ct-rg-text-edit">
          <button type="button" className="wk-link-btn" aria-pressed={edit} onClick={() => setEdit((x) => !x)} data-ct="rg-borders">{t(edit ? 'cantoriumRegie.border.done' : 'cantoriumRegie.border.edit')}</button>
          {edit && <span className="ct-quiet">{t('cantoriumRegie.border.how')}</span>}
        </p>
      )}
    </div>
  );
}

/** How much is heard around the word. */
export function Widths({ sound }: { sound: RoomSound }) {
  const t = useT();
  return <Segment<Width> busy={false} now={sound.width} options={WIDTHS.map((w) => ({ value: w, label: t(`cantoriumRegie.width.${w}`) }))} onPick={(w) => sound.setWidth(w)} />;
}

/** The words of a place (and a few beside it): a tap before the marked ones or behind them makes the piece longer, one inside it shorter. */
export function RangePick({ view, range, around, onRange }: { view: RoomView; range: WordRange; around: WordRange; onRange: (r: WordRange) => void }) {
  const t = useT();
  const first = Math.max(0, Math.min(range[0], around[0]) - 2), last = Math.min(view.words.length - 1, Math.max(range[1], around[1]) + 2);
  const tap = (i: number): void => {
    if (i < range[0]) onRange([i, range[1]]);
    else if (i > range[1]) onRange([range[0], i]);
    else if (i - range[0] < range[1] - i) onRange([i === range[0] ? Math.min(range[1], i + 1) : i, range[1]]);
    else onRange([range[0], i === range[1] ? Math.max(range[0], i - 1) : i]);
  };
  return (
    <div className="ct-rg-range" role="group" aria-label={t('cantoriumRegie.range.label')} data-ct="rg-range">
      {view.words.slice(first, last + 1).map((w, k) => {
        const i = first + k;
        return <button key={i} type="button" className="ct-rg-side" aria-pressed={i >= range[0] && i <= range[1]} onClick={() => tap(i)} data-word={i}>{wordText(t, w)}</button>;
      })}
    </div>
  );
}
