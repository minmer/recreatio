/**
 * 2026-12-27 — THE THREE BUTTONS OF EVERY TEXT (documentation/LITURGY.md): „On the screen" (its own address, also for a second device of mine), „Second
 * device" (that address as a QR code) and „Together" (the link for others). One place for a text, an hour and a songbook.
 */
import { useEffect, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { call } from '../../../core/session';
import { viewPath } from '../../../routes';
import { askText } from '../../../ui/dialogs';
import { Modal } from '../../../ui/Modal';
import { QrCode } from '../../../ui/QrCode';
import { hostOf } from '../../../cogita/sessionCore';
import { loadSessions, openTitle, sessionKeyOf, type SessionRow } from '../../../cogita/live';
import { DEFAULT_JOIN_MINUTES } from '../../../cogita/sessionLink';
import { LifetimeSelect } from '../../../cogita/SessionLinkPanel';
import { storeOf, type LibraryStore } from '../../libraryStore';
import { KIND, LIVE_DEVICES, type OfType } from '../schema';
import { rightsOf, type From, type ShowSource } from './source';
import { endTogether, leading, startTogether, TOGETHER } from './together';

/** The edition an own or neighbouring collection holds, and its entry at the service. */
export function editionIn(store: LibraryStore | undefined, edition: string): { entryId: string; edition: OfType<'text_edition'> } | null {
  const row = store?.all().find((e) => e.kind === KIND.text_edition && e.data.id === edition);
  return row === undefined ? null : { entryId: row.id, edition: row.data as unknown as OfType<'text_edition'> };
}
export const grantLive = (libraryId: string, entryId: string, devices: number | null): Promise<unknown> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/entry/${encodeURIComponent(entryId)}/live`, { method: 'PUT', body: JSON.stringify({ devices }) });

export interface ShowActionsProps {
  readonly me: Me;
  /** The collection it is started from: the session belongs to its area, if I write there. */
  readonly store: LibraryStore;
  readonly writes: boolean;
  /** The address of the screen view. */
  readonly href: string;
  readonly source: () => ShowSource | null;
  /** The collection an edition lies in (a songbook takes from several). */
  readonly storeFor?: (libraryId: string) => LibraryStore | undefined;
}
export function ShowActions(props: ShowActionsProps) {
  const t = useT();
  const [open, setOpen] = useState<'device' | 'together' | null>(null);
  const address = `${window.location.origin}${window.location.pathname}${props.href.startsWith('#') ? '' : '#'}${props.href}`;
  return (
    <div className="lit-show-actions" data-show-actions="">
      <a className="wk-btn" href={props.href} data-act="screen">{t('liturgy.show.open')}</a>
      <button type="button" className="wk-btn wk-btn-quiet" data-act="together" onClick={() => setOpen('together')}>{t('liturgy.together.name')}</button>
      <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setOpen('device')}>{t('liturgy.show.device')}</button>
      {open === 'device' && <Modal title={t('liturgy.show.device')} onClose={() => setOpen(null)}><p>{t('liturgy.show.deviceNote')}</p><QrCode value={address} size={220} /></Modal>}
      {open === 'together' && <Modal title={t('liturgy.together.name')} onClose={() => setOpen(null)}><Start {...props} /></Modal>}
    </div>
  );
}

function Start({ me, store, writes, source, storeFor }: ShowActionsProps) {
  const t = useT();
  const [made] = useState(source);
  const [minutes, setMinutes] = useState(DEFAULT_JOIN_MINUTES), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const here = leading();
  const homeOf = (f: From) => (f.libraryId === store.libraryId ? store : storeFor?.(f.libraryId));
  if (made === null) return <p className="wk-note">{t('liturgy.together.nothing')}</p>;
  const rights = rightsOf(made.from, (f) => editionIn(homeOf(f), f.edition!)?.edition);
  const start = async () => {
    setBusy(true); setFailed(null);
    try {
      const texts = new Set<string>(), given = new Map<string, Set<string>>();
      for (const f of made.from) {
        if (f.edition === undefined) { if (f.entry !== undefined) texts.add(f.entry); continue; }
        const found = editionIn(homeOf(f), f.edition)!;
        texts.add(found.entryId);
        /* The edition says so, the service not yet (it came with an import into a new collection): who writes there says it now. */
        if (!given.has(f.libraryId)) given.set(f.libraryId, new Set((await call<{ live: readonly { entryId: string }[] }>(`/workspace/library/${encodeURIComponent(f.libraryId)}/live`)).live.map((x) => x.entryId.toLowerCase())));
        if (!given.get(f.libraryId)!.has(found.entryId.toLowerCase())) await grantLive(f.libraryId, found.entryId, found.edition.live_devices ?? LIVE_DEVICES).catch(() => undefined);
      }
      let areaId = store.areaId, epoch: number, key: Uint8Array;
      if (writes) ({ epoch, key } = await store.writeKeyNow());
      else {
        /* A collection I only read: the session belongs to my own area. */
        const [{ personalArea }, { myEpochKeys }] = await Promise.all([import('../../../cogita/holders'), import('../../../areas/area')]);
        const own = await personalArea();
        const keys = own === null ? new Map<number, Uint8Array>() : await myEpochKeys(me.ring, own);
        if (own === null || keys.size === 0) throw new Error(t('liturgy.together.noArea'));
        areaId = own; epoch = Math.max(...keys.keys()); key = keys.get(epoch)!;
      }
      await startTogether({ doc: made.doc, texts: [...texts], areaId, areaKey: key, epoch, hostRoleId: hostOf(me).id, minutes, devices: rights.open ? rights.devices : LIVE_DEVICES, from: window.location.hash });
      window.location.hash = `#/${TOGETHER}`;
    } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); setBusy(false); }
  };
  return (
    <div className="lit-together-invite" data-together-start={rights.open ? 'open' : 'closed'}>
      <p>{t('liturgy.together.intro')}</p>
      {here !== null && <p className="wk-note"><a href={`#/${TOGETHER}`}>{t('liturgy.together.runs', { title: here.title })}</a></p>}
      {rights.open ? <>
        <LifetimeSelect value={minutes} onChange={setMinutes} label={t('liturgy.together.howLong')} data="together" />
        <p className="lit-meta">{t('liturgy.together.most', { count: rights.devices })}</p>
        <button type="button" className="wk-btn" disabled={busy || here !== null} data-together-go="" onClick={() => void start()}>{t('liturgy.together.start')}</button>
      </> : <div className="wk-note">
        <p>{t('liturgy.together.closed')}</p>
        <ul>{rights.closed.map((c) => <li key={`${c.libraryId}/${c.edition}`}><a href={viewPath('library', c.libraryId, 'resource', c.edition)}>{c.title}</a></li>)}</ul>
        <p>{t('liturgy.together.closedNote')}</p>
      </div>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <Running store={store} />
    </div>
  );
}

/** What still runs in this area — also where the tab that led it is gone: it can be ended here. */
function Running({ store }: { store: LibraryStore }) {
  const t = useT();
  const [rows, setRows] = useState<readonly { row: SessionRow; title: string }[]>([]), [failed, setFailed] = useState<string | null>(null);
  const load = async () => {
    const { sessions } = await loadSessions(store.areaId, undefined, true);
    const mine = sessions.filter((s) => s.host && s.state !== 'closed' && s.sessionId !== leading()?.sessionId);
    const keys = await store.keysOf(mine.map((s) => s.epoch));
    setRows(await Promise.all(mine.map(async (row) => { const key = keys.get(row.epoch); return { row, title: (key === undefined ? null : await openTitle(await sessionKeyOf(key, row.sessionId, row.epoch), row)) ?? t('liturgy.together.name') }; })));
  };
  useEffect(() => { void load().catch(() => undefined); }, [store]);
  if (rows.length === 0) return null;
  const end = async (id: string) => { if (!(await askText(t('liturgy.together.endAsk')))) return; try { await endTogether(id); await load(); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } };
  return <div data-together-running=""><h3>{t('liturgy.together.stillRunning')}</h3><ul>{rows.map(({ row, title }) => <li key={row.sessionId}>{title} <button type="button" className="wk-link-btn" onClick={() => void end(row.sessionId)}>{t('liturgy.together.end')}</button></li>)}</ul>{failed !== null && <p className="wk-error" role="alert">{failed}</p>}</div>;
}
/** The collections of a songbook, opened with the account's keys. */
export const storeForMe = (me: Me, areaOf: (libraryId: string) => string | undefined) => (libraryId: string): LibraryStore | undefined => { const areaId = areaOf(libraryId); return areaId === undefined ? undefined : storeOf(me.ring, { libraryId, areaId }); };
