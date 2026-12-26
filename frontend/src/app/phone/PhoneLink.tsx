/**
 * 2026-12-04 — EINE RUFNUMMER IN EINER SMS: ein Tipp öffnet ein kleines Menü — Napisz SMS,
 * Zadzwoń, Kopiuj, Dodaj do kontaktów. Was die Nummer ist, findet `textLinks.ts`.
 *
 * 2026-12-26 — dasselbe für eine E-MAIL-ADRESSE und eine ANSCHRIFT, und in jedem Menü „die ganze
 * Nachricht kopieren": eine kurze SMS ist oft nur diese eine Nummer, und dann liegt jeder Tipp auf ihr.
 * Ein LANGER Druck markiert die Nachricht auch hier (`usePress`) — darum hält die Schaltfläche ihn nicht an.
 *
 * Das Menü liegt (wie jedes PopMenu) im Portal am Ende der Seite; React lässt seine
 * Ereignisse trotzdem durch die Zeile der Nachricht steigen — darum hält die Hülle sie
 * hier an, sonst markierte ein Tipp im Menü die Nachricht.
 */

import type { SyntheticEvent } from 'react';

import { PopMenu, useButtonMenu, type MenuItem } from '../chat/ChatKit';
import { useT } from '../core/i18n';
import { viewPath } from '../routes';
import { toast } from '../ui/dialogs';
import { phoneHere } from './here';

const halt = (e: SyntheticEvent) => e.stopPropagation();

/** In die Zwischenablage, mit einem Hinweis. */
function useCopy(): (what: string, said: string) => void {
  const t = useT();
  return (what, said) => {
    void (navigator.clipboard?.writeText(what) ?? Promise.reject(new Error('no clipboard')))
      .then(() => toast(said), () => toast(t('phone.reading.copyFailed')));
  };
}

/** Die Stelle im Text und ihr Menü. `whole`: die ganze Nachricht — fehlt sie (oder ist sie nur das hier), gibt es den Punkt nicht. */
function LinkMenu({ text, label, items, whole }: { text: string; label: string; items: readonly MenuItem[]; whole?: string }) {
  const t = useT();
  const menu = useButtonMenu();
  const copy = useCopy();
  const all: MenuItem[] = whole === undefined || whole.trim() === text.trim() ? [...items]
    : [...items, { label: t('phoneSms.links.copyAll'), icon: 'copy', above: '', onSelect: () => copy(whole, t('phone.reading.copiedOne')) }];
  return (
    <>
      <button type="button" className="ph-tel" aria-haspopup="menu" aria-expanded={menu.open !== null}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
        onClick={(e) => { e.stopPropagation(); menu.toggle(e.currentTarget); }}>
        {text}
      </button>
      {menu.open !== null && (
        <span className="ph-tel-menu" onClick={halt} onPointerDown={halt} onPointerUp={halt} onContextMenu={halt} onKeyDown={halt}>
          <PopMenu anchor={{ rect: menu.open.rect }} from={menu.open.from} items={all} label={label} onClose={menu.close} />
        </span>
      )}
    </>
  );
}

export function PhoneLink({ text, number, whole }: { text: string; number: string; whole?: string }) {
  const t = useT();
  const copy = useCopy();
  const inApp = phoneHere();
  const items: MenuItem[] = [
    {
      label: t('phoneSms.links.sms'), icon: 'compose',
      onSelect: () => {
        if (inApp) window.location.hash = `${viewPath('sms', 'nowa')}?do=${encodeURIComponent(number)}`;
        else window.location.href = `sms:${number}`;
      }
    },
    { label: t('phoneSms.links.call'), icon: 'phone', onSelect: () => { window.location.href = `tel:${number}`; } },
    { label: t('phoneSms.links.copy'), icon: 'copy', onSelect: () => copy(text.trim(), t('phoneSms.links.copied')) },
    {
      label: t('phoneSms.links.addContact'), icon: 'user',
      onSelect: () => { window.location.hash = `${viewPath('contacts', 'nowy')}?numer=${encodeURIComponent(number)}`; }
    }
  ];
  return <LinkMenu text={text} whole={whole} label={t('phoneSms.links.menu', { number: text.trim() })} items={items} />;
}

export function EmailLink({ text, address, whole }: { text: string; address: string; whole?: string }) {
  const t = useT();
  const copy = useCopy();
  return (
    <LinkMenu text={text} whole={whole} label={t('phoneSms.links.emailMenu', { address })} items={[
      { label: t('phoneSms.links.email'), icon: 'mail', onSelect: () => { window.location.href = `mailto:${address}`; } },
      { label: t('phoneSms.links.copyEmail'), icon: 'copy', onSelect: () => copy(address, t('phoneSms.links.copiedEmail')) }
    ]} />
  );
}

/** Eine Anschrift: auf der Karte (in der App die Karten-App des Telefons, im Browser OpenStreetMap). */
export function AddressLink({ text, address, whole }: { text: string; address: string; whole?: string }) {
  const t = useT();
  const copy = useCopy();
  const open = () => {
    const q = encodeURIComponent(address);
    if (phoneHere()) window.location.href = `geo:0,0?q=${q}`;
    else window.open(`https://www.openstreetmap.org/search?query=${q}`, '_blank', 'noopener,noreferrer');
  };
  return (
    <LinkMenu text={text} whole={whole} label={t('phoneSms.links.addressMenu', { address })} items={[
      { label: t('phoneSms.links.map'), icon: 'map', onSelect: open },
      { label: t('phoneSms.links.copyAddress'), icon: 'copy', onSelect: () => copy(address, t('phoneSms.links.copiedAddress')) }
    ]} />
  );
}
