/**
 * 2026-12-20 — „KEEP ON THIS DEVICE" in the head of a world (the Nauka of a base): one button that says where the world stands, and a
 * window with what is kept, how large it is, when it was last checked — and the way to remove it. The work itself is
 * `worldOffline.ts`; it goes on when the window is closed, and the button shows how far it is.
 */

import { useCallback, useEffect, useState } from 'react';

import { native } from '../core/platform';
import { fmtDate, useT, type T } from '../core/i18n';
import { useOffline } from '../core/reach';
import { keepsKey, type Who } from '../core/session';
import type { Me } from '../core/me';
import type { OpenLibrary } from '../library/library';
import { viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { LoadPanel } from '../ui/LoadPanel';
import { Modal } from '../ui/Modal';
import { sizeLabel } from './media/mediaStore';
import { dropWorld, forgetWork, keepWorld, keptWorld, useWorldWork, WORLD_PARTS, worldSize, type KeptWorld, type WorldWork } from './worldOffline';

/** The note of this world — read again when a work on it ends. */
function useKeptWorld(who: Who, libraryId: string, work: WorldWork | null): readonly [KeptWorld | null | undefined, () => void] {
  const [note, setNote] = useState<KeptWorld | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const busy = work !== null && work.failed === null;
  useEffect(() => {
    if (busy) return undefined;
    let alive = true;
    void keptWorld(who.accountId, libraryId).then((found) => { if (alive) setNote(found); }, () => { if (alive) setNote(null); });
    return () => { alive = false; };
  }, [who.accountId, libraryId, busy, tick]);
  return [note, useCallback(() => setTick((n) => n + 1), [])];
}

/** How far all of it is, 0..1 (`null`: nothing counted yet). */
function share(work: WorldWork): number | null {
  const { files, films } = work.parts;
  const total = (files.total ?? 0) + (films.total ?? 0);
  return total === 0 ? null : (files.done + films.done) / total;
}

export function WorldOnDevice({ who, me, base }: { who: Who; me: Me; base: OpenLibrary }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const work = useWorldWork(base.libraryId);
  const [note, again] = useKeptWorld(who, base.libraryId, work);
  if (note === undefined) return null;
  const busy = work !== null && work.failed === null;
  const part = busy ? share(work) : null;
  /* A check in the background says nothing: only the first time is worth a number on the button. */
  const loud = busy && note === null;
  return (
    <>
      <button type="button" className="wk-btn wk-btn-line" onClick={() => setOpen(true)} data-world-device={loud ? 'busy' : note === null ? 'off' : 'on'}>
        <Icon name={note === null ? 'download' : 'check'} />
        {loud ? (part === null ? t('device.world.button.busy') : t('device.world.button.part', { n: Math.round(part * 100) })) : note === null ? t('device.world.button.off') : t('device.world.button.on')}
      </button>
      {open && (
        <Modal title={t('device.world.title')} onClose={() => { forgetWork(base.libraryId); setOpen(false); }}>
          <WorldOnDevicePanel who={who} me={me} base={base} note={note} work={work} again={again} />
        </Modal>
      )}
    </>
  );
}

interface Size { readonly files: number; readonly bytes: number | null; readonly films: number; readonly filmBytes: number | null }

function WorldOnDevicePanel({ who, me, base, note, work, again }: { who: Who; me: Me; base: OpenLibrary; note: KeptWorld | null; work: WorldWork | null; again: () => void }) {
  const t = useT();
  const offline = useOffline();
  const [size, setSize] = useState<Size | null>(null);
  const [films, setFilms] = useState(note?.films ?? false);
  const [dropping, setDropping] = useState(false);
  const may = keepsKey(who);
  useEffect(() => {
    if (!may) return undefined;
    let alive = true;
    void worldSize(me, base).then((found) => { if (alive) setSize(found); }, () => undefined);
    return () => { alive = false; };
  }, [me, base, may]);

  if (!may) {
    return (
      <div data-world-device-strict="">
        <p>{t('device.world.strict')}</p>
        <p><a className="wk-link" href={viewPath('account', 'bezpieczenstwo')}>{t('device.world.toSecurity')}</a></p>
      </div>
    );
  }
  const start = () => { forgetWork(base.libraryId); void keepWorld(who, me, base, { films }).catch(() => undefined); };
  const drop = async () => {
    if (!await ask({ title: t('device.world.dropTitle'), body: t('device.world.dropText'), confirm: t('device.world.drop'), danger: true })) return;
    setDropping(true);
    await dropWorld(who, me, base).catch(() => undefined);
    setDropping(false);
    again();
  };
  const busy = work !== null && work.failed === null;
  return (
    <div data-world-device-panel={busy ? 'busy' : note === null ? 'off' : 'on'}>
      <p>{t('device.world.what')}</p>
      <p>{native ? t('device.world.inApp') : t('device.world.inBrowser')}</p>

      {work !== null && (
        <LoadPanel id={`world-device:${base.libraryId}`} title={t('device.world.fetching')} offline={offline}
          phases={WORLD_PARTS.filter((id) => work.parts[id].status !== 'skip').map((id) => {
            const p = work.parts[id];
            return {
              id, status: p.status, title: t(`device.world.part.${id}`), lineKey: `${id}.${p.status}`,
              line: p.status === 'failed' ? work.failed ?? '' : lineOf(t, id, p.status, p.done, p.total),
              fraction: p.total === null || p.total === 0 ? null : p.done / p.total,
              ...(p.status === 'failed' ? { retry: start } : {})
            };
          })} />
      )}
      {work !== null && work.failed !== null && <p className="wk-error" role="alert">{work.failed}</p>}

      {note !== null && !busy && (
        <p className="wk-note" data-world-device-note={note.files}>
          {t('device.world.here', { entries: t('device.count.entries', { count: note.entries }), files: t('device.count.files', { count: note.files }), size: sizeLabel(note.bytes, t.locale) })}{' '}
          {t('device.world.checked', { when: fmtDate(note.checkedAt, { dateStyle: 'short', timeStyle: 'short' }) })}
          {note.missing > 0 && <> {t('device.world.missing', { count: note.missing })}</>}
        </p>
      )}
      {note === null && !busy && size !== null && (
        <p className="wk-note" data-world-device-size={size.files}>
          {size.files === 0 ? t('device.world.noFiles') : size.bytes === null ? t('device.count.files', { count: size.files }) : t('device.world.size', { files: t('device.count.files', { count: size.files }), size: sizeLabel(size.bytes, t.locale) })}
        </p>
      )}
      {(size?.films ?? 0) > 0 && (
        <label className="wk-check">
          <input type="checkbox" checked={films} disabled={busy} onChange={(e) => setFilms(e.target.checked)} data-world-device-films="" />
          <span>{size?.filmBytes == null ? t('device.world.films', { count: size!.films }) : t('device.world.filmsSize', { count: size!.films, size: sizeLabel(size!.filmBytes, t.locale) })}</span>
        </label>
      )}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy || dropping || offline} onClick={start} data-world-device-keep="">
          {busy ? t('device.world.fetching') : note === null ? t('device.world.keep') : t('device.world.check')}
        </button>
        {note !== null && <button type="button" className="wk-btn wk-btn-line" disabled={busy || dropping} onClick={() => void drop()} data-world-device-drop="">{t('device.world.drop')}</button>}
      </div>
      {offline && <p className="wk-note" role="status">{t('device.world.noNetwork')}</p>}
    </div>
  );
}

function lineOf(t: T, id: string, status: string, done: number, total: number | null): string {
  if (status === 'wait') return t('device.world.waits');
  if (id === 'entries') return status === 'done' ? t('device.count.entries', { count: done }) : t('device.world.entriesNow');
  if (id === 'progress') return status === 'done' ? t('device.count.answers', { count: done }) : t('device.world.progressNow');
  return total === null || total === 0 ? t('device.world.noFiles') : t('device.world.filesNow', { done, total });
}
