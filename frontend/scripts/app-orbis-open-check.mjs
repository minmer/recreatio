/**
 * 2026-12-30 — WHO LEARNS IN A WORLD OF ORBIS WITHOUT AN ACCOUNT, AND WHERE IT LIES (documentation/orbis, DECISIONS D91 and D92): the real store and
 * session against the made-up service of `orbis-session-kit.mjs`. What the service itself lets through is checked in `backend/Api.Tests/OrbisChecks.cs`.
 *
 *   1  a visitor of a public world: only in this tab; every request of the whole visit is looked at
 *   2  signing in during the visit: asked, yes, no; another person on the same computer
 *   3  a personal link and a place of a class: kept at the service, on another device too; a visit before it
 *   4  a world that is not public, one that is not there: the same answer
 *   6  a held link and a bad network, a service from before: never a visit   7  "That is not me", and back   8  a place linked with an account
 *   5  what a class remembers of its worlds (`cogita/classes/classModel.ts`); an app from before takes it for nothing
 *
 *   node scripts/app-orbis-open-check.mjs
 */
globalThis.__orbisKitMore = (app) => `
export * as visit from '${app}core/visit';
export * as along from '${app}orbis/store/visitAlong';
export * as place from '${app}orbis/store/place';
export * as whoHere from '${app}orbis/run/whoHere';
export * as placeAlong from '${app}orbis/store/placeAlong';
export * as placeNote from '${app}orbis/store/placeNote';
export { openOwn } from '${app}cogita/learn';
export { keepFromAddress, keyTextOf } from '${app}seats/seatKeep';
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
  const { classesIn, worldKey, layersKey, worldsIn, classHref, attachPlan, consentOf, withoutNamedBase } = G.M.classModel;
  const id = (k) => `0000000${k}-0000-4000-8000-000000000000`;
  const key = (k, refId = null) => ({ kind: 'library', key: k, refId, refText: null });
  const world = [key(worldKey(id(1).toUpperCase())), key(layersKey(id(1)) + id(2))], base = key(`base-${id(4)}`, id(4));
  const pupils = { kind: 'role', key: 'students', refId: id(5), refText: null };
  const areas = (keys) => [{ areaId: id(6), name: '7b', keys: [...keys, pupils], personal: false, level: 'admin', myLevel: 'admin' }];
  check('5 the worlds of a class, not the layers beneath', worldsIn([...world, base]), [id(1)]);
  check('5 an app from before looks for a reference: it sees no knowledge base in these', [
    [...world, base].filter((k) => k.key.startsWith('base-') && k.refId !== null).length,
    G.M.courseBaseRefs({ areaId: id(6), knowledge: [], keys: world, parts: [], knowledgeFields: () => [] }).length], [1, 0]);
  const only = classesIn(areas(world)), both = classesIn(areas([...world, base]));
  check('5 a class with a world only; with both, its page is named after the base', [only.map((c) => [c.bases.length, c.worlds]), only.map(classHref), both.map(classHref)],
    [[[0, [id(1)]]], [`#/workspace/klasa/${id(6)}/${id(1)}`], [`#/workspace/klasa/${id(6)}/${id(4)}`]]);
  check('5 a page named after a world, or after a base taken off: the worlds are shown', [withoutNamedBase(id(1), [], [id(1)]), withoutNamedBase(id(9), [], [id(1)]), withoutNamedBase(id(9), [id(8)], [id(1)])], [true, true, true]);
  check('5 … named after a base it has, or a class without worlds: as ever', [withoutNamedBase(id(9), [id(9)], [id(1)]), withoutNamedBase(id(9), [], [])], [false, false]);
  check('5 asked for by its world', [classesIn(areas(world), id(1)).length, classesIn(areas(world), id(2)).length], [1, 0]);
  const facts = { areaId: id(6), libraryId: id(1), world: true, keysOf: [id(7), id(2)], baseAreaId: id(7), opening: 'public', learns: id(5), lead: null, personId: id(8), inBaseArea: [], intake: { sealedFor: id(8), holders: [id(8)] }, code: null, groupLink: null, mayLink: true };
  const steps = (keys) => attachPlan({ ...facts, keys }).map((x) => x.kind);
  check('5 attaching: the key alone of every group before anything is remembered, nobody becomes a member, a code is made', [steps([]), steps(world).includes('remember')], [['keyAlone', 'keyAlone', 'remember', 'newCode'], false]);
  check('5 … for who learns and who leads', attachPlan({ ...facts, lead: id(3), keys: world }).filter((x) => x.kind === 'keyAlone').map((x) => [x.areaId, x.roleId]), [[id(7), id(5)], [id(7), id(3)], [id(2), id(5)], [id(2), id(3)]]);
  check('5 a knowledge base is attached as before', attachPlan({ ...facts, world: undefined, keysOf: undefined, opening: 'share', keys: [] }).map((x) => x.kind), ['remember', 'letIn', 'newCode']);
  check('5 the words of the consent: a world, a base, both, not known', [consentOf({ worlds: true, bases: false }), consentOf({ worlds: false, bases: true }), consentOf({ worlds: true, bases: true }), consentOf(null), consentOf(undefined)],
    ['consentWorlds', 'consent', 'consentBoth', 'consentBoth', 'consentBoth']);

  /* ══ 6. A held link and a bad network ══ */
  const fresh = () => { tabOf = newTab(); localStorage.clear(); service.batches.length = 0; service.slow = null; service.broken = null; };
  const says = (got) => (got.learner === undefined ? [got.trouble.again, got.trouble.text.length > 0, inTab()] : [got.learner.holder.kind, got.guest ?? null]);
  const offline = (what) => { service.slow = async (_, path) => { if (what(path)) throw new TypeError('offline'); }; };
  const UNSURE = [true, true, 0];
  const cases = [
    ['the link itself is not answered', () => offline((p) => p === '/seat/place')],
    ['the service fails about the link', () => { service.broken = (_, p) => (p === '/seat/place' ? 500 : null); }],
    ['whether it opens this world is not answered', () => { service.broken = (_, p) => (/^\/seat\/place\/library\//.test(p) ? 503 : null); }],
    ['whether it learned here is not answered', () => offline((p) => p === '/seat/place/learn/batches')],
    ['whether somebody is signed in is not answered', () => offline((p) => p === '/session')],
    /* The request that hangs is not waited for again: the next one in the same tab asks anew. */
    ['the answer takes too long', () => { service.slow = (_, p) => (p === '/seat/place' ? new Promise(() => undefined) : Promise.resolve()); }]
  ];
  for (const [n, [what, breaks]] of cases.entries()) {
    fresh();
    const P = await visiting(`pupil-${n}`);
    seat.hold(P.M);
    /* Learned before, so that there is something to ask about. */
    if (n === 3) { s = await start(P.M, null); await learn(s); await s.learner.flush(); await end(s); localStorage.removeItem(`recreatio.orbis.learner:${open}`); }
    breaks();
    check(`6 ${what}: said, never a visit`, says(await start(P.M, null)), UNSURE);
    service.slow = null; service.broken = null;
    const then = await start(P.M, null);
    check(`6 … and trying again in the same tab: the person of the link`, says(then), ['seat', null]);
    await end(then);
  }
  /* A world that is not public opens only through the link. */
  fresh();
  const inside = await newSeat('inside', 'Ada Brook', [CLOSED]);
  const Q = await visiting('pupil-closed');
  inside.hold(Q.M);
  offline((p) => p.startsWith('/seat/inside'));
  const cutOff = await start(Q.M, null, secret);
  check('6 a world only the link opens, without a connection: not closed, it can be tried again', [cutOff.trouble?.again, cutOff.trouble?.closed === true], [true, false]);
  service.slow = null;
  s = await start(Q.M, null, secret);
  check('6 … and in the same tab it opens then', s.byLink?.name, 'Ada Brook');
  await end(s);
  fresh();
  const other = await newSeat('elsewhere', 'Tom Reed', []);
  let P = await visiting('pupil-old');
  other.hold(P.M);
  s = await start(P.M, null);
  check('6 the service says for certain that this link has nothing to do with the world: a visit', [s.learner.holder.kind, P.M.place.isVisit(s.learner.holder)], ['local', true]);
  await end(s);
  service.places = false;
  P = await visiting('pupil-old-2');
  other.hold(P.M);
  s = await start(P.M, null);
  check('6 a service from before says no although it may be theirs: they learn in this browser, for good', [s.learner.holder.kind, P.M.place.isVisit(s.learner.holder), s.guest ?? null], ['local', false, null]);
  await end(s);
  localStorage.clear();
  P = await visiting('visitor-old');
  s = await start(P.M, null);
  check('6 … and without any link it is a visit there, too', P.M.place.isVisit(s.learner.holder), true);
  await end(s);
  service.places = true;

  /* A family or a school computer: more links than are asked at once, and the one that learned here is the oldest. */
  const others = [];
  for (let i = 0; i < 9; i += 1) others.push(await newSeat(`also-${i}`, `Somebody ${i}`, []));
  const many = async (device) => {
    fresh();
    P = await visiting(device);
    seat.hold(P.M);
    for (const one of others) { await pause(3); one.hold(P.M); }
    localStorage.removeItem(`recreatio.orbis.learner:${open}`);
  };
  await many('school-pc');
  service.log.length = 0;
  s = await start(P.M, null);
  check('6 ten links, the oldest one learned here: every one is asked, and it is them', [s.byLink?.name, new Set(service.log.filter((l) => /^GET \/seat\/[a-z0-9-]+$/.test(l))).size], ['Mira Pebble', 10]);
  await end(s);
  await many('school-pc-2');
  service.broken = (_, p) => (p === '/seat/place' ? 500 : null);
  check('6 … and as long as one of them has not answered, nobody says that nobody learned here', says(await start(P.M, null)), UNSURE);
  service.broken = null;

  /* ══ 7. "That is not me" ══ */
  fresh();
  P = await visiting('shared-pc');
  seat.hold(P.M);
  s = await start(P.M, null);
  s.notMe();
  await end(s);
  s = await start(P.M, null);
  check('7 that is not me: a visit; there is no earlier world, and it can still be taken back', [s.guest, s.brought, P.M.whoHere.saidHere()], [{ link: null }, null, 1]);
  await end(s);
  P.M.whoHere.saidHere(true);
  s = await start(P.M, null);
  check('7 taken back: the person of the link again', s.byLink?.name, 'Mira Pebble');
  s.notMe();
  await end(s);
  P.M.keepFromAddress(`#/workspace/cogita/orbis/${open}?miejsce=place.${P.M.keyTextOf('place')}`);
  s = await start(P.M, null);
  check('7 their own link opened again: they are here, whatever was said before', [s.byLink?.name, P.M.whoHere.saidHere()], ['Mira Pebble', 0]);
  s.notMe();
  await end(s);
  s = await start(P.M, null);
  check('7 … once for each opening: said after it, it holds', s.guest, { link: null });
  await end(s);

  /* ══ 8. A place is linked with an account ══ */
  fresh();
  P = await visiting('linking-pc');
  seat.hold(P.M);
  s = await start(P.M, null);
  await learn(s, 0);
  s.setGoals([{ kind: 'tower', id: towers(s)[1] }]);
  await s.learner.flush();
  await end(s);
  await pause(100);
  const ofPlace = () => service.batches.filter((b) => b.holderSeatId === 'seat-place'), ofAnna = () => service.batches.filter((b) => b.holderRoleId === anna.roleId && b.kind === 'answers');
  const before8 = ofPlace().length;
  const L = await signedIn('linking-pc');
  const { bringPlace, placeLeft, sayYes, bringAgain } = L.M.placeAlong, { placesToBring } = L.M.placeNote;
  /* The question before it: what is there, and nothing moves by looking. */
  const there8 = await placeLeft('place');
  check('8 asked first: how many answers lie there; looking takes nothing along', [there8.answers > 0, ofAnna().length, placesToBring().length], [true, 0, 0]);
  service.off = true;
  check('8 … without a connection nobody says that there is nothing', await placeLeft('place'), null);
  service.off = false;
  /* Only the first request fails: the one with the answers. The goals after it arrive. */
  let first = true;
  service.broken = (m, p) => { if (m !== 'POST' || p !== '/workspace/learn/batches' || !first) return null; first = false; return 503; };
  check('8 the service does not take it now: later, and it is remembered', [await bringPlace('place', anna), placesToBring().length, ofAnna().length], ['later', 1, 0]);
  service.broken = null;
  check('8 begun again: all of it came, nothing is left to do', [await bringPlace('place', anna), placesToBring().length, ofAnna().length > 0], ['came', 0, true]);
  const ids = async () => (await Promise.all(ofAnna().map(async (b) => (await L.M.openOwn(anna, { ...b, key: b.keyForHolder }))?.answers ?? []))).flat().map((a) => a.id);
  const all = await ids(), count = ofAnna().length;
  check('8 every answer once', [all.length > 0, new Set(all).size === all.length], [true, true]);
  check('8 … also when it is done a second time', [await bringPlace('place', anna), ofAnna().length, (await ids()).length], ['came', count, all.length]);
  check('8 the place keeps its own', ofPlace().length, before8);
  /* Another device of the place sends what it still had, after the link was made. Whoever said yes gets it the next time, once. */
  const late8 = await visiting('second-device');
  seat.hold(late8.M);
  s = await start(late8.M, null);
  await learn(s, 1);
  await s.learner.flush();
  const after8 = levels(s);
  await end(s);
  await pause(100);
  service.as = 'anna';
  const me = { person: { id: anna.roleId, kind: 'person', wrapPublicKey: L.M.toBase64Url(anna.wrapPublicKey) }, roles: [{ id: anna.roleId, kind: 'person', wrapPublicKey: L.M.toBase64Url(anna.wrapPublicKey) }], ring: { wrapPrivate: anna.wrapPrivate }, names: new Map() };
  const had8 = (await ids()).length;
  await bringAgain(me);
  check('8 later answers of the place: nothing comes to somebody who did not say that it was them', (await ids()).length, had8);
  sayYes('seat-place', 'person-other');
  await bringAgain(me, Date.now() + 3_600_000);
  check('8 … nor to an account whose person did not say it', (await ids()).length, had8);
  sayYes('seat-place', anna.roleId);
  await bringAgain(me, Date.now() + 7_200_000);
  const then8 = await ids();
  check('8 … to the one who said yes they come, once', [then8.length > had8, new Set(then8).size === then8.length, placesToBring().length], [true, true, 0]);
  await bringAgain(me, Date.now() + 10_800_000);
  check('8 … and nothing twice', (await ids()).length, then8.length);
  check('8 all of it in the own area of the account', ofAnna().every((b) => b.areaId === HOME), true);
  const M8 = await signedIn('linking-other');
  s = await start(M8.M, M8.ring);
  await pause(300);
  check('8 the account stands where the place stood, on another device too, with its goals', [s.learner.holder.kind, levels(s), s.goals.map((g) => g.id)], ['role', after8, [towers(s)[1]]]);
  await end(s);
  await newSeat('unused', 'Nobody Yet', [PUBLIC]).then((one) => one.hold(L.M));
  check('8 a place nobody learned with: nothing, and nothing is remembered', [await bringPlace('unused', anna), placesToBring().length], ['nothing', 0]);
} catch (e) { score.failed += 1; console.error('FAIL the check stopped:', e); }
await tidy();
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
