/**
 * 2026-12-26 — DER WEG ZU DEN ANDEREN WELTEN DER GRUPPE (documentation/COGITA-WORLDS.md, 4b): ein Link auf ihre Karte, je Gruppe einer — im
 * Menü der Weltkarte (`worldmap/MapMenu.tsx`) und auf der ruhigen Karte vor der Welt (`worldmap/WorldScreen.tsx`). Nichts, wenn die Welt zu
 * keiner Gruppe gehört, und nichts ausserhalb des Arbeitsbereichs (eine Seite, ein Link, ein Platz): dort gibt es die Seite nicht.
 */

import { useContext } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { CogitaContext } from '../ui';
import { goFrom, groupHash } from './groupPaths';
import './groupMap.css';

export function GroupWay({ look, onPicked }: { readonly look: 'card' | 'menu'; readonly onPicked?: () => void }) {
  const t = useT();
  const ctx = useContext(CogitaContext);
  const groups = ctx?.me == null || ctx.seat !== undefined ? [] : ctx.lib.settings().groups ?? [];
  if (ctx === null || groups.length === 0) return null;
  const from = typeof window === 'undefined' ? '' : window.location.hash;
  const links = groups.map((g) => {
    const to = groupHash(ctx.lib.libraryId, g.id, from);
    return (
      <a key={g.id} className={look === 'menu' ? 'cg-wm-menuitem' : 'wk-link gm-way-link'} href={to} data-group-way={g.id}
        onClick={(e) => { onPicked?.(); goFrom(e, to); }}>
        {look === 'card' && <Icon name="map" />}{t('worldGroups.way', { name: g.name })}
      </a>
    );
  });
  return look === 'card' ? <>{links}</> : (
    <section className="cg-wm-menusec" data-world-menu-groups={groups.length}>
      <div className="cg-wm-menulist">{links}</div>
    </section>
  );
}
