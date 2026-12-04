/**
 * 2026-12-04 — EIN BILD AUS EINER MMS, GROSS: ein Tipp auf das Bild im Gespräch öffnet es
 * über den ganzen Bildschirm.
 *
 * <pre>
 *   zoomen     zwei Finger, Mausrad, Doppeltipp/Doppelklick (hinein ↔ zurück), − 100 % +
 *   bewegen    gezoomt ziehen (Finger oder Maus)
 *   schliessen ✕, Esc, „zurück" des Telefons, ungezoomt nach unten wischen
 *   Zapisz     wie unter dem Bild im Gespräch
 * </pre>
 *
 * Alles über Pointer Events (ein Weg für Finger, Stift und Maus); die Rechnung des Zooms
 * (um einen Punkt, nicht aus dem Bild hinaus) ist die der Galerie (`galleryZoom.ts`).
 * Im Portal am Ende der Seite: ein `position: fixed` im Verlauf hinge an dessen Rahmen.
 * Das Öffnen legt einen Eintrag in die Geschichte, damit „zurück" nur das Bild schliesst.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '../chat/ChatKit';
import { useT } from '../core/i18n';
import { FIT, clampView, zoomAbout, type View } from '../pages/event/galleryZoom';

const DOUBLE_TAP_MS = 300;

const halt = (e: SyntheticEvent) => e.stopPropagation();

export function PhotoViewer({ url, alt, onSave, onClose }: {
  url: string;
  alt: string;
  onSave?: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [view, setView] = useState<View>(FIT);
  const stage = useRef<HTMLDivElement | null>(null);
  /* Die Finger (oder die Maus), die gerade liegen — und wie es war, als die Geste begann. */
  const points = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ view: View; x: number; y: number; distance: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  /* Die Lage des Bildes: von Hand gesetzt (jede Bewegung eines Fingers), nicht als style={{…}}. */
  const picture = useRef<HTMLImageElement | null>(null);
  useLayoutEffect(() => {
    if (picture.current !== null) picture.current.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  }, [view]);

  const frame = () => {
    const box = stage.current?.getBoundingClientRect();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  };
  /** Ein Punkt des Bildschirms, gemessen von der Mitte des Rahmens. */
  const pointIn = (x: number, y: number) => {
    const box = stage.current?.getBoundingClientRect();
    return box === undefined ? { x: 0, y: 0 } : { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 };
  };
  const zoomBy = (factor: number, point = { x: 0, y: 0 }) =>
    setView((now) => clampView(zoomAbout(now, now.scale * factor, point), frame()));
  const toggle = (point: { x: number; y: number }) =>
    setView((now) => (now.scale > 1.01 ? FIT : clampView(zoomAbout(now, 2.5, point), frame())));

  /* Schliessen über die Geschichte: „zurück" des Telefons, ✕ und Esc gehen denselben Weg. */
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    window.history.pushState({ phPhoto: true }, '');
    const onPop = () => close();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === '+' || e.key === '=') zoomBy(1.4);
      else if (e.key === '-') zoomBy(1 / 1.4);
      else if (e.key === '0') setView(FIT);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey, true);
      /* Mit ✕ oder Esc geschlossen: den eigenen Eintrag wieder fort, sonst bräuchte „zurück" zwei Mal. */
      if ((window.history.state as { phPhoto?: boolean } | null)?.phPhoto === true) window.history.back();
    };
  }, [close]);

  /* Das Rad zoomt — passiv darf es nicht sein, sonst rollte die Seite darunter. */
  useEffect(() => {
    const el = stage.current;
    if (el === null) return undefined;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = pointIn(e.clientX, e.clientY);
      setView((now) => clampView(zoomAbout(now, now.scale * Math.exp(-e.deltaY / 400), p), frame()));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const begin = () => {
    const list = [...points.current.values()];
    if (list.length === 0) { gesture.current = null; return; }
    const x = list.reduce((s, p) => s + p.x, 0) / list.length;
    const y = list.reduce((s, p) => s + p.y, 0) / list.length;
    const distance = list.length > 1 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0;
    gesture.current = { view: viewRef.current, x, y, distance, moved: gesture.current?.moved ?? false };
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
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
    const list = [...points.current.values()];
    const x = list.reduce((s, p) => s + p.x, 0) / list.length;
    const y = list.reduce((s, p) => s + p.y, 0) / list.length;
    if (Math.hypot(x - g.x, y - g.y) > 8) g.moved = true;
    if (list.length > 1 && g.distance > 0) {
      g.moved = true;
      const distance = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const zoomed = zoomAbout(g.view, g.view.scale * (distance / g.distance), pointIn(g.x, g.y));
      setView(clampView({ ...zoomed, x: zoomed.x + (x - g.x), y: zoomed.y + (y - g.y) }, frame()));
      return;
    }
    if (g.view.scale > 1.01) {
      setView(clampView({ scale: g.view.scale, x: g.view.x + (x - g.x), y: g.view.y + (y - g.y) }, frame()));
    }
  };

  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const had = points.current.get(e.pointerId);
    points.current.delete(e.pointerId);
    const g = gesture.current;
    if (points.current.size > 0) { begin(); return; }
    gesture.current = null;
    if (had === undefined || g === null) return;
    /* Ein Tipp: zwei kurz nacheinander zoomen hinein oder zurück. */
    if (!g.moved) {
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
    /* Ungezoomt nach unten gewischt: zu (wie in jeder Galerie des Telefons). */
    if (g.view.scale <= 1.01 && e.clientY - g.y > 110 && Math.abs(e.clientX - g.x) < 80) close();
  };

  const cancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    points.current.delete(e.pointerId);
    if (points.current.size === 0) gesture.current = null;
  };

  const zoomed = view.scale > 1.01;
  return createPortal(
    /* Im Portal, aber im Baum von React unter der Nachricht: nichts davon darf bis zu ihr steigen (sonst markierte langes Drücken sie). */
    <div className="ph-viewer" role="dialog" aria-modal="true" aria-label={alt}
      onClick={halt} onPointerDown={halt} onPointerUp={halt} onPointerMove={halt} onContextMenu={(e) => { e.preventDefault(); halt(e); }} onKeyDown={halt}>
      <div ref={stage} className="ph-viewer-stage" data-zoomed={zoomed}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
        <img ref={picture} src={url} alt={alt} draggable={false} />
      </div>
      <div className="ph-viewer-bar">
        <button type="button" className="ph-viewer-btn" onClick={close} aria-label={t('common.close')} title={t('common.close')}><Icon name="x" /></button>
        <span className="ph-viewer-zoom">
          <button type="button" className="ph-viewer-btn" onClick={() => zoomBy(1 / 1.4)} disabled={!zoomed}
            aria-label={t('phoneSms.viewer.zoomOut')} title={t('phoneSms.viewer.zoomOut')}><Icon name="minus" /></button>
          <button type="button" className="ph-viewer-btn ph-viewer-pct" onClick={() => setView(FIT)} disabled={!zoomed}
            title={t('phoneSms.viewer.fit')}>{Math.round(view.scale * 100)}%</button>
          <button type="button" className="ph-viewer-btn" onClick={() => zoomBy(1.4)} disabled={view.scale >= 4.99}
            aria-label={t('phoneSms.viewer.zoomIn')} title={t('phoneSms.viewer.zoomIn')}><Icon name="plus" /></button>
        </span>
        {onSave !== undefined && (
          <button type="button" className="ph-viewer-btn" onClick={onSave} aria-label={t('phoneSms.mms.savePhoto')} title={t('phoneSms.mms.savePhoto')}><Icon name="download" /></button>
        )}
      </div>
    </div>,
    document.body
  );
}
