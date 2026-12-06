/**
 * 2026-12-06 (Eigentümer: „OpenFreeMap; in der Frage, auf der Folie, überall, wo die Karte steht: welcher Teil der Karte zugänglich ist,
 * welche Ebenen zu sehen sind, ein gewählter Ort oder ein Teil der Karte markiert, und der Blick am Anfang fest") — DIE BESCHREIBUNG
 * EINER KARTE, rein (ohne Oberfläche; gezeichnet in `VectorMap.tsx` mit MapLibre und den Vektorkacheln von OpenFreeMap; geprüft in
 * `scripts/app-map-check.mjs`).
 *
 * <b>Eine Sprache, zwei Schreibweisen.</b> Als Zaun im Zapis (Folien, Erklärungen, Texte — `library/visual.ts`, Art `map`) und als
 * Schlüssel `"map"` einer Frage (Text in derselben Sprache oder ein JSON-Objekt):
 * <code>
 *   ```map Bitwa pod Grunwaldem
 *   view: 53.49, 20.10 @ 9          der Blick am Anfang: Mitte @ Zoom (0 Welt … 18 Häuser) — oder ein Rahmen: 49, 14 .. 55, 24.5
 *   area: 47, 9 .. 56, 28           wie weit man schieben darf (Süd, West .. Nord, Ost); fehlt: überall
 *   zoom: 5..12                     wie weit man zoomen darf; eine Zahl: der Zoom steht fest
 *   layers: water, land, borders    die Ebenen (s. MAP_LAYERS; names = alle Namen; all; none); fehlt: alles ausser Namen
 *   style: plain                    plain (ruhig, hell/dunkel nach der App) · color (bunter, mit Relief)
 *   pin: 53.4875, 20.0944 Grunwald  eine Nadel mit Beschriftung · dot: … ein Punkt
 *   circle: 53.49, 20.09, 3 km Pole bitwy           ein Kreis (Halbmesser in m oder km)
 *   region: 53.5, 20.0; 53.6, 20.2; 53.4, 20.3 Obóz  eine Fläche (Punkte mit „;“)
 *   line: 52.23, 21.01; 53.49, 20.09 Marsz          eine Linie (ein Weg, eine Grenze)
 *   source: OpenStreetMap
 *   ```
 * </code>
 * Koordinaten in Grad, Breite zuerst, mit Punkt als Dezimalzeichen. JSON: {"view": {"center": [lat, lon], "zoom": z} | {"bounds":
 * [[s, w], [n, e]]}, "area": [[s, w], [n, e]], "zoom": [min, max] | z, "layers": [...], "style", "shapes": [{"pin" | "dot": [lat, lon],
 * "label"}, {"circle": [lat, lon], "r": Meter, "label"}, {"region" | "line": [[lat, lon], …], "label"}], "title", "source"}.
 */

import { t } from '../../core/i18n';

/** Die Ebenen, die ein Autor wählt (Gruppen der OpenMapTiles-Ebenen von OpenFreeMap). */
export const MAP_LAYERS = ['water', 'relief', 'land', 'borders', 'roads', 'railways', 'buildings', 'places', 'waterNames', 'roadNames', 'poi'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];
/** Die Namen auf der Karte — ohne sie verrät die Karte nichts. */
export const NAME_LAYERS: readonly MapLayer[] = ['places', 'waterNames', 'roadNames', 'poi'];
/** Ohne Angabe: alles ausser den Namen (eine Karte verrät nie von selbst, wie etwas heisst). */
export const DEFAULT_LAYERS: readonly MapLayer[] = MAP_LAYERS.filter((l) => !NAME_LAYERS.includes(l));

export type LatLon = readonly [number, number];
export type Box = readonly [LatLon, LatLon];

export type MapShape =
  | { readonly kind: 'pin' | 'dot'; readonly at: LatLon; readonly label: string }
  | { readonly kind: 'circle'; readonly at: LatLon; readonly r: number; readonly label: string }
  | { readonly kind: 'region' | 'line'; readonly points: readonly LatLon[]; readonly label: string };

export interface MapSpec {
  readonly title: string;
  readonly source: string;
  /** Der Blick am Anfang; `null`: der Rahmen von `area`, sonst der der Formen, sonst die Welt. */
  readonly view: { readonly center: LatLon; readonly zoom: number } | { readonly bounds: Box } | null;
  readonly area: Box | null;
  readonly zoom: readonly [number, number] | null;
  readonly layers: readonly MapLayer[];
  readonly style: 'plain' | 'color';
  readonly shapes: readonly MapShape[];
}

export interface ReadMap { readonly spec: MapSpec | null; readonly warnings: readonly string[] }

const MAX_SHAPES = 200;
const MAX_POINTS = 2000;

/* -- Kleine Leser ---------------------------------------------------------------------------------------------------- */

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const okLat = (v: number) => v >= -90 && v <= 90;
const okLon = (v: number) => v >= -180 && v <= 180;
const clampZoom = (z: number) => Math.max(0, Math.min(20, z));

/** Die Schlüssel (englisch; polnische und deutsche Namen gehen auch). */
const KEYS: Readonly<Record<string, string>> = {
  view: 'view', widok: 'view', ansicht: 'view', start: 'view',
  area: 'area', obszar: 'area', zakres: 'area', bereich: 'area', bounds: 'area',
  zoom: 'zoom', przybliżenie: 'zoom', przyblizenie: 'zoom', // i18n-ignore (Schreibweisen, keine Anzeige)
  layers: 'layers', warstwy: 'layers', ebenen: 'layers', layer: 'layers',
  style: 'style', styl: 'style', stil: 'style',
  pin: 'pin', pinezka: 'pin', nadel: 'pin', marker: 'pin',
  dot: 'dot', punkt: 'dot', point: 'dot',
  circle: 'circle', koło: 'circle', kolo: 'circle', okrąg: 'circle', kreis: 'circle', // i18n-ignore (Schreibweisen, keine Anzeige)
  region: 'region', polygon: 'region', obszarek: 'region', fläche: 'region', flaeche: 'region', // i18n-ignore (Schreibweisen, keine Anzeige)
  line: 'line', linia: 'line', linie: 'line', route: 'line', trasa: 'line',
  title: 'title', tytuł: 'title', tytul: 'title', titel: 'title', // i18n-ignore (Schreibweisen, keine Anzeige)
  source: 'source', źródło: 'source', zrodlo: 'source', quelle: 'source' // i18n-ignore (Schreibweisen, keine Anzeige)
};

/** Die Namen der Ebenen (auch polnisch und deutsch). */
const LAYER_NAMES: Readonly<Record<string, readonly MapLayer[] | 'all' | 'none'>> = {
  water: ['water'], woda: ['water'], wasser: ['water'], rivers: ['water'], rzeki: ['water'], flüsse: ['water'], // i18n-ignore (Schreibweisen, keine Anzeige)
  relief: ['relief'], rzeźba: ['relief'], rzezba: ['relief'], terrain: ['relief'], teren: ['relief'], // i18n-ignore (Schreibweisen, keine Anzeige)
  land: ['land'], ląd: ['land'], lad: ['land'], landcover: ['land'], lasy: ['land'], forests: ['land'], // i18n-ignore (Schreibweisen, keine Anzeige)
  borders: ['borders'], granice: ['borders'], grenzen: ['borders'], boundaries: ['borders'],
  roads: ['roads'], drogi: ['roads'], straßen: ['roads'], strassen: ['roads'], // i18n-ignore (Schreibweisen, keine Anzeige)
  railways: ['railways'], railway: ['railways'], koleje: ['railways'], kolej: ['railways'], bahn: ['railways'],
  buildings: ['buildings'], budynki: ['buildings'], gebäude: ['buildings'], gebaeude: ['buildings'], // i18n-ignore (Schreibweisen, keine Anzeige)
  places: ['places'], miejscowości: ['places'], miejscowosci: ['places'], orte: ['places'], cities: ['places'], miasta: ['places'], // i18n-ignore (Schreibweisen, keine Anzeige)
  waternames: ['waterNames'], nazwywód: ['waterNames'], nazwywod: ['waterNames'], gewässernamen: ['waterNames'], // i18n-ignore (Schreibweisen, keine Anzeige)
  roadnames: ['roadNames'], nazwydróg: ['roadNames'], nazwydrog: ['roadNames'], straßennamen: ['roadNames'], // i18n-ignore (Schreibweisen, keine Anzeige)
  poi: ['poi'], obiekty: ['poi'],
  names: NAME_LAYERS, nazwy: NAME_LAYERS, namen: NAME_LAYERS, labels: NAME_LAYERS,
  all: 'all', wszystko: 'all', alle: 'all', none: 'none', nic: 'none', keine: 'none'
};

/** `53.49, 20.10` — eine Breite und eine Länge (`null`: keine, mit Warnung). */
function latLon(lat: number, lon: number, where: string, warnings: string[]): LatLon | null {
  if (!okLat(lat) || !okLon(lon)) { warnings.push(t('visuals.warn.map.coord', { where, lat, lon })); return null; }
  return [lat, lon];
}

/** Höchstens `k` Zahlen am Anfang eines Textes (Dezimalpunkt), getrennt durch Komma oder Leerraum; der Rest ist Text (eine Beschriftung). */
function leadingNumbers(text: string, k = 2): { nums: number[]; rest: string } {
  const nums: number[] = [];
  let rest = text;
  while (nums.length < k) {
    const m = /^\s*([-−]?\d+(?:\.\d+)?)(?![\d.])\s*,?\s*/.exec(rest);
    if (m === null) break;
    nums.push(Number(m[1].replace('−', '-')));
    rest = rest.slice(m[0].length);
  }
  return { nums, rest: rest.trim() };
}

/** `53,49, 20,10` — ein Dezimalkomma (dann wären es vier Zahlen): gemeldet, denn so stünde der Ort woanders. */
const decimalComma = (text: string): boolean => /^\s*[-−]?\d+,\d+\s*,/.test(text);

/** `49, 14 .. 55, 24.5` — ein Rahmen (Süd, West .. Nord, Ost; die Reihenfolge der Ecken ist gleich). */
function boxOf(text: string, where: string, warnings: string[]): Box | null {
  const parts = text.split(/\.\.|–|—/);
  if (parts.length !== 2) { warnings.push(t('visuals.warn.map.box', { where })); return null; }
  const a = leadingNumbers(parts[0]).nums;
  const b = leadingNumbers(parts[1]).nums;
  if (a.length !== 2 || b.length !== 2) { warnings.push(t('visuals.warn.map.box', { where })); return null; }
  const p = latLon(a[0], a[1], where, warnings);
  const q = latLon(b[0], b[1], where, warnings);
  return p === null || q === null ? null : normBox([p, q]);
}

const normBox = (b: Box): Box => [[Math.min(b[0][0], b[1][0]), Math.min(b[0][1], b[1][1])], [Math.max(b[0][0], b[1][0]), Math.max(b[0][1], b[1][1])]];

/**
 * Die Ebenen aus einer Liste (Text oder Array); `null`: keine Angabe. Namen ohne „-" werden gezeigt; nur „-name": die Vorgabe ohne sie
 * (`layers: -roads`); `all` alle, `none` keine, `names` alle Namen.
 */
function layersOf(raw: unknown, where: string, warnings: string[]): MapLayer[] | null {
  const words = (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : typeof raw === 'string' ? raw.split(/[,;\s]+/) : null)?.map((w) => w.trim()).filter((w) => w !== '');
  if (words === undefined) return null;
  const minus = (w: string) => w.startsWith('-') || w.startsWith('−');
  const out = new Set<MapLayer>(words.length > 0 && words.every(minus) ? DEFAULT_LAYERS : []);
  for (const w of words) {
    const key = (minus(w) ? w.slice(1) : w).toLowerCase().replace(/[\s_-]/g, '');
    const hit = LAYER_NAMES[key];
    if (hit === undefined) { warnings.push(t('visuals.warn.map.layer', { where, layer: w, list: [...MAP_LAYERS, 'names', 'all', 'none'].join(', ') })); continue; }
    const list = hit === 'all' ? MAP_LAYERS : hit === 'none' ? [] : hit;
    if (hit === 'none' && !minus(w)) { out.clear(); continue; }
    for (const l of list) { if (minus(w)) out.delete(l); else out.add(l); }
  }
  return MAP_LAYERS.filter((l) => out.has(l));
}

/** Ein Halbmesser: `3 km`, `500 m`, `1200` (Meter). */
function radiusOf(text: string): { r: number | null; rest: string } {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(km|m)?\b\s*(.*)$/i.exec(text);
  if (m === null) return { r: null, rest: text.trim() };
  const n = Number(m[1].replace(',', '.'));
  return { r: (m[2] ?? 'm').toLowerCase() === 'km' ? n * 1000 : n, rest: m[3].trim() };
}

/* -- Der Zaun (Text) --------------------------------------------------------------------------------------------------- */

/** Eine Karte aus Zeilen `schlüssel: wert` (der Zaun ```map oder der Text eines Schlüssels "map"). */
export function readMapText(title: string, body: string): ReadMap {
  const warnings: string[] = [];
  let view: MapSpec['view'] = null;
  let area: Box | null = null;
  let zoom: readonly [number, number] | null = null;
  let layers: MapLayer[] | null = null;
  let style: MapSpec['style'] = 'plain';
  let source = '';
  let name = title.trim();
  const shapes: MapShape[] = [];
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('//')) return;
    const where = t('visuals.warn.line', { n: i + 1 });
    const m = /^([A-Za-zżźćńółęąśŻŹĆĄŚĘŁÓŃäöüßÄÖÜ]+)\s*:\s*(.*)$/.exec(line);
    const key = m === null ? undefined : KEYS[m[1].toLowerCase()];
    if (m === null || key === undefined) { warnings.push(t('visuals.warn.map.unknownLine', { where, text: line.slice(0, 60) })); return; }
    const value = m[2].trim();
    if (key !== 'title' && key !== 'source' && value.split(/;|\.\./).some(decimalComma)) warnings.push(t('visuals.warn.map.comma', { where }));
    switch (key) {
      case 'title': name = value; break;
      case 'source': source = value; break;
      case 'style': style = /colou?r|kolor|farbe|bunt/i.test(value) ? 'color' : 'plain'; break;
      case 'layers': layers = layersOf(value, where, warnings); break;
      case 'area': area = boxOf(value, where, warnings); break;
      case 'zoom': {
        const r = /^\s*(\d+(?:\.\d+)?)\s*(?:\.\.|–|-)\s*(\d+(?:\.\d+)?)\s*$/.exec(value);
        if (r !== null) zoom = [clampZoom(Math.min(+r[1], +r[2])), clampZoom(Math.max(+r[1], +r[2]))];
        else if (finite(Number(value)) && value !== '') zoom = [clampZoom(+value), clampZoom(+value)];
        else warnings.push(t('visuals.warn.map.zoom', { where }));
        break;
      }
      case 'view': {
        if (value.includes('..')) { const b = boxOf(value, where, warnings); if (b !== null) view = { bounds: b }; break; }
        const [at, z] = value.split('@');
        const n = leadingNumbers(at ?? '').nums;
        const zz = Number((z ?? '').trim());
        if (n.length !== 2 || z === undefined || !finite(zz)) { warnings.push(t('visuals.warn.map.view', { where })); break; }
        const c = latLon(n[0], n[1], where, warnings);
        if (c !== null) view = { center: c, zoom: clampZoom(zz) };
        break;
      }
      case 'pin': case 'dot': case 'circle': {
        const { nums, rest } = leadingNumbers(value);
        if (nums.length < 2) { warnings.push(t('visuals.warn.map.shape', { where })); break; }
        const at = latLon(nums[0], nums[1], where, warnings);
        if (at === null) break;
        if (key === 'circle') {
          /* Nach dem Ort der Halbmesser: „3 km“, „500 m“, „1200“ (Meter). */
          const r0 = radiusOf(rest);
          if (r0.r === null || !(r0.r > 0)) { warnings.push(t('visuals.warn.map.radius', { where })); break; }
          shapes.push({ kind: 'circle', at, r: r0.r, label: r0.rest });
        } else shapes.push({ kind: key, at, label: rest });
        break;
      }
      case 'region': case 'line': {
        const pieces = value.split(';');
        const points: LatLon[] = [];
        let label = '';
        pieces.forEach((p, k) => {
          const { nums, rest } = leadingNumbers(p);
          if (nums.length >= 2) { const at = latLon(nums[0], nums[1], where, warnings); if (at !== null) points.push(at); }
          if (k === pieces.length - 1) label = rest;
        });
        if (points.length < (key === 'region' ? 3 : 2)) { warnings.push(t(key === 'region' ? 'visuals.warn.map.region' : 'visuals.warn.map.line', { where })); break; }
        shapes.push({ kind: key, points: points.slice(0, MAX_POINTS), label });
        break;
      }
      default: break;
    }
  });
  return finish({ title: name, source, view, area, zoom, layers: layers ?? DEFAULT_LAYERS, style, shapes }, warnings);
}

/* -- JSON (Schlüssel "map" einer Frage) ------------------------------------------------------------------------------ */

const pairOf = (v: unknown): [number, number] | null => (Array.isArray(v) && v.length === 2 && finite(v[0]) && finite(v[1]) ? [v[0], v[1]] : null);

/** Eine Karte aus dem Schlüssel "map": ein Text (dieselbe Sprache wie der Zaun) oder ein Objekt. `null`: keine Karte. */
export function readMap(raw: unknown): ReadMap {
  if (raw === undefined || raw === null || raw === '') return { spec: null, warnings: [] };
  if (typeof raw === 'string') return readMapText('', raw);
  if (typeof raw !== 'object' || Array.isArray(raw)) return { spec: null, warnings: [t('visuals.warn.map.notObject')] };
  const d = raw as Record<string, unknown>;
  const warnings: string[] = [];
  const where = t('visuals.warn.map.json');
  const boxJson = (v: unknown, key: string): Box | null => {
    if (v === undefined) return null;
    const a = Array.isArray(v) ? pairOf(v[0]) : null;
    const b = Array.isArray(v) ? pairOf(v[1]) : null;
    if (a === null || b === null) { warnings.push(t('visuals.warn.map.boxJson', { key })); return null; }
    const p = latLon(a[0], a[1], where, warnings);
    const q = latLon(b[0], b[1], where, warnings);
    return p === null || q === null ? null : normBox([p, q]);
  };
  let view: MapSpec['view'] = null;
  if (typeof d.view === 'object' && d.view !== null && !Array.isArray(d.view)) {
    const v = d.view as Record<string, unknown>;
    const c = pairOf(v.center);
    if (c !== null && finite(v.zoom)) { const at = latLon(c[0], c[1], where, warnings); if (at !== null) view = { center: at, zoom: clampZoom(v.zoom) }; }
    else if (v.bounds !== undefined) { const b = boxJson(v.bounds, 'view.bounds'); if (b !== null) view = { bounds: b }; }
    else warnings.push(t('visuals.warn.map.viewJson'));
  } else if (d.view !== undefined) warnings.push(t('visuals.warn.map.viewJson'));
  const zoom = Array.isArray(d.zoom) && finite(d.zoom[0]) && finite(d.zoom[1]) ? [clampZoom(Math.min(d.zoom[0], d.zoom[1])), clampZoom(Math.max(d.zoom[0], d.zoom[1]))] as const
    : finite(d.zoom) ? [clampZoom(d.zoom), clampZoom(d.zoom)] as const : null;
  if (d.zoom !== undefined && zoom === null) warnings.push(t('visuals.warn.map.zoom', { where }));
  const shapes: MapShape[] = [];
  for (const s of Array.isArray(d.shapes) ? d.shapes : []) {
    if (typeof s !== 'object' || s === null) continue;
    const o = s as Record<string, unknown>;
    const label = typeof o.label === 'string' ? o.label : '';
    const one = (k: 'pin' | 'dot' | 'circle'): LatLon | null => { const p = pairOf(o[k]); return p === null ? null : latLon(p[0], p[1], where, warnings); };
    if (o.pin !== undefined) { const at = one('pin'); if (at !== null) shapes.push({ kind: 'pin', at, label }); }
    else if (o.dot !== undefined) { const at = one('dot'); if (at !== null) shapes.push({ kind: 'dot', at, label }); }
    else if (o.circle !== undefined) {
      const at = one('circle');
      if (at === null) continue;
      if (!finite(o.r) || o.r <= 0) { warnings.push(t('visuals.warn.map.radius', { where })); continue; }
      shapes.push({ kind: 'circle', at, r: o.r, label });
    } else if (o.region !== undefined || o.line !== undefined) {
      const kind = o.region !== undefined ? 'region' : 'line';
      const pts = (Array.isArray(o[kind]) ? (o[kind] as unknown[]) : []).map(pairOf).filter((p): p is [number, number] => p !== null)
        .map((p) => latLon(p[0], p[1], where, warnings)).filter((p): p is LatLon => p !== null);
      if (pts.length < (kind === 'region' ? 3 : 2)) { warnings.push(t(kind === 'region' ? 'visuals.warn.map.region' : 'visuals.warn.map.line', { where })); continue; }
      shapes.push({ kind, points: pts.slice(0, MAX_POINTS), label });
    } else warnings.push(t('visuals.warn.map.shape', { where }));
  }
  const known = new Set(['view', 'area', 'zoom', 'layers', 'style', 'shapes', 'title', 'source']);
  for (const k of Object.keys(d)) if (!known.has(k)) warnings.push(t('visuals.warn.map.unknownKey', { key: k }));
  return finish({
    title: typeof d.title === 'string' ? d.title : '', source: typeof d.source === 'string' ? d.source : '',
    view, area: boxJson(d.area, 'area'), zoom, layers: layersOf(d.layers, where, warnings) ?? DEFAULT_LAYERS,
    style: d.style === 'color' ? 'color' : 'plain', shapes
  }, warnings);
}

/** Was für alle gilt: höchstens so viele Formen; ein Blick ausserhalb des Bereichs. */
function finish(spec: MapSpec, warnings: string[]): ReadMap {
  const shapes = spec.shapes.slice(0, MAX_SHAPES);
  if (spec.shapes.length > MAX_SHAPES) warnings.push(t('visuals.warn.map.tooMany', { max: MAX_SHAPES }));
  if (spec.area !== null && spec.view !== null && 'center' in spec.view && !inBox(spec.view.center, spec.area)) warnings.push(t('visuals.warn.map.viewOutside'));
  return { spec: { ...spec, shapes }, warnings };
}

export const inBox = (p: LatLon, b: Box): boolean => p[0] >= b[0][0] && p[0] <= b[1][0] && p[1] >= b[0][1] && p[1] <= b[1][1];

/** Der Rahmen aller Formen (`null`: keine). */
export function shapesBox(shapes: readonly MapShape[]): Box | null {
  const pts = shapes.flatMap((s) => ('at' in s ? [s.at] : s.points));
  if (pts.length === 0) return null;
  let s = 90, w = 180, n = -90, e = -180;
  for (const [lat, lon] of pts) { s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lon); e = Math.max(e, lon); }
  return [[s, w], [n, e]];
}

/** Die Karte als Text (Suche, Auszüge, Vorlesen): Titel und die Beschriftungen der Formen — nie Koordinaten. */
export function mapPlain(spec: MapSpec): string {
  return [spec.title, ...spec.shapes.map((s) => s.label).filter((x) => x !== '')].filter((x) => x !== '').join('\n');
}

/* -- Die Ebenen des Stils (OpenFreeMap / OpenMapTiles) -------------------------------------------------------------- */

interface StyleLayerLike { readonly id: string; readonly type: string; readonly source?: string; readonly 'source-layer'?: string }

/**
 * ZU WELCHER GRUPPE EINE EBENE DES STILS GEHÖRT — `null`: immer (der Hintergrund). Nach der Quellebene von OpenMapTiles: Wasser
 * (water, waterway), Relief (das Raster `ne2_shaded`), Land (landcover, landuse, park), Grenzen (boundary), Strassen und Bahn
 * (transportation — Bahn: Ebenen mit „rail"/„transit"), Gebäude, und die Namen (place, water_name + Beschriftung der Flüsse,
 * transportation_name + Schilder, poi + aerodrome_label).
 */
export function layerGroup(l: StyleLayerLike): MapLayer | null {
  const src = l['source-layer'] ?? '';
  if (l.type === 'background') return null;
  if (l.type === 'raster' || l.type === 'hillshade') return 'relief';
  if (l.type === 'symbol') {
    if (src === 'place') return 'places';
    if (src === 'water_name' || src === 'waterway') return 'waterNames';
    if (src === 'transportation_name' || src === 'transportation') return 'roadNames';
    return 'poi';
  }
  switch (src) {
    case 'water': case 'waterway': return 'water';
    case 'landcover': case 'landuse': case 'park': case 'mountain_peak': return 'land';
    case 'boundary': return 'borders';
    case 'building': return 'buildings';
    case 'transportation': return /rail|transit/.test(l.id) ? 'railways' : 'roads';
    case 'aeroway': return 'roads';
    default: return 'land';
  }
}

/** Der Stil nur mit den gewählten Ebenen (der Hintergrund bleibt immer). */
export function filterStyle<S extends { readonly layers: readonly StyleLayerLike[] }>(style: S, layers: readonly MapLayer[]): S {
  const keep = new Set(layers);
  return { ...style, layers: style.layers.filter((l) => { const g = layerGroup(l); return g === null || keep.has(g); }) };
}

/**
 * DIE NAMEN IN DER SPRACHE: jede Beschriftung, die einen Namen zeigt (nicht die Nummern der Strassen), nimmt `name:<lang>` (OpenMapTiles
 * trägt die Namen vieler Sprachen), sonst den Namen vor Ort — „Kraków", nicht „Krakow".
 */
export function localiseNames<S extends { readonly layers: readonly StyleLayerLike[] }>(style: S, lang: string): S {
  const field = ['coalesce', ['get', `name:${lang}`], ['get', 'name']];
  return {
    ...style,
    layers: style.layers.map((l) => {
      const layout = (l as { layout?: Record<string, unknown> }).layout;
      if (l.type !== 'symbol' || layout === undefined || layout['text-field'] === undefined) return l;
      const text = JSON.stringify(layout['text-field']);
      return text.includes('name') && !text.includes('ref') ? { ...l, layout: { ...layout, 'text-field': field } } : l;
    })
  };
}

/** Wo die Stile liegen (OpenFreeMap, ohne Schlüssel). */
export const MAP_STYLE_URL = (style: MapSpec['style'], dark: boolean): string =>
  `https://tiles.openfreemap.org/styles/${style === 'color' ? 'liberty' : dark ? 'dark' : 'positron'}`;

/** Ein Kreis als Fläche (64 Punkte), für die Zeichnung. */
export function circlePoints(at: LatLon, r: number, n = 64): LatLon[] {
  const out: LatLon[] = [];
  const dLat = (r / 6_371_000) * (180 / Math.PI);
  const dLon = dLat / Math.max(1e-6, Math.cos((at[0] * Math.PI) / 180));
  for (let i = 0; i <= n; i += 1) { const a = (2 * Math.PI * i) / n; out.push([at[0] + dLat * Math.sin(a), at[1] + dLon * Math.cos(a)]); }
  return out;
}

/** 2026-12-06 — eine Frage „Pokaż na mapie" ohne eigene Beschreibung: Polen und Umgebung, ohne Namen (wie bisher, nur ohne Namen). */
export const DEFAULT_POINT_MAP: MapSpec = { title: '', source: '', view: { center: [51.9, 19.1], zoom: 5 }, area: null, zoom: null, layers: DEFAULT_LAYERS, style: 'plain', shapes: [] };
