/**
 * 2026-12-04 (Eigentümer: „das Formular wirklich einfach: Vorname, Nachname, dass man allem zustimmt — und alles, wer
 * verantwortlich ist und so weiter, hinter Symbolen oder Knöpfen, wo man es ganz lesen kann") — DIE HINWEISE EINES FORMULARS,
 * EINGEKLAPPT. Nichts fällt weg: jeder Text ist einen Klick entfernt und wird dann ganz gezeigt.
 *
 * <code>
 *   InfoBar    eine Reihe kleiner Knöpfe mit Symbol (Verantwortlicher, Versiegelung, „du betreust es"); einer offen, darunter
 *   MoreText   ein langer Text: der erste Satz, dann „Ganz lesen"
 *   MoreInfo   ein ⓘ neben einem kurzen Satz, das den Rest aufklappt
 * </code>
 */

import { useId, useState, type ReactNode } from 'react';

import { useT } from '../core/i18n';
import { Icon, type IconName } from '../ui/icons';

export interface InfoItem {
  readonly id: string;
  readonly icon: IconName;
  readonly label: string;
  readonly body: ReactNode;
}

export function InfoBar({ items }: { items: readonly InfoItem[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const base = useId();
  if (items.length === 0) return null;
  const shown = items.find((one) => one.id === open) ?? null;
  return (
    <div className="wk-form-info" data-form-info={items.map((one) => one.id).join(',')}>
      <div className="wk-form-infobar">
        {items.map((one) => (
          <button key={one.id} type="button" className={`wk-form-infobtn${open === one.id ? ' is-on' : ''}`} aria-expanded={open === one.id}
            aria-controls={`${base}-${one.id}`} onClick={() => setOpen((was) => (was === one.id ? null : one.id))} data-form-info-btn={one.id}>
            <Icon name={one.icon} /> {one.label}
          </button>
        ))}
      </div>
      {shown !== null && <div className="wk-form-infopanel" id={`${base}-${shown.id}`} role="region" aria-label={shown.label}>{shown.body}</div>}
    </div>
  );
}

/** Wo ein langer Text kurz wird: nach dem ersten Satz (höchstens `max` Zeichen), sonst an einem Wortende. */
export function shortOf(text: string, max = 160): string | null {
  const flat = text.trim();
  if (flat.length <= max + 40) return null;
  /* Ein Satzende: Punkt (Ausrufe-, Fragezeichen), dann ein Grossbuchstabe — „(art. 13" ist keins. */
  const end = /[.!?](?=\s+["„(]?[A-ZÀ-ÖØ-ÞĄĆĘŁŃÓŚŹŻ])/g;
  for (let m = end.exec(flat); m !== null && m.index < max; m = end.exec(flat)) if (m.index >= 40) return flat.slice(0, m.index + 1);
  const cut = flat.slice(0, max - 20);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 60)).trim()}…`;
}

/** Ein langer Text: kurz, bis jemand ihn ganz lesen will. */
export function MoreText({ text, className = 'wk-form-text' }: { text: string; className?: string }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const short = shortOf(text);
  if (short === null) return <p className={className}>{text}</p>;
  return (
    <p className={`${className} wk-form-more`} data-form-more={all ? 'all' : 'short'}>
      {all ? text : short}{' '}
      <button type="button" className="wk-link-btn" aria-expanded={all} onClick={() => setAll((was) => !was)}>{all ? t('forms.flow.readLess') : t('forms.flow.readAll')}</button>
    </p>
  );
}

/** Ein kurzer Satz und ein ⓘ, das den Rest aufklappt. */
export function MoreInfo({ children, more, className = 'wk-hint' }: { children: ReactNode; more: ReactNode; className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className={`${className} wk-form-moreinfo`}>
      <p>
        {children}{' '}
        <button type="button" className="wk-icon-btn is-small" aria-expanded={open} aria-label={t('forms.card.moreInfo')} title={t('forms.card.moreInfo')} onClick={() => setOpen((was) => !was)}><Icon name="info" /></button>
      </p>
      {open && <p className="wk-form-moretext">{more}</p>}
    </div>
  );
}
