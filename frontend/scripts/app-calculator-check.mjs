/**
 * 2026-12-22 — THE CALCULATOR (WORKBENCH-ORDER.md §10, `src/app/cogita/calc/`), without a browser and without a database: every row of
 * the calculator's table (§12) and what the rows rest on.
 *
 *   1. the story 10.1 typed on the real hub (keys of a real keyboard): 2×π×70, ①×200, ②÷100, then 70 → 35 — every later line follows,
 *      the old values stay crossed out for a moment;
 *   2. a result put between two signs (inserted, linked), onto a number or onto another result (replaced, linked) — through the same
 *      drop targets the screen has (`data-calc-drop`); a circle refused with one sentence, nothing changes;
 *   3. a used line deleted: its value stays as a plain number; division by zero: the error in words at its line, the later ones wait
 *      for it, never NaN, and after the correction everything is right again;
 *   4. an answer field: it follows its line until it is checked, then it stays; typing cuts the link; the way is kept with the answer;
 *   5. numbers: `0,1 + 0,2`, `1,5 × 2` in Polish and `1.5 × 2` in English, sin 30 (degrees), log 1000, √2 squared, per cent;
 *   6. kept: the page loaded again, another device of the same account (the learner's progress — sealed as JSON — carries it), still linked;
 *   7. the rule and the key sets: nothing written / false / true / a key set, on question, lab, worksheet, base — the nearest wins;
 *   8. the import check: one line of advice for silent number questions, warnings when the keys do not fit;
 *   9. what package VERDICT reads (`calcLinesOf`, `calcLinesWith`);
 *  10. the import dialog of the app (`useImportReview`, drawn as the dialog draws it): the same advice, quiet under the warnings —
 *      never one of them, never blocking — in all three languages, and against the base it goes into (its settings, worksheets,
 *      key sets), as `check_import` asks against a base;
 *  11. the dock drawn: its action says the field's own word (`submitLabel`: "Ustaw" for a value on the bench, else "Sprawdź"); the
 *      function keys in pages of whole keys (`fnPages`: › ends a full page, ‹ begins the next, every key on exactly one page);
 *  12. nothing a learner built is lost: keepers form a stack (the innermost counts, closing it gives the outer store back), learner-less
 *      strips stay on the device (shown to others apart from the own ones), a strip read from a stale copy is replaced by the newer one
 *      while nothing was changed, the line being written survives a switch, a strip of a later format is never written over, and the
 *      strips have their own room in the batch (never pushing a bench out).
 *
 *   node scripts/app-calculator-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-calculator-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/calc/calcModel';
export * from '${app}cogita/calc/calcEdit';
export * from '${app}cogita/calc/calcRule';
export * from '${app}cogita/calc/calcStore';
export { calcAroundOf, calcImportNotes, keysUsedIn } from '${app}cogita/calc/calcCheck';
export { CalcHub, calcHub, calcShown } from '${app}cogita/calc/calcHub';
export { CalcDock } from '${app}cogita/calc/Calculator';
export { keeperOf, useCalcField } from '${app}cogita/calc/calcHost';
export { mergePosition, placesToSend, CALC_PREFIX } from '${app}cogita/learn';
export { tIn, withLang } from '${app}core/i18n';
export { useImportReview } from '${app}cogita/ImportReviewPanel';
export { CogitaLibrary } from '${app}cogita/store';
export { MemoryStore } from '${app}cogita/memoryBase';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
/* one device = one localStorage */
const storage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, get size() { return m.size; } };
};
const deviceA = storage();
const deviceB = storage();
globalThis.localStorage = deviceA;

const C = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const r2 = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
const NNBSP = '\u202F';

/* -- helpers: a hub with a field, as the screen would drive it --------------------------------------------------------------------- */

const SCHOOL = C.decideCalc([], true).keys;
/** A field as `useCalcField` registers it; `setText` draws it again (as React would). */
function field(hub, id, o = {}) {
  const reg = {
    id, key: o.key ?? `q-${id}`, name: o.name ?? `Pytanie ${id}`, keys: o.keys ?? SCHOOL, scope: o.scope ?? 'session:test', lang: o.lang ?? 'pl',
    text: '', locked: false, unit: '', bare: false, submit: null,
    setText: (s) => { reg.text = s; hub.update({ ...reg }); }
  };
  const off = hub.register({ ...reg });
  return { reg, off, lock: () => { reg.locked = true; hub.update({ ...reg }); } };
}
const type = (hub, text) => { for (const ch of Array.from(text)) hub.keyboard(ch, { ctrl: false, shift: false }); };
const enter = (hub) => hub.keyboard('Enter', { ctrl: false, shift: false });
const value = (hub, n) => hub.view().results.get(hub.view().strip.lines[n - 1].id).value;
const idOf = (hub, n) => hub.view().strip.lines[n - 1].id;
/** A drop target as the screen draws it (`data-calc-drop` and its attributes). */
const target = (attrs) => ({ getAttribute: (k) => (k in attrs ? String(attrs[k]) : null), hasAttribute: (k) => k in attrs });

/* == 1. the story 10.1 ============================================================================================================== */
{
  const hub = new C.CalcHub();
  const f = field(hub, 'f1', { name: 'Koło: obwód i pole' });
  type(hub, '2×π×70'); enter(hub);
  type(hub, '①×200'); enter(hub);
  type(hub, '②÷100'); enter(hub);
  const v = hub.view();
  assert.equal(v.strip.lines.length, 3);
  assert.deepEqual([r2(value(hub, 1), 2), r2(value(hub, 2), 1), r2(value(hub, 3), 2)], [439.82, 87964.6, 879.65]);
  assert.equal(C.fmtValue(value(hub, 2), 'en'), `87${NNBSP}964.5943`);
  assert.equal(C.fmtValue(value(hub, 1), 'pl'), '439,8229715');
  assert.deepEqual(v.strip.lines.map((l) => l.q), ['q-f1', 'q-f1', 'q-f1'], 'every line is written under the question that is served');
  assert.equal(v.strip.qs['q-f1'], 'Koło: obwód i pole');
  ok('story 10.1: 2×π×70, ①×200, ②÷100 → 439.82 · 87 964.6 · 879.65 (typed on a real keyboard, π from the key set)');

  hub.edit(idOf(hub, 1));
  hub.keyboard('Backspace', { ctrl: false, shift: false }); hub.keyboard('Backspace', { ctrl: false, shift: false });
  type(hub, '35'); enter(hub);
  assert.deepEqual([r2(value(hub, 1), 2), r2(value(hub, 2), 1), r2(value(hub, 3), 2)], [219.91, 43982.3, 439.82]);
  const flash = hub.view().flash;
  assert.deepEqual(Object.keys(flash).sort(), [idOf(hub, 1), idOf(hub, 2), idOf(hub, 3)].sort(), 'the three old values are crossed out for a moment');
  assert.equal(flash[idOf(hub, 1)], '439,8229715');
  ok('70 → 35 in ①: 439.82 · 87 964.6 · 879.65 become 219.91 · 43 982.3 · 439.82; the old values shown crossed out');
  f.off();
}

/* == 2. results put somewhere ======================================================================================================== */
{
  globalThis.localStorage = storage();
  const hub = new C.CalcHub();
  const f = field(hub, 'f2');
  type(hub, '2×π×70'); enter(hub);
  type(hub, '①×200'); enter(hub);
  type(hub, '②÷100'); enter(hub);
  const [l1, , l3] = [idOf(hub, 1), idOf(hub, 2), idOf(hub, 3)];

  /* into the line being written, between two signs: 2 × ( ① + 1 ) */
  type(hub, '2×(+1)');
  assert.equal(hub.dropOn(target({ 'data-calc-drop': 'draft', 'data-k': 3 }), { line: l1 }), true);
  assert.deepEqual(hub.view().draft.toks.map((x) => x.t === 'r' ? `r:${x.id}` : x.t === 'n' ? x.s : x.o ?? x.t), ['2', '*', '(', `r:${l1}`, '+', '1', ')']);
  enter(hub);
  assert.equal(r2(value(hub, 4), 2), r2(2 * (2 * Math.PI * 70 + 1), 2));
  /* into an older line, between two signs: line ⑤ "3 × ( + 2 )" gets ③ after the bracket */
  type(hub, '3×(+2)'); enter(hub);
  const l5 = idOf(hub, 5);
  hub.dropOn(target({ 'data-calc-drop': 'line', 'data-line': l5, 'data-k': 3 }), { line: l3 });
  assert.equal(r2(value(hub, 5), 2), r2(3 * (2 * Math.PI * 70 * 200 / 100 + 2), 2));
  /* both stay linked: ① corrected, ④ and ⑤ follow */
  hub.edit(l1); hub.keyboard('Backspace', { ctrl: false, shift: false }); hub.keyboard('Backspace', { ctrl: false, shift: false }); type(hub, '35'); enter(hub);
  assert.equal(r2(value(hub, 4), 2), r2(2 * (2 * Math.PI * 35 + 1), 2));
  assert.equal(r2(value(hub, 5), 2), r2(3 * (2 * Math.PI * 35 * 2 + 2), 2));
  ok('a result dropped between two signs (the line being written, an older line) is inserted and stays linked');

  /* onto a number, onto another result: replaced, linked */
  type(hub, '5+7'); enter(hub);
  const l6 = idOf(hub, 6);
  hub.dropOn(target({ 'data-calc-drop': 'line', 'data-line': l6, 'data-k': 2, 'data-replace': '' }), { line: l1 });
  assert.equal(hub.view().strip.lines[5].toks.length, 3);
  assert.equal(r2(value(hub, 6), 4), r2(5 + 2 * Math.PI * 35, 4));
  hub.dropOn(target({ 'data-calc-drop': 'line', 'data-line': l6, 'data-k': 2, 'data-replace': '' }), { line: l3 });
  assert.deepEqual(C.calcLinesOf(hub.view().strip, 'pl')[5].uses, [3]);
  assert.equal(r2(value(hub, 6), 4), r2(5 + 2 * Math.PI * 35 * 2, 4));
  /* a number from elsewhere (task data, notebook) is only a number */
  hub.dropOn(target({ 'data-calc-drop': 'line', 'data-line': l6, 'data-k': 0, 'data-replace': '' }), { value: 10 });
  assert.equal(r2(value(hub, 6), 4), r2(10 + 2 * Math.PI * 35 * 2, 4));
  ok('a result dropped onto a number or onto another result replaces it, linked; a number from elsewhere arrives as a number');

  /* ① takes ③ while ③ depends on ①: refused with one sentence, nothing changes */
  const before = hub.view().strip;
  hub.dropOn(target({ 'data-calc-drop': 'line', 'data-line': l1, 'data-k': 0, 'data-replace': '' }), { line: l3 });
  assert.equal(hub.view().strip, before, 'nothing changed');
  assert.equal(hub.view().say, 'calculator.say.circle');
  const sentence = C.tIn('pl', hub.view().say);
  assert.ok(/kółko/.test(sentence) && sentence.endsWith('.'), sentence);
  hub.dropOn(target({ 'data-calc-drop': 'line', 'data-line': l1, 'data-k': 0, 'data-replace': '' }), { line: l1 });
  assert.equal(hub.view().say, 'calculator.say.self');
  /* and while ① is being written anew, it cannot take ③ either */
  hub.edit(l1);
  hub.dropOn(target({ 'data-calc-drop': 'draft', 'data-k': 0 }), { line: l3 });
  assert.equal(hub.view().say, 'calculator.say.circle');
  assert.ok(!hub.view().draft.toks.some((x) => x.t === 'r'));
  hub.keyboard('Escape', { ctrl: false, shift: false });
  ok('① takes ③ while ③ depends on ①: refused with one sentence, nothing changes (also while ① is written anew)');

  /* undo / redo */
  const n = hub.view().strip.lines.length;
  type(hub, '1+1'); enter(hub);
  assert.equal(hub.view().strip.lines.length, n + 1);
  hub.keyboard('z', { ctrl: true, shift: false });
  assert.equal(hub.view().strip.lines.length, n);
  hub.keyboard('y', { ctrl: true, shift: false });
  assert.equal(hub.view().strip.lines.length, n + 1);
  /* arrow up through the lines, Enter puts the chosen result at the cursor */
  type(hub, '1+');
  hub.keyboard('ArrowUp', { ctrl: false, shift: false }); hub.keyboard('ArrowUp', { ctrl: false, shift: false });
  hub.keyboard('Enter', { ctrl: false, shift: false });
  const last = hub.view().draft.toks[hub.view().draft.toks.length - 1];
  assert.deepEqual(last, { t: 'r', id: hub.view().strip.lines[n - 1].id });
  ok('undo/redo (Ctrl+Z, Ctrl+Y); ↑ chooses a line, Enter puts its result where the cursor is');
  f.off();
}

/* == 3. deleted lines, division by zero ============================================================================================ */
{
  const ctx = { keys: SCHOOL.keys, constants: [], lang: 'pl' };
  let s = C.emptyStrip();
  const add = (text) => { const ids = s.lines.map((l) => l.id); const toks = C.readLineText(text, { ...ctx, lineOf: (n) => ids[n - 1] ?? null }); const r = C.addLine(s, toks, s.at + 1); s = r.strip; return r.id; };
  const l1 = add('2×π×70'); const l2 = add('①×200'); add('②÷100');
  const v2 = C.computeStrip(s, 'pl').get(l2).value;
  const gone = C.deleteLine(s, l1, s.at + 1);
  assert.equal(gone.lines.length, 2);
  assert.equal(gone.lines[0].toks[0].t, 'n');
  assert.equal(C.computeStrip(gone, 'pl').get(l2).value, v2, '② keeps its value');
  assert.deepEqual(C.calcLinesOf(gone, 'pl').map((x) => x.uses), [[], [1]]);
  ok('① deleted while ② uses it: ② keeps the value as a plain number (in full), ③ still uses ②');

  let z = C.emptyStrip();
  const addZ = (text) => { const ids = z.lines.map((l) => l.id); const r = C.addLine(z, C.readLineText(text, { ...ctx, lineOf: (n) => ids[n - 1] ?? null }), z.at + 1); z = r.strip; return r.id; };
  const z1 = addZ('70÷0'); addZ('①×200'); addZ('②÷100');
  const views = C.calcLinesOf(z, 'pl');
  assert.equal(views[0].error, 'Dzielenie przez zero');
  assert.equal(views[0].value, null);
  assert.equal(views[1].error, 'czeka na ①');
  assert.equal(views[2].error, 'czeka na ②');
  assert.ok(!JSON.stringify(views).includes('NaN') && !views.some((x) => Number.isNaN(x.value)));
  assert.equal(C.calcLinesOf(z, 'en')[0].error, 'Division by zero');
  assert.equal(C.fmtValue(Number.NaN, 'pl'), '–');
  const fixed = C.setLine(z, z1, C.readLineText('70÷2', ctx), z.at + 1);
  assert.deepEqual(C.calcLinesOf(fixed, 'pl').map((x) => [x.value, x.error]), [[35, null], [7000, null], [70, null]]);
  ok('① divides by zero: the error in words at ①, ② and ③ wait for it, never NaN; corrected — all right');

  /* errors in words, every kind */
  const err = (text) => { const st = C.addLine(C.emptyStrip(), C.readLineText(text, { keys: C.SHIPPED_KEY_SETS.get('science').keys, constants: [], lang: 'pl' }), 1).strip; return C.calcLinesOf(st, 'pl')[0].error; };
  assert.equal(err('2×'), 'Tu czegoś brakuje');
  assert.equal(err('2)'), 'Nawias zamykający bez otwierającego');
  assert.match(err('√(−4)') ?? '', /nie jest określone/);
  assert.match(err('log(0)') ?? '', /nie jest określone/);
  assert.equal(err('(2+3'), null, 'a missing closing bracket is closed at the end');
  assert.match(err('2 sinx') ?? '', /„x"|„sinx"/);
  ok('errors in words at their line: incomplete, a lone bracket, outside the domain, an unknown word; a missing ")" is closed');
}

/* == 4. an answer field ============================================================================================================== */
{
  globalThis.localStorage = storage();
  const hub = new C.CalcHub();
  const f = field(hub, 'ans', { key: 'koło', name: 'Pole koła', scope: 'lab:koło' });
  type(hub, '2×π×70'); enter(hub);
  type(hub, '①×200'); enter(hub);
  type(hub, '②÷100'); enter(hub);
  const l1 = idOf(hub, 1); const l3 = idOf(hub, 3);
  hub.dropOn(target({ 'data-calc-drop': 'field', 'data-field': 'ans' }), { line: l3 });
  assert.equal(f.reg.text, '879,645943');
  assert.equal(hub.view().links.get('ans'), l3);
  /* ① corrected BEFORE checking: the answer follows */
  hub.edit(l1); hub.keyboard('Backspace', { ctrl: false, shift: false }); hub.keyboard('Backspace', { ctrl: false, shift: false }); type(hub, '35'); enter(hub);
  assert.equal(f.reg.text, '439,8229715');
  /* checked: fixed, the way kept with the answer */
  f.lock();
  const way = hub.view().strip.ways['koło'];
  assert.ok(way !== undefined && way.n === 3 && way.lines.length === 3 && way.text === '439,8229715');
  assert.deepEqual(way.lines.map((x) => x.uses), [[], [1], [2]]);
  hub.edit(l1); hub.keyboard('Backspace', { ctrl: false, shift: false }); hub.keyboard('Backspace', { ctrl: false, shift: false }); type(hub, '10'); enter(hub);
  assert.equal(f.reg.text, '439,8229715', 'after checking the answer stays');
  ok('an answer field holding ③: ① corrected before checking — it follows; after — it stays; the way is kept beside the solution');

  /* typing cuts the link */
  const g = field(hub, 'typed', { key: 'drugie', scope: 'lab:koło' });
  hub.dropOn(target({ 'data-calc-drop': 'field', 'data-field': 'typed' }), { line: l3 });
  hub.cut('typed');
  hub.edit(l1); hub.keyboard('Backspace', { ctrl: false, shift: false }); hub.keyboard('Backspace', { ctrl: false, shift: false }); type(hub, '20'); enter(hub);
  assert.equal(g.reg.text, C.answerText(2 * Math.PI * 10 * 2, 'pl'));
  /* the answer slot over the strip: tapping a result while the cursor is in it, the keypad writes into it */
  hub.activate('typed'); hub.cursorTo('answer');
  hub.tap({ line: l1 });
  assert.equal(g.reg.text, C.answerText(2 * Math.PI * 20, 'pl'));
  hub.pad({ back: true });
  assert.equal(hub.view().links.has('typed'), false, 'the keypad in the answer slot cuts the link too');
  /* English: the decimal point; rounding is the learner's — the number arrives as displayed */
  assert.equal(C.answerText(1234567.891, 'en'), '1234567.891');
  assert.equal(C.answerText(-0.000123, 'pl'), '-0,000123');
  ok('typing (or the keypad) in the field cuts the link; a tap with the cursor in the answer slot links; the number arrives as displayed');
  g.off(); f.off();
}

/* == 5. numbers ====================================================================================================================== */
{
  const sci = C.SHIPPED_KEY_SETS.get('science').keys;
  const calc = (text, lang = 'pl', deg = true) => {
    const st = { ...C.addLine(C.emptyStrip(), C.readLineText(text, { keys: sci, constants: [], lang }), 1).strip, deg };
    return C.computeStrip(st, lang).values().next().value;
  };
  assert.equal(C.fmtValue(calc('0,1 + 0,2').value, 'pl'), '0,3');
  assert.equal(calc('1,5 × 2').value, 3);
  assert.equal(calc('1.5 × 2', 'en').value, 3);
  assert.equal(calc('1,5 × 2', 'en').value, 3, 'a comma outside a function is a decimal sign in English too');
  assert.equal(calc('sin 30').value, 0.5);
  assert.equal(calc('sin(30)').value, 0.5);
  assert.equal(C.fmtValue(calc('sin(30)', 'pl', false).value, 'pl'), '−0,9880316241');
  assert.equal(calc('log 1000').value, 3);
  assert.equal(C.fmtValue(calc('(√2)²').value, 'pl'), '2');
  assert.equal(calc('tg 45').value, 1, 'the Polish tg');
  assert.equal(calc('cos 90').value, 0);
  /* per cent, written out */
  const pct = calc('200 + 10%');
  assert.equal(pct.value, 220);
  assert.match(pct.reading ?? '', /200 \+ 10 % · 200/);
  assert.equal(calc('50%').value, 0.5);
  /* function arguments: ";" in de/pl, "," inside a function in English */
  assert.equal(calc('root(27;3)').value, 3);
  assert.equal(calc('root(27,3)', 'en').value, 3);
  assert.equal(calc('binom(5;2)').value, 10);
  /* large and small numbers */
  assert.equal(C.fmtValue(6.674e-11, 'pl'), '6,674 · 10⁻¹¹');
  assert.equal(C.readNumberText('6,674 · 10⁻¹¹', 'pl'), 6.674e-11);
  assert.equal(C.readNumberText('12,500', 'en'), 12500);
  assert.equal(C.readNumberText('12,5', 'pl'), 12.5);
  ok('0,1 + 0,2 = 0,3; 1,5 × 2 (pl) and 1.5 × 2 (en) = 3; sin 30° = 0.5; log 1000 = 3; (√2)² = 2; 200 + 10 % = 220 written out');

  /* a key the key set does not have is a word nobody knows */
  const basic = C.SHIPPED_KEY_SETS.get('basic').keys;
  const st = C.addLine(C.emptyStrip(), C.readLineText('sin 30', { keys: basic, constants: [], lang: 'pl' }), 1).strip;
  assert.match(C.calcLinesOf(st, 'pl')[0].error ?? '', /„sin"/);
  /* own constants travel with their unit */
  const g = { name: 'g', value: 9.81, unit: 'm/s²' };
  const withG = C.addLine(C.emptyStrip(), C.readLineText('2 × g', { keys: basic, constants: [g], lang: 'pl' }), 1).strip;
  assert.equal(C.computeStrip(withG, 'pl').values().next().value.value, 19.62);
  ok('only the keys of the key set can be typed (basic has no sin); own constants (g = 9.81 m/s²)');
}

/* == 6. kept: the page again, another device ========================================================================================== */
{
  /* the learner's progress on the server, as the sealed batch carries it (JSON) */
  let server = [];
  const learnerOn = () => {
    const positions = new Map(server.map((p) => [p.flow, p]));
    return {
      progress: { positions },
      keepPosition: async (pos) => { positions.set(pos.flow, C.mergePosition(positions.get(pos.flow), pos)); },
      sendPositions: async () => { server = JSON.parse(JSON.stringify(C.placesToSend([...positions.values()]))); }
    };
  };
  globalThis.localStorage = deviceA;
  const a = learnerOn();
  const hubA = new C.CalcHub();
  const offA = hubA.useStore(C.learnerCalc(a, 'acc1', 10_000));
  const fa = field(hubA, 'fa', { scope: 'lab:sheet1' });
  type(hubA, '2×π×70'); enter(hubA);
  type(hubA, '①×200'); enter(hubA);
  hubA.close(); /* closing sends it at once */
  assert.ok(server.some((p) => p.flow === `${C.CALC_PREFIX}lab:sheet1` && p.calc !== undefined));
  assert.ok(deviceA.getItem('cg-calc:acc1|lab:sheet1') !== null, 'the device keeps it at once');
  fa.off(); offA();

  /* the page loaded again on the same device */
  const hubA2 = new C.CalcHub();
  const off2 = hubA2.useStore(C.deviceCalc('acc1'));
  const fa2 = field(hubA2, 'fa2', { scope: 'lab:sheet1' });
  assert.equal(hubA2.view().strip.lines.length, 2);
  fa2.off(); off2();

  /* another device of the same account: nothing on it, the progress brings the lines — still linked */
  globalThis.localStorage = deviceB;
  const b = learnerOn();
  const hubB = new C.CalcHub();
  const offB = hubB.useStore(C.learnerCalc(b, 'acc1', 10_000));
  const fb = field(hubB, 'fb', { scope: 'lab:sheet1' });
  assert.equal(hubB.view().strip.lines.length, 2);
  assert.equal(r2(value(hubB, 2), 1), 87964.6);
  hubB.edit(idOf(hubB, 1)); hubB.keyboard('Backspace', { ctrl: false, shift: false }); hubB.keyboard('Backspace', { ctrl: false, shift: false }); type(hubB, '35'); enter(hubB);
  assert.equal(r2(value(hubB, 2), 1), 43982.3, '② still follows ① on the other device');
  /* another scope (outside the laboratory) is another strip */
  const fs2 = field(hubB, 'fs', { scope: 'session:base' });
  hubB.activate('fs');
  assert.equal(hubB.view().strip.lines.length, 0);
  hubB.activate('fb');
  assert.equal(hubB.view().strip.lines.length, 2);
  fs2.off(); fb.off(); offB();
  /* the younger strip counts: what device B wrote wins on device A */
  globalThis.localStorage = deviceA;
  const hubA3 = new C.CalcHub();
  const off3 = hubA3.useStore(C.learnerCalc(learnerOn(), 'acc1', 10_000));
  const fa3 = field(hubA3, 'fa3', { scope: 'lab:sheet1' });
  assert.equal(r2(value(hubA3, 1), 2), 219.91);
  fa3.off(); off3();
  /* a strip too large for its place is made smaller first: oldest lines go, nothing linked breaks */
  let big = C.emptyStrip();
  for (let i = 0; i < 900; i += 1) big = C.addLine(big, [{ t: 'n', s: String(i) }, { t: 'o', o: '+' }, { t: 'n', s: '1' }], i + 1).strip;
  const fitted = C.fitStrip(big, 8000);
  assert.ok(JSON.stringify(fitted).length <= 8000 && fitted.lines.length > 0 && fitted.lines.length < 900);
  ok('kept: the device at once; the progress carries it (sealed as JSON) — the page again, another device: the lines there, still linked; the younger wins');
}

/* == 7. the rule and the key sets ===================================================================================================== */
{
  const on = (layers, asks) => C.decideCalc(layers, asks).on;
  const asksNumber = C.cardAsksNumber({ form: 'number' });
  const asksGap = C.cardAsksNumber({ form: 'gap', accepted: ['12,5'] });
  const asksText = C.cardAsksNumber({ form: 'text', accepted: ['Kraków'] });
  const asksChoice = C.cardAsksNumber({ form: 'one' });
  assert.deepEqual([asksNumber, asksGap, asksText, asksChoice], [true, true, false, false]);
  assert.deepEqual([on([], asksNumber), on([], asksGap), on([], asksText), on([], asksChoice)], [true, true, false, false]);
  ok('nothing written: number question / gap with a number / text question / choice → button / button / no / no');

  assert.equal(on([{ level: 'question', calculator: false }], true), false);
  assert.equal(on([{ level: 'question', calculator: true }], false), true);
  ok('`false` on a number question → no button; `true` on a choice → button');

  const d = C.decideCalc([{ level: 'lab', calculator: 'school' }, { level: 'question', calculator: 'basic' }], true);
  assert.equal(d.on, true);
  assert.deepEqual(C.keysInOrder(d.keys.keys), ['sq', 'sqrt']);
  assert.equal(d.from, 'question');
  ok('"basic" on the question, "school" on its lab → the few keys of basic (the nearest wins, whatever the order written)');

  assert.equal(on([{ level: 'question' }, { level: 'lab', calculator: false }], true), false);
  assert.equal(on([{ level: 'lab', calculator: false }, { level: 'base', calculator: true }], true), false);
  assert.equal(on([{ level: 'worksheet', calculator: true }, { level: 'base', calculator: false }], false), true);
  ok('`false` on a lab, nothing on its number question → no button; worksheet before base');

  /* true takes the keys named further out; an object adds keys and constants; a world's own key set before the shipped one */
  const t1 = C.decideCalc([{ level: 'question', calculator: true }, { level: 'worksheet', calculator: 'science' }], true);
  assert.ok(t1.keys.keys.has('binom'));
  const t2 = C.decideCalc([{ level: 'question', calculator: { keys: 'basic', also: ['pi'], constants: [{ name: 'g', value: 9.81, unit: 'm/s²' }] } }], true);
  assert.deepEqual(C.keysInOrder(t2.keys.keys), ['sq', 'sqrt', 'pi']);
  assert.equal(t2.keys.constants[0].name, 'g');
  const own = { kind: 'calculator', ref: 'fizyka', name: { pl: 'Fizyka' }, keys: ['sq', 'sqrt', 'sin'], constants: [{ name: 'c', value: 299792458, unit: 'm/s' }] };
  const t3 = C.decideCalc([{ level: 'question', calculator: 'fizyka' }], true, (n) => (n === 'fizyka' ? own : null));
  assert.deepEqual(C.keysInOrder(t3.keys.keys), ['sq', 'sqrt', 'sin']);
  assert.equal(t3.keys.angle, 'deg');
  const t4 = C.decideCalc([{ level: 'question', calculator: 'nieznany' }], true);
  assert.equal(t4.missing, 'nieznany');
  assert.equal(t4.keys.ref, 'school');
  assert.deepEqual(C.SHIPPED_KEY_SET_DOCS.map((x) => x.ref), ['basic', 'school', 'science']);
  ok('`true` takes the keys named further out; { keys, also, constants }; a world\'s own key set (kind `calculator`); an unknown name → school');
}

/* == 8. the import check ============================================================================================================== */
{
  const q = (i, data) => ({ kind: 'question', ref: `@q${i}`, data: { prompt: `Pytanie ${i}`, ...data } });
  const silent = Array.from({ length: 12 }, (_, i) => q(i, { form: 'number', answers: ['12'] }));
  const notes = C.calcImportNotes({ format: 'knowledge-base', entities: [...silent, q(99, { form: 'one', options: ['a', 'b'] })] });
  assert.deepEqual(notes.advice, ['12 pytań prosi o liczbę i nie mówi, czy wolno użyć kalkulatora; mają go.']);
  assert.deepEqual(notes.warnings, []);
  const one = C.calcImportNotes({ entities: [q(1, { form: 'number', answers: ['3'] })] });
  assert.match(one.advice[0], /^1 pytanie prosi/);
  const said = C.calcImportNotes({ settings: [{ calculator: true }], entities: silent });
  assert.deepEqual(said.advice, [], 'the settings say it: no advice');

  const keys = C.calcImportNotes({
    kits: [{ kind: 'calculator', ref: 'mini', keys: ['sq', 'sqrt', 'kosinus'] }],
    worksheets: [{ ref: 'arkusz', calculator: 'basic' }],
    entities: [
      q(1, { form: 'number', answers: ['0,5'], calculator: 'basic', solution: 'sin(30) = 0,5' }),
      q(2, { form: 'number', answers: ['2'], owner: 'arkusz', let: { x: 'sqrt(4)', y: 'x^3' } }),
      q(3, { form: 'number', answers: ['2'], calculator: 'brak' }),
      q(4, { form: 'number', answers: ['2'], calculator: 'mini', solution: 'sqrt(4)' })
    ]
  });
  assert.equal(keys.advice.length, 0);
  assert.ok(keys.warnings.some((w) => /kosinus/.test(w)), 'a key nobody has');
  assert.ok(keys.warnings.some((w) => /Pytanie 1/.test(w) && /sin/.test(w) && /basic/.test(w)), 'sin without its key');
  assert.ok(keys.warnings.some((w) => /Pytanie 2/.test(w) && /pow/.test(w)), 'x^3 needs xʸ (the worksheet says basic)');
  assert.ok(keys.warnings.some((w) => /Pytanie 3/.test(w) && /brak/.test(w)), 'a key set the world does not have');
  assert.ok(!keys.warnings.some((w) => /Pytanie 4/.test(w)), 'a world key set that has sqrt');
  assert.deepEqual(C.keysUsedIn('sqrt(x) + x^2 + pi*r + a^n'), ['sqrt', 'pi', 'sq', 'pow']);
  assert.deepEqual(C.calcImportNotes(null), { advice: [], warnings: [] });
  /* 2026-12-27 — "mode": accepted; the opposite of "calculator" and an unknown word are said */
  const modes = C.calcImportNotes({ entities: [['mental', false], ['estimate', undefined], ['estimate', true], ['roughly', false]].map(([mode, calculator], i) => ({ kind: 'question', ref: `@m${i}`, data: { form: 'number', prompt: `Tryb ${i}`, number: 4, mode, calculator } })) });
  assert.deepEqual([modes.advice.length, modes.warnings.length, /Tryb 2/.test(modes.warnings[0] ?? ''), /Tryb 3/.test(modes.warnings[1] ?? '') && /roughly/.test(modes.warnings[1] ?? '')], [0, 2, true, true], JSON.stringify(modes));
  ok('import check: ONE line for 12 silent number questions; warnings: unknown keys, sin/x^3 without a key, a key set nobody has');
}

/* == 9. what package VERDICT reads ===================================================================================================== */
{
  const ctx = { keys: SCHOOL.keys, constants: [], lang: 'en' };
  let s = C.emptyStrip();
  const add = (text) => { const ids = s.lines.map((l) => l.id); s = C.addLine(s, C.readLineText(text, { ...ctx, lineOf: (n) => ids[n - 1] ?? null }), s.at + 1).strip; };
  add('2×π×70'); add('①×200'); add('②÷100');
  const lines = C.calcLinesOf(s, 'en');
  assert.deepEqual(lines.map((l) => [l.n, l.uses]), [[1, []], [2, [1]], [3, [2]]]);
  assert.equal(lines[1].shown, '① × 200');
  /* a consequential error: ① was wrong (2×π×7), the rest right — with ① corrected, ③ is right */
  let w = C.emptyStrip();
  const addW = (text) => { const ids = w.lines.map((l) => l.id); w = C.addLine(w, C.readLineText(text, { ...ctx, lineOf: (n) => ids[n - 1] ?? null }), w.at + 1).strip; };
  addW('2×π×7'); addW('①×200'); addW('②÷100');
  const tried = C.calcLinesWith(w, 1, 2 * Math.PI * 70, 'en');
  assert.equal(r2(tried[2].value, 2), 879.65);
  ok('calcLinesOf: number, shown, value, uses — and calcLinesWith tries a consequential error (only ① was wrong)');
}

/* == 10. the import dialog of the app ================================================================================================== */
{
  const base = async (docs = []) => {
    const lib = new C.CogitaLibrary(new C.MemoryStore('calc-dialog-probe', 'calc-dialog-probe-area'), true);
    if (docs.length > 0) await lib.saveBatch(docs.map(([kind, id, data]) => ({ sort: 'doc', kind, id, data })));
    return lib;
  };
  /* the dialog as `CogitaJson` / `SchemaEditor` draw it: the preview (lines, warnings) and, under it, `options` */
  const Probe = ({ lib, doc, out }) => {
    const review = C.useImportReview(lib);
    out.review = review;
    out.preview = review.preview(doc);
    return C.createElement('div', null, review.options(doc));
  };
  const dialog = (lib, doc, lang = 'pl') => {
    const out = {};
    const html = C.withLang(lang, () => C.renderToStaticMarkup(C.createElement(Probe, { lib, doc, out })));
    assert.ok(!('error' in out.preview), JSON.stringify(out.preview));
    return { html, preview: out.preview, review: out.review };
  };
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const quiet = (line) => new RegExp(`<div class="cg-muted" data-import-advice="1"><ul data-message-groups="1"><li>${reEsc(line)}</li></ul></div>`);
  const q = (i, data) => ({ kinds: ['question'], ref: `@kalk/q${i}`, data: { prompt: `Pytanie ${i}`, ...data } });
  /* "Pytanie 1" is calculated with sin, and its calculator (basic) has no such key */
  const sinWarn = (notes) => notes.warnings.some((x) => /Pytanie 1/.test(x) && /sin/.test(x) && /basic/.test(x));
  const sinQ = [q(1, { form: 'number', answers: ['0,5'], solution: 'sin(30) = 0,5' })];
  const course = (entities, more = {}) => ({ format: 'recreatio.cogita.course', version: 1, name: 'Kalkulator (próba)', entities, ...more });
  const silent = course([...Array.from({ length: 12 }, (_, i) => q(i, { form: 'number', answers: ['12'] })), q(99, { form: 'one', options: ['a', 'b'], correct: 0 })]);
  const line = { pl: C.tIn('pl', 'calculator.check.unsaid', { count: 12 }), en: C.tIn('en', 'calculator.check.unsaid', { count: 12 }), de: C.tIn('de', 'calculator.check.unsaid', { count: 12 }) };
  assert.equal(line.pl, '12 pytań prosi o liczbę i nie mówi, czy wolno użyć kalkulatora; mają go.');
  assert.equal(line.en, '12 questions ask for a number and do not say whether a calculator is allowed; they have one.');
  assert.equal(line.de, '12 Fragen verlangen eine Zahl und sagen nicht, ob ein Rechner erlaubt ist; sie haben einen.');

  const empty = await base();
  const d = dialog(empty, silent);
  assert.match(d.html, quiet(line.pl), 'the line stands quietly in the dialog');
  assert.equal(d.html.split(line.pl).length - 1, 1, 'said once');
  assert.ok(!d.preview.warnings.includes(line.pl), 'never among the warnings');
  assert.ok(d.html.indexOf('data-import-advice') < d.html.indexOf('data-import-review'), 'under the warnings, above the review of the changes');
  const decided = d.review.decide(silent);
  assert.equal(decided.entities.length, 13, 'never blocking: all thirteen questions are saved');
  assert.ok(!decided.warnings.includes(line.pl));
  /* in the language of the dialog */
  assert.match(dialog(empty, silent, 'en').html, quiet(line.en));
  assert.match(dialog(empty, silent, 'de').html, quiet(line.de));
  ok('the import dialog: ONE quiet line of advice under the warnings (pl/en/de) — never a warning, the thirteen questions are saved');

  /* the warnings of the calculator stand with the plan's; a question that says it gets no advice */
  const named = course([q(1, { form: 'number', answers: ['0,5'], calculator: 'fizyka', solution: 'sin(30) = 0,5' })]);
  const w = dialog(empty, named);
  const missing = C.tIn('pl', 'calculator.check.missingSet', { question: 'Pytanie 1', name: 'fizyka' });
  assert.ok(w.preview.warnings.includes(missing), JSON.stringify(w.preview.warnings));
  assert.ok(!w.html.includes('data-import-advice'));
  /* the base has that key set (a kit of kind calculator): no warning — as on the screen */
  const withSet = await base([['kit', 'kit-fizyka', { kind: 'calculator', ref: 'fizyka', name: 'Fizyka', keys: ['sq', 'sqrt', 'sin'] }]]);
  assert.ok(!dialog(withSet, named).preview.warnings.some((x) => /fizyka/.test(x)), 'the base\'s own key set is found');
  ok('the dialog: the calculator\'s warnings with the plan\'s (a key set nobody has); the base\'s own key set counts');

  /* the base already says it (its settings): the line would be untrue — it is not said */
  const forbids = await base([['settings', 'settings-1', { calculator: false }]]);
  assert.ok(!dialog(forbids, silent).html.includes('data-import-advice'), 'the base says false: they have none, nothing to advise');
  const allows = await base([['settings', 'settings-1', { calculator: true }]]);
  assert.ok(!dialog(allows, silent).html.includes('data-import-advice'), 'the base says it');
  /* …the document's own settings go before the base's; an import merges settings key by key: without "calculator" the base's stays */
  assert.ok(sinWarn(C.calcImportNotes(course(sinQ, { settings: [{ calculator: 'basic' }] }), C.calcAroundOf(forbids))), 'the document says basic: on, and sin has no key');
  const otherKey = course(silent.entities, { settings: [{ levelsSetup: null }] });
  assert.deepEqual([C.calcImportNotes(otherKey).advice.length, C.calcImportNotes(otherKey, C.calcAroundOf(forbids)).advice.length], [1, 0]);
  ok('the base\'s settings say it (false or true): no advice; the document\'s settings go before the base\'s, a key they leave out stays');

  /* a worksheet of the base, named as owner by its id or lasting name; a worksheet the document brings replaces it */
  const sheet = await base([['worksheet', 'ws-1', { name: 'Arkusz', calculator: 'basic', _ref: 'kalk/arkusz' }]]);
  const owned = (owner, more = {}) => course([q(1, { form: 'number', answers: ['0,5'], owner, solution: 'sin(30) = 0,5' })], more);
  assert.ok(!sinWarn(C.calcImportNotes(owned('ws-1'))), 'without the base: the rule, school');
  assert.ok(sinWarn(C.calcImportNotes(owned('ws-1'), C.calcAroundOf(sheet))), 'by id');
  assert.ok(sinWarn(C.calcImportNotes(owned('@kalk/arkusz'), C.calcAroundOf(sheet))), 'by lasting name');
  assert.equal(C.calcImportNotes(owned('ws-1'), C.calcAroundOf(sheet)).advice.length, 0);
  const replaced = C.calcImportNotes(owned('@kalk/arkusz', { worksheets: [{ ref: '@kalk/arkusz', name: 'Arkusz' }] }), C.calcAroundOf(sheet));
  assert.deepEqual([sinWarn(replaced), replaced.advice.length], [false, 1], 'the document\'s worksheet says nothing: the rule, and the line');
  /* settings and worksheets written as one object, names with "@" or in another case */
  assert.deepEqual(C.calcImportNotes(course(silent.entities, { settings: { calculator: false } })).advice, []);
  assert.ok(sinWarn(C.calcImportNotes(owned('@Arkusz2', { worksheets: { ref: 'arkusz2', calculator: 'basic' } }))));
  ok('a worksheet of the base (by id or lasting name) counts; one the document brings replaces it; one object or a list');

  /* check_import asks the same way, against the base it is given */
  const free = await C.checkKnowledge(silent);
  assert.deepEqual(free.advice, [line.pl]);
  const snap = { library: 'calc-dialog-probe', name: 'Próba', kinds: [], entries: [], setup: { course: { settings: [{ calculator: false }] } } };
  const against = await C.checkKnowledge(silent, snap);
  assert.equal(against.advice, undefined, JSON.stringify(against.advice));
  assert.ok(!(against.warnings ?? []).includes(line.pl));
  ok('check_import: the same line on an empty base; against a base whose settings say it — none');
}

/* == 11. the dock drawn: the action's word, the function keys in pages ================================================================ */
{
  globalThis.localStorage = storage();
  const hub = C.calcHub;
  let set = null;
  const reg = (id, label) => ({
    id, key: `k-${id}`, name: 'Sekundy', keys: SCHOOL, scope: 'session:dock', lang: 'pl', text: '2 s', locked: false, unit: '', bare: false,
    setText: () => undefined, submit: () => { set = id; }, ...(label === undefined ? {} : { submitLabel: label, slot: true })
  });
  const action = () => {
    const html = C.renderToStaticMarkup(C.createElement(C.CalcDock, {}));
    return /<button type="button" class="wk-btn wk-btn-small calc-check">([^<]*)<\/button>/.exec(html)?.[1] ?? null;
  };
  const offA = hub.register(reg('bench', 'Ustaw'));
  hub.open('bench');
  assert.equal(action(), 'Ustaw', 'a value on the bench: its row says "Ustaw", the dock says it too');
  hub.update(reg('bench', 'Setzen'));
  assert.equal(action(), 'Setzen', 'a new word reaches the dock while it is open');
  hub.view().active.submit();
  assert.equal(set, 'bench');
  const offB = hub.register(reg('card'));
  hub.activate('card');
  /* 2026-12-27 (owner: one input, one "Check") — a question's field is on its card: the dock repeats neither its text nor its action */
  const html = C.renderToStaticMarkup(C.createElement(C.CalcDock, {}));
  assert.equal(action(), null, 'no second "Sprawdź"');
  assert.ok(!html.includes('calc-answer-row') && !/<input/.test(html) && !html.includes('Sekundy'), 'no second input, nothing of the question repeated');
  hub.close(); offA(); offB();
  ok('the dock\'s action says "Ustaw" for a value on the bench (and a new word at once); for a question it has no input, no action and no text of it');

  /* pages of whole keys: everything when it fits; otherwise › ends a page, ‹ begins the next; every key on exactly one page */
  assert.deepEqual(C.fnPages(10, 10), [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
  assert.deepEqual(C.fnPages(10, 9), [[0, 1, 2, 3, 4, 5, 6, 7], [8, 9]]);
  assert.deepEqual(C.fnPages(2, 8), [[0, 1]]);
  for (const [count, slots] of [[21, 6], [21, 7], [21, 12], [10, 3], [13, 4], [40, 5]]) {
    const pages = C.fnPages(count, slots);
    assert.deepEqual(pages.flat(), Array.from({ length: count }, (_, i) => i), `${count} in ${slots}: each key once, in order`);
    pages.forEach((p, i) => {
      const places = p.length + (i > 0 ? 1 : 0) + (i < pages.length - 1 ? 1 : 0);
      assert.ok(p.length > 0 && places <= slots, `${count} in ${slots}, page ${i + 1}: ${p.length} keys and its arrows in ${slots} places`);
    });
  }
  ok('the function keys in pages of whole keys: all when they fit, › and ‹ take a place, every key on exactly one page');
}

/* == 11b. 2026-12-27 (owner) — one input, one keyboard, an empty calculator for every question ========================================== */
{
  globalThis.localStorage = storage();
  const hub = new C.CalcHub();
  const lines = () => hub.view().strip.lines.length;
  const a = field(hub, 'a', { key: 'a', scope: 'session:r', name: 'Włos ma grubość $d$' });
  hub.open('a');
  type(hub, '6×3600'); enter(hub);
  hub.intoField('a', { line: idOf(hub, 1) });
  type(hub, '1+');
  a.lock();
  assert.equal(lines(), 1, 'the verdict: the calculation still stands');
  a.off();
  const b = field(hub, 'b', { key: 'b', scope: 'session:r' });
  const v = hub.view();
  assert.deepEqual([v.strip.lines.length, v.draft.toks.length, v.canUndo, v.canRedo, v.links.size, v.cursorIn, v.open, v.active.id], [0, 0, false, false, 0, 'draft', true, 'b']);
  assert.ok(v.strip.ways.a !== undefined, 'the way to the answer before stays');
  type(hub, '2+2'); enter(hub);
  /* taken off and put up again unanswered (a moment on the map): the same question, its calculation stays */
  b.off();
  const b2 = field(hub, 'b2', { key: 'b', scope: 'session:r' });
  assert.equal(lines(), 1);
  /* answered and asked again: a new question */
  b2.lock(); b2.off();
  const b3 = field(hub, 'b3', { key: 'b', scope: 'session:r' });
  assert.equal(lines(), 0);
  type(hub, '5+5'); enter(hub);
  /* two open questions side by side share the strip; the next one, once the first is answered, begins empty */
  const c = field(hub, 'c', { key: 'c', scope: 'session:r' });
  hub.activate('c');
  assert.equal(lines(), 1);
  b3.lock(); hub.update({ ...c.reg });
  assert.equal(lines(), 0);
  b3.off(); c.off();
  /* the gaps of one question are one question; another question in the same place (no new field) is a new one */
  const g1 = field(hub, 'g1', { key: 'g#1', scope: 'session:r' });
  type(hub, '7+7'); enter(hub);
  const g2 = field(hub, 'g2', { key: 'g#2', scope: 'session:r' });
  hub.activate('g2');
  assert.equal(lines(), 1);
  g2.off();
  g1.reg.key = 'h#1'; hub.update({ ...g1.reg });
  assert.equal(lines(), 0);
  g1.off();
  ok('a new question starts with an empty calculator (line, history, undo, half-written); the same question put up again keeps it; the ways stay');

  /* a laboratory keeps its strip through its tasks, and a value asked on the bench never empties anything */
  const t1 = field(hub, 't1', { key: 't1', scope: 'lab:x' });
  type(hub, '1+1'); enter(hub);
  t1.lock(); t1.off();
  const t2 = field(hub, 't2', { key: 't2', scope: 'lab:x' });
  assert.equal(lines(), 1);
  t2.off();
  ok('a laboratory keeps one strip through its tasks');

  /* the calculator's keys write into the field that has the cursor: digits, the comma once, minus on and off, ⌫, ↵ checks */
  let sent = null;
  const n = field(hub, 'n', { key: 'n', scope: 'session:r' });
  n.reg.submit = () => { sent = n.reg.text; }; hub.update({ ...n.reg });
  hub.open('n'); hub.cursorTo('answer');
  for (const k of [{ decimal: true }, { digit: '4' }, { decimal: true }, { op: '-' }, { digit: '5' }, { digit: '9' }, { back: true }]) hub.pad(k);
  assert.equal(n.reg.text, '-0,45');
  hub.pad({ op: '-' });
  hub.pad({ enter: true });
  assert.equal(sent, '0,45');
  assert.equal(lines(), 0, 'nothing of it went into the calculation');
  n.off();
  ok('with the cursor in the answer field the calculator\'s keys are its keyboard, ↵ checks');

  /* the field itself: no system keyboard while the calculator's keys show; the usual one closed, folded, or without a calculator */
  const one = C.calcHub;
  const Field = ({ own, asks = true }) => C.createElement('input', { ...C.useCalcField({ key: 'z', name: 'z', own, asks, lang: 'pl', text: '', setText: () => undefined, locked: false }).input });
  const mode = (props = {}) => /inputmode="([^"]*)"/i.exec(C.renderToStaticMarkup(C.createElement(Field, props)))?.[1] ?? 'usual';
  const host = one.register({ id: 'host', key: 'z', name: 'z', keys: SCHOOL, scope: 'session:z', lang: 'pl', text: '', locked: false, unit: '', bare: false, setText: () => undefined, submit: null });
  assert.equal(mode(), 'usual');
  one.open('host');
  assert.deepEqual([mode(), mode({ own: false }), mode({ own: true, asks: false })], ['none', 'usual', 'usual']);
  one.toggleKeys(); assert.equal(mode(), 'usual', 'keys folded away'); one.toggleKeys();
  one.close(); assert.equal(mode(), 'usual'); host();
  ok('one keyboard: inputmode="none" exactly while the calculator\'s own keys show');
}

/* == 12. nothing a learner built is lost: where the strips are kept ==================================================================== */
{
  /** A learner as `learnerCalc` uses it: its progress, `keepPosition`, and who hears it change; `arrive` = a copy from another device came. */
  const learnerFake = (had = []) => {
    const positions = new Map(had.map((p) => [p.flow, p]));
    const heard = new Set();
    const tell = () => { for (const fn of [...heard]) fn(); };
    return {
      progress: { positions },
      keepPosition: async (pos) => { positions.set(pos.flow, C.mergePosition(positions.get(pos.flow), pos)); tell(); },
      sendPositions: async () => undefined,
      subscribe: (fn) => { heard.add(fn); return () => { heard.delete(fn); }; },
      arrive: (pos) => { positions.set(pos.flow, pos); tell(); },
      heard
    };
  };
  const linesOf = (raw) => (raw == null ? null : JSON.parse(raw).lines.length);
  const toks = (text) => C.readLineText(text, { keys: SCHOOL, constants: [], lang: 'pl' });
  const stripWith = (texts, at) => texts.reduce((s, x) => C.addLine(s, toks(x), at).strip, C.emptyStrip(at));
  const draftText = (hub) => hub.view().draft.toks.map((x) => (x.t === 'n' ? x.s : x.t === 'o' ? x.o : x.t === 'r' ? `#${x.id}` : x.t)).join(' ');

  /* (2a, 2b) keepers form a stack: the innermost counts whatever order its effects come in; when it goes, the one around it counts again */
  const dev = storage();
  globalThis.localStorage = dev;
  const L = learnerFake();
  const hub = new C.CalcHub();
  const offSheet = hub.useStore(C.learnerCalc(L, 'acc1', 10_000), 1); /* the worksheet's BenchKeeper */
  const ws = field(hub, 'ws', { scope: 'lab:ws1' });
  type(hub, '6×7'); enter(hub);
  /* a FlowPlayer opens inside: passive effects run child-first — its own keeper (depth 3) comes before its BenchKeeper's (depth 2) */
  const offOwn = hub.useStore(C.shownCalc('acc1'), 3);
  const offBench = hub.useStore(C.deviceCalc('mid'), 2);
  const inner = field(hub, 'in', { scope: 'session:base' });
  hub.activate('in');
  type(hub, '1+1'); enter(hub);
  assert.equal(linesOf(dev.getItem('cg-calc:acc1~shown|session:base')), 1, 'the innermost keeper keeps what is written inside');
  assert.equal(dev.getItem('cg-calc:mid|session:base'), null, 'not the keeper around it, though its effect ran later');
  /* the FlowPlayer closes: fields first (layout effects), then the keepers, the outer one first */
  inner.off(); offBench(); offOwn();
  assert.deepEqual([hub.view().strip.lines.length, value(hub, 1)], [1, 42], 'the worksheet\'s strip again, from the learner\'s store');
  type(hub, '①+1'); enter(hub);
  assert.equal(linesOf(dev.getItem('cg-calc:acc1|lab:ws1')), 2, 'later lines go to the learner\'s own strip');
  assert.equal(dev.getItem('cg-calc:|lab:ws1'), null, 'never to nobody\'s strip on this device');
  hub.flush();
  assert.equal(L.progress.positions.get(`${C.CALC_PREFIX}lab:ws1`)?.calc.lines.length, 2, 'and on with the progress');
  assert.equal(L.progress.positions.get(`${C.CALC_PREFIX}session:base`), undefined, 'a demonstration never becomes the learner\'s own strip');
  ws.off(); offSheet();
  ok('2a/2b: keepers form a stack — the innermost counts (effects child-first), closing it gives the worksheet its own store back');

  /* which store a keeper puts in: a learner-less keeper inside one that shows to others shows too — kept on the device, apart */
  const top = { depth: 0, shown: false };
  assert.deepEqual(C.keeperOf(top, null, true), { depth: 1, shown: true, kind: 'shown' });
  assert.deepEqual(C.keeperOf({ depth: 1, shown: true }, null, false), { depth: 2, shown: true, kind: 'shown' }, 'the FlowPlayer\'s own keeper in its BenchKeeper');
  assert.deepEqual(C.keeperOf({ depth: 1, shown: true }, L, false), { depth: 2, shown: false, kind: 'learner' });
  assert.deepEqual(C.keeperOf(top, null, false), { depth: 1, shown: false, kind: 'device' });
  /* a lesson's next part (FlowPlayer keyed anew) or the page loaded again: the strip shown to the class is still there */
  const again = new C.CalcHub();
  const offAgain = again.useStore(C.shownCalc('acc1'), 2);
  const shownField = field(again, 'again', { scope: 'session:base' });
  /* 2026-12-27 — outside a laboratory a question begins with an empty strip (what is kept stays kept until something is calculated) */
  assert.equal(again.view().strip.lines.length, 0);
  assert.equal(linesOf(dev.getItem('cg-calc:acc1~shown|session:base')), 1);
  shownField.off(); offAgain();
  ok('2b: learner-less strips are kept on the device (shown to others apart from the own ones)');

  /* (3) a strip read from a stale copy: the newer one that comes later replaces it while nothing was changed here */
  const dev3 = storage();
  globalThis.localStorage = dev3;
  dev3.setItem('cg-calc:acc1|lab:s', JSON.stringify(stripWith(['1+1'], 1000)));
  const L3 = learnerFake();
  const hub3 = new C.CalcHub();
  const off3 = hub3.useStore(C.learnerCalc(L3, 'acc1', 10_000), 1);
  const f3 = field(hub3, 's', { scope: 'lab:s' });
  assert.equal(hub3.view().strip.lines.length, 1, 'the stale copy of this device');
  type(hub3, '①×3');
  L3.arrive({ flow: `${C.CALC_PREFIX}lab:s`, step: 'calc', visited: [], at: 5000, calc: stripWith(['1+1', '2+2'], 5000) });
  assert.deepEqual(hub3.view().strip.lines.map((l) => C.lineText(l.toks, 'pl', C.numbersOf(hub3.view().strip))), ['1 + 1', '2 + 2'], 'the newer strip replaced it');
  assert.equal(draftText(hub3), `#${idOf(hub3, 1)} * 3`, 'the line being written stays (its ① is the same line there)');
  enter(hub3);
  assert.equal(value(hub3, 3), 6);
  const mine = hub3.view().strip.at;
  L3.arrive({ flow: `${C.CALC_PREFIX}lab:s`, step: 'calc', visited: [], at: mine + 60_000, calc: stripWith(['9+9'], mine + 60_000) });
  assert.equal(hub3.view().strip.lines.length, 3, 'once a line was added here, a copy from elsewhere no longer replaces it');
  f3.off(); off3();
  assert.equal(L3.heard.size, 0, 'the hub stops listening when its keeper goes');
  ok('3: a strip read from a stale copy is replaced by the newer one that came later, while nothing was changed here; the line being written stays');

  /* (14) the line being written stays when the scope changes: a reference to a line that is not there becomes its value */
  globalThis.localStorage = storage();
  const hub14 = new C.CalcHub();
  const one = field(hub14, 'one', { scope: 'session:one' });
  type(hub14, '1+1'); enter(hub14);
  type(hub14, '①×3');
  const two = field(hub14, 'two', { scope: 'session:two' });
  hub14.activate('two');
  assert.deepEqual([hub14.view().strip.lines.length, draftText(hub14), hub14.view().preview.value], [0, '2 * 3', 6]);
  hub14.activate('one');
  assert.deepEqual([hub14.view().strip.lines.length, draftText(hub14)], [1, '2 * 3']);
  one.off(); two.off();
  ok('14: the line being written stays on a switch of scope; ① of the strip left becomes its value (2), as when a line is deleted');

  /* (14) a strip of a later format is never written over: it says so, and what is written now stays in this window */
  const dev14 = storage();
  globalThis.localStorage = dev14;
  const future = JSON.stringify({ v: 2, rows: [{ id: 'a', text: '1+1' }], at: 7 });
  dev14.setItem('cg-calc:acc1|lab:f', future);
  const L14 = learnerFake([{ flow: `${C.CALC_PREFIX}lab:g`, step: 'calc', visited: [], at: 50, calc: { v: 2, rows: [] } }]);
  const hubF = new C.CalcHub();
  const offF = hubF.useStore(C.learnerCalc(L14, 'acc1', 10_000), 1);
  const ff = field(hubF, 'f', { scope: 'lab:f' });
  assert.deepEqual([hubF.view().newer, hubF.view().strip.lines.length], [true, 0]);
  type(hubF, '2+2'); enter(hubF);
  assert.equal(hubF.view().strip.lines.length, 1, 'what is written now is there in this window');
  assert.equal(hubF.view().say, 'calculator.say.notKept', 'and one sentence says it is not kept');
  assert.equal(dev14.getItem('cg-calc:acc1|lab:f'), future, 'the device copy of the later format is untouched');
  const fg = field(hubF, 'g', { scope: 'lab:g' });
  hubF.activate('g');
  assert.equal(hubF.view().newer, true, 'the progress holds a strip of a later format');
  type(hubF, '3+3'); enter(hubF); hubF.flush();
  assert.equal(L14.progress.positions.get(`${C.CALC_PREFIX}lab:g`).calc.v, 2, 'nothing sent over it');
  assert.equal(dev14.getItem('cg-calc:acc1|lab:g'), null);
  /* the stores refuse on their own too */
  C.deviceCalc('acc1').write('lab:f', stripWith(['5+5'], 99));
  assert.equal(dev14.getItem('cg-calc:acc1|lab:f'), future);
  ff.off(); fg.off(); offF();
  /* the dock says so (the one hub of the page, drawn) */
  const shared = C.calcHub;
  const offShared = shared.useStore(C.deviceCalc('acc1'), 1);
  const offDock = shared.register({ id: 'dock-f', key: 'k-f', name: 'Liczba', keys: SCHOOL, scope: 'lab:f', lang: 'pl', text: '', locked: false, unit: '', bare: false, setText: () => undefined, submit: null });
  shared.open('dock-f');
  const html = C.renderToStaticMarkup(C.createElement(C.CalcDock, {}));
  assert.match(html, /<p class="calc-newer" role="note" data-calc-newer="">Te obliczenia zapisała nowsza wersja aplikacji\./);
  shared.close(); offDock(); offShared();
  ok('14: a strip of a later format is never written over (device, progress, the stores themselves); the dock says so in words');

  /* (4) the strips have a room of their own: young strips never push a bench out of the batch */
  const benchAt = (i, at) => ({ flow: `bench:b${i}`, step: 'bench', visited: [], at, bench: { sign: 's', shot: 'x'.repeat(55_000) } });
  const stripAt = (i, at) => ({ flow: `${C.CALC_PREFIX}c${i}`, step: 'calc', visited: [], at, calc: { v: 1, lines: [], seq: 1, deg: true, at, qs: { pad: 'y'.repeat(35_000) }, ways: {} } });
  const plain = { flow: 'story', step: 'a', visited: ['a'], at: 1 };
  const sent = C.placesToSend([benchAt(0, 100), benchAt(1, 101), benchAt(2, 102), stripAt(0, 200), stripAt(1, 201), stripAt(2, 202), stripAt(3, 203), plain]);
  const flows = sent.map((p) => p.flow).sort();
  assert.deepEqual(flows, ['bench:b0', 'bench:b1', 'bench:b2', `${C.CALC_PREFIX}c2`, `${C.CALC_PREFIX}c3`, 'story'].sort(), flows.join(', '));
  ok('4: three benches (165 kB) all go out though four younger strips (140 kB) wait — the strips take the youngest two of their own 100 kB');
}

/* == 15. Z6 (seen in the running app): open with no field left draws nothing, and a bench counts it as closed ======================== */
{
  globalThis.localStorage = storage();
  const hub = new C.CalcHub();
  /* the world's slot on the stage, her story's question, the calculator opened on it */
  const offSlot = hub.slot('slot-world');
  const q = field(hub, 'her-question', { scope: 'story:q' });
  hub.open('her-question');
  assert.equal(C.calcShown(hub.view()), true, 'open on her question: it stands open');
  /* her story ends: its question goes; the calculator stays open (it goes with the learner), but nothing is drawn */
  q.off();
  assert.deepEqual([hub.view().open, hub.view().active, hub.view().owner], [true, null, 'slot-world']);
  assert.equal(C.renderToStaticMarkup(C.createElement(C.CalcDock, {})), '', 'the dock draws nothing');
  assert.equal(C.calcShown(hub.view()), false, 'so it does not stand open: a bench keeps its toolbox and its brief');
  /* a task of the bench that offers the calculator: it stands open again, as the learner left it */
  const task = field(hub, 'bench-task', { scope: 'lab:ws' });
  assert.equal(C.calcShown(hub.view()), true, 'a field served again: open as he left it');
  task.off(); offSlot();
  assert.equal(C.calcShown(hub.view()), false, 'no slot, no field: nothing draws it');
  hub.close();
  ok('15: the calculator left open by a question that is gone draws nothing and counts as closed (a bench keeps its toolbox); a field served again shows it as he left it');
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed`);
