/**
 * 2026-12-31 (0171, DECISIONS R30, R31, R33, R35) — THE PERSONAL LINK BELONGS TO THE PERSON, in the browser: the real modules (`seats/ownLink`, `seatKeep`,
 * `handLink`, `accountSeats`, `cogita/learn`, `placeBases`, `orbis/store/placeAlong`) with the real seals against the made-up service of
 * `orbis-session-kit.mjs`, with the links of 0171 laid over it. What the service itself refuses is checked in `backend/Api.Tests/PersonalLinkChecks.cs`.
 *
 *   1  a link of one's own; the answers before and after, counted; answers that still waited go out with the new link
 *   2  the connection breaks: before the service got it, after it got it, in the middle of a closed tab
 *   3  two tabs, a second device, a browser that keeps nothing, a service from before
 *   4  whoever leads makes a new link: looking uses nothing up, the first has it, the second stands before a closed door
 *   5  connected with an account: every device of it, lost link and a new one, signing out, another account on the same computer
 *   6  what was learned comes along, once, however often it is begun; what the account may not open stays with the place
 *   7  the accounts that hold a place (R36): seen by name, taken away with a new link, those that stay have the new one; let go, never as the last way in
 *   7b somebody with the link takes an account away, and it comes back (R36): with the key it had, a new link, every answer; nobody else goes
 *   8  a source that is read only where a world cites it (R37)
 *
 *   node scripts/app-own-link-check.mjs
 */
globalThis.__orbisKitMore = (app) => `
export * as own from '${app}seats/ownLink';
export * as keep from '${app}seats/seatKeep';
export * as hand from '${app}seats/handLink';
export * as mine from '${app}seats/accountSeats';
export * as wayBack from '${app}seats/wayBack';
export * as goneHere from '${app}seats/goneHere';
export * as renew from '${app}seats/seatRenew';
export { seatAad, sealForHolder, openForHolder, sealNamed, openNamed, bindSeat } from '${app}seats/seat';
export * as cited from '${app}library/citedRead';
export * as learn from '${app}cogita/learn';
export { basesAt, adoptBases } from '${app}cogita/placeBases';
export * as placeAlong from '${app}orbis/store/placeAlong';
export { deriveRoleReadKey, sha256, newRolePair, wrapKey } from '${app}core/crypto';
`;
const kit = await import('./orbis-session-kit.mjs');
const { anna, check, HOME, newSeat, pause, PUBLIC, score, service, signedIn, T, tab, tidy, visiting } = kit;
const text = T.toBase64Url, bytes = (n = 32) => crypto.getRandomValues(new Uint8Array(n));

/* == The browser: every device its own storage ============================================================================================ */
const drawer = () => {
  const had = new Map();
  return { had, off: false, getItem(k) { return had.get(k) ?? null; }, setItem(k, v) { if (this.off) throw new Error('private window'); had.set(k, String(v)); }, removeItem(k) { had.delete(k); }, key: (i) => [...had.keys()][i] ?? null, get length() { return had.size; }, clear: () => had.clear() };
};
const drawers = new Map();
let here = null;
/** From now on this device is used. */
const at = (name) => { if (!drawers.has(name)) drawers.set(name, drawer()); here = drawers.get(name); window.localStorage = globalThis.localStorage = here; window.location.hash = ''; return here; };

/* == The links of the service ============================================================================================================== */
const hash = async (token) => text(await T.sha256(token));
/** token hash → what it opens. `base`: the token under which the kit knows the place. */
const places = new Map();
const signedActs = [];
let links = true, lose = null;
const kitFetch = globalThis.fetch;
const say = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const iso = () => new Date(service.now()).toISOString();
const byHash = (h) => {
  for (const p of places.values()) {
    if (p.live === h) return { p, state: 'live' };
    if (p.handed?.hash === h) return { p, state: 'handed' };
    const ended = p.notes.find((n) => n.ended?.includes(h));
    if (ended !== undefined) return { p, state: 'ended', note: ended };
  }
  return null;
};
/** `old`: the link it is done with. An account that comes back leaves the one that waits alone (R36). */
const replace = (p, body, kind, old = null) => {
  p.notes.unshift({ kind: kind === 'person' && p.handed?.hash === old ? 'first' : kind, at: iso(), bySealed: null, signed: kind === 'account', ended: kind === 'back' ? [p.live] : [p.handed?.hash, p.live] });
  Object.assign(p, { live: body.tokenSha256, key: body.seatKeySealed, handed: kind === 'back' ? p.handed : null, own: iso() });
  for (const h of p.holders) h.linkSealed = body.copies?.find((c) => c.roleId === h.roleId)?.linkSealed ?? null;
  for (const id of body.away ?? []) end(p, id, 'away', body.roleId ?? null);
};
/** An account holds the place no longer. */
const end = (p, id, kind, by) => {
  const h = p.holders.find((one) => one.roleId === id);
  if (h === undefined) return;
  p.holders = p.holders.filter((one) => one !== h);
  if (kind === 'away' && h.sealed !== undefined) p.waiting = { roleId: id, sealed: h.sealed };
  p.notes.unshift({ kind, at: iso(), byRoleId: by, bySealed: kind === 'letgo' ? h.nameSealed : null, aboutRoleId: kind === 'away' ? id : null, aboutSealed: kind === 'away' ? h.nameSealed : null, signed: by !== null });
};
const holdersOf = (p) => p.holders.map((h) => ({ roleId: h.roleId, person: true, since: iso(), nameSealed: h.nameSealed ?? null, leads: h.leads === true, wrapPublicKey: h.wrapPublicKey }));
const notesOf = (p) => p.notes.map(({ ended: _ended, ...n }) => n);
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input)), parts = url.pathname.split('/').filter(Boolean), method = init.method ?? 'GET';
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  const run = async () => {
    if (service.off) throw new TypeError('offline');
    if (parts[0] === 'workspace' && parts[1] === 'roles') return service.as === null ? say({}, 401) : say(graph);
    if (parts[0] === 'workspace' && parts[1] === 'change') return say({ thing: url.searchParams.get('thing'), roleId: anna.roleId, persons: [anna.roleId] });
    if (parts[0] === 'workspace' && parts[1] === 'seats') {
      const mine = service.as !== 'anna' ? [] : [...places.values()].flatMap((p) => p.holders.filter((h) => h.roleId === anna.roleId).map((h) => ({ seatId: p.seatId, roleId: h.roleId, seatKeySealed: h.sealed, linkSealed: links ? h.linkSealed : undefined, mayRenew: links, under: p.under ?? null })));
      const gone = service.as !== 'anna' ? [] : [...places.values()].filter((p) => p.waiting?.roleId === anna.roleId).map((p) => ({ seatId: p.seatId, areaName: 'Class', at: iso(), until: iso(), leads: false, under: 'parish/class' }));
      return say({ links, seats: mine, gone });
    }
    if (parts[0] === 'workspace' && parts[1] === 'seat') {
      const p = [...places.values()].find((one) => one.seatId === decodeURIComponent(parts[2]));
      if (parts[3] === 'link') return p?.holders.some((h) => h.roleId === anna.roleId) && service.as === 'anna'
        ? say({ ready: true, state: p.own === null ? 'known' : 'own', ownAt: p.own, waits: p.handed !== null, exposed: false, learnOnly: false, held: true, me: anna.roleId, holders: holdersOf(p), notes: notesOf(p) }) : say({}, 404);
      if (parts[3] === 'back' && method === 'GET') return p?.waiting?.roleId === anna.roleId && service.as === 'anna' ? say({ seatId: p.seatId, roleId: anna.roleId, areaName: 'Class', under: 'parish/class', until: iso(), seatKeySealed: p.waiting.sealed }) : p?.holders.some((h) => h.roleId === anna.roleId) && service.as === 'anna' ? say({ already: true }) : say({ error: 'no', code: 'back-over' }, 404);
      const proof = init.headers instanceof Headers ? init.headers.get('X-Change') : init.headers?.['X-Change'];
      if (proof == null) return say({ error: 'unsigned' }, 400);
      signedActs.push(JSON.parse(Buffer.from(proof, 'base64url').toString()).act);
      if (parts[3] === 'relink') {
        if (p.holders.length > 0 && p.claimed == null) return say({ error: 'theirs', code: 'link-theirs' }, 409);
        p.notes.unshift({ kind: 'leader', at: iso(), bySealed: body.bySealed, signed: true, ended: [p.handed?.hash, p.live] });
        p.live = 'nobody';
        p.handed = { hash: body.tokenSha256, key: body.seatKeySealed };
        return say({ relinked: true, handed: true });
      }
      if (parts[3] === 'let-go') {
        const me = p.holders.find((h) => h.roleId === body.roleId);
        if (me === undefined) return say({ error: 'none' }, 404);
        if (body.tokenSha256 !== p.live && p.handed === null && p.holders.length === 1 && !(p.own !== null && me.linkSealed === null)) return say({ error: 'last', code: 'last-way' }, 409);
        end(p, body.roleId, 'letgo', body.roleId);
        return say({ left: true });
      }
      if (parts[3] === 'back') {
        if (p.waiting?.roleId !== body.roleId) return p.holders.some((h) => h.roleId === body.roleId) ? say({ back: true, already: true }) : say({ error: 'no', code: 'back-over' }, 404);
        replace(p, body, 'back');
        p.claimed ??= iso();
        p.holders.push({ roleId: body.roleId, sealed: p.waiting.sealed, linkSealed: body.linkSealed, nameSealed: body.nameSealed, wrapPublicKey: text(anna.wrapPublicKey) });
        p.waiting = null;
        return say({ back: true });
      }
      if (parts[3] === 'own-link') { replace(p, body, 'account'); p.holders.find((h) => h.roleId === body.roleId).linkSealed = body.linkSealed; return say({ made: true }); }
    }
    if (parts[0] !== 'seat') return kitFetch(input, init);
    const h = await hash(decodeURIComponent(parts[1])), found = byHash(h);
    if (found === null) return places.has(parts[1]) ? say({ error: 'none' }, 404) : kitFetch(input, init);
    const { p, state } = found;
    if (links && parts[2] === 'link') {
      if (state === 'ended') return say({ ready: true, state, kind: found.note.kind, at: found.note.at, held: p.holders.length > 0, claimed: p.claimed != null });
      return say({ ready: true, seatId: p.seatId, state: state === 'handed' ? 'handed' : p.own === null ? 'known' : 'own', verify: null, seatKeySealed: state === 'handed' ? p.handed.key : null, ownAt: p.own, exposed: false, held: p.holders.length > 0, holders: holdersOf(p), learnOnly: false, notes: notesOf(p) });
    }
    if (!links && ['link', 'take', 'holder-link'].includes(parts[2])) return parts[2] === 'link' ? say({ ready: false }) : say({ error: 'before' }, 409);
    if (parts[2] === 'take' || parts[2] === 'rotate') {
      if (p.live === body.tokenSha256 && p.notes.some((n) => n.ended?.includes(h))) return say({ taken: true });
      if (state === 'ended') return say({ error: 'ended', code: 'link-ended', kind: found.note.kind, at: found.note.at }, 404);
      replace(p, body, 'person', h);
      return say({ taken: true });
    }
    if (state === 'handed') return say({ error: 'waits', code: 'handed' }, 409);
    if (state === 'ended') return say({ error: 'ended', code: 'link-ended', kind: found.note.kind, at: found.note.at }, 404);
    if (parts[2] === 'holder-link') { const holder = p.holders.find((one) => one.roleId === body.roleId); if (holder !== undefined) holder.linkSealed = body.linkSealed; for (const c of body.copies ?? []) { const other = p.holders.find((one) => one.roleId === c.roleId); if (other !== undefined) other.linkSealed ??= c.linkSealed; } return say({ kept: holder !== undefined }); }
    if (parts[2] === 'bind') {
      if (!p.holders.some((one) => one.roleId === body.roleId)) {
        p.holders.push({ roleId: body.roleId, sealed: body.seatKeySealed, linkSealed: body.linkSealed ?? null, nameSealed: body.nameSealed ?? null, wrapPublicKey: text(anna.wrapPublicKey) });
        p.notes.unshift({ kind: 'connect', at: iso(), byRoleId: body.roleId, bySealed: body.nameSealed ?? null, signed: false });
      }
      return say({ bound: true });
    }
    if (parts[2] === 'renewal') return say({ due: !links });
    const got = await kitFetch(`${url.origin}/seat/${p.base}${parts.length > 2 ? `/${parts.slice(2).join('/')}` : ''}${url.search}`, init);
    return parts.length === 2 && got.ok ? say({ ...await got.json(), seatKeySealed: p.key }) : got;
  };
  /* The line breaks: `before`: the service never got it; `after`: it did, and the answer is lost. */
  const cut = lose?.(method, url.pathname) ?? null;
  if (cut === 'before') throw new TypeError('offline');
  const answer = await run();
  if (cut === 'after') throw new TypeError('offline');
  return answer;
};

/** A place, and the link that leads to it. */
async function place(name, holders = []) {
  const one = await newSeat(name, 'Ola Example');
  const key = bytes(), seatKey = bytes();
  /* The kit keeps the key of the place for itself: here a new pair, so that this check knows it. */
  one.seatKeySealed = text(await T.seal(key, T.seatAad(one.seatId), seatKey));
  one.ownNameSealed = null;
  const p = { base: name, seatId: one.seatId, seatKey, live: await hash(name), key: one.seatKeySealed, own: null, handed: null, notes: [], holders: await Promise.all(holders.map(async (h) => ({ roleId: h.roleId, wrapPublicKey: text(h.wrapPublicKey), leads: h.leads, nameSealed: h.name === undefined ? null : await T.sealNamed(seatKey, one.seatId, { roleId: h.roleId, name: h.name }), sealed: text(await T.wrapKey(h.wrapPublicKey, T.seatAad(one.seatId), seatKey)), linkSealed: null }))) };
  places.set(name, p);
  return { ...p, p, token: name, key: text(key), address: `#/parish/class?miejsce=${name}.${text(key)}` };
}
const opens = async (M, token) => { const seat = await M.seatHere(token).catch(() => null); return seat !== null; };
const answersOf = async (M, token, lib = BASE) => { const seat = await M.seatHere(token); if (seat?.holder?.kind !== 'seat') return -1; return (await M.basesAt(seat.holder)).by.get(lib)?.answers.size ?? 0; };
const card = (id) => ({ key: `${id}:x:t:`, itemId: id, prompt: 'x', target: 't', ref: '' });
async function learnAt(M, token, ids, lib = BASE, offline = false) {
  const holder = await M.holderOfKeptSeat(token), learner = new M.learn.Learner(lib, holder, { areaId: PUBLIC, intake: null });
  await learner.load();
  service.off = offline;
  for (const id of ids) learner.record(card(id), 1);
  await learner.flush().catch(() => undefined);
  service.off = false;
  await pause();
}
const tokens = (M) => M.keep.allSeats().map((t) => t);

/* == The account: its root and its person, as the service has them ========================================================================= */
const account = service.accounts.get('anna'), ROOT = 'root-anna', master = new Uint8Array(32).fill(101);
const rootKey = await T.deriveRoleReadKey(master, ROOT), personKey = bytes(), sign = await T.newRolePair();
const sealedRole = (id, kind, key, more) => T.seal(key, T.aad('kernel', 'role', id, T.Field.RoleWrapPrivate, 1), more).then((s) => ({ id, kind, isPersonal: kind === 'account', createdAt: '', displayNameSealed: null, wrapPublicKey: text(anna.wrapPublicKey), signPublicKey: text(sign.signPublicKey), nameSealed: null, wrapPrivateSealed: text(s), signPrivateSealed: null, keyLayout: 0 }));
const graph = {
  personRoleId: ROOT,
  roles: [
    { ...await sealedRole(ROOT, 'account', rootKey, await anna.wrapPrivate()), signPrivateSealed: text(await T.seal(rootKey, T.aad('kernel', 'role', ROOT, T.Field.RoleSignPrivate, 1), sign.signPrivateKey)) },
    await sealedRole(anna.roleId, 'person', personKey, await anna.wrapPrivate())
  ],
  edges: [{ fromRoleId: ROOT, toRoleId: anna.roleId, edgeKind: 'holds' }],
  grants: [{ holderRoleId: ROOT, roleId: anna.roleId, keyKind: 'role', sealedBlob: null, sealedHeld: text(await T.seal(rootKey, T.aad('kernel', 'role_grant', anna.roleId, T.Field.RoleGrantHeld, 1), personKey)) }]
};
const who = { accountId: account.accountId, loginId: 'anna', masterKeySealed: account.masterKeySealed };
const kitAnswer = globalThis.fetch;
globalThis.fetch = (input, init = {}) => (new URL(String(input)).pathname === '/session' ? Promise.resolve(service.as === null ? say({}, 401) : say(who)) : kitAnswer(input, init));
/** Anna signs in on a device. */
const annaOn = async (device) => { at(device); const got = await signedIn(device); await got.M.signInWithKey('anna', { key: account.key, way: 'first' }); window.localStorage = globalThis.localStorage = here; got.M.knowWho(who); return got.M; };
const nobodyOn = async (device) => { at(device); return (await visiting(device)).M; };

/* Two earlier worlds: one that the account may open, one that it may not. */
const BASE = 'base-open', SHUT = 'base-shut', shutArea = kit.newArea({ read: [], write: [] });
for (const [id, area] of [[BASE, PUBLIC], [SHUT, shutArea]]) service.libraries.set(id, { id, area, kind: 'knowledge', nameSealed: text(bytes(60)), epoch: 1, entries: new Map(), files: new Map(), staged: new Map() });

try {
  /* == 1. A link of one's own ============================================================================================================== */
  {
    const one = await place('one');
    let M = await nobodyOn('phone-1');
    M.keep.keepFromAddress(one.address);
    check('1 the link opens the place', await opens(M, 'one'), true);
    await learnAt(M, 'one', ['a', 'b', 'c']);
    check('1 learned with it: 3', await answersOf(M, 'one'), 3);
    await learnAt(M, 'one', ['d'], BASE, true);
    check('1 … and one more without a connection: it waits here', service.batches.filter((b) => b.holderSeatId === 'seat-one').length, 1);
    const link = await M.own.takeLink('one', one.seatId, one.seatKey);
    check('1 another link, and this device has it', [link.token !== 'one', tokens(M)], [true, [link.token]]);
    check('1 … all 4 answers with it, also the one that still waited here', await answersOf(M, link.token), 4);
    M = await nobodyOn('phone-1');
    await M.learn.flushOutbox(await M.holderOfKeptSeat(link.token));
    const other = await nobodyOn('tablet-1');
    other.keep.keepFromAddress(`#/parish/class?miejsce=${link.token}.${link.key}`);
    check('1 … on another device too, once it was sent', await answersOf(other, link.token), 4);
    M = await nobodyOn('phone-1');
    const back = M.keep.keepFromAddress(one.address);
    check('1 the old message once more, on this device: the new link opens', [back, M.keep.freshSeat().token === link.token, await opens(M, link.token)], ['#/parish/class', true, true]);
    check('1 the address of the new link is on the same page', M.keep.linkTo(link.token), `#/parish/class?miejsce=${link.token}.${link.key}`);
  }

  /* == 2. The connection breaks ============================================================================================================ */
  for (const cut of ['before', 'after']) {
    const name = `cut-${cut}`, one = await place(name);
    let M = await nobodyOn(`phone-${name}`);
    M.keep.keepFromAddress(one.address);
    await learnAt(M, name, ['a', 'b']);
    lose = (method, path) => (method === 'POST' && path.endsWith('/take') ? cut : null);
    check(`2 ${cut}: it says that it did not work`, await M.own.takeLink(name, one.seatId, one.seatKey).then(() => 'done', () => 'failed'), 'failed');
    lose = null;
    check(`2 ${cut}: the old link lies here still`, tokens(M).includes(name), true);
    /* The tab is closed; the page is opened again. */
    M = await nobodyOn(`phone-${name}`);
    const state = await M.own.linkState(name);
    if (cut === 'before') {
      check('2 before: the old one opens, 2 answers', [state.state, await answersOf(M, name)], ['known', 2]);
      const waits = M.keep.nextOf(name).token, link = await M.own.takeLink(name, one.seatId, one.seatKey);
      check('2 before: the second try takes the same new link', [link.token === waits, await answersOf(M, link.token)], [true, 2]);
    } else {
      check('2 after: the old one has ended', state.state, 'ended');
      check('2 after: … and the page goes on with the new one by itself', await M.own.followNext(name), true);
      check('2 after: one link, 2 answers', [tokens(M).length, tokens(M)[0] !== name, await answersOf(M, tokens(M)[0])], [1, true, 2]);
    }
  }

  /* == 3. Tabs and devices ================================================================================================================= */
  {
    const one = await place('three');
    const A = await nobodyOn('laptop-3'), B = await nobodyOn('laptop-3');
    A.keep.keepFromAddress(one.address);
    await learnAt(A, 'three', ['a']);
    const [first, second] = [await A.own.takeLink('three', one.seatId, one.seatKey), await B.own.takeLink('three', one.seatId, one.seatKey)];
    check('3 two tabs: one new link, both have it', [first.token === second.token, tokens(B).length], [true, 1]);

    const C = await nobodyOn('second-3');
    C.keep.keepFromAddress(one.address);
    const said = await C.own.linkState('three');
    check('3 a second device with the old link: closed, and told who and when', [said.state, said.kind, typeof said.at], ['ended', 'person', 'string']);
    check('3 … it does not go on by itself, and cannot take the place back', [await C.own.followNext('three'), await C.own.takeLink('three', one.seatId, one.seatKey).then(() => 'took', (e) => e.detail?.code)], [false, 'link-ended']);
    check('3 … and the place still has its answer', await answersOf(await nobodyOn('laptop-3'), first.token), 1);

    const two = await place('private');
    const P = await nobodyOn('private-3');
    P.keep.keepFromAddress(two.address);
    const seatId = two.seatId;
    here.off = true;
    const before = two.p.live;
    check('3 a browser that keeps nothing: nothing is changed', [await P.own.takeLink('private', seatId, two.seatKey).then(() => 'took', (e) => e.constructor.name), two.p.live === before], ['KeepsNothing', true]);
    here.off = false;

    links = false;
    const old = await place('older'), O = await nobodyOn('older-3');
    O.keep.keepFromAddress(old.address);
    await learnAt(O, 'older', ['a', 'b']);
    check('3 a service from before: it says nothing, and the place opens', [(await O.own.linkState('older')).ready, await answersOf(O, 'older')], [false, 2]);
    const renewed = await O.renew.renewWhenDue('older', old.seatId, old.seatKey);
    check('3 … a link that is due is renewed as before, with its answers', [renewed !== null, await answersOf(O, renewed)], [true, 2]);
    links = true;
    const N = await nobodyOn('newer-3'), now = await place('never');
    N.keep.keepFromAddress(now.address);
    check('3 since 0171 no link ends by itself', [await N.renew.renewWhenDue('never', now.seatId, now.seatKey), tokens(N)], [null, ['never']]);
    /* 14 places on one device: none is pushed out. */
    for (let i = 0; i < 14; i += 1) N.keep.remember(`many-${i}`, bytes(), 'parish/class');
    check('3 fifteen places on one device: all of them stay', [tokens(N).length, tokens(N).includes('never'), N.keep.seatsFor('parish/class').length], [15, true, 12]);
  }

  /* == 4. Whoever leads makes a new one ==================================================================================================== */
  {
    const one = await place('four');
    const L = await annaOn('office-4');
    const P = await nobodyOn('phone-4');
    P.keep.keepFromAddress(one.address);
    await learnAt(P, 'four', ['a', 'b', 'c', 'd', 'e']);
    at('office-4'); service.as = 'anna';
    signedActs.length = 0;
    const handed = await L.hand.handLink({ seatId: one.seatId }, one.seatKey);
    check('4 made, and signed', signedActs, ['link-new']);
    check('4 whoever leads keeps nothing of it', [...here.had.values()].some((v) => v.includes(handed.token) || v.includes(handed.key)), false);
    const address = `#/parish/class?miejsce=${handed.token}.${handed.key}`;
    let N = await nobodyOn('new-phone-4');
    N.keep.keepFromAddress(address);
    for (let i = 0; i < 3; i += 1) await N.own.linkState(handed.token);
    const waits = await N.own.linkState(handed.token);
    check('4 looked at four times: it waits', waits.state, 'handed');
    check('4 … it opens nothing by itself', await opens(N, handed.token), false);
    const seatKey = await N.own.openHanded(handed.token, waits);
    check('4 its key opens the place', Buffer.from(seatKey).equals(Buffer.from(one.seatKey)), true);
    check('4 … a link cut off while copying does not', await (async () => { const X = await nobodyOn('cut-4'); X.keep.remember(handed.token, bytes(), 'parish/class'); return X.own.openHanded(handed.token, waits); })(), null);
    N = await nobodyOn('new-phone-4');
    const mine = await N.own.takeLink(handed.token, one.seatId, seatKey, { handed: true });
    check('4 taken over: a link nobody else has, all 5 answers', [mine.token !== handed.token, await answersOf(N, mine.token)], [true, 5]);
    const S = await nobodyOn('stranger-4');
    S.keep.keepFromAddress(address);
    const late = await S.own.linkState(handed.token);
    check('4 whoever comes second: a closed door, opened first by somebody', [late.state, late.kind, late.seatId], ['ended', 'first', undefined]);
    check('4 whoever had the link of before is told who made a new one', [(await P.own.linkState('four')).kind], ['leader']);
    check('4 a place with an account: whoever leads does not make one', [L.hand.mayHandLink({ personHolds: true }), L.hand.mayHandLink({ personHolds: false }), L.hand.mayHandLink({})], [false, true, true]);
  }

  /* == 5. With an account ================================================================================================================== */
  const held = await place('five', [anna]);
  {
    let M = await annaOn('home-5');
    M.keep.keepFromAddress(held.address);
    await learnAt(M, 'five', ['a', 'b', 'c']);
    await M.mine.placesOfAccount(who);
    check('5 the account keeps the link this device has', held.p.holders[0].linkSealed !== null, true);
    M = await annaOn('phone-5');
    await M.mine.placesOfAccount(who);
    check('5 another device, only signed in: the place opens on its page, 3 answers', [M.keep.seatsFor('parish/class'), await answersOf(M, 'five')], [['five'], 3]);
    signedActs.length = 0;
    const { url } = await M.mine.newLinkOfMine(await M.mine.holdingOf(held.seatId));
    const fresh = tokens(M)[0];
    check('5 the link was lost: the person makes a new one, signed; all 3 answers', [signedActs, tokens(M).length, url.includes(fresh), await answersOf(M, fresh)], [['link-own'], 1, true, 3]);
    M = await annaOn('home-5');
    await M.mine.placesOfAccount(who);
    check('5 the first device follows by itself, 3 answers', [M.keep.seatsFor('parish/class'), await answersOf(M, fresh)], [[fresh], 3]);
    /* Opened by its own view, without a page: the service names it, so the page of the class finds the place, and so does a new link. */
    const loose = await place('five-loose', [anna]);
    loose.p.under = 'parish/class';
    M = await annaOn('home-5b');
    M.keep.keepFromAddress(`#/seat/five-loose/${loose.key}`);
    check('5 a place opened without its page: the page does not know it yet', M.keep.seatsFor('parish/class').length, 0);
    await M.mine.placesOfAccount(who);
    check('5 … with the account it does, here and on another device', [M.keep.seatsFor('parish/class').includes('five-loose'), await (async () => { const X = await annaOn('home-5c'); await X.mine.placesOfAccount(who); return X.keep.seatsFor('parish/class').includes('five-loose'); })()], [true, true]);
    check('5 … and its new link leads to that page', (await (async () => { const X = await annaOn('home-5d'); return X.mine.newLinkOfMine(await X.mine.holdingOf(loose.seatId)); })()).url.startsWith('#/parish/class?miejsce='), true);
    places.delete('five-loose');
    M = await annaOn('home-5');
    await M.mine.placesOfAccount(who);

    check('5 whoever leads cannot', await M.hand.handLink({ seatId: held.seatId }, held.seatKey).then(() => 'made', (e) => e.detail?.code), 'link-theirs');
    M = await annaOn('phone-5');
    await M.mine.placesOfAccount(who);
    const own = await place('five-own');
    M.keep.keepFromAddress(own.address);
    service.as = null;
    await M.mine.placesOfWhoever();
    check('5 signed out: what came from the account goes, a link opened here stays', tokens(M), ['five-own']);
    /* The session has run out: the storage still has the place, and nobody else gets it. */
    M = await annaOn('phone-5');
    await M.mine.placesOfAccount(who);
    const G = await nobodyOn('phone-5');
    check('5 another person at the same computer, not signed in: does not find it', [tokens(G), G.keep.recall(fresh)], [['five-own'], null]);
  }

  /* == 6. What was learned comes along ====================================================================================================== */
  {
    const M = await annaOn('home-5');
    await M.mine.placesOfAccount(who);
    const token = tokens(M)[0];
    await learnAt(M, token, ['s1', 's2'], SHUT);
    const left = await M.placeAlong.placeLeft(token);
    check('6 asked first: 5 answers lie there', left.answers, 5);
    const mineOf = async (lib) => { const L = new M.learn.Learner(lib, anna, { areaId: HOME, intake: null, own: true }); await L.loadWhole(); return L.progress.answers.size; };
    check('6 before: the person has none', [await mineOf(BASE), await mineOf(SHUT)], [0, 0]);
    lose = (method, path) => (method === 'POST' && path === '/workspace/learn/batches' ? 'after' : null);
    check('6 the answer of the service is lost: later', await M.placeAlong.bringPlace(token, anna), 'later');
    lose = null;
    check('6 begun again: it came', await M.placeAlong.bringPlace(token, anna), 'came');
    check('6 after: 3 of 3 with the person, once; the place has its 3 still', [await mineOf(BASE), await answersOf(M, token)], [3, 3]);
    const count = service.batches.filter((b) => b.holderRoleId === anna.roleId && b.kind === 'answers').reduce((n) => n + 1, 0);
    await M.placeAlong.bringPlace(token, anna);
    check('6 a third time: nothing is sent, nothing counts twice', [service.batches.filter((b) => b.holderRoleId === anna.roleId && b.kind === 'answers').length, await mineOf(BASE)], [count, 3]);
    check('6 a world the account may not open: its 2 answers stay with the place, and nothing is refused', [await mineOf(SHUT), await answersOf(M, token, SHUT)], [0, 2]);
    check('6 all of it in the own area of the person', service.batches.filter((b) => b.holderRoleId === anna.roleId).every((b) => b.areaId === HOME), true);
  }

  /* == 7. The accounts that hold a place ===================================================================================================== */
  {
    const pair = await T.newRolePair(), leader = { roleId: '0a000000-0000-4000-8000-00000000000a', wrapPublicKey: pair.wrapPublicKey, name: 'Marek', leads: true };
    const one = await place('seven', [leader]);
    const read = async (M, note, what = 'by') => M.openNamed(one.seatKey, one.seatId, note[`${what}Sealed`], note[`${what}RoleId`]);
    let P = await nobodyOn('phone-7');
    P.keep.keepFromAddress(one.address);
    await learnAt(P, 'seven', ['a', 'b', 'c']);
    let M = await annaOn('home-7');
    M.keep.keepFromAddress(one.address);
    await M.bindSeat('seven', one.seatId, one.seatKey, { id: anna.roleId, kind: 'person', wrapPublicKey: text(anna.wrapPublicKey) }, 'Anna');
    await M.mine.placesOfAccount(who);
    P = await nobodyOn('phone-7');
    let said = await P.own.linkState('seven');
    check('7 whoever has the link sees both accounts by name, and which one leads', await Promise.all(said.holders.map(async (h) => [await P.openNamed(one.seatKey, one.seatId, h.nameSealed, h.roleId), h.leads])), [['Marek', true], ['Anna', false]]);
    check('7 connecting has written a note, with the name', [said.notes[0].kind, await read(P, said.notes[0])], ['connect', 'Anna']);
    check('7 a name that was sealed for another role is not believed', await P.openNamed(one.seatKey, one.seatId, said.holders[0].nameSealed, anna.roleId), null);

    /* A new link with the old one: Marek goes, Anna stays. */
    const link = await P.own.takeLink('seven', one.seatId, one.seatKey, { accounts: { away: [leader.roleId], stay: said.holders.filter((h) => h.roleId === anna.roleId) } });
    said = await P.own.linkState(link.token);
    check('7 a new link, and one account taken away: the other one is left', said.holders.map((h) => h.roleId), [anna.roleId]);
    check('7 … the note names whose account it was', [said.notes[1].kind, said.notes[0].kind, await read(P, said.notes[0], 'about')].sort(), ['Marek', 'away', 'person']);
    const copy = await P.openForHolder(one.seatId, await anna.wrapPrivate(), one.p.holders[0].linkSealed);
    check('7 … Anna has the new link at once', [copy.link.token, copy.link.key], [link.token, link.key]);
    M = await annaOn('home-7');
    await M.mine.placesOfAccount(who);
    check('7 … and every answer is there, for both: 3', [await answersOf(await nobodyOn('phone-7'), link.token), await (async () => { const X = await annaOn('home-7'); await X.mine.placesOfAccount(who); return answersOf(X, link.token); })()], [3, 3]);

    /* Letting go, as the last one. */
    M = await annaOn('second-7');
    await M.mine.placesOfAccount(who);
    check('7 another device of Anna has the place', tokens(M).includes(link.token), true);
    M = await annaOn('home-7');
    const mine = await M.mine.holdingOf(one.seatId);
    check('7 the last way in is not given up without its link', await M.mine.letGo(mine, null).then(() => 'left', (e) => e.detail?.code), 'last-way');
    const kept = await M.mine.linkOfMine(mine);
    check('7 the account knows the link in force and can show it', kept.link.token, link.token);
    signedActs.length = 0;
    await M.mine.letGo(mine, kept.link);
    check('7 with it: let go, signed; nobody holds the place', [signedActs, one.p.holders.length, one.p.notes[0].kind], [['link-letgo'], 0, 'letgo']);
    M = await annaOn('second-7');
    await M.mine.placesOfAccount(who);
    check('7 … and it leaves the other device of Anna', tokens(M).includes(link.token), false);
    P = await nobodyOn('phone-7');
    check('7 … the person opens it as before, with 3 answers', [await opens(P, link.token), await answersOf(P, link.token)], [true, 3]);

    /* Nobody has the link any more: first a new one, then letting go. */
    const two = await place('seven-b', [anna]);
    M = await annaOn('home-7b');
    const lone = await M.mine.holdingOf(two.seatId);
    check('7 an account that knows no link shows none', await M.mine.linkOfMine(lone), null);
    const made = await M.mine.newLinkOfMine(lone);
    check('7 … not before the new one is shown', await M.mine.letGo(await M.mine.holdingOf(two.seatId), null).then(() => 'left', (e) => e.detail?.code), 'last-way');
    await M.mine.letGo(await M.mine.holdingOf(two.seatId), made.link);
    const X = await nobodyOn('phone-7b');
    X.keep.keepFromAddress(made.url);
    check('7 … after that the new link opens the place, on a device that never saw it', await opens(X, made.link.token), true);
  }

  /* == 7b. Taken away by somebody else, and back ============================================================================================= */
  {
    const pair = await T.newRolePair(), other = { roleId: '0a000000-0000-4000-8000-00000000000c', wrapPublicKey: pair.wrapPublicKey, name: 'Somebody', leads: false };
    const one = await place('seven-c');
    let M = await annaOn('home-7c');
    M.keep.keepFromAddress(one.address);
    await learnAt(M, 'seven-c', ['a', 'b', 'c', 'd']);
    await M.bindSeat('seven-c', one.seatId, one.seatKey, { id: anna.roleId, kind: 'person', wrapPublicKey: text(anna.wrapPublicKey) }, 'Anna');
    await M.mine.placesOfAccount(who);
    check('7b before: Anna holds the place, 4 answers', [one.p.holders.map((h) => h.roleId), await answersOf(M, 'seven-c')], [[anna.roleId], 4]);
    M = await annaOn('second-7c');
    await M.mine.placesOfAccount(who);
    let P = await nobodyOn('phone-7c');
    P.keep.keepFromAddress(one.address);
    const theirs = await P.own.takeLink('seven-c', one.seatId, one.seatKey, { accounts: { away: [anna.roleId], stay: [] } });
    one.p.holders.push({ roleId: other.roleId, sealed: 'x', linkSealed: null, nameSealed: await T.sealNamed(one.seatKey, one.seatId, { roleId: other.roleId, name: other.name }), wrapPublicKey: text(other.wrapPublicKey) });
    check('7b somebody with the link, not signed in, took her away: the note names nobody', [one.p.notes.map((n) => n.kind).slice(0, 2).sort(), one.p.notes.find((n) => n.kind === 'away').byRoleId], [['away', 'person'], null]);
    M = await annaOn('second-7c');
    await M.mine.placesOfAccount(who);
    check('7b the page of the place can offer it, no other page', await Promise.all(['parish/class', 'parish/other'].map(async (path) => M.goneHere.goneAt(path).length)), [1, 0]);
    check('7b her device has the place no longer', tokens(M).includes('seven-c') || tokens(M).includes(theirs.token), false);
    M = await annaOn('home-7c');
    signedActs.length = 0;
    const back = await M.wayBack.comeBack(one.seatId), fresh = one.p.live;
    check('7b back: one signed step, both hold the place', [signedActs, one.p.holders.map((h) => h.roleId), back.others], [['link-back'], [other.roleId, anna.roleId], 1]);
    const now = tokens(M).filter((x) => back.url.includes(x));
    check('7b … the new link is in this device, and it is the one in force', [now.length, now.length === 1 && await hash(now[0]) === fresh], [1, true]);
    check('7b … all 4 answers', await answersOf(M, now[0]), 4);
    check('7b … it can be written with it: the key is the one it always was', (await learnAt(M, now[0], ['e']), await answersOf(M, now[0])), 5);
    const copy = await M.openForHolder(one.seatId, pair.wrapPrivateKey, one.p.holders[0].linkSealed);
    check('7b … the other account has the new link too', copy.link.token, now[0]);
    check('7b … whoever had the link in force has none', await opens(await nobodyOn('phone-7c'), theirs.token), false);
    check('7b … once more, from another device: it is back already, and no link is made', [(await (await annaOn('second-7c')).wayBack.comeBack(one.seatId)).url, one.p.live], [null, fresh]);
    P = await nobodyOn('phone-7c');
    const door = await P.own.linkState(theirs.token);
    check('7b … the closed door: an account came back, and whoever leads can help here', [door.state, door.kind, door.held, door.claimed], ['ended', 'back', true, true]);

    /* 7c. Two say that a place is theirs: whoever leads can help, although an account is connected (R36). */
    const claimed = await place('seven-d', [other]);
    P = await nobodyOn('phone-7d');
    P.keep.keepFromAddress(claimed.address);
    await learnAt(P, 'seven-d', ['a', 'b', 'c']);
    M = await annaOn('office-7d');
    check('7c a place nobody else claims: not by whoever leads', await M.hand.handLink({ seatId: claimed.seatId }, claimed.seatKey).then(() => 'made', (e) => e.detail?.code), 'link-theirs');
    claimed.p.claimed = iso();
    M = await annaOn('office-7d');
    const helps = await M.hand.handLink({ seatId: claimed.seatId }, claimed.seatKey);
    let N = await nobodyOn('new-7d');
    N.keep.keepFromAddress(`#/parish/class?miejsce=${helps.token}.${helps.key}`);
    const mine = await N.own.takeLink(helps.token, claimed.seatId, await N.own.openHanded(helps.token, await N.own.linkState(helps.token)), { handed: true });
    check('7c … where two claim it they do, and all 3 answers are there', await answersOf(N, mine.token), 3);
    check('7c the button: only where two claim it, and not for whoever is in it', [L4({ personHolds: true, claimHand: true }), L4({ personHolds: true, claimHand: false }), L4({ personHolds: true })], [true, false, false]);
    function L4(row) { return M.hand.mayHandLink(row); }

    /* A link that waits is not lost because an account comes back. */
    const waits = await place('seven-e');
    M = await annaOn('home-7e');
    M.keep.keepFromAddress(waits.address);
    await learnAt(M, 'seven-e', ['a', 'b']);
    await M.bindSeat('seven-e', waits.seatId, waits.seatKey, { id: anna.roleId, kind: 'person', wrapPublicKey: text(anna.wrapPublicKey) }, 'Anna');
    P = await nobodyOn('phone-7e');
    P.keep.keepFromAddress(waits.address);
    await P.own.takeLink('seven-e', waits.seatId, waits.seatKey, { accounts: { away: [anna.roleId], stay: [] } });
    M = await annaOn('office-7e');
    const given = await M.hand.handLink({ seatId: waits.seatId }, waits.seatKey);
    M = await annaOn('home-7e');
    const again = await M.wayBack.comeBack(waits.seatId), own = tokens(M).filter((x) => again.url.includes(x))[0];
    check('7c an account comes back while a link waits: it opens the place, 2 answers', await answersOf(M, own), 2);
    N = await nobodyOn('new-7e');
    N.keep.keepFromAddress(`#/parish/class?miejsce=${given.token}.${given.key}`);
    const still = await N.own.linkState(given.token);
    const taken = await N.own.takeLink(given.token, waits.seatId, await N.own.openHanded(given.token, still), { handed: true });
    check('7c … and the one that waited opens it still, 2 answers', [still.state, await answersOf(N, taken.token), await opens(await nobodyOn('other-7e'), own)], ['handed', 2, false]);
  }

  /* == 8. Cited sources ======================================================================================================================= */
  {
    const M = await nobodyOn('phone-8'), id = (n) => `0b000000-0000-4000-8000-0000000000${n}`;
    const shelf = new Map([[id('01'), { by: id('02') }], [id('02'), {}], [id('03'), {}]]), asked = [];
    const world = [{ id: id('90'), data: { text: `as [[${id('01')}|he]] says`, next: id('91') } }, { id: id('91'), data: {} }], got = [];
    const load = async (ids) => { asked.push([...ids]); return { now: 'x', entries: ids.filter((i) => shelf.has(i)).map((i) => ({ id: i, data: shelf.get(i) })) }; };
    const source = M.cited.citedSource(load, () => [...world, ...got]);
    const store = { all: () => got, sync: async () => { got.push(...(await source('x')).entries); } };
    await store.sync();
    check('8 asked for what the world names and does not hold itself', asked, [[id('01')]]);
    await M.cited.followCited(store);
    check('8 … then for what the cited entry names; nothing else of the shelf', [got.map((e) => e.id), asked], [[id('01'), id('02')], [[id('01')], [id('02')]]]);
    world.push({ id: id('92'), data: { of: id('03') } });
    await store.sync();
    check('8 … a citation added later is asked for the next time, and nothing twice', [got.length, asked.length], [3, 3]);
  }
} catch (e) { score.failed += 1; console.error('FAIL the check stopped:', e); }
await tidy();
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed > 0 ? 1 : 0);
