/**
 * THE NOTES „DO POPRAWKI" OF A BOARD, DRAWN (2026-12-23) — the author's list (all notes of the layer, or those of one point), each
 * with what "done" does to the plan (`taflaModel.ts` `noteChangeOf`), done / drop / open again, public or private, ▶ at its
 * minute; and the small form to add a note at a point. Never drawn for readers.
 */

import { useState, type FormEvent } from 'react';

import { useT } from '../../../core/i18n';
import { IMPROVE_KINDS, type EntryData } from '../../../library/libraryKinds';
import { secondsOf } from '../../sermon';
import type { ImproveNote } from '../boardData';
import { usePlayerBus } from '../playerBus';
import { noteChangeOf, type NoteState } from './taflaModel';

export type NoteAct =
  | { readonly type: 'state'; readonly note: ImproveNote; readonly state: NoteState; readonly plan: boolean }
  | { readonly type: 'public'; readonly note: ImproveNote; readonly shown: boolean };

const kindName = (kind: string): string => IMPROVE_KINDS.find((k) => k.value === kind)?.label ?? kind;

/** One note with its actions. */
function NoteItem({ note, data, names, pointName, onAct, onFly, busy }: {
  note: ImproveNote;
  data: EntryData;
  names: ReadonlyMap<string, string>;
  pointName: (id: string) => string;
  /** Absent: the notes are only read here (2026-12-26 — a text of a wider circle, or notes another circle adds). */
  onAct?: (act: NoteAct) => void;
  onFly?: (note: ImproveNote) => void;
  busy: boolean;
}) {
  const t = useT();
  const bus = usePlayerBus();
  const change = note.state === 'open' ? noteChangeOf(note, data) : null;
  const at = note.at === '' ? null : secondsOf(note.at);
  const blockWords = note.state === 'open' && change === null && note.point.includes('/') && (note.kind === 'image' || note.kind === 'unclear') && note.sentence !== '';
  return (
    <li className="tf-note" data-note={note.id} data-note-kind={note.kind} data-note-state={note.state}>
      <p className="tf-note-head">
        <span className="tf-note-kind" data-kind={note.kind}>{kindName(note.kind)}</span>
        {onFly !== undefined
          ? <button type="button" className="wk-link-btn tf-note-at" onClick={() => onFly(note)}>{t('sermonBoard.notes.point', { point: pointName(note.point) })}</button>
          : null}
        {note.proposed && <span className="wk-tag wk-tag-new">{t('sermonBoard.notes.proposed')}</span>}
        {note.public && <span className="wk-tag">{t('sermonBoard.notes.public')}</span>}
        {note.state !== 'open' && <span className="wk-tag wk-tag-ok">{t(`sermonBoard.notes.state.${note.state}`)}</span>}
      </p>
      <p className="tf-note-text">{note.text}</p>
      {note.sentence !== '' && <q className="tf-note-sentence">{note.sentence}</q>}
      {note.after !== '' && <p className="tf-note-meta">{t('sermonBoard.notes.after', { point: pointName(note.after) })}</p>}
      {blockWords && <p className="tf-note-meta">{t('sermonBoard.notes.inBlock')}</p>}
      <div className="tf-note-acts">
        {at !== null && note.delivery !== '' && bus !== null && (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => bus.play(note.delivery, at)}
            aria-label={t('sermonBoard.notes.playAt', { delivery: names.get(note.delivery) ?? '', at: note.at })}>▶ {note.at}</button>
        )}
        {onAct === undefined ? null : note.state === 'open' ? (
          <>
            {change !== null && (
              <button type="button" className="wk-btn wk-btn-small" disabled={busy} title={t(`sermonBoard.notes.actSays.${change}`)}
                onClick={() => onAct({ type: 'state', note, state: 'done', plan: true })}>
                {t(`sermonBoard.notes.act.${change}`, { point: pointName(note.after) })}
              </button>
            )}
            <button type="button" className={change === null ? 'wk-btn wk-btn-small' : 'wk-btn wk-btn-line wk-btn-small'} disabled={busy} title={t('sermonBoard.notes.actSays.done')}
              onClick={() => onAct({ type: 'state', note, state: 'done', plan: false })}>{t('sermonBoard.notes.act.done')}</button>
            <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={busy} onClick={() => onAct({ type: 'state', note, state: 'dropped', plan: false })}>{t('sermonBoard.notes.act.drop')}</button>
          </>
        ) : (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => onAct({ type: 'state', note, state: 'open', plan: false })}>{t('sermonBoard.notes.act.reopen')}</button>
        )}
        {onAct !== undefined && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={busy} aria-pressed={note.public}
          onClick={() => onAct({ type: 'public', note, shown: !note.public })}>{note.public ? t('sermonBoard.notes.makePrivate') : t('sermonBoard.notes.makePublic')}</button>}
      </div>
    </li>
  );
}

/** The notes as a list (the layer's list, or one point's open notes). */
export function NoteList({ notes, data, names, pointName, onAct, onFly, busy, title }: {
  notes: readonly ImproveNote[];
  data: EntryData;
  names: ReadonlyMap<string, string>;
  pointName: (id: string) => string;
  onAct?: (act: NoteAct) => void;
  onFly?: (note: ImproveNote) => void;
  busy: boolean;
  title: string;
}) {
  const t = useT();
  return (
    <section className="tf-notes" aria-label={title}>
      <h4 className="lib-h">{title}</h4>
      {notes.length === 0 ? <p className="wk-empty">{t('sermonBoard.notes.empty')}</p> : (
        <ul className="tf-note-list">
          {notes.map((n) => <NoteItem key={n.id} note={n} data={data} names={names} pointName={pointName} {...(onAct === undefined ? {} : { onAct })} {...(onFly === undefined ? {} : { onFly })} busy={busy} />)}
        </ul>
      )}
    </section>
  );
}

/** Adding a note at a point. */
export function NoteAdd({ onAdd, busy }: { onAdd: (note: { kind: string; text: string; sentence: string }) => Promise<boolean>; busy: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>('unclear');
  const [text, setText] = useState('');
  const [sentence, setSentence] = useState('');
  if (!open) return <button type="button" className="wk-btn wk-btn-line wk-btn-small tf-note-add" onClick={() => setOpen(true)}>{t('sermonBoard.notes.add.open')}</button>;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === '') return;
    if (await onAdd({ kind, text, sentence })) { setOpen(false); setText(''); setSentence(''); }
  };
  return (
    <form className="wk-form tf-note-form" onSubmit={(e) => { void submit(e); }}>
      <label className="wk-field"><span>{t('sermonBoard.notes.add.kind')}</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {IMPROVE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </label>
      <label className="wk-field"><span>{t('sermonBoard.notes.add.text')}</span>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} required />
      </label>
      <label className="wk-field"><span>{t('sermonBoard.notes.add.sentence')}</span>
        <input type="text" value={sentence} onChange={(e) => setSentence(e.target.value)} />
      </label>
      <div className="wk-actions">
        <button type="submit" className="wk-btn wk-btn-small" disabled={busy || text.trim() === ''}>{t('sermonBoard.notes.add.save')}</button>
        <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => setOpen(false)}>{t('sermonBoard.notes.add.cancel')}</button>
      </div>
    </form>
  );
}
