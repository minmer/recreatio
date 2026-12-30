/**
 * ORBIS — WHERE ANSWERS IN THE EARLIER WORLDS GO, now that Orbis makes a private area for its own (`cogita/holders.ts` `targetFor`, `ownPlace`). A
 * made-up service in the memory; nothing real is ever asked.
 *
 *   OLDER=<src/app of a checkout without Orbis' area>   whoever has no area made by Orbis: to the last byte the same place as there
 */
globalThis.__orbisKitMore = (app) => `
export { makeOwnPlace, ownPlace, targetFor } from '${app}cogita/holders';
export { loadAreas } from '${app}areas/area';
export { setValue, valuesUnder } from '${app}core/prefs';
export { Learner } from '${app}cogita/learn';
`;
globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible', documentElement: { dataset: {}, style: {}, lang: 'en' } });
const kit = await import('./orbis-session-kit.mjs');
const { randomUUID } = await import('node:crypto');
const { anna, check, HOME, pause, PUBLIC, score, service, signedIn, tidy, visiting } = kit;
const older = process.env.OLDER ? await kit.versionOf(process.env.OLDER.replace(/\\/g, '/').replace(/\/*$/, '/'), (at) => `export { targetFor } from '${at}cogita/holders';\nexport { loadAreas } from '${at}areas/area';`) : null;
service.persons = ['person-two'];
const OLD = randomUUID(), lib = { libraryId: OLD, areaId: PUBLIC, settings: () => ({}) }, card = { key: 'k', question: 'q', direction: 'd', fingerprint: 'f', data: {} };
service.libraries.set(OLD, { id: OLD, area: PUBLIC, kind: 'knowledge', nameSealed: '', epoch: 1, entries: new Map(), files: new Map(), staged: new Map() });

try {
  const usual = globalThis.fetch, base = PUBLIC, CLASS = kit.newArea({ read: ['anna'], write: ['anna'] }), VIRTUAL = randomUUID();
  const two = { ...anna, roleId: 'person-two' }, went = (areaId, holder = anna, kind = 'answers', libraryId = OLD) => ({ batchId: randomUUID(), libraryId, areaId, kind, holderRoleId: holder.roleId, sealed: '', keyForHolder: '', at: service.now() });
  const setAt = (storageAreaId) => ({ libraryId: OLD, areaId: base, settings: () => ({ storageAreaId }) });
  const name = (a) => (a == null ? 'none' : a === base ? 'base' : a === HOME ? 'own' : a === CLASS ? 'class' : a);
  const plan = (r) => [name(r.target?.areaId), name(r.fallback?.areaId)];
  /* `down`: paths that answer 503 for now. */
  let down = null;
  globalThis.fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (!service.off && down !== null && down.test(path)) return new Response('{"error":"busy"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
    /* The area of the base takes answers in for whoever leads there. */
    if (!service.off && path === `/intake/${base}`) return new Response(JSON.stringify({ publicKey: kit.T.toBase64Url(anna.wrapPublicKey) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return usual(input, init);
  };
  const asked = async (N, l, holder, override, from) => N.targetFor(l, holder, override, from).then((r) => JSON.stringify(r), (e) => `throws ${e.constructor.name}: ${e.message}`);

  if (older !== null) {
    /* WHOEVER HAS NO AREA MADE BY ORBIS: to the last byte what the program without Orbis computes. */
    const seat = await kit.newSeat('tok8', 'Ola Invented', [HOME]);
    const mini = await kit.newSeat('tok9', 'Mia Invented', [CLASS]);
    mini.grants[0].virtualAreaId = VIRTUAL;
    const seatOf = (one) => ({ kind: 'seat', token: one.token, seatId: one.seatId, wrapPublicKey: new Uint8Array(3), wrapPrivate: new Uint8Array(3), seatKey: one.seatKey });
    const holders = { 'signed in': anna, 'another person of the account': two, 'signed out': { kind: 'local', id: 'x' }, link: seatOf(seat), 'link with an area of its own': seatOf(mini) };
    const times = { online: () => undefined, offline: () => { service.off = true; }, 'all 503': () => { down = /./; }, 'the answers and the account 503': () => { down = /learn|state|due/; } };
    const apart8 = [], outcomes = new Set();
    let n = 0;
    for (const area of ['own area', 'no own area']) {
      service.areas.get(HOME).personal = area === 'own area' ? 'anna' : null;
      /* The newest ones lie in the base: exactly this must not matter. */
      service.batches = [went(HOME), went(base, two), went(base), went(base, anna, 'values')];
      for (const copies of [true, false]) {
        const device = `t8-${area}-${copies}`;
        if (copies) { const { M: N } = await signedIn(device); for (const at of [undefined, base, CLASS]) await asked(N, setAt(at), anna); await pause(60); }
        for (const [time, begin] of Object.entries(times)) for (const account of [true, false]) {
          const got = [];
          for (const version of [older, undefined]) {
            const here8 = copies ? device : `${device}-${n}-${got.length}`;
            const { M: N } = account ? await signedIn(here8, version) : await visiting(here8, 'x', version);
            begin();
            const out = [];
            for (const [who, h] of Object.entries(holders).filter(([, one]) => (one.kind === 'role') === account)) for (const from of ['service', 'kept']) for (const settings of [undefined, base, CLASS]) for (const at of [undefined, null, base, CLASS, VIRTUAL, HOME]) out.push([who, from, await asked(N, setAt(settings), h, at, from)]);
            service.off = false;
            down = null;
            got.push(out);
          }
          n += got[0].length;
          for (const [, , one] of got[0]) outcomes.add(one);
          const other = got[0].findIndex((x, i) => JSON.stringify(x) !== JSON.stringify(got[1][i]));
          if (other >= 0) apart8.push([area, copies, time, got[0][other], got[1][other]]);
        }
      }
    }
    console.log(`     ${n} questions where to, ${outcomes.size} different answers`);
    check('nobody but those Orbis made an area for: the same place as without Orbis, to the last byte', [apart8, n > 1000, outcomes.size > 8], [[], true, true]);
  }

  /* NO PRIVATE AREA YET, AND ORBIS MAKES ONE. */
  service.areas.get(HOME).personal = null;
  const role = { id: anna.roleId, kind: 'person', wrapPublicKey: kit.T.toBase64Url(anna.wrapPublicKey) }, persons = [anna.roleId, two.roleId], OTHER = randomUUID();
  const signing = new Uint8Array(await crypto.subtle.exportKey('pkcs8', (await crypto.subtle.generateKey({ name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])).privateKey));
  const making = async (N, over = {}) => N.makeOwnPlace({ signKey: async () => signing, ...over }, role, persons, (await N.loadAreas('service')).areas);
  const undo = (id) => { service.areas.delete(id); };
  service.libraries.set(OTHER, { ...service.libraries.get(OLD), id: OTHER });
  /* Anna sent to the first base, the other person to the second one; what lies in the area of a class says nothing. */
  service.batches = [went(base), went(CLASS, two), went(base, two, 'answers', OTHER)];
  const first = await signedIn('m1');
  down = /learn\/batches/;
  const said = await making(first.M).then(() => 'made', (e) => e.constructor.name);
  down = null;
  check('nobody can say where the answers went: no area is made yet', [said, [...service.areas.values()].some((a) => a.personal === 'anna')], ['Refused', false]);
  const made8 = await making(first.M), own = made8, where = async (N, holder, l = lib, at) => plan(await N.targetFor(l, holder, at)).map((x) => (x === own ? 'own' : x)), second = { ...setAt(undefined), libraryId: OTHER };
  check('Orbis makes one: answers go on into the area of the base, and into the own one where the service refuses', await where(first.M, anna), ['base', 'own']);
  check('… per base and person: whoever did not send there does not begin to', [await where(first.M, two), await where(first.M, two, second), await where(first.M, anna, second)], [['own', 'none'], ['base', 'own'], ['own', 'none']]);
  check('… a place that names an area is heard as before', [await where(first.M, anna, lib, CLASS), await where(first.M, two, lib, CLASS), await where(first.M, anna, lib, base)], [['class', 'base'], ['class', 'own'], ['base', 'own']]);
  const note = first.M.valuesUnder('orbis.goesOn')[''];
  const elsewhere = await signedIn('m2');
  check('… what the account remembers cannot be read: the own area, as without Orbis', await where(elsewhere.M, anna), ['own', 'none']);
  elsewhere.M.setValue('orbis.goesOn', note);
  check('… another device that reads it: the area of the base', await where(elsewhere.M, anna), ['base', 'own']);
  await pause(60);
  const later = await signedIn('m2');
  later.M.setValue('orbis.goesOn', note);
  service.off = true;
  check('… also without a network, and at once from what this device keeps', [await where(later.M, anna), plan(await later.M.targetFor(lib, anna, undefined, 'kept'))[0]], [['base', 'own'], 'base']);
  service.off = false;
  /* The service refuses the area of the base (as this made-up one always does). */
  {
    service.batches = [];
    const learner = new first.M.Learner(OLD, anna, null);
    await learner.aim(first.M.targetFor(lib, anna));
    learner.record(card, 1);
    await learner.flush();
    check('… refused there: the answers lie in the own area', [service.batches.map((b) => (b.areaId === own ? 'own' : b.areaId)), learner.waiting, learner.problem], [['own'], 0, null]);
  }
  undo(own);
  /* Waiting on the device only. */
  {
    const { M: N } = await signedIn('m3');
    service.batches = [];
    service.off = true;
    const learner = new N.Learner(OLD, anna, { areaId: base, intake: null });
    learner.record(card, 1);
    await learner.flush();
    service.off = false;
    const area = await making(N);
    check('… answers that still wait to go to the base count too', [learner.waiting, plan(await N.targetFor(lib, anna))[0]], [1, 'base']);
    undo(area);
  }
  /* Made by something else in the same moment. */
  {
    const { M: N } = await signedIn('m4');
    service.batches = [went(base)];
    const got = await making(N, { signKey: async () => { service.areas.get(HOME).personal = 'anna'; return signing; } });
    check('the private area was there already: nothing is written down', [name(got), N.valuesUnder('orbis.goesOn')[''] ?? null, plan(await N.targetFor(lib, anna))], ['own', null, ['own', 'none']]);
  }

  /* Learning in an earlier world without a network, with an area for long, the newest answers in the base. */
  {
    service.batches = [went(HOME), went(base)];
    const before = await signedIn('m5');
    await before.M.loadAreas('service');
    await pause(60);
    const { M: N } = await signedIn('m5');
    service.batches = [];
    service.off = true;
    const learner = new N.Learner(OLD, anna, null);
    let failed = null;
    learner.aim(N.targetFor(lib, anna), N.targetFor(lib, anna, undefined, 'kept')).catch((e) => { failed = e.constructor.name; });
    await learner.load();
    await pause(60);
    learner.record(card, 1);
    await learner.flush(true);
    const laid = learner.waiting;
    service.off = false;
    await learner.flush();
    check('without a network the answers are laid down on the device and go out later, into the own area', [failed, laid, service.batches.map((b) => name(b.areaId)), learner.waiting], [null, 1, ['own'], 0]);
  }
  const { M: N } = await signedIn('m6');
  service.off = true;
  const none = await N.ownPlace().then(() => 'none', (e) => e.constructor.name);
  service.off = false;
  check('no network: nobody says there is no private area', none, 'Unreachable');
} catch (e) { score.failed += 1; console.error(e); } finally { await tidy(); }
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
