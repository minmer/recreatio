/**
 * REPLACING AN OLD CODE OF A CLASS, IN THE REAL APP (documentation/recreatio/DECISIONS.md R39): a class has a code from before 0171 (made here by setting the
 * mark back in the LOCAL test database) and a pupil who came in with it. Whoever leads sees the old code, replaces it with one press; the old code opens
 * nothing any more, the new one makes places only for learning, and the pupil from before is still there. Needs the local service against LocalDB
 * (`orbis-drive.mjs`). Everybody and everything in it is invented.
 *
 *   node scripts/old-code-look.mjs [width] [lang]        pictures in ORBIS_SCRATCH/shots
 */
import { execFileSync } from 'node:child_process';
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 390), lang = process.argv[3] ?? 'de', height = width < 700 ? 844 : 860;
let passed = 0, failed = 0;
const check = (name, got, want = true) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); if (ok) passed += 1; else failed += 1; };
const there = (selector, ms = 60000) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms).catch(async () => { await D.shot(`old-${width}-${lang}-missing`).catch(() => 0); throw new Error(`missing ${selector} at ${await D.evaluate('location.hash')}`); });
const fresh = async () => { await D.stop(); await D.start({ width, height, lang, orbis: true }); };
const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  ${body}
})()`);
const local = (url) => url.slice(url.indexOf('#'));
const sql = (text) => execFileSync('sqlcmd', ['-S', `(localdb)\\${process.env.ORBIS_SQL ?? 'rcorbis'}`, '-d', process.env.ORBIS_DB ?? 'rc_orbis', '-b', '-I', '-h', '-1', '-W', '-Q', `SET NOCOUNT ON; ${text}`], { encoding: 'utf8' }).trim();

async function pupil(code, given) {
  await D.open(local(code));
  await there('[data-class-way="guest"]');
  await D.click('[data-class-way="guest"]');
  await D.type('[data-class-given]', given);
  await D.type('[data-class-surname]', 'Pebble');
  await D.click('[data-class-consent]');
  await D.click('[data-class-submit]');
  await there('[data-class-own-link]');
  return D.evaluate('document.querySelector("[data-class-own-link]").value');
}

try {
  await D.start({ width, height, lang, orbis: true });
  const teacher = await D.registerOnce('oldcode');
  await D.signIn(teacher);
  const made = await inPage(`
    const { createGroup } = await M('groups/groupCreate.ts'), { builtInBlueprints } = await M('groups/blueprints.ts');
    const bp = (await builtInBlueprints()).find((b) => b.id === 'built-in:class');
    const area = (await createGroup({ who, blueprint: bp, name: 'Class 3c', parentAreaId: null, lang: 'en', talk: false })).areaId;
    const keys = await M('core/ringOf.ts'); keys.forgetKeys();
    const ring = (await keys.keysFor(who)).ring;
    await (await M('areas/controllers.ts')).createController(ring, { homeAreaId: area, signerRoleId: me.person.id, authorityConfirmed: true, fields: { name: 'Quiet Meadow School', address: 'Meadow lane 4', email: 'office@meadow.example', phone: '000', dpoName: '', dpoContact: '', authority: 'kiod' } });
    return { area };
  `);
  await D.evaluate('location.reload(); 0').catch(() => 0);
  await D.settle(2500);
  const base = await inPage(`
    const { createLibrary } = await M('library/library.ts'), { accountStore } = await M('library/libraryStore.ts'), { CogitaLibrary } = await M('cogita/store.ts'), C = await M('cogita/classes/classes.ts');
    const libraryId = await createLibrary(me.ring, arg.area, 'Questions', 'knowledge');
    const store = accountStore(me.ring, { libraryId, areaId: arg.area }); await store.sync();
    await new CogitaLibrary(store, true).saveEntity({ kinds: ['question'], data: { form: 'one', prompt: '2 + 2 = ?', options: ['4', '5'], correct: [0] } });
    const { klass, url } = await C.attachBase(me, { libraryId, areaId: arg.area, name: 'Questions' }, arg.area);
    return { libraryId, code: url ?? (await C.classJoinLink(me, klass)).url };
  `, made);

  /* The code becomes one from before. */
  sql(`UPDATE app.invitation SET learn_only = 0 WHERE learn_only = 1;`);
  await fresh();
  const own = await pupil(base.code, 'Tilda');
  check('the place made with the old code has every right its role has', sql('SELECT COUNT(*) FROM app.access WHERE learn_only = 1;'), '0');

  await fresh();
  await D.signIn(teacher);
  const before = await inPage(`const C = await M('cogita/classes/classes.ts'); return (await C.oldCodesOf({ areaId: arg })).map((c) => c.mayEnd);`, made.area);
  check('one old code, and whoever leads may end it', before, [true]);
  await D.open(`#/workspace/klasa/${made.area}/${base.libraryId}`);
  await there('[data-class-old-codes="1"] , [data-class-old-replace]').catch(async () => { await D.open(`#/workspace/klasa/${made.area}`); await there('[data-class-old-replace]'); });
  await D.settle(900);
  check('the notice fits', await D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'));
  await D.shot(`old-${width}-${lang}-before`);
  await D.click('[data-class-old-replace]');
  await there('[data-class-old-said]');
  check('replaced', await D.evaluate('document.querySelector("[data-class-old-said]").dataset.classOldSaid'), 'true');
  await D.settle(900);
  await D.shot(`old-${width}-${lang}-after`);
  const after = await inPage(`
    const C = await M('cogita/classes/classes.ts'); C.forgetClasses();
    const klass = (await C.myClasses(true, undefined, true)).find((c) => c.areaId === arg);
    return { old: (await C.oldCodesOf(klass)).length, code: (await C.classJoinLink(me, klass)).url };
  `, made.area);
  check('no old code is left', after.old, 0);
  check('the code is another one', after.code !== base.code);

  await fresh();
  await D.open(local(base.code));
  await D.settle(2500);
  check('the old code opens no way in', await D.evaluate('document.querySelector("[data-class-way]") === null'));
  await D.shot(`old-${width}-${lang}-dead`);
  await fresh();
  await D.open(local(own));
  await D.settle(2500);
  check('the pupil from before still comes in with the own link', await D.evaluate('document.body.innerText.includes("Tilda") || document.body.innerText.includes("Class 3c")'));
  await D.shot(`old-${width}-${lang}-pupil`);
  await fresh();
  await pupil(after.code, 'Veit');
  check('a place made with the new code is only for learning', sql('SELECT COUNT(*) FROM app.access WHERE learn_only = 1;'), '1');
} catch (e) {
  failed += 1;
  console.log('FAIL', String(e?.message ?? e).slice(0, 500));
} finally {
  await D.stop();
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
