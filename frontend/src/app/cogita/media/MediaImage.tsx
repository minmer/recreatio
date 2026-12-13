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

import { useContext, useEffect, useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import type { MediaDoc } from '../layers/layers';
import { CogitaContext } from '../ui';
import { useMediaAccess } from './MediaPlayer';
import { mediaSource, mediaTypeOf } from './mediaStore';
import './media.css';

export interface MediaImageProps {
  /** Das Medium (`story/storyCore.ts` `mediaDocOf`); `null`: fehlt — dann der Text von `alt` an seiner Stelle. */
  readonly media: MediaDoc | null;
  readonly alt: string;
  readonly className?: string;
}

/** Ist dieses Medium ein Bild, das sich zeigen lässt (eine Datei, Art image/…)? */
export const showableImage = (media: MediaDoc | null): media is MediaDoc & { file: NonNullable<MediaDoc['file']> } =>
  media !== null && media.file !== undefined && mediaTypeOf(media.mime.trim().toLowerCase()) === 'image';

type State = { readonly kind: 'waiting' } | { readonly kind: 'shown'; readonly url: string } | { readonly kind: 'failed' };

export function MediaImage({ media, alt, className }: MediaImageProps) {
  const t = useT();
  const ctx = useContext(CogitaContext);
  const lib = ctx?.lib ?? null;
  useMediaAccess(lib);
  const box = useRef<HTMLSpanElement | null>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<State>({ kind: 'waiting' });
  const ok = showableImage(media);
  const fileId = ok ? media.file.file : '';
  const owner = ok ? media.file.library ?? '' : '';

  /* Erst in der Nähe des Sichtbaren öffnen (eine lange Geschichte hat viele Bilder). */
  useEffect(() => {
    if (near || !ok) return undefined;
    const el = box.current;
    if (el === null || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near, ok]);

  useEffect(() => {
    setState({ kind: 'waiting' });
    if (!ok || lib === null || !near) return undefined;
    let alive = true;
    let release: (() => void) | null = null;
    mediaSource(lib, media).then((s) => {
      if (!alive) { s.release(); return; }
      release = () => s.release();
      setState({ kind: 'shown', url: s.url });
    }, () => { if (alive) setState({ kind: 'failed' }); });
    return () => { alive = false; release?.(); };
    /* Dieselbe Datei (Kennung, Besitzer) wird nicht neu geöffnet, auch wenn das Doc ein neues Objekt ist. */
  }, [lib, fileId, owner, near, ok]);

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
  return (
    <img className={classes} src={state.url} alt={said} loading="lazy" decoding="async" data-media-image="shown"
      onError={() => setState({ kind: 'failed' })} />
  );
}
