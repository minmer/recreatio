/**
 * On the page of all own groups, one line: in how many groups I lead somebody who does not lead may add and change things, and which. A count
 * without a judgement (for helpers it is meant so); what stays and what changes is decided in the settings of each group (`RightsTable.tsx`).
 */

import { useEffect, useState } from 'react';

import type { AreaRow } from '../areas/area';
import { useT } from '../core/i18n';
import { openGroupSettings } from './personStore';
import { loadWide } from './rights';

export function WideGroups({ areas }: { areas: readonly AreaRow[] }) {
  const t = useT();
  const [wide, setWide] = useState<readonly { readonly areaId: string; readonly roles: number }[]>([]);
  const leads = areas.some((a) => a.myLevel === 'admin' && a.personal !== true && a.ownChat == null);

  useEffect(() => {
    if (!leads) return;
    let live = true;
    /* A service from before does not know the question: then nothing stands here. */
    loadWide().then((r) => { if (live) setWide(r.groups); }, () => undefined);
    return () => { live = false; };
  }, [leads, areas]);

  const named = wide.flatMap((w) => { const area = areas.find((a) => a.areaId === w.areaId); return area === undefined ? [] : [{ ...w, name: area.name }]; })
    .sort((a, b) => a.name.localeCompare(b.name, t.lang));
  if (named.length === 0) return null;
  return (
    <details className="wk-fold wk-wide-groups" data-wide-groups={named.length}>
      <summary>{t('groups.rights.count', { count: named.length })}</summary>
      <p>{t('groups.rights.countHint')}</p>
      <ul className="wk-side-list">
        {named.map((g) => (
          <li key={g.areaId}>
            <span className="wk-side-main"><button type="button" className="wk-link-btn" onClick={() => openGroupSettings(g.areaId, g.name)}>{g.name}</button></span>
            <span className="wk-side-quiet">{t('groups.rights.countRoles', { count: g.roles })}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
