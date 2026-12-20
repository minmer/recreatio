/**
 * 2026-12-20 — THE WORLDS THIS DEVICE KEEPS, as lines: on „Offline on this device" of the Nauka and on the storage page of the
 * account. Each opens the world; `onDrop` adds the button that takes it off this device.
 */

import { useCallback, useEffect, useState } from 'react';

import { keptFirst } from '../core/copies';
import { fmtDate, useT } from '../core/i18n';
import type { Me } from '../core/me';
import type { Who } from '../core/session';
import { loadLibraries, openLibraries, type OpenLibrary } from '../library/library';
import { viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { sizeLabel } from './media/mediaStore';
import { dropWorld, keptWorlds, onWorldWork, type KeptWorld } from './worldOffline';

/** The notes of this account, kept up to date while something is fetched or removed. `null`: being read. */
export function useKeptWorlds(accountId: string): readonly KeptWorld[] | null {
  const [list, setList] = useState<readonly KeptWorld[] | null>(null);
  useEffect(() => {
    let alive = true;
    const look = () => { void keptWorlds(accountId).then((found) => { if (alive) setList(found); }, () => { if (alive) setList([]); }); };
    look();
    const off = onWorldWork(look);
    return () => { alive = false; off(); };
  }, [accountId]);
  return list;
}

export function KeptWorlds({ who, me, droppable = false }: { who: Who; me: Me; droppable?: boolean }) {
  const t = useT();
  const worlds = useKeptWorlds(who.accountId);
  const [rows, setRows] = useState<ReadonlyMap<string, OpenLibrary>>(new Map());
  const any = worlds !== null && worlds.length > 0;
  useEffect(() => {
    if (!any) return undefined;
    let alive = true;
    void keptFirst((from) => loadLibraries(from).then((r) => openLibraries(me.ring, r.libraries)), (opened) => {
      if (alive) setRows(new Map(opened.map((one) => [one.libraryId.toLowerCase(), one])));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [any, me.ring]);
  const drop = useCallback(async (one: KeptWorld) => {
    if (!await ask({ title: t('device.world.dropTitle'), body: t('device.world.dropText'), confirm: t('device.world.drop'), danger: true })) return;
    await dropWorld(who, me, rows.get(one.libraryId.toLowerCase()) ?? { libraryId: one.libraryId, areaId: '', writes: false }).catch(() => undefined);
  }, [t, who, me, rows]);
  if (!any) return null;
  return (
    <section className="wk-box" aria-labelledby="kept-worlds" data-kept-worlds={worlds.length}>
      <div className="wk-box-head"><h2 className="wk-box-title" id="kept-worlds">{t('device.storage.worlds')}</h2></div>
      {worlds.map((one) => (
        <div key={one.libraryId} className="wk-line" data-kept-world={one.libraryId}>
          <span className="wk-line-ic is-ok"><Icon name="globe" /></span>
          <span className="wk-line-text">
            <a className="wk-line-title" href={viewPath('learn', one.libraryId)}>{rows.get(one.libraryId.toLowerCase())?.name ?? t('device.storage.world')}</a>
            <span className="wk-line-sub">
              {t('device.count.entries', { count: one.entries })} · {sizeLabel(one.bytes, t.locale)} · {t('device.world.checked', { when: fmtDate(one.checkedAt, { dateStyle: 'short', timeStyle: 'short' }) })}
            </span>
          </span>
          {droppable && (
            <span className="wk-line-end">
              <button type="button" className="wk-btn wk-btn-line" onClick={() => void drop(one)}>{t('device.storage.remove')}</button>
            </span>
          )}
        </div>
      ))}
    </section>
  );
}
