/**
 * DIE LEISTE UNTEN AM TELEFON (0094, 2026-10-16) — dieselben Orte wie die
 * Seitenleiste, für den Daumen: Teraz, Kalendarz, Rozmowy, dann SMS (Ausgabe
 * „sms") oder Osoby — und „Więcej" für den Rest (2026-12-25, Paket 6).
 *
 * Nur im Arbeitsplatz und nur, solange keine Seitenleiste steht (CSS,
 * `.wk-phone-bar`). „Więcej" zeigt die übrigen Orte in denselben Gruppen wie
 * links am Rechner — und das Konto. Die Suche steht oben in der Kopfleiste.
 */

import { useState } from 'react';
import { useT } from '../core/i18n';

import type { Nav, NavEntry } from './WorkspaceFrame';
import { placeOf } from './WorkspaceFrame';
import { StudiumItems } from './StudiumItems';
import { useUpdateSearch } from './updateSearch';
import { ACCOUNT_ENTRIES } from './accountEntries';
import { Modal } from '../ui/Modal';
import type { Spot } from '../routes';
import type { Who } from '../core/session';
import { Icon } from '../ui/icons';

export function PhoneBar({ spot, nav, who, onSignOut }: { spot: Spot; nav: Nav; who: Who; onSignOut?: () => void }) {
  const t = useT();
  const [more, setMore] = useState(false);
  const searchUpdate = useUpdateSearch();
  const at = placeOf(spot);

  /* Vier Orte unten (Heute, dann die Menschen); was davon nicht unten steht, steht unter „Więcej". */
  const daily = [...nav.main, ...nav.people];
  const bar = daily.slice(0, 4);
  const rest = daily.slice(4);
  /* The account and what stands under its "More tools" are reached from here too. */
  const inMore = [...rest, ...nav.parish, ...nav.knowledge].some((one) => one.place === at)
    || at === 'account' || at === 'modules' || at === 'addresses' || at === 'lamps' || at === 'sprawy';

  const go = (one: NavEntry) => (
    <a key={one.place} href={one.href} aria-current={at === one.place ? 'page' : undefined} data-phone={one.place}>
      <Icon name={one.icon} />
      <span>{one.label}</span>
      {one.count !== undefined && <span className="wk-count" aria-label={t('shell.nav.newCount', { count: one.count })}>{one.count > 99 ? '99+' : one.count}</span>}
    </a>
  );

  const list = (entries: readonly NavEntry[]) => entries.map((one) => (
    <li key={one.place}>
      <a href={one.href} aria-current={at === one.place ? 'page' : undefined} onClick={() => setMore(false)}>
        <Icon name={one.icon} />
        <span>{one.label}</span>
        {one.count !== undefined && <span className="wk-count">{one.count}</span>}
      </a>
    </li>
  ));

  return (
    <>
      <nav className="wk-phone-bar" aria-label={t('shell.phone.label')}>
        {bar.map(go)}
        <button type="button" aria-expanded={more} data-phone-more="" aria-current={inMore ? 'page' : undefined} onClick={() => setMore(true)}>
          <Icon name="menu" />
          <span>{t('common.more')}</span>
        </button>
      </nav>

      {more && (
        <Modal title={t('common.more')} onClose={() => setMore(false)}>
          <ul className="wk-phone-more">
            {list(rest)}
            {nav.parish.length > 0 && nav.parishName !== null && <li className="wk-nav-label">{nav.parishName}</li>}
            {list(nav.parish)}
            <StudiumItems entries={nav.knowledge} renderItems={list} />
            <li className="wk-nav-label">{t('shell.account.named', { login: who.loginId })}</li>
            {ACCOUNT_ENTRIES.map((one) => (
              <li key={one.id}><a href={one.href} onClick={() => setMore(false)} data-account-entry={one.id}><Icon name={one.icon} /><span>{t(one.label)}</span></a></li>
            ))}
            {searchUpdate !== null && (
              <li><button type="button" onClick={() => { setMore(false); void searchUpdate(); }}><Icon name="refresh" /><span>{t('device.update.search')}</span></button></li>
            )}
            {onSignOut !== undefined && (
              <li><button type="button" onClick={() => { setMore(false); onSignOut(); }}><Icon name="logout" /><span>{t('shell.account.signOut')}</span></button></li>
            )}
          </ul>
        </Modal>
      )}
    </>
  );
}

