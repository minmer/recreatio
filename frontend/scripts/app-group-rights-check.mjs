/**
 * 2026-12-30 — WHAT EACH ROLE MAY DO IN A GROUP (documentation/recreatio/GROUP-RULES.md; people/rights.ts, people/RightsTable.tsx).
 *
 *   1. Worked out: the level of a role, what is more than a new group gives, which role signs a change.
 *   2. The words in three languages, "group" and never "area".
 *   3. On the screen (`NO_BROWSER=1`: without): the table in three languages at 320, 390 and 1280; nothing is sent by looking at it; a change
 *      asks first, goes out as one certificate for exactly this role and level, and a refusal is said in own words.
 *
 * Who may change what is checked against rows in a database: `backend/Api.Tests/GroupRightsChecks.cs`. `SHOTS=<folder>`: pictures.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-group-rights-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `export { heldIn, isWide, signerFor, leadsWithout, talksIn } from '${app}people/rights';`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const ok = (what) => console.log(`  ok  ${what}`);
let b = null;
try {
  const m = await import(pathToFileURL(out).href);
  const words = Object.fromEntries(await Promise.all(['en', 'de', 'pl'].map(async (l) => [l, JSON.parse(await readFile(join(process.cwd(), `src/locales/${l}/groups.json`), 'utf8')).rights])));

  console.log('1. worked out');
  const row = (roleId, ...caps) => ({ roleId, kind: 'group', persons: 0, links: 0, places: 0, levels: caps.length === 0 ? {} : { g: caps } });
  assert.deepEqual([row('a', 'read', 'write'), row('b', 'admin', 'certify'), row('c', 'certify'), row('d')].map((r) => m.heldIn(r, 'g')),
    [{ level: 'write', certify: false }, { level: 'admin', certify: false }, { level: null, certify: true }, { level: null, certify: false }]);
  const wide = (rights, ...caps) => m.isWide(m.heldIn(row('x', ...caps), 'g'), rights);
  assert.deepEqual([wide('member', 'write'), wide(null, 'write'), wide('participant', 'write'), wide('accompany', 'write'), wide('cooperate', 'read', 'certify'), wide(null, 'certify')], Array(6).fill(true));
  assert.deepEqual([wide('cooperate', 'write'), wide('member', 'read'), wide(null, 'read'), wide('lead', 'admin'), wide('member', 'admin'), wide(null)], Array(6).fill(false));
  ok('more than a new group gives: who writes without helping to lead, and who lets people in without leading; helpers are not marked');
  const rows = [row('team', 'write'), row('one', 'admin'), row('two', 'admin')];
  assert.equal(m.signerFor(rows, 'g', 'one', () => true), 'two', 'another leading role signs, if there is one');
  assert.equal(m.signerFor(rows, 'g', 'one', (r) => r === 'one'), 'one');
  assert.equal(m.signerFor(rows, 'g', 'one', (r) => r === 'team'), null, 'a role that does not lead signs nothing');
  assert.equal(m.signerFor(rows, 'other', 'one', () => true), null, 'nor one that leads somewhere else');
  assert.deepEqual([m.leadsWithout(rows, 'g', 'one', () => true), m.leadsWithout(rows, 'g', 'one', (r) => r === 'one')], [true, false]);
  ok('the signing role leads in that very place');

  const talks = (described, part) => m.talksIn({ described }, part === undefined ? undefined : { part });
  assert.deepEqual([talks(true, 'group'), talks(true, 'leaders'), talks(true, 'person'), talks(false, 'group'), talks(undefined, 'group'), talks(true)], [true, false, false, false, false, false]);
  ok('"reads and talks" only in a group that describes how one enters, not in its parts, and not when a service does not say');

  console.log('2. the words');
  for (const l of ['en', 'de', 'pl']) assert.ok(!/\barea|\bBereich|\bobszar/i.test(JSON.stringify(words[l])), `${l}: says "group"`);
  ok('three languages, and none says "area"');

  if (process.env.NO_BROWSER === '1') console.log('  browser part skipped');
  else {
    console.log('3. on the screen');
    assert.ok(findBrowser() !== null, 'a browser is there (or NO_BROWSER=1)');
    const page = await buildPage(workspace, 'groupRights', join(process.cwd(), 'scripts/harness/groupRights.tsx'), {
      lang: 'en', body: 'margin:0', alias: [[/\/core\/ringOf$/, join(process.cwd(), 'scripts/harness/stubGroupKeys.ts')]]
    });
    b = await launch({ page, width: 390, height: 844, touch: true });
    const shots = process.env.SHOTS;
    const shot = async (name) => {
      if (!shots) return;
      const { result } = await b.send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(shots, `${name}.png`), Buffer.from(result.data, 'base64'));
    };
    const has = (sel, ms = 20000) => b.until(`!!document.querySelector(${JSON.stringify(sel)})`, ms);
    const press = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const choose = (sel, value) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, '${value}'); e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    const levels = () => b.eval("window.__sent.filter((s) => s.path.endsWith('/level')).map((s) => [s.path.split('/')[3], s.body.roleId, s.body.issuerRoleId, s.body.certificate.capability])");
    const writes = () => b.eval('window.__sent.filter((s) => s.body !== null).length');
    const wrong = [];
    let seen = 0;
    const measure = async (name, width) => {
      const v = await b.eval(`(() => { const s = document.querySelector('.wk-person-sheet'); const all = [...document.querySelectorAll('.wk-rights *, .wk-modal *')].filter((e) => e.getClientRects().length > 0);
        const box = s?.getBoundingClientRect();
        return { wide: Math.max(document.documentElement.scrollWidth, s === null ? 0 : s.scrollWidth - s.clientWidth + ${width}), text: document.body.innerText,
          out: all.filter((e) => e.getBoundingClientRect().right > ${width} + 0.5 || (box && s.contains(e) && e.getBoundingClientRect().right > box.right + 0.5)).map((e) => e.className || e.tagName),
          cut: all.filter((e) => e.tagName === 'SELECT').filter((e) => { const c = document.createElement('canvas').getContext('2d'); const st = getComputedStyle(e); c.font = st.font; return c.measureText(e.selectedOptions[0].text).width > e.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + 1; }).map((e) => e.selectedOptions[0].text),
          small: all.filter((e) => e.matches('button, select') && e.getBoundingClientRect().height < 23.5).map((e) => e.textContent.slice(0, 30)) }; })()`);
      if (v.wide > width) wrong.push(`${name}: ${v.wide} px wide`);
      if (v.out.length > 0) wrong.push(`${name}: sticks out: ${v.out.join(' | ')}`);
      if (v.cut.length > 0) wrong.push(`${name}: a level is cut off: ${v.cut.join(' | ')}`);
      if (v.small.length > 0) wrong.push(`${name}: too small to press: ${v.small.join(' | ')}`);
      if (/groups\.rights|people\.\w+\.|\{\w+\}|undefined/.test(v.text)) wrong.push(`${name}: a text is missing`);
      seen += 1;
      await shot(name);
      return v.text;
    };

    for (const [width, height, mode] of [[320, 640, 'light'], [390, 844, 'dark'], [1280, 860, 'light']]) {
      for (const lang of ['en', 'de', 'pl']) {
        const w = words[lang];
        await b.size(width, height, width < 700);
        for (const one of ['parts', 'older', 'wider']) {
          await b.open(`view=settings&case=${one}&lang=${lang}&mode=${mode}`, 60);
          assert.ok(await has('[data-rights] [data-role]', 60000), `${one}: the table stands there`);
          await b.eval("document.querySelector('[data-section=rights]').scrollIntoView()");
          const text = await measure(`${one}-${width}-${lang}`, width);
          assert.ok(text.includes(w.level.none) === (one === 'parts'), `${one}: what a role does not see is said`);
          assert.equal(await writes(), 0, 'looking changes nothing');
          const marked = await b.eval("[...document.querySelectorAll('[data-wide]')].map((e) => e.dataset.role)");
          const roles = await b.eval('window.__roles');
          assert.equal(marked.length, one === 'parts' ? 0 : 3, `${one}: what is more than in a new group is marked`);
          /* Talking is promised only where it is true: in the group itself, once it describes how one enters. */
          const places = await b.eval("[...document.querySelectorAll('.wk-rights-places')].map((e) => e.innerText).join(' | ') + [...document.querySelectorAll('[data-rights] option')].map((e) => e.textContent).join(' | ')");
          assert.equal(places.includes(w.level.read), one !== 'older', `${one}: "${w.level.read}"`);
          const inParts = await b.eval("[...document.querySelectorAll('[data-place=leaders] option, [data-place=person] option')].map((e) => e.textContent)");
          assert.ok(!inParts.includes(w.level.read) && (one !== 'parts' || inParts.includes(w.level.readOnly)), `${one}: in a protected part one reads`);
          if (one !== 'parts') assert.ok(marked.includes(roles.singers) && !marked.includes(roles.helpers), 'the singers are, the helpers are not');
          if (one === 'parts') {
            assert.equal(await b.eval("document.querySelectorAll('[data-place=person] select').length"), 0, 'in the part of the administrators there is nothing to choose');
            assert.equal(await b.eval("document.querySelectorAll('[data-place=group] select').length"), 4);
          } else {
            await press(`[data-narrow="${roles.singers}"]`);
            assert.ok(await has('.wk-modal'), 'first a question');
            await b.sleep(150);
            const [says, not, kind] = one === 'older' ? [w.ask.readOnly, w.ask.read, w.plain] : [w.ask.read, w.ask.readOnly, w.wide];
            const asked = await measure(`ask-${one}-${width}-${lang}`, width);
            assert.ok(asked.includes(says) && !asked.includes(not), `${one}: the question says what is true here`);
            assert.ok([kind.write, kind.certify, kind.narrow].every((x) => text.includes(x)), `${one}: and so do the notes`);
          }
        }
        await b.open(`view=groups&lang=${lang}&mode=${mode}`, 60);
        assert.ok(await has('[data-wide-groups="1"]', 30000), 'the line on the page of all groups');
        await b.eval("document.querySelector('[data-wide-groups]').open = true");
        await measure(`groups-${width}-${lang}`, width);
      }
    }
    assert.deepEqual(wrong, []);
    ok(`${seen} screens: width, nothing cut off, no text missing; looking sends nothing`);

    await b.size(390, 844, true);
    await b.open('view=settings&case=older&lang=en', 60);
    assert.ok(await has('[data-narrow]', 60000));
    const roles = await b.eval('window.__roles');
    const [G, me] = await b.eval('[window.__group, window.__me]');
    await press(`[data-narrow="${roles.singers}"]`);
    await has('.wk-modal');
    await b.eval("[...document.querySelectorAll('.wk-modal button')].find((e) => !e.matches('.wk-btn-danger') && e.textContent !== 'Change it').click()");
    await b.sleep(200);
    assert.deepEqual(await levels(), [], 'no: nothing goes out');
    const yes = () => b.eval("[...document.querySelectorAll('.wk-modal button')].find((e) => e.textContent.trim() === 'Change it').click()");
    await press(`[data-narrow="${roles.singers}"]`);
    await has('.wk-modal');
    await yes();
    assert.ok(await b.until(`!document.querySelector('[data-narrow="${roles.singers}"]')`, 20000), 'yes: the mark is gone');
    assert.deepEqual(await levels(), [[G, roles.singers, me, 'read']], 'one certificate: this group, this role, signed by the one that leads');
    assert.equal(await b.eval("document.querySelectorAll('[data-wide]').length"), 2, 'the other two stay as they are');
    ok('a change asks first, and changes one role');

    await choose(`[data-role="${me}"] select`, 'read');
    assert.ok(await has('.wk-modal') && (await b.eval("document.querySelector('.wk-modal').innerText")).includes(words.en.ask.yours), 'to give up the lead oneself: said before');
    await b.eval("window.__refuse = 'last'");
    await yes();
    assert.ok(await b.until(`document.querySelector('[data-rights] [role=alert]')?.textContent === ${JSON.stringify(words.en.refused.last)}`), 'a refusal in own words');
    assert.equal(await b.eval(`document.querySelector('[data-role="${me}"] select').value`), 'admin', 'and the table shows what holds');
    await b.eval('window.__refuse = undefined');
    ok('refusals are said, and the table goes on showing what holds');

    for (const one of ['before', 'member']) {
      await b.open(`view=settings&case=${one}&lang=en`, 60);
      assert.ok(await has('[data-section=roles] li', 60000), `${one}: the list from before`);
      assert.equal(await b.eval("document.querySelectorAll('[data-rights], .wk-side-section select').length"), 0);
    }
    assert.equal(await b.eval("window.__sent.some((s) => s.path.endsWith('/rights'))"), false, 'whoever does not lead is not even asking');
    ok('a service from before, and whoever does not lead: the list as it was, nothing to change');
  }
  console.log('app-group-rights: all passed');
} catch (e) {
  if (b !== null) console.log('the page at that moment:', await b.eval('document.body.innerText + "\\n" + JSON.stringify((window.__sent ?? []).map((s) => s.path))'));
  throw e;
} finally {
  if (b?.problems.length > 0) console.log(b.problems.slice(0, 8).join('\n'));
  await b?.close?.();
  await rm(workspace, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
}
process.exit(0);
