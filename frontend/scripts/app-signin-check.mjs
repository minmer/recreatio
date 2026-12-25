/**
 * 2026-12-25 (0154) — SIGNING IN WITHOUT GIVING THE KEY AWAY. The real browser code (`core/session.ts`, `keys.ts`,
 * `kept.ts`, `keyring.ts`, `away.ts`) against a stand-in for the service that keeps what the real one keeps and RECORDS
 * every request.
 *
 *   1. own keys     register, sign in, keep me signed in, unlock (confirm with the password), delete — then every value
 *                   that went out (and everything the stand-in stored) is tried on the envelope of the master key: raw,
 *                   as OwnKey, as PasswordKey. Every try must fail.
 *   2. first way    the same steps with the switch off: the same tries MUST open `master_key_sealed` — otherwise 1 proves
 *                   nothing.
 *   3. the move     a first-way account, the switch names it: the next sign-in with the password moves it; both envelopes
 *                   hold the same master key; after the move nothing that goes out opens either envelope.
 *   4. two devices  move at the same moment: one wins, the other takes over what stands (409) and opens it.
 *   5. a broken move  the first way stays, nothing is stored, the next sign-in moves.
 *   6. the mark     a device that signed in with own keys refuses to send a PasswordKey for that name.
 *   7. kept         the kept envelope holds 0x02 ‖ OwnKey; a new tab opens the master key from it.
 *   8. tabs         a new tab borrows the key with its way; a question of an older version gets no OwnKey.
 *   9. away         a phone that was offline during the move signs in on the device, opens the same copies, and after
 *                   the network is back keeps the own keys too.
 *  10. gap 2        a grant opened through RSA gets a second envelope (sealed, opened, compared); next time it opens
 *                   without RSA; a broken second envelope is replaced while RSA is there; epochs alike.
 *
 *   node scripts/app-signin-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { createHash, webcrypto } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-signin-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const API = 'http://signin.test';

/* -- A device: localStorage and IndexedDB ------------------------------------------------------------------------------------- */
let disk = null;
const newDevice = () => ({ local: new Map(), idb: new Map() });
const use = (device) => { disk = device; globalThis.__idb = device.idb; };
globalThis.localStorage = {
  getItem: (k) => disk.local.get(k) ?? null, setItem: (k, v) => { disk.local.set(k, String(v)); }, removeItem: (k) => { disk.local.delete(k); },
  key: (i) => [...disk.local.keys()][i] ?? null, get length() { return disk.local.size; }, clear: () => disk.local.clear()
};
const RealChannel = globalThis.BroadcastChannel;
const channels = [];
globalThis.BroadcastChannel = class extends RealChannel { constructor(name) { super(name); channels.push(this); } };

const stub = join(workspace, 'idb.ts').replace(/\\/g, '/');
await writeFile(stub, `
export const STORES = ['library', 'outbox', 'progress', 'offline'] as const;
export const COPY_STORES = ['copies', 'copyIndex', 'files'] as const;
const disk = (): Map<string, unknown> => (globalThis as unknown as { __idb: Map<string, unknown> }).__idb;
const at = (s: string, key: string) => s + '|' + key;
export const idbGet = async <T>(s: string, key: string): Promise<T | null> => (disk().has(at(s, key)) ? structuredClone(disk().get(at(s, key))) as T : null);
export async function idbPut(s: string, key: string, value: unknown): Promise<boolean> { disk().set(at(s, key), structuredClone(value)); return true; }
export async function idbDelete(s: string, key: string): Promise<void> { disk().delete(at(s, key)); }
export async function idbKeys(s: string, prefix = ''): Promise<string[]> { return [...disk().keys()].filter((k) => k.startsWith(at(s, prefix))).map((k) => k.slice(s.length + 1)); }
export async function idbClear(s: string): Promise<void> { for (const k of [...disk().keys()]) if (k.startsWith(s + '|')) disk().delete(k); }
export async function idbForget(...all: readonly string[]): Promise<void> { for (const s of all) await idbClear(s); }
`);
const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export * as S from '${app}core/session';
export * as K from '${app}core/keys';
export * as C from '${app}core/crypto';
export * as KEPT from '${app}core/kept';
export * as RING from '${app}core/keyring';
export * as AWAY from '${app}core/away';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: true, VITE_APP_API: API }) },
  loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  plugins: [{ name: 'idb-stub', setup(b) { b.onResolve({ filter: /[\\/]idb$/ }, () => ({ path: stub })); } }]
});
let tabs = 0;
const newTab = () => import(`${pathToFileURL(join(workspace, 'entry.mjs')).href}?tab=${tabs += 1}`);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const M = await newTab();
const { C, K } = M;
const b64 = C.toBase64Url;
const unb64 = C.fromBase64Url;
const rnd = (n) => webcrypto.getRandomValues(new Uint8Array(n));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const masterAad = (id) => C.aad('kernel', 'account', id, C.Field.AccountMasterKey, 1);
const ownAad = (id) => C.aad('kernel', 'account', id, C.Field.AccountOwnMaster, 1);

/* -- The stand-in ------------------------------------------------------------------------------------------------------------- */
const service = {
  accounts: new Map(),       // loginId -> the row
  hulls: new Map(),          // accountId|deviceId -> sealed
  session: null,             // accountId (one cookie jar)
  allow: new Set(),          // the switch: login names
  sent: [],                  // every request: { path, body }
  breakMove: null,           // 'network' | 500 | null
  pair: null,                // two moves held until both arrived (section 4)
  firstOnly: false           // the salt answer offers only the first way (a "downgrade")
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const rowOf = (accountId) => [...service.accounts.values()].find((a) => a.accountId === accountId) ?? null;
const reply = (a) => ({
  accountId: a.accountId, loginId: a.loginId,
  masterKeySealed: a.masterKeySealed ?? null, ownMasterSealed: a.ownMasterSealed ?? null, ownKeys: a.ownMasterSealed != null,
  mayMove: a.ownMasterSealed == null && a.masterKeySealed != null && service.allow.has(a.loginId), keyKeeping: a.keyKeeping
});
const decoy = (name) => createHash('sha256').update(`decoy:${name}`).digest().subarray(0, 16);

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.origin !== API) throw new Error(`refused: ${url.href}`);
  const method = init.method ?? 'GET';
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  service.sent.push({ path: `${method} ${url.pathname}${url.search}`, body });
  const me = service.session === null ? null : rowOf(service.session);

  if (url.pathname === '/auth/salt') {
    const name = url.searchParams.get('loginId').trim().toLowerCase();
    const a = service.accounts.get(name);
    return json({
      passwordSaltBase64Url: a?.passwordSalt ?? b64(decoy(name)),
      ownSaltBase64Url: service.firstOnly ? null : a?.ownSalt ?? null,
      ownAllowed: !service.firstOnly && service.allow.has(name)
    });
  }
  if (url.pathname === '/auth/register') {
    const name = body.loginId.trim().toLowerCase();
    if (service.accounts.has(name)) return json({ error: 'taken' }, 409);
    let a;
    if (body.signInKeyBase64Url !== undefined) {
      if (!service.allow.has(name)) return json({ error: 'off' }, 403);
      a = { accountId: body.accountId, loginId: name, ownSalt: body.ownSaltBase64Url, ownVerifier: hash(unb64(body.signInKeyBase64Url)),
        ownMasterSealed: body.ownMasterSealedBase64Url, root: body.root, keyKeeping: 'kept' };
    } else {
      /* What the real service does the first way: it makes the master key and seals it under the PasswordKey. */
      const accountId = `0${service.accounts.size + 1}a00000-0000-7000-8000-000000000000`;
      const master = rnd(32);
      a = { accountId, loginId: name, passwordSalt: body.passwordSaltBase64Url, verifier: hash(unb64(body.passwordKeyBase64Url)),
        masterKeySealed: b64(await C.seal(unb64(body.passwordKeyBase64Url), masterAad(accountId), master)), keyKeeping: 'kept' };
    }
    service.accounts.set(name, a);
    service.session = a.accountId;
    return json(reply(a));
  }
  if (url.pathname === '/auth/login') {
    const a = service.accounts.get(body.loginId.trim().toLowerCase());
    const ok = a !== undefined && (body.signInKeyBase64Url !== undefined
      ? a.ownVerifier !== undefined && hash(unb64(body.signInKeyBase64Url)) === a.ownVerifier
      : a.verifier !== undefined && hash(unb64(body.passwordKeyBase64Url)) === a.verifier);
    if (!ok) return json({ error: 'no' }, 401);
    service.session = a.accountId;
    return json(reply(a));
  }
  if (url.pathname === '/auth/own-keys') {
    if (me === null) return json({ error: 'no session' }, 401);
    if (service.breakMove === 'network') throw new TypeError('offline');
    if (service.breakMove === 500) return new Response('down', { status: 500 });
    if (service.pair !== null) { service.pair.arrived += 1; if (service.pair.arrived === 2) service.pair.open(); await service.pair.both; }
    if (!service.allow.has(me.loginId)) return json({ error: 'off' }, 403);
    if (hash(unb64(body.passwordKeyBase64Url)) !== me.verifier) return json({ error: 'no' }, 401);
    if (me.ownVerifier !== undefined) return json({ error: 'moved', ownSaltBase64Url: me.ownSalt, ownMasterSealed: me.ownMasterSealed }, 409);
    Object.assign(me, { ownSalt: body.ownSaltBase64Url, ownVerifier: hash(unb64(body.signInKeyBase64Url)), ownMasterSealed: body.ownMasterSealedBase64Url });
    return json(reply(me));
  }
  if (url.pathname === '/session') return me === null ? json({ error: 'no' }, 401) : json(reply(me));
  if (url.pathname === '/workspace/key') {
    if (me === null) return json({ error: 'no' }, 401);
    if (method === 'POST') { service.hulls.set(`${me.accountId}|${body.deviceId}`, body.sealed); return json({ ok: true }); }
    const slot = `${me.accountId}|${url.searchParams.get('device')}`;
    if (method === 'DELETE') { service.hulls.delete(slot); return json({ ok: true }); }
    const sealed = service.hulls.get(slot);
    return sealed === undefined ? json({ error: 'none' }, 404) : json({ sealed });
  }
  if (url.pathname === '/auth/account/delete') {
    if (me === null) return json({ error: 'no' }, 401);
    const ok = body.signInKeyBase64Url !== undefined
      ? me.ownVerifier !== undefined && hash(unb64(body.signInKeyBase64Url)) === me.ownVerifier
      : me.verifier !== undefined && hash(unb64(body.passwordKeyBase64Url)) === me.verifier;
    if (!ok) return json({ error: 'no' }, 403);
    service.accounts.delete(me.loginId);
    service.session = null;
    return json({ ok: true });
  }
  if (url.pathname === '/auth/logout') { service.session = null; return json({ ok: true }); }
  return json({ error: 'none' }, 404);
};

/* -- The tries ---------------------------------------------------------------------------------------------------------------- */
/** Every byte string in what was sent and what the stand-in stored: decoded base64url values, and every 32-byte window of them. */
function candidates(values) {
  const out = new Map();
  const add = (bytes) => { if (bytes.length >= 32) out.set(Buffer.from(bytes).toString('hex'), bytes); };
  const walk = (v) => {
    if (typeof v === 'string') {
      if (/^[A-Za-z0-9_-]{22,}$/.test(v)) {
        let bytes = null;
        try { bytes = unb64(v); } catch { /* not base64url */ }
        if (bytes !== null) {
          const last = bytes.length <= 256 ? bytes.length - 32 : 64;
          for (let at = 0; at <= last && at + 32 <= bytes.length; at += 1) add(bytes.slice(at, at + 32));
        }
      }
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v !== null && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(values);
  return [...out.values()];
}

/** Can any of them open this envelope — as the key itself, as an OwnKey, or as a PasswordKey of the first way? */
async function opens(accountId, sealed, tries) {
  if (sealed == null) return false;
  const blob = unb64(sealed);
  for (const c of tries) {
    for (const a of [ownAad(accountId), masterAad(accountId)]) {
      try { await C.open(c, a, blob); return true; } catch { /* no */ }
    }
    try { await K.openOwnMaster(accountId, c, sealed); return true; } catch { /* no */ }
    try { await C.open(await C.derive(c, K.SIGN_IN_INFO, 32), ownAad(accountId), blob); return true; } catch { /* no */ }
  }
  return false;
}

const PASSWORD = 'correct horse battery staple';
const steps = async (T, name, { register = true } = {}) => {
  const who = register ? await T.S.register(name, PASSWORD) : await T.S.signIn(name, PASSWORD);
  await T.S.signOut();
  const again = await T.S.signIn(name, PASSWORD);
  await T.S.keepHeldKey(again);
  await T.S.unlock(again, PASSWORD);
  return { who, again };
};

try {
  /* The vector both sides use (Api.Tests OwnKeysSignInChecks): OwnKey 32 × 0x07. */
  check('0 the labels: SignInKey of 32 × 0x07', b64(await K.signInKeyOf(new Uint8Array(32).fill(7))), 'lXSzzsNTM3M7Nlm5nZ6QmYjy0Iwj0THponzaov64VFI');
  check('0 the labels: the envelopes (as Kernel/Aad.cs names them)', [C.aadText(ownAad('x')), C.aadText(K.heldEpochAad('a', 3)),
    C.aadText(C.aad('kernel', 'role_grant', 'g', C.Field.RoleGrantHeld, 1)), C.aadText(C.aad('kernel', 'role_grant', 'g', C.Field.RoleGrantSignHeld, 1))],
  ['kernel:account:x:own_master:1', 'keys:area_epoch:a:grant_held:3', 'kernel:role_grant:g:grant_held:1', 'kernel:role_grant:g:grant_sign_held:1']);

  /* ══ 1. Own keys ══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const D = newDevice(); use(D);
    service.allow = new Set(['anna']);
    service.sent = [];
    const T = await newTab();
    const { who } = await steps(T, 'Anna');
    const row = service.accounts.get('anna');
    check('1 registered with own keys: no first way, the root made in the browser', [who.ownKeys, who.masterKeySealed, row.passwordSalt === undefined, typeof row.root?.wrapPublicKeyBase64Url], [true, null, true, 'string']);
    const kept = [...service.hulls.values()];
    await T.S.deleteAccount(who, 'anna', PASSWORD);
    const tries = candidates([service.sent, row, kept]);
    check('1 what went out was recorded (register, sign in, keep, unlock, delete)',
      ['POST /auth/register', 'POST /auth/login', 'POST /workspace/key', 'POST /auth/account/delete'].every((p) => service.sent.some((s) => s.path === p)), true);
    check('1 nothing that went out or was stored opens the master key', [tries.length > 10, await opens(row.accountId, row.ownMasterSealed, tries)], [true, false]);
    check('1 no PasswordKey ever went out', service.sent.some((s) => s.body !== null && 'passwordKeyBase64Url' in s.body), false);
    check('1 the account is gone', service.accounts.has('anna'), false);
  }

  /* ══ 2. The first way (the check must be able to fail) ════════════════════════════════════════════════════════════════════ */
  {
    const D = newDevice(); use(D);
    service.allow = new Set();
    service.sent = [];
    const T = await newTab();
    const { who } = await steps(T, 'Ben');
    const row = service.accounts.get('ben');
    const kept = [...service.hulls.values()];
    await T.S.deleteAccount(who, 'ben', PASSWORD);
    const tries = candidates([service.sent, row, kept]);
    check('2 the first way: what went out DOES open the master key (the check above can fail)', await opens(row.accountId, row.masterKeySealed, tries), true);
  }

  /* ══ 3. The move ══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const D = newDevice(); use(D);
    service.allow = new Set();
    const T = await newTab();
    await T.S.register('carl', PASSWORD);
    await T.S.signOut();
    service.allow = new Set(['carl']);
    const who = await T.S.signIn('carl', PASSWORD);
    const row = service.accounts.get('carl');
    const held = T.S.heldKeyOf('carl');
    const viaOwn = await K.openOwnMaster(row.accountId, held.key, row.ownMasterSealed);
    check('3 the sign-in with the password moved the account', [who.ownKeys, who.mayMove, held.way, typeof row.ownSalt], [true, false, 'own', 'string']);
    /* The stand-in knows the PasswordKey of this sign-in (level A): with it, the first envelope — the same master. */
    const proof = service.sent.filter((s) => s.path === 'POST /auth/own-keys').at(-1).body.passwordKeyBase64Url;
    const viaFirst = await C.open(unb64(proof), masterAad(row.accountId), unb64(row.masterKeySealed));
    check('3 both envelopes hold the same master key', Buffer.from(viaOwn).equals(Buffer.from(viaFirst)), true);
    service.sent = [];
    await T.S.signOut();
    const after = await T.S.signIn('carl', PASSWORD);
    await T.S.unlock(after, PASSWORD);
    await T.S.keepHeldKey(after);
    const tries = candidates([service.sent, [...service.hulls.values()]]);
    check('3 after the move nothing that goes out opens either envelope',
      [await opens(row.accountId, row.ownMasterSealed, tries), await opens(row.accountId, row.masterKeySealed, tries)], [false, false]);
    check('3 … and no PasswordKey goes out any more', service.sent.some((s) => s.body !== null && 'passwordKeyBase64Url' in s.body), false);
    check('3 the device marks the name', D.local.get('recreatio:own-keys:carl'), '1');
  }

  /* ══ 4. Two devices move at the same moment ═══════════════════════════════════════════════════════════════════════════════ */
  {
    service.allow = new Set();
    const D = newDevice(); use(D);
    const A = await newTab();
    await A.S.register('dora', PASSWORD);
    service.accounts.get('dora').keyKeeping = 'tab';
    await A.S.signOut();
    service.allow = new Set(['dora']);
    const B = await newTab();
    service.sent = [];
    let open = () => undefined;
    service.pair = { arrived: 0, both: new Promise((r) => { open = r; }), open: () => open() };
    const [wa, wb] = await Promise.all([A.S.signIn('dora', PASSWORD), B.S.signIn('dora', PASSWORD)]);
    service.pair = null;
    const row = service.accounts.get('dora');
    const ka = A.S.heldKeyOf('dora');
    const kb = B.S.heldKeyOf('dora');
    const moves = service.sent.filter((s) => s.path === 'POST /auth/own-keys').length;
    check('4 both moved, one of them second (409)', [ka.way, kb.way, wa.ownKeys && wb.ownKeys, moves], ['own', 'own', true, 2]);
    const ma = await K.openOwnMaster(row.accountId, ka.key, row.ownMasterSealed);
    const mb = await K.openOwnMaster(row.accountId, kb.key, row.ownMasterSealed);
    check('4 … and both open what stands: the same master key', Buffer.from(ma).equals(Buffer.from(mb)), true);
  }

  /* ══ 5. A broken move ═════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    service.allow = new Set();
    const D = newDevice(); use(D);
    const T = await newTab();
    await T.S.register('emil', PASSWORD);
    await T.S.signOut();
    service.allow = new Set(['emil']);
    for (const broken of ['network', 500]) {
      service.breakMove = broken;
      const who = await T.S.signIn('emil', PASSWORD);
      const row = service.accounts.get('emil');
      const master = await T.S.masterKeyFor(who);
      check(`5 the move breaks (${broken}): signed in the first way, nothing stored`, [T.S.heldKeyOf('emil').way, row.ownSalt === undefined, master?.length], ['first', true, 32]);
      await T.S.signOut();
    }
    service.breakMove = null;
    const who = await T.S.signIn('emil', PASSWORD);
    check('5 … the next sign-in moves', [who.ownKeys, T.S.heldKeyOf('emil').way], [true, 'own']);
  }

  /* ══ 6. The mark ══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const D = newDevice(); use(D);
    service.allow = new Set(['fila']);
    const T = await newTab();
    await T.S.register('fila', PASSWORD);
    await T.S.signOut();
    service.firstOnly = true;
    service.sent = [];
    const refused = await T.S.signIn('fila', PASSWORD).then(() => 'signed in', (e) => e.message);
    service.firstOnly = false;
    check('6 a device that knows the name with own keys refuses the old way', [refused === JSON.parse(await readFile('src/locales/en/core.json', 'utf8')).session.ownExpected, service.sent.some((s) => s.path === 'POST /auth/login')], [true, false]);
  }

  /* ══ 7. Kept ══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const D = newDevice(); use(D);
    service.allow = new Set(['gosia']);
    const T = await newTab();
    const who = await T.S.register('gosia', PASSWORD);
    const on = await M.KEPT.knownDevice();
    const sealed = service.hulls.get(`${who.accountId}|${on.id}`);
    const inner = await C.open(on.key, C.aad('kernel', 'account_key', who.accountId, C.Field.AccountKeptKey, 1), unb64(sealed));
    check('7 the kept envelope holds 0x02 ‖ OwnKey', [inner.length, inner[0], Buffer.from(inner.slice(1)).equals(Buffer.from(T.S.heldKeyOf('gosia').key))], [33, 2, true]);
    const opened = await M.KEPT.openKept(who.accountId, on, sealed);
    check('7 … and opens to the own way', opened.way, 'own');
    /* A new tab on the same device, without a tab to ask: the key comes from the kept envelope. */
    globalThis.BroadcastChannel = undefined;
    const N = await newTab();
    const master = await N.S.masterKeyFor(who);
    globalThis.BroadcastChannel = class extends RealChannel { constructor(name) { super(name); channels.push(this); } };
    const mine = await K.openOwnMaster(who.accountId, T.S.heldKeyOf('gosia').key, who.ownMasterSealed);
    check('7 a new tab opens the master key from the kept envelope', master !== null && Buffer.from(master).equals(Buffer.from(mine)), true);
    const first = await M.KEPT.openKept(who.accountId, on, b64(await C.seal(on.key, C.aad('kernel', 'account_key', who.accountId, C.Field.AccountKeptKey, 1), rnd(32))));
    check('7 a 32-byte envelope (older version) is the first way', first.way, 'first');
  }

  /* ══ 8. Tabs ══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const D = newDevice(); use(D);
    service.allow = new Set(['hela']);
    const T = await newTab();
    await T.S.register('hela', PASSWORD);
    const N = await newTab();
    const got = await N.RING.borrow('hela');
    check('8 a new tab borrows the key with its way', [got?.way, got !== null && Buffer.from(got.key).equals(Buffer.from(T.S.heldKeyOf('hela').key))], ['own', true]);
    /* An older version asks without `ways`: no answer, an OwnKey would be taken for a PasswordKey. */
    const old = new RealChannel('recreatio:keyring:v1');
    const answers = [];
    old.onmessage = (e) => { if (e.data?.kind === 'give') answers.push(e.data); };
    old.postMessage({ kind: 'ask', loginId: 'hela', nonce: 'old-1' });
    await new Promise((r) => setTimeout(r, 300));
    check('8 a question of an older version gets no OwnKey', answers.length, 0);
    /* … and an older version's answer (no `way`) is the first way. */
    old.onmessage = (e) => { if (e.data?.kind === 'ask') old.postMessage({ kind: 'give', loginId: 'old', nonce: e.data.nonce, key: new Uint8Array(32).fill(9) }); };
    const fromOld = await N.RING.borrow('old');
    check('8 an older version\u2019s answer is the first way', fromOld?.way, 'first');
    old.close();
  }

  /* ══ 9. Away: a phone that was offline during the move ════════════════════════════════════════════════════════════════════ */
  {
    service.allow = new Set();
    const phone = newDevice(); use(phone);
    const P = await newTab();
    const who = await P.S.register('ira', PASSWORD);
    await P.AWAY.setWantsAway(who, true);
    const before = await P.AWAY.awayKeyOf(who);
    await P.S.signOut();
    /* The laptop moves the account while the phone is away. */
    const laptop = newDevice(); use(laptop);
    service.allow = new Set(['ira']);
    const L = await newTab();
    const moved = await L.S.signIn('ira', PASSWORD);
    const onLaptop = await L.AWAY.awayKeyOf(moved);
    check('9 the laptop moved it', moved.ownKeys, true);
    /* The phone, offline: it signs in on the device the first way and opens the same copies. */
    use(phone);
    const Q = await newTab();
    const away = await Q.AWAY.signInAway('ira', PASSWORD);
    check('9 offline on the phone: the copy key is the same as before and as on the laptop',
      [Buffer.from(away.key).equals(Buffer.from(before)), Buffer.from(away.key).equals(Buffer.from(onLaptop))], [true, true]);
    /* The network is back: the same key signs in (the first way is still open), and the device keeps the own keys too. */
    const back = await Q.AWAY.resumeAway();
    await Q.AWAY.refreshAway(back);
    const [account] = await Q.AWAY.awayAccounts();
    check('9 back online: signed in, the device now keeps the own salt and envelope', [back?.accountId === who.accountId, typeof account.ownSalt, account.ownMasterSealed === back.ownMasterSealed], [true, 'string', true]);
    const R = await newTab();
    const again = await R.AWAY.signInAway('ira', PASSWORD);
    check('9 offline again: the own way opens the same copies', [R.S.heldKeyOf('ira').way, Buffer.from(again.key).equals(Buffer.from(before))], ['own', true]);
  }

  /* ══ 10. Gap 2: the second envelope of a grant ════════════════════════════════════════════════════════════════════════════ */
  {
    const master = rnd(32);
    const rootId = '01000000-0000-7000-8000-000000000001';
    const groupId = '01000000-0000-7000-8000-000000000002';
    const rootKey = await C.deriveRoleReadKey(master, rootId);
    const groupKey = rnd(32);
    const signKey = rnd(32);
    const pair = await webcrypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
    const spki = new Uint8Array(await webcrypto.subtle.exportKey('spki', pair.publicKey));
    const pkcs8 = new Uint8Array(await webcrypto.subtle.exportKey('pkcs8', pair.privateKey));
    const role = (id, wrapPrivateSealed) => ({ id, kind: id === rootId ? 'account' : 'group', isPersonal: id === rootId, createdAt: '', displayNameSealed: null,
      wrapPublicKey: b64(spki), signPublicKey: b64(spki), wrapPrivateSealed, signPrivateSealed: null, keyLayout: id === rootId ? 0 : 1 });
    const roles = [role(rootId, b64(await C.seal(rootKey, C.aad('kernel', 'role', rootId, C.Field.RoleWrapPrivate, 1), pkcs8))), role(groupId, null)];
    const rsa = { role: b64(await C.wrapKey(spki, C.aad('kernel', 'role_grant', groupId, C.Field.RoleWrapPrivate, 1), groupKey)),
      sign: b64(await C.wrapKey(spki, C.aad('kernel', 'role_grant', groupId, C.Field.RoleSignPrivate, 1), signKey)) };
    const grants = (held = {}, blob = rsa) => [
      { holderRoleId: rootId, roleId: groupId, keyKind: 'role', sealedBlob: blob.role, sealedHeld: held.role ?? null },
      { holderRoleId: rootId, roleId: groupId, keyKind: 'role_sign', sealedBlob: blob.sign, sealedHeld: held.sign ?? null }];
    const first = await K.Ring.walk(rootId, master, roles, grants());
    const writes = first.heldToWrite();
    const heldOf = (kind) => writes.find((w) => w.keyKind === kind)?.sealedHeld;
    check('10 opened through RSA: a second envelope for each, to write', [first.has(groupId), writes.map((w) => [w.holderRoleId === rootId, w.keyKind, w.keyRef === groupId, w.epoch])],
      [true, [[true, 'role', true, null], [true, 'role_sign', true, null]]]);
    const opened = await C.open(rootKey, C.aad('kernel', 'role_grant', groupId, C.Field.RoleGrantHeld, 1), unb64(heldOf('role')));
    const openedSign = await C.open(rootKey, C.aad('kernel', 'role_grant', groupId, C.Field.RoleGrantSignHeld, 1), unb64(heldOf('role_sign')));
    check('10 … under the holder\u2019s key, with labels grant_held / grant_sign_held', [Buffer.from(opened).equals(Buffer.from(groupKey)), Buffer.from(openedSign).equals(Buffer.from(signKey))], [true, true]);
    const second = await K.Ring.walk(rootId, master, roles, grants({ role: heldOf('role'), sign: heldOf('role_sign') }, { role: null, sign: null }));
    check('10 the RSA envelopes emptied: the second ones open, nothing to write',
      [second.has(groupId), Buffer.from(second.keyOf(groupId)).equals(Buffer.from(groupKey)), second.signKeyOf(groupId) !== null, second.heldToWrite().length], [true, true, true, 0]);
    const broken = await K.Ring.walk(rootId, master, roles, grants({ role: b64(rnd(80)), sign: heldOf('role_sign') }));
    check('10 a broken second envelope is replaced while RSA is there', [broken.has(groupId), broken.heldToWrite().map((w) => w.keyKind)], [true, ['role']]);
    const area = '01000000-0000-7000-8000-0000000000aa';
    const epochKey = rnd(32);
    const epochRsa = b64(await C.wrapKey(spki, C.aad('keys', 'area_epoch', area, C.Field.AreaEpochKey, 3), epochKey));
    const wrap = async () => C.open(rootKey, C.aad('kernel', 'role', rootId, C.Field.RoleWrapPrivate, 1), unb64(roles[0].wrapPrivateSealed));
    const e1 = await K.openEnvelope(rootKey, wrap, C.aad('keys', 'area_epoch', area, C.Field.AreaEpochKey, 3), K.heldEpochAad(area, 3), epochRsa, null);
    const e2 = await K.openEnvelope(rootKey, () => Promise.reject(new Error('no RSA')), C.aad('keys', 'area_epoch', area, C.Field.AreaEpochKey, 3), K.heldEpochAad(area, 3), null, e1.held);
    check('10 epochs alike: through RSA once, then without', [Buffer.from(e1.key).equals(Buffer.from(epochKey)), e1.held !== null, Buffer.from(e2.key).equals(Buffer.from(epochKey)), e2.held], [true, true, true, null]);
    const none = await K.openEnvelope(rootKey, wrap, C.aad('keys', 'area_epoch', area, C.Field.AreaEpochKey, 3), K.heldEpochAad(area, 3), null, null).then(() => 'opened', () => 'refused');
    check('10 neither envelope: refused', none, 'refused');
  }
} finally {
  for (const one of channels) try { one.close(); } catch { /* closed */ }
  await rm(workspace, { recursive: true, force: true });
}

console.log(`\napp-signin-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
