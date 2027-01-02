/**
 * THE SPEED OF A RECORDING, in a browser (`cogita/media/rate.ts`): it acts while it plays and keeps the pitch; it stays when the file is fetched
 * later, when another delivery is chosen, for an address that plays here, and after the page is loaded again.
 *
 *   node scripts/app-sermon-speed-check.mjs [folder for a picture]
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-speed-'));
const page = await buildPage(join(workspace, 'page'), 'sermonSpeed', join(process.cwd(), 'scripts/harness/sermonSpeed.tsx'), { body: 'margin:0', lang: 'en' });
const b = await launch({ page, width: 800, height: 400 });
let passed = 0; const problems = [];
const check = (name, run) => { try { run(); passed += 1; } catch (e) { problems.push(`${name}: ${String(e.message).split('\n').slice(0, 4).join(' ')}`); } };
const el = "document.querySelector('audio, video')";
const rate = () => b.eval(`(() => { const e = ${el}; return [e.playbackRate, e.defaultPlaybackRate, e.preservesPitch, e.paused]; })()`);
/** Seconds of the recording in one real second. */
const runs = () => b.eval(`(async () => { const e = ${el}; const a = [performance.now(), e.currentTime]; await new Promise((ok) => setTimeout(ok, 1200)); return (e.currentTime - a[1]) / ((performance.now() - a[0]) / 1000); })()`);
/* a real press: without one the browser plays no sound */
const press = async (q) => { const [x, y] = await b.eval(`(() => { const r = document.querySelector('${q}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await b.sleep(40); };
const plays = async () => { await press('[data-sermon-play]'); await b.until(`${el} !== null && ${el}.readyState >= 2`, 8000); await b.eval(`${el}.play().then(() => 0, () => 1)`); };
try {
  await b.open('', 500); await b.until("document.querySelector('[data-speed]') !== null", 10000);
  const words = [];
  await plays(); const plain = await runs(); words.push(await b.eval("document.querySelector('[data-speed]').textContent"));
  check('1×: as it was spoken', () => assert.ok(Math.abs(plain - 1) < 0.12, `${plain}`));
  for (let i = 0; i < 3; i += 1) { await press('[data-speed]'); words.push(await b.eval("document.querySelector('[data-speed]').textContent")); }
  const on = await rate(); const fast = await runs();
  check('the four choices, one after another', () => assert.deepEqual(words, ['1×', '1.25×', '1.5×', '2×']));
  check('2× while it plays: at once, with its pitch, without a stop', () => { assert.deepEqual(on, [2, 2, true, false]); assert.ok(Math.abs(fast - 2) < 0.25, `${fast}`); });
  if (process.argv[2] !== undefined) await b.shot(join(process.argv[2], 'speed.png'));
  await b.eval("window.__choose('two'); 0"); await b.sleep(150); await plays(); const other = await rate();
  check('another delivery, fetched later: the same speed', () => assert.deepEqual(other, [2, 2, true, false]));
  await b.eval("window.__choose('address'); 0"); await b.sleep(250); const address = await rate();
  check('an address that plays here: the same speed', () => assert.deepEqual(address.slice(0, 3), [2, 2, true]));
  await b.open('again', 500); await b.until("document.querySelector('[data-speed]') !== null", 10000); await plays(); const again = await rate(); const late = await runs();
  check('a fresh page, and the file comes late: the same speed', () => { assert.deepEqual(again, [2, 2, true, false]); assert.ok(Math.abs(late - 2) < 0.25, `${late}`); });
} finally { await b.close(); await rm(workspace, { recursive: true, force: true }).catch(() => undefined); }
for (const p of problems) console.log(`  ✗ ${p}`);
console.log(`the speed of a recording: ${passed} checks passed, ${problems.length} failed`);
process.exit(problems.length > 0 ? 1 : 0);
