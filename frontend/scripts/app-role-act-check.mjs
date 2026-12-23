/**
 * 2026-12-23 — Phase 0 (P0.2, PEOPLE-AND-GROUPS.md §14.2): A SIGNED ROLE ACT, measured without browser or service.
 *
 *   1. The bytes: roleAct.ts gives exactly the canonical text of fixtures/role-act-vectors.json — the same file
 *      backend/Api.Tests/RoleActChecks.cs checks against Kernel/RoleActRecord.cs. Ids are written small,
 *      whatever came in.
 *   2. The subjects: the same strings as Roles.ActSubject.
 *   3. Who signs: actSigner takes the first signer the ring leads; without one, signAct refuses and mayAct is false.
 *   4. Both signatures verify over the same bytes; a changed field does not.
 *   5. The header form for DELETE/GET is base64url JSON and reads back as the act.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-role-act-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { actValue, actSubject, actSigner, mayAct, signAct, actHeader, ACT_HEADER } from '${app}roles/roleAct';
export { serialize } from '${app}core/canonical';
export { fromBase64Url, toBase64Url } from '${app}core/crypto';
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
/* Ein BroadcastChannel hielte den Lauf offen (core/ zieht ihn mit) — wie in den anderen Prüfungen abschalten. */
const broadcastChannel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = undefined;
const vectors = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/role-act-vectors.json'), 'utf8'));

try {
  const m = await import(pathToFileURL(out).href);

  /* 1 — the bytes */
  for (const r of vectors.records) {
    assert.equal(m.serialize(m.actValue(r)), r.canonical, `canonical bytes of ${r.act}`);
    const loud = { ...r, roleId: r.roleId.toUpperCase(), signerRoleId: r.signerRoleId.toUpperCase(), byRoleId: r.byRoleId.toUpperCase() };
    assert.equal(m.serialize(m.actValue(loud)), r.canonical, `canonical bytes of ${r.act}, ids given in capitals`);
  }
  ok(`${vectors.records.length} records: the same canonical text as Kernel/RoleActRecord.cs`);

  /* 2 — the subjects */
  const s = vectors.subjects;
  const id = (n) => `0a1b2c3d-0000-4000-8000-00000000000${n}`;
  assert.equal(await m.actSubject.name(s.nameSealed), s.name, 'name subject');
  assert.equal(m.actSubject.kind('group'), s.kind, 'kind subject');
  assert.equal(m.actSubject.add(id(2).toUpperCase(), 'holds', id(5)), s.add, 'add subject (ids small)');
  assert.equal(m.actSubject.drop(id(2)), s.drop, 'drop subject without a kind');
  assert.equal(m.actSubject.drop(id(2), 'read'), s.dropRead, 'drop subject with a kind');
  assert.equal(m.actSubject.invite(id(6)), s.invite, 'invite subject');
  assert.equal(m.actSubject.revokeInvite(id(6), true), s.revokeInvite, 'revoke-invite subject');
  assert.equal(m.actSubject.revoke, s.revoke, 'revoke subject');
  assert.equal(m.actSubject.list, s.list, 'list subject');
  ok('subjects: the same strings as Roles.ActSubject');

  /* 3 + 4 — who signs, and both signatures */
  const pair = async () => {
    const k = await crypto.subtle.generateKey(
      { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    return { pkcs8: new Uint8Array(await crypto.subtle.exportKey('pkcs8', k.privateKey)), pub: k.publicKey };
  };
  const role = id(1), creator = id(3), root = id(4), link = id(7);
  const keys = { [creator]: await pair(), [root]: await pair() };
  const ring = (signs, roleSigners) => ({
    maySign: (r) => signs.includes(r),
    signKey: async (r) => { if (!signs.includes(r)) throw new Error(`no key ${r}`); return keys[r].pkcs8; },
    root: () => (signs.includes(root) ? root : null),
    roleOf: (r) => (roleSigners[r] ? { actSigners: roleSigners[r] } : undefined)
  });

  const leader = ring([creator, root], { [link]: [creator, role] });
  assert.equal(m.actSigner(leader, link), creator, 'a link role: its creator signs');
  assert.equal(m.actSigner(leader, role), null, 'the plain role: only the role itself, which this ring does not lead');
  assert.equal(m.mayAct(leader, link), true, 'mayAct: yes for the link');
  assert.equal(m.mayAct(leader, role), false, 'mayAct: no for the role');
  assert.equal(m.actSigner(leader, role, link), creator, 'dropping: the signers of the role OR of the holder');

  const redeemer = ring([root], { [link]: [creator, role] });
  assert.equal(m.mayAct(redeemer, link), false, 'a redeemer holds the link but signs nothing for it');
  await assert.rejects(() => m.signAct(redeemer, 'revoke', link, 'revoke'), 'signAct refuses without a signer');
  assert.equal(m.mayAct(ring([creator], { [link]: [creator] }), link), false, 'mayAct: no without an account root');
  ok('who signs: the first signer the ring leads; none → refused before asking the service');

  const act = await m.signAct(leader, 'drop-holder', link, m.actSubject.drop(id(2)), [link]);
  const bytes = new TextEncoder().encode(m.serialize(m.actValue(act)));
  const verify = (pub, sig, data) => crypto.subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, pub, m.fromBase64Url(sig), data);
  assert.equal(act.signerRoleId, creator, 'signed as the creator');
  assert.equal(act.byRoleId, root, 'and by the account root');
  assert.ok(Math.abs(act.at - Date.now() / 1000) < 5, 'at: seconds, now');
  assert.ok(await verify(keys[creator].pub, act.signature, bytes), 'the role signature verifies');
  assert.ok(await verify(keys[root].pub, act.bySignature, bytes), 'the account signature verifies over the same bytes');
  const other = new TextEncoder().encode(m.serialize(m.actValue({ ...act, subject: m.actSubject.drop(id(8)) })));
  assert.equal(await verify(keys[creator].pub, act.signature, other), false, 'another subject: the signature does not fit');
  ok('both signatures over the same bytes; a changed subject breaks them');

  /* 5 — the header */
  const header = m.actHeader(act);
  assert.deepEqual(Object.keys(header), [m.ACT_HEADER], 'one header, X-Role-Act');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(m.fromBase64Url(header[m.ACT_HEADER]))), act, 'the header reads back as the act');
  ok('header: base64url JSON of the act');
} finally {
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(workspace, { recursive: true, force: true });
}
console.log('app-role-act-check: all passed');
process.exit(0);
