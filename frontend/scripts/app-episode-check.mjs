/**
 * 2026-12-11 — COGITA-SCHICHTEN, P2 (Odcinki, documentation/cogita-layers/DESIGN.md §4.2/§4.3): das Modell des Spielers ohne Browser:
 *   1. Zeitleisten: Segmente aneinander (Dauer aus den Medien), eine Datei mit Kapiteln und Marken, `story`, ein Ausschnitt (Zajęcia);
 *   2. die Gruppen eines Haltepunkts nach Vorgabe (D10) — alles seit dem vorigen, in der Reihenfolge des ersten Verweises;
 *   3. „Słuchaj dalej": was nicht gefragt wurde, geht mit — am nächsten Haltepunkt zuerst, dann das Neue; am Ende die Schlussprüfung;
 *   4. die offenen Gruppen aus der gespeicherten Stelle (nach dem Neuladen, zwei Geräte über `mergePosition`), eine wieder
 *      verlinkte Gruppe ist wieder offen (D11), eine übersprungene Frage lässt ihre Gruppe offen (D13);
 *   5. „Posłuchaj jeszcze raz od 14:20" — die letzte Marke / das letzte Segment vor der Stelle, das die Gruppe verlinkt (D14);
 *   6. die Fassung: die eigene erzählende des Odcinek, sonst eine der Basis, nie die eines anderen Odcinek (D12);
 *   7. Hören allein gibt keine Kenntnis: alles gehört, nichts gefragt → alles offen, keine Antwort.
 *
 *   node scripts/app-episode-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-episode-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/episode/episodeModel';
export { asksFor, questionCard, resolveEpisode } from '${app}cogita/episode/episodeLib';
export { readEpisode } from '${app}cogita/layers/layers';
export { mergePosition } from '${app}cogita/learn';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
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
const noGroups = () => null;

/* == 1. Zeitleisten ==================================================================================================================== */
const segmented = M.readEpisode('ep', {
  name: 'Misja', kind: 'audio',
  segments: [
    { id: 's1', name: 'Start', media: 'm1', links: { groups: ['a'] } },
    { id: 's2', name: 'Lot', media: 'm2', links: { groups: ['b', 'a'] } },
    { id: 's3', name: 'Orbita', media: 'm3', links: { groups: ['c'] } }
  ],
  checkpoints: [{ id: 'c1', after: 's2' }, { id: 'c2', after: 's3' }],
  questions: [{ question: 'q1', at: '1:10' }]
});
const dur = { m1: 60, m2: 90, m3: 80 };
{
  const tl = M.timelineOf(segmented, (m) => dur[m] ?? null);
  check('segmented: starts from the media durations, total', [tl.mode, tl.spans.map((s) => [s.start, s.length]), tl.total], ['segments', [[0, 60], [60, 90], [150, 80]], 230]);
  check('segmented: events in listening order (question at 1:10 lies in s2, checkpoints after their segment)',
    tl.events.map((e) => `${e.id}@${e.seg}:${e.local === Infinity ? 'end' : e.local}`), ['seg:s1@0:0', 'seg:s2@1:0', 'q:0@1:10', 'cp:c1@1:end', 'seg:s3@2:0', 'cp:c2@2:end']);
  check('segmented: media time ↔ cursor (time inside the segment)', [M.cursorAtMedia(tl, 1, 12.5), M.mediaTimeAt(tl, { seg: 2, local: 7 }), M.absAt(tl, { seg: 2, local: 7 })], [{ seg: 1, local: 12.5 }, 7, 157]);
  const unknown = M.timelineOf(segmented, (m) => (m === 'm1' ? 60 : null));
  check('segmented: an unknown duration leaves later starts unknown', [unknown.spans.map((s) => s.start), unknown.total], [[0, 60, null], null]);
}
const single = M.readEpisode('one', {
  name: 'Jeden plik', kind: 'video', media: 'mf',
  segments: [{ id: 'a', name: 'Wstęp', from: 0, to: 300 }, { id: 'b', name: 'Środek', from: 300, to: 900 }, { id: 'c', name: 'Koniec', from: 900 }],
  markers: [{ id: 'k1', at: '2:00', links: { groups: ['g1'] } }, { id: 'k2', at: '14:20', links: { groups: ['g2'], towers: ['T'] } }, { id: 'k3', at: '16:00', links: { groups: ['g3'] } }],
  checkpoints: [{ id: 'c1', at: '15:00' }]
});
{
  const tl = M.timelineOf(single, () => 1200);
  check('single file: chapters from/to, markers placed in their chapter', [tl.mode, tl.spans.map((s) => [s.start, s.length, s.offset]), tl.events.map((e) => `${e.id}@${e.seg}:${e.local}`)],
    ['single', [[0, 300, 0], [300, 600, 300], [900, 300, 900]], ['seg:a@0:0', 'mk:k1@0:120', 'seg:b@1:0', 'mk:k2@1:560', 'seg:c@2:0', 'cp:c1@2:0', 'mk:k3@2:60']]);
  check('single file: the file time maps to chapter and offset', [M.cursorAtMedia(tl, 0, 860), M.mediaTimeAt(tl, { seg: 1, local: 560 })], [{ seg: 1, local: 560 }, 860]);
  const story = M.timelineOf({ ...single, kind: 'story' });
  check('story: no times, markers ignored, a timed checkpoint goes to the end', [story.mode, story.spans.map((s) => s.start), story.events.map((e) => e.id)], ['story', [null, null, null], ['seg:a', 'seg:b', 'seg:c', 'cp:c1']]);
  const part = M.timelineOf(segmented, (m) => dur[m] ?? null, { from: 's2', to: 's2' });
  check('a range (class session): only events of s2, bounds', [part.events.map((e) => e.id), M.bounds(part), M.freshState(part).cursor.seg], [['seg:s2', 'q:0', 'cp:c1'], { lo: 1, hi: 1 }, 1]);
}

/* == 2.–5. Haltepunkte, Offenes, Stelle ================================================================================================= */
{
  const tl = M.timelineOf(segmented, (m) => dur[m] ?? null);
  const groupOf = (q) => (q === 'q1' ? 'qg' : null);
  check('default checkpoint groups (D10): everything since the previous checkpoint, first-link order, incl. placed questions',
    [M.checkpointGroups(tl, tl.byId.get('cp:c1'), groupOf), M.checkpointGroups(tl, tl.byId.get('cp:c2'), groupOf)], [['a', 'b', 'qg'], ['c']]);
  const named = M.timelineOf({ ...segmented, checkpoints: [{ id: 'c1', after: 's2', groups: ['group:z'] }] }, (m) => dur[m] ?? null);
  check('named checkpoint groups are used as given (group: prefix dropped)', M.checkpointGroups(named, named.byId.get('cp:c1'), groupOf), ['z']);

  let s = M.freshState(tl);
  s = M.pass(s, M.crossed(tl, s.cursor, { seg: 1, local: 80 }).map((e) => e.id), { seg: 1, local: 80 });
  check('the first play passes the start of s1 (cursor before the start)', [...s.passed], ['seg:s1', 'seg:s2', 'q:0']);
  check('a passed, skipped question leaves its group pending (D13)', M.pending(tl, s, groupOf), ['qg']);
  s = M.pass(s, ['cp:c1'], { seg: 1, local: Infinity });
  const offer1 = M.offerAt(tl, s, 'cp:c1', groupOf);
  check('checkpoint 1 offers the question group carried over first, then its new groups', offer1, { carried: ['qg'], fresh: ['a', 'b'] });
  /* Der Lernende prüft bei c1 nur „b" und hört dann weiter: der Rest geht mit. */
  s = M.markAsked(tl, s, 'b', groupOf);
  check('after asking b at checkpoint 1, a and qg stay pending (carried forward)', M.pending(tl, s, groupOf), ['qg', 'a']);
  s = M.pass(s, ['seg:s3', 'cp:c2'], { seg: 2, local: Infinity });
  check('checkpoint 2: carried groups first (in order), then the new one', M.offerAt(tl, s, 'cp:c2', groupOf), { carried: ['qg', 'a'], fresh: ['c'] });

  /* Die Stelle speichern und wieder lesen (ein neues Laden, ein anderes Gerät). */
  const pos = M.positionOf(tl, s, 1000);
  check('stored position: flow, step, heard and asked as growing chapters', [pos.flow, pos.step, pos.visited, pos.chapters.filter((c) => c.startsWith('asked:'))],
    ['episode:ep', 's3@end', ['seg:s1', 'seg:s2', 'seg:s3'], ['asked:b@seg:s2']]);
  const again = M.readState(tl, pos);
  check('pending after reload equals pending before', M.pending(tl, again, groupOf), M.pending(tl, s, groupOf));
  check('pendingOf(episode, position, cards) from a stored position', M.pendingOf(segmented, pos, [{ entity: 'q1', group: 'group:qg', key: 'k' }], (m) => dur[m] ?? null), ['qg', 'a', 'c']);
  /* Zwei Geräte: auf A wurde „a" gefragt, auf B (jünger) nur weitergehört — `mergePosition` behält beides. */
  const onA = M.positionOf(tl, M.markAsked(tl, s, 'a', groupOf), 2000);
  const onB = M.positionOf(tl, M.pass(again, [], { seg: 2, local: 10 }), 3000);
  const merged = M.mergePosition(onA, onB);
  check('two devices: the merged position keeps what either asked (monotone), the newer step wins', [merged.step, M.pending(tl, M.readState(tl, merged), groupOf)], ['s3@10', ['qg', 'c']]);
  check('closing check: everything still open incl. what was heard after the last checkpoint', M.closingGroups(tl, { ...again, done: true }, groupOf), ['qg', 'a', 'c']);

  /* Eine Gruppe, die nach dem Fragen wieder verlinkt wird, ist wieder offen (D11). */
  const relink = M.timelineOf({ ...segmented, segments: segmented.segments.map((x) => (x.id === 's3' ? { ...x, links: { towers: [], groups: ['b'], slides: [] } } : x)) }, (m) => dur[m] ?? null);
  let r = M.pass(M.freshState(relink), ['seg:s1', 'seg:s2', 'q:0', 'cp:c1'], { seg: 1, local: Infinity });
  r = M.markAsked(relink, r, 'b', groupOf);
  const beforeRelink = M.pending(relink, r, groupOf).includes('b');
  r = M.pass(r, ['seg:s3', 'cp:c2'], { seg: 2, local: Infinity });
  check('a group linked again after it was asked is pending again', [beforeRelink, M.pending(relink, r, groupOf).includes('b')], [false, true]);

  /* Zurücksetzen: eine Stelle mit `reset` nimmt das Gefragte weg. */
  const reset = M.mergePosition(pos, { ...M.positionOf(tl, M.freshState(tl), 5000), reset: true });
  check('„Zacznij od nowa" (reset) drops heard and asked', [reset.chapters, M.pending(tl, M.readState(tl, reset), groupOf)], [[], []]);

  /* 5. Noch einmal hören. */
  const tl1 = M.timelineOf(single, () => 1200);
  check('listen again: the latest marker before now that links the group → 14:20', [M.listenAgainFor(tl1, { seg: 2, local: 30 }, 'g2').at, M.listenAgainFor(tl1, { seg: 2, local: 30 }, 'group:g1').at], [860, 120]);
  check('listen again: by the question\'s tower; a marker after now does not count; without a link the start of the segment',
    [M.listenAgainFor(tl1, { seg: 2, local: 30 }, null, ['T']).at, M.listenAgainFor(tl1, { seg: 2, local: 30 }, 'g3').from, M.listenAgainFor(tl1, { seg: 2, local: 30 }, 'g3').at],
    [860, 'current', 900]);

  /* 7. Keine Kenntnis aus dem Hören. */
  let all = M.freshState(tl);
  all = { ...M.pass(all, tl.events.map((e) => e.id), { seg: 2, local: Infinity }), done: true };
  check('heard everything, answered nothing: heard 100 %, every group still pending, nothing asked',
    [M.heardShare(tl, all), M.closingGroups(tl, all, groupOf), all.asked.size], [1, ['qg', 'a', 'b', 'c'], 0]);
  check('a fresh state with no checkpoint passed has nothing pending', M.pending(tl, M.freshState(tl), noGroups), []);
}

/* == 6. Welche Fassung =============================================================================================================== */
{
  const q = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], ...more } });
  const made = await M.memoryBase({
    format: 'recreatio.cogita.course',
    entities: [
      q('@e/winda', 'Winda?', { group: 'newton' }),
      q('@e/rakieta', 'Rakieta?', { group: 'newton', scope: 'narrative', owner: '@e/ep-1' }),
      q('@e/obca', 'Inny odcinek?', { group: 'orbita', scope: 'narrative', owner: '@e/ep-2' }),
      q('@e/orbita', 'Orbita (baza)?', { group: 'orbita' }),
    ],
    episodes: [{ ref: '@e/ep-1', name: 'Odcinek 1', kind: 'story', segments: [{ id: 's1', name: 'S1' }] }, { ref: '@e/ep-2', name: 'Odcinek 2', kind: 'story', segments: [{ id: 's1', name: 'S1' }] }]
  });
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const id = (ref) => lib.byImportRef(ref.slice(1))?.id;
  const set = await lib.cards();
  const EP1 = lib.byImportRef('e/ep-1', 'episode')?.id;
  const bound = await lib.contextCards(EP1);
  const asks = M.asksFor(lib, set.cards, bound, ['newton', 'group:orbita', 'nic'], EP1);
  check('checkpoint asks: own narrative variant for newton, base for orbita (never ep-2\'s), groups without a variant dropped',
    asks.map((a) => [a.group, a.card.entity]), [['newton', id('@e/rakieta')], ['orbita', id('@e/orbita')]]);
  check('a timed question: own bound or base, never another episode\'s',
    [M.questionCard(set.cards, bound, id('@e/rakieta'), EP1)?.entity, M.questionCard(set.cards, bound, id('@e/obca'), EP1), M.questionCard(set.cards, bound, id('@e/winda'), EP1)?.entity],
    [id('@e/rakieta'), null, id('@e/winda')]);
  const ep = M.resolveEpisode(lib, M.readEpisode(EP1, { name: 'E', questions: [{ question: '@e/rakieta', after: 's1' }], segments: [{ id: 's1', links: { groups: ['group:newton'] } }] }));
  check('references by lasting name resolve to ids; groups lose their prefix', [ep.questions[0].question, ep.segments[0].links.groups], [id('@e/rakieta'), ['newton']]);
  const groupOf = M.groupLookup([...bound, ...set.cards]);
  check('the group of a placed question comes from its card', groupOf(id('@e/rakieta')), 'newton');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
