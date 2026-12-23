/**
 * §12.2 P0.2 — ALLE, DIE EINE ROLLE HALTEN, für den, der sie führt.
 *
 * Der Graph zeigt nur, was dieser Bund selbst erreicht. Wer über einen Link kam, den jemand anderes aus der Rolle
 * machte, stand dort nie — und konnte deshalb auch von dem, der die Rolle führt, nicht herausgenommen werden. Hier
 * steht jeder Halter, auch die Links anderer; herausnehmen ist die eigene, unterschriebene Handlung des Führenden.
 */

import { useState } from 'react';

import type { Ring } from '../core/keys';
import { fmtDate, useT } from '../core/i18n';
import { DOTS, KIND_NAME } from './RoleNode';
import { dropHolder, loadHoldersOf, type HolderOfRole } from './roles';

export function RoleHoldersAll({ ring, roleId, names, busy, onAct }: {
  ring: Ring;
  roleId: string;
  names: ReadonlyMap<string, string>;
  busy: boolean;
  onAct: (what: string, todo: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useT();
  const [holders, setHolders] = useState<readonly HolderOfRole[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const look = async (): Promise<void> => {
    setFailed(null);
    try {
      setHolders((await loadHoldersOf(ring, roleId)).holders);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
  };

  const day = (iso: string): string => fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang);

  const nameOf = (h: HolderOfRole): string => {
    if (h.link !== null) {
      return t('roles.allHolders.link', { label: h.link.label ?? t('roles.allHolders.noLabel'), date: day(h.link.createdAt) });
    }
    const known = h.yours ? names.get(h.roleId) : undefined;
    if (known !== undefined) return known;
    return h.kind === null ? t('roles.graph.sealed') : KIND_NAME[h.kind];
  };

  const holding = holders?.filter((h) => h.edgeKind === 'holds').length ?? 0;

  return (
    <details className="wk-details" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && holders === null) void look(); }}>
      <summary>{t('roles.allHolders.title')}</summary>
      <p className="wk-hint">{t('roles.allHolders.lede')}</p>
      {failed !== null && <p className="wk-error">{failed}</p>}
      {holders !== null && holders.length === 0 && <p className="wk-empty">{t('roles.allHolders.none')}</p>}
      {holders !== null && holders.length > 0 && (
        <ul className="wk-list">
          {holders.map((h) => {
            const dot = DOTS.find((d) => d.kind === h.edgeKind) ?? DOTS[0];
            const last = h.edgeKind === 'holds' && holding <= 1;
            return (
              <li className="wk-row" key={`${h.roleId}:${h.edgeKind}`}>
                <span>
                  {nameOf(h)}
                  <span className="wk-dot-key" style={{ marginLeft: '.5rem' }}>
                    <i style={{ background: dot.colour }} />
                    {t(dot.name)}
                  </span>
                  <span className="wk-row-side">
                    {' · '}{t('roles.allHolders.since', { date: day(h.since) })}
                    {h.lead && <>{' · '}{t('roles.allHolders.leads')}</>}
                    {h.link !== null && <>{' · '}{t('roles.allHolders.joined', { count: h.link.joined })}</>}
                    {h.link !== null && !h.link.byYou && <>{' · '}{t('roles.allHolders.byOther')}</>}
                  </span>
                </span>
                {!last && (
                  <button
                    type="button" className="wk-link-btn" disabled={busy}
                    onClick={() => void onAct(t('roles.allHolders.taking'), async () => {
                      await dropHolder(ring, roleId, h.roleId, h.edgeKind);
                      await look();
                    })}
                  >
                    {h.link !== null ? t('roles.allHolders.takeLink') : t('roles.panel.take')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
