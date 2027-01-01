/**
 * A PLACE ONLY FOR LEARNING IN A CONTEST AND A LIVE LESSON, IN THE REAL APP (0171, documentation/recreatio/DECISIONS.md R34, R37): two pupils come into a class
 * with its code and without an account; whoever leads starts a lesson and a contest for the class; both stand on the page of the class of the pupils, take
 * their place there by themselves, and whoever leads sees them. In between every request that was refused is listed: none of them may be one that learning
 * needs. Needs what `own-link-look.mjs` needs. Everybody and everything in it is invented.
 *
 *   node scripts/learn-place-look.mjs [width] [lang]        pictures in ORBIS_SCRATCH/shots
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 390), lang = process.argv[3] ?? 'de', height = width < 700 ? 844 : 860;
const S = JSON.parse(readFileSync(join(process.env.ORBIS_SCRATCH ?? '.', 'open.json'), 'utf8'));
let passed = 0, failed = 0;
const check = (name, got, want = true) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); if (ok) passed += 1; else failed += 1; };
const there = (selector, ms = 60000) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms).catch(async () => { await D.shot(`learn-${width}-${lang}-missing`).catch(() => 0); throw new Error(`missing ${selector} at ${await D.evaluate('location.hash')}`); });
const shot = async (name) => { await D.settle(900); check(`${name}: fits`, await D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')); await D.shot(`learn-${width}-${lang}-${name}`); };
const refused = new Set();
const fresh = async () => { for (const e of D.errors({ clear: true })) if (e.kind === 'http') refused.add(String(e.text).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '…').replace(/seat\/[^/ ]+/, 'seat/…')); else console.log('PROBLEM', e.kind, String(e.text).slice(0, 300)); await D.stop(); await D.start({ width, height, lang, orbis: true }); };
const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  ${body}
})()`);
const local = (url) => url.slice(url.indexOf('#'));
const stamp = Date.now().toString(36);

/** Comes in with the code, without an account, and stays on the page of the class. Gives back the link of the place. */
async function pupil(code, given) {
  await fresh();
  await D.open(local(code));
  await there('[data-class-way="guest"]');
  await D.click('[data-class-way="guest"]');
  await D.type('[data-class-given]', given);
  await D.type('[data-class-surname]', `Meadow ${stamp}`);
  await D.click('[data-class-consent]');
  await D.click('[data-class-submit]');
  await there('[data-class-own-link]');
  const own = await D.evaluate('document.querySelector("[data-class-own-link]").value');
  await D.click('[data-class-kept]');
  await D.click('[data-class-start]');
  return own;
}

try {
  await D.start({ width, height, lang, orbis: true });
  await D.signIn(S.teacher);
  /* A base with questions, and it is given to the class beside its world. */
  const made = await inPage(`
    const { createLibrary } = await M('library/library.ts'), { accountStore } = await M('library/libraryStore.ts'), { CogitaLibrary } = await M('cogita/store.ts');
    /* A second run goes on with the base of the first: the code of a class leads to one page. */
    const C = await M('cogita/classes/classes.ts'), had = (await C.myClasses(true, undefined, true)).find((c) => c.areaId === arg.area)?.bases[0]?.libraryId;
    const libraryId = had ?? await createLibrary(me.ring, arg.area, 'Questions', 'knowledge');
    const store = accountStore(me.ring, { libraryId, areaId: arg.area });
    await store.sync();
    const lib = new CogitaLibrary(store, true);
    if (had === undefined) for (const n of [2, 3, 4]) await lib.saveEntity({ kinds: ['question'], data: { form: 'one', prompt: n + ' + ' + n + ' = ?', options: [String(2 * n), String(2 * n + 1)], correct: [0] } });
    const { klass, url } = await C.attachBase(me, { libraryId, areaId: arg.area, name: 'Questions' }, arg.area);
    const code = url ?? (await C.classJoinLink(me, klass)).url;
    const cards = (await lib.cards()).cards.map((c) => c.key);
    const { createContest } = await M('cogita/contest/contestApi.ts'), { NEW_RULES } = await M('cogita/rules.ts');
    const contest = await createContest(lib, me, { areaId: arg.area, title: 'Contest ' + arg.stamp, mode: 'live', rules: NEW_RULES, theme: 'studio', viewKey: '', towers: [], cards, order: 'fixed', raceSeconds: 120, deliver: true, joinMinutes: 60 });
    const { createLesson } = await M('cogita/lesson/lessonApi.ts');
    const lesson = await createLesson(lib, me, { areaId: arg.area, title: 'Lesson ' + arg.stamp, parts: [{ cards }], joinMinutes: 60 });
    return { libraryId, code, cards: cards.length, contest: contest.sessionId, lesson };
  `, { area: S.classArea, stamp });
  check('three questions, a contest and a lesson of the class', made.cards, 3);

  const page = `workspace/klasa/${S.classArea}/${made.libraryId}`;
  for (const name of ['Nela', 'Oskar']) {
    await pupil(made.code, name);
    await D.open(`#/${page}`);
    await there(`[data-class-session="${made.contest}"]`);
    await there(`[data-class-session="${made.lesson}"]`);
    check(`${name}: the lesson and the contest stand on the page of the class`, await inPage(`
      const keep = await M('seats/seatKeep.ts'), { linkState } = await M('seats/ownLink.ts');
      return (await linkState(keep.seatsFor(arg)[0])).learnOnly;
    `, page));
    await D.waitFor(`document.querySelector('[data-class-session="${made.lesson}"][data-class-session-joined]')`, 60000);
    await shot(`${name}-class`);
    /* The card of the contest, opened by hand while it waits: its waiting room. */
    await D.evaluate(`document.querySelector('[data-class-session="${made.contest}"] [data-class-session-open]').click(); 0`);
    await there(`[data-class-session="${made.contest}"][data-class-session-full="1"] [data-contest-tab-btn]`);
    await D.settle(4000);
    await shot(`${name}-contest`);
    check(`${name}: … joined by itself with the own name, nothing had to be filled in`, await D.evaluate(`document.body.innerText.includes(${JSON.stringify(name)}) && document.querySelector('[data-contest-joinform]') === null`));
  }

  /* Whoever leads: both are there, and the lesson runs. */
  await fresh();
  await D.signIn(S.teacher);
  const seen = await inPage(`
    const { loadEvents } = await M('cogita/live.ts');
    const of = async (id) => (await loadEvents(id, 0)).events.filter((e) => e.kind === 'join').length;
    await (await M('cogita/live.ts')).setSessionState(arg.lesson, 'running');
    return [await of(arg.contest), await of(arg.lesson)];
  `, made);
  check('whoever leads has both in the contest and in the lesson', seen, [2, 2]);

  await fresh();
  console.log('     refused on the way:', [...refused].sort().join('\n       '));
} catch (e) { failed += 1; console.error('FAIL the look stopped:', e.message); }
await D.stop();
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
