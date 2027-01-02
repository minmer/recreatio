/**
 * 2027-01-01 — AN ORBIS WORLD READ THROUGH THE CONNECTOR (documentation/MCP.md, "Orbis"): what the browser puts into the snapshot, joined the way
 * `backend/Api/Library/AiMcp.Orbis.cs` joins it, goes through `check_import` without an error and changes nothing when it is imported again.
 * The same world lies in fixtures/orbis-mcp.json; `backend/Api.Tests/OrbisReadChecks.cs` reads it through the real tools and must get the same documents.
 *
 *   node scripts/app-orbis-mcp-check.mjs [--write]      --write: makes the fixture anew
 */
import { readFile, writeFile } from 'node:fs/promises';
import { M, check, finish, importInto, start, stateOf, stopped } from './orbis-import-kit.mjs';

const FIXTURE = new URL('fixtures/orbis-mcp.json', import.meta.url);

/** As the service does it: the head, the region as the index holds it, its towers out of their pieces. */
const regionOf = (doc, pieces, name, from = 0, to = Infinity) => {
  const here = doc.towers.filter((t) => t.region === name).slice(from, to);
  return {
    format: 'recreatio/orbis-region', ...doc.head, region: doc.regions.find((r) => r.name === name).json,
    ...(here.length === 0 ? {} : { towers: here.map((t) => JSON.parse(pieces.get(t.piece)).towers.find((x) => x.id === t.id).tower) })
  };
};

try {
  const more = {
    format: 'recreatio/orbis-region', version: 1, part: 'orbis', collection: 'motion', region: { name: 'ramps', title: 'Ramps', in: 'mechanics', question: 'Why is a slope easier?' },
    towers: [
      {
        name: 'slope', title: 'A slope', minutes: 6, slides: [{ name: 'why', text: 'A long ramp needs a small push; a steep one needs a strong push.' }],
        entrances: [{ name: 'start', needs: ['friction'] }, { name: 'other', needs: ['inertia', 'friction'] }], groups: [{ name: 'push', title: 'Compares pushes' }],
        questions: [{ name: 'crate', groups: ['push'], ask: { form: 'one', prompt: 'Which ramp to the same height needs the smaller push?', options: ['the long one', 'the steep one'], correct: 0 }, mistakes: [{ answer: 'the steep one', loses: { push: 80 } }] }]
      },
      {
        name: 'wedge', title: 'A wedge', minutes: 3, slides: [{ name: 'what', text: 'A wedge is a slope that moves.' }], entrances: [{ name: 'start', needs: ['slope'] }], groups: [{ name: 'use', title: 'Knows what a wedge is for' }],
        questions: [{ name: 'axe', groups: ['use'], ask: { form: 'truefalse', prompt: 'An axe is a wedge.', value: true } }]
      }
    ]
  };
  const sounds = new Map(['media/rink.mp3', 'media/rink.png', 'media/01-rink.mp3', 'media/02-lena.mp3', 'media/03-grandfather.mp3'].map((path, i) => [path, new Blob([new Uint8Array(9).fill(i)])]));
  const { layer } = await importInto([start('motion-id', 'motion')], [M.exampleWorld(), M.exampleRegion(), M.exampleTower(), more, M.exampleStory()], undefined, sounds);
  const state = stateOf([layer]);
  const built = await M.buildOrbis(state);
  /* The entries of the made-up service have random ids, and the order of the regions follows them: here the order of their making. */
  const byId = (a, b) => Number(a.id.split(':')[1]) - Number(b.id.split(':')[1]);
  built.doc.regions.sort(byId); built.doc.towers.sort(byId); built.doc.world.regions?.sort((a, b) => a.name.localeCompare(b.name)); built.pieces.sort((a, b) => a.hash.localeCompare(b.hash));
  for (const s of built.doc.stories) s.id = s.name;
  const pieces = new Map(built.pieces.map((p) => [p.hash, p.json]));
  const { doc } = built;

  const row = (name) => { const { needs, questions, minutes } = doc.towers.find((t) => t.name === name); return [needs, questions, minutes]; };
  check('index: what all entrances need, once each; questions; minutes', [row('slope'), row('wedge'), row('steady-motion')], [[['friction', 'inertia'], 1, 6], [['slope'], 1, 3], [[], 2, 5]]);

  const names = doc.regions.map((r) => r.name);
  const regions = names.map((n) => regionOf(doc, pieces, n));
  for (const [i, n] of names.entries()) {
    check(`${n}: the region as an export writes it`, JSON.stringify(regions[i]), JSON.stringify(await M.exportRegion(state, doc.regions[i].id)));
    check(`${n}: imported again it changes nothing`, await (async () => { const p = await M.plan([regions[i]], state); return [p.errors, p.empty]; })(), [[], true]);
    const said = await M.checkImport('orbis-region', regions[i]);
    check(`${n}: check_import finds no error`, [said.ok, said.messages.filter((m) => m.level === 'error')], [true, []]);
  }
  const halves = [regionOf(doc, pieces, 'newton', 0, 1), regionOf(doc, pieces, 'newton', 1)];
  check('a region in pages, each page by itself or both as a list: nothing changes', [(await M.plan([halves[0]], state)).empty, (await M.plan([halves[1]], state)).empty, (await M.plan([halves], state)).empty], [true, true, true]);
  check('check_import takes the list', (await M.checkImport('orbis-region', halves)).ok);

  const { piece, print, ...said } = doc.stories[0];
  check('a story in the index: what it belongs to, needs, introduces and asks', [doc.stories.length, said, typeof print], [1, { ...said, name: 'night-rink', regions: ['newton'], towers: ['inertia'], needs: ['friction'], introduces: ['inertia'], questions: ['inertia/no-force', 'friction/sledge'], sound: true, minutes: 4 }, 'string']);
  const story = { format: 'recreatio/orbis-story', ...doc.head, stories: [JSON.parse(pieces.get(piece)).story] };
  check('the story as an export writes it', JSON.stringify(story), JSON.stringify(await M.exportStories(state)));
  check('the story imported again changes nothing', await (async () => { const p = await M.plan([story], state); return [p.errors, p.empty]; })(), [[], true]);
  check('check_import of the story finds nothing in the stored world', await (async () => { const r = await M.checkImport('orbis-story', story, { orbis: { stored: true, handle: 'motion', language: 'en', regions: names, towers: doc.towers.map((t) => ({ name: t.name, needs: t.needs })) } }); return [r.ok, r.messages]; })(), [true, []]);

  /* What the caller knows of the world (`Around`). */
  const around = { stored: false, handle: 'motion', language: 'en', regions: names, towers: doc.towers.map((t) => ({ name: t.name, needs: t.needs })) };
  const ramps = regions[names.indexOf('ramps')];
  const list = /friction/;
  const alone = await M.checkImport('orbis-region', ramps), known = await M.checkImport('orbis-region', ramps, { orbis: around });
  check('a tower that stands in the known world is no longer among what was not seen', [list.test(alone.note), list.test(known.note)], [true, false]);
  const strange = structuredClone(ramps); strange.towers[1].entrances[0].needs = ['nowhere'];
  check('… and one that does not, still is', /nowhere/.test((await M.checkImport('orbis-region', strange, { orbis: around })).note));
  const picture = structuredClone(ramps); picture.towers[0].slides[0].image = { alt: 'A ramp' };
  const warned = async (ctx) => (await M.checkImport('orbis-region', picture, ctx)).messages.length;
  check('a picture that is not in the document: said for an import, not for the stored world', [await warned({ orbis: around }) - await warned({ orbis: { ...around, stored: true } })], [1]);

  const text = `${JSON.stringify({ says: 'Made by scripts/app-orbis-mcp-check.mjs --write. Read there and by backend/Api.Tests/OrbisReadChecks.cs. An invented world.', orbis: doc, pieces: built.pieces, regions, story }, null, 1)}\n`;
  if (process.argv.includes('--write')) await writeFile(FIXTURE, text);
  check('fixtures/orbis-mcp.json is this world', (await readFile(FIXTURE, 'utf8').catch(() => '')).replace(/\r\n/g, '\n') === text);
} catch (e) { stopped(e); }
finish('app-orbis-mcp-check');
