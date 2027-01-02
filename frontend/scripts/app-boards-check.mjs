/**
 * 2026-12-27 — BOARDS AND PASSAGES: THE DATA (`src/app/cogita/boards/`, `src/app/scriptorium/sermons/passages/`). The made-up example
 * `templates/sermons/przyklad-tablice.json` goes through the real check and the real import; collections lie in memory.
 *
 *   check        no error; a wrong form, place, card, item, connection, quote is named, and with it the guide
 *   import       cards, issues and boards wait as proposals; again: nothing; undone: nothing left
 *   answers      a card, a board, a passage accepted, refused, written differently; the same file never asks again; new words over accepted
 *                ones keep the old ones beside them
 *   visitor      no word that is not accepted, neither from the base nor from the sermon
 *   times        a passage from a VTT hits its sentence, also after a word was corrected; misheard words: three answers
 *   joined       two cards, issues, elements, boards become one and one card two: no passage is lost, those that pointed there are asked
 *                again and only those, a file that still names the old one finds the new one
 *   walk         one plan and three clocks: recording, reading, by hand show the same boards in the same order; no way is cut, no stop left out;
 *                a hurried change does not happen; the three warnings about it, and the two about the home, are named on made files
 *   questions    the answer to an issue: core and what it needs; a board gathers what lies under it
 *
 *   node scripts/app-boards-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-boards-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * as R from '${app}library/collectionSetRun';
export * as U from '${app}library/collectionSetUndo';
export * as S from '${app}library/collectionSet';
export * as V from '${app}library/visitorSees';
export * as M from '${app}cogita/boards/boardModel';
export * as P from '${app}cogita/boards/proposal';
export * as T from '${app}cogita/boards/settle';
export * as J from '${app}cogita/boards/join';
export * as W from '${app}scriptorium/sermons/passages/walk';
export * as G from '${app}scriptorium/sermons/passages/growth';
export * as B from '${app}scriptorium/sermons/passages/check/standing';
export * as X from '${app}pages/motion/scene/scheme/standing';
export * as Q from '${app}scriptorium/sermons/passages/passages';
export * as C from '${app}scriptorium/sermons/passages/cues';
export * as A from '${app}scriptorium/sermons/passages/settlePieces';
export * as H from '${app}scriptorium/sermons/passages/misheard';
export * as I from '${app}scriptorium/sermons/passages/said';
export * as K from '${app}scriptorium/sermons/passages/check/checkModel';
export * as L from '${app}scriptorium/sermons/passages/check/checkAnswers';
export { groupSermons } from '${app}scriptorium/sermons/room';
export { checkedPatch } from '${app}scriptorium/sermons/proposals';
export { checkImport } from '${app}importCheck/registry';
export { CogitaLibrary } from '${app}cogita/store';
export { boardWorld } from '${app}cogita/boards/boardWorld';
export { schemeOf } from '${app}cogita/boards/boardScheme';
export { boardsForAi } from '${app}cogita/boards/boardsForAi';
export { passagesForAi } from '${app}scriptorium/sermons/passages/passagesForAi';
export { layoutScheme } from '${app}pages/motion/scene/scheme/layout';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { G, B, X, R, U, S, V, M, P, T, J, W, Q, C, A, H, I, K, L, groupSermons, checkedPatch, checkImport, CogitaLibrary, boardWorld, schemeOf, boardsForAi, passagesForAi, layoutScheme } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const copy = (x) => JSON.parse(JSON.stringify(x));

const example = JSON.parse(await readFile(join(process.cwd(), '../templates/sermons/przyklad-tablice.json'), 'utf8'));
const part = (doc, name) => doc.parts.find((p) => p.part === name).document;

/* -- Collections in memory ------------------------------------------------------------------------------------------------------------ */
class Shelf extends R.TrialStore { async removeFiles() { /* no files here */ } }
function place() {
  const made = new Map();
  const sources = () => [...made.values()];
  return {
    made,
    find: (circle, p) => made.get(`${circle}|${p}`)?.store ?? null,
    create: async (circle, p) => {
      const kind = S.PART_KIND[p];
      const store = new Shelf(`1000000${made.size}-0000-4000-8000-000000000000`, `area-${circle}`, kind, sources);
      made.set(`${circle}|${p}`, { store, kind, name: `${circle} ${p}` });
      if (p === 'knowledge') await new CogitaLibrary(store, true).saveSettings({ dailyGoal: 10 });
      return store;
    },
    around: sources, isPublic: () => false, uploadMedium: async () => { throw new Error('no files here'); }
  };
}
const real = (s) => s.all().filter((e) => e.kind !== 'importlog');
const opened = (doc) => { const r = S.readSet(doc); assert.ok('set' in r, JSON.stringify(r)); return { set: r.set, docOf: (p) => p.document, open: { doc, files: [], read: async () => { throw new Error('no files'); }, file: async () => { throw new Error('no files'); } } }; };
async function bring(doc, home) {
  const whole = opened(doc);
  const preview = await R.previewSet(whole, home);
  const bad = preview.parts.filter((x) => x.error !== undefined).map((x) => x.error);
  assert.deepEqual(bad, [], JSON.stringify(bad));
  const lines = preview.parts.flatMap((x) => [...(x.lines ?? []), ...(x.warnings ?? [])]);
  const run = await R.runSet(whole, preview, home, () => undefined);
  return { preview, run, lines };
}
const circle = example.circles[0].id;
const baseOf = (home) => home.find(circle, 'knowledge');
const deskOf = (home) => home.find(circle, 'scriptorium');
const named = (home, ref) => P.seenOf(baseOf(home)).list.find((e) => String(e.data._ref).toLowerCase() === ref.replace(/^@/, '').toLowerCase());

/* == the check ======================================================================================================================== */
{
  const fine = await checkImport('collection-set', example);
  eq(fine.messages.map((m) => m.text), [], 'the example: nothing to say about it');
  const wrong = async (change, words, what) => {
    const doc = copy(example);
    change(doc);
    const out = await checkImport('collection-set', doc);
    const all = out.messages.map((m) => m.text).join('\n');
    ok(words.every((w) => all.includes(w)), `${what}: ${words.join(' / ')} — said: ${all.slice(0, 900)}`);
    return out;
  };
  const boards = (d) => part(d, 'knowledge').boards;
  const said = (d) => part(d, 'scriptorium').entries.filter((e) => e.kind === 'delivery');
  await wrong((d) => { boards(d)[0].form = 'no-such-form'; }, ['no-such-form'], 'an unknown form');
  await wrong((d) => { boards(d)[0].items[0].place = 'nowhere'; }, ['nowhere'], 'a place the form does not have');
  await wrong((d) => { const x = boards(d).find((b) => b.items.some((i) => i.card)).items.find((i) => i.card); x.card = '@mysl/nie-ma'; }, ['nie-ma', 'guide-boards'], 'an unknown card');
  await wrong((d) => { const x = boards(d).flatMap((b) => b.items).find((i) => i.inside); x.inside.items[0].of = 'nie-ma'; }, ['nie-ma'], 'an element the child lacks');
  await wrong((d) => { const b = boards(d).find((x) => x.items.filter((i) => i.card).length > 2); const card = b.items.find((i) => i.card).card; b.form = 'chain'; b.links = []; b.items = Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, place: 'step', card, label: `a very long label number ${i} that says far too much for one step of a board` })); }, ['on a phone held upright', 'does not fit'], 'a board that fits no phone');
  await wrong((d) => { delete boards(d)[0].short; }, ['"short"'], 'a board without its sentence');
  ok(!(await wrong((d) => { said(d)[0].data.passages[0].on = [`${boards(d)[0].ref ?? boards(d)[0].key}#nie-ma`]; }, ['nie-ma', 'guide-sermon'], 'an unknown item in a passage')).ok, 'an unknown item stops the import');
  await wrong((d) => { said(d)[0].data.passages[0].quote = 'zupełnie inne słowa których nikt nie powiedział'; }, ['does not stand'], 'a quote that does not stand there');
  await wrong((d) => { said(d)[0].data.passages[0].from = 9000; said(d)[0].data.passages[0].to = 9010; }, ['outside the recording'], 'outside the recording');
  await wrong((d) => { const p = said(d).flatMap((x) => x.data.passages).find((x) => (x.issues ?? []).some((i) => i.role === 'core')); p.needs = ['zz9']; }, ['zz9'], 'a core passage without what it needs');
}

/* == import, again, undo ============================================================================================================== */
const home = place();
{
  const first = await bring(example, home);
  ok(first.run.changed, 'imported');
  const kinds = new Map();
  for (const e of real(baseOf(home))) kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1);
  ok((kinds.get('board') ?? 0) === 0 && (kinds.get(P.PROPOSAL) ?? 0) === part(example, 'knowledge').entities.length + part(example, 'knowledge').boards.length, `everything for the boards waits: ${JSON.stringify([...kinds])}`);
  ok(V.visitorData === undefined || !JSON.stringify(real(baseOf(home)).filter((e) => e.kind !== P.PROPOSAL)).includes('modlitw'), 'an accepted entry holds no word of the example');
  for (const d of deskOf(home).all().filter((e) => e.kind === 'delivery')) ok((d.data.passages ?? []).length > 0 && d.data.passages.every((p) => p.proposed === 'yes') && String(d.data.cues).includes('\t'), 'passages wait, exact times are kept');
  const lib = new CogitaLibrary(baseOf(home), true);
  ok(lib.docs('board').length === part(example, 'knowledge').boards.length, 'the author sees the boards as they would be');
  const before = JSON.stringify(real(baseOf(home)).map((e) => e.data)) + JSON.stringify(real(deskOf(home)).map((e) => e.data));
  const again = await R.previewSet(opened(example), home);
  ok(again.nothing, `again: nothing — ${JSON.stringify(again.parts.filter((x) => !x.nothing).map((x) => [x.part.part, x.lines, x.warnings]))}`);
  ok(JSON.stringify(real(baseOf(home)).map((e) => e.data)) + JSON.stringify(real(deskOf(home)).map((e) => e.data)) === before, 'again: nothing changed');
}

/* == the author's answers ============================================================================================================= */
{
  const store = baseOf(home);
  const put = async (answers) => { const s = T.settle(store.all(), answers); await store.saveAll(s.save, undefined, s.remove); };
  const boards = P.seenOf(store).list.filter((e) => e.kind === 'board');
  const withCards = boards.find((b) => b.data.items.filter((i) => i.card).length >= 3 && b.data.items.every((i) => !i.board));
  const cards = withCards.data.items.filter((i) => i.card).map((i) => i.card);
  const no = cards[0];
  /* the board first, no card accepted: it waits as a whole */
  await put(new Map([[withCards.id, { yes: true }]]));
  ok(store.own(withCards.id) === undefined, 'a board without one accepted card is not there for anybody');
  await put(new Map([[cards[1], { yes: true }]]));
  const some = store.own(withCards.id);
  ok(some !== undefined && some.data.items.length >= 1 && some.data.items.every((i) => i.card === undefined || i.card === cards[1]), 'the board comes with the first card, and holds only what rests on accepted ones');
  ok(!JSON.stringify(some.data).includes(cards[2]), 'no trace of a card that still waits');
  await put(new Map([[no, { yes: false }], ...cards.slice(2).map((c) => [c, { yes: true }]), [withCards.data.about?.[0] ?? cards[1], { yes: true }]]));
  const all = store.own(withCards.id);
  ok(!store.all().some((e) => e.kind === P.PROPOSAL && e.data.of === withCards.id), 'with the last card the board is whole and nothing of it waits');
  eq(all.data.items.filter((i) => i.card).map((i) => i.card), cards.slice(1), 'without the card I said no to');
  const again = await R.previewSet(opened(example), home);
  ok(again.nothing, `the same file does not ask again — ${JSON.stringify(again.parts.filter((x) => !x.nothing).map((x) => [x.part.part, x.lines]))}`);

  /* other words from the author; later other words from a file */
  const ref = store.own(cards[1]).data._ref;
  const doc = copy(example);
  const row = part(doc, 'knowledge').entities.find((e) => (e.ref ?? e.key).toLowerCase() === `@${ref}`.toLowerCase());
  const nameKey = Object.keys(row.data).find((k) => k === 'nazwa' || k === 'pytanie');
  row.data[nameKey] = 'Całkiem inne słowa';
  await bring(doc, home);
  const seen = P.seenOf(store).byId.get(cards[1]);
  ok(seen !== undefined && P.proposedState(seen.data) === 'changed' && P.oldWords(seen.data)[nameKey] !== 'Całkiem inne słowa' && store.own(cards[1]).data[nameKey] !== 'Całkiem inne słowa', 'accepted words changed by an import wait again, with the old ones beside them');
  await put(new Map([[cards[1], { yes: true, words: { [nameKey]: 'Moje słowa' } }]]));
  ok(store.own(cards[1]).data[nameKey] === 'Moje słowa' && !P.seenOf(store).pending.has(cards[1]), 'said differently: my words are accepted');
}

/* == passages, issues and boards of the sermon ======================================================================================== */
{
  const desk = deskOf(home);
  const d = desk.all().find((e) => e.kind === 'delivery' && (e.data.questions ?? []).some((q) => q.heard));
  const [one, two] = d.data.passages;
  const s = A.settlePieces(d.data, undefined, new Map([[A.pieceKey('passages', one.id), { yes: true, change: { from: one.from + 0.4 } }], [A.pieceKey('passages', two.id), { yes: false }]]));
  await desk.save({ id: d.id, kind: d.kind, key: d.key, data: { ...d.data, ...s.entry } });
  const now = desk.own(d.id).data;
  ok(now.passages.find((p) => p.id === one.id).proposed === undefined && now.passages.find((p) => p.id === one.id).from === one.from + 0.4 && !now.passages.some((p) => p.id === two.id), 'one passage accepted with a moved beginning, one refused');
  const { drafts } = { drafts: (await R.previewSet(opened(example), home)).parts.find((p) => p.part.part === 'scriptorium') };
  ok(!JSON.stringify(drafts.warnings ?? []).includes(two.id), 'the refused one is not asked again');
  await bring(example, home);
  const after = desk.own(d.id).data.passages;
  ok(!after.some((p) => p.id === two.id), 'also not after the import');
  const back = after.find((p) => p.id === one.id);
  ok(back.proposed === 'yes' && back.before.from === one.from + 0.4, 'the file says something else about an accepted passage: a proposal, the accepted one beside it');
  /* a visitor */
  const shown = V.visitorData('delivery', desk.own(d.id).data);
  ok(shown.passages.length === 1 && shown.passages[0].from === one.from + 0.4 && shown.cues === undefined && shown.refused === undefined, `a visitor gets the accepted passage only: ${JSON.stringify(Object.keys(shown))}`);
  /* an addition of a narrower circle */
  const aside = V.heldBack('delivery', desk.own(d.id).data);
  ok(aside.items.passages.length > 1 && typeof aside.fields.cues === 'string', 'what waits goes into the narrower circle');
  const addition = { of: d.id, items: aside.items, fields: aside.fields };
  const joined = A.withPieces(aside.keep, [addition]);
  ok(joined.passages.length === after.length && joined.passages.find((p) => p.id === one.id).before.from === one.from + 0.4 && joined.cues === desk.own(d.id).data.cues, 'seen by its author: one list again');
  const third = joined.passages.find((p) => p.id !== one.id).id;
  const out = A.settlePieces(aside.keep, addition, new Map([[A.pieceKey('passages', third), { yes: true }]]));
  ok(out.entry.passages.some((p) => p.id === third && p.proposed === undefined) && !out.addition.items.passages.some((p) => p.id === third), 'accepted there, it moves out into the entry');
  /* a yes to everything else of a delivery takes no passage along: they have their own check */
  const unsure = { ...desk.own(d.id).data };
  unsure.passages = unsure.passages.map((p, i) => (i === 2 ? { ...p, doubt: 'maybe another thought' } : p));
  const patch = checkedPatch('delivery', unsure);
  eq((patch.passages ?? unsure.passages).filter((p) => p.proposed === 'yes').length, unsure.passages.filter((p) => p.proposed === 'yes').length, 'one yes to all leaves the passages to their check');
}

/* == times ============================================================================================================================ */
{
  const d = deskOf(home).all().find((e) => e.kind === 'delivery' && (e.data.questions ?? []).some((q) => q.heard));
  const data = d.data;
  const [m] = H.misheardIn(data);
  ok(m !== undefined && m.heard !== m.likely, 'the misheard place stands as an open point');
  const yes = H.answerHeard(data, m.id, { how: 'likely' });
  ok(yes.placed && yes.patch.transcript.includes(m.likely) && yes.patch.questions.find((q) => q.id === m.id).done === 'yes', `taken: the words stand in the transcript — ${m.heard} → ${m.likely}`);
  eq({ ...data, ...yes.patch, ...yes.undo }.transcript, data.transcript, 'undo: the transcript as it was');
  const kept = H.answerHeard(data, m.id, { how: 'heard' });
  ok(kept.patch.transcript === undefined, 'right as heard: nothing changes');
  const other = H.answerHeard(data, m.id, { how: 'other', words: 'zupełnie co innego' });
  ok(other.patch.transcript.toLowerCase().includes('zupełnie co innego'), 'something else: my words stand there');
  const words = C.timedWords(C.readCues(data.cues));
  const fixed = H.transcriptTimes(yes.patch.transcript, words);
  let worst = 0;
  for (const p of Q.passagesOf(data)) { const first = p.quote.split(' ')[0]; const at = words.filter((w) => w.word === first).map((w) => w.at / 1000); if (at.length > 0) worst = Math.max(worst, Math.min(...at.map((x) => Math.abs(x - p.from)))); }
  ok(worst <= 0.7, `every passage begins within 0.7 s of its sentence (${worst.toFixed(2)})`);
  const start = yes.patch.transcript.indexOf(m.likely);
  const at = fixed.times[fixed.words.findIndex((w) => w.start === start)];
  const heard = H.transcriptTimes(data.transcript, words);
  const was = heard.times[heard.words.findIndex((w) => w.start === data.transcript.indexOf(m.heard))];
  ok(at !== undefined && at.at >= m.from * 1000 && at.end <= m.to * 1000 && Math.abs(at.at - was.at) <= 100, `the corrected words keep the time of their place: ${at?.at} — ${was?.at}`);
}

/* == an issue across two sermons, a board that gathers ================================================================================ */
{
  const lib = new CogitaLibrary(baseOf(home), true);
  const { boards } = M.boardsOf(lib.docs('board'));
  const deliveries = deskOf(home).all().filter((e) => e.kind === 'delivery');
  const both = new Map();
  for (const d of deliveries) for (const p of Q.passagesOf(d.data)) for (const i of p.issues) if (i.role === 'core') both.set(i.issue, new Set([...(both.get(i.issue) ?? []), d.id]));
  const issue = [...both].find(([, s]) => s.size === 2)?.[0];
  ok(issue !== undefined, 'one issue is answered in both sermons');
  for (const d of deliveries) {
    const list = Q.passagesOf(d.data);
    const pieces = Q.answerOf(list, issue);
    ok(pieces.length > 0 && pieces.flatMap((x) => x.passages).every((p) => p.issues.some((i) => i.issue === issue && i.role === 'core') || list.some((q) => q.needs.includes(p.id))), 'only core passages and what they need');
    ok(!pieces[0].jump && pieces.slice(1).every((x) => x.jump), 'every jump has its sign');
    const said = Q.saidIndex(list, (id) => boards.get(id));
    for (const b of boards.values()) for (const x of b.items) if (x.board !== undefined) for (const p of said.board(x.board)) ok(said.board(b.id).includes(p), 'a parent gathers what its children say');
  }
}

/* == topics: the questions first ====================================================================================================== */
{
  const issue = { id: '11111111-1111-4111-8111-111111111111', library: 'x', name: 'Why ask?', aliases: ['Asking'] };
  const sermon = (id, topics, issues) => ({ id, topics, text: { id, kind: 'text', data: { issues } } });
  const list = [sermon('a', ['asking', 'Zebra'], []), sermon('b', [], [{ id: 'i1', issue: [issue.id], role: 'main' }]), sermon('c', ['apple'], [{ id: 'i1', issue: [issue.id], role: 'main', proposed: 'yes' }]), sermon('d', [], [])];
  const groups = groupSermons(list, 'topics', [], [issue]);
  eq(groups.map((g) => [g.title, g.issue ?? '', g.sermons.map((s) => s.id)]), [['Why ask?', issue.id, ['a', 'b']], ['apple', '', ['c']], ['Zebra', '', ['a']], ['', '', ['d']]], 'the public room: the question first, its other name is not listed again, a proposed one is not there');
  eq(groupSermons(list, 'topics', []).map((g) => g.title), ['apple', 'asking', 'Zebra', ''], 'without questions the topics are as before');
}

/* == drawn, and read by an assistant ================================================================================================== */
{
  const lib = new CogitaLibrary(baseOf(home), true);
  const world = boardWorld(lib);
  ok(boardWorld(lib) === world, 'made once per state');
  for (const b of world.boards.values()) {
    const s = schemeOf(b, world);
    ok(s.items.length === b.items.length && s.items.every((i) => i.text !== '…' && i.text !== ''), `${b.name}: every item has its words`);
    for (const i of s.items) if (i.child !== undefined) {
      const opened = schemeOf(world.board(i.opens ?? b.items.find((x) => x.id === i.id).board), world);
      ok(i.child.items.every((k) => opened.items.some((o) => o.key === k.key)), `${b.name} › ${i.text}: every element of the child is found again when it is opened`);
    }
    ok(layoutScheme(s, { width: 390, height: 700 }).texts.length >= s.items.length, `${b.name}: can be laid out`);
  }
  ok(world.issues.size > 0 && [...world.issues.values()].some((i) => i.aliases.length > 1) && [...world.issues.values()].some((i) => i.within.length > 0 && world.smaller(i.within[0]).includes(i)), 'issues with other words and with larger ones');
  const map = boardsForAi(lib);
  ok(map.cards.length === world.cards().length && map.issues.every((i) => i.ref.startsWith('@') && i.name) && map.cards.some((c) => c.gap === true) && map.issues.some((i) => Array.isArray(i.aliases) && i.aliases.length > 1 && (i.within === undefined || i.within.every((w) => w.startsWith('@')))), `the map for an assistant: ${JSON.stringify(map.issues[0])}`);
  const said = passagesForAi(deskOf(home).all(), () => []);
  ok(said.rows.length === 2 && !said.cut && said.rows.every((r) => r.cues === true && r.passages.length > 0 && r.passages.every((p) => p.on.length > 0 && p.from < p.to)), 'what was said where, for an assistant');
}

/* == one out of two, two out of one =================================================================================================== */
{
  const at = place();
  await bring(example, at);
  const store = baseOf(at);
  const desk = deskOf(at);
  const write = async (c) => { await store.saveAll(c.save, undefined, c.remove); };
  const yes = async (ids) => write(T.settle(store.all(), T.yesTo(ids)));
  const lib = () => new CogitaLibrary(store, true);
  const passages = (l = lib()) => desk.all().filter((e) => e.kind === 'delivery').map((d) => ({ d, list: Q.movedPassages(Q.passagesOf(d.data), l.moves()) }));
  const lost = () => { const l = lib(); const w = boardWorld(l); return passages(l).flatMap(({ list }) => list.flatMap((p) => [...p.on.filter((o) => { const b = w.board(o.board); const [f, i] = o.item.split('/'); const x = b?.items.find((y) => y.id === f); return b === undefined || (o.item !== '' && (x === undefined || (i !== undefined && !x.inside?.items.some((n) => n.id === i)))); }).map((o) => `${p.id} ${o.board}#${o.item}`), ...p.links.filter((k) => !w.board(k.board)?.links.some((x) => x.id === k.link)).map((k) => `${p.id} ~${k.link}`)])); };
  eq(lost(), [], 'before: every passage finds its board, its element and its connection');
  const proposals = () => [...P.seenOf(store).pending.keys()];
  await yes(proposals());
  eq(proposals(), [], 'everything accepted');
  const world = () => boardWorld(lib());

  /* a card that stands on several boards goes into another one */
  const index = (l = lib()) => { const w = boardWorld(l); return passages(l).map(({ list }) => Q.saidIndex(list, w.board)); };
  const spoken = world().cards().filter((c) => index().some((i) => i.card(c).length > 0) && world().standsOn(c).length > 0);
  const [keep, drop] = [spoken[0], spoken.find((c) => c !== spoken[0] && !world().standsOn(c).some((s) => world().standsOn(spoken[0]).some((k) => k.board === s.board)))];
  const both = new Set(index().flatMap((i) => [...i.card(keep), ...i.card(drop)].map((p) => p.quote)));
  const dropRef = store.own(drop).data._ref;
  await write(J.joinEntries(store.all(), keep, drop, { label: 'old' }));
  ok(store.own(drop) === undefined && !JSON.stringify(store.all().filter((e) => e.kind === 'board').map((e) => e.data)).includes(drop), 'two cards are one: no board names the old one');
  eq(new Set(index().flatMap((i) => i.card(keep).map((p) => p.quote))), both, 'the one that stayed gathers the passages of both');
  eq(lost(), [], 'no passage lost');
  ok(lib().byImportRef(dropRef, 'entity')?.id === keep, 'its lasting name finds the one that stayed');
  const again = await R.previewSet(opened(example), at);
  ok(!JSON.stringify(again.parts.map((x) => x.lines)).includes('nie-ma') && again.parts.every((x) => x.error === undefined), 'the same file can still be read');
  await R.runSet(opened(example), again, at, () => undefined);
  ok(!proposals().some((id) => id === drop) && store.own(drop) === undefined && P.oldWords(P.seenOf(store).byId.get(keep)?.data ?? {}) === null, 'and does not bring the old card back');

  /* two elements of one board */
  const row = world().boards.values();
  const b = [...row].find((x) => x.items.filter((i) => i.card !== undefined).length > 2 && x.links.length > 0);
  const [i1, i2] = b.items.filter((i) => i.card !== undefined);
  const count = passages().reduce((n, x) => n + x.list.filter((p) => p.on.some((o) => o.board === b.id && (o.item === i2.id || o.item === i1.id))).length, 0);
  await write(J.joinItems(store.all(), b.id, i1.id, i2.id));
  ok(!world().board(b.id).items.some((i) => i.id === i2.id) && passages().reduce((n, x) => n + x.list.filter((p) => p.on.some((o) => o.board === b.id && o.item === i1.id)).length, 0) === count, 'two elements are one: the passages of both point at it');
  eq(lost(), [], 'no passage lost with the element');

  /* two boards */
  const parents = [...world().boards.values()].filter((x) => x.items.some((i) => i.board !== undefined));
  const child = world().board(parents[0].items.find((i) => i.board !== undefined).board);
  const other = [...world().boards.values()].find((x) => x.id !== child.id && x.id !== parents[0].id && !x.items.some((i) => i.board !== undefined));
  const under = new Set(index().flatMap((i) => [...i.board(child.id), ...i.board(other.id)].map((p) => p.quote)));
  await write(J.joinBoards(store.all(), other.id, child.id, { label: 'old board', place: () => 'point' }));
  ok(store.own(child.id) === undefined && world().board(parents[0].id).items.some((i) => i.board === other.id), 'two boards are one: the parent shows the one that stayed');
  ok([...under].every((q) => index().some((i) => i.board(other.id).some((p) => p.quote === q))), 'every passage under either of them lies under it');
  eq(lost(), [], 'no passage lost with the board');
  for (const x of world().boards.values()) ok(schemeOf(x, world()).items.every((i) => i.text !== '…'), `${x.name}: whole after joining`);

  /* one card becomes two */
  const card = spoken.find((c) => store.own(c) !== undefined && world().standsOn(c).length > 0);
  const stand = world().standsOn(card)[0];
  const old = store.own(card);
  await write(J.splitCard(store.all(), card, { id: 'neue-karte', kind: old.kind, data: { ...old.data, _ref: undefined } }, [{ ...stand, both: true }]));
  ok(world().board(stand.board).items.filter((i) => i.card === 'neue-karte').length === 1 && world().board(stand.board).items.some((i) => i.id === stand.item && i.card === card), 'one card is two: the new one beside the old');

  /* asked again */
  const { d, list } = passages()[0];
  const hit = new Set([list[0].id]);
  await desk.save({ id: d.id, kind: d.kind, key: d.key, data: { ...d.data, passages: d.data.passages.map(({ proposed, before, ...p }) => p) } });
  const asked = A.askAgain(desk.own(d.id).data, hit, 'joined with another card', (x) => Q.movedRaw(x, lib().moves()));
  eq(asked.passages.filter((p) => p.proposed === 'yes').map((p) => p.id), [...hit], 'only the passage that pointed there is asked again');
  ok(V.visitorData('delivery', asked).passages.length === asked.passages.length && !JSON.stringify(V.visitorData('delivery', asked)).includes('joined with'), 'for a visitor it stays as it was');
  const yesAgain = A.settlePieces(asked, undefined, new Map([[A.pieceKey('passages', list[0].id), { yes: true }]]));
  ok(((p) => p.doubt === undefined && p.proposed === undefined && p.before === undefined)(yesAgain.entry.passages.find((p) => p.id === list[0].id)), 'yes: as before');
  ok(!A.settlePieces(asked, undefined, new Map([[A.pieceKey('passages', list[0].id), { yes: false }]])).entry.passages.some((p) => p.id === list[0].id), 'no: the passage goes, it had no other words to go back to');

  /* a card nobody accepted: no word of it in what a visitor can read */
  const fresh = place();
  await bring(example, fresh);
  const s2 = baseOf(fresh);
  const two = [...P.seenOf(s2).pending.keys()].filter((id) => P.seenOf(s2).byId.get(id).kind !== 'board');
  await s2.saveAll(...((c) => [c.save, undefined, c.remove])(T.settle(s2.all(), T.yesTo([two[0]]))));
  const c = J.joinEntries(s2.all(), two[1], two[0], { label: 'x' });
  await s2.saveAll(c.save, undefined, c.remove);
  ok(s2.own(two[0]) !== undefined && !s2.all().some((e) => e.kind === 'merge') && new CogitaLibrary(s2, true).moves().id(two[1]) === two[0], 'the accepted one stays, and nothing open tells of the other');
}

/* == the walk ========================================================================================================================= */
{
  const world = boardWorld(new CogitaLibrary(baseOf(home), true));
  const fresh = place();
  await bring(example, fresh);
  const look = boardWorld(new CogitaLibrary(baseOf(fresh), true));
  ok(world !== look, 'two bases');
  for (const d of deskOf(fresh).all().filter((e) => e.kind === 'delivery')) {
    const text = deskOf(fresh).own(d.data.texts[0]);
    const roots = Q.boardsOfText(text.data).filter((b) => b.role === 'main').map((b) => b.board);
    const passages = Q.passagesOf(d.data);
    ok(roots.length === 1, 'one main board');
    for (const rate of [1, 1.25, 1.5, 2]) walked(passages, roots, look.board, text.data.title, rate);
    for (const rate of [1, 2]) grown(passages, roots, look, text.data.title, rate);
    faster(passages, roots, look.board);
  }
  const main = deskOf(fresh).all().filter((e) => e.kind === 'text' && Q.boardsOfText(e.data).length > 0);
  ok(main.length === 2, 'two sermons were walked');

  /* one that is made: a home, two boards under it, one more level, and passages of every length */
  const board = (id, items, more = {}) => ({ id, name: id, short: '', about: [], depth: 1, form: 'net', items: items.map((x) => ({ place: 'thing', ...x })), links: [], variants: [], ...more });
  const boards = new Map([
    board('home', [{ id: 'one', card: 'c1' }, { id: 'a', board: 'A' }, { id: 'b', board: 'B' }, { id: 'f', board: 'F', inside: { form: 'chain', flat: true, items: [{ id: 'x', of: 'fx' }], links: [] } }]),
    board('A', [{ id: 'a1', card: 'c2' }, { id: 'deep', board: 'D' }]), board('B', [{ id: 'b1', card: 'c3' }]), board('D', [{ id: 'd1', card: 'c4' }]), board('F', [{ id: 'fx', card: 'c5' }])
  ].map((b) => [b.id, b]));
  const see = (id) => boards.get(id);
  const said = (rows) => { let at = 0; return rows.map(([where, seconds], i) => { const from = at; at += seconds; const [b, item = ''] = where.split('#'); return { id: `p${i}`, from, to: at, quote: where, on: where === '' ? [] : [{ board: b, item }], links: [], kinds: [], issues: [], needs: [] }; }); };
  const names = (list) => list.map((f) => f.trail.map((s) => s.board).join('>'));
  const plan = (rows) => W.planWalk(said(rows), ['home'], see);
  const long = walked(said([['home#one', 9], ['A#a1', 20], ['B#b1', 20], ['D#d1', 20], ['home#one', 9]]), ['home'], see, 'a made one');
  eq(long, ['home', 'home>A', 'home', 'home>B', 'home', 'home>A', 'home>A>D', 'home>A', 'home'], 'from one side to the other the way leads over the common board');
  eq(names(plan([['home#one', 9], ['A#a1', 5], ['home#one', 9]]).stops), ['home', 'home', 'home'], 'a short passage moves nothing');
  eq(plan([['home#one', 9], ['A#a1', 5], ['home#one', 9]]).stops[1].mark, ['a/a1'], 'its thing is marked where it can already be seen: small, in the child');
  eq(plan([['home#one', 9], ['D#d1', 5], ['home#one', 9]]).stops[1].mark, ['a'], 'or the child that holds it');
  eq(names(plan([['home#one', 9], ['A#a1', 4], ['', 4], ['A#a1', 6], ['home#one', 9]]).stops), ['home', 'home>A', 'home>A', 'home>A', 'home'], 'several short ones on the same board are one stay');
  eq(plan([['F#fx', 30]]).stops.map((s) => [W.boardOf(s), s.mark]), [['home', ['f/x']]], 'a block of the board is no board to go to');
  eq(names(W.planWalk(said([['A#a1', 20], ['B#b1', 20]]), ['A', 'B'], see).stops), ['A', 'A>B'], 'without a common board the first one stands in for the home');
  /* hidden, standing back: only exactly this thing, on its board and in the small picture of it */
  const list = said([['home#one', 9], ['A#a1', 20], ['home#a', 9], ['home#b', 9], ['home#one', 60]]);
  list[2].hide = [{ board: 'A', item: 'a1' }]; list[2].back = [{ board: 'home', item: 'one' }]; list[3].hide = [{ board: 'home', item: 'one' }];
  eq(G.growthOf('home', list, see), [{ show: ['one'] }, { show: ['a/a1'] }, { show: ['a'], back: ['one'], hide: ['a/a1'] }, { show: ['b'], hide: ['one'] }, { show: ['one'] }], 'the passages as the steps of the home');
  eq(G.growthOf('A', list, see)[2].hide, ['a1'], 'and of the board on which it really stands');
  eq(G.hideProblems('x', list, see).length, 1, 'hidden and needed again at once: advice');
  eq(Q.movedRaw({ id: 'p', hide: [{ board: 'old', item: 'i' }] }, { item: (b, i) => ({ board: b === 'old' ? 'new' : b, item: i }) }).hide, [{ board: 'new', item: 'i' }], 'after a joining it points at the new one');
}
/** The speed is changed in the middle: at every second the picture stays where it is, no way is cut, every passage is still shown. */
function faster(passages, roots, look) {
  const frame = (list, at) => list[W.frameAt(list, at)];
  const end = passages[passages.length - 1].to;
  for (const [a, b] of [[1, 2], [2, 1], [1, 1.5]]) for (let at = 0; at < end; at += 1.7) {
    const plan = W.planWalk(passages, roots, look, a); const was = W.walkOf(plan, a);
    const now = frame(was, at); const s = plan.stops[now.stop];
    const pin = s === undefined ? null : { passage: s.passage.id, trail: s.trail };
    const next = W.atSpeed(was, W.planWalk(passages, roots, look, b, pin), b, at, b / a);
    ok(W.sameTrail(frame(next, at).trail, now.trail) && frame(next, at).stop === now.stop, `${a}× → ${b}× at ${at.toFixed(1)} s: the picture stays`);
    for (let i = 1; i < next.length; i += 1) { ok(next[i].at >= next[i - 1].at - 1e-9, `${a}× → ${b}×: in order`); ok(W.oneLeg(next[i - 1].trail, next[i].trail), `${a}× → ${b}× at ${at.toFixed(1)} s: one level at a time`); }
    eq(next.filter((f) => f.passage !== undefined).map((f) => f.passage), passages.map((p) => p.id), `${a}× → ${b}× at ${at.toFixed(1)} s: every passage is shown once`);
  }
  const [slow, quick] = [1, 2].map((rate) => W.readWalk(W.planWalk(passages, roots, look, rate), (p) => p.quote, rate).passages);
  const long = (list) => list.reduce((n, p) => n + p.to - p.from, 0);
  ok(Math.abs(long(quick) * 2 - long(slow)) < 1e-6, 'without sound a passage is read in half the time at 2×');
  ok(Math.abs(W.sameMoment(slow, quick, (slow[3].from + slow[3].to) / 2) - (quick[3].from + quick[3].to) / 2) < 1e-6, 'and the reading goes on in the same passage');
}
/** A board grows with the sermon: what is there at every stop, from the time alone; whole at the end; whoever goes in sees where to. */
function grown(passages, roots, world, title, rate) {
  const look = world.board; const plan = W.planWalk(passages, roots, look, rate); const frames = W.walkOf(plan, rate);
  const boards = [...new Set(frames.flatMap((f) => f.trail.map((s) => s.board)))];
  for (const id of boards) {
    const name = `${title} at ${rate}×, ${look(id).name}`; const things = X.thingsOf(schemeOf(look(id), world), world.book); const steps = G.growthOf(id, passages, look);
    const at = (i, also) => X.standsAt(things, steps, i, also);
    eq([...at(passages.length - 1).keys()], [], `${name}: at the end everything stands there`);
    const shown = new Set();
    passages.forEach((p, i) => {
      for (const x of steps[i].show ?? []) { shown.add(x); ok(!X.isEmpty(at(i).get(x)), `${name}, ${p.id}: ${x} is there when it is spoken of`); }
      const stands = at(i); const named = new Set(steps.flatMap((s) => s.show ?? [])); const last = steps.reduce((n, s, k) => (s.show === undefined ? n : k), -1);
      if (i < last) for (const x of things.all) if (named.has(x) && !x.includes('/') && !things.bones.has(x)) eq(!X.isEmpty(stands.get(x)), [...shown].some((y) => y === x || y.startsWith(`${x}/`) || things.links.some((l) => l.id === y && [l.from, l.to].some((e) => e === x || e.startsWith(`${x}/`)))), `${name}, ${p.id}: ${x} only after it was spoken of`);
      for (const l of things.links) if (!X.isEmpty(stands.get(l.id))) ok(!X.isEmpty(stands.get(l.from)) && !X.isEmpty(stands.get(l.to)), `${name}, ${p.id}: ${l.id} has both its ends`);
    });
  }
  for (const f of frames.filter((x) => x.going === true)) { const id = W.boardOf(f); const things = X.thingsOf(schemeOf(look(id), world), world.book); const stands = X.standsAt(things, G.growthOf(id, passages, look), f.stop - 1, f.mark); for (const x of f.mark) ok(!X.isEmpty(stands.get(x)), `${title}: ${x} is there before the way into it begins`); }
}
/** One sermon on three clocks. Gives the boards it shows, one after the other. `rate`: how fast the recording plays; what moves moves in real seconds. */
function walked(passages, roots, look, title, rate = 1) {
  const name = rate === 1 ? title : `${title} at ${rate}×`;
  const plan = W.planWalk(passages, roots, look, rate);
  const sound = W.walkOf(plan, rate);
  const read = W.readWalk(plan, (p) => p.quote, rate);
  eq(plan.stops.map((s) => s.passage.id), passages.map((p) => p.id), `${name}: every passage is a stop`);
  /* by hand: from stop to stop, each way in its whole length */
  const hand = [{ trail: plan.home, mark: [] }];
  for (const s of plan.stops) { const from = hand[hand.length - 1].trail; hand.push(...W.wayOf(from, s.trail).moves, s); }
  const shown = (frames) => frames.map((f) => `${f.trail.map((s) => s.board).join('>')} ${f.mark.join(' ')}`);
  eq(shown(sound), shown(read.frames), `${name}: with the recording and without sound the same frames`);
  eq(shown(sound), shown(hand), `${name}: and by hand`);
  for (const [clock, frames, list, k] of [['recording', sound, passages, rate], ['reading', read.frames, read.passages, 1]]) {
    for (let i = 1; i < frames.length; i += 1) {
      const [a, b] = [frames[i - 1], frames[i]];
      ok(b.at >= a.at - 1e-9, `${name}, ${clock}: in order`);
      ok(W.oneLeg(a.trail, b.trail), `${name}, ${clock}: one level at a time`);
      if (!W.sameTrail(a.trail, b.trail)) { const next = frames.slice(i + 1).find((f) => !W.sameTrail(f.trail, b.trail) || f.passage !== undefined); if (next !== undefined) ok((next.at - b.at) / k >= W.LEG - 1e-6, `${name}, ${clock}: no change is cut (${((next.at - b.at) / k).toFixed(2)} s)`); }
    }
    for (const p of list) {
      const f = frames.find((x) => x.passage === p.id);
      ok(f !== undefined, `${name}, ${clock}: ${p.id} is shown`);
      ok((f.at - p.from) / k <= 4.5, `${name}, ${clock}: ${p.id} is not late (${((f.at - p.from) / k).toFixed(1)} s)`);
      if (p.on.length > 0) ok(f.mark.length > 0 || p.on.every((o) => o.item === ''), `${name}, ${clock}: something is marked at ${p.id}`);
    }
  }
  return sound.map((f) => f.trail.map((s) => s.board).join('>')).filter((b, i, all) => b !== all[i - 1]);
}

/* == one home, few boards: what an import advises ==================================================================================== */
{
  const tell = async (change) => { const doc = copy(example); change(part(doc, 'scriptorium').entries, part(doc, 'knowledge')); const out = await checkImport('collection-set', doc); return { ok: out.ok, texts: out.messages.map((m) => m.text) }; };
  const first = (entries) => ({ text: entries.find((e) => e.kind === 'text' && e.data.boards?.some((b) => b.board === '@tab/prosba')), said: entries.filter((e) => e.kind === 'delivery')[0] });
  eq((await tell(() => undefined)).texts, [], 'the example gives no advice');
  const cases = {
    'hidden and needed again': ['hidden and spoken of again within', (e) => { const s = first(e).said.data.passages; s[2].hide = ['@tab/prosba#prosba']; }],
    'what carries the board is hidden': ['hidden although it carries the board: "prosba"', (e) => { const s = first(e).said.data.passages; s[s.length - 1].hide = ['@tab/prosba#prosba']; }],
    'more is hidden than stays': ['things are hidden', (e, k) => { const s = first(e).said.data.passages; s[s.length - 1].hide = k.boards.find((b) => b.ref === '@tab/zarzut').items.map((x) => `@tab/zarzut#${x.id}`); }],
    'two main boards': ['names several main boards', (e) => { first(e).text.data.boards[1].role = 'main'; }],
    'no main board': ['names no main board', (e) => { delete first(e).text.data.boards; }],
    'a board out of reach': ['the board “Gdy Bóg milczy” cannot be reached', (e) => { const s = first(e).said.data.passages; s[s.length - 1].on.push({ board: '@tab/gdy-cisza', item: 'cisza' }); }],
    'seven boards': ['7 boards in one sermon', (e, k) => { const { text } = first(e); for (let i = 0; i < 3; i += 1) { const ref = `@tab/mehr${i}`; k.boards.push({ ...k.boards.find((b) => b.ref === '@tab/zarzut'), ref, name: `Tablica ${i}` }); k.boards.find((b) => b.ref === '@tab/zarzut').items.push({ id: `m${i}`, place: 'support/nic', board: ref }); text.data.boards.push({ board: ref, role: 'side' }); } }],
    'a change every few seconds': ['changes of board, on average one every', (e) => { first(e).said.data.passages.forEach((p, i) => { p.on = [i % 2 === 0 ? '@tab/prosba#razem' : '@tab/zarzut#nic']; }); }],
    'a stay of a few seconds': ['stays less than 8 s on these boards: “„To nic nie daje””', (e) => { const list = first(e).said.data.passages.filter((p) => p.on.some((o) => o.startsWith('@tab/zarzut'))); list.forEach((p, i) => { p.on = i === 0 ? ['@tab/zarzut#nic'] : ['@tab/prosba#zarzut']; }); list[0].to = list[0].from + 4; list[1].from = list[0].to; }]
  };
  for (const [what, [words, change]] of Object.entries(cases)) {
    const out = await tell(change);
    ok(out.ok, `${what}: it can still be imported — ${out.texts}`);
    ok(out.texts.some((x) => x.includes(words)), `${what} is said by name — ${JSON.stringify(out.texts)}`);
  }
}

/* == the check of a sermon ============================================================================================================== */
{
  const fresh = place();
  await bring(example, fresh);
  const base = baseOf(fresh);
  const desk = deskOf(fresh);
  const lib = new CogitaLibrary(base, true);
  const write = async (parts) => { for (const p of parts) await p.store.saveAll(p.save, undefined, p.remove); };
  const look = (text) => {
    const world = boardWorld(lib);
    const moves = lib.moves();
    const stores = fresh.made.size > 0 ? [...fresh.made.values()].map((x) => x.store).filter((x) => x !== base) : [];
    const said = I.saidAll(I.givenIn(stores), world.board, moves);
    const sheets = { text: K.sheetOf(desk.own(text), stores), deliveries: desk.all().filter((e) => e.kind === 'delivery' && e.data.texts.includes(text)).map((e) => K.sheetOf(e, stores)) };
    const dataOf = (id) => lib.entry(id)?.data;
    return { ...sheets, world, moves, said, stores, dataOf, asked: K.sermonCheck({ ...sheets, world, dataOf, moves, said }) };
  };
  const texts = desk.all().filter((e) => e.kind === 'text' && Q.boardsOfText(e.data).length > 0).map((e) => e.id);
  const kinds = new Set();
  let answers = 0;
  for (const text of texts) {
    let now = look(text);
    ok(now.asked.left.subjects > 0 && now.asked.left.board > 0, 'after an import: subjects and board are asked');
    const doubts = now.asked.listen.length;
    const before = { desk: copy(real(desk)), base: copy(real(base)) };
    const first = L.subjectsFit(now.asked, now.text, now.stores, [base]);
    const back = L.undoOf(first);
    await write(first);
    now = look(text);
    eq(now.asked.left.subjects, 0, 'one yes: the subjects are answered');
    await write(back);
    eq(real(desk).map((e) => [e.id, e.data]), before.desk.map((e) => [e.id, e.data]), 'the way back: as it was');
    await write(L.subjectsFit(look(text).asked, look(text).text, now.stores, [base]));
    now = look(text);
    await write(L.boardFits(now.asked, now.text, now.deliveries, now.stores, [base]));
    now = look(text);
    eq(now.asked.left.board, 0, `one yes: board, labels and ordinary passages (${JSON.stringify(now.asked.news)})`);
    eq(now.asked.left.listen, doubts, 'what somebody was unsure of is still asked');
    answers += 2;
    for (let guard = 0; now.asked.listen.length > 0 && guard < 40; guard += 1) {
      const p = now.asked.listen[0];
      kinds.add(p.kind);
      const sheet = now.deliveries.find((d) => d.entry.id === p.delivery);
      if (p.kind === 'heard') await write(L.heardWrites(sheet, now.stores, p.one.id, { how: 'likely' }).writes);
      else if (p.kind === 'passage') await write(L.passageWrites(sheet, p.passage.id, { yes: true, change: { from: p.from + 0.5 } }, L.namedBy(p.passage, now.world, now.moves, now.dataOf), now.stores, [base]));
      else await write(L.pieceWrites(sheet.entry, now.stores, new Map([[`corrections:${p.note.id}`, { yes: true }]])));
      answers += 1;
      now = look(text);
      ok(!now.asked.listen.some((x) => x.key === p.key), `${p.kind}: answered, the next one comes`);
      if (p.kind === 'heard') { const d = now.deliveries.find((x) => x.entry.id === p.delivery); ok(d.data.transcript.includes(p.one.likely), 'the transcript has the right word'); }
      if (p.kind === 'passage') { const d = now.deliveries.find((x) => x.entry.id === p.delivery); const q = d.data.passages.find((x) => x.id === p.passage.id); ok(q.proposed === undefined && q.doubt === undefined && q.from === p.from + 0.5, 'the passage stands where it was moved to'); }
    }
    for (const m of now.asked.mine) { kinds.add(m.gap ? 'gap' : 'card'); }
  }
  ok(['heard', 'passage', 'gap'].every((k) => kinds.has(k)), `the example shows every kind of question: ${[...kinds]}`);
  /* what becomes of a thing: written in one passage, moved, taken back; whether the passage waits stays as it is */
  {
    const see = look(texts[0]); const sheet = see.deliveries[0]; const passages = see.said.get(sheet.entry.id).passages; const { on: [at] } = passages.find((p) => p.on.length > 0 && !p.on[0].item.includes('/'));
    const before = copy(real(desk)); const from = B.afterIt(passages, at, see.world.board);
    ok(from !== null && B.markOf(passages, at) === null, 'nothing is hidden yet');
    const read = () => look(texts[0]).said.get(sheet.entry.id).passages;
    await write(B.markWrites(sheet, see.stores, at, null, { passage: from, how: 'gone' }, see.moves)); eq(B.markOf(read(), at), { passage: from, how: 'gone' }, 'it goes');
    await write(B.markWrites(look(texts[0]).deliveries[0], see.stores, at, B.markOf(read(), at), { passage: passages[passages.length - 1].id, how: 'back' }, see.moves)); eq(B.markOf(read(), at), { passage: passages[passages.length - 1].id, how: 'back' }, 'it stands back instead, from another passage on');
    await write(B.markWrites(look(texts[0]).deliveries[0], see.stores, at, B.markOf(read(), at), null, see.moves)); eq(real(desk).map((e) => [e.id, e.data]), before.map((e) => [e.id, e.data]), 'it stays: as it was before');
  }
  /* a gap: only my own words fill it */
  const text = texts.find((x) => look(x).asked.mine.some((m) => m.gap));
  const gap = look(text).asked.mine.find((m) => m.gap);
  const role = lib.kind(lib.entity(gap.card).kinds[0]).boards;
  await write(L.baseWrites([base], new Map([[gap.card, { yes: true, words: { [role.role]: '', nazwa: 'moje własne słowa' } }]])));
  ok(!look(text).asked.mine.some((m) => m.card === gap.card) && boardWorld(lib).card(gap.card).gap === false && boardWorld(lib).card(gap.card).text === 'moje własne słowa', 'a gap with my words is a card like any other');
  /* what waits outside a check is not taken along by "accept all" */
  const other = place();
  await bring(example, other);
  const waits = deskOf(other).all().find((e) => e.kind === 'delivery' && (e.data.passages ?? []).some((p) => p.proposed));
  ok((checkedPatch('delivery', waits.data).passages ?? waits.data.passages).every((p, i) => p.proposed === waits.data.passages[i].proposed), '"accept all" elsewhere leaves passages to their check');
  /* two become one: their passages, and only those, are asked again */
  const world = boardWorld(lib);
  const { said, stores } = look(texts[0]);
  const [keep, drop] = world.cards().filter((id) => said.card(id).length > 0);
  const hit = L.pointingAt(said, [drop], world);
  await write(L.askAgainWrites(stores, hit, 'one with another'));
  const again = desk.all().filter((e) => e.kind === 'delivery').flatMap((e) => e.data.passages.filter((p) => p.doubt === 'one with another').map((p) => `${e.id} ${p.id}`)).sort();
  eq(again, hit.flatMap((x) => x.passages.map((p) => `${x.delivery} ${p.id}`)).sort(), 'asked again: exactly the passages that pointed there');
  ok(keep !== drop && again.length > 0, 'and there were some');
  /* a card nobody said keeps its sermon in the queue */
  const waiting = K.cardsWaiting(texts.map((id) => desk.own(id)), world, (id) => lib.entry(id)?.data, lib.moves(), said);
  eq([...waiting].filter(([, n]) => n < 1), [], 'only texts with something open are named');

  /* in a public area what waits lies in the addition of a narrower circle: the same questions, the same answers */
  const pub = place();
  await bring(example, pub);
  const shelf = deskOf(pub);
  const d = shelf.all().find((e) => e.kind === 'delivery' && (e.data.questions ?? []).some((q) => q.heard));
  const aside = V.heldBack('delivery', d.data);
  const near = await pub.create('near', 'scriptorium');
  await shelf.saveAll([{ id: d.id, kind: 'delivery', data: aside.keep }]);
  await near.saveAll([{ id: '20000000-0000-4000-8000-000000000001', kind: 'addition', data: { of: d.id, items: aside.items, fields: aside.fields } }]);
  const both = [shelf, near];
  const sheet = () => K.sheetOf(shelf.own(d.id), both);
  const [m] = H.misheardIn(sheet().data);
  ok(m !== undefined, 'the misheard place is found in the addition');
  await write(L.heardWrites(sheet(), both, m.id, { how: 'likely' }).writes);
  ok(H.misheardIn(sheet().data).every((x) => x.id !== m.id) && shelf.own(d.id).data.transcript.includes(m.likely) && shelf.own(d.id).data.questions === undefined, 'answered there, corrected in the transcript, and no open point lies in the public entry');
  const p = sheet().data.passages.find((x) => x.proposed === 'yes');
  await write(L.pieceWrites(d, both, new Map([[`passages:${p.id}`, { yes: true }]])));
  ok(shelf.own(d.id).data.passages.some((x) => x.id === p.id && x.proposed === undefined) && !near.all()[0].data.items.passages.some((x) => x.id === p.id), 'a yes moves the passage into the entry');
}

/* == undo ============================================================================================================================= */
{
  const fresh = place();
  await bring(example, fresh);
  const undo = U.lastSetImport([baseOf(fresh), deskOf(fresh)]);
  await undo.run(false);
  eq([...real(baseOf(fresh)), ...real(deskOf(fresh))].map((e) => e.kind), ['settings'], 'undone: nothing of the example is left');
}

await rm(workspace, { recursive: true, force: true });
console.log(`boards and passages: ${checks} checks passed`);
