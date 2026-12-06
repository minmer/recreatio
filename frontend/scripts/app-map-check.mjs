/**
 * 2026-12-06 — KARTEN AUS OPENFREEMAP (`src/app/ui/geo/mapSpec.ts`), ohne Browser und ohne Netz:
 *   1. der Zaun ```map: Blick (Mitte @ Zoom, Rahmen), Bereich, Zoom, Ebenen (Vorgabe ohne Namen, names, -x, all, none), Formen mit
 *      Beschriftungen (auch mit Ziffer am Anfang), Warnungen (Dezimalkomma, Ort ausserhalb der Erde, unbekannte Zeile/Ebene, Blick
 *      ausserhalb des Bereichs);
 *   2. der Schlüssel "map" einer Frage: als Text und als JSON, dieselbe Beschreibung;
 *   3. die Ebenen des Stils: jede Ebene von OpenFreeMap (positron, liberty) in ihrer Gruppe; ohne Namen keine Beschriftung;
 *   4. die Karte als Text (Suche) nennt nie Koordinaten; die Frage trägt ihre Karte, der Import behält sie und warnt.
 *
 *   node scripts/app-map-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-map-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}ui/geo/mapSpec';
export { readVisual, visualPlain, visualTemplate } from '${app}library/visual';
export { memoryBase } from '${app}cogita/memoryBase';
export { exportCourse } from '${app}cogita/json';
`);
await build({ entryPoints: { e: join(workspace, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == 1. Der Zaun =============================================================================================================== */
const fence = [
  'view: 53.49, 20.10 @ 9',
  'area: 56, 28 .. 47, 9',
  'zoom: 5..12',
  'layers: water, land, borders, places',
  'style: color',
  'pin: 53.4875, 20.0944 Grunwald',
  'dot: 54.03, 19.03',
  'pin: 50.06, 19.94 1410 Kraków',
  'circle: 53.49, 20.09, 3 km Pole bitwy',
  'region: 53.5, 20.0; 53.6, 20.2; 53.4, 20.3 Obóz',
  'line: 52.23, 21.01; 53.49, 20.09 Marsz',
  'source: OpenStreetMap'
].join('\n');
const r = M.readMapText('Grunwald 1410', fence);
const s = r.spec;
check('fence: view centre @ zoom, the area normalised (south-west .. north-east), zoom range, style', [s.view, s.area, s.zoom, s.style, s.title, s.source], [{ center: [53.49, 20.1], zoom: 9 }, [[47, 9], [56, 28]], [5, 12], 'color', 'Grunwald 1410', 'OpenStreetMap']);
check('fence: layers as listed (in the fixed order)', s.layers, ['water', 'land', 'borders', 'places']);
check('fence: shapes with labels — a label may start with a digit; circle radius in km → metres', s.shapes.map((x) => [x.kind, x.label, x.r ?? null]), [['pin', 'Grunwald', null], ['dot', '', null], ['pin', '1410 Kraków', null], ['circle', 'Pole bitwy', 3000], ['region', 'Obóz', null], ['line', 'Marsz', null]]);
check('fence: no warnings for a correct map', r.warnings, []);
const frame = M.readMapText('', 'view: 49, 14 .. 55, 24.5');
check('fence: a frame as the start view', frame.spec.view, { bounds: [[49, 14], [55, 24.5]] });
check('fence: without layers — everything except names (the map never names the place by itself)', M.readMapText('', 'view: 50, 20 @ 6').spec.layers, ['water', 'relief', 'land', 'borders', 'roads', 'railways', 'buildings']);
check('fence: "names" adds all names; "-roads" alone removes from the default; "none" then "water"; "all"', [
  M.readMapText('', 'layers: water, names').spec.layers, M.readMapText('', 'layers: -roads, -railways').spec.layers,
  M.readMapText('', 'layers: none, water').spec.layers, M.readMapText('', 'layers: all').spec.layers.length
], [['water', 'places', 'waterNames', 'roadNames', 'poi'], ['water', 'relief', 'land', 'borders', 'buildings'], ['water'], 11]);
check('fence: Polish and German keys and layer names work', M.readMapText('', 'widok: 50, 20 @ 6\nwarstwy: woda, granice, miasta\npinezka: 50, 20 Kraków').spec.layers, ['water', 'borders', 'places']);
check('fence: a fixed zoom', M.readMapText('', 'zoom: 7').spec.zoom, [7, 7]);
const bad = M.readMapText('', ['pin: 53,49, 20,10 Grunwald', 'dot: 95, 20', 'circle: 50, 20 Bez promienia', 'region: 50, 20; 51, 21', 'bla bla', 'layers: water, rivers2', 'area: 47, 9 .. 49, 12', 'view: 53, 20 @ 8'].join('\n'));
const w = bad.warnings.join(' | ');
check('fence warnings: decimal comma, not on Earth, circle without radius, region with two points, unknown line and layer, view outside the area',
  [/decimal comma/.test(w), /95, 20 is not a place/.test(w), /needs a radius/.test(w), /at least three points/.test(w), /“bla bla” is not understood/.test(w), /unknown layer “rivers2”/.test(w), /starts outside the area/.test(w)], [true, true, true, true, true, true, true]);

/* == 2. Der Schlüssel "map" ===================================================================================================== */
const json = M.readMap({
  view: { center: [53.49, 20.1], zoom: 9 }, area: [[56, 28], [47, 9]], zoom: [5, 12], layers: ['water', 'land', 'borders', 'places'], style: 'color',
  shapes: [{ pin: [53.4875, 20.0944], label: 'Grunwald' }, { dot: [54.03, 19.03] }, { pin: [50.06, 19.94], label: '1410 Kraków' }, { circle: [53.49, 20.09], r: 3000, label: 'Pole bitwy' },
    { region: [[53.5, 20], [53.6, 20.2], [53.4, 20.3]], label: 'Obóz' }, { line: [[52.23, 21.01], [53.49, 20.09]], label: 'Marsz' }],
  title: 'Grunwald 1410', source: 'OpenStreetMap'
});
check('"map" as JSON gives the same description as the fence', json.spec, s);
check('"map" as text is the fence language', M.readMap(fence).spec.shapes.length, 6);
check('"map": no key, empty → no map; unknown key and a bad view warn', [M.readMap(undefined).spec, M.readMap('').spec, M.readMap({ foo: 1, view: [1, 2] }).warnings.length], [null, null, 2]);

/* == 3. Die Ebenen des Stils ===================================================================================================== */
/* Die Ebenen von OpenFreeMap (positron und liberty, Stand 2026-12-06): Kennung, Art, Quellebene. */
const L = (id, type, src) => ({ id, type, ...(src === undefined ? {} : { 'source-layer': src }) });
const style = {
  version: 8, layers: [
    L('background', 'background'), { id: 'ne2_shaded', type: 'raster', source: 'ne2_shaded' }, L('park', 'fill', 'park'), L('water', 'fill', 'water'), L('landcover_wood', 'fill', 'landcover'),
    L('landuse_residential', 'fill', 'landuse'), L('waterway', 'line', 'waterway'), L('building', 'fill', 'building'), L('highway_major_inner', 'line', 'transportation'),
    L('railway', 'line', 'transportation'), L('railway_transit', 'line', 'transportation'), L('aeroway-runway', 'line', 'aeroway'), L('boundary_2', 'line', 'boundary'),
    L('waterway_line_label', 'symbol', 'waterway'), L('water_name_point_label', 'symbol', 'water_name'), L('highway-name-major', 'symbol', 'transportation_name'),
    L('road_shield', 'symbol', 'transportation'), L('airport', 'symbol', 'aerodrome_label'), L('poi_r1', 'symbol', 'poi'), L('label_city', 'symbol', 'place'), L('label_country_1', 'symbol', 'place')
  ]
};
check('style layers fall into their groups', style.layers.map((l) => M.layerGroup(l)), [null, 'relief', 'land', 'water', 'land', 'land', 'water', 'buildings', 'roads', 'railways', 'railways', 'roads', 'borders', 'waterNames', 'waterNames', 'roadNames', 'roadNames', 'poi', 'poi', 'places', 'places']);
const kept = (layers) => M.filterStyle(style, layers).layers.map((l) => l.id);
check('default layers: no symbol (no name) at all, the background always', [kept(M.DEFAULT_LAYERS).some((id) => style.layers.find((l) => l.id === id).type === 'symbol'), kept(M.DEFAULT_LAYERS).includes('background'), kept([]).join(',')], [false, true, 'background']);
check('only water and place names', kept(['water', 'places']), ['background', 'water', 'waterway', 'label_city', 'label_country_1']);
check('the style addresses (OpenFreeMap, no key): plain light/dark, color', [M.MAP_STYLE_URL('plain', false), M.MAP_STYLE_URL('plain', true), M.MAP_STYLE_URL('color', false)],
  ['https://tiles.openfreemap.org/styles/positron', 'https://tiles.openfreemap.org/styles/dark', 'https://tiles.openfreemap.org/styles/liberty']);
const circle = M.circlePoints([50, 20], 1000);
check('a circle as a polygon: closed, the right size (1 km ≈ 0.009° latitude)', [circle.length, circle[0][0] === circle[64][0], Math.abs(Math.max(...circle.map((p) => p[0])) - 50 - 0.008993) < 1e-4], [65, true, true]);

/* == 4. Text, Frage, Import ========================================================================================================== */
const plain = M.visualPlain('map', 'Grunwald 1410', fence);
check('the map as text (search, excerpts): title and labels, never coordinates', [plain.includes('Grunwald 1410'), plain.includes('Pole bitwy'), /\d+\.\d+/.test(plain)], [true, true, false]);
check('"mapa" and "karte" are the map fence too; the template reads without warnings', [M.readVisual('mapa', '', 'view: 50, 20 @ 6').visual?.kind, M.readVisual('karte', '', 'view: 50, 20 @ 6').visual?.kind, M.readVisual('map', '', M.visualTemplate('map').split('\n').slice(1, -1).join('\n')).warnings], ['map', 'map', []]);

const doc = {
  format: 'recreatio.cogita.course',
  entities: [
    { ref: '@g/gdzie', kind: 'question', data: { form: 'point', prompt: 'Pokaż Grunwald.', place: { lat: 53.4875, lon: 20.0944 }, radius: 5000, map: { view: { center: [52, 19.5], zoom: 5 }, area: [[48, 13], [56, 25]], zoom: [5, 10], layers: ['water', 'borders'] } } },
    { ref: '@g/co', kind: 'question', data: { form: 'one', prompt: 'Co to za miasto?', options: ['Kraków', 'Gdańsk'], correct: [0], map: 'view: 50.06, 19.94 @ 6\nzoom: 6\ndot: 50.06, 19.94' } },
    { ref: '@g/zle', kind: 'question', data: { form: 'one', prompt: 'Źle?', options: ['a', 'b'], correct: [0], map: 'view: 53,49, 20,10 @ 6' } }
  ]
};
const made = await M.memoryBase(doc);
if ('error' in made) throw new Error(made.error);
const cards = (await made.lib.cards()).cards;
const cardOf = (ref) => cards.find((c) => c.question === made.lib.byImportRef(ref).id);
check('question "point": the card carries its map (view, area, zoom, layers), the target stays the place', [cardOf('g/gdzie').map.view, cardOf('g/gdzie').map.area, cardOf('g/gdzie').map.layers, cardOf('g/gdzie').answer.target], [{ center: [52, 19.5], zoom: 5 }, [[48, 13], [56, 25]], ['water', 'borders'], { lat: 53.4875, lon: 20.0944, r: 5000 }]);
check('question "one" with a map (text form): fixed zoom, a dot, no names', [cardOf('g/co').map.zoom, cardOf('g/co').map.shapes[0].kind, cardOf('g/co').map.layers.includes('places')], [[6, 6], 'dot', false]);
check('the import warns about a broken map of a question', made.warnings.some((x) => /Question “Źle\?”: map — .*decimal comma/.test(x)), true);
const out = M.exportCourse(made.lib, 'g');
check('export keeps "map" as written (object and text)', [out.entities.find((e) => e.ref === '@g/gdzie').data.map.zoom, typeof out.entities.find((e) => e.ref === '@g/co').data.map], [[5, 10], 'string']);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
