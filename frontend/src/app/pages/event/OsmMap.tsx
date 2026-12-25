/* 0063 — aus dem Altbestand übernommen (legacy/pages/events/parts/OsmMap.tsx); nur der Ort der Farben heisst hier .wk-evp statt .ev. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import type { MapTrack } from './gpx';
import { type LatLon, MAX_ZOOM, type MapPoint, type Size, TILE_SIZE, type View, anchorAt, boundsOf, centerForAnchor, centreOf, clampCenter, clampNumber, easeOut, fitZoom, minZoomFor, originOf, project, unproject } from './mapGeometry';
import { googleMapsHref, trackColor } from './mapLinks';
import { useT } from '../../core/i18n';

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP_PX = 32;
const HINT_MS = 2200;
/** How close a click must land to a pin to be read as naming that pin. */
const PIN_HIT_PX = 44;
/** Wheel travel for one whole zoom level. */
const WHEEL_PER_LEVEL = 260;
const STEP_ZOOM_MS = 240;

/** Tokens the full-screen portal has to carry with it, out of `.ev` scope. */
const THEME_TOKENS = [
  '--ev-accent',
  '--ev-ink',
  '--ev-ground',
  '--ev-muted',
  '--ev-line',
  '--ev-line-2',
  // The full-screen map is portalled out of `.ev`, so the light/dark mode
  // cannot reach it through a selector — its chrome tokens travel by value.
  '--ev-chrome-2',
  '--ev-on-accent',
  '--ev-halo',
  '--ev-shade'
];

type SurfaceProps = {
  points: MapPoint[];
  tracks: MapTrack[];
  zoom: number;
  showTrack: boolean;
  activeIndex: number | null;
  onActiveChange: (index: number | null) => void;
};

/** Matches the closing animation on `.ev-map-overlay.is-closing`. */
const OVERLAY_EXIT_MS = 180;

/**
 * A slippy OpenStreetMap viewer with no map library behind it.
 *
 * It comes in two modes. Inline it is a preview: it paints the route but takes
 * no gestures at all, so the page scrolls straight past it and a map can never
 * become a scroll trap. Clicking or tapping it opens the full-screen mode,
 * where the map owns every gesture. Escape, the browser back button, or the
 * button in the top right corner close it again.
 *
 * Zoom is continuous rather than stepped: the view holds a fractional zoom and
 * tiles are drawn at 256 × 2^(zoom − tileZoom), so a pinch or a wheel scrubs
 * smoothly and only the tile *source* snaps to whole levels.
 *
 * The whole view — zoom and centre together — is a single piece of state,
 * updated only through functional updates. Holding them apart was what made
 * zoom drift off centre: two events in one frame both read the same stale
 * centre from a ref, and the second one anchored against the wrong origin.
 */
export function OsmMap({ fill = false, ...props }: SurfaceProps & {
  /** 2026-12-25 — die Karte IST die Seite (`PageWhole.tsx`): gleich bedienbar, sie füllt ihren Platz, ohne Vorschau und Vollbild. */
  fill?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [theme, setTheme] = useState<CSSProperties>({});
  const closeTimerRef = useRef<number | undefined>(undefined);

  /**
   * Tearing the portal down on the spot would cut the closing animation off
   * before its first frame, so the overlay is marked as leaving, plays out, and
   * only then unmounts.
   */
  const requestClose = useCallback(() => {
    if (closeTimerRef.current !== undefined) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = undefined;
      setOpen(false);
      setClosing(false);
    }, OVERLAY_EXIT_MS);
  }, []);

  // Wird die Karte samt Seite entfernt, darf der Timer nicht mehr in den toten Zustand schreiben.
  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  // Escape, and the browser/Android back button, both close the map. Pushing a
  // history entry is what makes back close the overlay instead of leaving the
  // page the reader was on.
  useEffect(() => {
    if (!open) return;

    window.history.pushState({ evmap: true }, '');
    const onPopState = () => requestClose();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
      // Closed by the button or Escape rather than by going back: drop the
      // entry we pushed so back does not have to be pressed twice.
      if (window.history.state?.evmap) window.history.back();
    };
  }, [open, requestClose]);

  /**
   * The overlay is portalled to document.body, outside the `.ev` element that
   * declares the event's palette. Without carrying the tokens across, every
   * `var(--ev-…)` in there resolves to nothing: text falls back to the body
   * colour and the route's stroke is dropped entirely.
   */
  const openFullscreen = useCallback(() => {
    const host = document.querySelector('.wk-evp');
    if (host) {
      const computed = getComputedStyle(host);
      const carried: Record<string, string> = {};
      for (const token of THEME_TOKENS) {
        const value = computed.getPropertyValue(token).trim();
        if (value.length > 0) carried[token] = value;
      }
      setTheme(carried as CSSProperties);
    }
    setOpen(true);
  }, []);

  if (fill) return <div className="ev-map-fill"><MapSurface {...props} interactive /></div>;
  return (
    <>
      <MapSurface {...props} interactive={false} onOpen={openFullscreen} />
      {open
        ? createPortal(
            <div
              className={`ev-map-overlay ${closing ? 'is-closing' : ''}`}
              style={theme}
              role="dialog"
              aria-modal="true"
              aria-label={t('pagesEvent.map.fullscreen')}
            >
              <MapSurface {...props} interactive onClose={requestClose} />
            </div>,
            document.body
          )
        : null}
    </>
  );
}

function MapSurface({
  points,
  tracks,
  zoom: initialZoom,
  showTrack,
  activeIndex,
  onActiveChange,
  interactive,
  onOpen,
  onClose
}: SurfaceProps & {
  interactive: boolean;
  onOpen?: () => void;
  onClose?: () => void;
}) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const touchedRef = useRef(false);
  const hintTimerRef = useRef<number | null>(null);
  const zoomRafRef = useRef<number | null>(null);

  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<View>(() => ({ zoom: initialZoom, center: centreOf(points, tracks) }));
  const [hint, setHint] = useState<string | null>(null);
  const [failedTiles, setFailedTiles] = useState<Set<string>>(() => new Set());

  const viewRef = useRef(view);
  const sizeRef = useRef(size);
  const pointsRef = useRef(points);
  viewRef.current = view;
  sizeRef.current = size;
  pointsRef.current = points;

  /** Every mutation goes through here, so viewRef can never fall behind. */
  const updateView = useCallback((updater: (current: View, size: Size) => View) => {
    setView((current) => {
      const next = updater(current, sizeRef.current);
      viewRef.current = next;
      return next;
    });
  }, []);

  const showHint = useCallback((message: string) => {
    setHint(message);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = null;
      setHint(null);
    }, HINT_MS);
  }, []);

  useEffect(
    () => () => {
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
    },
    []
  );

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Identity of the data, so refitting does not depend on array identity — the
  // config is re-parsed on every render and would otherwise churn.
  const dataKey = useMemo(() => {
    const bounds = boundsOf(points, tracks);
    return bounds ? `${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon}` : 'empty';
  }, [points, tracks]);

  const fitToData = useCallback(() => {
    updateView((_, current) => {
      if (current.width <= 0 || current.height <= 0) return viewRef.current;
      const zoom = fitZoom(points, tracks, current, initialZoom);
      return { zoom, center: clampCenter(centreOf(points, tracks), zoom, current) };
    });
  }, [initialZoom, points, tracks, updateView]);

  // Refit on data or size change until the reader takes over, which keeps the
  // view correct through an orientation change or a window resize.
  useEffect(() => {
    if (touchedRef.current) return;
    fitToData();
  }, [dataKey, fitToData, size.height, size.width]);

  // ── Gestures ──────────────────────────────────────────────────────────────

  const localPoint = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const panByPixels = useCallback(
    (dx: number, dy: number) => {
      touchedRef.current = true;
      updateView((current, box) => {
        const origin = originOf(current, box);
        const center = unproject(
          { x: origin.x + box.width / 2 + dx, y: origin.y + box.height / 2 + dy },
          current.zoom
        );
        return { zoom: current.zoom, center: clampCenter(center, current.zoom, box) };
      });
    },
    [updateView]
  );

  /** Zooms by a fractional amount, holding the geography under the point still. */
  const zoomBy = useCallback(
    (delta: number, clientX: number, clientY: number) => {
      const local = localPoint(clientX, clientY);
      touchedRef.current = true;
      updateView((current, box) => {
        if (box.width <= 0) return current;
        const zoom = clampNumber(current.zoom + delta, minZoomFor(box), MAX_ZOOM);
        if (zoom === current.zoom) return current;
        const anchor = anchorAt(current, local.x, local.y, box);
        return { zoom, center: clampCenter(centerForAnchor(anchor, local.x, local.y, zoom, box), zoom, box) };
      });
    },
    [localPoint, updateView]
  );

  /**
   * Same, eased over a moment. Used where the zoom arrives in one jump — the
   * buttons, a double-click — so it reads as movement rather than a cut. The
   * anchor is captured once and re-honoured every frame, so a stepped zoom
   * holds its target exactly as a continuous one does.
   */
  const zoomStep = useCallback(
    (steps: number, clientX: number, clientY: number): LatLon | null => {
      const box = sizeRef.current;
      if (box.width <= 0) return null;

      if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);

      const local = localPoint(clientX, clientY);
      const from = viewRef.current.zoom;
      const anchor = anchorAt(viewRef.current, local.x, local.y, box);
      const to = clampNumber(from + steps, minZoomFor(box), MAX_ZOOM);
      if (to === from) return anchor;

      touchedRef.current = true;
      const startedAt = performance.now();

      const frame = () => {
        const progress = clampNumber((performance.now() - startedAt) / STEP_ZOOM_MS, 0, 1);
        const zoom = from + (to - from) * easeOut(progress);

        updateView((_, current) => ({
          zoom,
          center: clampCenter(centerForAnchor(anchor, local.x, local.y, zoom, current), zoom, current)
        }));

        zoomRafRef.current = progress < 1 ? requestAnimationFrame(frame) : null;
      };

      zoomRafRef.current = requestAnimationFrame(frame);
      return anchor;
    },
    [localPoint, updateView]
  );

  const zoomAtCentre = useCallback(
    (steps: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      zoomStep(steps, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [zoomStep]
  );

  /** Names what sits under a screen position: a pin if one is close, else the spot. */
  const describePlace = useCallback(
    (clientX: number, clientY: number, anchor: LatLon | null): string => {
      const box = sizeRef.current;
      const local = localPoint(clientX, clientY);
      const origin = originOf(viewRef.current, box);

      let nearest: { label: string; distance: number } | null = null;
      for (const point of pointsRef.current) {
        const projected = project(point.lat, point.lon, viewRef.current.zoom);
        const distance = Math.hypot(projected.x - origin.x - local.x, projected.y - origin.y - local.y);
        if (distance <= PIN_HIT_PX && (nearest === null || distance < nearest.distance)) {
          nearest = { label: point.label, distance };
        }
      }
      if (nearest) return nearest.label;

      return anchor ? `${anchor.lat.toFixed(5)}, ${anchor.lon.toFixed(5)}` : '—';
    },
    [localPoint]
  );

  useEffect(() => {
    const element = containerRef.current;
    // The preview takes no gestures at all — that is what keeps the page
    // scrolling freely over it.
    if (!element || !interactive) return;

    let drag: { pointerId: number; lastX: number; lastY: number } | null = null;
    // Touch browsers synthesize a click/dblclick pair after a double-tap.
    let lastTouchAt = 0;

    const cancelZoomAnimation = () => {
      if (zoomRafRef.current !== null) {
        cancelAnimationFrame(zoomRafRef.current);
        zoomRafRef.current = null;
      }
    };

    // ── Mouse ───────────────────────────────────────────────────────────────
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || drag !== null) return;
      // Never start a drag on the tip: capturing the pointer here retargets the
      // click away from the Google Maps link inside it.
      if ((event.target as HTMLElement).closest('.ev-map-tip')) return;
      cancelZoomAnimation();
      drag = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY };
      element.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - drag.lastX;
      const dy = event.clientY - drag.lastY;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      panByPixels(-dx, -dy);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      drag = null;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };

    const onDoubleClick = (event: MouseEvent) => {
      // Emulated from a double-tap that has already been handled.
      if (performance.now() - lastTouchAt < 700) return;
      if ((event.target as HTMLElement).closest('.ev-map-marker, .ev-map-tip, .ev-map-controls, .ev-map-close')) return;

      event.preventDefault();
      event.stopPropagation();
      const anchor = zoomStep(event.shiftKey ? -1 : 1, event.clientX, event.clientY);
      showHint(
        t(event.shiftKey ? 'pagesEvent.map.zoomedOut' : 'pagesEvent.map.zoomedIn', { place: describePlace(event.clientX, event.clientY, anchor) })
      );
    };

    // ── Wheel ───────────────────────────────────────────────────────────────
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      cancelZoomAnimation();
      // Continuous: a trackpad scrubs the zoom, a mouse notch moves ~1/4 level.
      zoomBy(clampNumber(-event.deltaY / WHEEL_PER_LEVEL, -1, 1), event.clientX, event.clientY);
    };

    // ── Touch ───────────────────────────────────────────────────────────────
    let panTouch: { x: number; y: number } | null = null;
    let pinch: { distance: number; midX: number; midY: number } | null = null;
    let tapStart: { x: number; y: number; at: number } | null = null;
    let lastTapAt = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    const readPinch = (touches: TouchList) => ({
      distance: Math.hypot(
        touches[0].clientX - touches[1].clientX,
        touches[0].clientY - touches[1].clientY
      ),
      midX: (touches[0].clientX + touches[1].clientX) / 2,
      midY: (touches[0].clientY + touches[1].clientY) / 2
    });

    const onTouchStart = (event: TouchEvent) => {
      event.stopPropagation();
      cancelZoomAnimation();
      lastTouchAt = performance.now();

      if (event.touches.length === 1) {
        const touch = event.touches[0];
        tapStart = { x: touch.clientX, y: touch.clientY, at: lastTouchAt };
        panTouch = { x: touch.clientX, y: touch.clientY };
        pinch = null;
      } else if (event.touches.length === 2) {
        tapStart = null;
        panTouch = null;
        pinch = readPinch(event.touches);
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      event.stopPropagation();
      event.preventDefault();
      lastTouchAt = performance.now();

      if (event.touches.length === 1 && panTouch) {
        const dx = event.touches[0].clientX - panTouch.x;
        const dy = event.touches[0].clientY - panTouch.y;
        panTouch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        panByPixels(-dx, -dy);
        return;
      }

      if (event.touches.length === 2 && pinch) {
        const next = readPinch(event.touches);
        if (pinch.distance > 0 && next.distance > 0) {
          // Continuous: the zoom follows the finger spread exactly, and the
          // midpoint carries the pan so the gesture can do both at once.
          panByPixels(-(next.midX - pinch.midX), -(next.midY - pinch.midY));
          zoomBy(Math.log2(next.distance / pinch.distance), next.midX, next.midY);
        }
        pinch = next;
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      event.stopPropagation();
      lastTouchAt = performance.now();

      const finished = event.changedTouches[0];
      const start = tapStart;
      panTouch = null;
      pinch = null;
      tapStart = null;

      if (!finished || !start || event.touches.length > 0) return;
      if ((event.target as HTMLElement).closest('.ev-map-marker, .ev-map-tip, .ev-map-controls, .ev-map-close')) return;

      // A tap is a touch that neither moved nor lingered.
      const moved = Math.hypot(finished.clientX - start.x, finished.clientY - start.y);
      if (moved > DOUBLE_TAP_SLOP_PX || performance.now() - start.at > 400) return;

      const now = performance.now();
      const isDoubleTap =
        now - lastTapAt < DOUBLE_TAP_MS &&
        Math.hypot(finished.clientX - lastTapX, finished.clientY - lastTapY) < DOUBLE_TAP_SLOP_PX;

      if (isDoubleTap) {
        // Suppress the emulated click pair the browser would send next.
        event.preventDefault();
        lastTapAt = 0;
        const anchor = zoomStep(1, finished.clientX, finished.clientY);
        showHint(t('pagesEvent.map.zoomedIn', { place: describePlace(finished.clientX, finished.clientY, anchor) }));
        return;
      }

      lastTapAt = now;
      lastTapX = finished.clientX;
      lastTapY = finished.clientY;
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerUp);
    element.addEventListener('dblclick', onDoubleClick);
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('touchstart', onTouchStart, { passive: false });
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    element.addEventListener('touchend', onTouchEnd, { passive: false });
    element.addEventListener('touchcancel', onTouchEnd, { passive: false });

    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerUp);
      element.removeEventListener('dblclick', onDoubleClick);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('touchstart', onTouchStart);
      element.removeEventListener('touchmove', onTouchMove);
      element.removeEventListener('touchend', onTouchEnd);
      element.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [describePlace, interactive, panByPixels, showHint, zoomBy, zoomStep]);

  // ── Painting ──────────────────────────────────────────────────────────────

  const origin = useMemo(() => originOf(view, size), [size, view]);

  /**
   * Tiles come from a whole zoom level and are drawn scaled to the live
   * fractional zoom, which is what lets the zoom move continuously without
   * refetching on every frame.
   *
   * One level only. A coarse fallback layer underneath did cover the gap while
   * tiles loaded, but upscaling it looked worse than the blank it replaced, so
   * the canvas simply shows white until the real tiles arrive.
   */
  const tiles = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return [];

    const floor = Math.ceil(minZoomFor(size));
    const tileZoom = clampNumber(Math.round(view.zoom), floor, MAX_ZOOM);
    const tilePx = TILE_SIZE * Math.pow(2, view.zoom - tileZoom);
    const count = Math.pow(2, tileZoom);

    const firstX = Math.floor(origin.x / tilePx);
    const lastX = Math.floor((origin.x + size.width) / tilePx);
    const firstY = Math.floor(origin.y / tilePx);
    const lastY = Math.floor((origin.y + size.height) / tilePx);

    const result: Array<{ key: string; url: string; left: number; top: number; size: number }> = [];
    for (let ty = firstY; ty <= lastY; ty += 1) {
      if (ty < 0 || ty >= count) continue;
      for (let tx = firstX; tx <= lastX; tx += 1) {
        // Wrap horizontally so panning past the antimeridian still paints.
        const wrappedX = ((tx % count) + count) % count;
        result.push({
          key: `${tileZoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${tileZoom}/${wrappedX}/${ty}.png`,
          left: tx * tilePx - origin.x,
          top: ty * tilePx - origin.y,
          // A hairline overlap hides the seams left by fractional positions.
          size: tilePx + 1
        });
      }
    }
    return result;
  }, [origin, size, view.zoom]);

  const screenPoints = useMemo(
    () =>
      points.map((point) => {
        const projected = project(point.lat, point.lon, view.zoom);
        return { point, x: projected.x - origin.x, y: projected.y - origin.y };
      }),
    [origin, points, view.zoom]
  );

  /**
   * One polyline per GPX track. With no tracks at all, a single line joining
   * the pins stands in, which is what a map with only points used to draw.
   */
  const routeLines = useMemo(() => {
    if (!showTrack) return [];

    const toScreen = (entries: Array<{ x: number; y: number }>) =>
      entries.map((entry) => `${entry.x.toFixed(1)},${entry.y.toFixed(1)}`).join(' ');

    if (tracks.length > 0) {
      return tracks
        .map((entry, index) => ({
          key: `${entry.name}-${index}`,
          color: entry.color ?? trackColor(index),
          points: toScreen(
            entry.points.map(([lat, lon]) => {
              const projected = project(lat, lon, view.zoom);
              return { x: projected.x - origin.x, y: projected.y - origin.y };
            })
          )
        }))
        .filter((entry) => entry.points.length > 0);
    }

    if (screenPoints.length > 1) {
      return [{ key: 'pins', color: trackColor(0), points: toScreen(screenPoints) }];
    }
    return [];
  }, [origin, screenPoints, showTrack, tracks, view.zoom]);

  const openPoint = activeIndex === null ? null : screenPoints[activeIndex] ?? null;

  return (
    <div
      className={`ev-map-canvas ${interactive ? 'is-full' : 'is-preview'}`}
      ref={containerRef}
      role={interactive ? 'application' : undefined}
      aria-label={interactive ? t('pagesEvent.map.label') : undefined}
    >
      <div className="ev-map-tiles">
        {tiles.map((tile) =>
          failedTiles.has(tile.key) ? null : (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              draggable={false}
              style={{
                left: `${tile.left}px`,
                top: `${tile.top}px`,
                width: `${tile.size}px`,
                height: `${tile.size}px`
              }}
              onError={() =>
                setFailedTiles((current) => {
                  if (current.has(tile.key)) return current;
                  const next = new Set(current);
                  next.add(tile.key);
                  return next;
                })
              }
            />
          )
        )}
      </div>

      {routeLines.length > 0 ? (
        // No width/height attributes: CSS sizes it, and user space is CSS
        // pixels, so the lines cannot end up scaled or clipped to a stale box.
        <svg className="ev-map-track" aria-hidden="true">
          {/* Closed, the map behind is faded, so the route carries the picture:
              a heavier stroke over a soft casing that separates it from the
              tiles without becoming the loudest thing on the slide. Open, the
              map is in colour again and the route steps back to a normal line. */}
          {interactive
            ? null
            : routeLines.map((line) => (
                <polyline
                  key={`casing-${line.key}`}
                  points={line.points}
                  fill="none"
                  stroke="var(--ev-halo, #ffffff)"
                  strokeWidth={6}
                  strokeOpacity={0.32}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
          {routeLines.map((line) => (
            <polyline
              key={line.key}
              points={line.points}
              fill="none"
              stroke={line.color}
              strokeWidth={interactive ? 3 : 4.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={interactive ? 0.9 : 1}
            />
          ))}
        </svg>
      ) : null}

      <div className="ev-map-markers">
        {screenPoints.map((entry, index) => (
          <button
            key={index}
            type="button"
            className={`ev-map-marker ${entry.point.isStop ? 'is-stop' : ''} ${
              interactive && activeIndex === index ? 'is-open' : ''
            }`}
            style={{ left: `${entry.x}px`, top: `${entry.y}px` }}
            onClick={() => onActiveChange(activeIndex === index ? null : index)}
            aria-label={entry.point.label}
            tabIndex={interactive ? 0 : -1}
          >
            <span className="ev-map-dot" aria-hidden="true" />
          </button>
        ))}

        {/* A sibling of the markers, not a child: the tip holds a link, and an
            anchor inside a button is neither valid nor reliably clickable. */}
        {interactive && openPoint ? (
          <div className="ev-map-tip" style={{ left: `${openPoint.x}px`, top: `${openPoint.y}px` }}>
            <strong>{openPoint.point.label}</strong>
            {openPoint.point.detail ? <em>{openPoint.point.detail}</em> : null}
            <small>
              {openPoint.point.lat.toFixed(5)}, {openPoint.point.lon.toFixed(5)}
            </small>
            <a
              className="ev-map-tip-link"
              href={googleMapsHref(openPoint.point)}
              target="_blank"
              rel="noreferrer noopener"
            >
              {t('pagesEvent.map.google')}
            </a>
          </div>
        ) : null}
      </div>

      {interactive ? (
        <>
          <div className="ev-map-controls">
            <button type="button" onClick={() => zoomAtCentre(1)} disabled={view.zoom >= MAX_ZOOM} aria-label={t('pagesEvent.map.zoomIn')}>
              +
            </button>
            <button
              type="button"
              onClick={() => zoomAtCentre(-1)}
              disabled={view.zoom <= minZoomFor(size) + 0.01}
              aria-label={t('pagesEvent.map.zoomOut')}
            >
              −
            </button>
            <button
              type="button"
              onClick={() => {
                touchedRef.current = false;
                fitToData();
              }}
              aria-label={t('pagesEvent.map.fit')}
              title={t('pagesEvent.map.fit')}
            >
              ⤢
            </button>
          </div>

          {onClose !== undefined && (
            <button type="button" className="ev-map-close" onClick={onClose} aria-label={t('pagesEvent.map.close')}>
              ✕
            </button>
          )}

          {hint ? <p className="ev-map-hint">{hint}</p> : null}
        </>
      ) : (
        // One button covering the preview: any click or tap opens the map, and
        // it is reachable from the keyboard for free.
        <button type="button" className="ev-map-open" onClick={onOpen}>
          <span>{t('pagesEvent.map.open')}</span>
        </button>
      )}

      {/* Required by the OpenStreetMap tile usage policy. */}
      <a
        className="ev-map-attribution"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer noopener"
      >
        {t('pagesEvent.map.attribution')}
      </a>
    </div>
  );
}
