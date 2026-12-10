/**
 * 2026-12-06 — DIE LAGE EINES RYSUNEK, OHNE BROWSER (`pages/motion/drawingLayout.ts`, `axesLayout.ts`, MCP `check_drawing`):
 *
 *   1. Achsen: die Titel AUSSERHALB der Fläche (x unter den Zahlen, y über der Fläche), Platz dafür im SVG (viewBox).
 *   2. Ein schlecht gelegtes Bild: Texte übereinander, ein Text auf einem Achsentitel, über den Rand, eine Kurve über den Rahmen
 *      (bei den Anfangswerten und beim Maximum des Schiebers) — alles gefunden, mit Stelle und Werten.
 *   3. Zu viel Bedienung für ein Telefon; eine Folie mit Bedienung und langem Text.
 *   4. Drei gute Bilder (Schieber, eine Simulation, die einmal läuft, laufende Zeit): auf allen drei Geräten ohne Problem.
 *   5. Die Beispiele der App (liveExamples.ts): gelegt, ohne zu werfen; die Zahl der Probleme je Beispiel steht im Bericht.
 *   6. Der Import: ein Schritt „show" mit einem schlechten Bild und langem Text gibt Warnungen, die Folie und Werte nennen;
 *      die guten Bilder geben keine.
 *
 *   node scripts/app-drawing-layout-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-drawing-layout-'));
const entry = join(workspace, 'entry.ts');
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}pages/motion/drawingLayout';
export * from '${app}pages/motion/axesLayout';
export { LIVE_EXAMPLES } from '${app}pages/motion/liveExamples';
export { BUILTINS, THING_BUILTINS, SETS, RELATIONS, reservedNameHits } from '${app}pages/motion/liveModel';
export { liveDescription } from '${app}pages/motion/liveText';
export { memoryBase } from '${app}cogita/memoryBase';
export { planImport } from '${app}cogita/json';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });

let failures = 0;
let passes = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passes += 1; return; }
  failures += 1;
  console.error(`FAIL ${name}${detail === '' ? '' : `\n     ${detail}`}`);
};

/* -- Die Bilder ---------------------------------------------------------------------------------------------------- */

/** Schieber: eine Welle, Amplitude und Wellenlänge. */
export const SLIDERS = {
  size: [340, 250],
  vars: [
    { name: 'A', value: 1, min: 0.2, max: 1.5, step: 0.1, unit: 'm', label: 'Amplitude A' },
    { name: 'lam', value: 4, min: 1, max: 8, step: 0.5, unit: 'm', label: 'Wavelength λ' }
  ],
  controls: [{ type: 'slider', var: 'A' }, { type: 'slider', var: 'lam' }],
  elements: [
    {
      type: 'frame', x: 40, y: 34, w: 284, h: 170, view: [0, -2, 10, 2], axes: { x: 'x [m]', y: 'y [m]' }, clip: true,
      children: [{ type: 'plot', fn: 'A*sin(2*pi*u/lam)', from: 0, to: 10, samples: 120, stroke: 'accent', width: 3 }]
    },
    { type: 'text', x: 324, y: 14, anchor: 'end', size: 13, text: 'λ = {lam} m', fill: 'muted' }
  ]
};

/** Eine Simulation, die einmal läuft: ein Wurf, er hält beim Aufschlag. */
export const SIM_ONCE = {
  size: [340, 250],
  vars: [{ name: 'kat', value: 45, min: 15, max: 75, step: 5, unit: '°', label: 'Angle' }, { name: 'g', value: 9.81 }],
  let: [{ name: 'vx0', value: '8*cos(rad(kat))' }, { name: 'vy0', value: '8*sin(rad(kat))' }],
  sim: {
    state: [
      { name: 'x', value: 0, rate: 'vx' }, { name: 'y', value: 0, rate: 'vy' },
      { name: 'vx', value: 'vx0', rate: 0 }, { name: 'vy', value: 'vy0', rate: '-g' }
    ],
    events: [{ when: 'y < 0 && vy < 0', set: { y: 0, vx: 0, vy: 0 }, stop: true, say: 'Range: {x} m' }],
    auto: true, dt: 0.005
  },
  controls: [{ type: 'slider', var: 'kat' }, { type: 'button', label: 'Throw', do: 'run' }, { type: 'button', label: 'Again', do: 'reset' }],
  elements: [
    {
      type: 'frame', x: 40, y: 34, w: 284, h: 170, view: [0, 0, 7, 4.2], axes: { x: 'x [m]', y: 'y [m]' }, clip: true,
      children: [
        { type: 'trace', fx: 'x', fy: 'y', stroke: 'accent', width: 2 },
        { type: 'circle', x: '=x', y: '=y', r: 6, fill: 'accent' }
      ]
    },
    { type: 'text', x: 324, y: 14, anchor: 'end', size: 13, text: 't = {t} s', fill: 'muted' }
  ]
};

/** Laufende Zeit: eine Welle, die wandert (`time`), ohne Bedienung. */
export const TIME = {
  size: [340, 250],
  elements: [
    {
      type: 'frame', x: 40, y: 34, w: 284, h: 170, view: [0, -1.5, 6.3, 1.5], axes: { x: 'x [rad]', y: 'y' }, clip: true,
      children: [
        { type: 'plot', fn: 'sin(u - time)', from: 0, to: 6.3, samples: 100, stroke: 'accent', width: 3 },
        { type: 'circle', x: 3.14, y: '=sin(3.14 - time)', r: 7, fill: 'ink' }
      ]
    },
    { type: 'text', x: 324, y: 14, anchor: 'end', size: 13, text: 'y = sin(x − time)', fill: 'muted' }
  ]
};

/** Schlecht gelegt: Texte übereinander, ein Text auf dem Titel der y-Achse, einer über den Rand, eine Kurve ohne clip über den Rahmen. */
const BAD = {
  size: [300, 200],
  vars: [{ name: 'k', value: 0.8, min: 0, max: 5, step: 0.1 }],
  controls: [{ type: 'slider', var: 'k' }],
  elements: [
    {
      type: 'frame', x: 40, y: 30, w: 250, h: 130, view: [0, 0, 5, 5], axes: { x: 'time t [s]', y: 'distance s [m]' },
      children: [{ type: 'plot', fn: 'k*u', from: 0, to: 5, stroke: 'accent', width: 3 }]
    },
    { type: 'text', x: 60, y: 18, anchor: 'start', size: 12, text: 'Distance chart' },
    { type: 'text', x: 160, y: 100, size: 14, text: 'Uniform motion' },
    { type: 'text', x: 160, y: 106, size: 14, text: 'v = {k} m/s' },
    { type: 'text', x: 290, y: 190, anchor: 'start', size: 12, text: 'end' }
  ]
};

/* == 1. Achsen ===================================================================================================== */
{
  const rect = { x: 40, y: 34, w: 284, h: 170 };
  const lay = M.axesLayout(rect, [0, -2, 10, 2], { x: 'x [m]', y: 'y [m]', grid: false });
  const xt = lay.texts.find((t) => t.kind === 'title' && t.axis === 'x');
  const yt = lay.texts.find((t) => t.kind === 'title' && t.axis === 'y');
  const xb = M.textBox(xt);
  const yb = M.textBox(yt);
  check('x title stands below the plot area', xb.y >= rect.y + rect.h, JSON.stringify(xb));
  check('y title stands above the plot area', yb.y + yb.h <= rect.y, JSON.stringify(yb));
  check('axis font at least 12 units', lay.fontSize >= 12, String(lay.fontSize));
  /* x-Achse unten: die Zahlen darunter, der Titel unter den Zahlen. */
  const low = M.axesLayout(rect, [0, 0, 7, 4.2], { x: 'x [m]', y: 'y [m]', grid: false });
  const nums = low.texts.filter((t) => t.kind === 'tick' && t.axis === 'x').map(M.textBox);
  const title = M.textBox(low.texts.find((t) => t.kind === 'title' && t.axis === 'x'));
  check('x title below the x numbers', nums.every((n) => title.y >= n.y + n.h), JSON.stringify({ title, nums: nums[0] }));
  const bounds = M.axesBounds({ x: 0, y: 0, w: 280, h: 150 }, M.axesLayout({ x: 0, y: 0, w: 280, h: 150 }, [0, 0, 10, 10], { x: 't', y: 'v', grid: true }));
  check('a frame at the edge: its labels reach beyond the drawing (the viewBox grows by that)', bounds.x < 0 && bounds.y < 0 && bounds.y + bounds.h > 150, JSON.stringify(bounds));
  const r = M.layoutDrawing({ size: [280, 150], elements: [{ type: 'frame', x: 0, y: 0, w: 280, h: 150, view: [0, 0, 10, 10], axes: { x: 't', y: 'v' } }] }, { devices: ['phone'] });
  check('… and layoutDrawing reports the grown viewBox', r.viewBox[0] < 0 && r.viewBox[1] < 0 && r.viewBox[3] > 150, JSON.stringify(r.viewBox));
  check('… so nothing of the axes leaves the drawing', !r.problems.some((p) => p.code === 'element.outsideDrawing'), JSON.stringify(r.problems));
}

/* == 2. Ein schlecht gelegtes Bild ================================================================================== */
{
  const r = M.layoutDrawing(BAD, {});
  const codes = (code) => r.problems.filter((p) => p.code === code);
  check('two texts overlap — found', codes('text.overlap').some((p) => p.a.includes('Uniform motion') && p.b.includes('v = ')), JSON.stringify(r.problems.map((p) => p.message)));
  check('a text on an axis title — found', codes('text.axisTitle').some((p) => p.a.includes('Distance chart') && p.b.includes('distance s [m]')), JSON.stringify(codes('text.axisTitle')));
  check('a text beyond the edge — found', codes('element.outsideDrawing').some((p) => p.a.includes('end')), JSON.stringify(codes('element.outsideDrawing')));
  check('a curve beyond its unclipped frame — found, at the slider maximum', r.cases.some((c) => c.label === 'k = 5' && c.problems.some((p) => p.code === 'element.outsideFrame' && p.message.includes('k = 5'))),
    JSON.stringify(r.cases.map((c) => [c.label, c.problems.map((p) => p.code)])));
  check('… and not at the start (k = 0.8 stays inside)', !r.cases.find((c) => c.label === 'start').problems.some((p) => p.code === 'element.outsideFrame'));
  check('value sets: start, min and max of the slider', r.cases.map((c) => c.label).join('|') === 'start|k = 0|k = 5', r.cases.map((c) => c.label).join('|'));
  check('boxes: texts, ticks, titles, frame, drawing', ['text', 'tick', 'axisTitle', 'frame', 'drawing', 'plot'].every((k) => r.cases[0].boxes.some((b) => b.kind === k)));
  check('per device: phone, phone-landscape, desktop', r.devices.map((d) => d.device).join(',') === 'phone,phone-landscape,desktop');
  check('the message names the values', codes('text.overlap')[0]?.message.includes('start values') === true, codes('text.overlap')[0]?.message);
  const fixedK = M.layoutDrawing(BAD, { vars: { k: 3 }, devices: ['phone'] });
  check('vars: the start set uses the given value', fixedK.cases[0].problems.some((p) => p.code === 'element.outsideFrame' && p.message.includes('k = 3')), JSON.stringify(fixedK.cases[0].problems.map((p) => p.message)));
  check('vars: an unknown name is a note', M.layoutDrawing(BAD, { vars: { nope: 1 }, devices: [] }).notes.some((n) => n.includes('nope')));
  check('no drawing — an error, no throw', M.layoutDrawing('{"size": [10, 10]}').error !== undefined);
}

/* == 3. Telefon: zu viel Bedienung, langer Text ======================================================================== */
{
  const many = { ...SLIDERS, vars: Array.from({ length: 8 }, (_, i) => ({ name: `a${i}`, value: 1, min: 0, max: 2 })), controls: Array.from({ length: 8 }, (_, i) => ({ type: 'slider', var: `a${i}` })) };
  const r = M.layoutDrawing(many, { devices: ['phone'] });
  const p = r.problems.find((x) => x.code === 'controls.phone');
  check('eight sliders under a drawing on a phone — too many', p !== undefined, JSON.stringify(r.devices[0]));
  check('… one slider per row on a phone (11rem each, 316 px wide)', r.devices[0].controlRows === 8, String(r.devices[0].controlRows));
  const long = M.layoutDrawing(SLIDERS, { devices: ['phone'], slideWords: 85 });
  check('a slide with controls and 85 words — long text', long.problems.some((x) => x.code === 'slide.longText'));
  check('… 60 words are fine', !M.layoutDrawing(SLIDERS, { devices: ['phone'], slideWords: 60 }).problems.some((x) => x.code === 'slide.longText'));
  check('… a drawing without controls never warns about long text', !M.layoutDrawing(TIME, { devices: ['phone'], slideWords: 200 }).problems.some((x) => x.code === 'slide.longText'));
}

/* == 4. Die guten Bilder ============================================================================================ */
for (const [name, d] of Object.entries({ SLIDERS, SIM_ONCE, TIME })) {
  const r = M.layoutDrawing(d, {});
  check(`${name}: no problem on any device`, r.problems.length === 0, JSON.stringify(r.problems.map((p) => `${p.device ?? ''} ${p.message}`)));
  check(`${name}: no expression problems`, r.notes.length === 0, JSON.stringify(r.notes));
  const phone = r.devices.find((x) => x.device === 'phone');
  console.log(`${name}: phone ${phone.drawingPx.join('×')} px (1 unit = ${phone.unitPx} px, smallest text ${phone.smallestTextPx} px, ${phone.controls.length} controls in ${phone.controlRows} rows, panel ${phone.panelPx} px) · cases ${r.cases.map((c) => c.label).join(', ')}`);
}
{
  const r = M.layoutDrawing(SIM_ONCE, { devices: ['phone'] });
  const end = r.cases.find((c) => c.label === 'sim-end');
  check('SIM_ONCE: the simulation runs to its end (the ball lands)', end !== undefined && end.values.t > 1, JSON.stringify(end?.values));
  check('TIME: time = 1 and time = 3 are tested', M.layoutDrawing(TIME, { devices: [] }).cases.map((c) => c.label).join('|') === 'start|time = 1|time = 3');
}

/* == 5. Die Beispiele der App ======================================================================================= */
for (const ex of M.LIVE_EXAMPLES) {
  let r = null;
  try { r = M.layoutDrawing(ex.drawing, {}); } catch (e) { check(`liveExamples ${ex.key}: lays out`, false, String(e)); continue; }
  check(`liveExamples ${ex.key}: lays out`, r.error === undefined && r.cases.length > 0, r.error);
  check(`liveExamples ${ex.key}: the viewBox holds the drawing`, r.viewBox[0] <= 0 && r.viewBox[1] <= 0 && r.viewBox[2] >= r.size[0] && r.viewBox[3] >= r.size[1]);
  const phone = r.devices.find((x) => x.device === 'phone');
  if (process.argv.includes('--verbose')) for (const p of r.problems.filter((x) => x.code !== 'text.small')) console.log(`    ${p.message}`);
  console.log(`  example ${ex.key}: ${r.problems.length} layout problem(s) [${[...new Set(r.problems.map((p) => p.code))].join(', ')}], phone ${phone.drawingPx.join('×')} px, smallest text ${phone.smallestTextPx} px`);
}

/* == 6. Der Import ================================================================================================== */
{
  const words = Array.from({ length: 70 }, (_, i) => `word${i}`).join(' ');
  const doc = (drawing, text) => ({
    format: 'recreatio.cogita.course', version: 1, name: 'Layout',
    kinds: [{ ref: '@lay/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'markup' }] }],
    entities: [{ ref: '@lay/s1', kinds: ['@lay/slide'], data: { title: 'Waves', text } }],
    flows: [{ ref: '@lay/f', name: 'Waves flow', look: 'slides', start: 's1', graph: { nodes: [{ id: 's1', type: 'show', x: 0, y: 0, config: { of: '@lay/s1', drawing } }], edges: [] } }]
  });
  const empty = await M.memoryBase({ format: 'recreatio.cogita.course', version: 1, name: 'Empty', kinds: [{ ref: '@lay/other', name: 'Other', label: '{n}', fields: [{ key: 'n', label: 'N', type: 'line' }] }] });
  check('import: a memory base', empty.writer !== undefined, JSON.stringify(empty));
  const bad = M.planImport(empty.writer, doc(BAD, words));
  const said = (bad.warnings ?? []).filter((w) => w.includes('Waves (s1)'));
  check('import: the bad drawing on a slide gives warnings naming slide and flow', said.length >= 3 && said.every((w) => w.includes('Waves (s1)')), JSON.stringify(bad.warnings));
  check('import: … with the values where it happens', said.some((w) => w.includes('k = 5')) || said.some((w) => w.includes('start values')), JSON.stringify(said));
  check('import: … the long text with controls is said', said.some((w) => w.includes('71 words')), JSON.stringify(said));
  const good = M.planImport(empty.writer, doc(SLIDERS, 'Short text.'));
  check('import: a good drawing gives no layout warning', !(good.warnings ?? []).some((w) => w.includes('Waves (s1)')), JSON.stringify(good.warnings));
}

/* == 7. Eingebaute Namen (2026-12-10, name.builtin) ================================================================== */
{
  const clash = {
    size: [340, 250],
    vars: [{ name: 't', value: 1, min: 0, max: 2 }, { name: 'n', value: 3 }, { name: 'k', value: 1 }],
    let: [{ name: 'can', value: 'k*2' }, { name: 'depth', value: 'k' }],
    sim: { state: [{ name: 'held', value: 0, rate: 1 }, { name: 'x', value: 0, rate: 1 }], events: [{ when: 'x > 1', set: { tries: 1 }, stop: true }] },
    rules: [{ when: 'k > 5', set: { children: 1 } }],
    controls: [{ type: 'slider', var: 'k' }, { type: 'button', label: 'Go', set: { time: 0 } }],
    elements: [{ type: 'circle', x: 100, y: 100, r: 10, drag: { x: 'px' } }]
  };
  const r = M.layoutDrawing(clash, { devices: ['phone'], maxBoxes: 0 });
  const named = r.problems.filter((p) => p.code === 'name.builtin');
  const has = (name, where) => named.some((p) => p.a === name && p.at === where);
  check('name.builtin: vars t and n', has('t', 'vars[0].name') && has('n', 'vars[1].name'), JSON.stringify(named.map((p) => [p.a, p.at])));
  check('name.builtin: let can and depth (thing names)', has('can', 'let[0].name') && has('depth', 'let[1].name'));
  check('name.builtin: sim.state held', has('held', 'sim.state[0].name'));
  check('name.builtin: assignments (events, rules, buttons) and drag', has('tries', 'sim.events[0].set') && has('children', 'rules[0].set') && has('time', 'controls[1].set') && has('px', 'elements[0].drag.x'),
    JSON.stringify(named.map((p) => [p.a, p.at])));
  check('name.builtin: own names are not reported', !named.some((p) => ['k', 'x'].includes(p.a)));
  const tMsg = named.find((p) => p.a === 't')?.message ?? '';
  check('name.builtin: the message says what it collides with and suggests a new name', tMsg.includes('simulation time') && tMsg.includes('„t1”') && tMsg.includes('built-in'), tMsg);
  const canMsg = named.find((p) => p.a === 'can')?.message ?? '';
  check('name.builtin: a thing name outside a world says „unknown name”', canMsg.includes('unknown name') && canMsg.includes('world'), canMsg);
  check('name.builtin: the report is not ok', r.ok === false);
  check('name.builtin: first among the import warnings', M.layoutWarnings(r, { slide: false })[0]?.includes('built-in') === true, M.layoutWarnings(r, { slide: false })[0]);
  check('name.builtin: a clean drawing has none', !M.layoutDrawing(SIM_ONCE, { devices: [] }).problems.some((p) => p.code === 'name.builtin'));
  check('name.builtin: a world kind with a prop named index', M.reservedNameHits({ world: { kinds: [{ name: 'b', props: [{ name: 'index' }], state: [{ name: 'step' }] }] } }).map((h) => `${h.name}@${h.where}`).join('|') === 'index@world.kinds[0].props[0].name|step@world.kinds[0].state[0].name');
  /* Die Liste in den Texten für die KI kommt aus denselben Konstanten — und grafiki-AI.md nennt jeden Namen. */
  const words = M.liveDescription();
  check('liveDescription lists every reserved name', [...M.BUILTINS, ...M.THING_BUILTINS, ...M.SETS, ...M.RELATIONS].every((n) => words.includes(`"${n}"`)), '');
  const { readFile } = await import('node:fs/promises');
  const guide = await readFile(new URL('../../templates/cogita/grafiki-AI.md', import.meta.url), 'utf8');
  const line = guide.split('\n').find((l) => l.includes('name.builtin') && l.includes('isroot')) ?? '';
  const missing = [...M.BUILTINS, ...M.THING_BUILTINS, ...M.SETS, ...M.RELATIONS].filter((n) => !line.includes(`\`${n}\``));
  check('grafiki-AI.md: the reserved-names line names every reserved name', line !== '' && missing.length === 0, `missing: ${missing.join(', ')}`);
  /* Eine Welt: dieselbe Kollision, die Meldung ohne „unbekannt". */
  const inWorld = M.layoutDrawing({ ...clash, world: { kinds: [{ name: 'b', props: [{ name: 'm', value: 1 }] }], things: [{ id: 'b1', kind: 'b' }] } }, { devices: [] });
  const canWorld = inWorld.problems.find((p) => p.code === 'name.builtin' && p.a === 'can')?.message ?? '';
  check('name.builtin: with a world the thing name is the thing\'s own value', canWorld.includes('every thing') && !canWorld.includes('unknown name'), canWorld);
}

/* == 8. Simulationen, die ein Knopf startet; jeder Knopf gedrückt; höchstens MAX_CASES (2026-12-10) ====================== */
{
  /* Ohne „Start" hält `until` sie nach einem Schritt an (t = 0,005) — so sah check_drawing bisher nichts. */
  const started = (controls) => ({
    size: [340, 250],
    vars: [{ name: 'go', value: 0 }, { name: 'm', value: 1, min: 1, max: 3, step: 1 }],
    sim: { state: [{ name: 'x', value: 0, rate: 2 }], until: 'go == 0 || x > 6', dt: 0.005 },
    controls,
    elements: [{ type: 'frame', x: 40, y: 34, w: 284, h: 170, view: [0, 0, 8, 4], clip: true, children: [{ type: 'circle', x: '=x', y: 2, r: '=6*m' }] },
      { type: 'text', x: 324, y: 14, anchor: 'end', size: 13, text: 'x = {fmt(x, 1)}' }]
  });
  const button = M.layoutDrawing(started([{ type: 'button', label: 'Start', set: { go: 1 } }, { type: 'button', label: 'Heavier', set: { m: 'm + 1' } }]), { devices: ['phone'] });
  const labels = button.cases.map((c) => c.label);
  check('button-started: start, middle and end of the simulation', ['sim-start', 'sim-half', 'sim-end'].every((l) => labels.includes(l)), labels.join('|'));
  const end = button.cases.find((c) => c.label === 'sim-end');
  check('button-started: the start button is pressed — the run reaches x > 6 (t ≈ 3 s)', end !== undefined && end.values.t > 2.9, JSON.stringify(end?.values));
  check('button-started: sim-start is shortly after the start', (button.cases.find((c) => c.label === 'sim-start')?.values.t ?? 0) > 0.1);
  const pressed = button.cases.find((c) => c.label === 'press: Heavier');
  check('every button that sets values: one case, pressed', pressed !== undefined && pressed.values.m === 2, JSON.stringify(pressed?.values));
  check('… the start button has no separate press case', !labels.includes('press: Start'), labels.join('|'));
  const toggle = M.layoutDrawing(started([{ type: 'toggle', var: 'go', label: 'Motor' }]), { devices: [] });
  check('toggle-started: the toggle is switched on, the run reaches its end', (toggle.cases.find((c) => c.label === 'sim-end')?.values.t ?? 0) > 2.9, JSON.stringify(toggle.cases.map((c) => [c.label, c.values])));
  check('toggle: both states are cases (start = off, go = 1 = on)', toggle.cases.some((c) => c.label === 'go = 1'), toggle.cases.map((c) => c.label).join('|'));
  /* Ein Bild zum Vermuten steht still, bis „Sprawdź": die Prüfung lässt es los. */
  const held = M.layoutDrawing({ ...SIM_ONCE, predict: true }, { devices: [] });
  check('predict: the simulation is released and runs to its end', (held.cases.find((c) => c.label === 'sim-end')?.values.t ?? 0) > 1, JSON.stringify(held.cases.map((c) => [c.label, c.values])));
  /* Eine Schleife: bei t = 1 s und 3 s. */
  const loop = M.layoutDrawing({ ...SIM_ONCE, sim: { ...SIM_ONCE.sim, events: [], loop: true, until: 't > 5' } }, { devices: [] });
  check('loop: cases at t = 1 and 3 s', ['sim-1s', 'sim-3s'].every((l) => loop.cases.some((c) => c.label === l)), loop.cases.map((c) => `${c.label}:${JSON.stringify(c.values)}`).join('|'));
  /* Höchstens MAX_CASES, und eine Notiz nennt, was fehlt. */
  const many = { ...SIM_ONCE, vars: [...SIM_ONCE.vars, ...Array.from({ length: 14 }, (_, i) => ({ name: `a${i}`, value: 1, min: 0, max: 2 }))],
    controls: [...SIM_ONCE.controls, ...Array.from({ length: 10 }, (_, i) => ({ type: 'slider', var: `a${i}` }))] };
  const capped = M.layoutDrawing(many, { devices: [] });
  check(`at most ${M.MAX_CASES} value sets`, capped.cases.length === M.MAX_CASES, String(capped.cases.length));
  check('… the sim cases are kept, the slider ends are cut', ['sim-start', 'sim-half', 'sim-end'].every((l) => capped.cases.some((c) => c.label === l)));
  check('… and a note says so', capped.notes.some((n) => n.includes('left out')), JSON.stringify(capped.notes));
  /* Die Vorschau des Imports (quick) läuft keine Simulation. */
  check('quick: no simulation cases', !M.layoutDrawing(started([{ type: 'button', label: 'Start', set: { go: 1 } }]), { devices: [], quick: true }).cases.some((c) => c.label.startsWith('sim-')));
}

/* == 9. Der Import: ein eingebauter Name ist eine Warnung von check_import ================================================ */
{
  const doc = {
    format: 'recreatio.cogita.course', version: 1, name: 'Names',
    kinds: [{ ref: '@nm/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }] }],
    entities: [{ ref: '@nm/s1', kinds: ['@nm/slide'], data: { title: 'Clock' } }],
    flows: [{ ref: '@nm/f', name: 'Clock flow', look: 'slides', start: 's1', graph: { nodes: [{ id: 's1', type: 'show', x: 0, y: 0, config: { of: '@nm/s1', drawing: { ...SLIDERS, vars: [...SLIDERS.vars, { name: 'time', value: 2 }] } } }], edges: [] } }]
  };
  const empty = await M.memoryBase({ format: 'recreatio.cogita.course', version: 1, name: 'Empty2', kinds: [{ ref: '@nm/other', name: 'Other', label: '{n}', fields: [{ key: 'n', label: 'N', type: 'line' }] }] });
  const plan = M.planImport(empty.writer, doc);
  check('import: a built-in name in a slide drawing is a warning naming the slide', (plan.warnings ?? []).some((w) => w.includes('Clock (s1)') && w.includes('„time”') && w.includes('built-in')), JSON.stringify(plan.warnings));
}

console.log(failures === 0 ? `app-drawing-layout-check: ${passes} checks passed` : `app-drawing-layout-check: ${failures} failed, ${passes} passed`);
process.exit(failures === 0 ? 0 : 1);
