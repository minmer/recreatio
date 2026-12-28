/**
 * 2026-12-13 — GESCHICHTEN, P2 (documentation/cogita-stories/DESIGN.md §2.7, §4 P2): Lesen und Hören im Ablauf-Spieler, ohne Browser:
 *   1. was ein Schritt spielt (`stepSound`): eigenes "audio", das der Folie, Schritt vor Folie, das Stück der EINEN langen Aufnahme, Spannen
 *      relativ zum Ausschnitt; worauf er wartet (Folie: weiter; Frage, Vorhersage, Wahl: Antwort; ohne Ton: „Dalej");
 *   2. die Regel des Hörens (`listenAction`): spielen beim Betreten, nach dem Ausschnitt + Pause weiter, an Fragen/Wahlen halten, beim
 *      Lesen nie von selbst; ein ganzer Hör-Durchgang durch einen echten Ablauf (`stepRun`): falsch → die Reaktionsfolie mit IHREM Ton;
 *   3. Musik über die Schritte (setzen, weiterlaufen, "music": null, Schleife, Sprung);
 *   4. Fortsetzen bei der Sekunde (nur derselbe Schritt, nie hinter das Ende), 10 s zurück, Meldung je Sekunde, Pause, Tempo; ohne Lücke
 *      (2026-12-24): die nächste Erzählung `OVERLAP` = 0.4 s vor dem Ende (2026-12-25; vorher 1 s), die Schritte, deren Ton vorher geladen wird (`stepsAhead`);
 *   5. Mitlesen: die Stücke des Textes aus `matchSync`, nicht gefundene Spannen halten nichts auf, die laufende Spanne;
 *   6. der Spieler (gezeichnet ohne Browser): ein Ablauf ohne Medien bekommt nichts Neues; mit Ton die Leiste (❚❚/▶, −10 s, Tempo — kein
 *      „Czytaj | Słuchaj" mehr); ein Odcinek ohne Ton keine Leiste; Mitlesen statt des Textes; Sprecher über dem Schritt; ↺ oben im Kopf.
 *
 *   node scripts/app-story-listen-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-listen-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/story/listenModel';
export { readStepMedia } from '${app}cogita/story/storyCore';
export { readFlow } from '${app}cogita/flow';
export { startRun, stepRun } from '${app}cogita/runningStory';
export { sessionOf } from '${app}cogita/flow';
export { FlowPlayer, contentOfLibrary } from '${app}cogita/FlowPlayer';
export { memoryBase } from '${app}cogita/memoryBase';
export { CogitaContext } from '${app}cogita/ui';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({ entryPoints: { e: entry }, nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });

/* == 1. Was ein Schritt spielt ========================================================================================================= */
{
  const s = M.stepSound(node('a', 'show', { audio: '@m/a', sync: [{ t: [0, 2], text: 'Raz.' }] }), null, null);
  check('show with audio: the whole clip, its spans as they are, goes on by "next"', [s.clip, s.sync, s.wait, s.exit], [{ media: '@m/a', from: 0, to: null }, [{ t: [0, 2], text: 'Raz.' }], 'auto', 'next']);
  check('line with audio goes on by itself too', M.stepSound(node('l', 'line', { audio: '@m/l' }), null, null).wait, 'auto');
  const q = M.stepSound(node('q', 'question', { of: '@q', audio: '@m/q' }), null, null);
  check('a question with audio: plays its audio (read aloud), then waits for the answer', [q.clip?.media, q.wait, q.exit], ['@m/q', 'answer', null]);
  check('a prediction (question + predict) waits like a question', M.stepSound(node('p', 'question', { of: '@q', predict: true, audio: '@m/p' }), null, null).wait, 'answer');
  check('choice, chapters, review, explore, detour wait for the learner', ['choice', 'chapters', 'review', 'explore', 'detour'].map((t) => M.stepSound(node('x', t, { audio: '@m/x' }), null, null).wait), ['answer', 'answer', 'answer', 'answer', 'answer']);
  check('a question without audio waits for the answer (not "tap")', M.stepSound(node('q', 'question', { of: '@q' }), null, null).wait, 'answer');
  const plain = M.stepSound(node('a', 'show', { of: '@s' }), null, null);
  check('a slide without audio: nothing to play, waits for „Dalej" (no synthetic speech)', [plain.clip, plain.wait, plain.exit], [null, 'tap', null]);
  const fromSlide = M.stepSound(node('a', 'show', { of: '@s' }), { audio: '@m/slide', sync: [{ t: [0, 1], text: 'A' }] }, null);
  check('the slide entry may carry audio and sync', [fromSlide.clip?.media, fromSlide.sync.length], ['@m/slide', 1]);
  check('the step\'s audio wins over the slide\'s', M.stepSound(node('a', 'show', { of: '@s', audio: '@m/step' }), { audio: '@m/slide' }, null).clip?.media, '@m/step');
}

/* == 1b. Die eine lange Aufnahme ======================================================================================================= */
{
  const nodes = [node('a', 'show', { at: '0:00' }), node('b', 'show', { at: '0:10' }), node('q', 'question', { of: '@q', at: '0:20' }), node('c', 'show', { audio: '@m/own', at: '0:30' }), node('d', 'show', {})];
  const sync = [{ t: [1, 4], text: 'Jeden.' }, { t: [11, 13], text: 'Dwa.' }, { t: [14, 18], text: 'Trzy.' }, { t: [21, 25], text: 'Pytanie?' }];
  const long = M.longFileOf({ media: '@m/long', sync }, nodes, 40);
  check('S15: a step whose audio has no file is like a step without audio (text + Dalej); the long file without a file too',
    [M.stepSound(node('a', 'show', { audio: '@m/a' }), null, null, () => false).wait, M.stepSound(node('b', 'show', { at: '0:10' }), null, M.longFileOf({ media: '@m/long' }, [node('b', 'show', { at: '0:10' })], 40), () => false).clip,
      M.flowHasSound([node('a', 'show', { audio: '@m/a', music: '@m/x' })], () => null, null, () => false), M.flowHasMusic([node('a', 'show', { music: '@m/x' })], () => null, () => false)], ['tap', null, false, false]);
  check('no long file without episode media', [M.longFileOf(null, nodes, 40), M.longFileOf({ sync }, nodes, 40)], [null, null]);
  const b = M.stepSound(nodes[1], null, long);
  check('long file: a step plays [its at, the next larger at)', b.clip, { media: '@m/long', from: 10, to: 20 });
  check('long file: the episode spans inside the step, relative to its start', b.sync, [{ t: [1, 3], text: 'Dwa.' }, { t: [4, 8], text: 'Trzy.' }]);
  check('long file: the last timed step runs to the duration', M.stepSound(nodes[2], null, M.longFileOf({ media: '@m/long' }, nodes.slice(0, 3), 40)).clip, { media: '@m/long', from: 20, to: 40 });
  check('long file: a step with its own audio plays its own clip', M.stepSound(nodes[3], null, long).clip, { media: '@m/own', from: 0, to: null });
  check('long file: a step without at has nothing', M.stepSound(nodes[4], null, long).clip, null);
  const own = M.stepSound(node('b', 'show', { at: '0:10', sync: [{ t: [10.5, 12], text: 'Własny.' }] }), null, long);
  check('long file: the step\'s own sync (in seconds of the file) wins and is made relative', own.sync, [{ t: [0.5, 2], text: 'Własny.' }]);
  check('clipLength: own clip from the duration, long-file piece from its bounds', [M.clipLength(b.clip, 99), M.clipLength({ media: 'x', from: 0, to: null }, 12), M.clipLength({ media: 'x', from: 30, to: null }, null)], [10, 12, null]);
}

/* == 2. Die Regel des Hörens =========================================================================================================== */
{
  const show = M.stepSound(node('a', 'show', { audio: '@m/a' }), null, null);
  const q = M.stepSound(node('q', 'question', { audio: '@m/q' }), null, null);
  const silent = M.stepSound(node('s', 'show', {}), null, null);
  check('listen: entering a step with a clip plays it; without one waits', [M.listenAction(show, 'enter', 'listen', 1), M.listenAction(silent, 'enter', 'listen', 1)], [{ kind: 'play' }, { kind: 'wait' }]);
  check('listen: after a slide\'s clip, the pause, then "next"', M.listenAction(show, 'clipEnded', 'listen', 1.2), { kind: 'advance', exit: 'next', delay: 1200 });
  check('listen: the pause defaults to 1 s and is clamped to 0–10 s', [M.listenAction(show, 'clipEnded', 'listen', undefined).delay, M.listenAction(show, 'clipEnded', 'listen', 25).delay, M.listenAction(show, 'clipEnded', 'listen', -3).delay], [1000, 10000, 0]);
  check('listen: a question plays its audio, then stops and waits (also after the answer: the tap goes on)', [M.listenAction(q, 'enter', 'listen', 1), M.listenAction(q, 'clipEnded', 'listen', 1), M.listenAction(q, 'answered', 'listen', 1)], [{ kind: 'play' }, { kind: 'wait' }, { kind: 'wait' }]);
  check('listen: a clip that cannot be played waits (never skips the text)', M.listenAction(show, 'clipFailed', 'listen', 1), { kind: 'wait' });
  check('read: nothing plays or moves by itself', [M.listenAction(show, 'enter', 'read', 1), M.listenAction(show, 'clipEnded', 'read', 1)], [{ kind: 'wait' }, { kind: 'wait' }]);

  /* Ein ganzer Durchgang durch einen echten Ablauf: Folie → Frage (falsch) → Reaktion → Frage (richtig) → Folie ohne Ton → Wahl → Ende. */
  const flow = M.readFlow('f', {
    name: 'Hören', start: 's1',
    graph: {
      nodes: [node('s1', 'show', { audio: '@m/s1' }), node('q1', 'question', { of: '@q', audio: '@m/q1' }), node('w1', 'show', { audio: '@m/w1' }), node('r1', 'show', { audio: '@m/r1' }),
        node('s2', 'show', {}), node('c1', 'choice', { audio: '@m/c1', options: [{ label: 'A' }, { label: 'B' }] }), node('e1', 'show', { audio: '@m/e1' }), node('z', 'end')],
      edges: [edge('s1', 'next', 'q1'), edge('q1', 'wrong', 'w1'), edge('w1', 'next', 'q1'), edge('q1', 'right', 'r1'), edge('r1', 'next', 's2'), edge('s2', 'next', 'c1'), edge('c1', 'o0', 'e1'), edge('c1', 'o1', 'e1'), edge('e1', 'next', 'z')]
    }
  });
  const facts = (s) => ({ values: s.values, knowness: () => 0, answered: () => null, answeredAt: () => null, visited: new Set(s.visited), now: new Date(), flow: () => undefined, session: M.sessionOf(s), mode: 'self' });
  const ctx = { facts, flows: (id) => (id === 'f' ? flow : undefined), members: () => [] };
  let run = M.startRun(flow, {}, ctx);
  const answers = ['wrong', 'right'];
  const log = [];
  for (let guard = 0; guard < 20 && !run.state.ended && run.state.step !== null; guard += 1) {
    const n = flow.graph.nodes.find((x) => x.id === run.state.step);
    const sound = M.stepSound(n, null, null);
    const enter = M.listenAction(sound, 'enter', 'listen', 1);
    log.push(`${n.id}:${enter.kind === 'play' ? sound.clip.media : '-'}`);
    const done = M.listenAction(sound, 'clipEnded', 'listen', 1);
    let exit;
    if (done.kind === 'advance') exit = done.exit;
    else if (n.type === 'question') { const a = answers.shift(); exit = undefined; run = M.stepRun(run, ctx.flows, undefined, ctx, { score: a === 'right' ? 1 : 0, correct: a === 'right', hints: 0, ms: 0, tags: [], picks: [] }).run; log.push(`answer ${a}`); continue; }
    else if (n.type === 'choice') { exit = 'o1'; log.push('tap o1'); }
    else { exit = 'next'; log.push('tap Dalej'); }
    run = M.stepRun(run, ctx.flows, exit, ctx).run;
  }
  check('a whole listen run: auto through slides, stops at the question, the chosen exit leads on (wrong → reaction with ITS audio), waits on a silent slide and at the choice',
    log, ['s1:@m/s1', 'q1:@m/q1', 'answer wrong', 'w1:@m/w1', 'q1:@m/q1', 'answer right', 'r1:@m/r1', 's2:-', 'tap Dalej', 'c1:@m/c1', 'tap o1', 'e1:@m/e1']);
  check('… and reaches the end', run.state.ended, true);
}

/* == 3. Musik ========================================================================================================================== */
{
  const m = { a: { music: '@m/forest' }, b: {}, c: { music: '@m/cave' }, d: { music: null }, e: {} };
  const of = (s) => m[s] ?? {};
  check('musicAt: starts, continues, changes, stops with null', [M.musicAt(['a'], of), M.musicAt(['a', 'b'], of), M.musicAt(['a', 'b', 'c'], of), M.musicAt(['a', 'b', 'c', 'd'], of), M.musicAt(['a', 'b', 'c', 'd', 'e'], of)],
    ['@m/forest', '@m/forest', '@m/cave', null, null]);
  check('musicOnStep: walking on keeps the running music, a step with music changes it', [M.musicOnStep('@m/forest', 'b', ['a', 'b'], false, of), M.musicOnStep('@m/forest', 'c', ['a', 'b', 'c'], false, of)], ['@m/forest', '@m/cave']);
  check('musicOnStep: a loop back to a step sets its music again (incremental, not first-visit order)', M.musicOnStep(null, 'a', ['a', 'b', 'c', 'd'], false, of), '@m/forest');
  check('musicOnStep: opening or a jump back refolds over the walked path up to the step', [M.musicOnStep(null, 'b', ['a', 'b', 'c', 'd'], true, of), M.musicOnStep('@m/cave', 'e', ['a', 'b', 'c', 'd', 'e'], true, of)], ['@m/forest', null]);
  const nodes = [node('a', 'show', { music: '@m/x' }), node('b', 'show', {})];
  check('flowHasMusic / flowHasSound', [M.flowHasMusic(nodes, () => null), M.flowHasSound(nodes, () => null, null), M.flowHasMusic([node('b', 'show', { music: null })], () => null)], [true, true, false]);
}

/* == 4. Fortsetzen, Zeit, Modus ======================================================================================================== */
{
  check('startSecond: the kept second only for the same step', [M.startSecond('s1', { step: 's1', second: 7.5 }, 20), M.startSecond('s2', { step: 's1', second: 7.5 }, 20), M.startSecond('s1', null, 20)], [7.5, 0, 0]);
  check('startSecond: never past the end of the clip (a corrected, shorter recording)', [M.startSecond('s1', { step: 's1', second: 30 }, 12), M.startSecond('s1', { step: 's1', second: 30 }, null)], [11.5, 30]);
  check('back10 never before the start; secondChanged once per whole second', [M.back10(25.3), M.back10(4), M.secondChanged(null, 0.2), M.secondChanged(1.1, 1.9), M.secondChanged(1.9, 2.0)], [15.3, 0, true, false, true]);
  check('speed clamped 0.75–2', [M.clampSpeed(3), M.clampSpeed(0.5), M.clampSpeed(1.25), M.clampSpeed(NaN)], [2, 0.75, 1.25, 1]);
  /* 2026-12-24 — no reading mode any more (a story with sound plays; ❚❚ reads in silence). */
  check('no mode to choose any more: initialMode is gone', typeof M.initialMode, 'undefined');
  check('OVERLAP: the next narration starts 0.4 s before the end (owner, 2026-12-25)', M.OVERLAP, 0.4);
  check('secondsToNext with OVERLAP: the page turns 0.4 s before the end (early), else after the pause; by the speed',
    [M.secondsToNext(10, 0, 1, true, M.OVERLAP, 1), M.secondsToNext(10, 0, 2, true, M.OVERLAP, 1), M.secondsToNext(10, 9.5, 1, true, M.OVERLAP, 1), M.secondsToNext(10, 0, 1, false, M.OVERLAP, 1)], [10, 5, 1, 11]);
  const g = {
    nodes: [node('a', 'show'), node('b', 'show'), node('c', 'condition'), node('d', 'show'), node('e', 'question'), node('f', 'show'), node('z', 'end')],
    edges: [edge('a', 'next', 'b'), edge('b', 'next', 'c'), { id: 'c-yes', from: 'c', out: 'yes', to: 'd' }, { id: 'c-no', from: 'c', out: 'no', to: 'e' }, edge('d', 'next', 'f'), edge('e', 'next', 'f'), edge('f', 'next', 'z')]
  };
  check('stepsAhead: the next shown step, then the ones after it — through a condition (both ways), never the end, never back to itself',
    [M.stepsAhead(g, 'a'), M.stepsAhead(g, 'b'), M.stepsAhead(g, 'd'), M.stepsAhead(g, 'f')],
    [{ next: ['b'], then: ['d', 'e'] }, { next: ['d', 'e'], then: ['f'] }, { next: ['f'], then: [] }, { next: [], then: [] }]);
  const choice = { nodes: [node('o', 'choice'), node('x', 'show'), node('y', 'show')], edges: [{ id: 'o-a', from: 'o', out: 'a', to: 'y' }, edge('o', 'next', 'x')] };
  check('stepsAhead: the step behind "next" comes first', M.stepsAhead(choice, 'o').next, ['x', 'y']);
  /* 2026-12-28 (owner) — after a question nobody knows the next slide: all of them are opened, none is laid ready. */
  check('sureNext: the one step that comes for sure — not where a condition decides, not at the end',
    [M.sureNext(g, 'a'), M.sureNext(g, 'b'), M.sureNext(g, 'd'), M.sureNext(g, 'f'), M.sureNext(g, 'nobody')], ['b', null, 'f', null, null]);
  check('sureNext: never after a question (even with one way on) or a choice', [M.sureNext(g, 'e'), M.sureNext(choice, 'o')], [null, null]);
  const same = { nodes: [node('a', 'show'), node('c', 'condition'), node('v', 'set'), node('d', 'question')], edges: [edge('a', 'next', 'c'), { id: 'y', from: 'c', out: 'yes', to: 'v' }, { id: 'n', from: 'c', out: 'no', to: 'd' }, edge('v', 'next', 'd')] };
  check('sureNext: both ways of a condition meet at the same step — it comes for sure', M.sureNext(same, 'a'), 'd');
}

/* == 5. Mitlesen ======================================================================================================================= */
{
  const text = 'Klasa stoi w Jaskini Łokietka.\n\nPrzewodnik świeci latarką. Koniec.';
  const pieces = M.karaokePieces(text, [{ text: 'Klasa stoi w Jaskini Łokietka' }, { text: 'Tego nie ma.' }, { text: 'przewodnik świeci, latarką!' }]);
  check('karaoke: spans placed in order, ignoring case/punctuation; unmatched span skipped; text around kept',
    pieces, [{ text: 'Klasa stoi w Jaskini Łokietka', span: 0 }, { text: '.\n\n', span: -1 }, { text: 'Przewodnik świeci latarką', span: 2 }, { text: '. Koniec.', span: -1 }]);
  check('karaoke: the pieces give back the whole text', pieces.map((p) => p.text).join(''), text);
  check('karaoke: no span found, no spans or no text → null (shown as before)', [M.karaokePieces(text, [{ text: 'nic' }]), M.karaokePieces(text, []), M.karaokePieces('', [{ text: 'a' }])], [null, null, null]);
  /* P7 — Mitlesen nur bei schlichtem Text: jede Auszeichnung → null (die Folie wie bisher, mit ihrer Auszeichnung, ohne Mitlesen). */
  const spans1 = [{ text: 'Klasa stoi w Jaskini Łokietka' }];
  const rich = {
    tex: 'Klasa stoi w Jaskini Łokietka $x^2$.',
    fence: 'Klasa stoi w Jaskini Łokietka.\n\n```\nkod\n```', table: 'Klasa stoi w Jaskini Łokietka.\n\n| a | b |\n|---|---|\n| 1 | 2 |',
    link: 'Klasa stoi w [Jaskini](https://example.org) Łokietka.', heading: '## Klasa stoi w Jaskini Łokietka', list: '- Klasa stoi w Jaskini Łokietka.'
  };
  check('karaoke off when the slide text has markup it cannot keep (TeX, fence, table, link, heading, list)',
    Object.fromEntries(Object.entries(rich).map(([k, v]) => [k, M.karaokePieces(v, spans1)])), Object.fromEntries(Object.keys(rich).map((k) => [k, null])));
  /* 2026-12-23 (Eigentümer) — fett und kursiv lesen mit und behalten ihre Auszeichnung (Gesprächsfolien „**Maja:** …"). */
  check('karaoke on with bold and italics',
    [M.karaokePieces('Klasa stoi w **Jaskini** Łokietka.', spans1)?.map((p) => p.span), M.karaokePieces('Klasa stoi w *Jaskini* Łokietka.', spans1)?.map((p) => p.span)],
    [[0, -1], [0, -1]]);
  check('isKaraokeMarkup: plain, bold, italics, nested yes — TeX, link, list no',
    [M.isKaraokeMarkup('Jeden.\n\nDwa.'), M.isKaraokeMarkup('**Maja:** Ala *ma* kota'), M.isKaraokeMarkup('**a *b* c**'), M.isKaraokeMarkup('$x$'), M.isKaraokeMarkup('[a](https://x.org)'), M.isKaraokeMarkup('- a')],
    [true, true, true, false, false, false]);
  {
    const talk = '**Maja:** Wtorek, siedemnasty września. Rano.\n\n**Ola:** I co się z nim stało?\n\n**Lektor:** „Z łapankami *oswoiliśmy* się.”';
    const said = [{ t: [0, 3], text: 'Wtorek, siedemnasty września. Rano.' }, { t: [3, 5], text: 'I co się z nim stało?' }, { t: [5, 8], text: '„Z łapankami oswoiliśmy się.”' }];
    const pieces = M.karaokePieces(talk, said);
    const runs = M.piecesRuns(pieces);
    check('a conversation slide: every line matched, the speaker between the spans',
      pieces.map((p) => [p.span, p.text]),
      [[-1, '**Maja:** '], [0, 'Wtorek, siedemnasty września. Rano'], [-1, '.\n\n**Ola:** '], [1, 'I co się z nim stało'], [-1, '?\n\n**Lektor:** „'], [2, 'Z łapankami *oswoiliśmy* się'], [-1, '.”']]);
    check('a conversation slide: the speaker stays bold, the stars are gone, italics kept inside a span',
      runs.map((r) => r.map((x) => `${x.bold ? 'B:' : ''}${x.italic ? 'I:' : ''}${x.text}`)),
      [['B:Maja:', ' '], ['Wtorek, siedemnasty września. Rano'], ['.\n\n', 'B:Ola:', ' '], ['I co się z nim stało'], ['?\n\n', 'B:Lektor:', ' „'], ['Z łapankami ', 'I:oswoiliśmy', ' się'], ['.”']]);
    check('emphasis: a span cut inside a bold stretch keeps it bold on both sides',
      M.piecesRuns([{ text: 'Ala **ma ', span: 0 }, { text: 'kota**.', span: 1 }]).map((r) => r.map((x) => `${x.bold ? 'B:' : ''}${x.text}`)),
      [['Ala ', 'B:ma '], ['B:kota', '.']]);
    check('emphasis: a lone star or snake_case stays text, bold never crosses a blank line',
      [M.piecesRuns([{ text: '2 * 3 = 6, snake_case_name', span: 0 }])[0].map((x) => x.text).join(''), M.piecesRuns([{ text: '**a\n\nb**', span: 0 }])[0].map((x) => `${x.bold ? 'B:' : ''}${x.text}`)],
      ['2 * 3 = 6, snake_case_name', ['**a\n\nb**']]);
  }
  check('isPlainMarkup: plain paragraphs and line breaks are plain, markup is not',
    [M.isPlainMarkup('Jeden.\nDwa.\n\nTrzy, cztery!'), M.isPlainMarkup('Ala **ma** kota'), M.isPlainMarkup('$x$')], [true, false, false]);
  /* P7 — eine Folie nur mit Film: beim Hören nach seinem Ende (+ Pause) weiter; mit Ton, beim Lesen, ohne Datei, an einer Frage: warten. */
  const vNode = node('v', 'show', { video: '@m/film' });
  const vSound = M.stepSound(vNode, null, null);
  const withAudio = node('w', 'show', { video: '@m/film', audio: '@m/a' });
  const vQuestion = node('vq', 'question', { of: '@q', video: '@m/film' });
  check('video-only slide: listen advances after the video (+ pause); read, no file, with audio, a question → wait',
    [M.videoEndAction(vNode, vSound, true, 'listen', 1.5), M.videoEndAction(vNode, vSound, true, 'read', 1.5), M.videoEndAction(vNode, vSound, false, 'listen', 1.5),
      M.videoEndAction(withAudio, M.stepSound(withAudio, null, null), true, 'listen', 1), M.videoEndAction(vQuestion, M.stepSound(vQuestion, null, null), true, 'listen', 1)],
    [{ kind: 'advance', exit: 'next', delay: 1500 }, { kind: 'wait' }, { kind: 'wait' }, { kind: 'wait' }, { kind: 'wait' }]);
  const sync = [{ t: [0, 2.4], text: 'a' }, { t: [2.4, 5], text: 'b' }];
  check('the live span follows the second', [M.liveSpan(sync, 0), M.liveSpan(sync, 2.39), M.liveSpan(sync, 2.4), M.liveSpan(sync, 5), M.liveSpan([], 1)], [0, 0, 1, -1, -1]);
  check('plainPiece strips simple markup', M.plainPiece('## Tytuł\nKlasa **stoi** __tu__'), 'Tytuł\nKlasa stoi tu');
}

/* == 6. Der Spieler, gezeichnet ======================================================================================================== */
{
  const world = {
    format: 'recreatio.cogita.course',
    kinds: [
      { ref: '@l/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }] },
      { ref: '@l/k/postac', name: 'Postać', label: '{imie}', fields: [{ key: 'imie', label: 'Imię', type: 'line' }] }
    ],
    entities: [
      { ref: '@l/s1', kinds: ['@l/k/slajd'], data: { tytul: 'Jaskinia', tekst: 'Klasa stoi w Jaskini Łokietka. Przewodnik świeci latarką.' } },
      { ref: '@l/jan', kinds: ['@l/k/postac'], data: { imie: 'Jan' } },
      { ref: '@l/s2', kinds: ['@l/k/slajd'], data: { tytul: 'Jaskinia fett', tekst: 'Klasa stoi w **Jaskini** Łokietka. Przewodnik świeci latarką.' } }
    ],
    media: [{ ref: '@l/m/a1', name: 'Scena 1', mime: 'audio/mpeg', duration: 6, package: 'media/a1.mp3' }],
    flows: [
      { ref: '@l/f/plain', name: 'Bez mediów', graph: { nodes: [node('a', 'show', { of: '@l/s1' }), node('z', 'end')], edges: [edge('a', 'next', 'z')] } },
      { ref: '@l/f/sound', name: 'Z dźwiękiem', graph: { nodes: [node('a', 'show', { of: '@l/s1', audio: '@l/m/a1', speaker: '@l/jan', sync: [{ t: [0, 2.4], text: 'Klasa stoi w Jaskini Łokietka.' }, { t: [2.4, 5], text: 'Przewodnik świeci latarką.' }] }), node('z', 'end')], edges: [edge('a', 'next', 'z')] } },
      { ref: '@l/f/rich', name: 'Z auszeichnung', graph: { nodes: [node('a', 'show', { of: '@l/s2', audio: '@l/m/a1', sync: [{ t: [0, 2.4], text: 'Klasa stoi w Jaskini Łokietka.' }] }), node('z', 'end')], edges: [edge('a', 'next', 'z')] } }
    ]
  };
  const made = await M.memoryBase(world);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const content = M.contentOfLibrary(lib, set.cards);
  const flowOf = (ref) => content.flow(lib.docs('flow').find((d) => d.data._ref === ref.slice(1)).id);
  const ctxValue = { lib, name: 'Podgląd', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, who: null };
  const draw = (flow, more = {}) => {
    /* Ohne Browser: die Warnung „useLayoutEffect does nothing on the server" ist kein Befund. */
    const was = console.error;
    console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
    try { return M.renderToStaticMarkup(M.createElement(M.CogitaContext.Provider, { value: ctxValue }, M.createElement(M.FlowPlayer, { flow, content, learner: null, gate: false, ...more }))); }
    catch (e) { return `RENDER ERROR ${e instanceof Error ? e.message : String(e)}`; }
    finally { console.error = was; }
  };
  const plain = draw(flowOf('@l/f/plain'));
  check('a flow without media renders (no error)', plain.startsWith('RENDER ERROR'), false);
  check('a flow without media and without episode: no stage, no toolbar, no karaoke, the slide text as before',
    [/cg-stage|data-story-|cg-karaoke/.test(plain), plain.includes('Klasa stoi w Jaskini Łokietka.')], [false, true]);
  /* S15 — erklärt, aber ohne Datei: wie ohne Ton (keine Leiste, kein Mitlesen, kein Fehler). 2026-12-26: `speaker` wird gelesen, aber nirgends gezeigt. */
  const declared = draw(flowOf('@l/f/sound'));
  check('S15: audio declared without a file renders like a flow without audio (no toolbar, no karaoke, no problem note), no line names the speaker',
    [/data-story-stage|cg-karaoke|data-story-problem/.test(declared), declared.includes('Klasa stoi w Jaskini Łokietka.'), /data-story-speaker|cg-stage-speaker/.test(declared)], [false, true, false]);
  /* Die Datei angehängt (wie nach dem zweiten Import mit Dateien). */
  const mediaDoc = lib.docs('media').find((d) => d.data._ref === 'l/m/a1');
  mediaDoc.data.file = { file: 'plik-a1', type: 'audio', pieced: true, piece: 4194304, pieces: 1 };
  const sound = draw(flowOf('@l/f/sound'));
  check('a flow with step audio: the toolbar (❚❚/▶, −10 s, the speed — no read | listen), karaoke spans instead of plain text, no speaker above the step',
    [sound.includes('data-story-stage="listen"'), sound.includes('data-story-play'), sound.includes('data-story-back10'), sound.includes('data-story-speed'), /data-story-mode|Czytaj|Słuchaj/.test(sound), (sound.match(/data-karaoke-span="/g) ?? []).length, /data-story-speaker|cg-stage-speaker/.test(sound), sound.includes('Jan')],
    [true, true, true, true, false, 2, false, false]);
  /* 2026-12-24 (owner) — „Od początku" stands at the top: a round button in the header, no longer in „⋯"; the round › shows no number. */
  const head = sound.slice(sound.indexOf('<header class="cg-story-head"'), sound.indexOf('</header>'));
  const menu = head.indexOf('data-flow-menu');
  check('restart at the top: ↺ in the header (not inside „⋯"), the round › without a number',
    [head.includes('data-flow-restart'), menu < 0 || head.indexOf('data-flow-restart') < menu, sound.includes('data-flow-count'), sound.includes('data-flow-restart-end')], [true, true, false, false]);
  const rich = draw(flowOf('@l/f/rich'));
  /* 2026-12-23 (Eigentümer) — fett liest jetzt mit und bleibt fett. */
  check('a slide with bold and sync: the toolbar and karaoke — the bold stays bold',
    [rich.includes('data-story-stage="listen"'), /data-karaoke-span/.test(rich), rich.includes('<strong>Jaskini</strong>'), rich.includes('**')], [true, true, true, false]);
  /* 2026-12-24 (owner: "only visible if there is something to hear") — an episode without sound: no toolbar, nothing said about sound;
     an old stored mode ("read"/"listen" from the host) changes nothing. */
  const episode = draw(flowOf('@l/f/plain'), { story: { episode: 'ep-x', mode: 'listen' } });
  const episodeRead = draw(flowOf('@l/f/plain'), { story: { episode: 'ep-x', mode: 'read' } });
  check('an episode without sound: no toolbar (no ❚❚, no speed, no −10 s), no "no recording" note — whatever mode the host passes',
    [/data-story-stage|data-story-play|data-story-speed|data-story-back10|data-story-no-audio/.test(episode), episode === episodeRead, episode.includes('Klasa stoi w Jaskini Łokietka.')], [false, true, true]);
  const episodeSound = draw(flowOf('@l/f/sound'), { story: { episode: 'ep-x', mode: 'read' } });
  check('an episode with sound and an old "read" mode: the toolbar as without it (it plays)', [episodeSound.includes('data-story-stage="listen"'), episodeSound.includes('data-story-play')], [true, true]);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
