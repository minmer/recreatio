/**
 * 2026-12-08 — EINE GALERIE HINTER EINEM LINK (`#/plik/<geheimnis>`, ohne Konto): mehrere Dateien,
 * die zusammen geschickt wurden (`shareAlbum` in `share.ts`, das Format in `shareSeal.ts`).
 *
 * <pre>
 *   oben      der Name, „7 plików · 48 MB · ważne do …", „Pobierz wszystko (ZIP)"
 *   Gitter    Fotos (von selbst geholt, eins nach dem anderen) und Filme (erst auf Wunsch) —
 *             ein Tipp öffnet die Ansicht, in der man durch alle wischt (`MediaViewer`)
 *   Liste     die übrigen Dateien, je mit „Pobierz"
 * </pre>
 *
 * Jede Datei ist ein eigener Link: geholt und geöffnet wird hier, wie bei einer einzelnen Datei
 * (in Stücken, `loadShare`). Ist eine schon zurückgezogen oder abgelaufen, steht das an ihr — die
 * anderen bleiben.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { MediaViewer } from '../chat/MediaViewer';
import type { ShelfEntry } from '../chat/sharedMedia';
import { fmtDate, useT } from '../core/i18n';
import { saveBlob } from '../core/platform';
import { toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { loadShare, ShareBroken, ShareGone, shareInfo } from './share';
import { secretOf, shareKeys, shownAs, sizeText, type Album } from './shareSeal';
import { zipStore } from './zipStore';
import './phone.css';

type ItemState =
  | { readonly step: 'loading'; readonly percent: number }
  | { readonly step: 'ready'; readonly blob: Blob; readonly url: string }
  | { readonly step: 'failed'; readonly message: string };

const until = (at: string) => fmtDate(new Date(at), { day: 'numeric', month: 'long', year: 'numeric' });

export function SharedAlbum({ album, expiresAt }: { album: Album; expiresAt: string }) {
  const t = useT();
  const [states, setStates] = useState<ReadonlyMap<number, ItemState>>(new Map());
  const [viewing, setViewing] = useState<number | null>(null);
  const [zipping, setZipping] = useState<string | null>(null);
  const loads = useRef(new Map<number, Promise<Blob | null>>());
  const urls = useRef<string[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const made = urls.current;
    return () => { alive.current = false; for (const url of made) URL.revokeObjectURL(url); };
  }, []);

  const put = (i: number, state: ItemState) => { if (alive.current) setStates((was) => new Map(was).set(i, state)); };

  /** Eine Datei holen und öffnen — einmal; danach dieselbe. */
  const load = useCallback((i: number): Promise<Blob | null> => {
    const had = loads.current.get(i);
    if (had !== undefined) return had;
    const item = album.items[i];
    const job = (async () => {
      put(i, { step: 'loading', percent: 0 });
      try {
        const secret = secretOf(item.secret);
        if (secret === null) throw new ShareBroken();
        const { id } = await shareKeys(secret);
        const { size } = await shareInfo(id);
        let shown = -1;
        const opened = await loadShare(secret, size, (done) => {
          const percent = size > 0 ? Math.min(100, Math.floor((100 * done) / size)) : 0;
          if (percent !== shown) { shown = percent; put(i, { step: 'loading', percent }); }
        });
        const url = URL.createObjectURL(shownAs(opened.head.type) === null ? new Blob([opened.blob], { type: 'application/octet-stream' }) : opened.blob);
        urls.current.push(url);
        put(i, { step: 'ready', blob: opened.blob, url });
        return opened.blob;
      } catch (e) {
        put(i, { step: 'failed', message: e instanceof ShareGone ? e.message : e instanceof ShareBroken ? t('phoneShare.file.broken') : t('phoneShare.file.downloadFailed') });
        loads.current.delete(i);
        return null;
      }
    })();
    loads.current.set(i, job);
    return job;
  }, [album, t]);

  const media = useMemo(() => album.items.map((item, i) => ({ item, i, kind: shownAs(item.type) }))
    .filter((one): one is { item: typeof one.item; i: number; kind: 'image' | 'video' } => one.kind === 'image' || one.kind === 'video'), [album]);
  const rest = useMemo(() => album.items.map((item, i) => ({ item, i })).filter(({ item }) => {
    const kind = shownAs(item.type);
    return kind !== 'image' && kind !== 'video';
  }), [album]);

  /* Die Fotos von selbst, eins nach dem anderen — Filme und Dateien erst auf Wunsch. */
  useEffect(() => {
    let go = true;
    void (async () => {
      for (const one of media) {
        if (!go) break;
        if (one.kind === 'image') await load(one.i);
      }
    })();
    return () => { go = false; };
  }, [media, load]);

  const save = async (i: number) => {
    const blob = await load(i);
    if (blob === null) return;
    await saveBlob(blob, album.items[i].name).catch(() => toast(t('phoneShare.album.saveFailed')));
  };

  /* ALLES IN EINEM: der Reihe nach holen, dann ein ZIP (ohne Packen — Fotos und Filme sind es schon). */
  const saveAll = async () => {
    if (zipping !== null) return;
    const got: { name: string; blob: Blob }[] = [];
    try {
      for (const [n, item] of album.items.entries()) {
        setZipping(t('phoneShare.album.fetching', { n: n + 1, total: album.items.length }));
        const blob = await load(n);
        if (blob !== null) got.push({ name: item.name, blob });
      }
      if (got.length === 0) { toast(t('phoneShare.album.nothing')); return; }
      setZipping(t('phoneShare.album.packing'));
      const zip = await zipStore(got);
      await saveBlob(zip, `${(album.title || t('phoneShare.album.untitled')).replace(/[\\/:*?"<>|]/g, '_')}.zip`);
      if (got.length < album.items.length) toast(t('phoneShare.album.someMissing', { count: album.items.length - got.length }));
    } catch {
      toast(t('phoneShare.album.saveFailed'));
    } finally {
      if (alive.current) setZipping(null);
    }
  };

  const at = Date.parse(album.createdAt);
  const entries: ShelfEntry[] = media.map(({ item, i, kind }) => ({
    key: String(i), kind, name: item.name, type: item.type, size: item.size, auto: kind === 'image',
    open: () => load(i), save: () => save(i),
    messageKey: '', at: Number.isNaN(at) ? Date.now() : at, who: item.name
  }));
  const total = album.items.reduce((n, item) => n + item.size, 0);

  return (
    <div className="ph-shared ph-album">
      <h1 className="ph-shared-name">{album.title || t('phoneShare.album.untitled')}</h1>
      <p className="ph-shared-meta">
        {t('phoneShare.album.meta', { count: album.items.length, size: sizeText(total) })}
        {expiresAt !== '' ? ` · ${t('phoneShare.file.validUntil', { date: until(expiresAt) })}` : ''}
      </p>
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={zipping !== null} onClick={() => void saveAll()}>
          <Icon name="download" />{zipping ?? t('phoneShare.album.downloadAll')}
        </button>
      </div>

      {media.length > 0 && (
        <div className="ph-album-grid">
          {media.map(({ item, i, kind }, n) => {
            const state = states.get(i);
            const label = t(kind === 'video' ? 'phoneShare.album.openVideo' : 'phoneShare.album.openPhoto', { name: item.name });
            return (
              <button key={i} type="button" className="ph-album-tile" aria-label={label} title={label} onClick={() => setViewing(n)}>
                {kind === 'image' && state?.step === 'ready' ? <img src={state.url} alt="" />
                  : <Icon name={state?.step === 'failed' ? 'alert' : kind === 'video' ? 'play' : 'image'} />}
                {state?.step === 'loading' && <small>{state.percent}%</small>}
                {kind === 'video' && state?.step !== 'loading' && <small>{sizeText(item.size)}</small>}
                {state?.step === 'failed' && <small className="ph-album-bad">{t('phoneShare.album.gone')}</small>}
              </button>
            );
          })}
        </div>
      )}

      {rest.length > 0 && (
        <ul className="ph-album-files">
          {rest.map(({ item, i }) => {
            const state = states.get(i);
            return (
              <li key={i} className="ph-album-file">
                <span className="ph-album-file-name"><Icon name="file" />{item.name}</span>
                <small>
                  {sizeText(item.size)}
                  {state?.step === 'loading' ? ` · ${t('phoneShare.album.loading', { percent: state.percent })}` : ''}
                  {state?.step === 'failed' ? ` · ${state.message}` : ''}
                </small>
                <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={state?.step === 'loading'} onClick={() => void save(i)}>
                  <Icon name="download" />{t('common.download')}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {viewing !== null && <MediaViewer items={entries} start={viewing} onClose={() => setViewing(null)} />}

      <p className="ph-shared-note">{t('phoneShare.file.note')}</p>
    </div>
  );
}

export default SharedAlbum;
