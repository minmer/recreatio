/**
 * GETTING BACK INTO AN ACCOUNT, WITH THE REAL SERVICE (0174). The code of the app runs here as several browsers, each with its own cookies and its own
 * storage; what an attacker would do is sent to the service directly. Everybody in it is invented. Not part of `app:check`: it needs the service, running
 * against LocalDB, and looks into that database to move the time and to play the operator.
 *
 *   RECOVERY_API=http://localhost:50982 RECOVERY_SQL=<instance> RECOVERY_DB=<database> node scripts/recovery-service-check.mjs
 */
import './i18n-node.mjs';

import { execFileSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const API = process.env.RECOVERY_API ?? 'http://localhost:50982';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(API)) throw new Error('only a service on this computer');
const SQL = process.env.RECOVERY_SQL, DB = process.env.RECOVERY_DB;
if (!/^[\w-]+$/.test(SQL ?? '') || !/^[\w-]+$/.test(DB ?? '')) throw new Error('RECOVERY_SQL and RECOVERY_DB name a LocalDB instance and a database');

let passed = 0, failed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`);
  if (ok) passed += 1; else failed += 1;
};
const sql = (text) => execFileSync('sqlcmd', ['-S', `(localdb)\\${SQL}`, '-d', DB, '-b', '-I', '-h', '-1', '-W', '-s', '|', '-Q', `SET NOCOUNT ON; ${text}`], { encoding: 'utf8' }).trim();
const sqlRefuses = (text) => { try { sql(text); return false; } catch { return true; } };

/* -- Browsers --------------------------------------------------------------------------------------------------------------- */

const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const workspace = await mkdtemp(join(tmpdir(), 'recovery-'));
const entry = join(workspace, 'entry.ts'), out = join(workspace, 'entry.mjs');
await writeFile(entry, `export * as S from '${app}core/session';\nexport * as C from '${app}core/crypto';\nexport * as F from '${app}recovery/flow';\nexport * as H from '${app}recovery/shamir';\nexport * as R from '${app}recovery/record';\n`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, define: { 'import.meta.env': JSON.stringify({ DEV: true, VITE_APP_API: API, VITE_APP_API_ORIGIN: API }) },
  loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error', nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))]
});
globalThis.crypto ??= webcrypto;
/* Tabs of one browser share keys; these here are different computers. */
globalThis.BroadcastChannel = class { postMessage() {} addEventListener() {} removeEventListener() {} close() {} };
const realFetch = globalThis.fetch;
let count = 0;

class Browser {
  constructor(name) { this.name = name; this.cookie = null; this.kept = new Map(); this.who = null; }
  static async open(name) {
    const one = new Browser(name);
    Object.assign(one, await one.run(() => import(`${pathToFileURL(out).href}?browser=${count += 1}`)));
    return one;
  }
  /** One browser at a time: its storage and its cookies are the ones of the page while it runs. */
  async run(what) {
    const kept = this.kept;
    globalThis.localStorage = globalThis.sessionStorage = {
      getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); }, key: (i) => [...kept.keys()][i] ?? null, get length() { return kept.size; }
    };
    globalThis.fetch = (at, init = {}) => this.fetch(at, init);
    return what();
  }
  async fetch(at, init = {}) {
    const headers = new Headers(init.headers ?? {});
    if (this.cookie !== null) headers.set('Cookie', this.cookie);
    const answer = await realFetch(at, { ...init, headers, credentials: undefined });
    for (const line of answer.headers.getSetCookie()) if (line.startsWith('session=')) this.cookie = /^session=(;|$)/.test(line) ? null : line.split(';')[0];
    return answer;
  }
  /** Straight to the service, with the session of this browser and nothing of the app in between. */
  async raw(path, body, cookie = this.cookie) {
    const answer = await realFetch(API + path, {
      method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(cookie === null ? {} : { Cookie: cookie }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return { status: answer.status, json: await answer.json().catch(() => null) };
  }
}

const junk = 'A'.repeat(160), stamp = Date.now().toString(36), PW = 'quiet-meadow-1', NEW = 'quiet-meadow-2', NEWEST = 'a-new-lantern-3';
const fails = (run) => run.then(() => 'went through', () => 'refused');
const later = (id, days) => sql(`UPDATE app.recovery_request SET asked_at = DATEADD(day, -${days}, asked_at), effective_at = DATEADD(day, -${days}, effective_at) WHERE id = '${id}';`);

async function account(name) {
  const b = await Browser.open(name);
  b.login = `zz-rec-${stamp}-${name}`;
  b.who = await b.run(() => b.S.register(b.login, PW));
  return b;
}
const signIn = async (name, login, password) => { const b = await Browser.open(name); b.who = await b.run(() => b.S.signIn(login, password)); return b; };
/** The password once more, as somebody types it: afterwards the account has keys of its own. */
const change = async (b, from, to) => { b.who = await b.run(() => b.S.changePassword(b.who, from, to)); };
const mine = (b) => b.run(() => b.S.passwordProof(b.who, NEW));
const state = (b) => b.run(() => b.F.loadRecovery());
const device = async (name) => { const b = await Browser.open(name); b.device = await b.run(() => b.F.makeDevice()); return b; };
const said = (b) => b.run(() => b.F.deviceState(b.device));
const helps = async (b, person) => (await state(b)).helping.find((h) => h.personId === person.who.accountId);

try {
  /* -- 1. The arithmetic ------------------------------------------------------------------------------------------------ */
  const lone = await Browser.open('arithmetic'), { split, combine } = lone.H;
  const secret = crypto.getRandomValues(new Uint8Array(32)), five = split(secret, [1, 2, 3, 77, 255]);
  let every = true;
  for (const a of five) for (const b of five) if (a !== b && !lone.C.sameBytes(combine([a, b]), secret)) every = false;
  check('any two of five parts give the key back', every);
  check('one part alone, twice: refused', (() => { try { combine([five[0], five[0]]); return 'went through'; } catch { return 'refused'; } })(), 'refused');
  check('only one place is refused', (() => { try { split(secret, [1]); return 'went through'; } catch { return 'refused'; } })(), 'refused');
  check('a wrong part gives a wrong key without a sign', lone.C.sameBytes(combine([five[0], { place: 2, bytes: new Uint8Array(32) }]), secret), false);

  /* -- 2. A new password ------------------------------------------------------------------------------------------------ */
  const ada = await account('ada');
  const phone = await signIn('ada-phone', ada.login, PW);
  const firstCookie = ada.cookie;
  check('a wrong old password changes nothing', await fails(ada.run(() => ada.S.changePassword(ada.who, 'not-the-password', NEW))), 'refused');
  check('… also asked directly', (await ada.raw('/auth/password', { oldPasswordKeyBase64Url: 'A'.repeat(43), ownSaltBase64Url: 'A'.repeat(22), signInKeyBase64Url: 'A'.repeat(43), ownMasterSealedBase64Url: 'A'.repeat(107) })).status, 403);
  const roots = sql(`SELECT person_role_id FROM app.account WHERE login_id = '${ada.login}';`);
  await change(ada, PW, NEW);
  check('the account has keys of its own, and the first way is gone', sql(`SELECT CASE WHEN own_login_verifier IS NOT NULL AND login_verifier IS NULL AND master_key_sealed IS NULL THEN 1 ELSE 0 END FROM app.account WHERE login_id = '${ada.login}';`), '1');
  check('the other device is signed out', (await phone.raw('/session')).status, 401);
  check('so is the session from before', (await ada.raw('/session', undefined, firstCookie)).status, 401);
  check('this device stays signed in', (await ada.raw('/session')).status, 200);
  check('the old password opens nothing', await fails(signIn('old', ada.login, PW)), 'refused');
  const again = await signIn('ada-laptop', ada.login, NEW);
  const masterOf = (b) => b.run(async () => b.C.toBase64Url(await b.S.masterKeyFor(b.who)));
  const master = await masterOf(again);
  check('the new one does, and the master key is the same', master === await masterOf(ada) && master.length === 43);
  check('the account is the same one', sql(`SELECT person_role_id FROM app.account WHERE login_id = '${ada.login}';`), roots);

  /* -- 3. Choosing helpers ------------------------------------------------------------------------------------------------ */
  const [bo, cy, di] = [await account('bo'), await account('cy'), await account('di')];
  const stranger = await account('stranger'), leader = await account('leader');
  const links = {};
  for (const [name, b] of Object.entries({ bo, cy, di })) links[name] = await ada.run(() => ada.F.invite(ada.who, name, 'Ada Lantern'));
  check('whoever still signs in the first way cannot help', await fails(bo.run(() => bo.F.acceptInvite(bo.who, links.bo.secret))), 'refused');
  const early1 = await bo.raw('/recovery/set', { id: bo.who.accountId, waitDays: 7, boxSealed: 'A'.repeat(107), helpers: [links.bo, links.cy, links.di].map((one, i) => ({ id: one.id, place: i + 1, shareSealed: junk, cardSealed: junk })), ...await bo.run(() => bo.S.passwordProof(bo.who, PW)) });
  check('whoever still signs in the first way cannot choose helpers', [early1.status, /Najpierw zmie/.test(JSON.stringify(early1.json)) ? 'password first' : early1.json], [409, 'password first']);
  for (const b of [bo, cy, di, stranger, leader]) await change(b, PW, NEW);
  check('the invitation says who asks', (await bo.run(() => bo.F.showInvite(links.bo.secret))).from, 'Ada Lantern');
  check('nobody helps themselves', await fails(ada.run(() => ada.F.acceptInvite(ada.who, links.bo.secret))), 'refused');
  const open = async () => ada.run(async () => ada.F.openHelpers(ada.who, (await ada.F.loadRecovery()).helpers));
  await bo.run(() => bo.F.acceptInvite(bo.who, links.bo.secret));
  await cy.run(() => cy.F.acceptInvite(cy.who, links.cy.secret));
  check('the same account cannot take a second invitation', await fails(bo.run(() => bo.F.acceptInvite(bo.who, links.di.secret))), 'refused');
  check('two helpers are not enough', await fails(ada.run(async () => ada.F.chooseHelpers(ada.who, (await open()).filter((h) => h.genuine), 7, 'Ada', NEW))), 'refused');
  await di.run(() => di.F.acceptInvite(di.who, links.di.secret));

  /* The service puts a key of its own in the place of a helper's. */
  const real = sql(`SELECT CONVERT(varchar(600), public_key, 2) FROM app.recovery_helper WHERE id = '${links.di.id}';`), other = sql(`SELECT CONVERT(varchar(600), public_key, 2) FROM app.recovery_helper WHERE id = '${links.cy.id}';`);
  sql(`UPDATE app.recovery_helper SET public_key = 0x${other} WHERE id = '${links.di.id}';`);
  check('a helper whose key was exchanged by the service is noticed', (await open()).filter((h) => h.genuine).map((h) => h.name).sort(), ['bo', 'cy']);
  sql(`UPDATE app.recovery_helper SET public_key = 0x${real} WHERE id = '${links.di.id}';`);

  check('without the password nobody chooses helpers', await fails(ada.run(async () => ada.F.chooseHelpers(ada.who, await open(), 7, 'Ada', 'wrong-password'))), 'refused');
  const trap = { id: ada.who.accountId, waitDays: 7, boxSealed: 'A'.repeat(107), helpers: [] };
  check('a waiting time of none is refused', (await ada.raw('/recovery/set', { ...trap, waitDays: 0 })).status, 400);
  check('a waiting time under a week is refused', await fails(ada.run(async () => ada.F.chooseHelpers(ada.who, await open(), 6, 'Ada', NEW))), 'refused');
  await ada.run(async () => ada.F.chooseHelpers(ada.who, await open(), 7, 'Ada Lantern', NEW));
  const chosen = await state(ada);
  check('three helpers stand, and the wait is seven days', [chosen.helpers.filter((h) => h.active).length, chosen.set.waitDays], [3, 7]);
  check('a helper reads whom they help and who helps too', await bo.run(async () => { const c = await bo.F.openCard(bo.who, await helps(bo, ada)); return [c.person, Object.values(c.helpers).sort()]; }), ['Ada Lantern', ['bo', 'cy', 'di']]);

  /* The service writes the name of somebody else above this part: it knows the public key of the helper, so it can seal such a card. */
  const row = await helps(bo, ada), card = sql(`SELECT CONVERT(varchar(8000), card_sealed, 2) FROM app.recovery_helper WHERE id = '${row.helperId}';`);
  const forged = await bo.run(async () => bo.C.wrapKeyP256(bo.C.fromBase64Url((await state(ada)).helpers.find((h) => h.id === row.helperId).publicKey), bo.C.aad('recovery', 'card', `${row.setId}/${row.helperId}`, bo.C.Field.RecoveryCard, 1), new TextEncoder().encode(JSON.stringify({ person: 'Mallory', helpers: {}, mac: 'A'.repeat(43) }))));
  sql(`UPDATE app.recovery_helper SET card_sealed = 0x${Buffer.from(forged).toString('hex')} WHERE id = '${row.helperId}';`);
  const lied = await helps(bo, ada);
  check('a part under the name of somebody else: the helper still reads the true name, and it counts as false', await bo.run(async () => { const c = await bo.F.openCard(bo.who, lied); return [c.person, c.genuine]; }), ['Ada Lantern', false]);
  const lure = await device('lure');
  check('… and the browser of the helper gives no part', await fails(bo.run(() => bo.F.askFor(bo.who, lied, lure.device.number, NEW))), 'refused');
  sql(`UPDATE app.recovery_helper SET card_sealed = 0x${card} WHERE id = '${row.helperId}';`);

  /* -- 4. Who cannot begin ------------------------------------------------------------------------------------------------- */
  const newPhone = await device('new-phone'), number = newPhone.device.number;
  check('sixteen digits', /^\d{16}$/.test(number));
  check('a new device alone: nothing happens', (await said(newPhone)).state, 'new');
  const boHelps = await helps(bo, ada);
  check('a stranger cannot begin', (await stranger.raw('/recovery/request', { helperId: boHelps.helperId, number, forDevice: junk })).status, 403);
  check('a stranger does not even see the key of the device', (await stranger.raw(`/recovery/device/${number}`)).status, 404);
  check('without a session: refused', (await stranger.raw('/recovery/request', { helperId: boHelps.helperId, number, forDevice: junk }, null)).status, 401);
  check('a wrong number leads nowhere', await fails(bo.run(async () => bo.F.askFor(bo.who, boHelps, '0000000000000000', NEW))), 'refused');

  /* The service puts a device of its own behind the digits. */
  const trick = await device('trick'), keyOf = (n) => sql(`SELECT CONVERT(varchar(600), public_key, 2) FROM app.recovery_device WHERE number = '${n}';`), good = keyOf(number);
  sql(`UPDATE app.recovery_device SET public_key = 0x${keyOf(trick.device.number)} WHERE number = '${number}';`);
  check('a device exchanged by the service is noticed by the helper', await fails(bo.run(() => bo.F.askFor(bo.who, boHelps, number, NEW))), 'refused');
  sql(`UPDATE app.recovery_device SET public_key = 0x${good} WHERE number = '${number}';`);

  /* -- 5. One helper, and an objection -------------------------------------------------------------------------------------- */
  await bo.run(() => bo.F.askFor(bo.who, boHelps, number, NEW));
  const first = (await state(ada)).request;
  check('the person sees it at once: who and until when', [first.byHelperId === boHelps.helperId, Math.round((Date.parse(first.effectiveAt) - Date.parse(first.askedAt)) / 864e5)], [true, 7]);
  check('… on every device', (await again.raw('/recovery/open')).json.request.id, first.id);
  check('… and the other helpers see it too', (await helps(cy, ada)).request.id, first.id);
  check('a second request beside it is refused', await fails(cy.run(async () => cy.F.askFor(cy.who, await helps(cy, ada), trick.device.number, NEW))), 'refused');
  check('the same helper twice counts once', [(await bo.raw(`/recovery/request/${first.id}/agree`, { number, forDevice: junk, ...await mine(bo) })).status, (await said(newPhone)).agreed], [409, 1]);
  check('a helper without their password cannot agree', (await cy.raw(`/recovery/request/${first.id}/agree`, { number, forDevice: junk })).status, 403);
  later(first.id, 6);
  const alone = await said(newPhone);
  check('one helper alone: never ready, and nothing is handed out', [alone.state, alone.agreed, 'boxSealed' in alone, 'parts' in alone], ['asked', 1, false, false]);
  const nothing = { number, secret: newPhone.device.secret, requestId: first.id, ownSaltBase64Url: 'A'.repeat(22), signInKeyBase64Url: 'A'.repeat(43), ownMasterSealedBase64Url: 'A'.repeat(107), signature: 'A'.repeat(683) };
  check('… and finishing is refused', (await newPhone.raw('/recovery/device/finish', nothing)).status, 409);
  check('a stranger cannot agree', (await stranger.raw(`/recovery/request/${first.id}/agree`, { number, forDevice: junk })).status, 403);
  check('a leader cannot agree', (await leader.raw(`/recovery/request/${first.id}/agree`, { number, forDevice: junk })).status, 403);
  check('a stranger cannot object', (await stranger.raw(`/recovery/request/${first.id}/object`, {})).status, 409);
  check('a helper cannot object in the name of the person', (await cy.raw(`/recovery/request/${first.id}/object`, {})).status, 409);
  await cy.run(async () => cy.F.agreeTo(cy.who, await helps(cy, ada), number, NEW));
  later(first.id, 2);
  check('with two and after the wait it would be ready', (await said(newPhone)).state, 'ready');
  const held = await said(newPhone);
  check('an objection after the wait says that the key was already given out', (await again.run(() => again.F.objectTo(first.id))).late);
  check('the person objects on another device: over', (await said(newPhone)).state, 'objected');
  check('… also for a device that already had everything', await fails(newPhone.run(() => newPhone.F.finishRecovery(newPhone.device, held, NEWEST))), 'refused');
  check('… the sealed parts are gone', sql(`SELECT COUNT(*) FROM app.recovery_consent WHERE request_id = '${first.id}' AND for_device IS NOT NULL;`), '0');
  check('… nobody can agree any more', (await di.raw(`/recovery/request/${first.id}/agree`, { number, forDevice: junk, ...await mine(di) })).status, 409);
  check('… and the device cannot be used again', await fails(di.run(async () => di.F.askFor(di.who, await helps(di, ada), number, NEW))), 'refused');
  check('the password of before still works', (await signIn('still', ada.login, NEW)).who.loginId, ada.login);

  /* -- 6. Too early, wrong parts, the operator, and then the end ------------------------------------------------------------------ */
  const second = await device('second-phone'), digits = second.device.number;
  await cy.run(async () => cy.F.askFor(cy.who, await helps(cy, ada), digits, NEW));
  const ask = (await state(ada)).request;
  check('digits of another device: refused', (await bo.raw(`/recovery/request/${ask.id}/agree`, { number: trick.device.number, forDevice: junk, ...await mine(bo) })).status, 409);
  /* A part that is not one: sealed for the right device, but nonsense inside. */
  await di.run(async () => {
    const row = await helps(di, ada);
    const sealed = await di.C.wrapKeyP256(di.C.fromBase64Url(second.device.publicKey), di.C.aad('recovery', 'device', `${digits}/${row.helperId}`, di.C.Field.RecoveryPart, 1), new Uint8Array(33).fill(3));
    await di.raw(`/recovery/request/${ask.id}/agree`, { number: digits, forDevice: di.C.toBase64Url(sealed), ...await di.S.passwordProof(di.who, NEW) });
  });
  const early = await said(second);
  check('two agreed, but too early: nothing is handed out', [early.state, early.agreed, 'boxSealed' in early], ['waiting', 2, false]);
  check('… and finishing is refused', (await second.raw('/recovery/device/finish', { ...nothing, number: digits, secret: second.device.secret, requestId: ask.id })).status, 409);
  check('the database refuses a shorter wait, whoever asks', sqlRefuses(`UPDATE app.recovery_request SET effective_at = SYSDATETIMEOFFSET() WHERE id = '${ask.id}';`));
  check('the database refuses an end before the time', sqlRefuses(`UPDATE app.recovery_request SET finished_at = SYSDATETIMEOFFSET(), ended_at = SYSDATETIMEOFFSET() WHERE id = '${ask.id}';`));
  later(ask.id, 7);
  const wrong = await said(second);
  check('wrong parts: noticed on the device', [wrong.state, await fails(second.run(() => second.F.finishRecovery(second.device, wrong, NEWEST)))], ['ready', 'refused']);
  check('… and nothing was written', (await signIn('untouched', ada.login, NEW)).who.loginId, ada.login);

  /* The operator has the whole database, moves the clock, and even knows the secret of the device. */
  check('the operator without the key of the account: a made-up key is refused', (await second.raw('/recovery/device/finish', { ...nothing, number: digits, secret: second.device.secret, requestId: ask.id })).status, 403);
  check('… signed with a key of their own: refused', await second.run(async () => {
    const pair = await second.C.newRolePair();
    const signature = second.C.toBase64Url(await second.C.signCanonical(pair.signPrivateKey, await second.F.finishStatement(ask.id, ada.who.accountId, second.device.publicKey, nothing)));
    return (await second.raw('/recovery/device/finish', { ...nothing, number: digits, secret: second.device.secret, requestId: ask.id, signature })).status;
  }), 403);
  const stored = sql(`SELECT CONVERT(varchar(1000), h.share_sealed, 2) FROM app.recovery_helper h WHERE h.account_id = '${ada.who.accountId}' AND h.share_sealed IS NOT NULL;`).split(/\s+/);
  const clear = [master, ...[bo, cy, di].map((b) => b.who.accountId)].some((text) => stored.some((row) => row.includes(Buffer.from(text).toString('hex').toUpperCase())));
  check('nothing stored holds a key in the open', clear, false);
  check('the record cannot be changed', sqlRefuses(`UPDATE app.recovery_record SET kind = N'set' WHERE account_id = '${ada.who.accountId}';`));
  check('the record cannot be deleted', sqlRefuses(`DELETE FROM app.recovery_record WHERE account_id = '${ada.who.accountId}';`));

  await bo.run(async () => bo.F.agreeTo(bo.who, await helps(bo, ada), digits, NEW));
  const ready = await said(second), before = { ada: ada.cookie, again: again.cookie };
  /* Two at the same moment: only one of them may count. */
  const twin = await Browser.open('twin'); twin.device = second.device;
  second.who = await second.run(() => second.F.finishRecovery(second.device, ready, NEWEST));
  check('a third helper saves it: the device is in, as the same person', [second.who.accountId, await masterOf(second)], [ada.who.accountId, master]);
  check('used exactly once', await fails(twin.run(() => twin.F.finishRecovery(twin.device, ready, 'somebody-else-4'))), 'refused');
  check('the device gets nothing any more', [(await said(twin)).state, 'boxSealed' in await said(twin)], ['used', false]);
  check('the old devices are out', [(await ada.raw('/session', undefined, before.ada)).status, (await again.raw('/session', undefined, before.again)).status], [401, 401]);
  check('the old password is out', await fails(signIn('late', ada.login, NEW)), 'refused');
  check('the new one is in', (await signIn('fresh', ada.login, NEWEST)).who.accountId, ada.who.accountId);
  const after = await state(second);
  check('the helpers, the box and the parts are used up', [after.set, after.helpers.length, sql(`SELECT COUNT(*) FROM app.recovery_set WHERE account_id = '${ada.who.accountId}' AND box_sealed IS NOT NULL;`), sql(`SELECT COUNT(*) FROM app.recovery_helper WHERE account_id = '${ada.who.accountId}' AND (share_sealed IS NOT NULL OR private_sealed IS NOT NULL);`)], [null, 0, '0', '0']);
  check('the record says all of it, in order', after.record.map((r) => r.kind), ['password', 'accepted', 'accepted', 'accepted', 'set', 'asked', 'agreed', 'opened', 'objected', 'asked', 'agreed', 'opened', 'agreed', 'finished']);
  check('… and it is whole', await second.run(() => second.R.recordIsWhole(after.personId, after.record)));
  check('… a missing line shows', await second.run(() => second.R.recordIsWhole(after.personId, after.record.filter((_, i) => i !== 8))), false);
  check('… a shortened one too, in a browser that saw more', await second.run(() => second.R.recordIsWhole(after.personId, after.record.slice(0, 5))), false);

  /* -- 7. Changing helpers ends the old parts -------------------------------------------------------------------------------------- */
  const more = {};
  for (const [name, b] of Object.entries({ bo, cy, di, leader })) { more[name] = await second.run(() => second.F.invite(second.who, name, 'Ada')); await b.run(() => b.F.acceptInvite(b.who, more[name].secret)); }
  const openAll = async () => second.run(async () => second.F.openHelpers(second.who, (await second.F.loadRecovery()).helpers));
  const all = await openAll();
  await second.run(() => second.F.chooseHelpers(second.who, all.filter((h) => h.name !== 'leader'), 30, 'Ada', NEWEST));
  const third = await device('third'), old = await helps(bo, ada);
  await bo.run(() => bo.F.askFor(bo.who, old, third.device.number, NEW));
  const waits = (await state(second)).request;
  check('thirty days, as chosen', Math.round((Date.parse(waits.effectiveAt) - Date.parse(waits.askedAt)) / 864e5), 30);
  for (const b of [leader]) { more.again = await second.run(() => second.F.invite(second.who, 'leader', 'Ada')); await b.run(() => b.F.acceptInvite(b.who, more.again.secret)); }
  await second.run(async () => second.F.chooseHelpers(second.who, (await openAll()).filter((h) => h.name !== 'bo'), 7, 'Ada', NEWEST));
  check('other helpers: the request under way ends', (await said(third)).state, 'ended');
  check('… whoever is none any more can begin nothing', (await bo.raw('/recovery/request', { helperId: old.helperId, number: third.device.number, forDevice: junk })).status, 403);
  check('a helper can stop helping', await cy.run(async () => { await cy.F.leaveHelping((await helps(cy, ada)).helperId); return (await cy.F.loadRecovery()).helping.length; }), 0);

  /* -- 8. What the reviewers found (2027-01-01) ---------------------------------------------------------------------------------- */
  const eve = await account('eve');
  await change(eve, PW, NEW);
  const caught = await Browser.open('caught');
  let body = null;
  await caught.run(async () => {
    const through = globalThis.fetch;
    globalThis.fetch = (at, init = {}) => { if (String(at).endsWith('/auth/login')) body = JSON.parse(init.body); return through(at, init); };
    await caught.S.signIn(eve.login, NEW);
  });
  /* Everything that computes is ready beforehand, so that the requests really meet at the service. */
  const wish = await eve.run(async () => {
    const ready = await eve.S.newPasswordFor(eve.who.accountId, await eve.S.masterKeyFor(eve.who), NEWEST);
    return { oldSignInKeyBase64Url: (await eve.S.passwordProof(eve.who, NEW)).signInKeyBase64Url, ...ready.body };
  });
  const pause = (ms) => new Promise((r) => setTimeout(r, ms)), codes = [], late = [];
  const knock = async (times) => { for (let i = 0; i < times; i += 1) { late.push(caught.raw('/auth/login', body, null).then((x) => codes.push(x.status))); await pause(25); } };
  codes.push((await caught.raw('/auth/login', body, null)).status);
  await knock(6);
  const [changed] = await Promise.all([eve.raw('/auth/password', wish), knock(24)]);
  await Promise.all(late);
  check('… the change itself went through', changed.status, 200);
  check('… and the old password was tried before and after it', [codes.includes(200), codes.includes(401)], [true, true]);
  check('signing in with the old password while it changes: no such session lives on', [sql(`SELECT COUNT(*) FROM app.session WHERE account_id = '${eve.who.accountId}' AND revoked_at IS NULL;`)], ['1']);
  eve.who = await eve.run(() => eve.S.signIn(eve.login, NEWEST));

  sql(`INSERT INTO app.notify_device (id, account_id, token_sha256, platform, created_at) VALUES (NEWID(), '${eve.who.accountId}', HASHBYTES('SHA2_256', '${eve.login}'), N'web', SYSDATETIMEOFFSET());`);
  await change(eve, NEWEST, NEW);
  check('a new password also ends what was connected', sql(`SELECT COUNT(*) FROM app.notify_device WHERE account_id = '${eve.who.accountId}';`), '0');

  const pair = {};
  for (const [name, b] of Object.entries({ bo, di, leader })) { pair[name] = await eve.run(() => eve.F.invite(eve.who, name, 'Eve')); await b.run(() => b.F.acceptInvite(b.who, pair[name].secret)); }
  await eve.run(async () => eve.F.chooseHelpers(eve.who, await eve.F.openHelpers(eve.who, (await eve.F.loadRecovery()).helpers), 7, 'Eve', NEW));
  const begin = async (b, d) => b.run(async () => b.F.askFor(b.who, await helps(b, eve), d.device.number, NEW));
  const lost = await device('lost');
  await begin(bo, lost);
  later((await state(eve)).request.id, 8);
  check('a request nobody joins ends by itself', [(await said(lost)).state, (await state(eve)).request], ['ended', null]);
  const next = await device('next');
  check('the same helper cannot begin again at once', await fails(begin(bo, next)), 'refused');
  check('… but another one can', await fails(begin(di, next)), 'went through');
  await next.run(() => next.F.giveUp(next.device));
  check('a new device can give up: the place is free', (await state(eve)).request, null);
  const last = await device('last');
  await begin(leader, last);
  await leader.run(async () => leader.F.withdraw((await helps(leader, eve)).request.id));
  check('a helper can take the agreement back, and then it is over', [(await said(last)).state, (await state(eve)).request], ['ended', null]);
  sql(`UPDATE app.recovery_request SET ended_at = DATEADD(day, -15, ended_at) WHERE account_id = '${eve.who.accountId}';`);
  const known = await device('known');
  await begin(bo, known);
  await change(eve, NEW, NEWEST);
  check('whoever changes the password has not forgotten it: the request is over', [(await said(known)).state, (await state(eve)).request], ['objected', null]);
  const left = await device('left');
  await begin(di, left);
  await di.run(async () => di.F.leaveHelping((await helps(di, eve)).helperId));
  check('a helper who leaves takes their request along', (await state(eve)).request, null);

  sql("WITH n AS (SELECT TOP 20000 ROW_NUMBER() OVER (ORDER BY (SELECT 1)) AS i FROM sys.all_columns a CROSS JOIN sys.all_columns b) INSERT INTO app.recovery_device (number, public_key, secret_sha256, created_at, expires_at) SELECT '9' + RIGHT('000000000000000' + CAST(i AS varchar(15)), 15), 0x01, 0x01, DATEADD(hour, -1, SYSDATETIMEOFFSET()), DATEADD(hour, 20, SYSDATETIMEOFFSET()) FROM n;");
  check('many devices of strangers keep nobody out', await fails(device('crowded')), 'went through');
  sql('DELETE FROM app.recovery_device WHERE public_key = 0x01;');
} catch (e) {
  failed += 1;
  console.log('FAIL', e?.stack ?? e);
} finally {
  await rm(workspace, { recursive: true, force: true });
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
