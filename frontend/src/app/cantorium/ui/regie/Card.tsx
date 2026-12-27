/**
 * 2026-12-26 — THE CARD OF THE CONTROL ROOM (documentation/CANTORIUM.md "Control room"): a mark, a question, a phrase and a retake have one
 * shape — where it is, the words large, the play control in the same place, two to four large answers, one line of reason, and
 * "Details", which opens the editor at that spot. `useSound` redraws a screen when the player changes; `typing`: a key belongs to a field.
 */

import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import type { RoomSound } from './roomSound';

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

export function PlayButton({ on, label, onClick, keyName = null }: { on: boolean; label: string; onClick: () => void; keyName?: string | null }) {
  return (
    <button type="button" className="ct-rg-play mo-press" aria-pressed={on} onClick={onClick} data-ct="rg-play">
      <Icon name={on ? 'pause' : 'play'} /> <span>{label}</span>{keyName !== null && <kbd className="ct-rg-key">{keyName}</kbd>}
    </button>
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
  /** „3 of 7”. */
  count?: string | null;
  play: ReactNode;
  why?: ReactNode;
  /** The editor at that spot; null: not on this device. */
  details?: (() => void) | null;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <section className="wk-box ct-rg-card mo-next" data-ct="rg-card" data-card={id}>
      <p className="ct-rg-where"><span>{where}</span>{count !== null && <span>{count}</span>}</p>
      {text}
      {typeof words === 'string' ? <h2 className="ct-rg-words">{words}</h2> : words}
      <div className="ct-rg-playrow">{play}</div>
      {why !== null && <div className="ct-rg-why" aria-live="polite">{why}</div>}
      {children}
      {details !== null && <button type="button" className="wk-link-btn ct-rg-details" onClick={details} data-ct="rg-details">{t('cantoriumRegie.card.details')}</button>}
    </section>
  );
}
