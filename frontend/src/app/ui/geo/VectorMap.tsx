/**
 * 2026-12-06 — EINE KARTE AUS OPENFREEMAP (Vektorkacheln von OpenStreetMap, gezeichnet von MapLibre): nur die Ebenen der Beschreibung
 * (`mapSpec.ts` — ohne Angabe keine Namen, die Karte verrät nichts), der Blick am Anfang, der zugängliche Bereich und die Grenzen des
 * Zooms, die Formen des Autors (Nadeln, Punkte, Kreise, Flächen, Linien) und — in einer Frage „Pokaż na mapie" — das Antippen eines
 * Ortes und danach die Lösung. Ein eigenes Bündel (MapLibre ist gross): geladen erst, wenn eine Karte gebraucht wird (`MapView.tsx`).
 * Ohne WebGL sagt die Karte das statt zu zeichnen.
 */

import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

import { useT } from '../../core/i18n';
import { useDark } from '../../core/theme';
import { circlePoints, filterStyle, localiseNames, MAP_STYLE_URL, shapesBox, type Box, type LatLon, type MapShape, type MapSpec } from './mapSpec';
import './vectorMap.css';

maplibregl.setWorkerUrl(workerUrl);

/** Eine Form, die nicht vom Autor kommt: die Antwort des Lernenden, die Lösung. */
export interface MapOverlay { readonly shape: MapShape; readonly tone: 'answer' | 'solution' }

/** `full` (2026-12-26): a map in its own window (`PlaceLink.tsx`) — high, and moved directly, like the map of a question. */
export type MapSize = 'normal' | 'tall' | 'full';
/** The map stands (`ready`), or it cannot (and says why itself). */
export type MapState = 'ready' | 'webgl' | 'style';

/** Je Adresse der Stil einmal geholt (alle Karten einer Seite teilen ihn). */
const STYLES = new Map<string, Promise<StyleSpecification>>();
const styleOf = (url: string): Promise<StyleSpecification> => {
  let p = STYLES.get(url);
  if (p === undefined) {
    p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<StyleSpecification>; });
    p.catch(() => STYLES.delete(url));
    STYLES.set(url, p);
  }
  return p;
};

/** MapLibre will [Länge, Breite]. */
const ll = (p: LatLon): [number, number] => [p[1], p[0]];
const box = (b: Box): [[number, number], [number, number]] => [ll(b[0]), ll(b[1])];

/** Die Flächen und Linien als GeoJSON (Kreise als Vieleck). */
function features(shapes: readonly { readonly shape: MapShape; readonly tone: string }[]): GeoJSON.FeatureCollection {
  const out: GeoJSON.Feature[] = [];
  for (const { shape: s, tone } of shapes) {
    if (s.kind === 'circle') out.push({ type: 'Feature', properties: { tone }, geometry: { type: 'Polygon', coordinates: [circlePoints(s.at, s.r).map(ll)] } });
    else if (s.kind === 'region') out.push({ type: 'Feature', properties: { tone }, geometry: { type: 'Polygon', coordinates: [[...s.points, s.points[0]].map(ll)] } });
    else if (s.kind === 'line') out.push({ type: 'Feature', properties: { tone }, geometry: { type: 'LineString', coordinates: s.points.map(ll) } });
  }
  return { type: 'FeatureCollection', features: out };
}

/** Die Farbe eines Tons aus den Farben der App (Kanvas kennt keine CSS-Variablen). */
const cssColour = (name: string, fallback: string): string => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v === '' ? fallback : v;
};

export default function VectorMap({ spec, overlays = [], pick, onPick, size = 'normal', onState }: {
  spec: MapSpec;
  overlays?: readonly MapOverlay[];
  /** Der gewählte Ort (eine Frage „Pokaż na mapie"). */
  pick?: LatLon | null;
  /** Antippen wählt einen Ort; fehlt es: nur ansehen. */
  onPick?: (at: LatLon) => void;
  size?: MapSize;
  onState?: (state: MapState) => void;
}) {
  const t = useT();
  const dark = useDark();
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const pickMarker = useRef<Marker | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const [failed, setFailed] = useState<'webgl' | 'style' | null>(null);
  const [ready, setReady] = useState(false);
  const key = JSON.stringify(spec);
  const tell = useRef(onState);
  tell.current = onState;
  useEffect(() => { if (failed !== null) tell.current?.(failed); else if (ready) tell.current?.('ready'); }, [failed, ready]);

  /* Die Karte: einmal je Beschreibung und Licht. */
  useEffect(() => {
    const el = host.current;
    if (el === null) return undefined;
    let alive = true;
    setReady(false);
    setFailed(null);
    void styleOf(MAP_STYLE_URL(spec.style, dark)).then((raw) => {
      if (!alive) return;
      const style = localiseNames(filterStyle(raw as StyleSpecification & { layers: StyleSpecification['layers'] }, spec.layers), t.lang) as StyleSpecification;
      const [minZoom, maxZoom] = spec.zoom ?? [0, 19];
      const start = spec.view !== null && 'center' in spec.view ? { center: ll(spec.view.center), zoom: Math.max(minZoom, Math.min(maxZoom, spec.view.zoom)) } : null;
      const frame = spec.view !== null && 'bounds' in spec.view ? spec.view.bounds : spec.area ?? shapesBox(spec.shapes);
      let m: MlMap;
      try {
        m = new maplibregl.Map({
          container: el, style, minZoom, maxZoom,
          ...(start ?? (frame === null ? { center: [0, 20] as [number, number], zoom: Math.max(minZoom, 1) } : { bounds: box(frame), fitBoundsOptions: { padding: 24, maxZoom } })),
          ...(spec.area === null ? {} : { maxBounds: box(spec.area) }),
          dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
          attributionControl: { compact: true },
          locale: {
            'NavigationControl.ZoomIn': t('visuals.map.zoomIn'), 'NavigationControl.ZoomOut': t('visuals.map.zoomOut'),
            'AttributionControl.ToggleAttribution': t('visuals.map.credits'), 'CooperativeGesturesHandler.WindowsHelpText': t('visuals.map.ctrlZoom'),
            'CooperativeGesturesHandler.MacHelpText': t('visuals.map.cmdZoom'), 'CooperativeGesturesHandler.MobileHelpText': t('visuals.map.twoFingers')
          },
          /* In einem Text scrollt die Seite weiter, gezoomt wird mit Strg/zwei Fingern; in einer Frage greift die Karte direkt. */
          ...(pickRef.current === undefined && size !== 'full' ? { cooperativeGestures: true } : {})
        });
      } catch {
        setFailed('webgl'); // i18n-ignore (ein Zustand, keine Anzeige)
        return;
      }
      m.touchZoomRotate.disableRotation();
      m.keyboard.disableRotation();
      if (spec.zoom === null || spec.zoom[0] !== spec.zoom[1]) m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      m.on('load', () => {
        if (!alive) return;
        const accent = cssColour('--wk-accent', '#7a5a2e');
        const ok = cssColour('--wk-ok', '#2f8f4e');
        m.addSource('cg-shapes', { type: 'geojson', data: features(spec.shapes.map((shape) => ({ shape, tone: 'author' }))) });
        m.addSource('cg-over', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        for (const src of ['cg-shapes', 'cg-over']) {
          m.addLayer({ id: `${src}-fill`, type: 'fill', source: src, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['match', ['get', 'tone'], 'solution', ok, accent], 'fill-opacity': 0.2 } });
          m.addLayer({ id: `${src}-line`, type: 'line', source: src, paint: { 'line-color': ['match', ['get', 'tone'], 'solution', ok, accent], 'line-width': 2.5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
        }
        setReady(true);
      });
      m.on('click', (e) => { pickRef.current?.([e.lngLat.lat, e.lngLat.lng]); });
      m.on('error', () => undefined);
      map.current = m;
    }, () => { if (alive) setFailed('style'); }); // i18n-ignore (ein Zustand, keine Anzeige)
    return () => {
      alive = false;
      for (const x of markers.current) x.remove();
      markers.current = [];
      pickMarker.current?.remove();
      pickMarker.current = null;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- neu nur mit einer anderen Beschreibung oder einem anderen Licht
  }, [key, dark, t.lang]);

  /* Nadeln und Punkte (des Autors und der Überlagerung) als Marken mit Beschriftung; Flächen und Linien der Überlagerung. */
  useEffect(() => {
    const m = map.current;
    if (m === null || !ready) return;
    for (const x of markers.current) x.remove();
    markers.current = [];
    const points = [...spec.shapes.map((shape) => ({ shape, tone: 'author' as const })), ...overlays];
    for (const { shape: s, tone } of points) {
      if (s.kind !== 'pin' && s.kind !== 'dot') continue;
      const el = document.createElement('div');
      el.className = `vm-mark is-${s.kind} is-${tone}`;
      if (s.label !== '') { const span = document.createElement('span'); span.className = 'vm-label'; span.textContent = s.label; el.appendChild(span); }
      markers.current.push(new maplibregl.Marker({ element: el, anchor: s.kind === 'pin' ? 'bottom' : 'center' }).setLngLat(ll(s.at)).addTo(m));
    }
    const over = m.getSource('cg-over');
    if (over !== undefined && 'setData' in over) (over as GeoJSONSource).setData(features(overlays));
  }, [ready, overlays, spec.shapes]);

  /* Der gewählte Ort. */
  useEffect(() => {
    const m = map.current;
    if (m === null || !ready) return;
    if (pick === null || pick === undefined) { pickMarker.current?.remove(); pickMarker.current = null; return; }
    if (pickMarker.current === null) {
      const el = document.createElement('div');
      el.className = 'vm-mark is-pin is-answer';
      pickMarker.current = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(ll(pick)).addTo(m);
    } else pickMarker.current.setLngLat(ll(pick));
  }, [ready, pick]);

  return (
    <div className={`vm-host is-${size}${onPick === undefined ? '' : ' is-pick'}`} data-map-ready={ready ? '1' : '0'} data-map-layers={spec.layers.join(',')}>
      {spec.title !== '' && <p className="vm-title">{spec.title}</p>}
      <div ref={host} className="vm-canvas" role="application" aria-label={spec.title !== '' ? spec.title : t('visuals.map.label')} />
      {failed !== null && <p className="vm-failed" role="status">{failed === 'webgl' ? t('visuals.map.noWebgl') : t('visuals.map.noStyle')}</p>}
      {spec.source !== '' && <p className="vm-source">{spec.source}</p>}
    </div>
  );
}
