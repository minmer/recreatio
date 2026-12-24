/**
 * 2026-12-24 — Phase 1, part 1 (PEOPLE-AND-GROUPS.md §15): A SIGNED CHANGE, measured without browser or service.
 *
 *   1. The bytes: roles/change.ts gives exactly the canonical text of fixtures/change-vectors.json — the same file
 *      backend/Api.Tests/ChangeChecks.cs checks against Kernel/ChangeRecord.cs; ids are written small; the body hash
 *      is SHA-256 over the UTF-8 bytes of the body.
 *   2. Chat messages: versionValue without a person is version 1, unchanged; with a person version 2 (Kernel
 *      MessageVersionRecord.RecordVersion = 2).
 *   3. The signature verifies over the bytes; another body does not.
 *   4. changeCall: asks for the role, signs, sends the header with exactly the body; on 409 change-role it signs once
 *      more with the role the service names; without a role from the service it sends without a header.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { webcrypto } from 'node:crypto';

globalThis.crypto ??= webcrypto;
const workspace = await mkdtemp(join(tmpdir(), 'app-change-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { changeValue, changeThing, bodyHash, signChange, changeHeader, changeCall, CHANGE_HEADER } from '${app}roles/change';
export { versionValue } from '${app}chat/chat';
export { serialize } from '${app}core/canonical';
export { fromBase64Url, sha256Bytes } from '${app}core/crypto';
`);

const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }
});

const ok = (what) => console.log(`  ok  ${what}`);
const broadcastChannel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = undefined;
const realFetch = globalThis.fetch;
const vectors = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/change-vectors.json'), 'utf8'));

try {
  const m = await import(pathToFileURL(out).href);

  /* 1 — the bytes */
  for (const r of vectors.changes) {
    assert.equal(await m.bodyHash(r.bodyText), r.body, `body hash of ${r.act}`);
    assert.equal(m.serialize(m.changeValue(r)), r.canonical, `canonical bytes of ${r.act}`);
    const loud = { ...r, roleId: r.roleId.toUpperCase(), byRoleId: r.byRoleId.toUpperCase(), personId: r.personId?.toUpperCase() ?? null };
    assert.equal(m.serialize(m.changeValue(loud)), r.canonical, `canonical bytes of ${r.act}, ids given in capitals`);
  }
  assert.equal(m.changeThing.page('/Zz-Vectors/Strona/'), 'page:zz-vectors/strona', 'the page thing: the path as the service writes it');
  assert.equal(m.changeThing.module('0A1B2C3D-0000-4000-8000-000000000009'), 'module:0a1b2c3d-0000-4000-8000-000000000009', 'the module thing: the id small');
  ok(`${vectors.changes.length} changes: the same canonical text as Kernel/ChangeRecord.cs, the body hash over UTF-8 bytes`);

  /* 2 — chat messages, version 1 and 2 */
  for (const r of vectors.messages) {
    const bodyHashBytes = await m.sha256Bytes(m.fromBase64Url(r.sealedBody));
    assert.equal(m.serialize(m.versionValue({ messageId: r.messageId, authorRoleId: r.authorRoleId, bodyHash: bodyHashBytes, createdAt: r.createdAt, version: r.version, personId: r.personId })),
      r.canonical, `message record, ${r.personId === null ? 'version 1' : 'version 2'}`);
  }
  const v1 = vectors.messages[0];
  assert.equal(m.serialize(m.versionValue({ messageId: v1.messageId, authorRoleId: v1.authorRoleId, bodyHash: await m.sha256Bytes(m.fromBase64Url(v1.sealedBody)), createdAt: v1.createdAt })),
    v1.canonical, 'without a person (an old caller): version 1, as before');
  ok('messages: version 1 unchanged, version 2 with the person inside');

  /* 3 — the signature */
  const k = await crypto.subtle.generateKey(
    { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', k.privateKey));
  const root = '0a1b2c3d-0000-4000-8000-000000000004';
  const signer = { root: () => root, signKey: async (r) => { if (r !== root) throw new Error('only the root signs'); return pkcs8; } };
  const body = JSON.stringify({ mode: 'page', theme: null });
  const proof = await m.signChange(signer, 'page-look', 'page:zz-vectors/strona', '0a1b2c3d-0000-4000-8000-000000000001', '0a1b2c3d-0000-4000-8000-000000000002', body);
  const bytes = (p) => new TextEncoder().encode(m.serialize(m.changeValue(p)));
  const verify = (sig, data) => crypto.subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, k.publicKey, m.fromBase64Url(sig), data);
  assert.equal(proof.byRoleId, root, 'signed by the account root');
  assert.equal(proof.body, await m.bodyHash(body), 'the body hash of exactly this body');
  assert.ok(await verify(proof.signature, bytes(proof)), 'the signature verifies over the canonical bytes');
  assert.equal(await verify(proof.signature, bytes({ ...proof, body: await m.bodyHash(body + ' ') })), false, 'another body: the signature does not fit');
  assert.equal(await verify(proof.signature, bytes({ ...proof, roleId: root })), false, 'another role: the signature does not fit');
  const header = m.changeHeader(proof);
  assert.deepEqual(Object.keys(header), [m.CHANGE_HEADER], 'one header, X-Change');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(m.fromBase64Url(header[m.CHANGE_HEADER]))), proof, 'the header reads back as the proof');
  ok('signature: over the canonical bytes; a changed body or role breaks it; the header is base64url JSON');

  /* 4 — changeCall against a pretend service */
  const seen = [];
  let roleNow = 'role-one';
  let refuseOnce = true;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    seen.push({ url: u, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body });
    const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.includes('/workspace/change/role')) {
      if (u.includes('module%3Agone')) return json(404, { error: 'Tego modułu nie ma.' });
      return json(200, { thing: 'page:zz-vectors/strona', roleId: roleNow, persons: ['person-one'] });
    }
    if (u.includes('/workspace/page-look/')) {
      const got = JSON.parse(new TextDecoder().decode(m.fromBase64Url(init.headers[m.CHANGE_HEADER])));
      if (refuseOnce) { refuseOnce = false; roleNow = 'role-two'; return json(409, { error: 'inna rola', code: 'change-role', roleId: 'role-two' }); }
      return json(200, { saved: true, roleId: got.roleId, body: got.body, personId: got.personId });
    }
    if (u.includes('/workspace/module/gone')) return json(200, { removed: true, header: init.headers[m.CHANGE_HEADER] ?? null });
    return json(404, { error: 'unknown' });
  };

  const done = await m.changeCall('page:zz-vectors/strona', 'page-look', '/workspace/page-look/zz-vectors/strona',
    { method: 'PUT', body }, { signer });
  assert.equal(done.roleId, 'role-two', 'after 409 change-role: signed again with the role the service named');
  assert.equal(done.body, await m.bodyHash(body), 'the body hash of exactly the body that went out');
  assert.equal(done.personId, 'person-one', 'as the first person the service names');
  const puts = seen.filter((s) => s.method === 'PUT');
  assert.equal(puts.length, 2, 'one refused, one accepted — not more');
  assert.ok(puts.every((s) => s.body === body), 'the same body both times');
  ok('changeCall: asks for the role, signs, and on 409 change-role signs once more with the named role');

  const gone = await m.changeCall('module:gone', 'module-remove', '/workspace/module/gone', { method: 'DELETE' }, { signer });
  assert.equal(gone.header, null, 'no role from the service: sent without a header (the service decides)');
  ok('changeCall: without a role from the service the change goes out unsigned');
} finally {
  globalThis.fetch = realFetch;
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(workspace, { recursive: true, force: true });
}
console.log('app-change-check: all passed');
process.exit(0);
