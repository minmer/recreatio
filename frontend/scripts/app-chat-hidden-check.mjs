/**
 * 2026-12-23 — A DIRECT CHAT DELETED ONLY FOR ME (`src/app/chat/chatHidden.ts`, `backend/Api/Chat/ChatHidden.cs`): what my
 * lists, rooms and topics still show; the service's answer as marks; what the dialog asks the service first — and that an
 * older service, which knows only "for everyone", makes the dialog say "for everyone". The service side is checked in
 * `backend/Api.Tests/ChatDeleteChecks.cs`.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto ??= webcrypto;
const broadcastChannel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = undefined;
const realFetch = globalThis.fetch;
const dir = await mkdtemp(join(tmpdir(), 'chat-hidden-check-'));
try {
  await build({ entryPoints: ['src/app/chat/chatHidden.ts'], bundle: true, format: 'esm', platform: 'node',
    outfile: join(dir, 'chatHidden.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, logLevel: 'error' });
  const hidden = await import(pathToFileURL(join(dir, 'chatHidden.mjs')).href);

  /* The service writes seven digits after the second and an offset (DateTimeOffset). */
  const at = (seconds) => `2026-12-23T10:00:${String(seconds).padStart(2, '0')}.1234567+00:00`;
  const marks = new Map([['d', at(10)]]);

  /* -- The list ------------------------------------------------------------------------------------------- */
  assert.equal(hidden.shownChat({ chatId: 'x', lastMessageAt: at(5) }, marks), true, 'a chat I never deleted stays in my list');
  assert.equal(hidden.shownChat({ chatId: 'd', lastMessageAt: at(5) }, marks), false, 'a chat I deleted leaves my list');
  assert.equal(hidden.shownChat({ chatId: 'd', lastMessageAt: at(10) }, marks), false, 'the last message of the moment I deleted does not bring it back');
  assert.equal(hidden.shownChat({ chatId: 'd', lastMessageAt: null }, marks), false, 'a deleted chat without messages stays away');
  assert.equal(hidden.shownChat({ chatId: 'd', lastMessageAt: at(11) }, marks), true, 'the other person writes again — the chat comes back');

  /* -- The room ------------------------------------------------------------------------------------------- */
  const messages = [{ messageId: 'm1', createdAt: at(1) }, { messageId: 'm2', createdAt: at(10) }, { messageId: 'm3', createdAt: at(12) }];
  assert.deepEqual(hidden.shownMessages('d', messages, marks).map((m) => m.messageId), ['m3'], 'only what came after my deletion is shown');
  assert.equal(hidden.shownMessages('x', messages, marks), messages, 'other chats are not touched');
  assert.deepEqual(hidden.shownMessages('d', messages, new Map()).map((m) => m.messageId), ['m1', 'm2', 'm3'], 'without marks everything is shown');

  const topics = [
    { topicId: 'old', createdAt: at(1), lastMessageAt: at(2) },
    { topicId: 'quiet', createdAt: at(1), lastMessageAt: null },
    { topicId: 'alive', createdAt: at(1), lastMessageAt: at(15) },
    { topicId: 'new', createdAt: at(20), lastMessageAt: null }
  ];
  assert.deepEqual(hidden.shownTopics('d', topics, marks).map((x) => x.topicId), ['alive', 'new'], 'topics from before my deletion are hidden, unless written in since');

  assert.equal(hidden.chatOfEndpoint('/workspace/chat/0f0f0f0f-aaaa-4bbb-8ccc-123456789abc'), '0f0f0f0f-aaaa-4bbb-8ccc-123456789abc', 'an account endpoint names its chat');
  assert.equal(hidden.chatOfEndpoint('/seat/token/chat/0f0f0f0f-aaaa-4bbb-8ccc-123456789abc'), null, 'a seat endpoint names none (a seat never hides a chat)');
  assert.equal(hidden.chatOfEndpoint('/workspace/chat/abc/topics'), null, 'only the chat itself');

  assert.deepEqual([...hidden.readMarks({ hidden: [{ chatId: 'd', hiddenAt: at(10) }] })], [['d', at(10)]], 'the service answer becomes marks');
  assert.equal(hidden.readMarks(null).size, 0, 'no answer, no marks');

  /* -- Asking the service --------------------------------------------------------------------------------- */
  const answer = (status, body) => async () => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  globalThis.fetch = answer(200, { chatId: 'd', mode: 'mine' });
  assert.equal(await hidden.removalOf('d'), 'mine', 'the service says: only for me');
  globalThis.fetch = answer(200, { chatId: 'd', mode: 'all' });
  assert.equal(await hidden.removalOf('d'), 'all', 'the service says: for everyone (switch off)');
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => { throw new SyntaxError('empty'); }, text: async () => '' });
  assert.equal(await hidden.removalOf('d'), 'all', 'an older service does not know the question — the dialog says "for everyone", as that service does');
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  assert.equal(await hidden.removalOf('d'), 'all', 'without the service the dialog promises nothing it cannot check (the service refuses a wrong promise)');

  globalThis.fetch = async () => { throw new Error('the pages of a room never ask for marks'); };
  assert.equal((await hidden.knownMarks()).size, 0, 'nothing known yet, nothing kept: no marks, and no request');
  globalThis.fetch = answer(200, { hidden: [{ chatId: 'd', hiddenAt: at(10) }] });
  assert.equal((await hidden.hiddenMarks()).get('d'), at(10), 'my marks come from the service');
  globalThis.fetch = async () => { throw new Error('must not ask again within 15 s'); };
  assert.equal((await hidden.hiddenMarks()).get('d'), at(10), 'asked again at once: the same answer, no second request');
  assert.equal((await hidden.knownMarks()).get('d'), at(10), 'the later pages of a room use the marks already known');
  hidden.noteHidden('e', at(30));
  const after = await hidden.hiddenMarks();
  assert.equal(after.get('e'), at(30), 'my own deletion shows at once');
  assert.equal(after.get('d'), at(10), 'earlier marks stay');
  assert.equal((await hidden.hiddenMarks('kept')).size, 0, 'nothing kept while this device keeps no copies');

  /* -- The words ------------------------------------------------------------------------------------------ */
  for (const lang of ['en', 'de', 'pl']) {
    const room = JSON.parse(await readFile(`src/locales/${lang}/chat.json`, 'utf8')).room;
    for (const key of ['removeAskMine', 'removeTextMine', 'removeHintMine', 'removeMine', 'removeChanged']) {
      assert.equal(typeof room[key], 'string', `${lang}: chat.room.${key}`);
    }
    assert.ok(room.removeTextMine.includes('{title}') && room.removeTextMine.includes('<b>'), `${lang}: the dialog names the chat`);
  }

  console.log('ok chat hidden: lists, rooms, topics, marks, removal question');
} finally {
  globalThis.fetch = realFetch;
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(dir, { recursive: true, force: true });
}
