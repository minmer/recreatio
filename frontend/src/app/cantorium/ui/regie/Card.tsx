/**
 * 2026-12-26 — THE CARD OF THE CONTROL ROOM (documentation/CANTORIUM.md "Control room"): a mark, a question, a phrase and a retake have one
 * shape — where it is, the words large, the play control in the same place, two to four large answers, one line of reason, and
 * "Details", which opens the editor at that spot. `useSound` redraws a screen when the player changes; `typing`: a key belongs to a field.
 * 2026-12-29 — `PlayButton` says what a sound is waiting for (M6) and offers another try; `Steps`: on to the next card without an answer.
 */

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import type { RoomSound, Waits } from './roomSound';

export const useSound = (sound: RoomSound): number => useSyncExternalStore(sound.subscribe, sound.version, sound.version);

const typing = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
const dialogOpen = (): boolean => document.querySelector('dialog[open], [role="dialog"]') !== null;

/** Keys of a screen (`key` in lower case → what it does). A focused button keeps Enter and space for itself. */
export function useKeys(keys: Readonly<Record<string, () => void>>): void {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e.target) || dialogOpen()) return;
      const key = e.key.toLowerCase(), run = keys[key];
      if (run === undefined) return;
      if ((key === ' ' || key === 'enter') && e.target instanceof HTMLElement && e.target.closest('button, a, summary') !== null) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
}

const WAITS: readonly Waits[] = ['take', 'render', 'others'];
/** True once `on` has lasted so long (ms): what is there at once is not announced. */
export function useLasting(on: boolean, ms: number): boolean {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!on) { setLong(false); return undefined; }
    const id = setTimeout(() => setLong(true), ms);
    return () => clearTimeout(id);
  }, [on, ms]);
  return on && long;
}

/** `on`: it sounds. `waits`: it is on its way (it plays by itself then). `failed`: a press tries again. */
export function PlayButton({ on, label, onClick, keyName = null, waits = null, failed = false }: { on: boolean; label: string; onClick: () => void; keyName?: string | null; waits?: Waits | null; failed?: boolean }) {
  const t = useT();
  const said = useLasting(waits !== null, 300) ? waits : null;
  const shown = said ?? (failed ? 'failed' : 'label');
  const word = (key: string, text: string) => <span key={key} className={shown === key ? 'ui-work-word is-shown' : 'ui-work-word'} aria-hidden={shown === key ? undefined : true}>{text}</span>;
  return (
    <button type="button" className="ct-rg-play mo-press ui-work" aria-pressed={on && waits === null} aria-busy={waits !== null ? true : undefined} onClick={onClick} data-ct="rg-play" data-waits={waits ?? undefined} data-failed={failed ? '' : undefined}>
      {said !== null && <span className="mo-fill is-open" aria-hidden="true" />}
      <Icon name={failed && waits === null ? 'refresh' : on && waits === null ? 'pause' : 'play'} />
      <span className="ui-work-words">{word('label', label)}{WAITS.map((w) => word(w, t(`cantoriumRegie.waits.${w}`)))}{failed && word('failed', t('cantoriumRegie.waits.again'))}</span>
      {keyName !== null && <kbd className="ct-rg-key">{keyName}</kbd>}
    </button>
  );
}

/** Under a sound that takes long: that it goes on by itself, and that nobody has to wait for it. */
export function WaitNote({ waits, more }: { waits: Waits | null; /** There is another card to go on to. */ more: boolean }) {
  const t = useT();
  return useLasting(waits !== null, 4000) ? <p className="ct-quiet" data-ct="rg-wait-note">{t(more ? 'cantoriumRegie.waits.goOn' : 'cantoriumRegie.waits.long')}</p> : null;
}

/** "2 of 6", and on to the next card (or back) without an answer: this one stays open. Null: there is no other. */
export function Steps({ count, onBack = null, onNext }: { count: string; onBack?: (() => void) | null; onNext: (() => void) | null }) {
  const t = useT();
  return (
    <span className="ct-rg-steps">
      {onBack !== null && <button type="button" className="ct-rg-side" onClick={onBack} aria-label={t('cantoriumRegie.steps.back')} title={t('cantoriumRegie.steps.back')} data-ct="rg-step-back"><Icon name="prev" /></button>}
      <span data-ct="rg-steps-count">{count}</span>
      {onNext !== null && <button type="button" className="ct-rg-side" onClick={onNext} title={t('cantoriumRegie.steps.note')} data-ct="rg-step-next">{t('cantoriumRegie.steps.next')} <Icon name="next" /></button>}
    </span>
  );
}

export function Answer({ label, onClick, note = null, icon = null, keyName = null, strong = false, disabled = false, on = null, id }: {
  label: string;
  onClick: () => void;
  note?: string | null;
  icon?: IconName | null;
  keyName?: string | null;
  strong?: boolean;
  disabled?: boolean;
  on?: boolean | null;
  id: string;
}) {
  return (
    <button type="button" className={strong ? 'ct-rg-answer mo-press is-strong' : 'ct-rg-answer mo-press'} disabled={disabled} aria-pressed={on ?? undefined} onClick={onClick} data-ct={`rg-${id}`}>
      <span className="ct-rg-answer-label">{icon !== null && <Icon name={icon} />} {label}{keyName !== null && <kbd className="ct-rg-key">{keyName}</kbd>}</span>
      {note !== null && <span className="ct-rg-answer-note">{note}</span>}
    </button>
  );
}

export function Card({ id, where, words, text = null, count = null, play, why = null, details = null, children }: {
  id: string;
  /** Line and bar. */
  where: ReactNode;
  /** A text, or the word it is about (`LineCard.tsx` `WordHead`). */
  words: ReactNode;
  /** The open line. */
  text?: ReactNode;
  /** „3 of 7”, or `Steps`. */
  count?: ReactNode;
  play: ReactNode;
  why?: ReactNode;
  /** The editor at that spot; null: not on this device. */
  details?: (() => void) | null;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <section className="wk-box ct-rg-card mo-next" data-ct="rg-card" data-card={id}>
      <p className="ct-rg-where"><span>{where}</span>{count !== null && (typeof count === 'string' ? <span>{count}</span> : count)}</p>
      {text}
      {typeof words === 'string' ? <h2 className="ct-rg-words">{words}</h2> : words}
      <div className="ct-rg-playrow">{play}</div>
      {why !== null && <div className="ct-rg-why" aria-live="polite">{why}</div>}
      {children}
      {details !== null && <button type="button" className="wk-link-btn ct-rg-details" onClick={details} data-ct="rg-details">{t('cantoriumRegie.card.details')}</button>}
    </section>
  );
}
