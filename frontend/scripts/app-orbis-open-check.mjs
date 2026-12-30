/**
 * 2026-12-30 — WHO LEARNS IN A WORLD OF ORBIS WITHOUT AN ACCOUNT, AND WHERE IT LIES (documentation/orbis, DECISIONS D91 and D92): the real store and
 * session against the made-up service of `orbis-session-kit.mjs`. What the service itself lets through is checked in `backend/Api.Tests/OrbisChecks.cs`.
 *
 *   1  a visitor of a public world: only in this tab; every request of the whole visit is looked at
 *   2  signing in during the visit: asked, yes, no; another person on the same computer
 *   3  a personal link and a place of a class: kept at the service, on another device too; a visit before it
 *   4  a world that is not public, one that is not there: the same answer
 *   5  what a class remembers of its worlds (`cogita/classes/classModel.ts`); an app from before takes it for nothing
 *
 *   node scripts/app-orbis-open-check.mjs
 */
globalThis.__orbisKitMore = (app) => `
export * as visit from '${app}core/visit';
export * as along from '${app}orbis/store/visitAlong';
export * as place from '${app}orbis/store/place';
export * as classModel from '${app}cogita/classes/classModel';
export { courseBaseRefs } from '${app}areas/courseBases';
`;
/** The storage of a tab: reloading keeps it, another tab has its own. */
const newTab = () => {
  const had = new Map();
  return { had, getItem: (k) => had.get(k) ?? null, setItem: (k, v) => { had.set(k, String(v)); }, removeItem: (k) => { had.delete(k); }, key: (i) => [...had.keys()][i] ?? null, get length() { return had.size; }, clear: () => had.clear() };
};
let tabOf = newTab();
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get: () => tabOf });

const { anna, check, disks, HOME, imports, newSeat, pause, PUBLIC, score, seeded, service, signedIn, tab, tidy, visiting } = await import('./orbis-session-kit.mjs');

const head = (kind, collection) => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection });
const number = (prompt) => ({ form: 'number', prompt, answers: ['5'] });
const RIGHT = { right: 1, key: '5' };
const documents = (name) => [
  { ...head('world', name), world: { title: name, language: 'en' }, regions: [{ name: 'land', in: null, title: 'Land', question: 'What is here?' }] },
  ...['hill', 'lake'].map((tower) => ({ ...head('tower', name), region: 'land', tower: { name: tower, title: tower, minutes: 4, slides: [{ name: 's', text: 'Read this.' }], entrances: [{ name: 'in', needs: [], slides: [{ name: 'i', text: 'Begin.' }] }],
    groups: [{ name: 'g', title: 'g' }, { name: 'h', title: 'h' }], questions: [{ name: 'q', groups: ['g'], ask: number('2 + 3?') }, { name: 'r', groups: ['h'], ask: number('1 + 4?') }] } }))
];
const inTab = () => [...tabOf.had.keys()].filter((k) => k.startsWith('recreatio.orbis.visit:')).length;
const kept = (device) => [...(disks.get(device)?.keys() ?? [])].filter((k) => /^(progress|outbox)\|/.test(k));

try {
  const A = await signedIn('teacher');
  const make = async (handle, area) => {
    const library = await A.M.layer.createLayer(A.ring, area, { handle, title: handle, language: 'en', audience: '', viewpoint: '' });
    await imports(A, library, documents(handle));
    return library;
  };
  const CLOSED = service.areas.get(HOME).id, open = await make('open-world', PUBLIC), secret = await make('secret-world', CLOSED);

  const start = async (M, ring, library = open) => {
    service.as = ring === null ? null : 'anna';
    /* The made-up service has no persons of an account: the holder is handed in, as in the other checks. */
    const got = await M.session.openSession(ring, library, { random: seeded(3), ...(ring === null ? {} : { holder: anna }) });
    if ('trouble' in got) return got;
    await got.session.quiet();
    return got.session;
  };
  const towers = (s) => [...s.world.towers.keys()];
  const learn = async (s, at = 0) => {
    const run = await s.startTower(towers(s)[at]);
    let n = 0;
    for (let turn = await run.next(); turn !== null; turn = await run.next()) { await run.answer(turn, RIGHT); n += 1; }
    return n;
  };
  const levels = (s) => towers(s).map((id) => s.tower(id).level);
  const end = async (s) => { await s.end(); await pause(); };

  /* ══ 1. A visitor ══ */
  const V = (await visiting('library-pc')).M;
  service.log.length = 0;
  service.batches.length = 0;
  let s = await start(V, null);
  check('1 nobody is signed in, no link: a visit, and it says so', [s.learner.holder.kind, V.place.isVisit(s.learner.holder), s.guest], ['local', true, { link: null }]);
  const n = await learn(s);
  s.setGoals?.([{ kind: 'tower', id: towers(s)[1] }]);
  const stood = levels(s);
  check('1 everything can be learned', [n >= 2, stood[0] > 0, stood[1]], [true, true, 0]);
  await s.learner.flush();
  await end(s);
  await pause(600);
  check('1 it lies in this tab', inTab() > 0, true);
  check('1 … and nothing of it in the lasting storage', [kept('library-pc'), Object.keys(localStorage).length === 0 || ![...Array(localStorage.length).keys()].some((i) => (localStorage.getItem(localStorage.key(i)) ?? '').includes('visit-'))], [[], true]);
  const visitTab = tabOf, V2 = await tab('library-pc');
  s = await start(V2, null);
  check('1 after a reload it is still there', levels(s), stood);
  await end(s);
  const reads = (line) => line.startsWith('GET ');
  check('1 every request of the visit only reads, and none asks about learning', service.log.filter((l) => !reads(l) || /learn|telemetry|seat|due/.test(l)), []);
  check('1 the service has no answer', service.batches.length, 0);
  tabOf = newTab();
  const V3 = await tab('library-pc');
  s = await start(V3, null);
  check('1 the tab was closed: another tab knows nothing of it', levels(s), [0, 0]);
  await end(s);

  /* ══ 2. Signing in ══ */
  tabOf = visitTab;
  const B = await signedIn('library-pc');
  s = await start(B.M, B.ring);
  const role = s.learner.holder;
  check('2 signed in: the account has nothing of the visit before somebody says so', [role.kind, s.guest ?? null, levels(s)], ['role', null, [0, 0]]);
  await end(s);
  const left = await B.M.along.visitLeft();
  check('2 what is asked about: the answers that were given', [left.answers, left.worlds], [n, 1]);
  check('2 no answer yet: it still lies in the tab, and nothing went out', [inTab() > 0, service.batches.length], [true, 0]);
  /* No. */
  const copy = newTab();
  for (const [k, v] of visitTab.had) copy.had.set(k, v);
  B.M.visit.endVisit();
  check('2 no: the tab is empty', [inTab(), (await B.M.along.visitLeft()).answers], [0, 0]);
  s = await start(B.M, B.ring);
  await s.learner.flush();
  check('2 … and the account has nothing', [levels(s), service.batches.length], [[0, 0], 0]);
  await end(s);
  /* Yes. */
  tabOf = copy;
  const C = await signedIn('library-pc-2');
  check('2 yes: taken along', await C.M.along.takeVisit(anna), true);
  s = await start(C.M, C.ring);
  await s.learner.flush();
  check('2 … it stands in the account as it stood in the visit', levels(s), stood);
  await end(s);
  check('2 … the tab is empty, and it lies at the service in the own area of the account', [inTab(), service.batches.length > 0, service.batches.every((b) => b.areaId === HOME && b.holderRoleId === anna.roleId)], [0, true, true]);
  const D = await signedIn('at-home');
  tabOf = newTab();
  s = await start(D.M, D.ring);
  await pause(300);
  check('2 … and on another device', levels(s), stood);
  await end(s);
  /* The service is away: nothing is lost. */
  tabOf = newTab();
  const E = await visiting('library-pc');
  s = await start(E.M, null);
  await learn(s, 1);
  await end(s);
  const before = inTab();
  check('2 nobody is signed in any more: a visit of its own again', before > 0, true);

  /* ══ 3. A personal link, a place of a class ══ */
  service.batches.length = 0;
  const seat = await newSeat('place', 'Mira Pebble', [PUBLIC]);
  const visitFirst = tabOf;
  seat.hold(E.M);
  s = await start(E.M, null);
  check('3 with a link of their own: that person learns, also where everybody may read', [s.learner.holder.kind, s.byLink?.name, s.guest ?? null], ['seat', 'Mira Pebble', null]);
  check('3 … and has nothing of the visit before', levels(s), [0, 0]);
  check('3 … it can be taken along for them, too', [await s.takeVisit(), inTab()], [true, 0]);
  await end(s);
  s = await start(E.M, null);
  await learn(s, 0);
  await s.learner.flush();
  const known = levels(s);
  await end(s);
  check('3 kept at the service for the place, not in the tab', [service.batches.length > 0, service.batches.every((b) => b.holderSeatId === 'seat-place'), inTab(), known.every((l) => l > 0)], [true, true, 0, true]);
  tabOf = newTab();
  localStorage.clear();
  const F = await visiting('phone');
  seat.hold(F.M);
  s = await start(F.M, null);
  await pause(300);
  check('3 the same link on another device: everything is there', levels(s), known);
  await end(s);
  void visitFirst;

  /* ══ 4. Closed ══ */
  localStorage.clear();
  const G = await visiting('stranger');
  const closed = await start(G.M, null, secret), gone = await start(G.M, null, '00000000-0000-4000-8000-00000000dead');
  check('4 not public, and not there: closed, the same answer', [closed.trouble?.closed, JSON.stringify({ ...closed.trouble, again: 0 }) === JSON.stringify({ ...gone.trouble, again: 0 })], [true, true]);
  check('4 nobody made a visit of it', inTab(), 0);

  /* ══ 5. What a class remembers ══ */
  const { classesIn, worldKey, layersKey, letInKey, worldsIn, classHref, attachPlan } = G.M.classModel;
  const id = (k) => `0000000${k}-0000-4000-8000-000000000000`;
  const key = (k, refId = null) => ({ kind: 'library', key: k, refId, refText: null });
  const world = [key(worldKey(id(1).toUpperCase())), key(layersKey(id(1)) + id(2)), key(letInKey(id(3)))], base = key(`base-${id(4)}`, id(4));
  const pupils = { kind: 'role', key: 'students', refId: id(5), refText: null };
  const areas = (keys) => [{ areaId: id(6), name: '7b', keys: [...keys, pupils], personal: false, level: 'admin', myLevel: 'admin' }];
  check('5 the worlds of a class, not the layers beneath', worldsIn([...world, base]), [id(1)]);
  check('5 an app from before looks for a reference: it sees no knowledge base in these', [
    [...world, base].filter((k) => k.key.startsWith('base-') && k.refId !== null).length,
    G.M.courseBaseRefs({ areaId: id(6), knowledge: [], keys: world, parts: [], knowledgeFields: () => [] }).length], [1, 0]);
  const only = classesIn(areas(world)), both = classesIn(areas([...world, base]));
  check('5 a class with a world only; with both, its page is named after the base', [only.map((c) => [c.bases.length, c.worlds]), only.map(classHref), both.map(classHref)],
    [[[0, [id(1)]]], [`#/workspace/klasa/${id(6)}/${id(1)}`], [`#/workspace/klasa/${id(6)}/${id(4)}`]]);
  check('5 asked for by its world', [classesIn(areas(world), id(1)).length, classesIn(areas(world), id(2)).length], [1, 0]);
  const facts = { areaId: id(6), libraryId: id(1), world: true, baseAreaId: id(7), opening: 'share', learns: id(5), lead: null, personId: id(8), inBaseArea: [], intake: { sealedFor: id(8), holders: [id(8)] }, code: null, groupLink: null, mayLink: true };
  const steps = (keys) => attachPlan({ ...facts, keys }).map((x) => x.kind);
  check('5 attaching: remembered once, the role is let in, a code is made', [steps([]), steps(world).includes('remember')], [['remember', 'letIn', 'newCode'], false]);
} catch (e) { score.failed += 1; console.error('FAIL the check stopped:', e); }
await tidy();
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
