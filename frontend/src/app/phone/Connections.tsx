/**
 * WER HINTER EINER NUMMER STEHT (2026-12-26) — im Kopf eines SMS-Gesprächs: ihre Gruppen (`numberGroups.ts`) und die
 * Einträge der Formulare, in denen diese Nummer steht („Bierzmowanie 2027 · Anna Nowak · telefon mamy"), mit dem Weg in
 * die Kanzlei und zur Person.
 *
 * Gesucht wird nur in diesem Browser, in den Formularen, die das Konto führt (`knownPeople.ts`); keine Nummer geht zum
 * Dienst. Dieselbe Nummer kann zu mehreren Menschen gehören (eine Mutter, drei Kinder) — darum steht jeder Eintrag für
 * sich, und nichts wird zusammengelegt.
 */

import { useEffect, useState } from 'react';

import { Icon } from '../chat/ChatKit';
import { fmtDate, useT } from '../core/i18n';
import type { Who } from '../core/session';
import { officeEntryPath } from '../forms/entryDesk';
import { formEntries, type KnownEntry } from '../people/knownPeople';
import { PersonName } from '../people/PersonName';
import { viewPath } from '../routes';
import { Modal } from '../ui/Modal';
import { useNumberGroups } from './numberGroups';
import { phoneKey, phoneShown } from './numbers';

/** Die Einträge mit dieser Nummer, neueste zuerst. Rein. */
export const entriesWith = (entries: readonly KnownEntry[], number: string): readonly KnownEntry[] => {
  const key = phoneKey(number);
  return key === '' ? [] : entries.filter((e) => e.phones.some((p) => p.key === key)).sort((a, b) => b.at.localeCompare(a.at));
};

function useEntries(number: string, who: Who | null): readonly KnownEntry[] {
  const [found, setFound] = useState<readonly KnownEntry[]>([]);
  const account = who?.accountId ?? null;
  useEffect(() => {
    if (account === null || !/\d{6}/.test(phoneKey(number))) return undefined;
    let alive = true;
    /* Erst das Gespräch, dann die Suche: beim ersten Mal öffnet sie die Antworten jedes Formulars. */
    const timer = window.setTimeout(() => {
      void formEntries().then(({ entries }) => { if (alive) setFound(entriesWith(entries, number)); }).catch(() => undefined);
    }, 600);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [number, account]);
  return found;
}

/** Das Plättchen im Kopf — nur, wenn es Gruppen oder Einträge gibt. `named`: der Name steht schon als Titel da (ein Kontakt). */
export function Connections({ number, who, named }: { number: string; who: Who | null; named: boolean }) {
  const t = useT();
  const found = useEntries(number, who);
  const groups = useNumberGroups(who)(number);
  const [open, setOpen] = useState(false);
  if (found.length === 0 && groups.length === 0) return null;
  const key = phoneKey(number);
  const names = [...new Set(found.map((e) => e.name))];
  return (
    <>
      <button type="button" className="ph-linked" title={t('phoneSend.linked.title')} onClick={() => setOpen(true)}>
        {groups.length > 0 ? <><Icon name="users" />{groups.map((g) => g.name).join(', ')}</>
          : <><Icon name="form" />{found.length === 1 ? `${found[0].name} · ${found[0].form}` : t('phoneSend.linked.count', { count: found.length })}</>}
      </button>
      {open && (
        <Modal title={t('phoneSend.linked.of', { number: phoneShown(number) })} onClose={() => setOpen(false)}>
          {groups.length > 0 && (
            <>
              <h3 className="ph-section-title">{t('phoneSend.linked.groups')}</h3>
              <ul className="ph-out-list">
                {groups.map((g) => (
                  <li key={g.name} className="ph-out-item">{g.href === null ? <span>{g.name}</span> : <a className="wk-link" href={g.href}>{g.name}</a>}</li>
                ))}
              </ul>
            </>
          )}
          {found.length > 0 && <h3 className="ph-section-title">{t('phoneSend.linked.entries')}</h3>}
          <ul className="ph-out-list">
            {found.map((e) => {
              const label = e.phones.find((p) => p.key === key)?.label ?? null;
              return (
                <li key={e.registrationId} className="ph-out-item">
                  <header>
                    <strong><PersonName refs={e.ref} hint={{ name: e.name, areaId: e.areaId }}>{e.name}</PersonName></strong>
                    <small>{fmtDate(new Date(e.at), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang)}</small>
                  </header>
                  <span>{e.form}{label !== null ? ` · ${label}` : ''}</span>
                  <a className="wk-link" href={officeEntryPath(e.formId, e.registrationId)}>{t('phoneSend.linked.open')}</a>
                </li>
              );
            })}
          </ul>
          {!named && names.length === 1 && (
            <a className="wk-link" href={`${viewPath('contacts', 'nowy')}?numer=${encodeURIComponent(number)}&nazwa=${encodeURIComponent(names[0])}`}>
              {t('phoneSend.linked.addContact', { name: names[0] })}
            </a>
          )}
        </Modal>
      )}
    </>
  );
}
