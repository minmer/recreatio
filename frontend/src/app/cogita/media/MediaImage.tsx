/**
 * 2026-12-13 — EIN BILD ALS MEDIUM (documentation/cogita-stories/DESIGN.md §2.3, §5, Paket P1): ein versiegeltes Bild (png, jpeg, webp,
 * bereinigtes svg — `svgClean.ts` vor dem Versiegeln) aus einem Medium-Dokument, mit seinem "alt"; offline wie Ton (der Service Worker
 * liest aus dem Cache des Geräts, `mediaOffline.ts`).
 * <code>
 *   Laden     erst wenn es in die Nähe des Sichtbaren kommt (IntersectionObserver, sonst gleich), über `mediaSource` (Service Worker
 *             oder Blob); freigegeben, wenn das Bild geht oder ein anderes kommt
 *   Fehlt es  (kein Medium, keine Datei, nicht zu öffnen, kein Bild): der Text von "alt" an seiner Stelle (sonst „Bild fehlt")
 *   <img>     immer mit alt, loading="lazy", decoding="async" — ein SVG in einem <img> führt nie ein Skript aus
 * </code>
 * Die Baza (Schlüssel, Platz) kommt aus `CogitaContext` (`useMediaAccess`).
 */

import { forgetOnLeaving } from '../../core/leaving';
import { Suspense, lazy, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useT } from '../../core/i18n';
import type { MediaDoc } from '../layers/layers';
import { CogitaContext } from '../ui';
import { useMediaAccess } from './MediaPlayer';
import { mediaSource, mediaTypeOf } from './mediaStore';
import type { CogitaLibrary } from '../store';
import type { ShelfEntry } from '../../chat/sharedMedia';
import './media.css';

/* 2026-12-23 — die Bildansicht des Chats (ganzer Bildschirm, zoomen, ziehen, speichern); erst geladen, wenn jemand ein Bild öffnet. */
const MediaViewer = lazy(() => import('../../chat/MediaViewer').then((m) => ({ default: m.MediaViewer })));

export interface MediaImageProps {
  /** Das Medium (`story/storyCore.ts` `mediaDocOf`); `null`: fehlt — dann der Text von `alt` an seiner Stelle. */
  readonly media: MediaDoc | null;
  readonly alt: string;
  readonly className?: string;
  /** 2026-12-23 — ein Tipp öffnet das Bild über dem ganzen Bildschirm, zum Zoomen (Geschichten, Folien). */
  readonly zoom?: boolean;
}

/** Ist dieses Medium ein Bild, das sich zeigen lässt (eine Datei, Art image/…)? */
export const showableImage = (media: MediaDoc | null): media is MediaDoc & { file: NonNullable<MediaDoc['file']> } =>
  media !== null && media.file !== undefined && mediaTypeOf(media.mime.trim().toLowerCase()) === 'image';

/*
  2026-12-14 — EINMAL GEÖFFNET, SOFORT DA: geöffnete Bilder bleiben für die Sitzung offen (je Datei), und der Spieler öffnet die Bilder
  der nächsten Folien vorab (`preloadImage`) — so erscheint das Bild im selben Augenblick wie der Text der Folie, nicht danach.
*/
const opened = new Map<string, Promise<string>>();
const ready = new Map<string, string>();
const keyOf = (m: MediaDoc & { file: NonNullable<MediaDoc['file']> }) => `${m.file.library ?? ''}|${m.file.file}`;
function imageUrl(lib: CogitaLibrary, media: MediaDoc & { file: NonNullable<MediaDoc['file']> }): Promise<string> {
  const key = keyOf(media);
  let p = opened.get(key);
  if (p === undefined) {
    p = mediaSource(lib, media).then((s) => {
      ready.set(key, s.url);
      if (typeof Image !== 'undefined') { const img = new Image(); img.src = s.url; void img.decode?.().catch(() => undefined); }
      return s.url;
    });
    p.catch(() => opened.delete(key));
    opened.set(key, p);
  }
  return p;
}
/** Das Bild vorab öffnen und dekodieren (die nächsten Folien einer Geschichte, `cogita/ahead.ts`). */
export async function preloadImage(lib: CogitaLibrary, media: MediaDoc | null): Promise<void> {
  if (showableImage(media)) await imageUrl(lib, media);
}

/** 2026-12-14 — die Form eines Bildes (die Folie legt es danach: quer über dem Text, hoch/quadratisch neben dem Text). */
export const imageShape = (w: number, h: number): 'landscape' | 'portrait' | 'square' => (w <= 0 || h <= 0 ? 'landscape' : w / h >= 1.25 ? 'landscape' : w / h <= 0.8 ? 'portrait' : 'square');

type State = { readonly kind: 'waiting' } | { readonly kind: 'shown'; readonly url: string } | { readonly kind: 'failed' };

export function MediaImage({ media, alt, className, zoom = false }: MediaImageProps) {
  const t = useT();
  const ctx = useContext(CogitaContext);
  const lib = ctx?.lib ?? null;
  useMediaAccess(lib);
  const box = useRef<HTMLSpanElement | null>(null);
  const ok = showableImage(media);
  const fileId = ok ? media.file.file : '';
  const owner = ok ? media.file.library ?? '' : '';
  const known = ok ? ready.get(keyOf(media)) : undefined;
  const [near, setNear] = useState(known !== undefined);
  const [state, setState] = useState<State>(known === undefined ? { kind: 'waiting' } : { kind: 'shown', url: known });
  const [big, setBig] = useState(false);
  const shownUrl = state.kind === 'shown' ? state.url : '';
  const name = alt.trim() || media?.name || '';
  const mime = media?.mime ?? '';
  const size = media?.size ?? null;
  /* Das eine Bild, so wie die Ansicht ein Bild eines Gesprächs kennt — ohne Absender und Zeit. */
  const items = useMemo<readonly ShelfEntry[]>(() => shownUrl === '' ? [] : [{
    key: shownUrl, kind: 'image', name, type: mime, size, auto: true, messageKey: '', at: 0, who: '',
    open: () => fetch(shownUrl).then((r) => (r.ok ? r.blob() : null)),
    save: async () => { const a = document.createElement('a'); a.href = shownUrl; a.download = name || 'image'; a.click(); }
  }], [shownUrl, name, mime, size]);

  /* Erst in der Nähe des Sichtbaren öffnen (eine lange Geschichte hat viele Bilder) — ein schon geöffnetes gleich. */
  useEffect(() => {
    if (near || !ok) return undefined;
    const el = box.current;
    if (el === null || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near, ok]);

  useEffect(() => {
    if (!ok || lib === null) return undefined;
    const have = ready.get(keyOf(media));
    if (have !== undefined) { setState({ kind: 'shown', url: have }); return undefined; }
    setState({ kind: 'waiting' });
    if (!near) return undefined;
    let alive = true;
    imageUrl(lib, media).then((url) => { if (alive) setState({ kind: 'shown', url }); }, () => { if (alive) setState({ kind: 'failed' }); });
    return () => { alive = false; };
    /* Dieselbe Datei (Kennung, Besitzer) wird nicht neu geöffnet, auch wenn das Doc ein neues Objekt ist. */
  }, [lib, fileId, owner, near, ok]); // eslint-disable-line react-hooks/exhaustive-deps

  const classes = ['cg-media-image', className].filter((c) => c !== undefined && c !== '').join(' ');
  const said = alt.trim();
  if (!ok || state.kind === 'failed' || lib === null) {
    return (
      <span className={`${classes} is-missing`} role="img" aria-label={said === '' ? t('cogitaMedia.image.missing') : said} data-media-image="missing">
        {said === '' ? t('cogitaMedia.image.missing') : said}
      </span>
    );
  }
  if (state.kind === 'waiting') {
    return <span ref={box} className={`${classes} is-loading`} role="img" aria-label={said === '' ? t('cogitaMedia.image.loading') : said} aria-busy="true" data-media-image="loading" />;
  }
  const open = zoom ? {
    role: 'button', tabIndex: 0, title: t('cogitaMedia.image.enlarge'), 'data-media-zoom': '',
    onClick: (e: MouseEvent) => { e.stopPropagation(); setBig(true); },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setBig(true); } }
  } : {};
  return (
    <>
      <img className={zoom ? `${classes} is-zoomable` : classes} src={state.url} alt={said} loading="lazy" decoding="async" data-media-image="shown"
        onLoad={(e) => { const i = e.currentTarget; i.dataset.shape = imageShape(i.naturalWidth, i.naturalHeight); }}
        onError={() => setState({ kind: 'failed' })} {...open} />
      {big && items.length > 0 && <Suspense fallback={null}><MediaViewer items={items} start={0} onClose={() => setBig(false)} /></Suspense>}
    </>
  );
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  ready.clear(); opened.clear();
});
