/**
 * 2027-01-02 — STORIES OF ORBIS: written, imported, exported, walked (`orbis/content/story.ts`, `orbis/import/stories.ts`, `zip.ts`), with the real
 * saving on a service that is only a map in the memory. Nothing real is ever asked.
 *
 *   1  walking: ways that part and come together, a way taken only once, values, conditions, half right, music, a story changed on the way
 *   2  the example as a ZIP: a voice for each slide, a choice, two questions; the same ZIP again changes nothing
 *   3  ZIP → world → ZIP → an empty world: the same story, the same sounds, byte for byte; again the same ZIP
 *   4  parts of a story alone: one step, one new sound, a new name, a removed step; what is not named stays, with its sounds
 *   5  every error and every warning, with its place
 *   6  taking back, and which files go for good
 *   7  a story of a knowledge base (`recreatio.cogita.course`)
 *   8  a world without stories is stored and exported exactly as before
 *   9  a document by itself (`check_import`)
 *
 *   node scripts/app-orbis-story-check.mjs
 */


import { check, clone, codes, disk, finish, importInto, inside, lines, M, refused, start, stateOf, still, stopped } from './orbis-import-kit.mjs';

const doc = (kind, over, collection = 'motion') => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection, ...over });
const story = (over, more = {}) => doc('story', { stories: [over], ...more });
const sound = (n, size = 64) => new Blob([new Uint8Array(size).map((_, i) => (i * 7 + n) % 256)], { type: 'audio/mpeg' });
const bytes = async (blob) => [...new Uint8Array(await blob.arrayBuffer())].join();
const own = (layer, name) => [...layer.stories.values()].find((s) => s.data.name === name)?.data;
const fileOf = async (layers, name) => { const s = stateOf(layers), one = own(layers.at(-1), name); return s.file(layers.at(-1).library, one.content, 'story'); };
const facts = (known = {}, won = []) => ({ known: (g) => known[g] ?? 0, won: (x) => won.includes(x) });
const fromDisk = async (id, mime) => (disk.files.has(id) ? new Blob([disk.files.get(id)], { type: mime }) : null);

try {
/* == 1. Walking ======================================================================================================= */
{
  const step = (name, type, over = {}) => ({ name, type, ...over });
  const file = { v: 1, start: 'a', steps: [
    step('a', 'show', { next: 'pick', music: 'm1' }),
    step('pick', 'choice', { once: true, options: [{ name: 'left', text: 'L', to: 'l', add: { brave: 1 } }, { name: 'right', text: 'R', to: 'r', set: { lamp: true } }, { name: 'late', text: 'X', to: 'z', when: [{ value: 'brave', atLeast: 1 }] }] }),
    step('l', 'show', { next: 'pick' }), step('r', 'line', { next: 'q' }), step('q', 'question', { question: 'x', right: 'if', wrong: 'help', next: 'if' }), step('help', 'show', { next: 'if', music: null }),
    step('if', 'condition', { when: [{ value: 'brave', atLeast: 1 }, { value: 'lamp', is: true }], yes: 'both', no: 'z' }), step('both', 'show', { next: 'z' }), step('z', 'end')
  ] };
  const f = facts();
  let w = M.begin(file, f);
  check('walk: it begins at the first step', [w.at, w.way], ['a', []]);
  w = M.go(file, w, 'next', f);
  check('walk: a way with a condition is not offered yet', M.optionsOf(M.stepOf(file, 'pick'), w, f).map((o) => [o.option.name, o.done]), [['left', false], ['right', false]]);
  w = M.go(file, M.go(file, w, 'left', f), 'next', f);
  check('walk: back at the choice: one way is done, another has opened', [w.at, M.optionsOf(M.stepOf(file, 'pick'), w, f).map((o) => [o.option.name, o.done])], ['pick', [['left', true], ['right', false], ['late', false]]]);
  const fork = M.go(file, M.go(file, w, 'right', f), 'next', f);
  check('walk: the way right and the way over the help come together', [M.go(file, fork, 'right', f).at, M.go(file, M.go(file, fork, 'wrong', f), 'next', f).at], ['both', 'both']);
  check('walk: half right goes as wrong where it has no way of its own', M.go(file, fork, 'partial', f).at, 'help');
  check('walk: an exit that is not there changes nothing', M.go(file, fork, 'left', f), fork);
  check('walk: music goes on until somebody ends it', [M.musicAt(file, fork), M.musicAt(file, M.go(file, fork, 'wrong', f)), M.musicAt(file, M.go(file, M.go(file, fork, 'wrong', f), 'next', f))], ['m1', null, null]);
  const over = M.go(file, M.go(file, fork, 'right', f), 'next', f);
  check('walk: the end', over.at, null);
  check('walk: the same way again leads to the same place with the same values', M.again(file, fork.way, f), fork);
  check('walk: the story has changed: one stands where the way still fits', M.again({ ...file, steps: file.steps.map((s) => (s.name === 'r' ? { ...s, name: 'r2' } : s.name === 'pick' ? { ...s, options: s.options.map((o) => (o.name === 'right' ? { ...o, to: 'r2' } : o)) } : s)) }, fork.way, f).at, 'r2');
  check('walk: what is known and won opens ways', [M.holds({ group: 'g', atLeast: 0.5 }, w, facts({ g: 0.6 })), M.holds({ tower: 't' }, w, f), M.holds({ tower: 't', won: false }, w, f), M.holds({ any: [] }, w, f), M.holds({ not: [{ visited: 'l' }] }, w, f)], [true, false, true, false, false]);
  check('walk: a circle nobody sees ends', M.begin({ v: 1, start: 'x', steps: [step('x', 'set', { next: 'y' }), step('y', 'set', { next: 'x' })] }, f).at, null);
  check('net: unreachable and endless', M.troubles({ v: 1, start: 'x', steps: [step('x', 'show', { next: 'y' }), step('y', 'show', { next: 'x' }), step('lost', 'end')] }), { unreachable: ['lost'], endless: ['x', 'y'] });
  check('net: how far to the end, and what to load ahead', [M.toEnd(file).get('a'), M.toEnd(file).get('z'), M.soon(file, 'q')], [2, 0, ['help', 'both']]);
}

/* == 2. The example as a ZIP ============================================================================================= */
const base = (await importInto([start('base', 'motion')], [M.exampleWorld(), M.exampleRegion(), M.exampleTower()])).layer;
const before = { inside: JSON.stringify(inside(base)), files: disk.files.size };
const example = M.exampleStory();
const media = { 'media/rink.mp3': sound(1, 900), 'media/rink.png': new Blob([new Uint8Array([137, 80, 78, 71, 1])], { type: 'image/png' }), 'media/01-rink.mp3': sound(2), 'media/02-lena.mp3': sound(3), 'media/03-grandfather.mp3': sound(4) };
const pack = async (files) => M.zipStore(Object.entries(files).map(([name, blob]) => ({ name, blob })));
const zip = await pack({ 'night/stories.json': new Blob([JSON.stringify(example)]), ...Object.fromEntries(Object.entries(media).map(([k, v]) => [`night/${k}`, v])), 'night/.DS_Store': new Blob(['x']), '__MACOSX/night/x': new Blob(['x']) });
const open = await M.unzip(zip);
check('the ZIP of a folder: documents, media, no rubbish', [open.texts.map((x) => x.name), [...open.media.keys()].sort()], [['stories.json'], Object.keys(media).sort()]);
const took = await importInto([base], open.texts.map((x) => x.text), undefined, open.media);
let layer = took.layer;
check('the example: no error, no warning', [refused(took.p), took.p.warnings.map((w) => M.findingLine(w))], [[], []]);
check('the example: what is said', lines(took.p), ['New: story night-rink (“Night at the rink”) · steps: 10, questions: 2, media: 5']);
const night = own(layer, 'night-rink');
check('the index says enough without the steps', [night.steps, night.sound, night.questions.length, night.towers.length, night.needs.towers.length, night.introduces.towers.length, night.minutes, night.media.map((m) => [m.name, m.bytes])], [10, true, 2, 1, 1, 1, 4, [['rink-noise', 900], ['rink-picture', 5], ['01-rink', 64], ['02-lena', 64], ['03-grandfather', 64]]]);
check('the sounds are stored under their names', await Promise.all(night.media.map(async (m) => bytes(await fromDisk(m.file)))), await Promise.all(Object.values(media).map(bytes)));
const walked = await fileOf([layer], 'night-rink');
check('a step without "next" leads to the following one; ways come together', ['rink', 'lena', 'yes', 'no', 'ask-probe'].map((n) => { const s = M.stepOf(walked, n); return [n, s.next ?? null, s.right ?? null, s.wrong ?? null]; }), [['rink', 'lena', null, null], ['lena', 'ask-probe', null, null], ['yes', 'what-now', null, null], ['no', 'what-now', null, null], ['ask-probe', 'yes', 'yes', 'no']]);
const zipAgain = await M.plan(open.texts.map((x) => x.text), stateOf([layer]), { media: open.media });
check('the same ZIP again changes nothing', [zipAgain.empty, zipAgain.change, zipAgain.warnings.length], [true, null, 0]);
const quiet = await M.plan([example], stateOf([layer]));
check('the same without its sounds changes nothing either, and misses nothing', [quiet.empty, codes(quiet.warnings)], [true, []]);
check('the world knows it', (() => { const s = [...stateOf([layer]).world.stories.values()]; return s.map((x) => [x.name, x.regions.length, x.towers.length]); })(), [['night-rink', 1, 1]]);

/* == 3. There and back =================================================================================================== */
const out = await M.zipOf(stateOf([layer]), fromDisk);
const unpacked = await M.unzip(out.zip);
check('export: documents and media in one ZIP', [out.missing, unpacked.texts.map((x) => x.name).sort(), unpacked.media.size], [[], ['filters.json', 'regions/newton.json', 'stories.json', 'world.json'].filter((n) => n !== 'filters.json'), 5]);
check('export: into the same world it changes nothing', await (async () => { const p = await M.plan(unpacked.texts.map((x) => x.text), stateOf([layer]), { media: unpacked.media }); return [p.empty, refused(p), lines(p)]; })(), [true, [], []]);
const fresh = await importInto([start('copy', 'motion')], unpacked.texts.map((x) => x.text), undefined, unpacked.media);
check('into an empty world: no error, everything there', [refused(fresh.p), fresh.layer.stories.size, codes(fresh.p.warnings)], [[], 1, ['shelfOpen', 'stateAhead', 'stateAhead', 'stateAhead']]);
{
  const a = await M.exportStories(stateOf([layer]), undefined, new Map()), b = await M.exportStories(stateOf([fresh.layer]), undefined, new Map());
  const bare = (d) => { const c = clone(d); delete c.state; return c; };
  check('into an empty world: the same story, word for word', bare(b), bare(a));
  const there = own(fresh.layer, 'night-rink');
  check('into an empty world: the same sounds, byte for byte', await Promise.all(there.media.map(async (m) => bytes(await fromDisk(m.file)))), await Promise.all(Object.values(media).map(bytes)));
  check('its files are its own', there.media.some((m) => night.media.some((n) => n.file === m.file)), false);
  const second = await M.unzip((await M.zipOf(stateOf([fresh.layer]), fromDisk)).zip);
  check('the ZIP of the copy has the same files', [second.texts.map((x) => x.name), [...second.media.keys()].sort()], [unpacked.texts.map((x) => x.name), [...unpacked.media.keys()].sort()]);
  check('every branch is walked alike in both', await (async () => {
    const ways = (file) => { const seen = []; const walk = (w, n) => { if (w.at === null || n > 14) { seen.push(w.way.map((e) => e.join('>')).join(' ')); return; } const s = M.stepOf(file, w.at); const exits = s.type === 'choice' ? M.optionsOf(s, w, facts()).filter((o) => !o.done).map((o) => o.option.name) : M.exitsOf(s).map(([e]) => e); for (const e of exits) walk(M.go(file, w, e, facts()), n + 1); }; walk(M.begin(file, facts()), 0); return seen; };
    const x = ways(walked), y = ways(await fileOf([fresh.layer], 'night-rink'));
    return [x.length, JSON.stringify(x) === JSON.stringify(y)];
  })(), [8, true]);
  const gone = [...disk.files.entries()].find(([k]) => k === night.media[2].file);
  disk.files.delete(gone[0]);
  check('a sound that cannot be read now is named, the rest is there', (await M.zipOf(stateOf([layer]), fromDisk)).missing, ['media/01-rink.mp3']);
  disk.files.set(...gone);
}

/* == 4. Parts ============================================================================================================= */
const change = async (name, docs, want, files) => { const r = await importInto([layer], docs, undefined, files); check(`${name}: what is said`, lines(r.p), want); layer = r.layer; return r.p; };
const all = JSON.stringify(walked);
await change('one step', [story({ name: 'night-rink', steps: [{ name: 'no', text: 'Nothing rubs out there.' }] })], ['Changed: step no · in night-rink · text']);
{
  const now = await fileOf([layer], 'night-rink'), old = JSON.parse(all);
  check('one step: only its text, and it leads where it led', now.steps.filter((s, i) => JSON.stringify(s) !== JSON.stringify(old.steps[i])), [{ ...old.steps.find((s) => s.name === 'no'), text: 'Nothing rubs out there.' }]);
  check('one step: the sounds stay the same files', own(layer, 'night-rink').media, night.media);
}
await change('a new sound for one slide', [story({ name: 'night-rink', steps: [{ name: 'yes', audio: 'media/04-yes.mp3' }] })], ['Changed: step yes · in night-rink · sound', 'New: medium 04-yes · in night-rink'], new Map([['media/04-yes.mp3', sound(9)]]));
await change('another recording under the same path', [story({ name: 'night-rink', steps: [{ name: 'yes', audio: 'media/04-yes.mp3' }] })], ['Changed: medium 04-yes · in night-rink · the file'], new Map([['media/04-yes.mp3', sound(10)]]));
check('the new recording is there', await bytes(await fromDisk(own(layer, 'night-rink').media.find((m) => m.name === '04-yes').file)), await bytes(sound(10)));
await change('a step with a new name', [story({ name: 'night-rink', steps: [{ name: 'boards', was: 'waiting' }] })], ['Renamed: step boards · in night-rink · before “waiting”']);
check('a step with a new name: what led to it leads to it', (await fileOf([layer], 'night-rink')).steps.find((s) => s.name === 'what-now').options[0].to, 'boards');
await change('a story with a new name', [story({ name: 'late-rink', was: 'night-rink' })], ['Renamed: story late-rink (“Night at the rink”) · before “night-rink”']);
await change('a step goes, and what led there leads on', [story({ name: 'late-rink', steps: [{ name: 'patient', yes: 'end-slide' }], remove: { steps: ['long-night'] } })], ['Changed: step patient · in late-rink · where it leads', 'Deleted: step long-night · in late-rink']);
check('the towers were never touched', JSON.stringify(inside(layer).chunks.map(([, c]) => c)) === JSON.stringify(inside(base).chunks.map(([, c]) => c)), true);
{
  const p = await M.plan([doc('tower', { tower: { name: 'inertia', questions: [{ name: 'outer-space', was: 'no-force' }] } })], stateOf([layer]));
  check('a question with a new name stays the question of the story', [refused(p), codes(p.warnings)], [[], []]);
}

/* == 5. Findings ========================================================================================================== */
const seen = new Set();
const find = async (name, docs, want, files) => { const p = await M.plan(docs, stateOf([layer]), { media: files }); for (const f of [...p.errors, ...p.warnings]) seen.add(f.code); check(name, [...p.errors, ...p.warnings].map((f) => [f.code, f.path]), want); return p; };
const tiny = (over = {}) => ({ name: 'tiny', title: 'Tiny', towers: ['inertia'], steps: [{ name: 'a', text: 'A' }], ...over });
await find('a small story is fine', [story(tiny())], []);
await find('a step that is not there', [story(tiny({ steps: [{ name: 'a', text: 'A', next: 'nowhere' }] }))], [['storyStep', 'stories[0].steps[0].next']]);
await find('a start that is not there', [story(tiny({ start: 'nowhere' }))], [['storyStep', 'stories[0].start']]);
await find('a result that can never be', [story(tiny({ steps: [{ name: 'q', question: 'friction/sledge' }, { name: 'b', when: { step: 'q', is: 'maybe' }, yes: null, no: null }] }))], [['storyResult', 'stories[0].steps[1]']]);
await find('a story without an end', [story(tiny({ steps: [{ name: 'a', text: 'A', next: 'b' }, { name: 'b', text: 'B', next: 'a' }] }))], [['storyEndless', 'stories[0].steps[0]']]);
await find('a question that goes is still asked', [doc('tower', { tower: { name: 'friction', remove: { questions: ['sledge'] } } })], [['storyAsks', 'tower'], ['noOwnQuestion', 'tower']]);
await find('a question that does not exist', [story(tiny({ steps: [{ name: 'q', question: 'inertia/nobody' }] }))], [['missingQuestion', 'stories[0].steps[0].question']]);
await find('a tower that does not exist', [story(tiny({ needs: { towers: ['nobody'] } }))], [['missingTower', 'stories[0].needs.towers[0]']]);
await find('a medium that is not there', [story(tiny({ steps: [{ name: 'a', text: 'A', audio: 'voice' }] }))], [['mediaMissing', 'stories[0].steps[0].audio']]);
await find('a picture as a voice', [story(tiny({ steps: [{ name: 'a', text: 'A', audio: 'media/x.png' }] }))], [['mediaKind', 'stories[0].steps[0].audio'], ['mediaIdle', 'stories[0]']], new Map([['media/x.png', new Blob(['x'], { type: 'image/png' })]]));
{ const big = new Blob(['x'], { type: 'audio/mpeg' }); Object.defineProperty(big, 'size', { value: 2 ** 40 }); await find('a file that is too large', [story(tiny({ steps: [{ name: 'a', text: 'A', audio: 'media/big.mp3' }] }))], [['mediaTooBig', 'stories[0]']], new Map([['media/big.mp3', big]])); }
await find('words with times that cannot be read', [story(tiny({ steps: [{ name: 'a', text: 'A', audio: 'media/a.mp3', syncFile: 'media/a.vtt' }] }))], [['syncFile', 'stories[0].steps[0].syncFile']], new Map([['media/a.mp3', sound(1)], ['media/a.vtt', new Blob(['no times here'])]]));
await find('warnings about the way', [story(tiny({ towers: [], steps: [{ name: 'a', type: 'show', text: 'A', yes: null, next: 'c' }, { name: 'lost', text: 'X', next: 'c' }, { name: 'c', when: { value: 'never', atLeast: 1 }, yes: null, no: null }] }))], [['storyIdle', 'stories[0].steps[0].yes'], ['storyValue', 'stories[0].steps[2]'], ['storyUnreachable', 'stories[0].steps[1]'], ['storyLoose', 'stories[0]']]);
await find('warnings about what is told', [story(tiny({ needs: { towers: ['friction'] }, introduces: { towers: ['friction'] }, media: [{ name: 'idle', package: 'media/idle.mp3' }], steps: [
  { name: 'a', text: 'One two three.', audio: 'media/a.mp3', image: 'media/p.png', sync: [{ t: [0, 1], text: 'four' }] }, { name: 'b', text: 'One two.', audio: 'media/a.mp3', sync: [{ t: [2, 3], text: 'One' }, { t: [1, 2], text: 'two' }] },
  { name: 'c', text: 'One.', sync: [{ t: [0, 1], text: 'One' }] }, { name: 'q', question: 'friction/sledge' }, { name: 'r', question: 'friction/sledge' }, { name: 'd', text: 'D', audio: 'media/later.mp3' }
] }))], [['storyNoAlt', 'stories[0].steps[0]'], ['syncMatch', 'stories[0].steps[0]'], ['syncOrder', 'stories[0].steps[1]'], ['syncSilent', 'stories[0].steps[2]'], ['storyTwice', 'stories[0].steps[4]'], ['storyBoth', 'stories[0].needs'], ['mediaWaits', 'stories[0]'], ['mediaIdle', 'stories[0]'], ['mediaUnused', '']], new Map([['media/a.mp3', sound(1)], ['media/idle.mp3', sound(2)], ['media/p.png', new Blob(['p'], { type: 'image/png' })], ['media/nobody.mp3', sound(3)]]));
const words = await M.plan([story(tiny({ steps: [{ name: 'a', text: 'A', audio: 'media/a.mp3', syncFile: 'media/a.vtt' }] }))], stateOf([layer]), { media: new Map([['media/a.mp3', sound(1)], ['media/a.vtt', new Blob(['WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nA\n'])]]) });
check('words with times from a WebVTT file', [refused(words), codes(words.warnings)], [[], []]);

/* == 6. Taking back ======================================================================================================== */
{
  const was = still(layer), files = new Set(disk.files.keys());
  const gone = await importInto([layer], [doc('story', { remove: { stories: ['late-rink'] } })]);
  check('a story goes', [lines(gone.p), gone.layer.stories.size], [['Deleted: story late-rink (“Night at the rink”) · steps: 9, media: 6'], 0]);
  check('its sounds are kept while it can be taken back', own(layer, 'late-rink').media.every((m) => disk.files.has(m.file)), true);
  const back = await M.takeBack(gone.layer);
  check('taken back: the story as before', [back.ok, still(back.layer) === was, own(back.layer, 'late-rink').media.every((m) => disk.files.has(m.file)), files.size > 0], [true, true, true, true]);
  layer = back.layer;
}

/* == 7. A story of a knowledge base ========================================================================================= */
{
  const p = await M.plan([M.STORY_EXAMPLE], stateOf([layer]));
  for (const f of [...p.errors, ...p.warnings]) seen.add(f.code);
  check('a course about towers that are not here: says which', [codes(p.errors).includes('storyNoTower')], [true]);
  /* With its tower in the world, the whole course comes in by itself: the story, its questions, and a second time nothing. */
  const names = [...new Set(p.errors.filter((e) => e.code === 'storyNoTower').flatMap((e) => String(e.values.list).replace(/[„”“]/g, '').split(', ')))];
  const made = await importInto([layer], [doc('region', { region: { name: 'newton' }, towers: names.map((name) => ({ name, title: name, entrances: [{ name: 'start', needs: [], slides: [{ name: 'in', text: 'In.' }] }], groups: [{ name: 'first', title: 'First' }], questions: [{ name: 'own', groups: ['first'], ask: { form: 'number', prompt: '2 + 3', answers: ['5'] } }] })) })]);
  const came = await importInto([made.layer], [M.STORY_EXAMPLE]);
  for (const f of came.p.warnings) seen.add(f.code);
  const name = [...came.layer.stories.values()].map((s) => s.data.name).find((n) => n !== 'late-rink'), file = await fileOf([came.layer], name);
  check('a course whose towers are here: its story comes in', [refused(came.p), came.layer.stories.size, file.steps.length > 5, own(came.layer, name).questions.length > 0], [[], layer.stories.size + 1, true, true]);
  check('… every way in it leads to an end', M.troubles(file), { unreachable: [], endless: [] });
  const walkAll = (w, n = 0) => (w.at === null ? true : n > 60 ? false : (() => { const s = M.stepOf(file, w.at); const exits = s.type === 'choice' ? M.optionsOf(s, w, facts()).filter((o) => !o.done).map((o) => o.option.name) : M.exitsOf(s).map(([e]) => e); return exits.every((e) => walkAll(M.go(file, w, e, facts()), n + 1)); })());
  check('… and can be walked to it', walkAll(M.begin(file, facts())), true);
  const twice = await M.plan([M.STORY_EXAMPLE], stateOf([came.layer]));
  check('the course a second time changes nothing', [refused(twice), lines(twice)], [[], []]);
}

/* == 8. A world without stories ============================================================================================== */
check('the world before its first story is the same byte for byte', JSON.stringify(inside(base)) === before.inside, true);
{
  const s = stateOf([base]);
  check('and has nothing about stories in its export', [await M.exportStories(s), 'stories' in M.exportWorld(s)], [null, false]);
  const r = await M.zipFiles(s, fromDisk);
  check('its ZIP has only documents', r.files.map((f) => f.name), ['world.json', 'regions/newton.json']);
}

/* == 9. By itself ============================================================================================================ */
{
  const r = await M.checkImport('orbis-story', example);
  check('check_import: the example is right by itself', [r.ok, r.messages], [true, []]);
  const packed = await M.checkImport('orbis-story', example, { packageFiles: Object.keys(media) }), lacks = await M.checkImport('orbis-story', example, { packageFiles: ['media/rink.png', 'media/other.mp3'] });
  check('check_import of a ZIP: all its files are there', [packed.ok, packed.messages], [true, []]);
  check('check_import of a ZIP: what is missing in it, and what nobody names', lacks.messages.map((m) => [m.level, m.text.includes('media/01-rink.mp3'), m.text.includes('media/other.mp3')]), [['warning', true, false], ['warning', false, true]]);
  const bad = await M.checkImport('orbis-story', story(tiny({ steps: [{ name: 'a', text: 'A', next: 'b' }, { name: 'b', text: 'B', txt: 'B' }] })));
  check('check_import: an unknown field', [bad.ok, bad.messages.map((m) => m.level)], [true, ['warning']]);
}
console.log('seen:', [...seen].sort().join(' '));
const mine = (c) => /^(story|media|sync)/.test(c);
check('every error and warning of stories was seen', [...M.ERRORS, ...M.WARNINGS].filter((c) => mine(c) && !seen.has(c)), []);
} catch (e) { stopped(e); }
finish('Orbis stories');
