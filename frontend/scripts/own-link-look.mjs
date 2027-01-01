/**
 * THE PERSONAL LINK IN THE REAL APP (0171, documentation/recreatio/DECISIONS.md R30 to R37): a pupil takes a place with the code of a class and learns, makes a
 * link of their own, loses it, gets a new one from whoever leads, somebody else comes with the same message, and in the end the place is connected with an
 * account and opens on another device. Somebody who knows the link takes that account away and connects their own; the pupil comes back (R36). After every step the answers are counted. Needs the local service against LocalDB (`orbis-drive.mjs`) and the world and
 * the class that `orbis-open-look.mjs` makes (ORBIS_SCRATCH/open.json). Everybody and everything in it is invented.
 *
 *   node scripts/own-link-look.mjs [width] [lang]        pictures in ORBIS_SCRATCH/shots
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 390), lang = process.argv[3] ?? 'de', height = width < 700 ? 844 : 860;
const S = JSON.parse(readFileSync(join(process.env.ORBIS_SCRATCH ?? '.', 'open.json'), 'utf8'));
let passed = 0, failed = 0;
const check = (name, got, want = true) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`); if (ok) passed += 1; else failed += 1; };
const there = (selector, ms = 60000) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms).catch(async (e) => { await D.shot(`own-${width}-${lang}-missing`).catch(() => 0); throw new Error(`missing ${selector} at ${await D.evaluate('location.hash.split("?")[0]')}: ${e.message}`); });
const wide = () => D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1');
const shot = async (name) => { await D.settle(900); check(`${name}: fits`, await wide()); await D.shot(`own-${width}-${lang}-${name}`); };
const fresh = async () => { await D.stop(); await D.start({ width, height, lang, orbis: true }); };
const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  ${body}
})()`);
const local = (url) => url.slice(url.indexOf('#'));
/** The page of the class to which the code leads (it may have several bases). */
let page = `workspace/klasa/${S.classArea}/${S.klass}`;
/** The answers of the place that opens on the page of the class here, whatever its link is; -1: none opens. */
const learned = () => inPage(`
  const keep = await M('seats/seatKeep.ts'), { seatHere } = await M('cogita/holders.ts'), { placeLeft } = await M('orbis/store/placeAlong.ts');
  for (const token of keep.seatsFor(arg)) { const seat = await seatHere(token).catch(() => null); if (seat !== null) return (await placeLeft(token))?.answers ?? -2; }
  return -1;
`, page);

try {
  await D.start({ width, height, lang, orbis: true });
  await D.signIn(S.teacher);
  /* The other look ends by taking the world from the class. */
  await D.open(`#/workspace/areas/${S.classArea}/profil`);
  await there('[data-tool="base"]');
  await D.settle(1500);
  if (!(await D.evaluate(`!!document.querySelector('[data-course-world="${S.klass}"]')`))) {
    await D.click('[data-course-pick]');
    await there('[data-course-pick-select]');
    await D.evaluate(`(() => { const s = document.querySelector('[data-course-pick-select]'); s.value = ${JSON.stringify(S.klass)}; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
    await there('[data-course-pick-world]');
    await D.click('[data-course-pick-go]');
    await there(`[data-course-world="${S.klass}"]`, 90000);
    await D.settle(1500);
  }
  const code = await inPage(`const C = await M('cogita/classes/classes.ts'), klass = (await C.myClasses(true, arg.klass, true)).find((c) => c.areaId === arg.classArea); return (await C.classJoinLink(me, klass)).url;`, { klass: S.klass, classArea: S.classArea });

  /* == The pupil: in with the code, and learns ============================================================================================ */
  await fresh();
  await D.open(local(code));
  await there('[data-class-way="guest"]');
  await shot('01-join');
  await D.click('[data-class-way="guest"]');
  await D.type('[data-class-given]', 'Nela');
  await D.type('[data-class-surname]', `Harbour ${Date.now().toString(36)}`);
  await D.click('[data-class-consent]');
  await D.click('[data-class-submit]');
  await there('[data-class-own-link]');
  await shot('02-keep-the-link');
  const first = await D.evaluate('document.querySelector("[data-class-own-link]").value');
  page = local(first).slice(2).split('?')[0];
  await D.click('[data-class-kept]');
  await D.click('[data-class-start]');
  await there('[data-class-world]');
  await there('[data-class-mine]');
  await inPage(`
    const { openSession } = await M('orbis/run/openSession.ts'), got = await openSession(null, arg);
    const s = got.session, words = (x) => (typeof x === 'string' ? x : Object.values(x ?? {})[0]);
    const tower = [...s.world.towers.values()].find((x) => words(x.title) === 'Inertia');
    s.setGoals?.([{ kind: 'tower', id: tower.id }]);
    await s.learner.flush();
  `, S.klass);
  await D.open(`#/workspace/cogita/orbis/${S.klass}/tower/${await inPage(`const got = await (await M('orbis/run/openSession.ts')).openSession(null, arg); const words = (x) => (typeof x === 'string' ? x : Object.values(x ?? {})[0]); return [...got.session.world.towers.values()].find((x) => words(x.title) === 'Inertia').id;`, S.klass)}/ask`);
  await there('[data-orl-question]');
  const RIGHT = /^(It keeps its speed|Their bodies keep moving|less than 18 m)$/;
  for (let i = 0; i < 2; i += 1) {
    await there('[data-orl-question] button, [data-orl-question] input, [data-orl-end]');
    if (!(await D.evaluate('!!document.querySelector("[data-orl-question]")'))) break;
    await D.evaluate(`[...document.querySelectorAll('[data-orl-question] button, [data-orl-question] label')].find((x) => ${RIGHT}.test(x.innerText.trim()))?.click(); 0`);
    await new Promise((r) => { setTimeout(r, 500); });
    if (await D.evaluate('!!document.querySelector("[data-orl-answer]")')) await D.click('[data-orl-answer]').catch(() => 0);
    await there('[data-card-next], [data-orl-end]');
    if (await D.evaluate('!!document.querySelector("[data-card-next]")')) await D.click('[data-card-next]').catch(() => 0);
    await new Promise((r) => { setTimeout(r, 500); });
  }
  await new Promise((r) => { setTimeout(r, 24000); });
  await D.settle();
  const count = await learned();
  check('the pupil has learned something', count > 0);
  console.log(`     ${count} answers`);

  /* == A link of one's own, by hand ======================================================================================================== */
  await D.open(`#/${page}`);
  await there('[data-link-care] summary');
  await D.click('[data-link-care] summary');
  await there('[data-link-whose]');
  await D.click('[data-link-new]');
  await there('[data-link-new-yes]');
  await D.evaluate('document.querySelector("[data-link-care]").scrollIntoView({ block: "center" }); 0');
  await shot('03-your-link');
  await D.click('[data-link-new-yes]');
  await D.waitFor(`document.querySelector('[data-link-history]')`, 60000);
  await D.evaluate('document.querySelector("[data-link-care]").scrollIntoView({ block: "center" }); 0');
  await shot('04-only-you');
  const second = await D.evaluate('document.querySelector("[data-own-link]").value');
  check('another link', second !== first && second.includes('miejsce='));
  check('… the answers are there', await learned(), count);
  await D.open(local(first));
  await there('[data-class-world]');
  check('the first message again, on this device: the place opens', await learned(), count);

  await fresh();
  await D.open(local(first));
  await there('[data-link-ended=person]');
  await shot('05-closed-changed');

  /* == Lost: whoever leads makes a new one ================================================================================================== */
  await fresh();
  await D.signIn(S.teacher);
  const row = await inPage(`
    const rows = (await (await M('seats/seat.ts')).loadSeats(arg)).seats.filter((s) => s.revokedAt === null);
    return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
  `, S.classArea);
  check('whoever leads gets no link of a pupil', row.linkSealed ?? null, null);
  check('… and reads that it is their own, and only for learning', [row.linkOwn, row.learnOnly, row.personHolds], [true, true, false]);
  /* As the roster of a class does it (`TeacherConsole.tsx`). */
  const handed = await inPage(`
    const seat = await M('seats/seat.ts'), { handLink } = await M('seats/handLink.ts');
    const { openIntakePrivate } = await M('forms/intake.ts');
    const key = await seat.officeSeatKey(arg.row, null, await openIntakePrivate(arg.area, me.ring));
    return seat.seatPath(await handLink(arg.row, key), arg.row.under ?? arg.page);
  `, { area: S.classArea, row, page });

  await fresh();
  await D.open(local(second));
  await there('[data-link-ended=leader]');
  await shot('06-closed-by-leader');

  await fresh();
  await D.open(handed);
  await there('[data-link-take]:not(:disabled)');
  await shot('07-handed-over');
  await D.click('[data-link-take]');
  await there('[data-link-mine] [data-own-link]');
  await shot('08-yours');
  const third = await D.evaluate('document.querySelector("[data-own-link]").value');
  await D.click('[data-link-go]');
  await there('[data-class-world]');
  await shot('09-in-again');
  check('lost, and a new one: the answers are there', await learned(), count);

  await fresh();
  await D.open(handed);
  await there('[data-link-ended=first]');
  await shot('10-somebody-was-first');

  /* == With an account ====================================================================================================================== */
  await fresh();
  await D.open('#/workspace');
  const pupil = await D.registerOnce(`own-${Date.now().toString(36)}`);
  await fresh();
  await D.signIn(pupil);
  const [, token, key] = /miejsce=([^.&]+)\.([^&#]+)/.exec(third);
  await D.open(`#/seat/${token}/${key}`);
  await there('[data-seat-bind] select option');
  await D.settle(1200);
  await D.evaluate(`(() => { const s = document.querySelector('[data-seat-bind] select'); s.value = [...s.options].at(-1).value; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
  await D.click('[data-seat-bind] button[type=submit]');
  await there('[data-bind-yes]');
  await shot('11a-was-that-you');
  await D.click('[data-bind-yes]');
  await there('[data-seat-bound="came"]');
  await shot('11-connected');
  check('… and a place only for learning promises no dates and messages', await D.evaluate('document.querySelector(".wk-note") === null'));
  /* The account gets the link now. */
  await D.open('#/workspace');
  await D.evaluate('location.reload(); 0').catch(() => 0);
  await new Promise((r) => { setTimeout(r, 5000); });
  await D.settle(1500);
  check('connected: the place has its answers still', await learned(), count);

  await fresh();
  await D.signIn(pupil);
  await D.open(`#/${page}`);
  await there('[data-class-world]');
  await D.settle(2500);
  await shot('12-another-device');
  check('another device, only signed in: the place opens with its answers', await learned(), count);

  await D.open('#/workspace/account');
  await there('[data-seat-access] summary');
  await D.click('[data-seat-access] summary');
  await there('[data-place-account=mine]');
  await D.evaluate('document.querySelector("[data-seat-access]").scrollIntoView({ block: "start" }); 0');
  await shot('13-account');
  await D.click('[data-seat-access] [data-link-new]');
  await there('[data-link-new-yes]');
  await shot('14-account-asks');
  await D.click('[data-link-new-yes]');
  await there('[data-link-made] [data-own-link]');
  await D.evaluate('document.querySelector("[data-own-link]").scrollIntoView({ block: "center" }); 0');
  await shot('15-account-new-link');
  check('made in the account: the answers are there', await learned(), count);
  let fourth = await D.evaluate('document.querySelector("[data-link-made] [data-own-link]").value');

  /* == Somebody who knows the link takes the account away, not signed in, and connects their own ============================================== */
  await fresh();
  await D.open(local(fourth));
  await there('[data-link-care] summary');
  await D.click('[data-link-care] summary');
  await there('[data-link-new]');
  await D.click('[data-link-new]');
  await there('[data-place-stays=false]');
  await D.click('[data-place-stays=false]');
  await D.evaluate('document.querySelector("[data-place-choice]").scrollIntoView({ block: "center" }); 0');
  await shot('20-taking-away');
  await D.click('[data-link-new-yes]');
  await D.waitFor('/miejsce=/.test(document.querySelector("[data-own-link]")?.value ?? "") && !document.querySelector("[data-place-account]")', 60000);
  await D.settle(1500);
  const theirs = await D.evaluate('document.querySelector("[data-own-link]").value');
  await shot('21-what-happened');
  await fresh();
  await D.open('#/workspace');
  const other = await D.registerOnce(`other-${Date.now().toString(36)}`);
  await fresh();
  await D.signIn(other);
  const [, token2, key2] = /miejsce=([^.&]+)\.([^&#]+)/.exec(theirs);
  await D.open(`#/seat/${token2}/${key2}`);
  await there('[data-seat-bind] select option');
  await D.settle(1200);
  await D.evaluate(`(() => { const s = document.querySelector('[data-seat-bind] select'); s.value = [...s.options].at(-1).value; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
  await D.click('[data-seat-bind] button[type=submit]');
  await there('[data-bind-care]');
  await D.click('[data-bind-care]');
  await there('[data-seat-bound="stays"]');

  /* == The pupil says so at the closed door, without signing in ============================================================================= */
  await fresh();
  await D.open(local(fourth));
  await there('[data-link-not-me-yes]');
  await shot('33-not-me');
  await D.click('[data-link-not-me-yes]');
  await there('[data-link-not-me=done]');
  await shot('34-not-me-said');
  await fresh();
  await D.signIn(other);
  await D.open('#/workspace');
  await D.waitFor(`document.body.innerText.includes(${JSON.stringify({ de: 'dass dein Platz ihm gehört', pl: 'że Twoje miejsce należy do niego', en: 'says that your place is theirs' }[lang])})`, 60000);
  await shot('35-told-on-the-start-page');
  await D.open(`#/${page}`);
  await there('[data-class-world]');
  check('the connected account keeps the place and its answers', await learned(), count);
  await there('[data-place-told] summary');
  await D.evaluate('document.querySelector("[data-place-told]").scrollIntoView({ block: "center" }); 0');
  await shot('36-told-on-the-class-page');
  await D.click('[data-place-told] summary');
  await shot('37-told-in-full');
  await D.open('#/workspace');
  await D.open(`#/${page}`);
  await there('[data-link-care] summary');
  check('read once in full: gone from the class page', await D.evaluate('document.querySelector("[data-place-told]") === null'));

  /* == The pupil comes back ================================================================================================================== */
  await fresh();
  await D.signIn(pupil);
  await D.open('#/workspace');
  await D.waitFor(`document.body.innerText.includes(${JSON.stringify({ de: 'hat dein Konto von deinem Platz weggenommen', pl: 'odebrał Twojemu kontu dostęp', en: 'took your account away' }[lang])})`, 60000);
  await shot('22-start-page');
  await D.open('#/workspace/account');
  await there('[data-seat-back=offer]');
  await D.evaluate('document.querySelector("[data-seat-back]").scrollIntoView({ block: "center" }); 0');
  await shot('23-my-places');
  await D.open(`#/${page}`);
  await there('[data-seat-back=offer]');
  await shot('24-at-the-place');
  check('taken away: the place does not open', await learned(), -1);
  await D.click('[data-seat-back-yes]');
  await there('[data-seat-back=done] [data-own-link]');
  await D.settle(2500);
  await shot('25-back');
  check('back: the answers are there', await learned(), count);
  check('… and another account is there: said', await D.evaluate('!!document.querySelector("[data-seat-back-others]")'));

  await fresh();
  await D.signIn(S.teacher);
  await D.open(`#/${page}`);
  await there('[data-seat-claimed="2"]');
  await D.evaluate('document.querySelector("[data-seat-claimed]").scrollIntoView({ block: "center" }); 0');
  check('whoever leads reads both names', await D.evaluate('document.querySelector("[data-seat-claimed]").innerText.includes(", ")'));
  await shot('26-whoever-leads');

  /* == Whoever leads helps whoever has only the link ======================================================================================== */
  await D.click('[data-seat-claim-new]');
  await D.waitFor('document.querySelector("dialog[open] button, [role=dialog] button, [role=alertdialog] button")', 30000);
  await shot('28-whoever-leads-asks');
  await D.evaluate(`[...document.querySelectorAll('dialog[open] button, [role=dialog] button, [role=alertdialog] button')].at(-1).click(); 0`);
  await there('[data-seat-claim-link] [data-own-link]');
  await D.evaluate('document.querySelector("[data-seat-claim-link]").scrollIntoView({ block: "center" }); 0');
  await shot('29-made-for-them');
  const helped = await D.evaluate('document.querySelector("[data-seat-claim-link] [data-own-link]").value');

  await fresh();
  await D.open(local(theirs));
  await there('[data-link-ended=back] [data-link-advice=claimed]');
  await shot('30-closed-ask-whoever-leads');

  await fresh();
  await D.open(local(helped));
  await there('[data-link-take]:not(:disabled)');
  await D.click('[data-link-take]');
  await there('[data-link-mine] [data-own-link]');
  await D.click('[data-link-go]');
  await there('[data-class-world]');
  check('with the link of whoever leads: in again, the answers are there', await learned(), count);
  await there('[data-link-care] summary');
  await D.click('[data-link-care] summary');
  await there('[data-link-care] [data-place-two]');
  await D.evaluate('document.querySelector("[data-place-two]").scrollIntoView({ block: "center" }); 0');
  await shot('31-only-the-link');

  await fresh();
  await D.signIn(pupil);
  await D.open('#/workspace');
  await D.waitFor(`document.body.innerText.includes(${JSON.stringify({ de: 'einen neuen Link zu deinem Platz gemacht', pl: 'zrobiła nowy link do Twojego miejsca', en: 'made a new link to your place' }[lang])})`, 60000);
  await shot('32-start-page-told');

  await fresh();
  await D.signIn(pupil);
  await D.open('#/workspace/account');
  await there('[data-seat-access] summary');
  await D.click('[data-seat-access] summary');
  await there('[data-place-two]');
  await D.evaluate('document.querySelector("[data-place-two]").scrollIntoView({ block: "center" }); 0');
  await shot('27-two-accounts');
  await D.click('[data-place-away]');
  await D.click('[data-link-new-yes]');
  await there('[data-link-made] [data-own-link]');
  fourth = await D.evaluate('document.querySelector("[data-link-made] [data-own-link]").value');
  await D.waitFor('document.querySelectorAll("[data-place-account]").length === 1', 60000);
  check('the other account is gone, the answers are there', [await D.evaluate('document.querySelectorAll("[data-place-account]").length'), await learned()], [1, count]);

  /* == The account lets the place go: the last way in is the link, so it is shown first ===================================================== */
  await D.click('[data-place-leave]');
  await there('[data-place-leaving=last] [data-own-link]');
  await D.evaluate('document.querySelector("[data-place-leaving]").scrollIntoView({ block: "center" }); 0');
  await shot('17-letting-go');
  check('the link that stays is the one in force', await D.evaluate('document.querySelector("[data-place-leaving] [data-own-link]").value'), fourth);
  await D.click('[data-place-saved]');
  await D.click('[data-place-leave-yes]');
  await D.waitFor('!document.querySelector("[data-place-leaving]")', 60000);
  await D.settle(1500);
  await shot('18-gone');
  await fresh();
  await D.open(local(fourth));
  await there('[data-class-world]');
  await D.settle(1500);
  check('let go: with the link the answers are there', await learned(), count);
  await D.click('[data-link-care] summary');
  await there('[data-link-history]');
  await shot('19-what-happened');
  await fresh();
  await D.open(local(third));
  await there('[data-link-ended=account]');
  await shot('16-closed-by-account');
} catch (e) { failed += 1; console.error('FAIL the look stopped:', e.message); }
for (const e of D.errors({ clear: true })) if (e.kind !== 'http') console.log('PROBLEM', e.at?.split('?')[0], e.kind, String(e.text).slice(0, 300));
await D.stop();
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
