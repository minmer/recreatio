/**
 * 2027-01-02 — SLIDES THAT ARE TOLD, in the import and the export of Orbis (documentation/orbis/FORMAT.md, "Told slides"): the made-up example of
 * `orbis-told-example.mjs`, on a service that is only a map in the memory.
 *
 *   1  in, out and in again without a change; every sentence once in `text`, with the picture of the end
 *   2  what stands in the picture at every sentence: forwards, backwards and after a jump the same
 *   3  a part of it changed: the sentences, the picture, its name; back to an ordinary slide
 *   4  every mistake of an author once, with the slide and the sentence
 *   5  a layer above: the picture of the base, and a thing that is gone from it
 *
 *   node scripts/app-orbis-told-check.mjs
 */
import { check, clone, codes, finish, importInto, lines, M, refused, start, stateOf, stopped } from './orbis-import-kit.mjs';
import { FALLING } from './orbis-told-example.mjs';

const doc = (kind, over, collection = 'motion') => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection, ...over });
const tower = (over, region, collection) => doc('tower', { ...(region === undefined ? {} : { region }), tower: over }, collection);
const question = { name: 'q', groups: ['g'], ask: { form: 'one', prompt: 'Which?', options: ['yes', 'no', 'perhaps'], correct: 0 }, mistakes: [{ answer: 'no', loses: { g: 80 } }, { answer: 'perhaps', loses: { g: 50 } }] };
const whole = (name, slides, over = {}) => ({ name, title: `T ${name}`, slides, entrances: [{ name: 'e', needs: [] }], groups: [{ name: 'g', title: 'G' }], questions: [question], ...over });
const contentOf = async (layers, name) => {
  const s = stateOf(layers), top = layers.at(-1), t = [...s.world.towers.values()].find((x) => x.name === name);
  for (const r of top.regions.values()) for (const ref of r.data.packs) if (ref.towers.includes(t.id)) return (await s.file(top.library, ref, 'pack')).towers.find((x) => x.id === t.id);
  return null;
};
const idOf = (layers, name) => [...stateOf(layers).world.towers.values()].find((x) => x.name === name).id;
const board = FALLING.picture.board, without = (...ids) => ({ ...board, items: board.items.filter((x) => !ids.includes(x.id)) });

try {
  const first = (await importInto([start('base', 'motion')], [M.exampleWorld(), M.exampleRegion()])).layer;

  /* == 1. In and out ===================================================================================================== */
  const shared = [whole('falls', [{ name: 'before', text: 'As always.' }, { name: 'falling', picture: 'fall', says: FALLING.says }, { name: 'again', picture: 'fall', says: [{ text: 'Once more.', highlight: ['air'] }] }], { pictures: [{ name: 'fall', board }] })];
  const made = await importInto([first], [tower(whole('tells', [FALLING]), 'newton'), tower(shared[0], 'newton')]);
  const base = made.layer;
  check('the example: no mistake and no warning', [refused(made.p), made.p.warnings.map((w) => M.findingLine(w))], [[], []]);
  const S = () => stateOf([base]);
  for (const name of ['tells', 'falls']) {
    const out = await M.exportTower(S(), idOf([base], name));
    check(`${name}: out and in again changes nothing`, [(await M.plan([out], S())).empty, (await M.plan([JSON.stringify(out, null, 2)], S())).empty], [true, true]);
    const into = (await importInto([first], [{ ...clone(out), region: 'newton' }])).layer;
    check(`${name}: into another world, and out as it went in`, JSON.stringify((await M.exportTower(stateOf([into]), idOf([into], name))).tower), JSON.stringify(out.tower));
  }
  const outFalling = (await M.exportTower(S(), idOf([base], 'tells'))).tower.slides[0];
  check('it comes out as it was written, without a text', outFalling, FALLING);
  const stored = (await contentOf([base], 'tells')).slides[0];
  check('every sentence stands once in the text', FALLING.says.map((s) => stored.text.split(s.text).length - 1), FALLING.says.map(() => 1));
  check('with the picture as it is at the end: the guess is gone', JSON.parse(/```board\n(.*)\n```/.exec(stored.text)[1]).items.map((x) => x.id), ['drop', 'air', 'first', 'vacuum', 'both']);
  check('a slide without sentences is stored as before', (await contentOf([base], 'falls')).slides[0], { n: (await contentOf([base], 'falls')).slides[0].n, name: 'before', text: 'As always.' });
  const many = { text: { en: 'A stone falls.', de: 'Ein Stein fällt.' } };
  const both = await contentOf([(await importInto([base], [tower({ name: 'tells', slides: [{ name: 'falling', says: [many, { text: { en: 'It is down.', de: 'Er ist unten.' } }] }] })])).layer], 'tells');
  check('in several languages: a text for each', [both.slides[0].text.en.endsWith('A stone falls. It is down.'), both.slides[0].text.de.endsWith('Ein Stein fällt. Er ist unten.')], [true, true]);

  /* == 2. What stands there ============================================================================================== */
  const things = M.thingsIn(M.boardOf(board)), says = FALLING.says;
  const there = (at) => { const s = M.standsAt(things, says, at); return things.all.map((id) => `${id}${s.has(id) ? `:${s.get(id)}` : ''}`).filter((x) => !/notYet|gone/.test(x)).join(' '); };
  const want = ['drop', 'drop air first', 'drop air first guess', 'drop air first guess:back vacuum', 'drop air first vacuum both', 'drop air first vacuum both', 'drop air first vacuum both'];
  check('forwards', says.map((_, i) => there(i)), want);
  check('backwards', says.map((_, i) => there(says.length - 1 - i)), [...want].reverse());
  check('after a jump', [5, 0, 3, 6, 1].map(there), [5, 0, 3, 6, 1].map((i) => want[i]));

  /* == 3. A part of it =================================================================================================== */
  const go = async (name, over, said, look) => {
    const { layer, p } = await importInto([base], [tower(over)]);
    check(`${name}: said`, lines(p), said); check(`${name}: again is empty`, (await M.plan([tower(over)], stateOf([layer]))).empty);
    const c = await contentOf([layer], over.name); check(`${name}: stored`, look(c), true);
    const out = await M.exportTower(stateOf([layer]), idOf([layer], over.name)); check(`${name}: out and in`, (await M.plan([out], stateOf([layer]))).empty);
  };
  await go('a sentence more', { name: 'tells', slides: [{ name: 'falling', says: [...says, { text: 'So it is on the Moon.' }] }] }, ['Changed: slide falling · in tells · sentences'], (c) => c.slides[0].says.length === 8 && c.slides[0].text.includes('on the Moon') && c.slides[0].picture.board.items.length === 6);
  await go('the picture of two slides', { name: 'falls', pictures: [{ name: 'fall', board: { ...board, name: 'Another title' } }] }, ['Changed: picture fall · in falls · what stands in it'], (c) => c.slides.slice(1).every((s) => s.text.includes('Another title')));
  await go('the picture is called differently', { name: 'falls', pictures: [{ name: 'drop-of-two', was: 'fall' }] }, ['Changed: slide falling · in falls · picture that is told', 'Changed: slide again · in falls · picture that is told', 'Renamed: picture drop-of-two · in falls · before “fall”'], (c) => c.slides[1].picture === 'drop-of-two' && c.slides[1].text.includes('```board'));
  await go('not told any more', { name: 'tells', slides: [{ name: 'falling', says: null, picture: null, text: 'Shortly.' }] }, ['Changed: slide falling · in tells · text, sentences, picture that is told'], (c) => JSON.stringify(Object.keys(c.slides[0])) === '["n","name","text"]');
  await go('only words: the sentences themselves are the picture', { name: 'tells', slides: [{ name: 'falling', picture: null, says: [{ text: 'First this.', above: 2 }, { text: 'Then that.', above: true }] }] }, ['Changed: slide falling · in tells · sentences, picture that is told'], (c) => c.slides[0].text === 'First this.\n\nThen that.');

  /* == 4. Mistakes ======================================================================================================= */
  const seen = new Set();
  const wrong = async (name, over, code, at, words = [], times = 1) => {
    const p = await M.plan([tower(over)], stateOf([base])), all = [...p.errors, ...p.warnings], hit = all.filter((f) => f.code === code);
    for (const f of all) seen.add(f.code);
    check(`${name}: ${code}`, [hit.length, hit[0]?.path, words.every((w) => hit[0] !== undefined && M.findingLine(hit[0]).includes(w))], [times, at, true]);
  };
  const tells = (list, more = {}) => ({ name: 'tells', slides: [{ name: 'falling', says: list, ...more }] }), s0 = 'tower.slides[0]';
  await wrong('a name that is not there', tells([...says, { text: 'And the cannon ball?', show: ['ball'] }]), 'saysThing', `${s0}.says[7]`, ['falling', '8', 'And the cannon ball?', 'ball']);
  await wrong('words and sentences', tells(says, { text: 'x' }), 'saysAndText', `${s0}.text`, ['falling']);
  await wrong('something shown without a picture', tells([{ text: 'See.', show: ['drop'] }], { picture: null }), 'saysNoPicture', `${s0}.says[0]`, ['falling', '1', 'See.']);
  await wrong('two pictures', tells(says, { drawing: { world: {} } }), 'twoPictures', `${s0}.picture`, ['falling']);
  await wrong('a picture that is not there', tells(says, { picture: 'nowhere' }), 'pictureGone', `${s0}.picture`, ['falling', 'nowhere']);
  await wrong('a picture taken away that is used', { name: 'falls', remove: { pictures: ['fall'] } }, 'pictureGone', 'tower.remove.pictures', ['fall']);
  await wrong('an empty board', tells(says, { picture: { board: { form: 'ways' } } }), 'pictureBoard', `${s0}.picture`, ['falling']);
  await wrong('nobody shows it', tells(says.map((s) => (s.show?.includes('first') ? { ...s, show: ['air'] } : s))), 'saysNeverShown', `${s0}.says`, ['falling', 'first']);
  await wrong('hidden before it was there', tells([{ text: 'Away with it.', hide: ['guess'] }, ...says.slice(0, 3)]), 'saysHidesEarly', `${s0}.says[0]`, ['falling', '1', 'Away with it.', 'guess']);
  await wrong('four at once', tells([{ text: 'All of it.', show: ['drop', 'air', 'first', 'vacuum'] }, { text: 'Both.', show: ['both', 'guess'] }]), 'saysMany', `${s0}.says[0]`, ['falling', '1', '4']);
  await wrong('too long', tells([...says, { text: 'And so on. '.repeat(20) }]), 'saysLong', `${s0}.says[7]`, ['falling', '8', 'And so on.']);
  await wrong('more goes than stays', tells([...says, { text: 'Gone.', hide: ['first', 'air', 'drop'] }]), 'saysHidesMost', `${s0}.says`, ['falling']);
  await wrong('the board has a hint', tells(says, { picture: { board: { ...board, items: [...board.items, { id: 'more', place: 'now/air', text: 'a third thing in the same place, which is said with so many words that no board can hold them without becoming a page to read' }] } } }), 'pictureHint', `${s0}.picture`, ['falling']);
  await wrong('the changed picture of a slide that stands already', { name: 'falls', pictures: [{ name: 'fall', board: without('guess') }] }, 'saysThing', 'tower.pictures[0]', ['falling', 'So do heavy', 'guess'], 3);
  /* The same picture on the next slide goes on: what the first one showed stands there, what it hid is gone. */
  const run = await M.plan([tower({ name: 'falls', slides: [{ name: 'again', says: [{ text: 'The guess is gone.', hide: ['guess'] }] }] })], stateOf([base]));
  check('the next slide with the same picture goes on in it', codes(run.warnings), ['saysHidesEarly']);
  const own = [...M.ERRORS, ...M.WARNINGS].filter((c) => /^(says|picture(?!Missing)|twoPictures)/.test(c));
  check('every mistake was seen', [own.length, own.filter((c) => !seen.has(c))], [12, []]);

  /* == 5. A layer above =================================================================================================== */
  const sea = start('sea', 'at-sea', { library: 'base', state: 1 });
  const above = tower({ name: 'motion:falls', slides: [{ name: 'on-deck', picture: 'fall', says: [{ text: 'On deck, too.', highlight: ['guess'] }] }] }, undefined, 'at-sea');
  const up = await importInto([base, sea], [above]);
  const two = (b) => stateOf([b, up.layer], async () => []);
  check('a slide above uses the picture of the base', [lines(up.p), (await M.plan([above], two(base))).empty], [['New: slide on-deck · in falls'], true]);
  const less = (await importInto([base], [tower({ name: 'falls', pictures: [{ name: 'fall', board: without('guess') }], slides: [{ name: 'falling', says: says.map(({ back: _b, hide: _h, ...s }) => ({ ...s, ...(s.show === undefined ? {} : { show: s.show.filter((x) => x !== 'guess') }) })) }] })])).layer;
  const late = await M.plan([above], two(less));
  check('gone from the base: the next import says so, with the slide and the sentence', [codes(late.errors), late.errors.length > 0 && ['on-deck', 'On deck, too.', 'guess'].every((w) => refused(late)[0].includes(w))], [['saysThing'], true]);
  const cut = M.standsAt(M.thingsIn(M.boardOf(without('guess'))), [{ highlight: ['guess'] }], 0);
  check('… and until then the sentence is said and the picture stands whole', [...cut], []);

} catch (e) { stopped(e); }
finish('told slides');
