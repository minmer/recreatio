/**
 * EIN NAME, DER SICH ÖFFNEN LÄSST (PEOPLE-AND-GROUPS.md §9): überall, wo eine Liste einen Menschen zeigt. Ohne
 * Kennung bleibt es Text — kein toter Knopf.
 */

import type { ReactNode } from 'react';

import { useT } from '../core/i18n';
import { openGroup, openPerson } from './personStore';
import type { PersonHint, PersonRef } from './refs';

export function PersonName({ refs, hint, children, className }: {
  refs: PersonRef | ReadonlyArray<PersonRef | null | undefined> | null;
  hint?: PersonHint;
  children: ReactNode;
  className?: string;
}) {
  const t = useT();
  const list = (Array.isArray(refs) ? refs : [refs]).filter((r): r is PersonRef => r !== null && r !== undefined);
  if (list.length === 0) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      className={`wk-person-name${className ? ` ${className}` : ''}`}
      title={t('people.person.openTitle')}
      data-person-name=""
      onClick={(e) => { e.stopPropagation(); openPerson(list, hint ?? {}); }}
    >
      {children}
    </button>
  );
}

/** Teil 3 — der Name einer Gruppe, der ihr Fenster öffnet. */
export function GroupName({ areaId, name, children, className }: {
  areaId: string | null | undefined;
  name?: string | null;
  children: ReactNode;
  className?: string;
}) {
  const t = useT();
  if (areaId === null || areaId === undefined || areaId === '') return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      className={`wk-person-name${className ? ` ${className}` : ''}`}
      title={t('people.group.openTitle')}
      data-group-name=""
      onClick={(e) => { e.stopPropagation(); openGroup(areaId, name); }}
    >
      {children}
    </button>
  );
}
