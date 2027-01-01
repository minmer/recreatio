/**
 * 2026-12-31 — CHOOSING A PART OF A WORLD, over the whole program without its screens (the proof of documentation/orbis/ORBIS-FILTERS.md section 8;
 * the invented world is in `orbis-choice-world.mjs`), with real seals and a service in the memory. Nothing real is ever asked.
 *
 *   1  the switch: without it a world with filters is what it was, and a stored choice only rests
 *   2  the four learners: each reaches the end of what they chose, and is never asked anything else
 *   3  the tower that waits
 *   4  from class 5 to class 7 and back
 *   5  switching: writes no answer, only a win that holds already; forgets nothing, the order says nothing
 *   6  the author renames, moves, divides and removes: a win over a part never counts for more than it covered
 *   7  a phone and a computer, one of them offline, and an app from before the filters
 *   8  a year of answers without a choice, against the program from before the filters
 *   9  a link, a visitor, a layer nobody here may read
 *  10  what the screens read: the picture and the numbers while one is choosing, what grey land offers, what is laid out at the start
 *  11  a win by choosing alone; several entrances; a tower that has grown; goals that rest: page, map, goal and numbers say the same
 *
 *   node scripts/app-orbis-choice-check.mjs [part …]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as W from './orbis-choice-world.mjs';

globalThis.__orbisKitMore = (app) => `export { setTrial, trialOn } from '${app}core/trials'; export { sayings } from '${app}orbis/ui/choice/said'; export { schoolYear, withFilter } from '${app}orbis/run/chosen';\nexport { slowLevel } from '${app}orbis/core/parts';`.replace(/export \{ slowLevel.*$/, '');
const kit = await import('./orbis-session-kit.mjs');
const { check, DAY, HOME, imports, newArea, newSeat, PUBLIC, score, seeded, service, signedIn, tidy, visiting } = kit;
/** What this tab keeps for a visit. */
const inTab = new Map();
globalThis.sessionStorage = { getItem: (k) => inTab.get(k) ?? null, setItem: (k, v) => { inTab.set(k, String(v)); }, removeItem: (k) => { inTab.delete(k); }, key: (i) => [...inTab.keys()][i] ?? null, get length() { return inTab.size; } };
/** The last state of the program that knew no filters. */
const BEFORE = '11a378013';
const only = process.argv.slice(2).map(Number);
const wanted = (n) => only.length === 0 || only.includes(n);

const START = Date.now() - 400 * DAY;
let clock = START;
const now = () => clock;
const RIGHT = { right: 1 }, WRONG = { right: 0, key: '1' };
const closing = [];
const open = async (who, library, over = {}) => {
  service.as = who.ring === null ? null : 'anna';
  const got = await who.M.session.openSession(who.ring, library, { holder: who.holder, now, random: seeded(7), choosing: true, ...over });
  if ('trouble' in got) throw new Error(got.trouble.text);
  closing.push(got.session);
  await got.session.quiet();
  return got.session;
};
const HEAD = (kind, handle) => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection: handle });
const HANDLES = new Map();
const newWorld = async (who, area, handle, docs) => {
  service.as = 'anna';
  const id = await who.M.layer.createLayer(who.ring, area, { handle, title: handle, language: 'en', audience: '', viewpoint: '' });
  await imports(who, id, docs);
  HANDLES.set(handle, id);
  return id;
};
/** Names for the ids of an opened world. */
const namesOf = (s) => {
  const id = new Map(), name = new Map(), extra = new Map(s.world.filters.map((f) => [f.name, f.id]));
  for (const [k, t] of s.world.towers) { id.set(t.name, k); name.set(k, t.name); }
  return { id, name, extra, region: new Map([...s.world.regions].map(([k, r]) => [r.name, k])) };
};
const pick = (s, tracks, extras = [], single = []) => { const n = namesOf(s); return { tracks, extras: extras.map((e) => n.extra.get(e)), single: single.map((t) => n.id.get(t)), own: [] }; };
const tags = (tracks, extras) => new Set([...tracks.flatMap((t) => [4, 5, 6, 7, 8].filter((k) => k <= t.class).map((k) => `${Object.entries(W.SUBJECTS).find(([, s]) => s === t.subject)[0]}${k}`)), ...extras.map((e) => Object.entries(W.EXTRAS).find(([, x]) => x === e)[0])]);
const play = async (run, right = () => true, most = 400) => {
  const asked = [];
  for (let n = 0; n < most; n += 1) { const turn = await run.next(); if (turn === null) return asked; asked.push(turn); await run.answer(turn, right(turn, n) ? RIGHT : WRONG); clock += 10_000; }
  throw new Error('a run without an end');
};
/** Conquers whatever may be conquered, until nothing more can be. Back: every question that was asked. */
const learnAll = async (s, order = (ids) => ids) => {
  const asked = [];
  for (let round = 0; round < 40; round += 1) {
    const open = order([...s.world.towers.keys()].filter((id) => { const c = s.chosen.tower(id); return (c === null || c.how === 'chosen' || c.how === 'along') && s.look(id).level < 1; }));
    if (open.length === 0) return { asked, left: [] };
    let any = false;
    for (const id of open) {
      if (s.look(id).level >= 1) continue;
      let run;
      /* Only by the way of the author: a tower may be opened at any time, but then nobody would notice a dead end. */
      if ((await s.page(id)).missing.length > 0) continue;
      try { run = await s.startTower(id); } catch { continue; }
      const its = await play(run);
      asked.push(...its);
      any ||= its.length > 0;
    }
    if (!any) return { asked, left: open.filter((id) => s.look(id).level < 1).map((id) => s.world.towers.get(id).name) };
  }
  return { asked, left: ['never ends'] };
};
const picture = (s) => JSON.stringify([...s.world.towers.keys()].map((id) => { const { level, care } = s.look(id), c = s.chosen?.tower(id) ?? null; return [level, care, c && [c.how, c.on, c.grown]]; }));
const batches = () => service.batches.filter((b) => b.kind === 'answers' || b.kind === 'orbis-answers' || true).length;

let folder = null;
try {
  const A = await signedIn('pc');
  const L = await newWorld(A, PUBLIC, 'school', [...W.world(), W.filters()]);

  /* ══ 1. The switch ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(1)) {
    const off = await open(A, L, { choosing: undefined });
    check('1 the switch is off until somebody switches it on', [A.M.trialOn('orbis-filters'), off.chosen === undefined, off.region(null)], [false, true, { towers: 65, won: 0, due: 0, warn: 0, fallen: 0 }]);
    A.M.knowWho({ accountId: 'anna' });
    check('1 it is remembered for the account', [A.M.setTrial('orbis-filters', true), A.M.trialOn('orbis-filters')], [true, true]);
    const on = await open(A, L, { choosing: undefined });
    check('1 with it there is something to choose, and nothing is chosen for anybody', [on.chosen.none, on.chosen.part, on.chosen.now, on.region(null)], [false, false, null, { towers: 65, won: 0, due: 0, warn: 0, fallen: 0 }]);
    const sent = service.batches.length, answers = on.learner.answers.size;
    on.chosen.set(pick(on, W.upTo(5), ['malopolska']));
    check('1 a part of it is there', [on.chosen.part, on.region(null).towers < 40], [true, true]);
    await on.end();
    check('1 no answer was written for it, only the choice, twice', [on.learner.answers.size - answers, service.batches.slice(sent).map((b) => b.kind)], [0, ['answers', 'values']]);
    A.M.setTrial('orbis-filters', false);
    const again = await open(A, L, { choosing: undefined });
    check('1 switched off: the whole world, no mark, no number', [again.chosen === undefined, again.region(null), again.look([...again.world.towers.keys()][0])], [true, { towers: 65, won: 0, due: 0, warn: 0, fallen: 0 }, { level: 0, care: 0 }]);
    again.setGoals([{ kind: 'tower', id: [...again.world.towers.keys()][3] }]);
    await again.end();
    const back = await open(A, L);
    check('1 the choice only rested, also while something else was written', [back.chosen.now?.tracks.length, back.goals.length], [3, 1]);
    back.setGoals([]);
    back.chosen.set({ tracks: [], extras: [], single: [], own: [] });
    check('1 nothing chosen any more: the whole world', [back.chosen.part, back.region(null).towers], [false, 65]);
    await back.end();
    const V = await visiting('nobody');
    check('1 a visitor never has the switch', [V.M.trialOn('orbis-filters'), V.M.setTrial('orbis-filters', true), (await open(V, L, { choosing: undefined })).chosen], [false, false, undefined]);
  }

  /* ══ 2. Four learners ════════════════════════════════════════════════════════════════════════════════════════════════ */
  const people = {
    'class 5, from Kraków': [W.upTo(5), ['malopolska']],
    'at home: maths 7, the others 5': [[...W.upTo(7, ['maths']), ...W.upTo(5, ['history', 'geography'])], []],
    'class 5, and planes': [W.upTo(5), ['planes']],
    'grown up: knots only': [[], ['knots']]
  };
  if (wanted(2)) for (const [who, [tracks, extras]] of Object.entries(people)) {
    const P = await visiting(`learner ${who}`, who), s = await open(P, L), n = namesOf(s), tag = tags(tracks, extras);
    s.chosen.set(pick(s, tracks, extras));
    /* What an extra needs is there whole, also where a class has only a part of the tower: both together. */
    const extra = new Set(Object.entries(W.EXTRAS).filter(([, x]) => extras.includes(x)).map(([t]) => t)), whole = new Set();
    const below = (r) => { for (const name of r.needs) if (!whole.has(name)) { whole.add(name); below(W.ROW.get(name)); } };
    for (const r of W.ROWS) if (r.parts.some((p) => extra.has(p))) below(r);
    const own = (r) => (r.parts.some((p) => tag.has(p)) && whole.has(r.name) ? r.parts : r.parts.filter((p) => tag.has(p))).length;
    const wrong = W.ROWS.filter((r) => { const c = s.chosen.tower(n.id.get(r.name)); return own(r) > 0 ? c.on !== own(r) || (c.how !== 'chosen' && c.how !== 'waits') : c.how !== 'hidden' && c.how !== 'along'; }).map((r) => r.name);
    check(`2 ${who}: exactly what they chose is there`, wrong, []);
    const before = s.chosen.try(s.chosen.now).extent;
    check(`2 ${who}: the sentence and the map say the same`, [before.towers, before.along, before.won], [s.region(null).towers + (s.region(null).along?.towers ?? 0), s.region(null).along?.towers ?? 0, 0]);
    const seen = await learnAll(s);
    check(`2 ${who}: reaches the end (${before.towers} towers, ${seen.asked.length} questions)`, seen.left, []);
    const after = s.chosen.try(s.chosen.now).extent;
    check(`2 ${who}: everything is conquered`, [after.won, s.region(null).won, s.region(null).due], [before.towers, s.region(null).towers, 0]);
    const shown = (turn) => turn.content !== undefined && s.chosen.tower(turn.question.split('?')[0]) !== null && ['chosen', 'along'].includes(s.chosen.tower(turn.question.split('?')[0]).how);
    check(`2 ${who}: never asked for something hidden`, seen.asked.filter((q) => !shown(q)).map((q) => q.content.prompt), []);
    clock += 60 * DAY;
    const later = await open(P, L), due = await play(await later.startRepeat(null));
    check(`2 ${who}: repetition asks only for it (${due.length})`, [due.length > 0, due.filter((q) => !shown(q)).length, later.region(null).towers], [true, 0, s.region(null).towers]);
    const arena = await play(await later.startArena([...later.world.regions.values()].find((r) => later.region(r.id).towers > 0).id));
    check(`2 ${who}: so does the arena`, arena.filter((q) => !shown(q)).length, 0);
    await later.end(); await s.end();
  }

  /* ══ 3. The tower that waits ═════════════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(3)) {
    const P = await visiting('waits', 'waits'), s = await open(P, L), n = namesOf(s), p7 = n.id.get('p7'), m12 = n.id.get('m12');
    s.chosen.set(pick(s, [...W.upTo(7, ['maths', 'physics'])]));
    const it = () => { const c = s.chosen.tower(p7); return [c.how, c.waitsFor.map((w) => [s.world.towers.get(w.tower).name, w.step.subject, w.step.class])]; };
    check('3 physics 7 with maths 7: one tower waits, and says for what', it(), ['waits', [['m12', 'maths', 8]]]);
    check('3 it stands in no number', [s.chosen.try(s.chosen.now).extent.waits, s.chosen.progress({ curriculum: 'pl-2017', subject: 'physics', class: 7 }).towers], [1, 6]);
    const seen = await learnAll(s);
    check('3 everything else can be learned to the end', [seen.left, s.look(p7).level], [[], 0]);
    const tower = await s.page(p7);
    check('3 its page names what is missing', tower.missing.map((id) => n.name.get(id)), ['m12']);
    const kept = s.chosen.now;
    s.chosen.set(pick(s, [...W.upTo(8, ['maths']), ...W.upTo(7, ['physics'])]));
    check('3 with maths 8 it waits no longer', it(), ['chosen', []]);
    s.chosen.set(kept);
    check('3 back at 7 it waits again', it()[0], 'waits');
    s.chosen.add(m12);
    check('3 going there: this one tower joins, with what it needs', [s.chosen.tower(m12).how, s.chosen.now.single.length], ['chosen', 1]);
    await play(await s.startTower(m12));
    s.chosen.set(kept);
    check('3 conquered singly, and then not chosen any more: it waits for nothing', [s.look(m12).level >= 1 || s.chosen.tower(m12).how === 'hidden', it()[0]], [true, 'chosen']);
    await play(await s.startTower(p7));
    check('3 and it can be conquered', s.look(p7).level >= 1, true);
    /* An extra knows no class. */
    s.chosen.set(pick(s, W.upTo(4, ['maths']), ['planes']));
    check('3 planes bring everything they need, of whatever class', [s.chosen.try(s.chosen.now).extent.waits, s.chosen.tower(n.id.get('p5')).how, n.name.get(s.chosen.tower(n.id.get('p5')).cameFor.top)], [0, 'along', 'x1']);
    await s.end();
  }

  /* ══ 4. From class 5 to class 7 ══════════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(4)) {
    const P = await visiting('grows', 'grows'), s = await open(P, L), n = namesOf(s), at = (name) => s.chosen.tower(n.id.get(name));
    s.chosen.set(pick(s, W.upTo(5, ['maths'])));
    await learnAll(s);
    check('4 class 5: fractions as far as they are there', [at('m4').on, at('m4').of, at('m4').coming.map((c) => c.step.class), at('m4').grown, s.look(n.id.get('m4')).level >= 1], [3, 5, [6, 6], null, true]);
    const page = await s.page(n.id.get('m4'));
    check('4 its page: only these groups, only their slides, only their questions', [page.groups.length, page.slides.map((x) => x.name), page.practice.length], [3, ['why', 'all', 's-a', 's-b', 's-c'], 3]);
    const five = picture(s), stored = P.M === null ? 0 : JSON.stringify([...s.learner.wins.values(), ...s.learner.parts.values()]);
    s.chosen.set(pick(s, W.upTo(7, ['maths'])));
    await s.quiet();
    check('4 class 7: the tower has grown: 3 of now 5, and it does not count as more', [at('m4').on, at('m4').grown, s.look(n.id.get('m4')).level, at('m4').coming, s.chosen.try(s.chosen.now).extent.won], [5, 3, 0, [], 10]);
    check('4 what stands above it stays open, and new towers are there', [s.look(n.id.get('m5')).level >= 1, at('m9').how, s.region(null).towers > 9], [true, 'chosen', true]);
    const page7 = await s.page(n.id.get('m5'));
    check('4 nothing is missing beneath', page7.missing, []);
    await play(await s.startTower(n.id.get('m4')));
    check('4 the rest is conquered', [at('m4').grown, s.look(n.id.get('m4')).level >= 1], [null, true]);
    await learnAll(s);
    check('4 class 7 to the end', [s.region(null).won, s.region(null).due], [s.region(null).towers, 0]);
    s.chosen.set(pick(s, W.upTo(5, ['maths'])));
    await s.quiet();
    check('4 back at class 5: nothing is lost', [s.region(null).won, at('m4').on, at('m4').how], [s.region(null).towers, 3, 'chosen']);
    void five; void stored;
    const fresh = await open(P, L);
    check('4 opened again: the same picture', picture(fresh), picture(s));
    await fresh.end(); await s.end();
  }

  /* ══ 5. Switching ════════════════════════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(5)) {
    const { next } = seeded(11), int = (k) => Math.floor(next() * k);
    let differ = 0, wrote = 0, compared = 0, lost = 0, kept = 0;
    for (let life = 0; life < 6; life += 1) {
      const P = await visiting(`switch-${life}`, `switch-${life}`), s = await open(P, L), pictures = new Map(), n = namesOf(s);
      const some = () => { const subjects = Object.values(W.SUBJECTS).filter(() => next() < 0.5); return pick(s, subjects.flatMap((x) => W.upTo(4 + int(5), [x], next() < 0.8 || x !== 'maths' ? 'pl-2017' : 'pl-2026')), ['malopolska', 'planes', 'knots'].filter(() => next() < 0.3), next() < 0.2 ? [W.ROWS[int(W.ROWS.length)].name] : []); };
      const choices = [some(), some(), some(), { tracks: [], extras: [], single: [], own: [] }];
      for (let step = 0; step < 14; step += 1) {
        s.chosen.set(choices[int(choices.length)]);
        const open = [...s.world.towers.keys()].filter((id) => ['chosen', 'along'].includes(s.chosen.tower(id)?.how ?? 'chosen') && s.look(id).level < 3);
        for (let k = 0; k < 3 && open.length > 0; k += 1) { try { await play(await s.startTower(open[int(open.length)]), () => next() < 0.8); } catch { /* locked */ } }
        clock += int(20) * DAY / 4;
      }
      /* From here on nobody answers: whatever was chosen in between, the same choice shows the same. */
      await s.quiet();
      const all = s.learner.answers.size + s.learner.wins.size + s.learner.parts.size;
      const answers = s.learner.answers.size, firsts = [];
      const known = () => [...s.world.towers.keys()].map((id) => [s.look(id).level, s.chosen.tower(id)?.grown ?? null, s.chosen.wonAlready(id)]);
      let settled = all;
      for (let k = 0; k < 20; k += 1) {
        const at = k < 2 * choices.length ? k % choices.length : int(choices.length);
        s.chosen.set(choices[at]);
        await s.quiet();
        /* Once each choice was there, everything that holds is stored; the first time a win over less may still come to light. */
        if (k < choices.length) { firsts.push(known()); settled = s.learner.answers.size + s.learner.wins.size + s.learner.parts.size; continue; }
        if (k < 2 * choices.length) lost += known().filter(([level, , won], i) => level < firsts[at][i][0] || (firsts[at][i][2] && !won)).length;
        const now5 = picture(s);
        if (!pictures.has(at)) pictures.set(at, now5); else { compared += 1; if (pictures.get(at) !== now5) differ += 1; }
      }
      wrote += s.learner.answers.size + s.learner.wins.size + s.learner.parts.size - settled + s.learner.answers.size - answers;
      kept += settled - all;
      await s.end();
      const again = await open(P, L);
      for (const [at, was] of pictures) { again.chosen.set(choices[at]); await again.quiet(); compared += 1; if (picture(again) !== was) { differ += 1; } }
      await again.end();
      void n;
    }
    check(`5 the same choice shows the same, whatever was on before, also opened anew (${compared} times)`, differ, 0);
    check(`5 switching makes no answer; a win that holds by it is stored, once (${kept})`, wrote, 0);
    check('5 and nothing is ever lower for it', lost, 0);
  }

  /* ══ 6. The author changes the world ═════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(6)) {
    const { next } = seeded(23), int = (k) => Math.floor(next() * k);
    let judged = 0, tooMuch = [], partWins = 0, stood = 0;
    for (let life = 0; life < 8; life += 1) {
      const handle = `own${life}`, own = await newWorld(A, PUBLIC, handle, [...W.world(handle), W.filters(handle)]);
      const P = await visiting(`author-${life}`, `author-${life}`);
      let s = await open(P, own);
      const five = W.upTo(5 + int(2), ['maths', 'history', 'geography']);
      s.chosen.set(pick(s, five, ['malopolska']));
      await learnAll(s, (ids) => ids.filter((_, i) => (i + life) % 4 !== 0));
      await s.end();
      for (let turn = 0; turn < 4; turn += 1) {
        const n = namesOf(s), part = ['m4', 'g3', 'g4', 'h2', 'h4', 'h6', 'f3'][int(7)], id = n.id.get(part), region = W.ROW.get(part).region, how = int(5);
        const now6 = s.world.towers.get(id).groups.length;
        service.as = 'anna';
        try {
          await imports(A, own, how === 0 ? [{ ...HEAD('tower', handle), tower: { name: part, groups: [{ name: `renamed-${turn}`, was: turn === 0 ? 'a' : `renamed-${turn - 1}` }] } }]
            : how === 1 ? [{ ...HEAD('region', handle), region: { name: region === 'recent' ? 'maps' : 'recent' }, towers: [{ name: part }] }]
            : how === 2 ? [{ ...HEAD('tower', handle), tower: { name: part, groups: [{ name: `new-${turn}`, title: 'New' }], questions: [{ name: `new-${turn}`, groups: [`new-${turn}`], ask: { form: 'one', prompt: 'New?', options: ['This', 'That'], correct: 0 } }] } }, { ...HEAD('filter', handle), filters: [{ name: 'malopolska', groups: [`${part}/new-${turn}`] }] }]
            : how === 3 && now6 > 2 ? [{ ...HEAD('tower', handle), tower: { name: part, remove: { groups: ['b'], questions: ['q-b1', 'q-b2'], slides: ['s-b'] } } }]
            : [{ ...HEAD('filter', handle), filters: [{ name: 'malopolska', groups: [`${part}/c`] }] }]);
        } catch (e) { if (!/still|missing|cover|name/i.test(e.message)) throw e; }
        s = await open(P, own);
        /* From the words of the order: a tower is won now if one stored win covers all that is there now, or if at one moment everything there was known well enough. */
        for (const [tower] of s.world.towers) {
          const c = s.chosen.tower(tower), level = s.look(tower).level;
          if (c === null || c.how === 'hidden' || c.how === 'waits') continue;
          const there = s.standing.sieve.groupsOf(tower);
          const its = [...s.learner.parts.values()].filter((w) => w.tower === tower), whole = [...s.learner.wins.values()].some((w) => w.tower === tower);
          partWins += its.length;
          if (level < 1) continue;
          stood += 1;
          judged += 1;
          const covers = whole || its.some((w) => there.every((g) => w.of.includes(g)));
          const known = there.every((g) => (s.standing.value(g) ?? 0) > 0);
          if (!covers && c.grown === null && !known) tooMuch.push([handle, turn, how, s.world.towers.get(tower).name, there.length, its.map((w) => w.of.length)]);
          if (c.grown !== null && (c.grown >= there.length || c.grown < 1)) tooMuch.push(['grown', s.world.towers.get(tower).name, c.grown, there.length]);
        }
        await s.end();
      }
    }
    check(`6 no win over a part counts for more than it covered (${judged} towers judged, ${partWins} wins over a part, ${stood} won)`, [tooMuch, partWins > 50], [[], true]);
  }

  /* ══ 7. A phone and a computer ═══════════════════════════════════════════════════════════════════════════════════════ */
  let older = null;
  if (wanted(7) || wanted(8)) {
    folder = await mkdtemp(join(tmpdir(), 'orbis-before-filters-'));
    const root = fileURLToPath(new URL('../../', import.meta.url));
    execFileSync('git', ['-C', root, 'archive', '--format=tar', '-o', join(folder, 'old.tar'), BEFORE, 'frontend/src/app', 'frontend/src/locales']);
    execFileSync('tar', ['-xf', 'old.tar'], { cwd: folder });
    older = await kit.versionOf(`${join(folder, 'frontend', 'src', 'app').replace(/\\/g, '/')}/`);
  }
  if (wanted(7)) {
    const own = await newWorld(A, HOME, 'two', [...W.world('two'), W.filters('two')]);
    const phone = await signedIn('phone'), pc = await signedIn('computer');
    let a = await open(phone, own);
    const n = namesOf(a);
    a.chosen.set(pick(a, W.upTo(5, ['maths'])));
    await play(await a.startTower(n.id.get('m1'))); await play(await a.startTower(n.id.get('m2'))); await play(await a.startTower(n.id.get('m4')));
    a.setGoals([{ kind: 'tower', id: n.id.get('m5') }]);
    await a.end();
    let b = await open(pc, own);
    await b.quiet();
    check('7 the other device: the same choice, the part that was won, the goal', [b.chosen.now?.tracks[0]?.class, b.look(n.id.get('m4')).level >= 1, b.chosen.tower(n.id.get('m4')).on, b.goals.length], [5, true, 3, 1]);
    /* The computer is offline, chooses something else and learns; the phone goes on meanwhile. */
    service.off = true;
    clock += 60_000;
    b.chosen.set(pick(b, W.upTo(6, ['maths'])));
    await play(await b.startTower(n.id.get('m4')));
    const offline = picture(b);
    await b.end();
    service.off = false;
    clock += 60_000;
    a = await open(phone, own);
    await play(await a.startTower(n.id.get('m5')));
    await a.end();
    b = await open(pc, own);
    await b.quiet(); await b.retry();
    check('7 online again: the newest choice, and what both learned', [b.chosen.now.tracks[0].class, b.look(n.id.get('m4')).level >= 1, b.chosen.tower(n.id.get('m4')).grown, b.look(n.id.get('m5')).level >= 1], [6, true, null, true]);
    await b.end();
    void offline;
    a = await open(phone, own);
    await a.quiet();
    check('7 the phone follows', [a.chosen.now.tracks[0].class, a.look(n.id.get('m4')).level >= 1], [6, true]);
    await a.end();
    /* An app from before the filters, and for a while only that. */
    const old = await signedIn('old-phone', older);
    service.as = 'anna';
    const opened = await old.M.session.openSession(old.ring, own, { holder: old.holder, now, random: seeded(7) });
    check('7 an older app opens the world, whole', ['session' in opened, opened.session?.region(null).towers], [true, 65]);
    const o = opened.session;
    await o.quiet();
    clock += 60_000;
    o.setGoals([{ kind: 'tower', id: n.id.get('m6') }]);
    await play(await o.startTower(n.id.get('f1')));
    o.keepPlace('{"x":1,"y":2,"s":0.5}');
    await o.end();
    clock += 600_000;
    const o2 = (await old.M.session.openSession(old.ring, own, { holder: old.holder, now, random: seeded(7) })).session;
    await o2.quiet();
    await play(await o2.startTower(n.id.get('f2'))).catch(() => undefined);
    await o2.end();
    /* Every device that knew the choice is gone. */
    for (const d of ['phone', 'computer']) kit.disks.delete(d);
    const fresh = await signedIn('new-phone'), f = await open(fresh, own);
    await f.quiet();
    const m4 = f.chosen.tower(n.id.get('m4'));
    check('7 a new device after that: choice, goal and the part that was won are all there', [f.chosen.now?.tracks[0]?.class, f.goals.map((g) => n.name.get(g.id)), m4?.how, f.look(n.id.get('m4')).level >= 1, f.learner.parts.size > 0, f.look(n.id.get('f1')).level >= 1], [6, ['m6'], 'chosen', true, true, true]);
    f.setGoals([]);
    await f.end();
    const last = await open(await signedIn('last-phone'), own);
    check('7 and the choice stands in the document again', [last.doc.doc.choice?.tracks[0].class, last.goals.length], [6, 0]);
    await last.end();
  }

  /* ══ 8. A year without a choice ══════════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(8)) {
    const with8 = await newWorld(A, HOME, 'year', W.world('year'));
    const year = async (version, over, days = 365) => {
      service.batches = service.batches.filter((b) => b.libraryId.toLowerCase() !== with8.toLowerCase());
      kit.disks.delete('year');
      clock = START;
      const { next } = seeded(99), int = (k) => Math.floor(next() * k), P = await signedIn('year', version), trace = [];
      service.as = 'anna';
      const opened = async () => { const got = await P.M.session.openSession(P.ring, with8, { holder: P.holder, now, random: seeded(7), ...over }); await got.session.quiet(); return got.session; };
      let s = await opened();
      const ids = [...s.world.towers.keys()], tops = s.world.top;
      /* Towers far away get their dates in the background, and batches go out by a clock: both are waited for, or a program would differ from itself. */
      const say = async () => { await s.quiet(); await s.learner.flush(); note(); };
      const note = () => trace.push(JSON.stringify([ids.map((id) => [s.tower(id), s.look(id), s.world.towers.get(id).groups.map((g) => s.group(g))]), [null, ...s.world.regions.keys()].map((r) => s.region(r)), s.goals, s.spacing]));
      for (let day = 0; day < days; day += 1 + int(6)) {
        clock = START + day * DAY;
        const what = int(6);
        const right = () => next() < 0.78;
        const run = what < 3 ? await s.startTower(ids[int(ids.length)]).catch(() => null) : what === 3 ? await s.startArena(tops[int(tops.length)]).catch(() => null) : what === 4 ? await s.startRepeat(null) : null;
        let k = 0;
        if (run !== null) for (let turn = await run.next(); turn !== null && k < 12; turn = await run.next()) { k += 1; trace.push(JSON.stringify([turn.question, turn.influence, turn.groups, run.left])); const out = await run.answer(turn, right() ? RIGHT : WRONG); trace.push(JSON.stringify([out.won, out.groups])); clock += 9000; }
        if (what === 5) { const id = ids[int(ids.length)], page = await s.page(id); trace.push(JSON.stringify(page, (k, v) => (k === 'groups' && typeof v?.[0] === 'string' ? undefined : v))); s.setGoals(int(2) === 0 ? [] : [{ kind: 'tower', id }]); trace.push(JSON.stringify([...(await s.tree()).nodes].length)); }
        await say();
        if (int(8) === 0) { await s.end(); s = await opened(); await say(); }
      }
      await s.end();
      const sent = service.batches.filter((b) => b.libraryId.toLowerCase() === with8.toLowerCase()).map((b) => [b.kind, b.sealed.length]);
      return { trace, sent };
    };
    const same = (a, b) => { const at = a.trace.findIndex((x, i) => x !== b.trace[i]); if (at >= 0) { let k = 0; while (a.trace[at][k] === b.trace[at]?.[k]) k += 1; console.log(`     before: …${a.trace[at].slice(Math.max(0, k - 150), k + 150)}\n     now:    …${b.trace[at]?.slice(Math.max(0, k - 150), k + 150)}`); } return [at, a.trace.length === b.trace.length, JSON.stringify(a.sent) === JSON.stringify(b.sent)]; };
    const main = await year(older, {}), mine = await year(undefined, { choosing: false }), chosen = await year(undefined, { choosing: true });
    const twice = await year(older, {});
    check('8 the program from before the filters says the same twice', same(main, twice), [-1, true, true]);
    check(`8 a year of answers (${main.trace.length} notes, ${main.sent.length} batches): field by field as before the filters`, same(main, mine), [-1, true, true]);
    check('8 the same with the switch on, in a world without filters', same(main, chosen), [-1, true, true]);
    await imports(A, with8, [W.filters('year')]);
    /* The numbers of the layers' state are part of nothing that is compared. */
    const filtered = await year(undefined, { choosing: false }), none8 = await year(undefined, { choosing: true });
    check('8 with 28 filters in the world and the switch off: the same', same(main, filtered), [-1, true, true]);
    check('8 with 28 filters in the world, the switch on and nothing chosen: the same', same(main, none8), [-1, true, true]);
    const old8 = await year(older, {}, 60);
    check('8 the app from before the filters learns in it as ever', [old8.trace.length > 20, old8.trace.every((x, i) => x === main.trace[i])], [true, true]);
  }

  /* ══ 9. Who may not read ═════════════════════════════════════════════════════════════════════════════════════════════ */
  if (wanted(9)) {
    /* A club above the school, in a group nobody else reads; it names things of both. */
    service.as = 'anna';
    const SECRET = newArea({ read: ['anna'], write: ['anna'] });
    const club = await A.M.layer.createLayer(A.ring, SECRET, { handle: 'club', title: 'Club', language: 'en', audience: '', viewpoint: '', base: { library: L, state: 0 } });
    await imports(A, club, [
      { ...HEAD('world', 'club'), world: { title: 'Club' }, regions: [{ name: 'secret-place', title: 'Secret place' }] },
      { ...HEAD('region', 'club'), region: { name: 'secret-place' }, towers: [{ name: 'treasure', title: 'The treasure', minutes: 5, entrances: [{ name: 'in', needs: ['school:m1'] }], slides: [{ name: 's', text: 'x' }], groups: [{ name: 'a', title: 'A' }], questions: [{ name: 'q', groups: ['a'], ask: { form: 'one', prompt: 'Treasure?', options: ['a', 'b'], correct: 0 } }] }] },
      { ...HEAD('region', 'club'), region: { name: 'school:ropes' }, towers: [{ name: 'hidden-knot', title: 'Hidden knot', minutes: 5, entrances: [{ name: 'in', needs: ['school:s1'] }], slides: [{ name: 's', text: 'x' }], groups: [{ name: 'a', title: 'A' }], questions: [{ name: 'q', groups: ['a'], ask: { form: 'one', prompt: 'Knot?', options: ['a', 'b'], correct: 0 } }] }] },
      { ...HEAD('filter', 'club'), filters: [{ name: 'treasure-hunt', title: 'Treasure hunt', for: 'Members', regions: ['secret-place', 'school:krakow'] }] }
    ]);
    const s = await open(A, club), everything = (x) => JSON.stringify([x.chosen.offer, [...x.world.regions.keys()].map((r) => x.chosen.brings(r).map((b) => [b.filter.name, b.towers])), x.region(null)]);
    const ropes = namesOf(s).region.get('ropes');
    check('9 a member sees the club: its filter, and its knot in the region of the base', [everything(s).includes('treasure-hunt'), s.chosen.brings(ropes).find((b) => b.filter.name === 'knots').towers], [true, 6]);
    /* Somebody whose choice names it all, from a time or a place where they could. */
    const hidden = pick(s, W.upTo(5, ['maths']), ['treasure-hunt', 'knots'], ['treasure', 'hidden-knot']);
    await s.end();
    const seat = await newSeat('link-9', 'Ida Invented', [PUBLIC]);
    const pupil = await visiting('pupil', 'pupil');
    const readers = { 'a visitor': [await visiting('visitor-9'), { holder: undefined }], 'somebody with a link': [pupil, { holder: undefined }] };
    for (const [who, [P, over]] of Object.entries(readers)) {
      if (who !== 'a visitor') seat.hold(P.M);
      const v = await open(P, L, over);
      const plain = everything(v);
      check(`9 ${who}: nothing of the club, in no list and in no number`, [/treasure|club|secret|hidden-knot/i.test(plain), v.chosen.brings(ropes).find((b) => b.filter.name === 'knots').towers], [false, 5]);
      v.chosen.set({ ...hidden, own: [{ id: 'mine', name: 'mine', title: 'Mine', regions: [], towers: hidden.single, groups: [], questions: [], except: { regions: [], towers: [], groups: [], questions: [] } }], extras: [...hidden.extras, 'mine'] });
      const e = v.chosen.try(v.chosen.now).extent, bare = v.chosen.try(pick(v, W.upTo(5, ['maths']), ['knots'])).extent;
      check(`9 ${who}: a choice that names it counts as if it were not there`, e, bare);
      const words = JSON.stringify([...v.world.towers.keys()].map((id) => v.chosen.tower(id)));
      check(`9 ${who}: no tower speaks of it`, hidden.single.some((id) => words.includes(id)), false);
      if (who === 'a visitor') {
        await v.doc.save();
        const device = JSON.stringify([...kit.disks.get('visitor-9')]) + JSON.stringify([...Array(localStorage.length)].map((_, i) => localStorage.getItem(localStorage.key(i))));
        check('9 a visit keeps its choice in the tab only', [v.guest !== null, [...inTab.values()].some((x) => x.includes('tracks')), device.includes('tracks')], [true, true, false]);
      }
      const left = await learnAll(v);
      check(`9 ${who}: learns to the end`, left.left, []);
      await v.end();
    }
    void HANDLES;
  }

  /* ══ 10. What the screens read before a choice is made ═════════════════════════════════════════════════════════════════════ */
  if (wanted(10)) {
    const P = await visiting('screens', 'screens'), s = await open(P, L), n = namesOf(s), ids = [...s.world.towers.keys()], regions = [...s.world.regions.keys()];
    const classes = s.chosen.classes(2025), start = s.chosen.start(2025);
    check('10 somebody new: the lowest class there is is laid out, and nothing is kept', [start.tracks.length > 0, start.tracks.every((t) => t.class <= classes[0]), start.extras.length, s.chosen.now], [true, true, 0, null]);
    const tries = [pick(s, W.upTo(5), ['malopolska']), pick(s, [...W.upTo(7, ['maths', 'physics'])]), pick(s, W.upTo(4, ['maths']), ['planes']), pick(s, [], [], ['m12'])];
    /* Somebody new, and somebody who has been through the whole world: nothing waits for them any more. */
    const been = await visiting('been', 'been'), b = await open(been, L);
    await learnAll(b);
    for (const [i, picked] of tries.entries()) {
      const { scope, extent, sum } = b.chosen.try(picked), tried = b.chosen.viewTried(scope), sums = regions.map((r) => sum(r));
      b.chosen.set(picked);
      await b.quiet();
      const now = b.chosen.view(), bare = (m) => m && [m.part, m.waits, m.along], all = b.region(null);
      check(`10 choice ${i + 1}, by somebody who has learned here before: the sentence, the numbers and the picture hold afterwards too`,
        [extent.waits, extent.towers, extent.won, sums.map((x) => [x.towers, x.won]), ids.map((id) => bare(tried.mark(id)))],
        [b.chosen.waiting, all.towers + (all.along?.towers ?? 0), all.won + (all.along?.won ?? 0), regions.map((r) => { const x = b.region(r); return [x.towers + (x.along?.towers ?? 0), x.won + (x.along?.won ?? 0)]; }), ids.map((id) => bare(now.mark(id)))]);
    }
    await b.end();
    let last = null;
    for (const [i, picked] of tries.entries()) {
      const { scope, extent, sum, along: reasons } = s.chosen.try(picked), tried = s.chosen.viewTried(scope, last), sums = regions.map((r) => sum(r));
      const lit = ids.filter((id) => tried.mark(id)?.lit === true), expected = last === null ? [] : ids.filter((id) => scope.there(id) && !scope.chose(id) && !last.there(id));

      check(`10 choice ${i + 1}: what came along stands under a reason, each tower once`, [reasons.flatMap((r) => r.towers).sort(), reasons.every((r) => r.towers.every((t) => { const top = scope.cameFor(t).top; return r.filter === null ? picked.single.includes(top) : r.filter.track === undefined ? picked.extras.includes(r.filter.id) : picked.tracks.some((x) => x.subject === r.filter.subject); }))],
        [ids.filter((id) => scope.there(id) && !scope.chose(id)).sort(), true]);
      s.chosen.set(picked);
      await s.quiet();
      const now = s.chosen.view(), bare = (m) => m && [m.part, m.waits, m.along];
      check(`10 choice ${i + 1}: the picture while choosing is the picture afterwards`, ids.map((id) => [tried.there(id), bare(tried.mark(id))]), ids.map((id) => [now.there(id), bare(now.mark(id))]));
      check(`10 … grey is exactly where nothing lies`, regions.map((r) => now.empty(r)), regions.map((r) => { const own = (at) => s.world.regions.get(at).towers.some((t) => now.there(t)) || s.world.regions.get(at).regions.some(own); return !own(r); }));
      check(`10 … each region says the same number before and after, and so does the sentence`, [sums.map((x) => [x.towers, x.won]), extent.towers], [regions.map((r) => { const x = s.region(r); return [x.towers + (x.along?.towers ?? 0), x.won + (x.along?.won ?? 0)]; }), s.region(null).towers + (s.region(null).along?.towers ?? 0)]);
      check(`10 … only what came along newly is lit (${lit.length})`, lit, expected);
      last = scope;
    }
    /* Grey land. */
    s.chosen.set(pick(s, W.upTo(4, ['maths'])));
    const view = s.chosen.view(), grey = regions.filter((r) => view.empty(r));
    const invited = grey.flatMap((r) => s.chosen.invites(r).map((one) => [r, one]));
    check('10 grey land offers something, each subject once, of one curriculum, and never what is chosen', [invited.length > 0, grey.every((r) => { const its = s.chosen.invites(r).map((x) => x.filter.subject ?? x.filter.id); return new Set(its).size === its.length; }), invited.filter(([, x]) => x.filter.curriculum !== undefined && x.filter.curriculum !== 'pl-2017').length], [true, true, 0]);
    for (const [r, { filter }] of invited) {
      const steps = s.chosen.brings(r).filter((b) => b.filter.curriculum === filter.curriculum && b.filter.subject === filter.subject && filter.class !== undefined).map((b) => b.filter.class);
      s.chosen.set(pick(s, W.upTo(4, ['maths'])));
      s.chosen.take(filter);
      if (s.chosen.view().empty(r) || (steps.length > 0 && Math.min(...steps) !== filter.class)) check(`10 taking ${filter.name} brings this land to life, with the lowest step that does`, [r, filter.class], [r, Math.min(...steps)]);
    }
    /* One filter more. */
    const base = pick(s, W.upTo(6, ['maths', 'history'])), withOne = (f) => P.M.withFilter(base, f).tracks.map((t) => [t.curriculum, t.subject, t.class]).sort();
    check('10 a lower step takes nothing away', withOne({ id: 'x', curriculum: 'pl-2017', subject: 'maths', class: 5 }), base.tracks.map((t) => [t.curriculum, t.subject, t.class]).sort());
    check('10 a higher one replaces it', withOne({ id: 'x', curriculum: 'pl-2017', subject: 'maths', class: 8 }), [['pl-2017', 'history', 6], ['pl-2017', 'maths', 8]]);
    check('10 the other curriculum takes the place of the first', withOne({ id: 'x', curriculum: 'pl-2026', subject: 'history', class: 4 }), [['pl-2017', 'maths', 6], ['pl-2026', 'history', 4]]);
    check('10 an extra is there once', P.M.withFilter(P.M.withFilter(base, { id: 'x' }), { id: 'x' }).extras, ['x']);
    /* Physics alone brings the lowest tower of maths along as at its own class; what maths adds to it later is not told, and nobody says "the whole tower". */
    {
      const words = Object.fromEntries(['en', 'de', 'pl'].map((l) => [l, JSON.parse(readFileSync(new URL(`../src/locales/${l}/orbisChoice.json`, import.meta.url), 'utf8'))]));
      const say = P.M.sayings(s.chosen, s.world, Object.assign((key) => key, { lang: 'en' }));
      const of = (picked) => { const { scope } = s.chosen.try(picked); return [...scope.towers()].map((id) => [scope.restOf(id), say.rest(scope.restOf(id), scope.groupsOf(id).length), scope.groupsOf(id).length, s.world.towers.get(id).groups.length]); };
      const all = [pick(s, W.upTo(7, ['physics'])), pick(s, W.upTo(8, ['physics'])), pick(s, W.upTo(5, ['maths'])), pick(s, W.upTo(8, ['physics', 'geography']))].flatMap(of);
      check('10 "the whole tower" is said only where all of it is there', all.filter(([, told, on, whole]) => (told === 'orbisChoice.tower.whole') !== (on === whole)).length, 0);
      check('10 … and there are towers of which nothing is said', all.some(([rest, told]) => told === null && rest.silent.length > 0), true);
      check('10 who waits reads the subject and the class as words of their own', Object.values(words).every((w) => ['{subject}', '{class}'].every((x) => w.tower.comesWith.includes(x))), true);
      check('10 what stays is what one has learned, in every language', Object.values(words).map((w, i) => w.mine.safe.includes(['have learned', 'gelernt hast', 'już umiesz'][i])), [true, true, true]);
    }
    /* Somebody who has won things here already. */
    s.chosen.set(pick(s, W.upTo(6, ['maths'])));
    await learnAll(s);
    const held = classes.map((k) => s.chosen.try({ tracks: s.chosen.propose(k, 2025), extras: [], single: [], own: [] }).extent.won), again = s.chosen.start(2025);
    const wanted6 = classes[held.indexOf(Math.max(...held))];
    check('10 who has won things: the lowest class that holds all of them', [wanted6 > classes[0], again.tracks], [true, s.chosen.propose(wanted6, 2025)]);
    check('10 a school year begins in August', [P.M.schoolYear(new Date(2026, 6, 31)), P.M.schoolYear(new Date(2026, 7, 1))], [2025, 2026]);
    const by = (k, year) => s.chosen.learnsBy(k, year);
    check('10 who learns by which curriculum in a school year, and that a new one is only coming', [by('pl-2026', 2026)?.classes, by('pl-2026', 2025), by('pl-2017', 2026)?.classes.includes(by('pl-2026', 2026).classes[0])],
      [[4], { classes: [], from: 2026 }, false]);
    check('10 … and the class says which one is laid out', [2025, 2026].map((y) => [...new Set(s.chosen.propose(4, y).map((x) => x.curriculum))]), [['pl-2017'], ['pl-2026']]);
    await s.end();
  }

  /* ══ 11. One rule for the page, the map, the goal and the numbers ══════════════════════════════════════════════════════ */
  if (wanted(11)) {
    const question = (g, n = '') => ({ name: `q-${g}${n}`, groups: [g], ask: { form: 'one', prompt: `${g}${n}?`, options: ['This', 'That'], correct: 0 } });
    const tower = (name, groups, ways) => ({ name, title: name, minutes: 5, slides: [{ name: 's', text: 'x' }], groups: groups.map((g) => ({ name: g, title: g })), questions: groups.map((g) => question(g)), entrances: ways.map((needs, i) => ({ name: `e${i + 1}`, needs })) });
    const step = (k, more) => ({ name: `m${k}`, title: `Maths ${k}`, for: 'Class', curriculum: { name: 'c', title: 'C' }, subject: { name: 'maths', title: 'Maths' }, class: k, ...more });
    const own = await newWorld(A, PUBLIC, 'doors', [
      { ...HEAD('world', 'doors'), world: { title: 'Doors' }, regions: [{ name: 'low', title: 'Low' }, { name: 'high', title: 'High' }] },
      { ...HEAD('region', 'doors'), region: { name: 'low' }, towers: [tower('base', ['a', 'b', 'c', 'd'], [[]]), tower('above', ['a'], [['base']]), tower('a1', ['a'], [[]]), tower('a2', ['a'], [['a1']]), tower('a3', ['a'], [['a2']])] },
      { ...HEAD('region', 'doors'), region: { name: 'high' }, towers: [tower('z', ['a'], [[]]), tower('w', ['a'], [['z']]), tower('v', ['a'], [['w']]), tower('x', ['a'], [['w'], ['a1', 'a2', 'a3']]), tower('y', ['a'], [['z'], ['a1', 'a2']])] },
      { ...HEAD('filter', 'doors'), filters: [step(5, { groups: ['base/a', 'base/b'], towers: ['above'] }), step(6, { groups: ['base/c'] }), step(7, { towers: ['x', 'w', 'v', 'y', 'a1', 'a2', 'a3'] }), step(8, { towers: ['z'] })] }
    ]);
    const maths = (k) => [{ curriculum: 'c', subject: 'maths', class: k }], NONE = { tracks: [], extras: [], single: [], own: [] };
    const P = await visiting('doors', 'doors');
    let s = await open(P, own);
    const n = namesOf(s), id = (x) => n.id.get(x), called = (list) => list.map((x) => n.name.get(x));

    /* What is known already wins a tower by choosing alone, and stays won. */
    await play(await s.startTower(id('base')), (turn) => ['a?', 'b?'].includes(turn.content.ask.prompt));
    check('11 two of four groups known: nothing is won in the whole world', [s.look(id('base')).level, s.learner.wins.size + s.learner.parts.size], [0, 0]);
    s.chosen.set({ ...NONE, tracks: maths(5) });
    await s.quiet();
    check('11 with the class that holds just these two it is won, and that is stored', [s.look(id('base')).level >= 1, [...s.learner.parts.values()].map((w) => [n.name.get(w.tower), w.of.length, w.by])], [true, [['base', 2, 'moment']]]);
    const stored = s.learner.parts.size;
    s.chosen.set(NONE); await s.quiet(); s.chosen.set({ ...NONE, tracks: maths(5) }); await s.quiet();
    check('11 … once', s.learner.parts.size, stored);
    await s.end();
    service.as = 'anna';
    await imports(A, own, [{ ...HEAD('tower', 'doors'), tower: { name: 'base', questions: [question('a', '-new'), question('b', '-new')], remove: { questions: ['q-a', 'q-b'] } } }]);
    s = await open(P, own);
    check('11 the author has replaced the two questions: it stands, and what lies above is open', [s.look(id('base')).level >= 1, called((await s.page(id('above'))).missing), called(s.needs(id('above')).missing), s.free(id('above')) !== null], [true, [], [], true]);

    /* It has grown since. */
    const says = async (x) => { const page = await s.page(id(x)); s.setGoals([{ kind: 'tower', id: id(x) }]); const tree = await s.tree(); return { page: called(page.missing), map: called(s.needs(id(x)).missing), way: called(s.needs(id(x)).chosen), begin: s.free(id(x)) !== null, goal: called(tree.order) }; };
    s.chosen.set({ ...NONE, tracks: maths(6) });
    await s.quiet();
    check('11 the tower has grown', [s.look(id('base')).level, s.chosen.tower(id('base')).grown], [0, 2]);
    check('11 … page, map, begin ring and goal: nothing is missing for what lies above', await says('above'), { page: [], map: [], way: ['base'], begin: true, goal: ['above'] });
    s.setGoals([{ kind: 'region', id: n.region.get('low') }]);
    check('11 … as a goal itself it is still there to be completed', called((await s.tree()).order).includes('base'), true);

    /* Two entrances: one over a tower that waits, or over one nobody chose. */
    s.chosen.set({ ...NONE, tracks: maths(7) });
    await s.quiet();
    check('11 w waits for class 8', [s.chosen.tower(id('w')).how, s.chosen.tower(id('v')).how, s.chosen.tower(id('x')).how, s.chosen.tower(id('y')).how], ['waits', 'waits', 'chosen', 'chosen']);
    check('11 never through a tower that waits', await says('x'), { page: ['a1', 'a2', 'a3'], map: ['a1', 'a2', 'a3'], way: ['a1', 'a2', 'a3'], begin: false, goal: ['a1', 'a2', 'a3', 'x'] });
    check('11 never over a hidden one', await says('y'), { page: ['a1', 'a2'], map: ['a1', 'a2'], way: ['a1', 'a2'], begin: false, goal: ['a1', 'a2', 'y'] });
    const all = [];
    for (const [t] of s.world.towers) if (['chosen', 'along'].includes(s.chosen.tower(t).how) && s.look(t).level < 1) { const one = await says(n.name.get(t)); if (JSON.stringify(one.page) !== JSON.stringify(one.map) || one.begin !== (one.map.length === 0) || (one.goal.length === 1) !== one.begin) all.push([n.name.get(t), one]); }
    check('11 every tower: the same on the page, on the map and for the goal', all, []);

    /* A goal that rests. */
    const goal = (kind, x) => ({ kind, id: kind === 'tower' ? id(x) : n.region.get(x) });
    check('11 goals that rest, and why', [s.chosen.rests(goal('tower', 'z')), s.chosen.rests(goal('tower', 'w')), s.chosen.rests(goal('tower', 'x')), s.chosen.rests(goal('region', 'high'))], ['hidden', 'waits', null, null]);
    s.setGoals([goal('tower', 'z'), goal('tower', 'w')]);
    const resting = await s.tree();
    check('11 a goal that rests leads nowhere', [resting.order, resting.goals.map((g) => g.towers)], [[], [0, 0]]);
    s.chosen.set({ ...NONE, tracks: maths(5) });
    check('11 a region without anything of the choice rests too', s.chosen.rests(goal('region', 'high')), 'hidden');
    s.chosen.want(id('z'));
    check('11 taking it as a goal brings it into the choice', [s.chosen.now.single.length, s.chosen.rests(goal('tower', 'z')), called((await s.tree()).order).includes('z')], [1, null, true]);
    s.chosen.want(id('z'));
    check('11 … once', s.chosen.now.single.length, 1);
    s.setGoals([]);

    /* What was missing is won: nothing waits any more, and every number counts the same. */
    await play(await s.startTower(id('z')));
    s.chosen.set({ ...NONE, tracks: maths(7) });
    await s.quiet();
    const count = () => { const mine = s.chosen.progress(maths(7)[0]), map = s.region(null); return [mine.towers, mine.won, s.chosen.waiting]; };
    check('11 what was missing is won: nothing waits, also what stands upon it', [s.chosen.tower(id('w')).how, s.chosen.tower(id('v')).how, s.chosen.waiting], ['chosen', 'chosen', 0]);
    check('11 my choice counts as the map does', count().slice(0, 2), [s.region(null).towers, s.region(null).won]);
    await play(await s.startTower(id('w')));
    check('11 … also after that one is won', count().slice(0, 2), [s.region(null).towers, s.region(null).won]);
    await s.end();
  }
} catch (e) { score.failed += 1; console.error(`FAIL stopped: ${e.stack}`); }
if (folder !== null) await rm(folder, { recursive: true, force: true });
for (const s of closing) s.close();
await tidy();
console.log(`\nOrbis, choosing: ${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
