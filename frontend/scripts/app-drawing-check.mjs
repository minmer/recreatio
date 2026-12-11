/**
 * 2026-11-05 (Prompt 23, D1/D2/D3) — RYSUNKI: geprüft beim Import, Ziele nacheinander, „submit", ein Rysunek neben einer Folie:
 *
 *   1. Eine richtige Frage: keine Probleme, die Lösung erreicht ihr Ziel.
 *   2. Eine Lösung, die ihr Ziel verfehlt: gemeldet (Bericht und Warnung des Imports).
 *   3. Unbekannte Namen im Ziel, in let und an Teilen: beim Namen gemeldet; kein gültiges JSON: gemeldet.
 *   4. Ziele nacheinander ("goals"): richtig nur, wenn alle der Reihe nach erreicht werden; sonst falsch.
 *   5. "check": "submit": gelesen; das Bild beim Ausprobieren ohne Ziel-Regeln (nichts verrät das Treffen).
 *   6. Ein Rysunek bei einer Folie: aus dem Schritt (Objekt, JSON-Text) oder aus einem Feld des Eintrags.
 *   7. (2026-12-10) Pictures in questions: "drawing" on any form, with params, "optionDrawings" following the shuffled options,
 *      the import warnings (broken, count, still, layout, the answer shown as text), check_drawing with a question, and the
 *      examples of the format (fixtures/question-drawings.json) import without a message.
 *
 *   node scripts/app-drawing-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-drawing-'));
const entry = join(workspace, 'entry.ts');
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/interactiveCheck';
export * from '${app}cogita/interactive';
export { slideDrawingText } from '${app}cogita/SlideDrawing';
export { questionCard, questionCards } from '${app}cogita/cards';
export { stripCard } from '${app}cogita/live';
export * from '${app}cogita/questionDrawingCheck';
export { drawingWithValues } from '${app}cogita/questionDrawing';
export { checkImport } from '${app}importCheck/registry';
export { recreatioDrawingCheck } from '${app}importCheck/server';
export { readParamsSpec, shownNames } from '${app}cogita/generator';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
/* 2026-12-06 — wie in den anderen Prüfungen: kein BroadcastChannel (ein offener Kanal hielt den Prozess nach dem Ende am Leben). */
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });

let failures = 0;
let passes = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passes += 1; return; }
  failures += 1;
  console.error(`FAIL ${name}${detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};

/* Ein einfaches Bild: ein Schieber x, ein Punkt bei x. */
const drawing = (extra = {}) => JSON.stringify({
  view: [-1, -1, 11, 11],
  vars: [{ name: 'x', value: 0, min: 0, max: 10, step: 0.5 }],
  controls: [{ type: 'slider', var: 'x', label: 'Lage $x$' }],
  elements: [{ type: 'circle', x: '=x', y: 5, r: 0.5 }],
  ...extra
});
const q = (data) => ({ form: 'interactive', prompt: 'Stelle x ein', ...data });

/* 1. */
const good = M.drawingReport(q({ drawing: drawing(), goal: 'x > 3', solution: 'x = 4' }));
check('1: richtig — keine Probleme', good !== null && good.problems.length === 0, good?.problems);
check('1: die Lösung erreicht ihr Ziel', good?.solved === true, good);

/* 2. */
const bad = M.drawingReport(q({ drawing: drawing(), goal: 'x > 3', solution: 'x = 1' }));
check('2: die Lösung verfehlt ihr Ziel', bad?.solved === false, bad);
const warn = M.interactiveImportWarnings({ entities: [{ id: 'e1', kinds: ['question'], data: q({ drawing: drawing(), goal: 'x > 3', solution: 'x = 1' }) }] });
check('2: der Import warnt beim Namen', warn.length === 1 && warn[0].includes('Stelle x ein') && warn[0].includes('nie osiąga celu'), warn);
check('2: eine gute Frage warnt nicht', M.interactiveImportWarnings({ entities: [{ id: 'e2', kinds: ['question'], data: q({ drawing: drawing(), goal: 'x > 3', solution: 'x = 4' }) }] }).length === 0);
check('2: andere Fragen zählen nicht', M.interactiveImportWarnings({ entities: [{ id: 'e3', kinds: ['question'], data: { form: 'text', prompt: 'Was?' } }] }).length === 0);

/* 3. */
const unknownGoal = M.drawingReport(q({ drawing: drawing(), goal: 'y > 3', solution: 'x = 4' }));
check('3: unbekannter Name im Ziel', unknownGoal.problems.some((p) => p.includes('y')), unknownGoal.problems);
const unknownLet = M.drawingReport(q({ drawing: drawing({ let: [{ name: 'z', value: 'x * faktor' }] }), goal: 'x > 3' }));
check('3: unbekannter Name in let', unknownLet.problems.some((p) => p.includes('faktor')), unknownLet.problems);
const unknownPart = M.drawingReport(q({ drawing: drawing({ elements: [{ type: 'circle', x: '=xx', y: 5, r: 0.5 }] }), goal: 'x > 3' }));
check('3: unbekannter Name an einem Teil', unknownPart.problems.some((p) => p.includes('xx')), unknownPart.problems);
const broken = M.drawingReport(q({ drawing: '{kein json' }));
check('3: kein JSON', broken.problems.length === 1 && broken.spec === null);

/* 4. Ziele nacheinander. */
const seq = M.interactiveSpec(q({ drawing: drawing(), goals: ['x > 1', 'x > 3'] }), () => 0.5);
check('4: "goals" gelesen', seq.goals?.length === 2, seq);
check('4: beide erreicht (x = 4)', M.checkInteractive(seq, { vars: { x: 4 } }).correct);
check('4: nur das erste (x = 2) — falsch', !M.checkInteractive(seq, { vars: { x: 2 } }).correct);
const order = M.interactiveSpec(q({ drawing: drawing(), goals: ['x > 3', 'x < 1'] }), () => 0.5);
check('4: das zweite vor dem ersten nie zugleich — falsch', !M.checkInteractive(order, { vars: { x: 4 } }).correct && !M.checkInteractive(order, { vars: { x: 0 } }).correct);
check('4: ein Ziel wie bisher', M.checkInteractive(M.interactiveSpec(q({ drawing: drawing(), goal: 'x > 3' }), () => 0.5), { vars: { x: 5 } }).correct);

/* 5. „submit". */
const sub = M.interactiveSpec(q({ drawing: drawing({ rules: [{ when: 'x > 3', goal: true, say: 'Trafione!' }, { when: 'x > 8', say: 'Daleko' }] }), check: 'submit' }), () => 0.5);
check('5: "check": "submit" gelesen', sub.check === 'submit');
const live = M.drawingOfText(sub.drawing).live;
const quiet = M.liveWithoutGoals(live);
check('5: beim Ausprobieren keine Ziel-Regel, die übrigen bleiben', live.rules.some((r) => r.goal) && !quiet.rules.some((r) => r.goal) && quiet.rules.length === 1);
check('5: gewertet wird trotzdem', M.checkInteractive(sub, { vars: { x: 5 } }).correct && !M.checkInteractive(sub, { vars: { x: 1 } }).correct);
check('5: ohne "check": live', M.interactiveSpec(q({ drawing: drawing(), goal: 'x > 3' }), () => 0.5).check === undefined);

/* 6. Rysunek bei einer Folie. */
const obj = JSON.parse(drawing());
check('6: aus dem Schritt (Objekt)', M.slideDrawingText(obj, null) === JSON.stringify(obj));
check('6: aus dem Schritt (JSON-Text)', M.slideDrawingText(' {"elements": []} ', null) === '{"elements": []}');
const ent = { id: 'f', label: 'Zwei Geraden', kinds: [], kindIds: [], media: [], fields: [{ key: 'rysunek', label: 'Rysunek', text: drawing(), type: 'json' }] };
check('6: aus einem Feld des Eintrags', M.slideDrawingText('rysunek', ent) === drawing());
check('6: nichts', M.slideDrawingText(undefined, ent) === null && M.slideDrawingText('fehlt', ent) === null);

/* 7. 2026-12-10 — Rysunki w pytaniach (`questionDrawing.ts`, `questionDrawingCheck.ts`). */
{
  const arrow = (x2, y2, label) => ({ size: [200, 120], alt: label ?? '', elements: [{ type: 'arrow', x: 20, y: 100, x2, y2, head: 8 }, ...(label === undefined ? [] : [{ type: 'text', x: 150, y: 20, text: label, size: 14 }])] });
  const card = (data, seed = 's') => M.questionCard({ id: 'q', kinds: ['question'], data }, seed);
  /* Ein Bild auf jeder Form außer interactive; ein kaputtes gibt kein Bild, aber die Karte bleibt. */
  for (const [form, extra] of [['one', { options: ['a', 'b'], correct: [0] }], ['many', { options: ['a', 'b', 'c'], correct: [0, 1] }], ['truefalse', { value: true }], ['number', { answers: ['3'] }], ['gap', { prompt: 'Ein [[Pfeil]] zeigt.' }], ['match', { left: ['a', 'b'], right: ['1', '2'] }], ['order', { items: ['a', 'b', 'c'] }]]) {
    const c = card({ form, prompt: 'Frage', ...extra, drawing: arrow(120, 40) });
    check(`7: ein Bild bei "${form}"`, c !== null && typeof c.drawing === 'string' && JSON.parse(c.drawing).elements.length === 1, c);
  }
  check('7: ein Bild als JSON-Text', card({ form: 'number', prompt: 'x', answers: ['1'], drawing: JSON.stringify(arrow(1, 1)) })?.drawing === JSON.stringify(arrow(1, 1)));
  const brokenPic = card({ form: 'number', prompt: 'x', answers: ['1'], drawing: '{kaputt' });
  check('7: ein kaputtes Bild — die Karte ohne Bild', brokenPic !== null && brokenPic.drawing === undefined);
  check('7: bei interactive bleibt "drawing" die Antwort', card({ form: 'interactive', prompt: 'x', drawing: drawing(), goal: 'x > 3' })?.drawing === undefined);
  const plain = card({ form: 'number', prompt: 'x', answers: ['1'] });
  const pictured = card({ form: 'number', prompt: 'x', answers: ['1'], drawing: arrow(1, 1) });
  check('7: das Bild ändert den Fingerabdruck nicht (nichts darin wird gewertet)', plain.fingerprint === pictured.fingerprint);
  check('7: das Bild geht mit in eine Sitzung (stripCard)', M.stripCard(pictured).drawing === pictured.drawing);

  /* Mit params: Zahlen als let des Bildes, Platzhalter in Texten, eigene Namen gewinnen. */
  const gen = { form: 'number', prompt: 'F = {F} N, α = {a}°: Fx?', params: [{ name: 'F', random: [4, 9] }, { name: 'a', random: [20, 70], step: 5 }], let: [{ name: 'fx', value: 'F*cos(rad(a))' }], answers: ['{fx}'], tolerance: 0.05,
    drawing: { size: [260, 200], elements: [{ type: 'arrow', x: 30, y: 170, x2: '=30 + 16*F*cos(rad(a))', y2: '=170 - 16*F*sin(rad(a))', head: 9 }, { type: 'text', x: 80, y: 186, text: 'α = {a}°', size: 14 }] } };
  const seen = new Set();
  for (const seed of ['1', '2', '3', '4', '5']) {
    const c = card(gen, seed);
    const d = JSON.parse(c.drawing);
    const lets = Object.fromEntries(d.let.map((l) => [l.name, l.value]));
    check(`7: params → let (${seed})`, lets.F === c.params.F && lets.a === c.params.a && Math.abs(lets.fx - c.params.fx) < 1e-9, { lets, params: c.params });
    check(`7: Platzhalter im Text (${seed})`, d.elements[1].text === `α = ${c.params.a}°`, d.elements[1].text);
    check(`7: Ausdrücke behalten ihre Namen (${seed})`, d.elements[0].x2 === '=30 + 16*F*cos(rad(a))');
    seen.add(c.drawing);
  }
  check('7: jede Ziehung zeichnet ihre Zahlen', seen.size > 1);
  const own = M.drawingWithValues({ vars: [{ name: 'a', value: 1, min: 0, max: 5 }], elements: [{ type: 'text', x: 1, y: 1, text: 'a = {a}' }] }, { a: 3, b: 2 });
  check('7: ein eigener Name gewinnt', own.let.length === 1 && own.let[0].name === 'b' && own.elements[0].text === 'a = {a}', own);
  check('7: ein Name des Bildes zählt als gezeigt (shownNames)', M.shownNames({ ...gen, prompt: 'Fx?' }, M.readParamsSpec(gen)).has('F'));
  /* Die Karte zeichnet das Bild wirklich: der Fehler in der Vorschau wäre ein unbekannter Name. */
  check('7: das Bild mit params ohne Probleme', M.questionPictureProblems('q', gen).length === 0, M.questionPictureProblems('q', gen));

  /* optionDrawings folgen den gemischten Möglichkeiten — auch einer leeren, die wegfällt, und einer Karte je Satz („show"). */
  const pick = { form: 'one', prompt: 'Welcher Pfeil?', options: ['A', '', 'B', 'C', 'D'], correct: [3], optionDrawings: [arrow(1, 1, 'A'), arrow(1, 1, 'leer'), arrow(1, 1, 'B'), arrow(1, 1, 'C'), null] };
  let shuffled = false;
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const c = card(pick, seed);
    const labels = c.optionDrawings.map((t) => (t === '' ? '' : JSON.parse(t).alt));
    check(`7: Bilder in der Folge der Möglichkeiten (${seed})`, c.answer.options.every((o, i) => (o === 'D' ? labels[i] === '' : labels[i] === o)), { options: c.answer.options, labels });
    if (c.answer.options.join('') !== 'ABCD') shuffled = true;
  }
  check('7: die Möglichkeiten wurden gemischt', shuffled);
  const many = { form: 'many', prompt: 'Welche?', options: ['A', 'B', 'C', 'D'], correct: [0, 2], show: 3, optionDrawings: [arrow(1, 1, 'A'), arrow(1, 1, 'B'), arrow(1, 1, 'C'), arrow(1, 1, 'D')] };
  for (const c of M.questionCards({ id: 'm', kinds: ['question'], data: many }, 'z')) {
    const labels = c.optionDrawings.map((t) => JSON.parse(t).alt);
    check(`7: eine Karte je Satz trägt die Bilder ihrer Sätze (${c.label})`, c.answer.options.every((o, i) => labels[i] === o), { options: c.answer.options, labels });
  }
  check('7: optionDrawings nur bei one/many', card({ form: 'number', prompt: 'x', answers: ['1'], optionDrawings: [arrow(1, 1)] })?.optionDrawings === undefined);

  /* Die Warnungen des Imports. */
  const probs = (data) => M.questionPictureProblems('q', data);
  check('7: kaputtes Bild gemeldet', probs({ form: 'number', prompt: 'x', answers: ['1'], drawing: '{kaputt' }).length === 1);
  const count = probs({ form: 'one', prompt: 'x', options: ['a', 'b', 'c'], correct: [0], optionDrawings: [arrow(1, 1), 'zz'] });
  check('7: zu wenige und kaputte Bilder der Möglichkeiten', count.length === 2 && count.some((p) => p.includes('2') && p.includes('3')) && count.some((p) => p.includes('odpowiedzi 2')), count);
  check('7: Bilder der Möglichkeiten bei "number" gemeldet', probs({ form: 'number', prompt: 'x', answers: ['1'], optionDrawings: [arrow(1, 1)] }).some((p) => p.includes('"number"')));
  check('7: Bedienung im Bild einer Möglichkeit gemeldet', probs({ form: 'one', prompt: 'x', options: ['a', 'b'], correct: [0], optionDrawings: [{ ...arrow(1, 1), vars: [{ name: 'k', value: 1, min: 0, max: 2 }], controls: [{ type: 'slider', var: 'k' }] }, null] }).some((p) => p.includes('nieruchome')));
  const overlap = probs({ form: 'number', prompt: 'x', answers: ['1'], drawing: { size: [200, 120], elements: [{ type: 'text', x: 100, y: 60, text: 'Siła tarcia', size: 14 }, { type: 'text', x: 104, y: 62, text: 'Siła ciężkości', size: 14 }] } });
  check('7: Texte übereinander gemeldet (wie bei einer Folie)', overlap.some((p) => p.includes('Siła tarcia')), overlap);
  /* Die Antwort als Text im Bild. */
  const shows = (data) => probs(data).filter((p) => p.includes('pokazuje odpowiedź'));
  check('7: number — die Zahl im Bild', shows({ form: 'number', prompt: 'Wie lang?', answers: ['5'], unit: 'cm', drawing: arrow(120, 100, '5 cm') }).length === 1);
  check('7: number — gerundet gezeigt (12,3 bei 12,34)', shows({ form: 'number', prompt: 'Wie lang?', answers: ['12.34'], drawing: arrow(120, 100, 'l = 12,3') }).length === 1);
  check('7: number — die Zahl steht schon in der Frage (gegeben)', shows({ form: 'number', prompt: 'F = 5 N. Wie viel?', answers: ['5'], drawing: arrow(120, 100, '5 N') }).length === 0);
  check('7: number — der Index eines Namens zählt nicht (F1)', shows({ form: 'number', prompt: 'Wie viel?', answers: ['1'], drawing: arrow(120, 100, 'F1') }).length === 0);
  check('7: number — mit params gezogen', shows({ ...gen, drawing: { ...gen.drawing, elements: [...gen.drawing.elements, { type: 'text', x: 200, y: 30, text: 'Fx = {fx}', size: 14 }] } }).length === 1);
  check('7: one — die richtige Möglichkeit im Bild', shows({ form: 'one', prompt: 'Welche Kraft?', options: ['Reibung', 'Gewicht'], correct: [1], drawing: arrow(120, 100, 'Gewicht') }).length === 1);
  check('7: one — alle Möglichkeiten im Bild: nichts verraten', shows({ form: 'one', prompt: 'Welcher Pfeil ist F?', options: ['A', 'B'], correct: [1], drawing: { size: [200, 120], elements: [{ type: 'text', x: 40, y: 20, text: 'A', size: 14 }, { type: 'text', x: 160, y: 20, text: 'B', size: 14 }] } }).length === 0);
  check('7: one — ein Buchstabe ist kein Teil eines Wortes', shows({ form: 'one', prompt: 'Welcher?', options: ['A', 'B'], correct: [0], drawing: arrow(120, 100, 'Kraków') }).length === 0);
  check('7: text — die Antwort im Bild', shows({ form: 'text', prompt: 'Wie heisst die Kraft?', answers: ['Reibung'], drawing: arrow(120, 100, 'Reibung') }).length === 1);
  check('7: eine gute Frage: keine Warnung', probs({ form: 'number', prompt: 'Wie lang?', answers: ['5'], drawing: arrow(120, 100, 'l') }).length === 0);
  check('7: der Import warnt mit dem Namen der Frage', M.questionDrawingImportWarnings({ entities: [{ id: 'e', kinds: ['question'], data: { form: 'number', prompt: 'Wie lang ist er?', answers: ['5'], drawing: arrow(120, 100, '5 cm') } }] }).some((w) => w.includes('Wie lang ist er?')));

  /* check_drawing mit einer Frage (dasselbe Skript wie im Dienst). */
  const viaServer = JSON.parse(await M.recreatioDrawingCheck(JSON.stringify({ question: { form: 'number', prompt: 'Wie lang?', answers: ['5'], drawing: arrow(120, 100, '5 cm') }, devices: ['phone'], maxBoxes: 0, lang: 'pl' }), '{}'));
  check('7: check_drawing — die Antwort im Bild', viaServer.ok === false && viaServer.place === 'card' && viaServer.problems.some((p) => p.code === 'question.answerShown'), viaServer.problems);
  check('7: check_drawing — die Boxen wie verlangt', viaServer.cases.every((c) => c.boxes.length === 0));
  const optServer = JSON.parse(await M.recreatioDrawingCheck(JSON.stringify({ question: pick, option: 3, devices: ['phone'], maxBoxes: 5 }), '{}'));
  check('7: check_drawing — das Bild einer Möglichkeit', optServer.place === 'option' && optServer.devices[0].drawingPx[1] <= 144, optServer.devices?.[0]);
  const cardLay = M.pictureLayout({ text: JSON.stringify(arrow(1, 1)), place: 'card' }, { devices: ['phone'], maxBoxes: 0 });
  check('7: auf der Karte höchstens 45 % des Telefons hoch', cardLay.devices[0].drawingPx[1] <= Math.floor(844 * 0.45), cardLay.devices[0]);

  /* Die Beispiele des Formats: so, wie sie stehen, ohne eine Meldung importierbar; die interaktive Lösung erreicht ihr Ziel. */
  const fixture = JSON.parse(await readFile(fileURLToPath(new URL('./fixtures/question-drawings.json', import.meta.url)), 'utf8'));
  const checked = await M.checkImport('knowledge-base', fixture);
  check('7: die Beispiele des Formats importieren ohne Meldung', checked.ok && checked.messages.length === 0, checked.messages);
  for (const e of fixture.entities) {
    const c = M.questionCard({ id: e.ref, kinds: ['question'], data: e.data }, 'f');
    check(`7: Beispiel ${e.ref} gibt eine Karte`, c !== null);
  }
  const inter = fixture.entities.find((e) => e.data.form === 'interactive');
  const rep = M.drawingReport(inter.data);
  check('7: das interaktive Beispiel: keine Probleme, die Lösung erreicht das Ziel', rep.problems.length === 0 && rep.solved === true, rep);
  const spec = M.interactiveSpec(inter.data, () => 0.3);
  check('7: das interaktive Beispiel: eine falsche Spitze ist falsch', !M.checkInteractive(spec, { vars: { rx: 0, ry: 0 } }).correct);
}

if (failures > 0) { console.error(`app-drawing-check: ${failures} failed, ${passes} passed`); process.exit(1); }
console.log(`app-drawing-check: ${passes} checks passed`);
