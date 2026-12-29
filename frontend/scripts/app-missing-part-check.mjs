/**
 * A PART OF THE APP THAT COULD NOT BE FETCHED (core/missingPart.ts): it is recognised in the words of every browser, gets one more try,
 * and the page is loaded anew by itself at most once in five minutes, never without a network.
 */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const out = await build({ entryPoints: [fileURLToPath(new URL('../src/app/core/missingPart.ts', import.meta.url))], bundle: true, write: false, format: 'esm', target: 'es2022' });
const { isMissingPart, mayReloadForPart, fetchPart } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
let bad = 0;
const ok = (yes, what) => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}`); if (!yes) bad += 1; };

for (const said of ['Failed to fetch dynamically imported module: https://x/assets/A-1.js', 'error loading dynamically imported module: https://x/a.js',
  'Importing a module script failed.', 'Unable to preload CSS for /assets/a.css']) ok(isMissingPart(new TypeError(said)), `recognised: ${said.slice(0, 48)}`);
for (const said of ['Failed to fetch', "Cannot read properties of undefined (reading 'x')", 'import refused: 3 errors']) ok(!isMissingPart(new Error(said)), `not a missing part: ${said}`);

const kept = new Map(); const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
const T = 1_800_000_000_000;
ok(!mayReloadForPart(T, store, false) && kept.size === 0, 'without a network the page is not loaded anew');
ok(mayReloadForPart(T, store, true), 'the first time it is');
ok(!mayReloadForPart(T + 60_000, store, true), 'a minute later it is not: no circle');
ok(mayReloadForPart(T + 6 * 60_000, store, true), 'later it may again');
ok(!mayReloadForPart(T, { getItem: () => { throw new Error('closed'); }, setItem: () => undefined }, true), 'without storage it never does');

const missing = new TypeError('Failed to fetch dynamically imported module: x');
let n = 0;
ok(await fetchPart(async () => { n += 1; if (n === 1) throw missing; return 'here'; }, 1) === 'here' && n === 2, 'a short gap: the second try brings the part');
n = 0;
ok(await fetchPart(async () => { n += 1; throw missing; }, 1).then(() => false, (e) => e === missing) && n === 2, 'gone for good: two tries, then the error');
n = 0;
ok(await fetchPart(async () => { n += 1; throw new Error('a fault in the part'); }, 1).then(() => false, () => true) && n === 1, 'a fault inside the part is not tried again');
console.log(bad === 0 ? 'missing part: all ok' : `${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
