/** Where a link opens: type it, paste it, or take it from one's own pages and views. */

import { useEffect, useId, useMemo, useState } from 'react';

import { useT, type T } from '../core/i18n';
import { loadDesk, type PageCard } from '../workspace/desk';
import { aimOf } from './linkAccess';

/** Ziele, die man nicht tippen muss: die eigenen Seiten (die der gewählten Bereiche zuerst) und Ansichten des Arbeitsplatzes. */
const VIEW_AIMS: readonly { aim: string; label: string }[] = [
  { aim: 'workspace/calendar', label: 'links.aim.view.calendar' },
  { aim: 'workspace/chat', label: 'links.aim.view.chat' },
  { aim: 'workspace/areas', label: 'links.aim.view.areas' }
];

export function useAimChoices(areaIds: ReadonlySet<string>): readonly { aim: string; label: string }[] {
  const t = useT();
  const [pages, setPages] = useState<readonly PageCard[]>([]);
  useEffect(() => {
    let alive = true;
    loadDesk().then((desk) => { if (alive) setPages(desk.pages.filter((p) => p.aliasOf === null && p.path !== '')); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return useMemo(() => {
    const bound = (p: PageCard) => (p.accessAreaIds ?? []).some((a) => areaIds.has(a));
    const sorted = [...pages].sort((a, b) => Number(bound(b)) - Number(bound(a)) || a.path.localeCompare(b.path));
    return [
      ...sorted.map((p) => ({ aim: p.path, label: bound(p) ? t('links.aim.pageBound') : (p.accessAreaIds ?? []).length > 0 ? t('links.aim.pageAccess') : t('links.aim.page') })),
      ...VIEW_AIMS.map((one) => ({ aim: one.aim, label: t(one.label) }))
    ];
  }, [pages, areaIds, t]);
}

/** Wo der Link aufgeht — ein Weg hier, für Menschen lesbar. */
export const aimWords = (aim: string | null, t: T): string => (aim === null ? t('links.aim.joinPage') : `recreatio.pl/#/${aim}`);

/**
 * Braucht dieses Ziel ein Konto? Der Arbeitsplatz ja — bis auf den Kalender, der mit einem Link auch ohne Konto aufgeht (`LinkCalendar`).
 */
const needsAccount = (aim: string): boolean => {
  const [part, view] = aim.split('?')[0].split('/');
  return part === 'workspace' && view !== 'calendar';
};

export function AimField({ value, onChange, choices }: {
  value: string;
  onChange: (next: string) => void;
  choices: readonly { aim: string; label: string }[];
}) {
  const t = useT();
  const parsed = aimOf(value);
  const listId = useId();
  return (
    <label className="wk-field wk-link-aim">
      <span>{t('links.aim.label')}</span>
      <input list={listId} value={value} autoComplete="off" spellCheck={false}
        placeholder={t('links.aim.placeholder')}
        onChange={(e) => onChange(e.target.value)} />
      <datalist id={listId}>
        {choices.map((c) => <option key={c.aim} value={c.aim}>{c.label}</option>)}
      </datalist>
      {'error' in parsed
        ? <span className="wk-error">{parsed.error}</span>
        : parsed.aim === null
          ? <span className="wk-hint">{t('links.aim.empty')}</span>
          : <span className="wk-hint">{t('links.aim.willOpen')} <a href={`#/${parsed.aim}`} target="_blank" rel="noopener noreferrer">{aimWords(parsed.aim, t)}</a> — {needsAccount(parsed.aim)
            ? t('links.aim.needsAccount')
            : t('links.aim.noAccount')}</span>}
    </label>
  );
}
