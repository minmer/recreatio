/**
 * 2026-12-23 (P0.6, PEOPLE-AND-GROUPS.md §14.6) — DER LINK EINER SITZUNG, rein gerechnet (`cogita/sessionLink.ts`, `cogita/sessionDraft.ts`):
 *   1. die Zeit: 15 min bis 4 h, ohne Wahl 2 h; was ein gespeicherter Entwurf behält;
 *   2. die Runde: Runde 0 genau wie bisher (`live.ts` `joinSecretOfKey`), spätere aus dem Bereichsschlüssel — dieselben Bytes wie
 *      `backend/Api.Tests/SessionLinkChecks.cs`; das Geheimnis für den Link nur, wenn sein Abdruck stimmt;
 *   3. was der Gastgeber sieht: offen bis, beendet seit, ein Dienst von vorher; die neueste Zeile des Gastgebers.
 *
 *   node scripts/app-session-link-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-session-link-'));
const entries = { link: 'src/app/cogita/sessionLink.ts', draft: 'src/app/cogita/sessionDraft.ts', live: 'src/app/cogita/live.ts', crypto: 'src/app/core/crypto.ts' };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [L, D, LIVE, C] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- 1. Die Zeit ------------------------------------------------------------------------------------------------------- */
check('the choices: 15 min, 30 min, 1 h, 2 h (default), 3 h, 4 h', [L.JOIN_MINUTES, L.DEFAULT_JOIN_MINUTES], [[15, 30, 60, 120, 180, 240], 120]);
check('clamped like the service: nothing → 2 h, below 15, above 240, not a number',
  [L.clampJoinMinutes(undefined), L.clampJoinMinutes(5), L.clampJoinMinutes(15), L.clampJoinMinutes(45), L.clampJoinMinutes(241), L.clampJoinMinutes(10_000), L.clampJoinMinutes('30'), L.clampJoinMinutes(Number.NaN)],
  [120, 15, 15, 45, 240, 240, 120, 120]);
check('a stored choice: only one of the offered times', [L.readJoinMinutes(30), L.readJoinMinutes(240), L.readJoinMinutes(45), L.readJoinMinutes('30'), L.readJoinMinutes(undefined)], [30, 240, undefined, undefined, undefined]);
{
  const d = D.newDraft({ kind: 'live', areaId: 'b0000000-0000-4000-8000-000000000000', revision: 'r1', flow: 'f1' });
  check('a draft with link or code: 2 h unless chosen; the choice counts', [D.linkMinutesOf(d), D.linkMinutesOf({ ...d, joinMinutes: 30 }), D.linkMinutesOf({ ...d, link: false, joinMinutes: 30 })], [120, 30, 30]);
  check('no link and no code (or a kind without them): no time', [D.linkMinutesOf({ ...d, link: false, code: false, joinMinutes: 30 }), D.linkMinutesOf({ ...d, kind: 'async', joinMinutes: 30 })], [undefined, undefined]);
  const back = (x) => D.readDraft(JSON.parse(JSON.stringify(D.draftJson(x))));
  check('saved and read back: a chosen time stays, anything else is dropped, without a choice nothing is written',
    [back({ ...d, joinMinutes: 30 }).joinMinutes, back({ ...d, joinMinutes: 45 }).joinMinutes, 'joinMinutes' in D.draftJson(d), 'joinMinutes' in back(d)], [30, undefined, false, false]);
}

/* -- 2. Die Runde ------------------------------------------------------------------------------------------------------ */
const ID = '0f0e0d0c-0b0a-4908-8706-050403020100';
const vectorKey = new Uint8Array(32).map((_, i) => i);
check('the derivation strings: round 0 exactly as before, later rounds with their number',
  [L.roundInfo(ID, 0), L.roundInfo(ID, 1), L.roundInfo(ID, 12)],
  [`recreatio:v1:cogita-session-join:${ID}`, `recreatio:v1:cogita-session-join:${ID}:1`, `recreatio:v1:cogita-session-join:${ID}:12`]);
check('the same bytes as the service checks (SessionLinkChecks.cs)',
  [await L.roundSecret(ID, 0, { session: vectorKey }), await L.roundSecret(ID, 1, { session: new Uint8Array(32), area: vectorKey }), await L.roundSecret(ID, 2, { session: new Uint8Array(32), area: vectorKey })],
  ['FoqaQ1nD3LxmnIm8_OXydUOnVoTgYVdU', 'QcvpP6q0r7ZNDnkmxVUGAKtN5Afq7jPL', 'TXMY5TFF2ZJQBVwAhfNHViqASPc_UZm9']);
const sessionKey = crypto.getRandomValues(new Uint8Array(32));
const areaKey = crypto.getRandomValues(new Uint8Array(32));
const sid = crypto.randomUUID();
check('round 0 is what live.ts derived until now', await L.roundSecret(sid, 0, { session: sessionKey }), await LIVE.joinSecretOfKey(sessionKey, sid));
check('a later round needs the area key — the session key (in every link, k=) is not enough', await L.roundSecret(sid, 1, { session: sessionKey }), null);
check('a later round is not what the session key would give for it',
  (await L.roundSecret(sid, 1, { session: sessionKey, area: areaKey })) === C.toBase64Url(await C.derive(sessionKey, L.roundInfo(sid, 1), 24)), false);
{
  const s0 = await L.roundSecret(sid, 0, { session: sessionKey });
  const s1 = await L.roundSecret(sid, 1, { session: sessionKey, area: areaKey });
  const hashes = new Map([[s0, await L.hashOfSecret(s0)], [s1, await L.hashOfSecret(s1)], ['random-old-secret', await L.hashOfSecret('random-old-secret')]]);
  const row = (secret, joinRound) => ({ sessionId: sid, joinHash: hashes.get(secret), joinRound });
  const keys = { session: sessionKey, area: areaKey };
  check('the link secret of round 0 and of round 1, when the hash is the session\'s', [await L.linkSecretFor(row(s0, 0), keys), await L.linkSecretFor(row(s1, 1), keys)], [s0, s1]);
  check('round 1 on a device without the area key: no link (never a wrong one)', await L.linkSecretFor(row(s1, 1), { session: sessionKey }), null);
  check('an older session with a random secret: the remembered one, if its hash fits', await L.linkSecretFor(row('random-old-secret', 0), keys, [null, 'random-old-secret']), 'random-old-secret');
  check('a stale remembered secret (an older round) is not shown', await L.linkSecretFor(row(s1, 1), { session: sessionKey }, [s0]), null);
  check('no hash (a participant\'s view, or no link): nothing', await L.linkSecretFor({ sessionId: sid, joinHash: null, joinRound: null }, keys), null);
  check('the round of a row: missing (older service, participant) is 0', [L.linkRound({}), L.linkRound({ joinRound: null }), L.linkRound({ joinRound: 3 })], [0, 0, 3]);
}

/* -- 3. Was der Gastgeber sieht ---------------------------------------------------------------------------------------- */
{
  const now = Date.parse('2026-12-23T10:00:00Z');
  const base = { joinable: true, hostRoleId: 'h', state: 'running' };
  const kind = (r) => L.linkState(r, now).kind;
  check('none: no link, a temporary session (its fixed end), a closed session',
    [kind({ ...base, joinable: false, joinUntil: null }), kind({ ...base, hostRoleId: null, joinUntil: null }), kind({ ...base, state: 'closed', joinUntil: '2026-12-23T12:00:00Z' })], ['none', 'none', 'none']);
  check('unknown: an older service says nothing (no buttons)', kind(base), 'unknown');
  check('open until, open without an end yet, ended (at the moment itself too)',
    [L.linkState({ ...base, joinUntil: '2026-12-23T11:00:00+01:00' }, now).kind, L.linkState({ ...base, joinUntil: '2026-12-23T12:00:00+01:00' }, now), L.linkState({ ...base, joinUntil: null }, now), kind({ ...base, joinUntil: '2026-12-23T10:00:00Z' })],
    ['ended', { kind: 'open', until: '2026-12-23T11:00:00.000Z' }, { kind: 'open', until: null }, 'ended']);
  const row = (o) => ({ host: true, updatedAt: '2026-12-23T10:00:00+00:00', joinRound: 0, ...o });
  const a = row({ id: 'a' });
  const guest = row({ id: 'guest', host: false, joinRound: null, updatedAt: '2026-12-23T12:00:00+00:00' });
  const later = row({ id: 'later', updatedAt: '2026-12-23T11:30:00+01:00' });
  const sooner = row({ id: 'sooner', updatedAt: '2026-12-23T10:30:00+01:00' });
  const round1 = row({ id: 'round1', joinRound: 1 });
  check('the host\'s newest row: a row told to everyone does not count', L.hostRowOf([a, guest])?.id, 'a');
  check('the higher round wins, then the later change (as instants, not as text: 10:30+01:00 is before 10:00Z)',
    [L.hostRowOf([later, round1, a])?.id, L.hostRowOf([sooner, a])?.id, L.hostRowOf([a, later])?.id, L.hostRowOf([guest, null, undefined])], ['round1', 'a', 'later', null]);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
