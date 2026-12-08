/**
 * PLIKI PRZEZ LINK — die eigenen (0117): was als Link hinausging, an wen, bis wann,
 * wie oft geöffnet. Den Link noch einmal kopieren, selbst öffnen, oder zurückziehen
 * (dann gilt er sofort nicht mehr, auch bei denen, die ihn schon haben).
 *
 * 0125 — auch was Thunderbird als Link verschickte (mit dem Namen seines Połączenie),
 * und darunter die Połączenia selbst (`ShareConnections.tsx`).
 *
 * 2026-10-27 — HIER SELBST EINEN LINK MACHEN, ohne SMS: Dateien wählen, auf die Seite
 * ziehen oder einfügen (Strg+V); jede geht versiegelt hinauf und bekommt ihren Link
 * (`shareQueue.ts` — weiter, auch wenn man die Seite verlässt). Die neuen stehen oben,
 * mit dem Link zum Ansehen, „Kopiuj" und — mehrere — „Kopiuj nowe linki".
 *
 * 2026-12-08 — MEHRERE ALS EIN LINK: was zusammen gewählt (gezogen, eingefügt) wird, geht —
 * wenn „Jako jeden link" an ist — als EINE Galerie hinaus (`addAlbum`). In der Liste steht die
 * Galerie mit ihren Dateien darunter; „Usuń" zieht sie samt den Dateien zurück.
 *
 * <code>
 *   #/workspace/sms/pliki   auf dem Telefon und im Browser
 * </code>
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { cls, coarsePointer } from '../chat/ChatKit';
import { useCrumbs } from '../shell/crumbTrail';
import { viewPath } from '../routes';
import { useRemembered } from '../core/prefs';
import { useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { ask, toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';
import { DropVeil, usePageDrop } from './fileDrop';
import { phoneHere } from './here';
import { phoneShown } from './numbers';
import { openPhone, type PhoneCtx } from './phoneContext';
import { daysLabel, loadShares, shareDay as day, shareDays, unshare, unshareAlbum, type ShareEntry } from './share';
import { ShareConnections } from './ShareConnections';
import { addAlbum, addFiles, copyText, dropSending, linesOf, retrySending, useShareQueue, watchShares, type Made, type Sending } from './shareQueue';
import { ALBUM_TYPE, SHARE_DAYS, SHARE_BIG_MAX, shareLink, sizeText } from './shareSeal';
import './phone.css';

/** Wie lange ein neuer Link gilt — dieselbe Wahl wie beim Anhang einer SMS. */
const DAYS_PREF = 'sms.linkDays';
/** Mehrere zusammen als EIN Link (eine Galerie) — dieselbe Wahl wie beim Anhang einer SMS. */
const ALBUM_PREF = 'sms.linkAlbum';

/** Wie eine Galerie in der Liste heisst: ohne das „.json" ihrer Datei. */
const albumName = (name: string): string => name.replace(/\.json$/i, '');

export function SharesView({ who }: { who: Who }) {
  const t = useT();
  const [ctx, setCtx] = useState<PhoneCtx | null>(null);
  const [list, setList] = useState<readonly ShareEntry[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [daysText, setDaysText] = useRemembered(DAYS_PREF, '30');
  const days = shareDays(daysText);
  const [albumText, setAlbumText] = useRemembered(ALBUM_PREF, 'one');
  const asAlbum = albumText !== 'each';
  const { queue, made } = useShareQueue();
  useCrumbs([{ label: t('phoneShare.view.title'), href: null }]);
  useEffect(() => watchShares(), []);

  const load = useCallback(async () => {
    try {
      const opened = await openPhone(who);
      setCtx(opened);
      setList(await loadShares(opened));
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('phoneShare.view.loadFailed'));
    }
  }, [who, t]);
  useEffect(() => { void load(); }, [load]);
  /* Ein neuer Link ist fertig: die Liste neu — er steht dann oben. */
  const madeCount = made.length;
  useEffect(() => { if (madeCount > 0) void load(); }, [madeCount, load]);

  const take = useCallback((files: readonly File[]) => {
    if (ctx === null) return;
    if (asAlbum && files.length > 1) addAlbum(ctx, files, days); else addFiles(ctx, files, days);
  }, [ctx, days, asAlbum]);
  const dropping = usePageDrop(ctx === null ? null : take);

  /* Strg+V auf der Seite: ein Bildschirmfoto, eine im Explorer kopierte Datei. Text in einem Feld bleibt Text. */
  useEffect(() => {
    if (ctx === null) return undefined;
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length === 0) return;
      const target = e.target as HTMLElement | null;
      const typing = target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (typing && (e.clipboardData?.getData('text') ?? '') !== '') return;
      e.preventDefault();
      take(files);
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [ctx, take]);

  const remove = async (entry: ShareEntry, members: readonly ShareEntry[] = []) => {
    if (ctx === null) return;
    const album = entry.label?.type === ALBUM_TYPE;
    const yes = await ask({
      title: entry.label === null ? t('phoneShare.view.removeAskThis') : t('phoneShare.view.removeAsk', { name: album ? albumName(entry.label.name) : entry.label.name }),
      body: album ? t('phoneShare.album.removeBody', { count: members.length }) : t('phoneShare.view.removeBody'),
      confirm: t('common.delete'), danger: true
    });
    if (!yes) return;
    try {
      if (album) await unshareAlbum(ctx, entry.id, members.map((m) => m.id)); else await unshare(ctx, entry.id);
      toast(t('phoneShare.view.removed'));
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('phoneShare.view.removeFailed'));
    }
    await load();
  };

  /* Die neuen aus diesem Fenster, die noch gelten — in der Reihenfolge der Liste. */
  const fresh = useMemo(() => new Map(made.map((m) => [m.id, m])), [made]);
  const freshShown = useMemo(() => (list ?? []).map((s) => fresh.get(s.id)).filter((m): m is Made => m !== undefined), [list, fresh]);

  /* 2026-12-08 — die Dateien einer Galerie stehen unter ihr, nicht für sich. */
  const albums = useMemo(() => new Set((list ?? []).filter((s) => s.label?.type === ALBUM_TYPE).map((s) => s.id)), [list]);
  const membersOf = (id: string) => (list ?? []).filter((s) => s.label?.in === id);
  const rows = (list ?? []).filter((s) => s.label?.in === undefined || !albums.has(s.label.in));
  const total = (list ?? []).reduce((n, s) => n + s.size, 0);
  return (
    <>
      <PageHeader title={t('phoneShare.view.title')} meta={list === null || list.length === 0 ? undefined : t('phoneShare.view.meta', { count: rows.length, size: sizeText(total) })} />
      <p className="ph-shares-intro">
        {t('phoneShare.view.intro')}
      </p>
      {failed !== null && <p className="wk-error">{failed}</p>}
      {ctx !== null && <ShareAdd days={days} onDays={(d) => setDaysText(String(d))} album={asAlbum} onAlbum={(on) => setAlbumText(on ? 'one' : 'each')} queue={queue} onFiles={take} />}
      {dropping && <DropVeil text={t('phoneShare.view.drop', { days: daysLabel(days) })} />}

      {list === null && failed === null && <Loading label={t('phoneShare.view.loading')} />}
      {list !== null && list.length === 0 && (
        <p className="wk-empty">
          {t('phoneShare.view.empty')}
        </p>
      )}
      {freshShown.length > 1 && (
        <div className="wk-actions ph-shares-fresh">
          <button type="button" className="wk-btn wk-btn-line" onClick={() => copyText(linesOf(freshShown), t('phoneShare.queue.copiedLinks'))}>
            <Icon name="copy" />{t('phoneShare.view.copyNew', { count: freshShown.length })}
          </button>
        </div>
      )}
      {list !== null && list.length > 0 && (
        <ul className="ph-shares">
          {rows.map((s) => {
            const members = albums.has(s.id) ? membersOf(s.id) : [];
            return <ShareRow key={s.id} entry={s} members={members} fresh={fresh.has(s.id)} onRemove={() => void remove(s, members)} />;
          })}
        </ul>
      )}
      {ctx !== null && <ShareConnections ctx={ctx} onChanged={() => void load()} />}
    </>
  );
}

/** Ein Link der Liste — ein neuer zeigt ihn ganz (zum Ansehen und Markieren). */
function ShareRow({ entry: s, members, fresh, onRemove }: { entry: ShareEntry; members: readonly ShareEntry[]; fresh: boolean; onRemove: () => void }) {
  const t = useT();
  const link = s.label === null ? null : shareLink(s.label.secret);
  const album = s.label?.type === ALBUM_TYPE;
  const name = s.label === null ? t('phoneShare.view.file') : album ? albumName(s.label.name) : s.label.name;
  const size = album ? s.label?.bytes ?? members.reduce((n, m) => n + m.size, 0) : s.size;
  const sent = (s.label !== null && s.label.to.length > 0) || s.device !== null;
  const share = link !== null && typeof navigator.share === 'function'
    ? () => void navigator.share({ url: link, title: s.label === null ? t('phoneShare.view.file') : s.label.type === ALBUM_TYPE ? albumName(s.label.name) : s.label.name }).catch(() => undefined)
    : null;
  return (
    <li className={cls('ph-share', fresh && 'is-new')}>
      <span className="ph-share-name">
        <Icon name={album ? 'grid' : s.label?.type.startsWith('image/') === true ? 'image' : 'file'} />{name}
        {fresh && <span className="wk-tag wk-tag-new">{t('phoneShare.view.new')}</span>}
      </span>
      <small>
        {album ? `${t('phoneShare.album.count', { count: s.label?.files ?? members.length })} · ` : ''}{sizeText(size)} · {t(sent ? 'phoneShare.view.sentOn' : 'phoneShare.view.addedOn', { date: day(s.createdAt) })}
        {s.label !== null && s.label.to.length > 0 ? ` · ${t('phoneShare.view.to', { to: s.label.to.map(phoneShown).join(', ') })}` : ''}
        {s.device !== null ? ` · ${t('phoneShare.view.from', { device: s.device.name ?? 'Thunderbird' })}` : ''}
      </small>
      <small>{t('phoneShare.view.validUntil', { date: day(s.expiresAt) })} · {s.downloads === 0 ? t('phoneShare.view.notOpened') : t('phoneShare.view.opened', { count: s.downloads })}</small>
      {album && members.length > 0 && (
        <small className="ph-share-members">{members.map((m) => m.label?.name ?? t('phoneShare.view.file')).join(', ')}</small>
      )}
      {fresh && link !== null && (
        <input className="ph-share-link" readOnly value={link} aria-label={t('phoneShare.view.linkTo', { name })}
          onFocus={(e) => e.currentTarget.select()} />
      )}
      <span className="ph-share-tools">
        {link !== null && s.label !== null && (
          <>
            <button type="button" className="wk-link-btn" onClick={() => copyText(link)}><Icon name="copy" />{t('phoneShare.view.copyLink')}</button>
            {share !== null && <button type="button" className="wk-link-btn" onClick={share}><Icon name="share" />{t('phoneShare.view.shareTo')}</button>}
            {phoneHere() && (
              <a className="wk-link-btn" href={`${viewPath('sms', 'nowa')}?tekst=${encodeURIComponent(link)}`}><Icon name="send" />{t('phoneShare.view.sendSms')}</a>
            )}
            <a className="wk-link-btn" href={`#/plik/${s.label.secret}`}><Icon name="eye" />{t('common.open')}</a>
          </>
        )}
        <button type="button" className="wk-link-btn wk-danger-link" onClick={onRemove}><Icon name="trash" />{t('common.delete')}</button>
      </span>
    </li>
  );
}

/**
 * DATEIEN HINEIN: wählen (mehrere), hineinziehen oder einfügen — und wie lange der Link
 * gilt. Darunter, was gerade hinaufgeht: der Balken, „Przerwij"; was scheiterte, mit dem
 * Grund und „Spróbuj ponownie".
 */
function ShareAdd({ days, onDays, album, onAlbum, queue, onFiles }: {
  days: number;
  onDays: (days: number) => void;
  /** 2026-12-08 — mehrere zusammen als EIN Link (eine Galerie). */
  album: boolean;
  onAlbum: (on: boolean) => void;
  queue: readonly Sending[];
  onFiles: (files: readonly File[]) => void;
}) {
  const t = useT();
  const picker = useRef<HTMLInputElement | null>(null);
  const touch = coarsePointer();
  return (
    <section className="ph-share-add" aria-label={t('phoneShare.add.title')}>
      <div className="ph-share-add-row">
        <button type="button" className="wk-btn" onClick={() => picker.current?.click()}><Icon name="upload" />{t('phoneShare.add.pick')}</button>
        <label className="ph-share-days">
          <span>{t('phoneShare.add.valid')}</span>
          <select value={days} onChange={(e) => onDays(Number(e.target.value))}>
            {SHARE_DAYS.map((d) => <option key={d} value={d}>{daysLabel(d)}</option>)}
          </select>
        </label>
        <label className="ph-share-album">
          <input type="checkbox" checked={album} onChange={(e) => onAlbum(e.target.checked)} />
          <span>{t('phoneShare.album.together')}</span>
        </label>
      </div>
      <p className="ph-share-add-note">
        {touch ? t('phoneShare.add.noteTouch') : t('phoneShare.add.note')}
      </p>
      {queue.length > 0 && (
        <ul className="ph-sending" aria-label={t('phoneShare.add.sending')}>
          {queue.map((q) => <SendingRow key={q.key} item={q} />)}
        </ul>
      )}
      <input ref={picker} type="file" multiple className="ch-picker" tabIndex={-1} aria-label={t('phoneShare.add.pickLabel')}
        onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; onFiles(files); }} />
    </section>
  );
}

function SendingRow({ item: q }: { item: Sending }) {
  const t = useT();
  const percent = q.done === null ? null : Math.round(q.done * 100);
  const state = q.state === 'waiting' ? t('phoneShare.add.waiting')
    : q.state === 'failed' ? t('phoneShare.add.notSent')
    : percent === null ? t('phoneShare.add.encrypting') : t('phoneShare.add.uploading', { percent });
  return (
    <li className={cls('ph-share', 'ph-send', q.state === 'failed' && 'is-failed')}>
      <span className="ph-share-name"><Icon name={q.files !== undefined ? 'grid' : 'file'} />{q.name}</span>
      <small>{q.files !== undefined ? `${t('phoneShare.album.count', { count: q.files })} · ` : ''}{sizeText(q.size)} · {t('phoneShare.add.validFor', { days: daysLabel(q.days) })} · <span role="status">{state}</span></small>
      {q.state === 'sending' && (
        <progress className="ph-progress" value={q.done ?? undefined} max={1} aria-label={t('phoneShare.add.uploadingName', { name: q.name })} />
      )}
      {q.error !== null && <p className="wk-error">{q.error}</p>}
      <span className="ph-share-tools">
        {q.state === 'failed' && (q.files !== undefined || q.size <= SHARE_BIG_MAX) && (
          <button type="button" className="wk-link-btn" onClick={() => retrySending(q.key)}><Icon name="refresh" />{t('common.retry')}</button>
        )}
        <button type="button" className="wk-link-btn" onClick={() => dropSending(q.key)}>
          <Icon name="x" />{q.state === 'sending' ? t('phoneShare.add.stop') : q.state === 'failed' ? t('phoneShare.add.removeFromList') : t('phoneShare.add.dontSend')}
        </button>
      </span>
    </li>
  );
}
