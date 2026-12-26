/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F6) — THE NOTES FOR THE TEACHER (`"teacher"`), AND THAT THEY NEVER LEAVE THE TEACHER'S SIDE.
 * Every note of the small world (`harness/lessonWorld.mjs`) contains a marker word that stands nowhere else.
 *   1. the format: the short form, every key, what is wrong with a shape, notes in the wrong place of a file; in and out again without loss;
 *   2. the ways out that work without a browser: public pages, the look-through and its text for an AI, the learner's own export, what a
 *      device loads ahead. And by the source: which files read the notes at all (a list that may only grow knowingly), and which ways out
 *      never open a story;
 *   3. in a real browser: a lesson led completely — the marker is on the desk at every step (so the check would see it) and in no event of
 *      the stream, not on the big screen, not on a pupil's device (with the key, with the code alone, in a class), not in the computer's
 *      layout that is often mirrored; not in the story played alone, not in the look-through; the author's editor writes and keeps them.
 *
 *   node scripts/app-teacher-notes-check.mjs        (NO_BROWSER=1 leaves part 3 out)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { buildLessonPage, room } from './harness/lessonPage.mjs';
import { lessonWorld, MARKER } from './harness/lessonWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-teacher-notes-'));
const app = join(process.cwd(), 'src/app/').split('\\').join('/');
let passed = 0;
let failed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const clean = (name, text) => check(name, typeof text === 'string' && text.length > 0 ? text.includes(MARKER) : 'nothing to look at', false);

/* == 1. The format ================================================================================================================ */
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/lesson/teacherNotes';
export { memoryBase } from '${app}cogita/memoryBase';
export { exportCourse, exportFlow, planImport } from '${app}cogita/json';
export { publicEntity } from '${app}cogita/publish';
export { buildExplore, streamOf, flatItems, aiPrompt } from '${app}cogita/explore/exploreModel';
export { exportProgress } from '${app}cogita/progressJson';
export { stepTasks } from '${app}cogita/ahead';
export { readFlow } from '${app}cogita/flow';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$|\?url$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

check('format: a text is short for "say"', [m.readTeacherNotes(' Ask. '), m.writeTeacherNotes(m.readTeacherNotes('Ask.'))], [{ say: 'Ask.', expect: [], misconceptions: [], background: '', sources: [] }, 'Ask.']);
const full = { say: 'Ask.', expect: ['One', 'Two'], misconceptions: [{ when: 'A', meet: 'B' }], background: 'C', sources: ['@m/s-book', 'a text'] };
check('format: every key is read and written back', [m.writeTeacherNotes(m.readTeacherNotes(full)), m.teacherNotesProblems(full)], [full, []]);
check('format: one answer to expect may be a text', m.readTeacherNotes({ expect: 'One' })?.expect, ['One']);
check('format: nothing in it is no note', [m.readTeacherNotes(''), m.readTeacherNotes({}), m.readTeacherNotes({ say: ' ' }), m.readTeacherNotes(undefined), m.writeTeacherNotes(null) ?? 'none'], [null, null, null, null, 'none']);
const wrong = m.teacherNotesProblems({ say: 3, expects: 'x', expect: [1], misconceptions: [{ when: 'only' }], sources: {} });
check('format: every wrong key and shape is named', [wrong.length, wrong.some((x) => x.includes('expects')), m.teacherNotesProblems(['a']).length, m.teacherNotesProblems('fine')], [5, true, 1, []]);

const misplaced = (change) => { const doc = lessonWorld(); change(doc); return m.misplacedNotes(doc); };
check('import: the notes of the small world stand where they belong', m.misplacedNotes(lessonWorld()), []);
check('import: beside "config" they would be lost — said', [misplaced((d) => { d.flows[0].graph.nodes[3].teacher = 'x'; })].map((l) => [l.length, l[0]?.includes('shop')]), [[1, true]]);
check('import: on a slide everybody would read them — said', misplaced((d) => { d.entities[2].data.teacher = { say: 'x' }; }).length, 1);
check('import: on a question — said', misplaced((d) => { d.entities.find((e) => e.kind === 'question').data.teacher = 'Ask them first what they would do themselves, then vote.'; }).length, 1);
check('import: a field "teacher" of an own kind is no note', misplaced((d) => { d.entities[0].data.teacher = 'Plato'; }), []);
check('import: a wrong shape names its step and its story', [misplaced((d) => { d.flows[0].graph.nodes[2].config.teacher = { sayy: 'x' }; })].map((l) => [l.length, l[0]?.includes('comb'), l[0]?.includes('sayy')]), [[1, true, true]]);
check('import: a wrong shape at the top of the story', misplaced((d) => { d.flows[0].teacher = { say: 4 }; }).length, 1);

/* In, out, in again. */
const made = await m.memoryBase(lessonWorld());
if ('error' in made) throw new Error(made.error);
const lib = made.lib;
check('import: the file itself is taken without a word about notes', made.warnings.filter((w) => /teacher/i.test(w)), []);
const notesIn = (doc) => ({ top: doc.flows.map((f) => f.teacher ?? null), steps: doc.flows.flatMap((f) => f.graph.nodes.filter((n) => n.config?.teacher !== undefined).map((n) => [n.id, n.config.teacher])) });
const out = JSON.parse(JSON.stringify(m.exportCourse(lib, 'Test')));
const bySteps = (x) => ({ ...x, steps: [...x.steps].sort((a, b) => (a[0] < b[0] ? -1 : 1)) });
check('round trip: all notes come out as they went in — those of the lesson, and the names of sources', bySteps(notesIn(out)), bySteps(notesIn(lessonWorld())));
const twice = await m.memoryBase(out);
if ('error' in twice) throw new Error(twice.error);
check('round trip: … and in and out once more', bySteps(notesIn(JSON.parse(JSON.stringify(m.exportCourse(twice.lib, 'Test'))))), bySteps(notesIn(lessonWorld())));
const flowDoc = lib.byImportRef('m/f', 'flow');
check('a source that is an entry is known as one', lib.entity(m.notesOfFlow(m.readFlow(flowDoc.id, flowDoc.data)).get('vote').sources[0]) !== undefined || lib.byImportRef('m/s-book', 'entity') !== undefined);
check('one story exported alone keeps them (the author\'s file)', JSON.stringify(m.exportFlow(lib, flowDoc.id)).includes(MARKER));

/* == 2. The ways out ============================================================================================================== */
const { cards } = await lib.cards();
clean('public pages: the entries as they are published', JSON.stringify(lib.entities().map((e) => m.publicEntity(lib, e))));
const explore = m.buildExplore(lib, cards);
const items = m.flatItems(m.streamOf(explore, { kind: 'all' }));
clean('the look-through: what it lists', JSON.stringify(items));
clean('the look-through: its text for an AI', m.aiPrompt({ base: 'Test', handle: null, note: '', items: items.map((i) => ({ kind: i.kind, ref: i.id ?? '', title: i.title ?? '', notes: [], findings: [] })) }));
{
  const loaded = [];
  for (const d of lib.docs('flow')) for (const n of m.readFlow(d.id, d.data).graph.nodes) loaded.push(...m.stepTasks(null, n, { entity: () => null, card: () => null }, 'soon').map((x) => x.key));
  check('what a device loads ahead: nothing a note names', loaded.some((k) => k.includes(MARKER)), false);
}
{
  const doc = JSON.parse(JSON.stringify(flowDoc.data));
  const node = m.readFlow(flowDoc.id, { ...doc, graph: { ...doc.graph, nodes: doc.graph.nodes.map((n) => (n.id === 'letter' ? { ...n, config: { ...n.config, teacher: '[[bible:J 3,16]] {{bible:J 3,16}}' } } : n)) } }).graph.nodes.find((n) => n.id === 'letter');
  const keys = (c) => m.stepTasks(null, { ...node, config: c }, { entity: () => null, card: () => null }, 'soon').map((x) => x.key);
  check('… not even a text it quotes', keys(node.config), keys(m.withoutNotes(node.config)));
}

/* By the source. Whoever reads the notes is named here; a new file in this list is a decision, not an accident. */
const files = [];
const walk = async (dir) => { for (const e of await readdir(join(app, dir), { withFileTypes: true })) { const p = `${dir}${e.name}`; if (e.isDirectory()) { if (p !== 'cantorium') await walk(`${p}/`); } else if (/\.tsx?$/.test(e.name)) files.push(p); } };
await walk('');
const source = new Map(await Promise.all(files.map(async (f) => [f, await readFile(join(app, f), 'utf8')])));
const NOTES = /teacherNotes'|config\??\.teacher\b|config\[['"]teacher['"]\]|data\??\.teacher\b|data\[['"]teacher['"]\]|TEACHER_KEY/;
const READS = {
  'cogita/FlowEditor.tsx': 'the author writes them', 'cogita/ahead.ts': 'takes them off before it looks for texts to load', 'cogita/json.ts': 'the import names what is misplaced',
  'cogita/lesson/NotesEditor.tsx': 'the author writes them', 'cogita/lesson/desk/DeskNotes.tsx': 'draws them on the desk', 'cogita/lesson/desk/LessonDesk.tsx': 'the desk', 'cogita/lesson/teacherNotes.ts': 'the format',
  /* Package 6 (preparation) reads them for the teacher too. */
  'cogita/lesson/prepare/': 'the preparation'
};
check('only these files read the notes', [...source].filter(([f, s]) => NOTES.test(s) && !Object.keys(READS).some((k) => f === k || k.endsWith('/') && f.startsWith(k))).map(([f]) => f), []);
/* These ways out never open a story, so they cannot carry one out (if one ever does: `withoutNotes`, and a line in part 2). */
const STORY = /docs\('flow'\)|\breadFlow\(|graph\.nodes/;
const closed = files.filter((f) => /^cogita\/(publish|search|AwayLearn|learnerCopy|progressJson|offline|worldOffline|benchShare)\.tsx?$|^cogita\/contest\/|^cogita\/worksheet\/WorksheetPrint\.tsx$|^cogita\/notes\//.test(f));
check('public pages, search, learning elsewhere, contests, prints, notes, offline copies: found', closed.length >= 12);
check('… none of them opens a story', closed.filter((f) => STORY.test(source.get(f))), []);
check('page modules take from a story what the player shows', files.filter((f) => f.startsWith('pages/') && NOTES.test(source.get(f))), []);
const eventOf = source.get('cogita/lesson/useLessonEngine.tsx').match(/const eventOf = [\s\S]*?\n {2}\}\);/)?.[0] ?? '';
check('the step event names its fields one by one', [eventOf !== '', /\.\.\.step\b|config/.test(eventOf)], [true, false]);

/* == 3. In a real browser ========================================================================================================== */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('skip part 3 (no browser)');
  else { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 leaves part 3 out)'); }
} else if (process.env.NO_BROWSER !== '1') {
  const { page, beside } = await buildLessonPage(workspace, lessonWorld());

  const w = await launch({ page: beside, width: 2560, height: 900, touch: true });
  try {
    await w.open('views=desk,screen,play,code', 800);
    const desk = room(w, 'desk');
    const others = { 'the big screen': room(w, 'screen'), 'a pupil\'s device': room(w, 'play'), 'a device with the code alone': room(w, 'code') };
    for (const r of Object.values(others)) await r.loaded('#root > *');
    if (!await desk.loaded() || !await desk.arrive('letter')) throw new Error('the desk did not begin');
    for (const name of ['the big screen', 'a pupil\'s device']) await w.until(`(${others[name].doc}.body?.innerText ?? '').includes('eighty-seven cents')`, 15000);
    /* Everything in the document counts: texts, attributes, what is hidden. */
    const seen = [];
    const looked = new Map();
    const shown = new Map(Object.keys(others).map((name) => [name, '']));
    const look = async (where) => {
      await w.sleep(250);
      for (const [name, r] of Object.entries(others)) {
        const html = await w.eval(`${r.doc}.documentElement.outerHTML.replace(/<script[\\s\\S]*?<\\/script>/g, '')`);
        looked.set(name, (looked.get(name) ?? 0) + (html.length > 500 ? 1 : 0));
        if (html.includes(MARKER)) seen.push(`${name} · ${where}`);
        shown.set(name, `${shown.get(name)}\n${await r.text()}`);
      }
      const pictures = await w.eval(`[...${desk.doc}.querySelectorAll('.cg-desk-view')].map((e) => e.outerHTML).join('')`);
      if (pictures.includes(MARKER)) seen.push(`the pictures on the desk · ${where}`);
    };
    const onDesk = [];
    const noted = async (step) => { if (await w.eval(`[...${desk.doc}.querySelectorAll('.cg-desk-read > .cg-desk-notes')].some((e) => e.textContent.includes('${MARKER}'))`)) onDesk.push(step); };
    await noted('letter'); await look('letter');
    const path = [['vote', 1], ['comb'], ['shop'], ['way'], ['della'], ['tower', [0, 1]], ['own', 1], ['end']];
    for (const [step, answer] of path) {
      if (!await desk.next(step)) throw new Error(`did not arrive at ${step}`);
      if (answer !== undefined) { await desk.asked(); await look(`${step} (open)`); await desk.vote('p0', answer); await desk.vote('p1', 0, true); await desk.counted(2); await desk.close(); }
      await noted(step); await look(step);
    }
    check('positive control: the desk shows the notes at every step that has some', onDesk, ['letter', 'vote', 'comb', 'way', 'della', 'tower', 'own', 'end']);
    await desk.tap('[data-desk-next]'); await desk.arrive('end'); await look('the end');
    await desk.tap('[data-desk-next]'); await desk.arrive('talk'); await look('the next story');
    check('the big screen and the pupils\' devices, at every step: nothing', seen, []);
    check('… and they were really there', [...looked].map(([name, n]) => `${name}: ${n}`), Object.keys(others).map((name) => `${name}: ${path.length + 3 + 3}`));
    /* Not only there: they followed the lesson, so what was searched is what the class saw. */
    const steps = ['eighty-seven cents', 'What would you give away', 'Whose loss do we look at', 'What did the two of them really lose', 'Why does Jim laugh'];
    check('… and showed the steps', ['the big screen', 'a pupil\'s device'].flatMap((name) => steps.filter((x) => !shown.get(name).includes(x)).map((x) => `${name} never showed: ${x}`)), []);
    const stream = await desk.stream();
    clean('every event of the lesson: nothing', stream);
    check('… the stream holds the whole lesson', ['config', 'step', 'question', 'slot', 'answer', 'reveal', 'poll', 'pollend'].filter((k) => !stream.includes(`"kind":"${k}"`)), []);
    check('no error', w.problems, []);
  } catch (e) { failed += 1; console.error(`FAIL the lesson: ${e instanceof Error ? e.message : e}`, w.problems); } finally { await w.close(); }

  const b = await launch({ page, width: 390, height: 844, touch: true });
  try {
    const r = room(b);
    const html = () => b.eval(`document.getElementById('root').parentElement.outerHTML.replace(/<script[\\s\\S]*?<\\/script>/g, '')`);
    /* The class: the pupils' devices and the big screen of a follow session. */
    await b.open('view=desk&class=1', 800);
    await r.loaded(); await r.arrive('letter'); await r.next('vote'); await r.asked();
    clean('with a class: every event', await r.stream());
    for (const view of ['follow', 'screen']) {
      await b.eval(`window.__room.show('${view}')`);
      await b.until(`document.body.innerText.includes('What would you give away')`, 6000);
      check(`with a class: ${view === 'follow' ? 'a pupil\'s device' : 'the big screen'} shows the question`, (await r.text()).includes('What would you give away'));
      clean(`with a class: ${view === 'follow' ? 'a pupil\'s device' : 'the big screen'}: nothing`, await html());
    }
    /* The computer's layout is mirrored to the projector in many rooms. */
    await b.open('view=host', 800);
    await b.until(`document.body.innerText.includes('eighty-seven cents')`, 25000);
    clean('the computer\'s layout: nothing', await html());

    /* The same story alone. */
    await b.open('view=story', 800);
    await b.until(`document.querySelector('button') !== null`, 25000);
    const texts = [];
    for (let i = 0; i < 30; i += 1) {
      texts.push(await html());
      const moved = await b.eval(`(() => { const on = (e) => e && !e.disabled && e.getBoundingClientRect().width > 0;
        const words = /^(Start|Begin|Next|Continue|On|Go on|Play|Check|Finish|End|I know)/i;
        const all = [...document.querySelectorAll('button')].filter(on);
        const go = all.find((e) => words.test(e.innerText.trim())) ?? document.querySelector('[data-flow-past-option], .cg-option:not(:disabled), .cg-choice-item:not(:disabled)');
        if (!go) return false; go.click(); return true; })()`);
      if (!moved) break;
      await b.sleep(180);
    }
    check('the story played alone: went through its slides', ['eighty-seven cents', 'buys a chain'].filter((x) => !texts.some((s) => s.includes(x))), []);
    check('… nothing of the notes', texts.some((s) => s.includes(MARKER)), false);

    /* The look-through of the base. */
    await b.open('view=explore', 800);
    await b.until(`document.body.innerText.includes('What did the two of them really lose?')`, 25000);
    check('the look-through shows the tower and its questions', (await r.text()).includes('What did the two of them really lose?'));
    clean('… nothing of the notes', await html());

    /* The author's editor. */
    await b.open('view=edit', 800);
    await b.until(`document.querySelector('[data-notes-editor]') !== null`, 25000);
    check('the author\'s editor knows all notes', await b.eval(`document.querySelector('[data-notes-editor]').dataset.notesEditor`), '10');
    await b.eval(`(() => { document.querySelector('[data-notes-editor]').open = true; document.querySelector('[data-notes-step="shop"] button').click(); })()`);
    await b.until(`document.querySelector('[data-notes-field="shop:say"]') !== null`, 3000);
    const type = (sel, text) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await type('[data-notes-field="shop:say"]', 'Quickly.');
    await b.sleep(100);
    await b.eval(`[...document.querySelectorAll('button.wk-btn')].find((e) => e.innerText.trim() === 'Save flow' && !e.disabled)?.click()`);
    await b.until(`(window.__room.flowData().graph.nodes.find((n) => n.id === 'shop').config.teacher ?? '') === 'Quickly.'`, 5000);
    const saved = JSON.parse(await b.eval(`JSON.stringify(window.__room.flowData())`));
    const teacherOf = (id) => saved.graph.nodes.find((n) => n.id === id).config.teacher;
    check('… writes a new one, and keeps all others and those of the whole lesson', [teacherOf('shop'), typeof saved.teacher === 'string' && saved.teacher.includes(MARKER), teacherOf('vote')?.misconceptions?.length, teacherOf('letter')?.includes(MARKER)], ['Quickly.', true, 1, true]);
    check('no error', b.problems, []);
  } catch (e) { failed += 1; console.error(`FAIL the other views: ${e instanceof Error ? e.message : e}`, b.problems); } finally { await b.close(); }
}

await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
