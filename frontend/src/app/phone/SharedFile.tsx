/**
 * EIN PLIK PRZEZ LINK — `#/plik/<geheimnis>` (0117), ohne Konto: wer den Link aus
 * der SMS oder aus einer E-Mail (Thunderbird, 0125) hat, sieht das Zdjęcie in voller
 * Grösse (oder den Film, das PDF) und kann es herunterladen.
 *
 * 2026-10-24 — VON SELBST, UND MIT WORTEN: die Seite holt und öffnet die Datei gleich,
 * gleich wie gross (früher wartete sie über 10 MB auf einen Tipp), und sagt dabei, was
 * geschieht — erst „Pobieranie" mit Balken und MB, dann „Odszyfrowywanie" — und bittet
 * um Geduld. Vorher stand dort nur ein schimmernder Platzhalter ohne sichtbaren Text.
 *
 * Geöffnet wird hier — der Schlüssel steht nur im Link, der Dienst kennt ihn nicht.
 *
 * 2026-12-08 — IST ES EINE GALERIE (`ALBUM_TYPE`, mehrere Dateien hinter einem Link), zeigt
 * `SharedAlbum.tsx` sie: ein Gitter, „Pobierz wszystko", die Ansicht zum Durchwischen.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { Icon } from '../ui/icons';
import { later } from '../ui/later';
import { loadShare, ShareBroken, ShareGone, shareInfo } from './share';
import { ALBUM_TYPE, readAlbum, secretOf, shareKeys, shownAs, sizeText, type Album, type ShareHead } from './shareSeal';
import './phone.css';

/* Die Galerie erst, wenn der Link eine ist — sie zieht die Bildansicht des Chats nach sich. */
const SharedAlbum = later(() => import('./SharedAlbum').then((m) => m.SharedAlbum));

type State =
  | { readonly step: 'info' }
  | { readonly step: 'loading'; readonly size: number; readonly done: number; readonly expiresAt: string }
  | { readonly step: 'opening'; readonly size: number; readonly expiresAt: string }
  | { readonly step: 'ready'; readonly head: ShareHead; readonly url: string; readonly expiresAt: string }
  | { readonly step: 'album'; readonly album: Album; readonly expiresAt: string }
  | { readonly step: 'failed'; readonly message: string };

const until = (at: string) => fmtDate(new Date(at), { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Erst zeichnen lassen, dann rechnen: sonst stünde „Odszyfrowywanie" erst da, wenn es
 * vorbei ist. Spätestens nach 100 ms geht es trotzdem weiter — in einer Karte im
 * Hintergrund kommt kein Bild, und die Datei soll dort nicht liegen bleiben.
 */
const painted = () => new Promise<void>((resolve) => {
  let done = false;
  const go = () => { if (!done) { done = true; resolve(); } };
  requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 100);
});

export function SharedFile({ secret: text }: { secret: string }) {
  const t = useT();
  const secret = useMemo(() => secretOf(text), [text]);
  const [state, setState] = useState<State>({ step: 'info' });
  const made = useRef<string | null>(null);

  /* Die Adresse einer geöffneten Datei gilt, solange die Seite steht. */
  useEffect(() => () => { if (made.current !== null) URL.revokeObjectURL(made.current); }, []);

  /* Gleich beim Öffnen: fragen, ob es den Link noch gibt — dann holen, dann öffnen. */
  useEffect(() => {
    if (secret === null) {
      setState({ step: 'failed', message: t('phoneShare.file.incomplete') });
      return undefined;
    }
    let alive = true;
    void (async () => {
      let size = 0;
      let expiresAt = '';
      let opened: Awaited<ReturnType<typeof loadShare>>;
      try {
        const { id } = await shareKeys(secret);
        ({ size, expiresAt } = await shareInfo(id));
        if (!alive) return;
        setState({ step: 'loading', size, done: 0, expiresAt });
        /*
         * 2026-11-21 — in Stücken geholt (und eine Datei in Stücken auch so geöffnet):
         * ein Aussetzer kostet nur sein Stück. Je Prozent einmal neu zeichnen.
         */
        let percentShown = -1;
        opened = await loadShare(secret, size, (done) => {
          const percent = size > 0 ? Math.floor((100 * done) / size) : 0;
          if (!alive || percent === percentShown) return;
          percentShown = percent;
          setState(percent >= 100 ? { step: 'opening', size, expiresAt } : { step: 'loading', size, done, expiresAt });
        });
      } catch (e) {
        if (alive) {
          setState({
            step: 'failed',
            message: e instanceof ShareGone ? e.message : e instanceof ShareBroken ? t('phoneShare.file.broken') : t('phoneShare.file.downloadFailed')
          });
        }
        return;
      }
      if (!alive) return;
      setState({ step: 'opening', size, expiresAt });
      await painted();
      if (!alive) return;
      if (opened.head.type === ALBUM_TYPE) {
        const album = readAlbum(new Uint8Array(await opened.blob.arrayBuffer()));
        if (alive) setState(album === null ? { step: 'failed', message: t('phoneShare.file.broken') } : { step: 'album', album, expiresAt });
        return;
      }
      const shown = shownAs(opened.head.type);
      const url = URL.createObjectURL(shown === null ? new Blob([opened.blob], { type: 'application/octet-stream' }) : opened.blob);
      if (made.current !== null) URL.revokeObjectURL(made.current);
      made.current = url;
      setState({ step: 'ready', head: opened.head, url, expiresAt });
    })();
    return () => { alive = false; };
  }, [secret]);

  const kind = state.step === 'ready' ? shownAs(state.head.type) : null;
  const busy = state.step === 'info' || state.step === 'loading' || state.step === 'opening';
  if (state.step === 'album') return <SharedAlbum album={state.album} expiresAt={state.expiresAt} />;

  return (
    <div className="ph-shared">
      {busy && (
        <section className="ph-shared-busy" aria-live="polite" aria-busy="true">
          <h1 className="ph-shared-name">
            {state.step === 'info' ? t('phoneShare.file.opening') : state.step === 'loading' ? t('phoneShare.file.downloading') : t('phoneShare.file.decrypting')}
          </h1>
          {state.step === 'loading' && state.size > 0 ? (
            <>
              <progress className="wk-progress ph-shared-bar" value={Math.min(state.done, state.size)} max={state.size} aria-label={t('phoneShare.file.downloadBar')} />
              <p className="ph-shared-meta">
                {t('phoneShare.file.progress', { percent: Math.min(100, Math.floor((100 * state.done) / state.size)), done: sizeText(state.done), size: sizeText(state.size) })}
                {state.expiresAt !== '' ? ` · ${t('phoneShare.file.validUntil', { date: until(state.expiresAt) })}` : ''}
              </p>
            </>
          ) : (
            <>
              <div className="ph-shared-wait" role="progressbar" aria-label={state.step === 'opening' ? t('phoneShare.file.decryptingBar') : t('phoneShare.file.openingBar')}>
                <span />
              </div>
              {state.step === 'opening' && <p className="ph-shared-meta">{t('phoneShare.file.lastStep', { size: sizeText(state.size) })}</p>}
            </>
          )}
          <p className="ph-shared-patience">
            <Icon name="lock" />
            {t('phoneShare.file.patience')}
          </p>
        </section>
      )}

      {state.step === 'ready' && (
        <>
          <h1 className="ph-shared-name">{state.head.name}</h1>
          <p className="ph-shared-meta">{sizeText(state.head.size)} · {t('phoneShare.file.decrypted')}{state.expiresAt !== '' ? ` · ${t('phoneShare.file.validUntil', { date: until(state.expiresAt) })}` : ''}</p>
          {kind === 'image' && <img className="ph-shared-media" src={state.url} alt={state.head.name} />}
          {kind === 'video' && <video className="ph-shared-media" src={state.url} controls playsInline preload="metadata" />}
          {kind === 'audio' && <audio src={state.url} controls preload="metadata" />}
          <div className="wk-actions">
            <a className="wk-btn" href={state.url} download={state.head.name}><Icon name="download" />{t('common.download')}</a>
            {kind === 'pdf' && <a className="wk-btn wk-btn-quiet" href={state.url} target="_blank" rel="noopener noreferrer"><Icon name="external" />{t('common.open')}</a>}
          </div>
        </>
      )}

      {state.step === 'failed' && <p className="wk-error">{state.message}</p>}

      <p className="ph-shared-note">
        {t('phoneShare.file.note')}
      </p>
    </div>
  );
}

export default SharedFile;
