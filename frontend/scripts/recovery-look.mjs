/**
 * GETTING BACK IN WITH HELPERS, IN THE REAL APP (documentation/recreatio/DECISIONS.md R41): one person and three helpers, all invented. The person asks them,
 * each says yes on the page behind the link, the person chooses them; then the password is forgotten: a new device shows digits, two helpers type them, the
 * person sees the warning, the days pass (set back in the LOCAL test database), a new password is chosen on the new device. Also changes a password.
 * Needs the local service against LocalDB at 0174 (`orbis-drive.mjs`).
 *
 *   node scripts/recovery-look.mjs [width] [lang]        pictures in ORBIS_SCRATCH/shots
 */
import { execFileSync } from 'node:child_process';
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 390), lang = process.argv[3] ?? 'de', height = width < 700 ? 844 : 860;
let passed = 0, failed = 0;
const check = (name, got, want = true) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); if (ok) passed += 1; else failed += 1; };
const shot = (name) => D.shot(`rec-${width}-${lang}-${name}`, { full: true });
const there = (selector, ms = 90000) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms).catch(async () => { await shot('missing').catch(() => 0); throw new Error(`not there: ${selector}`); });
const has = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const fresh = async () => { await D.stop(); await D.start({ width, height, lang, orbis: true }); };
const inPage = (body, arg = null) => D.evaluate(`(async () => { const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)}; ${body} })()`);
const sql = (text) => execFileSync('sqlcmd', ['-S', `(localdb)\\${process.env.ORBIS_SQL ?? 'rcorbis'}`, '-d', process.env.ORBIS_DB ?? 'rc_orbis', '-b', '-I', '-h', '-1', '-W', '-Q', `SET NOCOUNT ON; ${text}`], { encoding: 'utf8' }).trim();
const stamp = Date.now().toString(36), PW = 'quiet-meadow-1', NEXT = 'quiet-meadow-2', LAST = 'a-new-lantern-3';
const people = Object.fromEntries(['Tilda', 'Bruno', 'Clara', 'Dario'].map((n) => [n, { login: `look-${n.toLowerCase()}-${stamp}`, password: PW }]));

async function enter(name) { await fresh(); await D.signIn(people[name]); }
async function registered(name) {
  await D.open('#/workspace');
  await there('.wk-signin');
  await inPage(`const S = await M('core/session.ts'); await S.register(arg.login, arg.password); return 1;`, people[name]);
  await D.evaluate('location.reload(); 0').catch(() => 0);
  await there('.wk-app');
}

try {
  await D.start({ width, height, lang, orbis: true });
  await registered('Tilda');
  const links = await inPage(`
    const S = await M('core/session.ts'), F = await M('recovery/flow.ts'), P = await M('recovery/paths.ts'), T = await M('core/trials.ts');
    const who = await S.whoIsThere(), out = [];
    localStorage.setItem('recreatio:trials:' + who.accountId, JSON.stringify({ recovery: true }));
    for (const name of arg) out.push(P.invitePath((await F.invite(who, name, 'Tilda')).secret));
    return out;`, ['Bruno', 'Clara', 'Dario']);
  await D.open('#/workspace/account/bezpieczenstwo');
  await there('[data-new-password]'); await D.settle(1500);
  check('the security page leads to the helpers', await has('[data-account-entry="helpers"]'));
  await shot('security');

  for (const [i, name] of ['Bruno', 'Clara', 'Dario'].entries()) {
    await fresh(); await registered(name);
    await D.open(links[i].slice(links[i].indexOf('#')));
    await there('[data-recovery-accept]'); await D.settle(800);
    if (i === 0) await shot('asked');
    if (await has('[data-new-password]')) {
      /* This account signs in the first way: it has to choose a new password before it can help. */
      await D.click('[data-new-password] summary');
      await D.type('[data-new-password] input[autocomplete="current-password"]', PW);
      await D.evaluate('window.__n = [...document.querySelectorAll("[data-new-password] input[autocomplete=new-password]")]; window.__n.forEach((e, i) => e.setAttribute("data-np", i)); 0');
      await D.type('[data-np="0"]', NEXT); await D.type('[data-np="1"]', NEXT);
      await D.click('[data-new-password] button[type="submit"]');
      people[name].password = NEXT;
      await D.waitFor(`document.querySelector('[data-recovery-accept] .wk-actions > .wk-btn') && !document.querySelector('[data-new-password]')`, 120000).catch(async () => { await shot('newpassword'); await D.evaluate('location.reload(); 0').catch(() => 0); await there('[data-recovery-accept]'); });
      await D.settle(800);
    }
    await D.click('[data-recovery-accept] .wk-actions .wk-btn');
    await there('[data-recovery-accepted]');
  }

  await enter('Tilda');
  await inPage(`const who = await (await M('core/session.ts')).whoIsThere(); localStorage.setItem('recreatio:trials:' + who.accountId, JSON.stringify({ recovery: true })); return 1;`);
  await D.open('#/workspace/account/pomocnicy');
  await there('[data-recovery-choose]'); await D.settle(1000);
  await shot('choose');
  await D.type('[data-recovery-choose] input[autocomplete="current-password"]', PW);
  await D.click('[data-recovery-choose] button[type="submit"]');
  await there('[data-recovery-mine="3"]', 180000); await D.settle(800);
  await shot('chosen');
  check('three helpers stand', await has('[data-recovery-mine="3"]'));

  /* Forgotten: a browser that knows nothing. */
  await fresh();
  await D.open('#/workspace');
  await there('[data-signin-lost]'); await D.click('[data-signin-lost]');
  await there('[data-recovery-start]'); await shot('forgotten');
  await D.click('[data-recovery-start]');
  await there('[data-recovery-digits]', 180000); await D.settle(800);
  await shot('digits');
  const device = await D.evaluate(`localStorage.getItem('recreatio:recovery-device')`), digits = JSON.parse(device).number;

  for (const [i, name] of ['Bruno', 'Clara'].entries()) {
    await enter(name);
    await D.open(`#/workspace/account/pomocnicy/${digits}`);
    await there('[data-recovery-person] form input[type="checkbox"]'); await D.settle(800);
    await D.type('[data-recovery-person] form input[inputmode="numeric"]', digits); await D.type('[data-recovery-person] form input[type="password"]', people[name].password);
    await D.click('[data-recovery-person] form input[type="checkbox"]');
    if (i === 0) await shot('helper');
    await D.click('[data-recovery-person] form button[type="submit"]');
    await D.waitFor(`document.querySelector('[data-recovery-person] .wk-done')`, 180000); await D.settle(800);
    if (i === 1) await shot('agreed');
    check(`${name} has agreed`, await has('[data-recovery-person] .wk-done'));
  }

  await enter('Tilda');
  await D.open('#/workspace');
  await there('[data-recovery-watch]'); await D.settle(800);
  await shot('warning');
  check('the person sees the warning on the first page', await has('[data-recovery-object]'));

  const account = await inPage(`return (await (await M('core/session.ts')).whoIsThere()).accountId;`);
  sql(`UPDATE app.recovery_request SET asked_at = DATEADD(day, -8, asked_at), effective_at = DATEADD(day, -8, effective_at) WHERE account_id = '${account}';`);
  await fresh();
  await D.open('#/workspace');
  await there('.wk-signin');
  await D.evaluate(`localStorage.setItem('recreatio:recovery-device', ${JSON.stringify(device)}); location.reload(); 0`).catch(() => 0);
  await there('[data-signin-lost]'); await D.click('[data-signin-lost]');
  await there('[data-recovery-device="ready"]'); await D.settle(600);
  await shot('ready');
  await D.evaluate('document.querySelectorAll("[data-recovery-device] input").forEach((e, i) => e.setAttribute("data-np", i)); 0');
  await D.type('[data-np="0"]', LAST); await D.type('[data-np="1"]', LAST);
  await D.click('[data-recovery-device] button[type="submit"]');
  await there('.wk-app', 180000); await D.settle(1500);
  await shot('back');
  check('back in, and asked to choose helpers again', await has('[data-recovery-after]'));
  check('this device is done', await D.evaluate(`localStorage.getItem('recreatio:recovery-device')`), null);
  const problems = D.errors().map((e) => JSON.stringify(e).slice(0, 220));
  if (problems.length > 0) console.log(problems.slice(0, 8).join('\n'));
} catch (e) {
  failed += 1;
  console.log('FAIL', String(e?.message ?? e).slice(0, 500));
} finally {
  await D.stop();
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
