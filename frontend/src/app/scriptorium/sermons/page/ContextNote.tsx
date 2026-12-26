/**
 * A CONTEXT NOTE, DRAWN (2026-12-26, `../context.ts`) — how the words sound on their own (quietly, never struck through) and what was meant.
 * The same drawing in the transcript, beside the player, at a plan point and on the desk. `ContextNow` stands under the page's one player;
 * `copyWithNotes` puts the note into the clipboard with the words it belongs to.
 */

import { useEffect, useMemo, useRef, type ClipboardEvent, type ReactNode } from 'react';

import { t as now, useT } from '../../../core/i18n';
import type { Lookup } from '../../../library/libraryKinds';
import { parseMarkup, plainText } from '../../../library/libraryMarkup';
import { Blocks } from '../../../library/markupView';
import { rangeOfWords, touches } from '../wordRange';
import { copyWords, noteAt, notesNow, type Passage } from '../context';
import { usePlayerNow } from '../playerBus';
import type { Correction } from '../sermonModel';
import type { DeliveryAt } from './pageModel';

export function ContextNote({ note, look, prefix, extra, quote = false }: {
  note: Pick<Correction, 'id' | 'was' | 'right' | 'quote'>;
  look: Lookup;
  prefix: string;
  /** Behind the heading: the circle it lies in, „to check". */
  extra?: ReactNode;
  /** Say the words too (where they do not stand beside it). */
  quote?: boolean;
}) {
  const t = useT();
  const right = useMemo(() => parseMarkup(note.right), [note.right]);
  return (
    <aside className="sm-fix sm-context" role="note" aria-label={t('sermonPage.context.title')} data-sermon-context={note.id}>
      <span className="sm-context-kind">{t('sermonPage.context.title')}{extra}</span>
      {quote && note.quote !== '' && <p><q>{note.quote}</q></p>}
      {note.was !== '' && <p className="sm-context-alone"><span>{t('sermonPage.context.alone')}</span> {note.was}</p>}
      {right.length > 0 && <div className="sm-right"><Blocks blocks={right} look={look} notes={null} prefix={prefix} /></div>}
    </aside>
  );
}

/** Beside the player: the note while its words are spoken — and at once when a link led here. */
export function ContextNow({ d, notes, passage, look, prefix }: { d: DeliveryAt | null; notes: readonly Correction[]; passage: Passage | null; look: Lookup; prefix: string }) {
  const at = usePlayerNow();
  const box = useRef<HTMLDivElement | null>(null);
  const heard = d !== null && at.delivery === d.delivery.id && (at.playing || at.seconds > 0) ? at.seconds : null;
  const shown = d === null ? [] : notesNow(notes, d.segments, heard, passage);
  const led = (passage?.notes.length ?? 0) > 0;
  useEffect(() => {
    if (!led || box.current === null) return;
    const r = box.current.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) box.current.scrollIntoView({ block: 'center' });
  }, [led, passage?.from]);
  return (
    <div className="sm-context-now" role="status" ref={box} data-sermon-context-now={shown.length}>
      {shown.map((n, i) => <ContextNote key={n.id} note={n} look={look} prefix={`${prefix}${i}-`} quote />)}
    </div>
  );
}

/** Where copied words come from; `link`: the address of a second, or '' (a preview has none). */
export interface CopySource {
  readonly title: string;
  readonly date: string;
  readonly link: (at: number | null) => string;
}

/** Copied words that carry a note take the title, the date, the link and the note along; other words are copied as always. */
export function copyWithNotes(e: ClipboardEvent, places: readonly { readonly el: Element | null | undefined; readonly notes: readonly Correction[]; readonly d: DeliveryAt; readonly whole: boolean }[], source: CopySource): void {
  const selection = window.getSelection();
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return;
  const chosen = selection.getRangeAt(0);
  const found = places.flatMap(({ el, notes, d, whole }) => (el === null || el === undefined ? [] : notes.flatMap((n) => {
    let words = rangeOfWords(el, n.quote);
    if (words === null) { if (!whole) return []; words = document.createRange(); words.selectNodeContents(el); }
    return touches(chosen, words) ? [{ n, at: noteAt(n, d.segments) }] : [];
  })));
  if (found.length === 0) return;
  const copy = document.createElement('div');
  copy.append(chosen.cloneContents());
  copy.querySelectorAll('aside, button').forEach((x) => x.remove());
  copy.querySelectorAll('p, li, .sm-pg-seg').forEach((x) => x.append('\n'));
  const at = found.map((x) => x.at).filter((x): x is number => x !== null).sort((a, b) => a - b)[0] ?? null;
  e.clipboardData.setData('text/plain', copyWords({
    words: (copy.textContent ?? '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '').join('\n\n'),
    title: source.title, date: source.date, at, link: source.link(at), notes: [...new Set(found.map((x) => x.n))], label: now('sermonPage.context.title'), plain: plainText
  }));
  e.preventDefault();
}
