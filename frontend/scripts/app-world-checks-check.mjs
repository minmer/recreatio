/**
 * 2026-11-22 (Eigentümer, „Gute Welten", I2) — DIE KONTROLLE EINER WELT (`src/app/cogita/worldChecks.ts`), ohne Browser:
 *   1. eine kleine Welt, gebaut, um JEDE Prüfung auszulösen — und an den Stellen, die stimmen, nichts;
 *   2. dieselbe Welt als Abschrift für AI (wie `aiSnapshot.ts`), im Dienst-Bündel (`backend/Api/Library/ImportCheck.js`,
 *      `recreatioWorldChecks`) in einem nackten JavaScript-Kontext (wie Jint): dieselben Befunde;
 *   3. die Hilfen: Wörter einer Folie, fast gleiche Tags;
 *   6. 2026-12-26: die Regeln des neuen Leitfadens — die richtige als Mitte der anderen (gute und schlechte Fragen), Felder einer anderen
 *      Art, immer gleich viele richtige, leere Wahlen, Gebiete ohne Frage, Laboratorien ohne Gruppe, der Unterricht ohne Regeln für Pfade.
 *
 *   node scripts/app-world-checks-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const workspace = await mkdtemp(join(tmpdir(), 'app-world-checks-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase } from '${app}cogita/memoryBase';
export { worldChecks, wordCount, nearSame, teachingSteps } from '${app}cogita/worldChecks';
export { exportSetup, nameIn, planImport } from '${app}cogita/json';
export { readFlow } from '${app}cogita/flow';
export { feedbackForAi } from '${app}cogita/feedback';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { centreOf } from '${app}cogita/questionCentre';
export { foreignFields } from '${app}cogita/worldChecks';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };

/* -- Eine Welt, die jede Prüfung auslöst ------------------------------------------------------------------------------- */
const q = (ref, about, data) => ({ ref, kinds: ['question'], data: { form: 'one', about: about === null ? [] : [about], ...data } });
const longWords = Array.from({ length: 150 }, (_, i) => `słowo${i}`).join(' ');
const world = {
  format: 'recreatio.cogita.course', version: 1, name: 'Świat do kontroli',
  kinds: [
    { ref: '@w2/tag', name: 'Tag', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'nad', label: 'Nad', type: 'ref', to: ['@w2/tag'], multi: true, tag: 'up' }] },
    { ref: '@w2/temat', name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: ['@w2/temat'], multi: true, prerequisite: 'up' }, { key: 'tagi', label: 'Tagi', type: 'ref', to: ['@w2/tag'], multi: true, tag: 'up' }] },
    { ref: '@w2/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'blocks' }, { key: 'wyjasnia', label: 'Wyjaśnia', type: 'ref', to: ['@w2/temat'] }] },
    { ref: '@w2/jednostka', name: 'Jednostka', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: ['@w2/temat'], multi: true, prerequisite: 'up' }] }
  ],
  entities: [
    { ref: '@w2/tag/mech', kinds: ['@w2/tag'], data: { nazwa: 'Mechanika' } },
    { ref: '@w2/tag/optyka', kinds: ['@w2/tag'], data: { nazwa: 'Optyka' } },
    { ref: '@w2/tag/optyki', kinds: ['@w2/tag'], data: { nazwa: 'Optyki' } },
    { ref: '@w2/t1', kinds: ['@w2/temat'], data: { nazwa: 'Ruch', tagi: ['@w2/tag/mech'] } },
    { ref: '@w2/t2', kinds: ['@w2/temat'], data: { nazwa: 'Prędkość', wymaga: ['@w2/t1'], tagi: ['@w2/tag/optyka'] } },
    { ref: '@w2/t3', kinds: ['@w2/temat'], data: { nazwa: 'Siła', tagi: ['@w2/tag/optyki'] } },
    { ref: '@w2/t4', kinds: ['@w2/temat'], data: { nazwa: 'Kąt', wymaga: ['@w2/t5'] } },
    { ref: '@w2/t5', kinds: ['@w2/temat'], data: { nazwa: 'Łuk', wymaga: ['@w2/t4'] } },
    { ref: '@w2/u1', kinds: ['@w2/jednostka'], data: { nazwa: 'Jednostka 1', wymaga: ['@w2/t2'] } },
    ...[1, 2, 3, 4, 41, 42].map((n) => ({ ref: `@w2/s${n}`, kinds: ['@w2/slajd'], data: { tytul: `Ruch ${n}`, tekst: [{ type: 'paragraph', text: `Krótki tekst ${n}.` }], wyjasnia: '@w2/t1' } })),
    { ref: '@w2/s5', kinds: ['@w2/slajd'], data: { tytul: 'Prędkość', tekst: [{ type: 'paragraph', text: 'Prędkość to droga w czasie.' }], wyjasnia: '@w2/t2' } },
    { ref: '@w2/sdlugi', kinds: ['@w2/slajd'], data: { tytul: 'Za długi', tekst: [{ type: 'paragraph', text: longWords }], wyjasnia: '@w2/t1' } },
    { ref: '@w2/sklik', kinds: ['@w2/slajd'], data: { tytul: 'Klik', tekst: [{ type: 'paragraph', text: 'Teraz kliknij dalej, aby iść.' }], wyjasnia: '@w2/t2' } },
    q('@w2/qflash', '@w2/t1', { form: 'flash', prompt: 'Co to jest ruch?', back: 'Zmiana położenia.' }),
    ...['a', 'b', 'c', 'd', 'e'].map((x, i) => q(`@w2/q${x}`, '@w2/t1', {
      prompt: `Pytanie ${x}?`, options: [`Najdłuższa poprawna odpowiedź ${x}`, 'Krótka', 'Inna', 'Jeszcze'], correct: [0],
      ...(i === 0 ? { tags: ['', 'myli-predkosc', 'myli-predkosci', 'zle-jednostki'] } : {})
    })),
    q('@w2/v1', '@w2/t2', { prompt: 'Głos 1?', options: ['A', 'B', 'C', 'D'], correct: [1], tags: ['blad-a', '', 'blad-c', 'blad-d'], feedback: ['x', 'y', 'z', 'w'], core: true }),
    q('@w2/v2', '@w2/t2', { prompt: 'Głos 2?', options: ['A', 'B', 'C', 'D'], correct: [2], tags: ['blad-a', 'blad-b', '', 'blad-d'], feedback: ['x', 'y', 'z', 'w'] }),
    q('@w2/qt3', '@w2/t3', { prompt: 'Siła?', options: ['Tak', 'Nie'], correct: [0], feedback: ['a', 'b'] }),
    q('@w2/q4', '@w2/t4', { prompt: 'Kąt?', options: ['Tak', 'Nie'], correct: [0], feedback: ['a', 'b'] }),
    q('@w2/q5', '@w2/t5', { prompt: 'Łuk?', options: ['Tak', 'Nie'], correct: [0], feedback: ['a', 'b'] }),
    q('@w2/qnic', null, { prompt: 'O niczym?', options: ['Tak', 'Nie'], correct: [0], feedback: ['a', 'b'] }),
    /* 2026-11-26 — Fragen der Klasse: eine im Turm (ein Befund), eine ohne Turm (in Ordnung, kein „noTower"). */
    q('@w2/klasa', '@w2/t2', { prompt: 'Jak myślicie?', options: ['A', 'B', 'C', 'D'], correct: [0], tags: ['', 'b', 'c', 'd'], feedback: ['x', 'y', 'z', 'w'], use: 'lesson' }),
    q('@w2/klasa2', null, { prompt: 'Jak myślicie 2?', options: ['A', 'B', 'C', 'D'], correct: [0], tags: ['', 'b', 'c', 'd'], feedback: ['x', 'y', 'z', 'w'], use: 'lesson' })
  ],
  flows: [
    {
      ref: '@w2/f1', name: 'Pierwsza droga', look: 'reading', unit: '@w2/u1', start: 's1',
      graph: {
        nodes: [
          ...[1, 2, 3, 4, 41, 42].map((n) => ({ id: `s${n}`, type: 'show', config: { of: `@w2/s${n}` } })),
          { id: 'qa', type: 'question', config: { of: '@w2/qa' } }, { id: 'qb', type: 'question', config: { of: '@w2/qb' } }, { id: 'qc', type: 'question', config: { of: '@w2/qc', onWrong: { show: ['@w2/s5'], then: 'continue' } } },
          { id: 's5', type: 'show', config: { of: '@w2/s5' } },
          { id: 'ch', type: 'choice', config: { options: [{ label: 'Bardzo długa nazwa tej możliwości na rozwidleniu', hint: 'Podpowiedź'.repeat(12) }, { label: 'Krótko' }] } },
          { id: 'z1', type: 'question', config: { of: '@w2/v1' } }, { id: 'z2', type: 'question', config: { of: '@w2/v2' } }, { id: 'z3', type: 'question', config: { of: '@w2/qd' } },
          { id: 'z4', type: 'question', config: { of: '@w2/qe' } }, { id: 'z5', type: 'question', config: { of: '@w2/qflash' } },
          { id: 'koniec', type: 'end', config: {} }
        ],
        edges: [
          ['s1', 'next', 's2'], ['s2', 'next', 's3'], ['s3', 'next', 's4'], ['s4', 'next', 's41'], ['s41', 'next', 's42'], ['s42', 'next', 'qa'],
          ['qa', 'right', 'qb'], ['qa', 'wrong', 'qb'], ['qb', 'right', 'qc'], ['qb', 'wrong', 'qc'], ['qc', 'right', 's5'], ['qc', 'wrong', 's5'],
          ['s5', 'next', 'ch'], ['ch', 'o0', 'z1'], ['ch', 'o1', 'z1'],
          ['z1', 'right', 'z2'], ['z1', 'wrong', 'z2'], ['z2', 'right', 'z3'], ['z2', 'wrong', 'z3'], ['z3', 'right', 'z4'], ['z3', 'wrong', 'z4'],
          ['z4', 'right', 'z5'], ['z4', 'wrong', 'z5'], ['z5', 'right', 'koniec'], ['z5', 'wrong', 'koniec']
        ].map(([from, out, to], i) => ({ id: `e${i}`, from, out, to, in: 'in' }))
      }
    },
    {
      ref: '@w2/f2', name: 'Druga droga', look: 'reading', use: 'self', unit: '@w2/u1', start: 'op',
      graph: {
        nodes: [
          { id: 'op', type: 'choice', config: { of: '@w2/s5', hold: true, options: [{ label: 'Umiem' }, { label: 'Wytłumacz' }] } },
          { id: 'pr', type: 'question', config: { of: '@w2/v2', predict: true } },
          { id: 'q2', type: 'question', config: { of: '@w2/qe' } },
          { id: 'h', type: 'show', config: { of: '@w2/sklik', remedial: true } },
          { id: 'koniec', type: 'end', config: {} }
        ],
        edges: [['op', 'o0', 'pr'], ['op', 'o1', 'q2'], ['pr', 'right', 'koniec'], ['pr', 'wrong', 'q2'], ['q2', 'right', 'koniec'], ['q2', 'wrong', 'h'], ['h', 'next', 'koniec']]
          .map(([from, out, to], i) => ({ id: `g${i}`, from, out, to, in: 'in' }))
      }
    }
  ],
  /* 2026-12-06 — dazu ein Pfad zum Selbstlernen, wie der Leitfaden ihn will: Eröffnung (choice mit of + hold), die Aufgabe „predict", Hilfe nach einem Fehler. */
  /* 2026-12-18 — Weltmodell: eine Helfergruppe, deren Geschichte keinen Turm verlinkt; ein Labor mit einer Aufgabe ohne prüfbare Frage. */
  episodes: [{ ref: '@w2/ep/pusty', name: 'Pusty odcinek', kind: 'story', segments: [{ id: 's1', name: 'Nic', text: 'Bez wież.' }] }],
  worksheets: [{ ref: '@w2/ark', name: 'Ark', phases: [{ id: 'p1', name: 'Faza', tasks: [{ id: 't1', title: 'Zadanie bez pytania', text: 'Opisz.' }] }] }],
  settings: [{ helpers: [{ name: 'Sowa', stories: ['@w2/ep/pusty'] }] }],
  views: [{ ref: '@w2/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@w2/temat' } }], landscape: { style: 'world' } }]
};

try {
  const made = await m.memoryBase(world, { libraryId: 'w2-swiat', areaId: 'w2-obszar' });
  assert.ok(!('error' in made), made.error);
  const lib = made.writer;
  const qflash = lib.byImportRef('w2/qflash', 'entity').id;
  /* Ein Ablauf ohne Schritte (der Import nimmt ihn nicht an — in der Baza kann er trotzdem stehen). */
  await lib.saveDoc('flow', { name: 'Pusta', look: 'reading', graph: { nodes: [], edges: [] } });
  await lib.saveDoc('feedback', { target: { kind: 'question', entity: qflash, label: 'Co to jest ruch?' }, category: 'wrong', text: 'To nie jest pytanie.', at: '2026-11-22T10:00:00Z', state: 'open' });
  await lib.saveDoc('feedback', { target: { kind: 'question', entity: qflash, label: 'Co to jest ruch?' }, category: 'good', text: 'Już poprawione.', at: '2026-11-21T10:00:00Z', state: 'done' });
  const { cards } = await lib.cards();
  const report = m.worldChecks(lib, { cards });
  const codes = new Set(report.findings.map((f) => f.code));
  const of = (code) => report.findings.filter((f) => f.code === code);
  const name = (ref) => lib.label(lib.entity(lib.byImportRef(ref, 'entity').id));

  /* -- 1. Jede Prüfung ------------------------------------------------------------------------------------------------- */
  const expected = ['question.flash', 'question.noTower', 'question.untaught', 'question.noFeedback', 'question.classInTower', 'tower.noCore', 'tower.longestCorrect', 'tower.lengthSpread',
    'slide.long', 'question.noExplanation', 'question.noExplainSlide', 'path.wrongSameAsRight', 'path.helpRepeatsMain', 'path.roads', 'path.repeatsAtEnd', 'path.severalTowers', 'path.slidesInRow', 'path.questionsInRow', 'line.ticket', 'fork.labelLong',
    'fork.hintLong', 'mistakeTag.noHelp', 'mistakeTag.nearDuplicate', 'mistakeTag.usedOnce', 'tag.usedOnce', 'tag.nearDuplicate', 'levels.standard',
    'feedback.open', 'flow.preview', 'preview.slides', 'map.cycle', 'helper.noTowers', 'laboratory.noCheck', 'question.noPath'];
  const missing = expected.filter((c) => !codes.has(c));
  assert.deepEqual(missing, [], `checks that did not fire: ${missing.join(', ')} — got ${[...codes].join(', ')}`);
  ok(`every check fires on a world built for it (${expected.length} codes; ${report.findings.length} findings)`);

  assert.equal(of('question.flash')[0].weight, 'must');
  assert.equal(of('question.flash')[0].entity.name, '@w2/qflash', 'the entity comes with its lasting name');
  assert.equal(of('question.flash')[0].tower.label, 'Ruch');
  assert.ok(of('flow.preview').some((f) => f.weight === 'must'), 'an error of a flow (an empty flow) is a must');
  assert.deepEqual(report.findings.map((f) => f.weight), [...report.findings.map((f) => f.weight)].sort((a, b) => ['must', 'should', 'info'].indexOf(a) - ['must', 'should', 'info'].indexOf(b)), 'must first, then should, then info');
  assert.equal(report.counts.must + report.counts.should + report.counts.info, report.findings.length);
  assert.equal(report.codes.reduce((n, c) => n + c.count, 0), report.findings.length);
  ok('flash and flow errors are "must"; findings carry the entity (lasting name), its tower and path; ordered must → should → info; counts add up');

  assert.ok(of('question.untaught').some((f) => f.entity.name === '@w2/qt3') && !of('question.untaught').some((f) => ['@w2/qa', '@w2/v1'].includes(f.entity.name)), 'only the question whose tower no slide teaches');
  assert.deepEqual(of('question.noTower').map((f) => f.entity.name), ['@w2/qnic']);
  assert.ok(of('question.noFeedback').some((f) => f.entity.name === '@w2/qa') && !of('question.noFeedback').some((f) => f.entity.name === '@w2/v1'), 'feedback per option counted');
  ok('questions: untaught only where no slide teaches the tower or what it requires; belonging to no tower; options without feedback');

  const towersOf = (code) => of(code).map((f) => f.tower?.label);
  assert.ok(towersOf('tower.noCore').includes('Ruch') && !towersOf('tower.noCore').includes('Prędkość'), 'a tower with a core question is fine');
  assert.deepEqual(of('question.classInTower').map((f) => [f.entity.name, f.tower?.label]), [['@w2/klasa', 'Prędkość']], 'a class question (use lesson) in a tower is a finding; one without a tower is fine');
  assert.ok(!codes.has('tower.fewVote'), 'towers need no vote questions any more (2026-11-26)');
  const t2 = lib.byImportRef('w2/t2', 'entity').id;
  const klasa = lib.byImportRef('w2/klasa', 'entity').id;
  const mapIn = m.worldInputOf(lib, cards, {});
  assert.ok(!mapIn.cards.some((c) => c.question === klasa) && mapIn.cards.some((c) => c.about.includes(t2)), 'the map takes no lesson-only question into a tower');
  assert.deepEqual(towersOf('tower.longestCorrect'), ['Ruch']);
  assert.ok(!codes.has('tower.positions'), 'the position of the correct option is not checked any more (the app shuffles the options)');
  ok('towers: key question, the correct option longest too often; class questions stay out of towers');

  /* 2026-12-06 — Eröffnung, Hilfe nach einem Fehler, Rückmeldung und die Folie zu jeder Frage. */
  /* 2026-12-20 — a path offers ONE way: a fork is a note (nothing asks for an opening any more); only more than three options are too many. */
  assert.ok(!codes.has('path.noOpening') && !codes.has('path.longClosing'), 'the rules „opening" and „closing questions" are gone');
  assert.deepEqual(of('path.roads').map((f) => [f.path.name, f.weight, f.step]), [['@w2/f1', 'info', 'ch'], ['@w2/f2', 'info', 'op']], 'a fork of two roads is only a note');
  assert.ok(of('path.wrongSameAsRight').some((f) => f.step === 'qa' && f.path.name === '@w2/f1') && !of('path.wrongSameAsRight').some((f) => ['qc', 'q2', 'pr'].includes(f.step)), 'wrong = right without help is a finding; onWrong, an own help step and the opening task are not');
  assert.deepEqual(of('path.helpRepeatsMain').map((f) => [f.step, f.path.name]), [['qc', '@w2/f1']], 'help that shows a main-path slide');
  assert.ok(of('question.noExplanation').some((f) => f.entity.name === '@w2/qflash') && !of('question.noExplanation').some((f) => f.entity.name === '@w2/qa'), 'forms without options need their explanation');
  assert.ok(of('question.noExplainSlide').some((f) => f.entity.name === '@w2/qa') && !of('question.noExplainSlide').some((f) => f.entity.name === '@w2/klasa2'), 'tower questions name their slide; class questions need none');
  assert.ok(!of('flow.preview').some((f) => /some paths/.test(f.message) && f.message.includes('Głos 2')), 'the opening task (predict) need not lie on every road');
  assert.equal(of('slide.long')[0].weight, 'info');
  ok('roads of a path, wrong = right, help repeating a main slide, explanation and explaining slide per question; the opening task is not a class question; slide.long is info');

  assert.deepEqual(of('slide.long').map((f) => f.entity.name), ['@w2/sdlugi']);
  const path = of('path.severalTowers')[0];
  assert.ok(path.message.includes('Ruch') && path.message.includes('Prędkość') && path.path.name === '@w2/f1', path.message);
  assert.equal(of('path.slidesInRow')[0].step, 's1');
  assert.equal(of('path.questionsInRow')[0].step, 'qa');
  /* 2026-12-26 — two hints at the rhythm: info, the count they saw, no number to keep. */
  for (const [code, seen] of [['path.slidesInRow', 6], ['path.questionsInRow', 3]]) {
    const f = of(code)[0];
    assert.ok(f.weight === 'info' && f.message.includes(String(seen)) && !/at most|\d/.test(f.message.replace(String(seen), '').replace(/“[^”]*”/g, '')) && !/\d/.test(f.fix), `${f.weight}: ${f.message} ${f.fix}`);
  }
  assert.deepEqual(of('path.repeatsAtEnd').map((f) => [f.path.name, f.weight]), [['@w2/f1', 'should']], 'five questions at the end of a path repeat it');
  assert.ok(of('path.repeatsAtEnd')[0].message.includes('5'), of('path.repeatsAtEnd')[0].message);
  assert.ok(of('line.ticket')[0].message.includes('Prędkość') && of('line.ticket')[0].tower.label === 'Ruch', of('line.ticket')[0].message);
  assert.equal(of('fork.labelLong')[0].step, 'ch');
  assert.equal(of('fork.hintLong').length, 1);
  assert.ok(!of('flow.preview').some((f) => f.message.includes('Bardzo długa nazwa') && /(32|100)/.test(f.message)), `the preview's own sentence about the fork is not repeated: ${of('flow.preview').map((f) => f.message).join(' | ')}`);
  ok('paths: two towers on one path, 6 slides and 3 questions in a row (info, no number to keep, with the step), a closing block of 5, a ticket beyond the first tower, a long fork label and hint');

  assert.ok(of('mistakeTag.noHelp')[0].message.includes('myli-predkosc') && of('mistakeTag.noHelp')[0].path.name === '@w2/f1');
  assert.ok(of('mistakeTag.nearDuplicate')[0].message.includes('myli-predkosc') && of('mistakeTag.nearDuplicate')[0].message.includes('myli-predkosci'));
  assert.ok(!of('mistakeTag.nearDuplicate').some((f) => f.message.includes('blad-a') && f.message.includes('blad-b')), '„blad-a" and „blad-b" are different errors');
  assert.ok(of('tag.nearDuplicate')[0].message.includes('Optyka') && of('tag.nearDuplicate')[0].message.includes('Optyki'));
  assert.ok(of('tag.usedOnce').some((f) => f.message.includes('Mechanika')));
  ok('tags: error tags without help in the path, near duplicates (not different letters), map tags used once and near duplicates');

  const fb = of('feedback.open');
  assert.equal(fb.length, 1, 'one open item (the done one does not count)');
  assert.ok(fb[0].weight === 'should' && fb[0].entity.name === '@w2/qflash' && fb[0].message.includes('wrong'.slice(0, 0)), fb[0].message);
  assert.equal(of('levels.standard')[0].weight, 'info');
  ok('open feedback per entry (done items do not count); the conquest levels differ from the standard — info only');

  /* Die Stufen nach dem Standard: kein Befund. */
  await lib.saveSettings({ levelsSetup: { levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], knownShare: 1, openAt: 1 } });
  const after = m.worldChecks(lib, { cards: (await lib.cards()).cards });
  assert.equal(after.findings.filter((f) => f.code === 'levels.standard').length, 0);
  ok('the two-level standard (75 % any, 90 % one correction, paths from level 1) gives no finding');

  /* -- 2. Im Dienst: dieselbe Rechnung aus der Abschrift -------------------------------------------------------------------- */
  const snapshotOf = async (lib, title) => ({
    library: lib.libraryId, name: title, madeAt: '2026-11-22T10:00:00Z',
    kinds: lib.kinds.filter((k) => !k.id.startsWith('~') && !['question', 'work', 'person'].includes(k.id)).map((k) => ({ id: k.id, name: k.name })),
    entries: lib.entities().filter((e) => lib.isOwn(e.id)).map((e) => ({ id: e.id, kind: e.kinds[0], kinds: e.kinds, ...(typeof lib.entry(e.id)?.data._ref === 'string' ? { ref: lib.entry(e.id).data._ref } : {}), data: Object.fromEntries(Object.entries(e.data).filter(([k]) => !k.startsWith('_'))) })),
    setup: { course: (await m.exportSetup(lib, title)).course, feedback: m.feedbackForAi(lib, m.nameIn(lib)) }
  });
  const { bundle } = await import(pathToFileURL(join(process.cwd(), 'scripts/import-check-bundle.mjs')).href);
  const fresh = await bundle();
  const ctx = vm.createContext({});
  vm.runInContext('delete globalThis.Intl;', ctx);
  vm.runInContext(fresh.js, ctx);
  const locales = JSON.parse(fresh.locales);
  const t0 = Date.now();
  /* Alle drei Sprachen (wie der Dienst für diese Kontrolle): die Worte der Folien kommen in der Sprache der Baza (`slideLint.ts`). */
  const serverOf = async (lib, title) => JSON.parse(await ctx.recreatioWorldChecks(JSON.stringify({ base: await snapshotOf(lib, title), lang: 'en' }), JSON.stringify(locales)));
  const viaServer = await serverOf(lib, 'Świat do kontroli');
  const ms = Date.now() - t0;
  assert.equal(viaServer.restored.missing, 0, 'every kind and document of the snapshot got its id back');
  const key = (f) => `${f.code}|${f.weight}|${f.entity?.name ?? ''}|${f.step ?? ''}`;
  const here = after.findings.map(key).sort();
  const there = viaServer.findings.map(key).sort();
  assert.deepEqual(there, here, 'the server finds the same as the app');
  assert.deepEqual(viaServer.findings.map((f) => f.message).sort(), after.findings.map((f) => f.message).sort(), 'with the same words');
  ok(`the server bundle (bare JavaScript, like Jint) restores the base from its AI snapshot — with its feedback — and finds exactly the same (${viaServer.findings.length} findings, ${ms} ms)`);

  /* -- 3. Die Hilfen ---------------------------------------------------------------------------------------------------------- */
  assert.equal(m.wordCount('Ala ma kota, a [[kot|@w2/t1]] ma Alę. [@kowalski2020, s. 4] $E = mc^2$'), 8, 'a formula is one word');
  assert.equal(m.wordCount('Tekst\n```chart\nbar\n| a | 1 |\n```\nkoniec'), 2, 'a fenced graphic does not count');
  assert.deepEqual([m.nearSame('narrator', 'narratora'), m.nearSame('myli-narratora-z-autorem', 'myli-narrator-z-autorem'), m.nearSame('blad-a', 'blad-b'), m.nearSame('Optyka', 'optyka'), m.nearSame('zle-jednostki', 'zle-jednostki'), m.nearSame('kot', 'kota')], [true, true, false, true, false, false]);
  ok('helpers: words of a slide (links by their word, citations and graphics not), near-duplicate tags (another form, not other letters, not short words)');

  /* -- 3b. 2026-12-24 (guardians order §11): 12+ own questions and none names "covers" → the info question.noCovers ------------ */
  {
    const small = (n, covers) => ({
      format: 'recreatio.cogita.course', version: 1, name: 'Covers',
      kinds: [{ ref: '@cv/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] }],
      entities: [{ ref: '@cv/t', kinds: ['@cv/temat'], data: { nazwa: 'Ruch' } },
        ...Array.from({ length: n }, (_, i) => q(`@cv/q${i}`, '@cv/t', { prompt: `Pytanie ${i}?`, options: ['Tak', 'Nie'], correct: [0], ...(covers && i === 1 ? { covers: ['@cv/q0'] } : {}) }))]
    });
    const infoOf = async (w, id) => {
      const made = await m.memoryBase(w, { libraryId: id, areaId: `${id}-o` });
      assert.ok(!('error' in made), made.error);
      return m.worldChecks(made.writer, { cards: (await made.writer.cards()).cards }).findings.filter((f) => f.code === 'question.noCovers');
    };
    const none12 = await infoOf(small(12, false), 'cv1'), with12 = await infoOf(small(12, true), 'cv2'), few = await infoOf(small(11, false), 'cv3');
    assert.deepEqual([none12.length, none12[0]?.weight, /12/.test(none12[0]?.message ?? ''), with12.length, few.length], [1, 'info', true, 0, 0]);
    ok('12 questions and none names "covers": the info question.noCovers (with the count); one question with covers, or only 11 questions: none');
  }

  /* -- 4. Die Gestalt von „Fizyka" (2026-12-10, Bericht Punkt 7): keine falschen Befunde ------------------------------------ */
  const fz = fizykaWorld();
  const fzMade = await m.memoryBase(fz, { libraryId: 'fz-swiat', areaId: 'fz-obszar' });
  assert.ok(!('error' in fzMade), fzMade.error);
  const fzLib = fzMade.writer;
  const fzReport = m.worldChecks(fzLib, { cards: (await fzLib.cards()).cards });
  const fzOf = (code) => fzReport.findings.filter((f) => f.code === code);
  const fzName = (id) => fzLib.label(fzLib.entity(id));

  /* (2) Jeder Schritt ist erreichbar: Nachhilfe über wrong:<tag>, "onWrong"/"retry" und was hinter ihr liegt, der Zweig hinter der Wahl. */
  assert.deepEqual(fzOf('map.unreachableSteps').map((f) => f.message), [], 'no step of the Fizyka shape is unreachable');
  ok('map.unreachableSteps follows every exit (choice options, wrong:<tag>, onWrong/retry steps, steps behind the help); a step nothing leads to: app-wm-model-check (broken)');

  /* (1) Hilfe nach einem Fehler auf der ganzen Hauptlinie, auch bei der letzten Frage (2026-12-20) — nur nicht bei der Eröffnungsaufgabe. */
  const f0 = m.readFlow('f', fz.flows[0]);
  assert.deepEqual([...m.teachingSteps(f0)].sort(), ['k1', 'k2', 'qm1', 'qm2'], 'the main line up to the last question: not "proba" (opening try), not remedial steps');
  assert.deepEqual([...m.teachingSteps(m.readFlow('f1', fz.flows[1]))].sort(), ['k1', 'k2', 'qm1', 'qm2'], 'an opening try with its own help (onWrong) is still the opening try');
  assert.deepEqual([...m.teachingSteps(m.readFlow('p', { name: 'Ćwiczenie', graph: { nodes: [{ id: 'a', type: 'question', config: { of: 'x' } }, { id: 'b', type: 'question', config: { of: 'y' } }, { id: 'e', type: 'end', config: {} }], edges: [{ id: '1', from: 'a', out: 'right', to: 'b', in: 'in' }, { id: '2', from: 'a', out: 'wrong', to: 'b', in: 'in' }, { id: '3', from: 'b', out: 'right', to: 'e', in: 'in' }, { id: '4', from: 'b', out: 'wrong', to: 'e', in: 'in' }] } }))].sort(), ['a', 'b'], 'a flow without teaching slides: every question counts');
  const noHelp = fzOf('mistakeTag.noHelp').map((f) => [fzName(f.entity.id), f.message.includes('myli-e'), f.message.includes('myli-a')]);
  assert.deepEqual([...noHelp].sort((a, b) => (a[0] < b[0] ? -1 : 1)), ['praca', 'ruch', 'sila'].map((x) => [`Główne 1 ${x}?`, true, false]).concat(['praca', 'ruch', 'sila'].map((x) => [`Kontrola 1 ${x}?`, true, true]), ['praca', 'ruch', 'sila'].map((x) => [`Kontrola 2 ${x}?`, true, false])), `only the main-line question with a tag nobody helps: ${JSON.stringify(noHelp)}`);
  ok('mistakeTag.noHelp: every question of the main line, the last one too (not the opening try; a practice flow counts every question)');

  /* (3) 2026-12-26 — die frühere Einstufung: der Import sagt EINMAL, dass die App den Schritt übergeht; an seinen Einstellungen prüft niemand mehr etwas. */
  const exploreSaid = fzMade.warnings.filter((w) => w.includes('"explore"'));
  assert.equal(exploreSaid.length, 1, `one note about the former placement test: ${exploreSaid.join(' | ')}`);
  assert.ok(/arena/.test(exploreSaid[0]) && !fzMade.warnings.some((w) => /target levels|placement step/.test(w)), exploreSaid[0]);
  ok('the step of the former placement test: one note of the import, nothing about its levels, limits or range');

  /* 2026-12-26 — the placement test is gone: a world that still has its step is told so (info), once, with the path and the step. */
  assert.deepEqual(fzOf('explore.retired').map((f) => [f.weight, f.path.name, f.step, /arena/.test(f.fix)]), [['info', '@fz/einstufung', 'x', true]]);
  assert.ok(!codes.has('explore.retired'));
  ok('explore.retired: an old placement step is an info that points to the arena; a world without one hears nothing');

  /* (4) Warnungen nennen den Text aus dem Dokument, nicht den gespeicherten. */
  const fzAgain = fizykaWorld();
  for (const e of fzAgain.entities) if (e.ref === '@fz/ruch/q-m1') e.data.prompt = 'NOWE pytanie o ruch?';
  const again = m.planImport(fzLib, fzAgain);
  assert.ok(!('error' in again), again.error);
  const quoting = again.warnings.filter((w) => w.includes('Droga ruch') && (w.includes('NOWE pytanie o ruch?') || w.includes('Główne 1 ruch?')));
  assert.ok(quoting.length > 0 && quoting.every((w) => w.includes('NOWE pytanie o ruch?') && !w.includes('Główne 1 ruch?')), quoting.join(' | '));
  assert.ok(!fzMade.warnings.some((w) => w.includes('question “one”')), 'a new question is named by its prompt, not by its form');
  ok('import warnings quote the prompt from the document (new text), not the stored one; a new question is named by its prompt');

  /* -- 5. Die Möglichkeiten eines Turms (2026-12-19): die einzige kürzeste, ungleiche Längen, die gespeicherte Stelle ---------- */
  const op = optionsWorld();
  const opMade = await m.memoryBase(op, { libraryId: 'op-swiat', areaId: 'op-obszar' });
  assert.ok(!('error' in opMade), opMade.error);
  const opReport = m.worldChecks(opMade.writer, { cards: (await opMade.writer.cards()).cards });
  const opTowers = (code) => opReport.findings.filter((f) => f.code === code).map((f) => f.tower?.label).sort();
  assert.deepEqual(opTowers('tower.shortestCorrect'), ['Krótka'], 'the correct option the only shortest in 3 of 4; ties for the shortest do not count');
  assert.deepEqual(opTowers('tower.lengthSpread'), ['Rozrzut'], 'options more than 40 % from their mean; "5" beside "12" is below the 3-character floor');
  assert.deepEqual(opTowers('tower.positionSkew'), ['Miejsce'], 'place 1 in 4 of 8 (50 % > 45 %); 7 questions all at place 3 are not judged; 3 of 8 (37.5 %) is fine');
  assert.deepEqual(opTowers('tower.longestCorrect'), [], 'none of these towers has the correct option longest');
  const skew = opReport.findings.find((f) => f.code === 'tower.positionSkew');
  assert.ok(skew.weight === 'should' && skew.message.includes('place 1') && skew.message.includes('4 of 8') && /shuffles/.test(skew.fix), skew.message);
  assert.ok(opReport.findings.filter((f) => f.code.startsWith('tower.') && ['shortestCorrect', 'lengthSpread', 'positionSkew'].some((c) => f.code.endsWith(c))).every((f) => f.weight === 'should'));
  ok('towers: the correct option the only shortest too often, options of uneven length, the stored place of the correct option skewed (from 8 questions; shown shuffled anyway)');

  /* -- 6. 2026-12-26 — THE RULES OF THE NEW GUIDE ------------------------------------------------------------------------------------------ */
  /* 6a. The centre: [options, the right one]. */
  const bad = [
    [['0.2', '0.02', '0.4'], 0], [['0,2 A', '0,02 A', '0,4 A'], 0], [['Frank; Kraków', 'Frank; Warszawa', 'Forster; Kraków'], 0],
    [['Hans Frank; Kraków', 'Hans Frank; Warszawa', 'Albert Forster; Kraków', 'Artur Greiser; Kraków'], 0], [['Hans Frank w Krakowie', 'Hans Frank w Warszawie', 'Albert Forster w Krakowie'], 0],
    [['12', '1.2', '24', '-12'], 0], [['$2 \\cdot 10^{5}$ J', '$2 \\cdot 10^{4}$ J', '$4 \\cdot 10^{5}$ J', '$2 \\cdot 10^{5}$ W'], 0], [['siarczan sodu', 'siarczan potasu', 'chlorek sodu'], 0],
    [['3/4', '3/5', '1/4'], 0], [['5 N, w prawo', '5 N, w lewo', '10 N, w prawo'], 0], [['Bitwa pod Grunwaldem, 1410', 'Bitwa pod Grunwaldem, 1466', 'Bitwa pod Płowcami, 1410'], 0],
    [['25 m/s', '25 km/h', '250 m/s'], 0], [['Der rote Kreis links', 'Der rote Kreis rechts', 'Der blaue Kreis links'], 0], [['Einstein, 1905', 'Einstein, 1915', 'Planck, 1905', 'Bohr, 1913'], 0],
    [['{a.nazwa} {b.nazwa}', '{a.nazwa} {c.nazwa}', '{d.nazwa} {b.nazwa}'], 0]
  ];
  const good = [
    [['1', '2', '3', '10'], 1], [['30', '3', '33', '13'], 0], [['1410', '1466', '1525', '1569'], 0], [['Mieszko I', 'Bolesław Chrobry', 'Kazimierz Wielki'], 0],
    [['A and B', 'only A', 'only B', 'none'], 0], [['protony i neutrony', 'protony i elektrony', 'neutrony i elektrony'], 0], [['Jan Paweł II', 'Jan XXIII', 'Paweł VI', 'Benedykt XVI'], 0],
    [['Frank; Kraków', 'Frank; Warszawa', 'Forster; Kraków', 'Forster; Warszawa'], 0], [['20', '25', '40', '320'], 1], [['przed 1232', 'między 1232 a 1267', 'po 1267'], 1],
    [['oba', 'tylko Adam', 'tylko Ewa'], 0], [['0,2 A', '1,3 A', '5 A', '0,07 A'], 0], [['H2O', 'CO2', 'O2', 'H2'], 0], [['rośnie dwa razy', 'maleje dwa razy', 'rośnie cztery razy', 'maleje cztery razy'], 0],
    [['Bóg stworzył świat z niczego', 'Świat jest wieczny jak Bóg', 'Świat powstał z chaosu bez Boga'], 0], [['The Earth goes round the Sun', 'The Sun goes round the Earth', 'Both go round the Moon'], 0],
    [['100 J', '200 J', '400 J', '50 J'], 1], [['1/2', '1/3', '1/4', '1/5'], 0], [['x + 2', 'x - 2', '2x'], 0], [['Nur die Kirche', 'Nur der Staat', 'Kirche und Staat'], 2],
    [['Ojciec i Syn', 'Syn i Duch', 'Ojciec i Duch', 'Ojciec, Syn i Duch'], 3], [['1000', '100', '10', '10000'], 1], [['{a * b} J', '{a * c} J', '{a + b} J', '{b / a} J'], 0], [['$a+b$', '$a-b$', '$b+c$'], 0]
  ];
  assert.deepEqual(bad.filter(([o, r]) => m.centreOf(o, r) === null).map(([o]) => o), [], 'the centre of its own variations is found');
  assert.deepEqual(bad.flatMap(([o, r]) => o.filter((_x, i) => i !== r && m.centreOf(o, i) !== null)), [], 'and only that option');
  assert.deepEqual(good.filter(([o, r]) => m.centreOf(o, r) !== null).map(([o]) => o), [], 'a good question is never reported');
  assert.deepEqual(m.centreOf(['Frank; Kraków', 'Frank; Warszawa', 'Forster; Kraków', 'Greiser; Kraków'], 0).parts, [{ text: 'Frank', others: 1 }, { text: 'Kraków', others: 2 }]);
  ok(`question.centre: ${bad.length} sets of options whose right one is the centre (words, names, numbers with power, sign and unit, parameters), ${good.length} good ones: no false alarm`);

  /* 6b. A field of another form. */
  assert.deepEqual([
    m.foreignFields({ form: 'number', answers: ['3'], unit: 'N', options: ['1', '2'], correct: [0] }), m.foreignFields({ form: 'one', options: ['a', 'b'], correct: [0], value: false, tolerance: 0, answers: [], back: null, show: '' }),
    m.foreignFields({ form: 'one', options: ['a', 'b'], correct: [0], tags: ['', 'x'], drawing: { items: [] }, relative: false, sigFigs: 2, eigen: 1 }), m.foreignFields({ prompt: 'x', answers: ['a'], left: ['l'], right: ['r'] }), m.foreignFields({ form: 'flash', answers: ['a'] })
  ], [['options', 'correct'], ['value'], [], ['left', 'right'], []]);
  ok('question.foreignFields: only what really stands there; a drawing, shared fields, empty and unknown ones and switches that are off do not count');

  /* 6c. In a world, in the app and in the service. */
  const gd = guideWorld();
  const gdMade = await m.memoryBase(gd, { libraryId: 'gd-swiat', areaId: 'gd-obszar' });
  assert.ok(!('error' in gdMade), gdMade.error);
  const gdLib = gdMade.writer;
  const gdReport = m.worldChecks(gdLib, { cards: (await gdLib.cards()).cards });
  const gdOf = (code) => gdReport.findings.filter((f) => f.code === code);
  const whoAt = (code) => gdOf(code).map((f) => [f.weight, f.entity?.name]);
  assert.deepEqual(whoAt('question.centre'), [['should', '@gd/q/centre'], ['should', '@gd/q/lab-centre']], 'a question of a tower and one of a laboratory; the good one beside them not');
  assert.ok(gdOf('question.centre')[0].message.includes('“Frank” also in 1') && gdOf('question.centre')[0].message.includes('“Kraków” also in 2'), gdOf('question.centre')[0].message);
  assert.deepEqual(whoAt('question.foreignFields'), [['should', '@gd/q/rest']]);
  assert.ok(gdOf('question.foreignFields')[0].message.includes('"answers"') && gdOf('question.foreignFields')[0].fix.includes('"answers": null'), gdOf('question.foreignFields')[0].fix);
  assert.deepEqual(gdOf('tower.sameCount').map((f) => [f.weight, f.tower.label]), [['info', 'Zawsze trzy']], 'from 4 questions on; a changing number (none to all), 3 questions and "show" are fine');
  assert.ok(gdOf('tower.sameCount')[0].message.includes('4 of 4') && /None of these/.test(gdOf('tower.sameCount')[0].fix), gdOf('tower.sameCount')[0].message);
  ok('question.centre, question.foreignFields (with the null to write), tower.sameCount on a world');
  assert.deepEqual(gdOf('question.noTower').map((f) => f.entity.name), [], 'a long list with "show" (a card per statement) belongs to its tower');
  assert.ok(!gdReport.findings.some((f) => f.entity?.name === '@gd/q/zadna'), `"many" with no right option is a question like any other: ${JSON.stringify(gdReport.findings.filter((f) => f.entity?.name === '@gd/q/zadna').map((f) => f.code))}`);
  ok('a "many" question with "correct": [] ("None of these") gives no finding');

  const pathRules = ['path.severalTowers', 'path.slidesInRow', 'path.questionsInRow', 'path.noQuestions', 'path.repeatsAtEnd', 'path.roads', 'path.emptyChoice', 'path.wrongSameAsRight', 'path.helpRepeatsMain', 'line.ticket', 'mistakeTag.noHelp'];
  const onFlow = (ref) => pathRules.filter((c) => gdOf(c).some((f) => f.path?.name === ref));
  assert.deepEqual(onFlow('@gd/f/lekcja'), [], 'no path rule for "use": "lesson"');
  assert.deepEqual(onFlow('@gd/f/droga'), ['path.slidesInRow', 'path.questionsInRow', 'path.repeatsAtEnd', 'path.emptyChoice', 'path.wrongSameAsRight', 'path.helpRepeatsMain', 'mistakeTag.noHelp'], 'the same flow as a path');
  assert.deepEqual(gdOf('path.emptyChoice').map((f) => [f.weight, f.step]), [['should', 'start']]);
  assert.deepEqual(gdOf('question.noPath').map((f) => f.tower.label).sort(), ['Raz tak, raz tak', 'Trzy pytania', 'Tyle samo z show', 'Tylko lekcja', 'Zawsze trzy'], 'a tower only a lesson leads to has no path of its own');
  ok('"use": "lesson": no path rule, no help asked for, and it is not the path of a tower; the same steps as a path give them all; a choice with one option');

  assert.deepEqual(gdOf('region.noQuestion').map((f) => [f.weight, /“([^”]*)”, “([^”]*)”/.exec(f.message)?.slice(1)]), [['info', ['Cisza', 'Cisza w środku']]], gdOf('region.noQuestion')[0]?.message);
  assert.ok(gdOf('region.noQuestion')[0].message.includes('2 regions') && gdOf('region.noQuestion')[0].fix.includes('mapHints.regions[2]'), gdOf('region.noQuestion')[0].fix);
  ok('region.noQuestion: regions at any depth without a question of their own or of their first story, in one info; the first with its place in mapHints');

  assert.deepEqual(gdOf('laboratory.noCheck').map((f) => [f.weight, f.entity.name]), [['should', '@gd/lab/opis']], 'a right answer without a group and a goal are checked; a task that only describes is not');
  assert.deepEqual(gdOf('layer.boundNoGroup').map((f) => [f.weight, f.entity.name, /fits/.test(f.fix)]), [['info', '@gd/q/lab', true], ['info', '@gd/q/lab-centre', true]], 'without a group: a hint to look for one of the world');
  assert.ok(!gdReport.findings.some((f) => f.code.startsWith('fortress.') || f.code === 'workspace.benchNoAlone'));
  ok('laboratory.noCheck: a task needs a right answer or a goal, no group; the missing group is an info');

  const gdServer = await serverOf(gdLib, 'Leitfaden');
  assert.deepEqual(gdServer.findings.map(key).sort(), gdReport.findings.map(key).sort(), 'the service finds the same');
  assert.deepEqual(gdServer.findings.map((f) => f.message + f.fix).sort(), gdReport.findings.map((f) => f.message + f.fix).sort());
  ok('the new rules in the service: the same findings in the same words');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, 0 failed`);

/**
 * 2026-12-19 — Türme nur mit Fragen "one", je eine Regel der Möglichkeiten:
 *   Krótka  — die richtige ist in 3 von 4 Fragen die einzige kürzeste (Längen nah beieinander), in der vierten Gleichstand;
 *   Rozrzut — eine Möglichkeit „X" weit unter dem Mittel in 4 von 4, die längsten gleich lang (kein longestCorrect);
 *   Liczby  — „5", „12", „7", „30": Gleichstände, Abstände unter 3 Zeichen — nichts;
 *   Miejsce — 8 Fragen, gleich lange Möglichkeiten, Stelle 1 in 4 von 8 (50 %);
 *   Mało    — 7 Fragen, alle an Stelle 3: unter 8, nicht beurteilt;
 *   Rowno   — 8 Fragen, Stelle 1 in 3 von 8 (37,5 %): in Ordnung.
 */
function optionsWorld() {
  const entities = [];
  const tower = (key, name, questions) => {
    entities.push({ ref: `@op/${key}`, kinds: ['@op/temat'], data: { nazwa: name } });
    questions.forEach(([options, correct], i) => entities.push({ ref: `@op/${key}/q${i}`, kinds: ['question'], data: { form: 'one', about: [`@op/${key}`], prompt: `${name} ${i}?`, options, correct: [correct], feedback: options.map(() => 'f') } }));
  };
  const even = ['Opcja A', 'Opcja B', 'Opcja C', 'Opcja D'];
  tower('krotka', 'Krótka', [
    [['Abcdefgh', 'Abcdefghij', 'Abcdefghijk', 'Abcdefghijkl'], 0], [['Abcdefghij', 'Abcdefgh', 'Abcdefghijk', 'Abcdefghijkl'], 1],
    [['Abcdefghij', 'Abcdefghijk', 'Abcdefgh', 'Abcdefghijkl'], 2], [['Abcdefgh', 'Abcdefgh', 'Abcdefghijk', 'Abcdefghijkl'], 0]
  ]);
  tower('rozrzut', 'Rozrzut', [0, 1, 2, 3].map((i) => [['Średnia odpowiedź a', 'X', 'Średnia odpowiedź c', 'Średnia odp d'], [0, 2, 0, 3][i]]));
  tower('liczby', 'Liczby', [0, 1, 2, 3].map((i) => [['5', '12', '7', '30'], i]));
  tower('miejsce', 'Miejsce', [0, 0, 0, 0, 1, 2, 3, 1].map((c) => [even, c]));
  tower('malo', 'Mało', [2, 2, 2, 2, 2, 2, 2].map((c) => [even, c]));
  tower('rowno', 'Rowno', [0, 0, 0, 1, 1, 2, 3, 3].map((c) => [even, c]));
  return {
    format: 'recreatio.cogita.course', version: 1, name: 'Możliwości',
    kinds: [{ ref: '@op/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] }],
    entities,
    views: [{ ref: '@op/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@op/temat' } }], landscape: { style: 'world' } }]
  };
}

/**
 * 2026-12-10 — DIE GESTALT VON „FIZYKA" im Kleinen (3 Türme): Eröffnung `wstep` (choice mit "of" und "hold"), o0 „Spróbuję bez
 * pomocy" → `proba` (richtig → `umiesz` → Schlussfragen, falsch → `nie-szkodzi` → Hauptlinie), o1 → Hauptlinie → Schlussfragen →
 * Ende; Nachhilfe über wrong / wrong:<tag> (eigene Folien), "onWrong" mit "byTag", "retry". Turm 2: `proba` mit eigener Hilfe
 * ("onWrong", dahinter `nie-szkodzi`), Turm 3: `proba` "optional". "Główne 1" hat den Tag „myli-e" ohne Hilfe (der einzige
 * richtige Befund); "levelsSetup" (2 Stufen) und ein Schritt "explore" mit "targetLevels" [1, 2, 3] im selben Dokument.
 */
function fizykaWorld() {
  const towers = ['ruch', 'sila', 'praca'];
  const q = (ref, about, data) => ({ ref, kinds: ['question'], data: { form: 'one', about: [about], options: ['A', 'B', 'C', 'D'], correct: [0], feedback: ['a', 'b', 'c', 'd'], ...data } });
  const entities = [];
  const flows = [];
  towers.forEach((t, i) => {
    const S = (s) => `@fz/${t}/s-${s}`;
    entities.push({ ref: `@fz/${t}`, kinds: ['@fz/temat'], data: { nazwa: `Temat ${t}`, ...(i === 0 ? {} : { wymaga: [`@fz/${towers[i - 1]}`] }) } });
    entities.push({ ref: `@fz/${t}/u`, kinds: ['@fz/jednostka'], data: { nazwa: `Jednostka ${t}` } });
    for (const s of ['wstep', 'umiesz', 'nie', 'm1', 'm2', 'h0', 'h1', 'h2']) entities.push({ ref: S(s), kinds: ['@fz/slajd'], data: { tytul: `${t} ${s}`, wyjasnia: `@fz/${t}` } });
    entities.push(q(`@fz/${t}/q-proba`, `@fz/${t}`, { prompt: `Próba ${t}?`, tags: ['', 'myli-a', 'myli-b', 'myli-c'], core: true }));
    entities.push(q(`@fz/${t}/q-m1`, `@fz/${t}`, { prompt: `Główne 1 ${t}?`, tags: ['', 'myli-a', 'myli-b', 'myli-e'] }));
    entities.push(q(`@fz/${t}/q-m2`, `@fz/${t}`, { prompt: `Główne 2 ${t}?`, tags: ['', 'myli-c', 'myli-d', ''] }));
    entities.push(q(`@fz/${t}/q-k1`, `@fz/${t}`, { prompt: `Kontrola 1 ${t}?`, tags: ['', 'myli-a', 'myli-c', 'myli-e'] }));
    entities.push(q(`@fz/${t}/q-k2`, `@fz/${t}`, { prompt: `Kontrola 2 ${t}?`, tags: ['', 'myli-b', 'myli-d', 'myli-e'] }));
    const proba = i === 1 ? { onWrong: { show: [S('h0')], then: 'continue' } } : i === 2 ? { optional: true } : {};
    flows.push({
      ref: `@fz/${t}/f`, name: `Droga ${t}`, look: 'reading', unit: `@fz/${t}/u`, start: 'wstep',
      graph: {
        nodes: [
          { id: 'wstep', type: 'choice', config: { of: S('wstep'), hold: true, options: [{ label: 'Spróbuję bez pomocy' }, { label: 'Wytłumacz mi krok po kroku' }] } },
          { id: 'proba', type: 'question', config: { of: `@fz/${t}/q-proba`, ...proba } },
          { id: 'umiesz', type: 'show', config: { of: S('umiesz') } },
          { id: 'nie-szkodzi', type: 'show', config: { of: S('nie') } },
          { id: 'm1', type: 'show', config: { of: S('m1') } },
          { id: 'qm1', type: 'question', config: { of: `@fz/${t}/q-m1` } },
          { id: 'h1', type: 'show', config: { of: S('h1'), remedial: true } },
          { id: 'h2', type: 'show', config: { of: S('h2') } },
          { id: 'm2', type: 'show', config: { of: S('m2') } },
          { id: 'qm2', type: 'question', config: { of: `@fz/${t}/q-m2`, onWrong: { show: [S('h1')], byTag: { 'myli-c': [S('h2')], 'myli-d': [S('h2')] }, then: 'continue' } } },
          { id: 'k1', type: 'question', config: { of: `@fz/${t}/q-k1` } },
          { id: 'k2', type: 'question', config: { of: `@fz/${t}/q-k2`, retry: { after: [S('h1')], max: 1 } } },
          { id: 'koniec', type: 'end', config: {} }
        ],
        edges: [
          ['wstep', 'o0', 'proba'], ['wstep', 'o1', 'm1'],
          ['proba', 'right', 'umiesz'], ['proba', 'wrong', 'nie-szkodzi'], ['umiesz', 'next', 'k1'], ['nie-szkodzi', 'next', 'm1'],
          ['m1', 'next', 'qm1'], ['qm1', 'right', 'm2'], ['qm1', 'wrong', 'h1'], ['qm1', 'wrong:myli-a', 'h1'], ['qm1', 'wrong:myli-b', 'h2'],
          ['h1', 'next', 'm2'], ['h2', 'next', 'm2'],
          ['m2', 'next', 'qm2'], ['qm2', 'right', 'k1'], ['qm2', 'wrong', 'k1'],
          ['k1', 'right', 'k2'], ['k1', 'wrong', 'k2'], ['k2', 'right', 'koniec'], ['k2', 'wrong', 'koniec']
        ].map(([from, out, to], k) => ({ id: `e${k}`, from, out, to, in: 'in' }))
      }
    });
  });
  flows.push({
    ref: '@fz/einstufung', name: 'Einstufung', look: 'reading', start: 'x',
    graph: {
      nodes: [{ id: 'x', type: 'explore', config: { scope: ['@fz/ruch'], modes: ['adaptive', 'target'], targetLevels: [1, 2, 3] } }, { id: 'koniec', type: 'end', config: {} }],
      edges: [{ id: 'x1', from: 'x', out: 'done', to: 'koniec', in: 'in' }]
    }
  });
  return {
    format: 'recreatio.cogita.course', version: 1, name: 'Fizyka (mała)',
    kinds: [
      { ref: '@fz/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: ['@fz/temat'], multi: true, prerequisite: 'up' }] },
      { ref: '@fz/jednostka', name: 'Jednostka', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
      { ref: '@fz/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'wyjasnia', label: 'Wyjaśnia', type: 'ref', to: ['@fz/temat'] }] }
    ],
    entities, flows,
    settings: { levelsSetup: { levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], knownShare: 1, openAt: 1 } },
    views: [{ ref: '@fz/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@fz/temat' } }], landscape: { style: 'world' } }]
  };
}

/**
 * 2026-12-26 — the rules of the new guide, one small world. Towers: „Pytania" (the wording of questions), „Zawsze trzy" (4 × three right), „Raz tak,
 * raz tak" (none to all right), „Tyle samo z show" ("show" picks), „Trzy pytania" (too few to judge), „Tylko lekcja" (only a lesson leads to it).
 * The flow of the lesson and the path have the same steps. Regions: one with a question, one whose first story asks, one without (with a
 * region inside without). Laboratories: a right answer without a group, a goal, a task that only describes.
 */
function guideWorld() {
  const towers = { pyt: 'Pytania', trzy: 'Zawsze trzy', raz: 'Raz tak, raz tak', show: 'Tyle samo z show', malo: 'Trzy pytania', lek: 'Tylko lekcja' };
  const entities = Object.entries(towers).map(([k, nazwa]) => ({ ref: `@gd/${k}`, kinds: ['@gd/temat'], data: { nazwa } }));
  const ask = (ref, about, data) => entities.push({ ref, kinds: ['question'], data: { ...(about === null ? {} : { about: [about], explain: ['@gd/s1'], core: true }), prompt: `${ref}?`, ...(data.options === undefined ? { explanation: 'Tak jest.' } : { feedback: data.options.map(() => 'zdanie') }), ...data } });
  ask('@gd/q/centre', '@gd/pyt', { form: 'one', options: ['Frank; Kraków', 'Frank; Warszawa', 'Forster; Kraków', 'Greiser; Kraków'], correct: [0], tags: ['', 'myli-miasto', '', ''] });
  ask('@gd/q/dobre', '@gd/pyt', { form: 'one', options: ['Kraków', 'Warszawa', 'Poznań', 'Lwów'], correct: [0] });
  ask('@gd/q/rest', '@gd/pyt', { form: 'one', options: ['Tak', 'Nie'], correct: [0], answers: ['Tak'] });
  const five = ['zdanie a', 'zdanie b', 'zdanie c', 'zdanie d', 'zdanie e'];
  [[0, 1, 2], [1, 2, 3], [0, 3, 4], [0, 2, 4]].forEach((correct, i) => { ask(`@gd/q/trzy${i}`, '@gd/trzy', { form: 'many', options: five, correct }); ask(`@gd/q/show${i}`, '@gd/show', { form: 'many', options: five, correct, show: 3 }); if (i < 3) ask(`@gd/q/malo${i}`, '@gd/malo', { form: 'many', options: five, correct }); });
  ask('@gd/q/zadna', '@gd/raz', { form: 'many', options: five, correct: [] });
  [[0], [1, 3], [0, 1, 2, 3, 4], [2, 3, 4]].forEach((correct, i) => ask(`@gd/q/raz${i}`, '@gd/raz', { form: 'many', options: five, correct }));
  ask('@gd/q/lek', '@gd/lek', { form: 'truefalse', value: true });
  ask('@gd/q/lab', null, { form: 'number', answers: ['3'], scope: 'worksheet', owner: '@gd/lab/licz' });
  ask('@gd/q/lab-centre', null, { form: 'one', options: ['0.2', '0.02', '0.4'], correct: [0], scope: 'worksheet', owner: '@gd/lab/licz' });
  for (const n of [1, 2, 3, 4, 5, 6]) entities.push({ ref: `@gd/s${n}`, kinds: ['@gd/slajd'], data: { tytul: `Slajd ${n}`, tekst: [{ type: 'paragraph', text: `Tekst ${n}.` }], wyjasnia: '@gd/pyt' } });
  entities.push({ ref: '@gd/sl', kinds: ['@gd/slajd'], data: { tytul: 'Slajd lekcji', tekst: [{ type: 'paragraph', text: 'Tekst.' }], wyjasnia: '@gd/lek' } });
  for (const u of ['droga', 'lekcja']) entities.push({ ref: `@gd/u/${u}`, kinds: ['@gd/jednostka'], data: { nazwa: u } });
  const steps = {
    nodes: [
      { id: 'start', type: 'choice', config: { options: [{ label: 'Ruszamy?' }] } }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `s${n}`, type: 'show', config: { of: `@gd/s${n}` } })),
      { id: 'q1', type: 'question', config: { of: '@gd/q/centre' } }, { id: 'q2', type: 'question', config: { of: '@gd/q/dobre', onWrong: { show: ['@gd/s1'], then: 'continue' } } }, { id: 'q3', type: 'question', config: { of: '@gd/q/rest' } },
      { id: 'sl', type: 'show', config: { of: '@gd/s1' } },
      { id: 'q4', type: 'question', config: { of: '@gd/q/raz0' } }, { id: 'q5', type: 'question', config: { of: '@gd/q/raz1' } }, { id: 'q6', type: 'question', config: { of: '@gd/q/centre' } }, { id: 'koniec', type: 'end', config: {} }
    ],
    edges: [['start', 'o0', 's1'], ['s1', 'next', 's2'], ['s2', 'next', 's3'], ['s3', 'next', 's4'], ['s4', 'next', 's5'], ['s5', 'next', 's6'], ['s6', 'next', 'q1'], ['q1', 'right', 'q2'], ['q1', 'wrong', 'q2'], ['q2', 'right', 'q3'], ['q2', 'wrong', 'q3'],
      ['q3', 'right', 'sl'], ['q3', 'wrong', 'sl'], ['sl', 'next', 'q4'], ['q4', 'right', 'q5'], ['q4', 'wrong', 'q5'], ['q5', 'right', 'q6'], ['q5', 'wrong', 'q6'], ['q6', 'right', 'koniec'], ['q6', 'wrong', 'koniec']].map(([from, out, to], i) => ({ id: `e${i}`, from, out, to, in: 'in' }))
  };
  const lesson = { nodes: [...steps.nodes.slice(0, -1), { id: 'l1', type: 'show', config: { of: '@gd/sl' } }, { id: 'l2', type: 'question', config: { of: '@gd/q/lek' } }, { id: 'koniec', type: 'end', config: {} }], edges: [...steps.edges.map((e) => (e.to === 'koniec' ? { ...e, to: 'l1' } : e)), { id: 'x1', from: 'l1', out: 'next', to: 'l2', in: 'in' }, { id: 'x2', from: 'l2', out: 'right', to: 'koniec', in: 'in' }, { id: 'x3', from: 'l2', out: 'wrong', to: 'koniec', in: 'in' }] };
  return {
    format: 'recreatio.cogita.course', version: 1, name: 'Leitfaden',
    kinds: [
      { ref: '@gd/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: ['@gd/temat'], multi: true, prerequisite: 'up' }] },
      { ref: '@gd/jednostka', name: 'Jednostka', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
      { ref: '@gd/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'blocks' }, { key: 'wyjasnia', label: 'Wyjaśnia', type: 'ref', to: ['@gd/temat'] }] }
    ],
    entities,
    flows: [
      { ref: '@gd/f/droga', name: 'Droga', look: 'reading', use: 'self', unit: '@gd/u/droga', start: 'start', graph: steps },
      { ref: '@gd/f/lekcja', name: 'Lekcja', look: 'reading', use: 'lesson', unit: '@gd/u/lekcja', start: 'start', graph: lesson }
    ],
    episodes: [{ ref: '@gd/ep/a', name: 'Opowieść', kind: 'story', segments: [{ id: 's1', name: 'Raz', text: 'Tekst.', links: { towers: ['@gd/raz'] } }] }],
    worksheets: [
      { ref: '@gd/lab/licz', name: 'Liczy', phases: [{ id: 'p', name: 'Faza', tasks: [{ id: 'a', title: 'Policz', content: [{ question: '@gd/q/lab' }] }, { id: 'b', title: 'Wybierz', content: [{ question: '@gd/q/lab-centre' }] }] }] },
      { ref: '@gd/lab/opis', name: 'Opisuje', phases: [{ id: 'p', name: 'Faza', tasks: [{ id: 'a', title: 'Opisz', text: 'Opisz własnymi słowami.' }] }] }
    ],
    settings: [{ mapHints: {
      regions: [
        { name: 'Pyta', question: 'Dlaczego?', towers: ['@gd/pyt'] }, { name: 'Pyta opowieścią', towers: ['@gd/raz'] },
        { name: 'Cisza', towers: ['@gd/trzy'], regions: [{ name: 'Cisza w środku', towers: ['@gd/show'] }, { name: 'Pyta w środku', question: 'Po co?', towers: ['@gd/malo', '@gd/lek'] }] }, { name: 'Pusta', towers: ['@gd/nie-ma'] }
      ],
      stories: [{ of: '@gd/ep/a', question: 'Co się stało?' }]
    } }],
    views: [{ ref: '@gd/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@gd/temat' } }], landscape: { style: 'world' } }]
  };
}
