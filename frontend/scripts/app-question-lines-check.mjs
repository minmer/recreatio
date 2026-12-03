/**
 * 2026-12-03 — ZEILENWENDEN IN DEN FELDERN EINER FRAGE (Eigentümer: „ein einzelnes \n in einer Frage geht verloren"), ohne Browser:
 *   1. die Karte behält sie: prompt (auch mit Wzór und als Lücke), mit Parametern; die Fakten und Fingerabdrücke bleiben die alten;
 *   2. gezeichnet (react-dom/server, die echte CardFace): „\n" ist <br>, eine Leerzeile ein Absatz, an „$$…$$" keine leere Zeile;
 *      in Möglichkeiten, Paaren (links, rechts), Reihen, Kacheln; Rückmeldung, Erklärung, Hinweise (Zapis);
 *   3. ohne „\n" ist alles wie bisher (dasselbe HTML wie ohne den neuen Weg), linksbündig nur eine Frage mit Zeilen.
 *
 *   node scripts/app-question-lines-check.mjs
 */
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-qlines-'));
const out = join(workspace, 'entry.mjs');
await build({
  stdin: {
    contents: [
      "export { questionCard } from './src/app/cogita/cards';",
      "export { plainOf, keepLines } from './src/app/cogita/schema';",
      "export { plainText } from './src/app/library/libraryMarkup';",
      "export { TexText } from './src/app/ui/tex/Tex';",
      "export { CardFace, CardPrompt } from './src/app/cogita/CardFace';",
      "export { Markup } from './src/app/cogita/ui';",
      "export { renderToStaticMarkup } from 'react-dom/server';",
      "export { createElement } from 'react';"
    ].join('\n'),
    resolveDir: process.cwd(), loader: 'ts', sourcefile: 'qlines.ts'
  },
  bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out,
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' },
  loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.webp': 'empty', '.woff2': 'empty' },
  logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(out).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { fn(); passed += 1; console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const q = (data, id = 'q1') => M.questionCard({ id, kinds: ['question'], data: { form: 'text', answers: ['x'], ...data } }, 'seed');
const html = (el) => M.renderToStaticMarkup(el);
const prompt = (card) => html(M.createElement(M.CardPrompt, { parts: card.prompt }));
const face = (card) => html(M.createElement(M.CardFace, { card, onAnswered: () => undefined, autoFocus: false }));
const tex = (text, lines = true) => html(M.createElement(M.TexText, { text, lines }));
const count = (s, re) => (s.match(re) ?? []).length;

try {
  /* 1 — die Karte ------------------------------------------------------------------------------------------------------ */
  check('card: the prompt keeps "\\n" and an empty line', () => {
    assert.equal(q({ prompt: 'A\nB' }).prompt[0].text, 'A\nB');
    assert.equal(q({ prompt: 'A\n\nB' }).prompt[0].text, 'A\n\nB');
    assert.equal(q({ prompt: '  A   x \n\n\n\n  B  ' }).prompt[0].text, 'A x\n\nB', 'spaces in a line collapse, 3+ newlines are one paragraph');
  });
  check('card: the prompt with formulas keeps its lines (the example of the owner)', () => {
    const c = q({ prompt: 'Pole prostokąta o bokach $a$ i $b$:\n$$P = a \\cdot b$$\nDane: $P$ = 72 cm², $a$ = 6 cm.\nIle wynosi bok $b$?' });
    assert.equal(c.prompt[0].text, 'Pole prostokąta o bokach $a$ i $b$:\n$$P = a \\cdot b$$\nDane: $P$ = 72 cm², $a$ = 6 cm.\nIle wynosi bok $b$?');
  });
  check('card: markup in the prompt (bold, a reference) still becomes plain text — per line', () => {
    assert.equal(q({ prompt: '**Uwaga**: [[Gniezno|@gniezno]]\nDruga linia' }).prompt[0].text, 'Uwaga: Gniezno\nDruga linia');
  });
  check('card: a prompt without "\\n" is exactly what it was', () => {
    for (const p of ['Ile to $2+2$?', 'Prosty tekst   z  odstępami', '**Gruby** tekst, [[słowo|@x]] i $$x=1$$ w środku', 'Cena: 5 $ i $x$']) {
      assert.equal(q({ prompt: p }).prompt[0].text, M.plainOf(p, p.includes('$') ? 'keep' : 'plain'), p);
    }
  });
  check('card: facts and the fingerprint do not change because of a line break (the learner keeps the history)', () => {
    const a = q({ form: 'truefalse', value: true, prompt: 'Mieszko I przyjął chrzest\nw 966 roku.' }, 't1');
    const b = q({ form: 'truefalse', value: true, prompt: 'Mieszko I przyjął chrzest w 966 roku.' }, 't1');
    assert.deepEqual(a.facts, b.facts);
    assert.equal(a.fingerprint, b.fingerprint);
    const g1 = q({ form: 'gap', answers: [], prompt: 'Stolica:\n[[Gniezno]] i [[Kraków]]' }, 'g1');
    const g2 = q({ form: 'gap', answers: [], prompt: 'Stolica: [[Gniezno]] i [[Kraków]]' }, 'g1');
    assert.equal(g1.fingerprint, g2.fingerprint);
    assert.equal(g1.answer.shown, 'Stolica:\n… i …');
    assert.deepEqual(g1.answer.pieces, ['Stolica:\n', ' i ', '']);
  });
  check('card: a generated question keeps its line break after the values are filled in', () => {
    const c = q({ form: 'number', prompt: 'Bok $a$ = {a} cm.\nIle wynosi obwód?', answers: ['{4*a}'], params: [{ name: 'a', random: [2, 9] }] }, 'p1');
    assert.ok(c !== null, 'a card');
    assert.match(c.prompt[0].text, /^Bok \$a\$ = \d cm\.\nIle wynosi obwód\?$/);
  });
  check('card: options, pairs, order items keep an inner "\\n" (as written in a JSON list)', () => {
    const one = q({ form: 'one', options: ['A\nB', 'C'], correct: [0] });
    assert.ok(one.answer.options.includes('A\nB'));
    const m = q({ form: 'match', left: ['$\\Delta T = T_k - T_p$\nszukasz $T_k$', 'L2'], right: ['R1\nR1b', 'R2'] });
    assert.ok(m.answer.left.includes('$\\Delta T = T_k - T_p$\nszukasz $T_k$') && m.answer.right.includes('R1\nR1b'));
    const o = q({ form: 'order', items: ['X\nY', 'Z'] });
    assert.ok(o.answer.items.includes('X\nY'));
  });

  /* 2 — gezeichnet ----------------------------------------------------------------------------------------------------- */
  check('drawn: prompt "A\\nB" — two lines (<br>), "A\\n\\nB" — two paragraphs', () => {
    const one = prompt(q({ prompt: 'A\nB' }));
    assert.equal(count(one, /<br\/?>/g), 1, one);
    const two = prompt(q({ prompt: 'A\n\nB' }));
    assert.equal(count(two, /<p[ >]/g), 2, two);
    assert.equal(count(two, /<br\/?>/g), 0, two);
  });
  check('drawn: prompt "A\\n$$x=1$$\\nB" — A, the formula, B; no break beside the formula (no empty line)', () => {
    const s = prompt(q({ prompt: 'A\n$$x=1$$\nB' }));
    assert.equal(count(s, /<br\/?>/g), 0, s);
    assert.equal(count(s, /data-display="1"/g), 1, s);
    assert.ok(s.indexOf('A') < s.indexOf('x=1') && s.indexOf('x=1') < s.lastIndexOf('B'), s);
  });
  check('drawn: TexText with lines — "A\\nB" one <br>, "A\\n\\nB" a paragraph gap, beside $$…$$ nothing', () => {
    assert.equal(count(tex('A\nB'), /<br\/?>/g), 1);
    assert.equal(count(tex('A\n\nB'), /tex-par/g), 1);
    assert.equal(count(tex('A\n\nB'), /<br\/?>/g), 0);
    const d = tex('A\n$$x$$\nB');
    assert.equal(count(d, /<br\/?>/g), 0, d);
    assert.equal(tex('A B $x$.', true), tex('A B $x$.', false), 'without "\\n" the same HTML as before');
  });
  check('drawn: options, match (left and right), order items with "\\n" — two lines each', () => {
    const one = face(q({ form: 'one', options: ['Opcja\ndruga linia', 'C'], correct: [0] }));
    assert.match(one, /Opcja<br\/?>druga linia/);
    const m = face(q({ form: 'match', left: ['$\\Delta T$\nszukasz $T_k$', 'L2'], right: ['R1\nR1b', 'R2'] }));
    assert.match(m, /<br\/?>szukasz/);
    assert.match(m, /R1<br\/?>R1b/);
    const o = face(q({ form: 'order', items: ['X\nY', 'Z'] }));
    assert.match(o, /X<br\/?>Y/);
  });
  check('drawn: feedback, explanation, hints (markup) — "A\\nB" two lines', () => {
    for (const text of ['Rückmeldung A\nRückmeldung B']) assert.match(html(M.createElement(M.Markup, { text })), /A<br\/?>Rückmeldung B/);
  });
  check('drawn: a multi-line prompt is a left-aligned block; one without "\\n" keeps the class it had', () => {
    assert.match(prompt(q({ prompt: 'A\nB' })), /class="cg-prompt is-lines"/);
    assert.match(prompt(q({ prompt: 'A B $$x$$ C' })), /class="cg-prompt"/);
  });
  check('drawn: a prompt without "\\n" — the same HTML as the plain prompt markup always gave', () => {
    const p = 'Ile wynosi $2+2$? To **proste**.';
    const card = q({ prompt: p });
    assert.equal(prompt(card), html(M.createElement(M.CardPrompt, { parts: [{ text: M.plainOf(p, 'keep') }] })));
  });
  check('drawn: no way to inject HTML through a line break', () => {
    const s = prompt(q({ prompt: '<b>x</b>\n<script>alert(1)</script>' }));
    assert.ok(!s.includes('<script>') && !s.includes('<b>x'), s);
    const t2 = tex('<img src=x onerror=alert(1)>\nB');
    assert.ok(!t2.includes('<img'), t2);
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
