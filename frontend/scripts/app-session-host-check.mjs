/**
 * 2026-12-06 — JEDES GERÄT DES GASTGEBERS FÜHRT, rein gerechnet (`cogita/hostSync.ts`), ohne Browser und ohne Dienst:
 *   1. wer die selbsttätigen Schritte macht (`lead`: die jüngste Meldung; ohne Meldung jeder Tab ausser dem Bildschirm);
 *   2. die Folge der Fragen eines Quiz aus dem Strom (`deck`), Karten nach Schlüssel;
 *   3. die Stunde aus dem Strom: Abstimmungen (offen/geschlossen, Runde, Karte), Kapitelfolgen, Schritte, der Teil eines Schritts;
 *   4. was ein gemeldeter Schritt bedeutet (warten, auf dem Weg, schon da, senden) und wann ein Gerät einem Schritt folgt.
 *
 *   node scripts/app-session-host-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-session-host-'));
await build({ entryPoints: { sync: 'src/app/cogita/hostSync.ts' }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error' });
const H = await import(pathToFileURL(join(workspace, 'sync.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const raw = (seq, kind, plain = null) => ({ seq, kind, plain: plain === null ? null : JSON.stringify(plain) });
const ev = (seq, kind, body) => ({ event: { seq, kind }, body });

/* -- 1. Wer führt ------------------------------------------------------------------------------------------------------- */
{
  check('no lead event: every tab but the screen does the automatic steps (as before 2026-12-06)', [H.leadsHere([], 'a', false), H.leadsHere([], 'a', true)], [true, false]);
  const stream = [raw(1, 'config'), raw(2, 'lead', { tab: 'a' }), raw(3, 'question'), raw(5, 'lead', { tab: 'b' }), raw(4, 'lead', { tab: 'c' })];
  check('the newest lead (by seq) wins', H.leadOf(stream), { tab: 'b', seq: 5 });
  check('only the leading tab acts; a screen leads only when it claimed', [H.leadsHere(stream, 'a', false), H.leadsHere(stream, 'b', false), H.leadsHere(stream, 'b', true)], [false, true, true]);
  check('a broken lead event is ignored', H.leadOf([raw(1, 'lead', null), { seq: 2, kind: 'lead', plain: '{bad' }, raw(3, 'lead', { tab: 7 })]), null);
}

/* -- 2. Die Folge der Fragen ----------------------------------------------------------------------------------------------- */
{
  const plan = [{ key: 'q2' }, { key: 'q1' }];
  const all = new Map([['q1', { key: 'q1' }], ['q2', { key: 'q2' }], ['q3', { key: 'q3' }]]);
  check('no deck yet: the own plan', H.deckCards(H.deckKeysOf([]), plan, all).map((c) => c.key), ['q2', 'q1']);
  const opened = [ev(3, 'deck', { keys: ['q1', 'q3', 'gone', 'q2'] }), ev(2, 'deck', { keys: ['q2'] }), ev(4, 'question', { index: 0 })];
  check('the newest deck in the stream decides the order', H.deckKeysOf(opened), ['q1', 'q3', 'gone', 'q2']);
  check('cards by key in the stream order — every device the same, a missing card drops out', H.deckCards(H.deckKeysOf(opened), plan, all).map((c) => c.key), ['q1', 'q3', 'q2']);
  check('a deck without keys is not a deck', H.deckKeysOf([ev(1, 'deck', { keys: 'x' })]), null);
}

/* -- 3. Die Stunde aus dem Strom ---------------------------------------------------------------------------------------------- */
{
  const opened = [
    ev(1, 'config', { title: 'T' }),
    ev(2, 'step', { at: 100, flow: '~questions:0', step: '~q0', kind: 'question' }),
    ev(3, 'question', { index: 0, round: 1, step: '~q0', card: { key: 'k0', prompt: [] } }),
    ev(5, 'reveal', { index: 0 }),
    ev(6, 'question', { index: 1, round: 2, step: '~q0', card: { key: 'k0' }, predict: true }),
    ev(7, 'poll', { index: 2, round: 1, step: 'ch', kind: 'chapters', title: 'Which first?', options: [{ exit: 'c0', label: 'A', open: true }, { exit: 'c1', label: 'B', open: false }] }),
    ev(8, 'pollend', { index: 2, order: [1, 0], winner: 1 }),
    ev(9, 'step', { at: 300, flow: 'f', step: 's2', kind: 'show' }),
    ev(4, 'step', { at: 200, flow: 'f', step: 's1', kind: 'show' })
  ];
  const votes = H.streamVotes(opened);
  check('votes from the stream, by index: closed after reveal/pollend, round, card key, predict', votes.map((v) => [v.index, v.kind, v.round, v.cardKey, v.closed, v.predict === true]),
    [[0, 'question', 1, 'k0', true, false], [1, 'question', 2, 'k0', false, true], [2, 'chapters', 1, null, true, false]]);
  check('a poll keeps its options and title', [votes[2].title, votes[2].options], ['Which first?', [{ exit: 'c0', label: 'A', open: true }, { exit: 'c1', label: 'B', open: false }]]);
  check('chapter order per step from pollend', [...H.chapterOrders(opened).entries()], [['ch', [1, 0]]]);
  check('steps in stream order (seq), the last is where the class stands', H.streamSteps(opened).map((s) => `${s.seq}:${s.flow}:${s.step}`), ['2:~questions:0:~q0', '4:f:s1', '9:f:s2']);
  check('step keys: the end of a part has no step', [H.stepKeyOf({ kind: 'end', flow: 'f' }), H.stepKeyOf({ kind: 'show', flow: 'f', step: 's1' })], ['end:f', 'f:s1']);
  const parts = [{ flow: 'f' }, { questions: ['k0'] }, { flow: 'g' }, { flow: 'f' }];
  check('the part of a step: questions by number, a flow (the current part first), unknown → null', [H.partOfStep(parts, '~questions:1', 0), H.partOfStep(parts, 'f', 3), H.partOfStep(parts, 'f', 2), H.partOfStep(parts, 'sub', 0), H.partOfStep(parts, '~questions:9', 0)], [1, 3, 0, null, null]);
  check('question rounds: ~q<i> → i', [H.roundAtOf('~q3'), H.roundAtOf('s1')], [3, null]);
}

/* -- 4. Gemeldete Schritte und Folgen ------------------------------------------------------------------------------------------ */
{
  const d = (o) => H.stepDecision({ synced: true, latest: null, sentLast: null, following: null, ...o });
  check('before the stream is read: wait (the class may stand elsewhere)', d({ synced: false, key: 'f:s1' }), 'wait');
  check('on the way to the class step: what the player reports on the way is not sent', d({ key: 'f:start', following: 'f:s5' }), 'skip');
  check('arrived at the class step: nothing to send', d({ key: 'f:s5', following: 'f:s5', latest: 'f:s5' }), 'same');
  check('the class already stands here (another device sent it)', d({ key: 'f:s2', latest: 'f:s2' }), 'same');
  check('this tab just sent it (not yet in the stream)', d({ key: 'f:s3', latest: 'f:s2', sentLast: 'f:s3' }), 'same');
  check('a new step of this device: send', d({ key: 'f:s3', latest: 'f:s2', sentLast: 'f:s2' }), 'send');
  const s = (seq, step, at) => ({ flow: 'f', step, kind: 'show', at, seq });
  check('follow a newer step of another device', H.shouldFollow(s(7, 's4', 500), 6, new Set([100]), 'f:s3'), true);
  check('not an own step (its time mark is ours)', H.shouldFollow(s(7, 's4', 100), 6, new Set([100]), 'f:s3'), false);
  check('not an old one, not where the player already is', [H.shouldFollow(s(6, 's4', 500), 6, new Set(), 'f:s3'), H.shouldFollow(s(8, 's3', 500), 6, new Set(), 'f:s3'), H.shouldFollow(null, 6, new Set(), 'f:s3')], [false, false, false]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
