/**
 * 2026-11-20 — RÜCKMELDUNGEN ZU KARTEN, FRAGEN UND FOLIEN (`cogita/feedback.ts`), ohne Browser:
 *   1. gelesen wird duldsam (eine fremde Art, ein fehlendes Ziel: keine Rückmeldung; zu langer Text gekürzt);
 *   2. das Ziel einer Karte: eine Frage (ohne Vorlage) oder eine Karte einer Vorlage; dasselbe Ziel über den Schlüssel der Karte;
 *   3. für die KI: bleibende Namen (`@…`), die Art in Worten, offen vor erledigt, kein Konto, kein Name eines Menschen;
 *   4. nie im JSON des Kurses (Export) — eine Rückmeldung ist kein Bau der Baza;
 *   5. 2026-12-13 — an einem Schritt eines Ablaufs: Ablauf und Schritt im Ziel (gelesen, gespeichert, für die KI als @name + Schritt),
 *      jeder Schritt, der etwas zeigt, hat das Zeichen (Satz einer Figur, Schritt ohne Eintrag), nie doppelt an einer Folie.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-feedback-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `export * as FB from '${app}cogita/feedback';\nexport { DOC_KINDS } from '${app}cogita/kinds';\n` +
  `export { FlowPlayer, contentOfLibrary } from '${app}cogita/FlowPlayer';\nexport { memoryBase } from '${app}cogita/memoryBase';\nexport { CogitaContext } from '${app}cogita/ui';\n` +
  `export { createElement } from 'react';\nexport { renderToStaticMarkup } from 'react-dom/server';\n`);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error' });
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
try {
  const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const { FB, DOC_KINDS } = M;
  assert.ok(DOC_KINDS.includes('feedback'));
  assert.equal(FB.readFeedback('x', { category: 'weird', target: { kind: 'card' } }), null);
  assert.equal(FB.readFeedback('x', { category: 'good' }), null);
  const long = FB.readFeedback('x', { category: 'language', target: { kind: 'slide', entity: 'e1', label: 'A' }, text: 'x'.repeat(5000), at: '2026-11-20T10:00:00Z' });
  assert.equal(long.text.length, FB.FEEDBACK_TEXT_MAX); assert.equal(long.state, 'open'); assert.equal(long.target.kind, 'slide');
  ok('read tolerantly: unknown category or no target is no feedback; long text cut; open by default');

  const question = FB.cardTarget({ key: 'k-q', entity: 'q1', label: 'Kiedy?' });
  const fromTemplate = FB.cardTarget({ key: 'k-t', entity: 'p1', template: 't1', label: 'Jan → 1815' });
  assert.deepEqual(question, { kind: 'question', entity: 'q1', card: 'k-q', label: 'Kiedy?' });
  assert.deepEqual(fromTemplate, { kind: 'card', entity: 'p1', template: 't1', card: 'k-t', label: 'Jan → 1815' });
  assert.ok(FB.sameTarget(question, { kind: 'question', card: 'k-q', label: '' }));
  assert.ok(!FB.sameTarget(question, { kind: 'question', card: 'k-other', label: '' }));
  assert.ok(FB.sameTarget({ kind: 'slide', entity: 's1', label: '' }, { kind: 'slide', entity: 's1', label: 'x' }));
  ok('targets: a question is its own card, a template card names entity + template; the same card by its key, a slide by its entry');

  const docs = [
    { id: 'f1', data: FB.feedbackData({ target: question, category: 'wrong', text: ' Odpowiedź to 1815, nie 1816. ', at: '2026-11-19T10:00:00Z', state: 'open' }) },
    { id: 'f2', data: FB.feedbackData({ target: fromTemplate, category: 'good', text: '', at: '2026-11-20T10:00:00Z', state: 'done' }) },
    { id: 'f3', data: FB.feedbackData({ target: { kind: 'slide', entity: 's1', label: 'Becchi' }, category: 'language', text: 'Literówka', at: '2026-11-20T11:00:00Z', state: 'open' }) }
  ];
  const lib = {
    docs: (k) => (k === 'feedback' ? docs : []),
    entity: (id) => ({ q1: { id: 'q1' }, p1: { id: 'p1' }, s1: { id: 's1' } })[id],
    label: (e) => ({ q1: 'Kiedy urodził się?', p1: 'Jan Bosko', s1: 'Becchi' })[e.id],
    templates: () => [{ id: 't1', name: 'Osoba → rok' }]
  };
  const named = (id) => ({ q1: 'bosko/q1', p1: 'bosko/jan', s1: 'bosko/becchi', t1: 'osoba-rok' })[id] ?? id;
  const ai = FB.feedbackForAi(lib, named);
  assert.deepEqual(ai.map((x) => x.id), ['f3', 'f1', 'f2']);
  assert.deepEqual(ai[1].target, { kind: 'question', entity: '@bosko/q1', entityTitle: 'Kiedy urodził się?', card: 'k-q', shownAs: 'Kiedy?' });
  assert.equal(ai[1].text, 'Odpowiedź to 1815, nie 1816.');
  assert.equal(ai[2].target.template, '@osoba-rok'); assert.equal(ai[2].target.templateName, 'Osoba → rok');
  assert.ok(ai.every((x) => typeof x.means === 'string' && !('by' in x) && !('account' in x)));
  ok('for the AI: lasting names, the category in words, open before done (newest first), no person');

  const file = FB.feedbackExport(lib, 'Bosko', named, false, '2026-12-03T10:00:00Z');
  assert.equal(file.format, FB.FEEDBACK_FORMAT); assert.equal(file.base, 'Bosko'); assert.equal(file.exportedAt, '2026-12-03T10:00:00Z');
  assert.deepEqual(file.feedback.map((x) => x.id), ['f3', 'f1']);
  assert.ok(String(file.howToResolve).includes('"state": "done"'));
  assert.deepEqual(FB.feedbackExport(lib, 'Bosko', named, true).feedback.map((x) => x.id), ['f3', 'f1', 'f2']);
  ok('as a file (private worlds): the same rows as get_feedback, open only unless done is asked for, with how to resolve them');

  /* 5. 2026-12-13 — an einem Schritt eines Ablaufs. */
  const atStep = { kind: 'step', flow: 'fl1', step: 'ch', label: 'Wybór · ch' };
  const stored = FB.readFeedback('f9', FB.feedbackData({ target: atStep, category: 'unclear', text: 'Nie wiadomo, co wybrać.', at: '2026-12-13T10:00:00Z', state: 'open' }));
  assert.deepEqual(stored.target, atStep);
  assert.deepEqual(FB.readFeedback('f8', { category: 'good', target: { kind: 'slide', entity: 's1', flow: 'fl1', step: 'a', label: '' } }).target, { kind: 'slide', entity: 's1', flow: 'fl1', step: 'a', label: '' });
  assert.equal(FB.readFeedback('f7', { category: 'good', target: { kind: 'weird', label: '' } }).target.kind, 'entry');
  assert.ok(FB.sameTarget(atStep, { kind: 'step', flow: 'fl1', step: 'ch', label: 'x' }));
  assert.ok(!FB.sameTarget(atStep, { kind: 'step', flow: 'fl1', step: 'other', label: '' }));
  assert.ok(!FB.sameTarget(atStep, { kind: 'step', flow: 'fl2', step: 'ch', label: '' }));
  assert.ok(FB.sameTarget({ kind: 'slide', entity: 's1', flow: 'fl1', step: 'a', label: '' }, { kind: 'slide', entity: 's1', label: '' }), 'a slide keeps its comments in every flow');
  assert.ok(!FB.sameTarget(atStep, { kind: 'slide', entity: 's1', flow: 'fl1', step: 'ch', label: '' }), 'a step comment is not a slide comment');
  assert.deepEqual(FB.placedTarget({ kind: 'slide', entity: 's1', label: '' }, { flow: 'fl1', step: 'a' }), { kind: 'slide', entity: 's1', label: '', flow: 'fl1', step: 'a' });
  assert.deepEqual(FB.placedTarget(atStep, { flow: 'other', step: 'x' }), atStep);
  assert.deepEqual(FB.placedTarget(question, null), question);
  const stepDocs = [...docs, { id: 'f9', data: FB.feedbackData({ target: atStep, category: 'unclear', text: 'Nie wiadomo.', at: '2026-12-13T10:00:00Z', state: 'open' }) },
    { id: 'f10', data: FB.feedbackData({ target: { kind: 'slide', entity: 's1', flow: 'fl1', step: 'a', label: 'Becchi' }, category: 'good', text: '', at: '2026-12-13T09:00:00Z', state: 'open' }) }];
  const lib2 = { ...lib, docs: (k) => (k === 'feedback' ? stepDocs : k === 'flow' ? [{ id: 'fl1', data: { name: 'Sowa z rysą' } }] : []) };
  const named2 = (id) => (id === 'fl1' ? 'sowa/f' : named(id));
  const ai2 = FB.feedbackForAi(lib2, named2);
  assert.deepEqual(ai2.find((x) => x.id === 'f9').target, { kind: 'step', flow: '@sowa/f', flowName: 'Sowa z rysą', step: 'ch', shownAs: 'Wybór · ch' });
  assert.deepEqual(ai2.find((x) => x.id === 'f10').target, { kind: 'slide', entity: '@bosko/becchi', entityTitle: 'Becchi', flow: '@sowa/f', flowName: 'Sowa z rysą', step: 'a', shownAs: 'Becchi' });
  assert.equal(ai2.find((x) => x.id === 'f1').target.flow, undefined, 'feedback outside a flow has no flow');
  ok('at a step of a flow: flow and step round-trip (read, stored), match by step, slides keep theirs; for the AI the flow as @name with its name and the step id');

  /* Gezeichnet (ohne Browser): wer schreibt, sieht das Zeichen an jedem Schritt, der etwas zeigt — genau eines. */
  const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
  const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
  const world = {
    format: 'recreatio.cogita.course',
    kinds: [
      { ref: '@l/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }] },
      { ref: '@l/k/postac', name: 'Postać', label: '{imie}', fields: [{ key: 'imie', label: 'Imię', type: 'line' }] }
    ],
    entities: [
      { ref: '@l/s1', kinds: ['@l/k/slajd'], data: { tytul: 'Jaskinia', tekst: 'Klasa stoi w Jaskini Łokietka.' } },
      { ref: '@l/jan', kinds: ['@l/k/postac'], data: { imie: 'Jan' } },
      { ref: '@l/zdanie', kinds: ['@l/k/slajd'], data: { tytul: 'Zdanie Jana', tekst: 'Ciemno tu!' } }
    ],
    flows: [
      { ref: '@l/f/line', name: 'Kwestia', graph: { nodes: [node('l1', 'line', { character: '@l/jan', of: '@l/zdanie' }), node('z', 'end')], edges: [edge('l1', 'next', 'z')] } },
      { ref: '@l/f/inline', name: 'Na miejscu', graph: { nodes: [node('i1', 'show', { of: '@l/s1', open: 'inline' }), node('z', 'end')], edges: [edge('i1', 'next', 'z')] } },
      { ref: '@l/f/bare', name: 'Tylko obraz', graph: { nodes: [node('b1', 'show', { title: 'Mapa jaskini', image: '@l/m/obraz', alt: 'Mapa' }), node('z', 'end')], edges: [edge('b1', 'next', 'z')] } },
      { ref: '@l/f/choice', name: 'Wybór', graph: { nodes: [node('c1', 'choice', { title: 'Dokąd?', options: [{ label: 'W lewo' }, { label: 'W prawo' }] }), node('z', 'end')], edges: [edge('c1', 'o0', 'z'), edge('c1', 'o1', 'z')] } }
    ],
    media: [{ ref: '@l/m/obraz', name: 'Mapa', mime: 'image/png', package: 'media/mapa.png' }]
  };
  const made = await M.memoryBase(world);
  if ('error' in made) throw new Error(made.error);
  const base = made.lib;
  const set = await base.cards();
  const content = M.contentOfLibrary(base, set.cards);
  const flowOf = (ref) => content.flow(base.docs('flow').find((d) => d.data._ref === ref.slice(1)).id);
  const writer = new Proxy(base, { get: (o, k) => (k === 'writes' ? true : (typeof o[k] === 'function' ? o[k].bind(o) : o[k])) });
  const draw = (flow, writes = true) => {
    const was = console.error;
    console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
    const ctxValue = { lib: writes ? writer : base, name: 'Podgląd', writes, keyOf: async () => undefined, keyIn: async () => undefined, who: null };
    try { return M.renderToStaticMarkup(M.createElement(M.CogitaContext.Provider, { value: ctxValue }, M.createElement(M.FlowPlayer, { flow, content, learner: null, gate: false }))); }
    catch (e) { return `RENDER ERROR ${e instanceof Error ? e.stack : String(e)}`; }
    finally { console.error = was; }
  };
  const count = (html) => (html.match(/data-feedback-open=""/g) ?? []).length;
  const line = draw(flowOf('@l/f/line'));
  assert.ok(!line.startsWith('RENDER ERROR'), line.slice(0, 400));
  const lineFlow = flowOf('@l/f/line').id;
  assert.equal(count(line), 1, line);
  assert.match(line, /<div class="cg-bubble" data-bubble="[^"]+"><span class="cg-fb[^"]*" data-feedback="[^"]+" data-feedback-step="l1">/);
  const inline = draw(flowOf('@l/f/inline'));
  assert.ok(inline.includes('cg-flow-inline'));
  assert.equal(count(inline), 1, 'the slide shows its own sign, the step adds none');
  assert.ok(inline.includes('data-feedback-step="i1"'));
  const bare = draw(flowOf('@l/f/bare'));
  assert.equal(count(bare), 1, bare);
  assert.ok(bare.includes('data-feedback="b1" data-feedback-step="b1"'), 'a step with only a picture: one sign for the step');
  const choice = draw(flowOf('@l/f/choice'));
  assert.equal(count(choice), 1);
  assert.ok(choice.includes('data-feedback-step="c1"'), 'a choice without a slide: one sign for the choice');
  assert.equal(count(draw(flowOf('@l/f/line'), false)) + count(draw(flowOf('@l/f/choice'), false)), 0, 'not for readers');
  assert.ok(typeof lineFlow === 'string');
  ok('drawn: a line of a character, an inline slide, a step with only a picture and a choice each carry exactly one sign with their step — none for readers');
  console.log(`\n${passed} passed, 0 failed`);
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
  process.exit(process.exitCode ?? 0);
}
