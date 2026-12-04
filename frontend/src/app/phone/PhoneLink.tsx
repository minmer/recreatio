/**
 * 2026-12-04 — EINE RUFNUMMER IN EINER SMS: ein Tipp öffnet ein kleines Menü — Napisz SMS,
 * Zadzwoń, Kopiuj, Dodaj do kontaktów. Was die Nummer ist, findet `textLinks.ts`.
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

export function PhoneLink({ text, number }: { text: string; number: string }) {
  const t = useT();
  const menu = useButtonMenu();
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
    {
      label: t('phoneSms.links.copy'), icon: 'copy',
      onSelect: () => {
        void (navigator.clipboard?.writeText(text.trim()) ?? Promise.reject(new Error('no clipboard')))
          .then(() => toast(t('phoneSms.links.copied')), () => toast(t('phone.reading.copyFailed')));
      }
    },
    {
      label: t('phoneSms.links.addContact'), icon: 'user',
      onSelect: () => { window.location.hash = `${viewPath('contacts', 'nowy')}?numer=${encodeURIComponent(number)}`; }
    }
  ];
  return (
    <>
      <button type="button" className="ph-tel" aria-haspopup="menu" aria-expanded={menu.open !== null}
        onPointerDown={halt}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
        onClick={(e) => { e.stopPropagation(); menu.toggle(e.currentTarget); }}>
        {text}
      </button>
      {menu.open !== null && (
        <span className="ph-tel-menu" onClick={halt} onPointerDown={halt} onPointerUp={halt} onContextMenu={halt} onKeyDown={halt}>
          <PopMenu anchor={{ rect: menu.open.rect }} from={menu.open.from} items={items} label={t('phoneSms.links.menu', { number: text.trim() })} onClose={menu.close} />
        </span>
      )}
    </>
  );
}
