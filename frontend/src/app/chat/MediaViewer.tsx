/**
 * 2026-12-06 — DIE BILDANSICHT EINES GESPRÄCHS (vorher `phone/PhotoViewer.tsx`, nur ein Bild einer MMS):
 * ein Bild oder Film über dem ganzen Bildschirm — und von dort zu den anderen Bildern und Filmen
 * desselben Gesprächs, wie in Telegram und Messenger. Für den Chat und die SMS dieselbe.
 *
 * <pre>
 *   blättern   wischen (ungezoomt), ‹ › an den Seiten, Pfeiltasten — oben „3 / 17"
 *   zoomen     zwei Finger, Mausrad, Doppeltipp/Doppelklick (hinein ↔ zurück), − 100 % +
 *   bewegen    gezoomt ziehen (Finger oder Maus)
 *   schliessen ✕, Esc, „zurück" des Telefons, ungezoomt nach unten wischen
 *   unten      von wem, wann — „Pokaż w czacie" springt zur Nachricht; Zapisz speichert
 * </pre>
 *
 * Geholt wird, was gezeigt wird, dazu die kleinen Nachbarn (`auto`); ein grosser Film erst auf
 * einen Tipp — wer nur durchwischt, lädt keine 200 MB. Alles über Pointer Events (ein Weg für
 * Finger, Stift und Maus); die Rechnung des Zooms ist die der Galerie (`galleryZoom.ts`). Im
 * Portal am Ende der Seite; „zurück" schliesst nur die Ansicht (`backStep.ts`).
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../core/i18n';
import { FIT, clampView, zoomAbout, type View } from '../pages/event/galleryZoom';
import { useBackStep } from './backStep';
import { Icon, full, sizeOf } from './ChatKit';
import type { ShelfEntry } from './sharedMedia';

const DOUBLE_TAP_MS = 300;
/** So weit (px) seitwärts gewischt, und es geht zum nächsten. */
const SWIPE = 60;

const halt = (e: SyntheticEvent) => e.stopPropagation();

type Got = { readonly url: string } | 'busy' | 'failed';

export function MediaViewer({ items, start, onClose, onShow }: {
  /** Bilder und Filme in der Zeitfolge. */
  items: readonly ShelfEntry[];
  /** Mit welchem es beginnt. */
  start: number;
  onClose: () => void;
  /** „Pokaż w czacie" — fehlt: kein Knopf. */
  onShow?: (entry: ShelfEntry) => void;
}) {
  const t = useT();
  /* Welches gezeigt wird — nach seinem Schlüssel: kommt im Gespräch etwas dazu, bleibt es dasselbe. */
  const [shown, setShown] = useState(() => items[Math.min(Math.max(0, start), items.length - 1)]?.key ?? '');
  const at = Math.max(0, items.findIndex((one) => one.key === shown));
  const item = items[at] as ShelfEntry | undefined;
  const image = item?.kind === 'image';
  const [view, setView] = useState<View>(FIT);
  /* Wie weit das Bild beim Wischen gerade seitwärts mitgeht. */
  const [slide, setSlide] = useState(0);
  const [got, setGot] = useState<ReadonlyMap<string, Got>>(new Map());
  const made = useRef(new Map<string, string>());
  const alive = useRef(true);

  const stage = useRef<HTMLDivElement | null>(null);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ view: View; x: number; y: number; distance: number; moved: boolean; dx: number; dy: number } | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const imageRef = useRef(image);
  imageRef.current = image;

  /* -- Holen ---------------------------------------------------------------------------- */

  const gotRef = useRef<ReadonlyMap<string, Got>>(got);
  const put = (key: string, value: Got) => {
    gotRef.current = new Map(gotRef.current).set(key, value);
    setGot(gotRef.current);
  };
  const fetchOne = useCallback((entry: ShelfEntry) => {
    const had = gotRef.current.get(entry.key);
    if (had !== undefined && had !== 'failed') return;
    put(entry.key, 'busy');
    void entry.open().catch(() => null).then((blob) => {
      if (!alive.current) return;
      if (blob === null) { put(entry.key, 'failed'); return; }
      /* Ein Film vom iPhone (.mov, meist H.264) spielt in Firefox und Chrome als MP4. */
      const shown = entry.kind === 'video' && (blob.type === 'video/quicktime' || blob.type === '') ? new Blob([blob], { type: 'video/mp4' }) : blob;
      const url = URL.createObjectURL(shown);
      made.current.set(entry.key, url);
      put(entry.key, { url });
    });
  }, []);

  useEffect(() => {
    alive.current = true;
    const urls = made.current;
    return () => {
      alive.current = false;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (item === undefined) return;
    if (item.kind === 'image' || item.auto) fetchOne(item);
    for (const near of [items[at - 1], items[at + 1]]) if (near !== undefined && near.auto) fetchOne(near);
  }, [at, item, items, fetchOne]);

  /* -- Blättern ------------------------------------------------------------------------- */

  const go = useCallback((step: number) => {
    const next = items[Math.min(Math.max(0, at + step), items.length - 1)];
    if (next !== undefined) setShown(next.key);
    setView(FIT);
    setSlide(0);
    lastTap.current = null;
  }, [at, items]);

  /* Die Lage des Bildes: von Hand gesetzt (jede Bewegung eines Fingers), nicht als style={{…}}. */
  const picture = useRef<HTMLImageElement | null>(null);
  useLayoutEffect(() => {
    if (picture.current !== null) picture.current.style.transform = `translate(${view.x + slide}px, ${view.y}px) scale(${view.scale})`;
  });

  const frame = () => {
    const box = stage.current?.getBoundingClientRect();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  };
  /** Ein Punkt des Bildschirms, gemessen von der Mitte des Rahmens. */
  const pointIn = (x: number, y: number) => {
    const box = stage.current?.getBoundingClientRect();
    return box === undefined ? { x: 0, y: 0 } : { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 };
  };
  const zoomBy = (factor: number, point = { x: 0, y: 0 }) => {
    if (!imageRef.current) return;
    setView((now) => clampView(zoomAbout(now, now.scale * factor, point), frame()));
  };
  const toggle = (point: { x: number; y: number }) =>
    setView((now) => (now.scale > 1.01 ? FIT : clampView(zoomAbout(now, 2.5, point), frame())));

  /* -- Schliessen: ✕, Esc und „zurück" gehen denselben Weg ------------------------------- */
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    onCloseRef.current();
  }, []);
  useBackStep(close);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === '+' || e.key === '=') zoomBy(1.4);
      else if (e.key === '-') zoomBy(1 / 1.4);
      else if (e.key === '0') setView(FIT);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [close, go]);

  /* Das Rad zoomt ein Bild — passiv darf es nicht sein, sonst rollte die Seite darunter. */
  useEffect(() => {
    const el = stage.current;
    if (el === null) return undefined;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!imageRef.current) return;
      const p = pointIn(e.clientX, e.clientY);
      setView((now) => clampView(zoomAbout(now, now.scale * Math.exp(-e.deltaY / 400), p), frame()));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  /* -- Gesten --------------------------------------------------------------------------- */

  const centre = () => {
    const list = [...points.current.values()];
    return { list, x: list.reduce((s, p) => s + p.x, 0) / list.length, y: list.reduce((s, p) => s + p.y, 0) / list.length };
  };

  const begin = () => {
    if (points.current.size === 0) { gesture.current = null; return; }
    const { list, x, y } = centre();
    const distance = list.length > 1 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0;
    gesture.current = { view: viewRef.current, x, y, distance, moved: gesture.current?.moved ?? false, dx: 0, dy: 0 };
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    /* Auf einem Film gehören die Finger seinen Knöpfen (spielen, spulen). */
    if (e.target instanceof Element && e.target.closest('video, button') !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.current.size === 1) gesture.current = null;
    begin();
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!points.current.has(e.pointerId)) return;
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g === null) return;
    const { list, x, y } = centre();
    g.dx = x - g.x;
    g.dy = y - g.y;
    if (Math.hypot(g.dx, g.dy) > 8) g.moved = true;
    if (list.length > 1 && g.distance > 0 && imageRef.current) {
      g.moved = true;
      const distance = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const zoomed = zoomAbout(g.view, g.view.scale * (distance / g.distance), pointIn(g.x, g.y));
      setView(clampView({ ...zoomed, x: zoomed.x + g.dx, y: zoomed.y + g.dy }, frame()));
      return;
    }
    if (g.view.scale > 1.01) {
      setView(clampView({ scale: g.view.scale, x: g.view.x + g.dx, y: g.view.y + g.dy }, frame()));
      return;
    }
    /* Ungezoomt seitwärts: das Bild geht mit — am Anfang und am Ende nur ein wenig. */
    if (list.length === 1 && g.moved && Math.abs(g.dx) > Math.abs(g.dy)) {
      const edge = (g.dx > 0 && at === 0) || (g.dx < 0 && at === items.length - 1);
      setSlide(edge ? g.dx / 4 : g.dx);
    }
  };

  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const had = points.current.get(e.pointerId);
    points.current.delete(e.pointerId);
    const g = gesture.current;
    if (points.current.size > 0) { begin(); return; }
    gesture.current = null;
    setSlide(0);
    if (had === undefined || g === null) return;
    /* Ein Tipp: zwei kurz nacheinander zoomen hinein oder zurück. */
    if (!g.moved) {
      if (!imageRef.current) return;
      const now = Date.now();
      const last = lastTap.current;
      if (last !== null && now - last.at < DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
        lastTap.current = null;
        toggle(pointIn(e.clientX, e.clientY));
      } else {
        lastTap.current = { at: now, x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (g.view.scale > 1.01) return;
    /* Ungezoomt seitwärts: das nächste oder das vorige; nach unten: zu (wie in jeder Galerie des Telefons). */
    if (Math.abs(g.dx) > SWIPE && Math.abs(g.dx) > Math.abs(g.dy)) go(g.dx < 0 ? 1 : -1);
    else if (g.dy > 110 && Math.abs(g.dx) < 80) close();
  };

  const cancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    points.current.delete(e.pointerId);
    if (points.current.size === 0) { gesture.current = null; setSlide(0); }
  };

  if (item === undefined) return null;
  const now = got.get(item.key);
  const zoomed = view.scale > 1.01;
  const when = full(new Date(item.at).toISOString(), t.lang);

  let body;
  if (now !== undefined && now !== 'busy' && now !== 'failed') {
    body = item.kind === 'image'
      ? <img key={item.key} className={item.paper === true ? 'is-paper' : undefined} ref={picture} src={now.url} alt={item.name} draggable={false} />
      : <video key={item.key} className="ch-viewer-video" src={now.url} controls playsInline autoPlay aria-label={item.name} />;
  } else if (now === 'failed') {
    body = (
      <div className="ch-viewer-wait">
        <p>{t('chat.viewer.failed')}</p>
        <button type="button" className="ch-viewer-btn" onClick={() => fetchOne(item)}>{t('chat.viewer.retry')}</button>
      </div>
    );
  } else if (now === 'busy') {
    body = <p className="ch-viewer-wait">{t('chat.viewer.loading')}</p>;
  } else {
    /* Ein grosser Film: erst auf Wunsch. */
    body = (
      <div className="ch-viewer-wait">
        <button type="button" className="ch-viewer-play" onClick={() => fetchOne(item)} aria-label={t('chat.viewer.play')}><Icon name="play" /></button>
        <p>{item.size === null ? t('chat.viewer.play') : t('chat.viewer.playSize', { size: sizeOf(item.size) })}</p>
      </div>
    );
  }

  return createPortal(
    /* Im Portal, aber im Baum von React unter der Nachricht: nichts davon darf bis zu ihr steigen (sonst markierte langes Drücken sie). */
    <div className="ch-viewer" role="dialog" aria-modal="true" aria-label={item.name}
      onClick={halt} onPointerDown={halt} onPointerUp={halt} onPointerMove={halt} onContextMenu={(e) => { e.preventDefault(); halt(e); }} onKeyDown={halt}
      onTouchStart={halt} onTouchMove={halt} onTouchEnd={halt}>
      <div ref={stage} className="ch-viewer-stage" data-zoomed={zoomed} data-kind={item.kind}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
        {body}
      </div>

      <div className="ch-viewer-bar">
        <button type="button" className="ch-viewer-btn" onClick={close} aria-label={t('common.close')} title={t('common.close')}><Icon name="x" /></button>
        {items.length > 1 && <span className="ch-viewer-count" aria-live="polite">{t('chat.viewer.count', { n: at + 1, total: items.length })}</span>}
        <span className="ch-viewer-zoom">
          {image && (
            <>
              <button type="button" className="ch-viewer-btn" onClick={() => zoomBy(1 / 1.4)} disabled={!zoomed}
                aria-label={t('chat.viewer.zoomOut')} title={t('chat.viewer.zoomOut')}><Icon name="minus" /></button>
              <button type="button" className="ch-viewer-btn ch-viewer-pct" onClick={() => setView(FIT)} disabled={!zoomed}
                title={t('chat.viewer.fit')}>{Math.round(view.scale * 100)}%</button>
              <button type="button" className="ch-viewer-btn" onClick={() => zoomBy(1.4)} disabled={view.scale >= 4.99}
                aria-label={t('chat.viewer.zoomIn')} title={t('chat.viewer.zoomIn')}><Icon name="plus" /></button>
            </>
          )}
          <button type="button" className="ch-viewer-btn ch-viewer-save" onClick={() => void item.save()}
            aria-label={t('chat.viewer.save')} title={t('chat.viewer.save')}><Icon name="download" /></button>
        </span>
      </div>

      {at > 0 && (
        <button type="button" className="ch-viewer-btn ch-viewer-nav is-prev" onClick={() => go(-1)} aria-label={t('chat.viewer.prev')} title={t('chat.viewer.prev')}><Icon name="prev" /></button>
      )}
      {at < items.length - 1 && (
        <button type="button" className="ch-viewer-btn ch-viewer-nav is-next" onClick={() => go(1)} aria-label={t('chat.viewer.next')} title={t('chat.viewer.next')}><Icon name="next" /></button>
      )}

      <div className="ch-viewer-foot">
        {/* 2026-12-23 — ein Bild ohne Absender (eine Folie einer Geschichte): weder wer noch wann. */}
        {item.who !== '' && (
          <span className="ch-viewer-who">
            <strong>{item.who}</strong>
            {item.at > 0 && <small>{when}</small>}
          </span>
        )}
        {onShow !== undefined && (
          <button type="button" className="ch-viewer-btn ch-viewer-show" onClick={() => onShow(item)}>
            <Icon name="chat" />{t('chat.viewer.show')}
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
