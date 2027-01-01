/**
 * GETTING BACK IN WITH HELPERS, WITHOUT A SERVICE (documentation/recreatio/DECISIONS.md R41):
 *   1. a split key: any two parts give it back, one part says nothing, wrong parts give another key, a threshold of one is refused;
 *   2. the record: whole as it is; a changed, missing or cut line shows;
 *   3. the warning about an open request hangs on no trial switch, and no text says any more that nobody at all can help.
 * With a service and with invented people: `recovery-service-check.mjs` and `recovery-look.mjs`.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url)), app = join(root, 'src/app/').replaceAll('\\', '/');
const ok = (what) => console.log(`  ok  ${what}`);
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) };
const dir = await mkdtemp(join(tmpdir(), 'recovery-app-'));
try {
  await writeFile(join(dir, 'in.ts'), `export * from '${app}recovery/shamir';\nexport * from '${app}recovery/record';\nexport { toBase64Url, sha256 } from '${app}core/crypto';\n`);
  await build({ entryPoints: [join(dir, 'in.ts')], outfile: join(dir, 'out.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error', absWorkingDir: root, nodePaths: [join(root, 'node_modules')], define: { 'import.meta.env': '{}' } });
  const M = await import(pathToFileURL(join(dir, 'out.mjs')).href);

  const key = crypto.getRandomValues(new Uint8Array(32)), places = [1, 2, 3, 200, 255], parts = M.split(key, places);
  for (const a of parts) for (const b of parts) if (a !== b) assert.deepEqual(M.combine([a, b]), key);
  ok('any two of five parts give the key back, in any order');
  for (const bad of [() => M.split(key, [1]), () => M.split(key, [1, 1]), () => M.split(key, [0, 1]), () => M.combine([parts[0]]), () => M.combine([parts[0], parts[0]])]) assert.throws(bad);
  ok('one part, the same part twice and the place 0 are refused');
  const wrong = { place: 2, bytes: parts[1].bytes.map((b, i) => (i === 7 ? b ^ 1 : b)) };
  assert.notDeepEqual(M.combine([parts[0], wrong]), key);
  ok('a wrong part gives another key, without any sign: that is why it is proved by opening');
  /* The same byte split many times: the part of one helper takes every value about equally often, whatever the byte is. */
  for (const secret of [0, 255]) {
    const seen = new Uint32Array(256), rounds = 2048;
    for (let i = 0; i < rounds; i += 1) for (const byte of M.split(new Uint8Array(32).fill(secret), [1, 2])[0].bytes) seen[byte] += 1;
    const expected = rounds * 32 / 256, chi = seen.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
    assert.ok(chi < 400, `one part is not evenly spread: ${chi}`);
  }
  ok('one part alone says nothing about the key');

  const person = '00000000-0000-4000-8000-000000000001', lines = [];
  let previous = new Uint8Array(32);
  for (const [i, kind] of ['set', 'asked', 'agreed', 'objected'].entries()) {
    const line = { sequence: i + 1, kind, byHelperId: null, requestId: null, atMs: 1000 * i, previousHash: M.toBase64Url(previous), hash: '' };
    previous = new Uint8Array(await M.recordHash(person, line));
    lines.push({ ...line, hash: M.toBase64Url(previous) });
  }
  assert.equal(await M.recordIsWhole(person, lines), true);
  assert.equal(await M.recordIsWhole(person, lines.slice(0, 2)), false, 'the end was cut off');
  kept.clear();
  assert.equal(await M.recordIsWhole(person, lines.map((l, i) => (i === 1 ? { ...l, kind: 'agreed' } : l))), false, 'a changed line');
  assert.equal(await M.recordIsWhole(person, lines.filter((_, i) => i !== 1)), false, 'a missing line');
  ok('the record shows a changed, a missing and a cut line');

  const read = (path) => readFile(join(root, 'src', path), 'utf8');
  assert.ok(!/useTrial/.test(await read('app/recovery/Watch.tsx')), 'the warning must not hang on a switch');
  assert.ok(/<RecoveryWatch who=\{who\} \/>/.test(await read('app/shell/WorkspaceFrame.tsx')));
  ok('the warning hangs on no switch');
  const watch = await read('app/recovery/Watch.tsx');
  assert.ok(watch.indexOf('if (request !== null && request.id !== stopped?.id) return') > 0 && watch.indexOf('if (request !== null') < watch.indexOf('if (stopped !== null)') && watch.indexOf('if (stopped !== null)') < watch.indexOf('if (back) return'));
  for (const frame of ['Frame', 'LearnerShell', 'WorkspaceFrame']) assert.match(await read(`app/shell/${frame}.tsx`), /<RecoveryWatch who=/);
  assert.match(await read('app/cogita/classes/classModel.ts'), /'pomocnicy'/);
  ok('an open request is shown before everything else, in every frame of somebody signed in');
  assert.match(await read('app/recovery/Helpers.tsx'), /useState\(digits\.slice\(0, DIGITS - 4\)\)/);
  ok('after a QR code the last four digits are still typed by hand');
  for (const [lang, word] of [['en', /your helpers/i], ['de', /Helfer/], ['pl', /pomocni/]]) {
    const account = JSON.parse(await read(`locales/${lang}/account.json`)), seats = JSON.parse(await read(`locales/${lang}/seats.json`));
    for (const text of [account.security.point.lost, seats.noWay.you, seats.keep.nobody]) assert.match(text, word);
  }
  ok('the texts about a lost password name the helpers, in all three languages');
} finally { await rm(dir, { recursive: true, force: true }); }
console.log('app-recovery-check: ok');
