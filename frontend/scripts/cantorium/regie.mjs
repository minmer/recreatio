/**
 * 2026-12-26 — THE CONTROL ROOM, CHECKED (area `regie` of `app-cantorium-check.mjs`; documentation/CANTORIUM.md "Control room"):
 *
 *   choice      synthetic takes with known faults: the comp takes the good phrase, a slightly flat clean phrase before an in-tune
 *               clipped one, does not switch for a tiny gain, cuts never inside a note, leaves a wrongly matched take out;
 *   marks       simulated presses 0.3 … 1.5 s after an injected fault: the right note ≥ 90 %, the right phrase ≥ 98 %;
 *   questions   equal loudness, random order, none when the answer cannot change anything, never more than the limit, one difference;
 *   retakes     a place weak in every take is on the list with its reason, one good in one take is not; the order is kind;
 *   learning    a simulated singer who always prefers natural takes moves the weights within 20 answers, random answers do not;
 *   store       a locked phrase never changes; Undo restores the exact former state (comp, edits, lists, what was learned); JSON
 *               round trip; deleting a take cleans up;
 *   older       entries kept with the span of the whole voice (before the lines) go to the line of their note, once, with Undo;
 *   round       singing again: margins and pre-roll to the sample at any latency; the sections and words of the map;
 *   export      all takes of a voice and the chosen version begin together, sample for sample as they were sung.
 *
 * The takes are the stand-in analyses of `suggest.mjs` (`render`, `analysisOf`).
 */
import { analysisOf, render } from './suggest.mjs';

export async function run(kit) {
  const A = `${kit.APP}cantorium/`;
  const m = await kit.bundle(`
export * from '${A}dsp/suggest';
export * from '${A}dsp/takes';
export { decompose } from '${A}dsp/decompose';
export { measureNotes } from '${A}dsp/measure';
export { synthVoice, rng } from '${A}bench/synthVoice';
export { SOLO_THRESHOLDS, STACK_THRESHOLDS, EMPTY_EDITS } from '${A}dsp/types';
export * from '${A}dsp/regie/constants';
export * from '${A}dsp/regie/prefs';
export * from '${A}dsp/regie/tone';
export * from '${A}dsp/regie/marks';
export * from '${A}dsp/regie/edits';
export * from '${A}dsp/regie/state';
export * from '${A}dsp/regie/older';
export * from '${A}dsp/regie/turns';
export { ControlRoom } from '${A}ui/regie/room';
export * from '${A}dsp/regie/questions';
export * from '${A}dsp/regie/retakes';
export * from '${A}dsp/regie/versions';
export * from '${A}dsp/regie/remedies';
export * from '${A}dsp/regie/words';
export { roundPlan } from '${A}ui/regie/roundPlan';
export { placeTake } from '${A}engine/transport';
export { meterScore } from '${A}engine/headphoneMix';
export * from '${A}ui/exports/aligned';
export * as S from '${A}store/sessions';
export * as T from '${A}store/takes';
export * as D from '${A}store/docs';
export * as R from '${A}store/review';
export * as J from '${A}store/studioJson';
export { setNoteEdit } from '${A}dsp/editList';
export { loadHistory } from '${A}store/history';
import { MemoryStore } from '${kit.APP}cogita/memoryBase';
export class FileStore extends MemoryStore {
  files = new Map<string, Blob>();
  override async upload(file: File): Promise<any> {
    const id = crypto.randomUUID();
    this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
    return { file: id, type: 'audio', name: file.name, mime: file.type, library: this.libraryId };
  }
  override async fileBlob(ref: any): Promise<Blob | null> { return this.files.get(ref.file) ?? null; }
  override async removeFiles(files: readonly any[]): Promise<void> { for (const f of files) this.files.delete(f.file); }
}
`, 'regie');
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('regie', name, value, unit, limit, ok));
  const TH = m.SOLO_THRESHOLDS;

  /* Eight phrases of five notes; `bad(phrase, note)` names a fault. */
  const plan = (seed, bad = () => null, count = 8) => {
    const r = m.rng(seed), phrases = [];
    let t = 0.6;
    for (let p = 0; p < count; p += 1) {
      const notes = [];
      for (let k = 0; k < 5; k += 1) {
        const consonant = k % 2 === 0 ? 't' : undefined;
        if (k > 0 && consonant) t += 0.1;
        const dur = k === 4 ? 0.9 : 0.42, b = bad(p, k) ?? {};
        notes.push({ midi: [60, 62, 64, 65, 67][k] + (p % 3), start: t, end: t + dur, vowel: 'a', consonant, consonantMs: consonant ? 60 : undefined, lyric: `${consonant ?? ''}a`, detune: b.detune ?? (r() - 0.5) * 4, timing: b.timing ?? 0, gainDb: b.gainDb ?? 0, unsung: b.unsung === true, clip: b.clip === true });
        t += dur;
      }
      phrases.push({ notes, vib: true, ...(bad(p, 'sag') ? { sag: -45 } : {}) });
      t += 0.8;
    }
    return { phrases };
  };
  const takeOf = (id, pl, seed, at = 0) => { const rd = render(m, pl, { seed, at }); return { id, analysis: analysisOf(m, rd, { seed, measureNotes: m.measureNotes ?? null }).analysis, at, rd }; };
  const plays = (segments, p) => m.mainTake(segments, p.from, p.to);
  const inNote = (tk, t) => tk.analysis.align.notes.some((n) => t > tk.at + n.start + 0.003 && t < tk.at + n.end - 0.003);

  /* ---- 1. The choice ---- */
  /* A: flat by 14 ct in phrase 2 but clean, late in 5 · B: in tune but clipped in phrase 2, noisy timing in 0 and 7 · C: hardly better in 4, all else late. */
  const tA = takeOf('A', plan(1, (p, k) => (p === 2 ? { detune: -14 } : p === 5 && k !== 'sag' ? { timing: 70 } : null)), 1);
  const tB = takeOf('B', plan(2, (p, k) => (p === 2 && (k === 1 || k === 4) ? { clip: true } : (p === 0 || p === 7) && k !== 'sag' ? { timing: 75 } : null)), 2);
  const targets = tA.rd.targets, phrases = m.phrasesOf(targets);
  const planAB = m.planComp([tA, tB], phrases);
  const chosen = phrases.map((p) => plays(planAB.segments, p)).join('');
  row('choice: the good phrase; a slightly flat clean one before an in-tune clipped one', chosen, '', 'A…, phrase 3 A, phrase 6 B', chosen[2] === 'A' && chosen[5] === 'B' && chosen[0] === 'A' && chosen[7] === 'A');
  const cuts = planAB.segments.slice(1).map((s) => s.from);
  const bad = cuts.filter((t) => inNote(tA, t) || inNote(tB, t)).length;
  row('choice: cuts inside a note', `${bad} of ${cuts.length}`, '', '0', bad === 0 && cuts.length >= 1);
  const tE = takeOf('E', plan(3, (p, k) => (k !== 'sag' ? { detune: p === 4 ? 0 : 6 } : null)), 3), tF = takeOf('F', plan(4, () => null), 4);
  const tiny = m.planComp([tE, tF], phrases);
  row('choice: no change of take for a tiny gain', `${tiny.segments.length} segment(s)`, '', '1', tiny.segments.length === 1);
  const wrong = { ...tB, id: 'W', analysis: { ...tB.analysis, placement: null, measures: tB.analysis.measures.map((x) => ({ ...x, onsetMs: 620 })) } };
  const facts3 = m.factsOf([tA, wrong], phrases);
  row('alignment check: a take 620 ms off everywhere is found and left out', `${facts3.takes[1].match.far} of ${facts3.takes[1].match.notes} far`, '', 'not ok, never chosen', facts3.takes[1].match.ok === false && facts3.takes[0].match.ok && !facts3.plan.segments.some((s) => s.take === 'W'));
  {
    /* A take put 3 s late: its pitch says where it belongs (the melody repeats: three keys in turn keep the phrases apart). */
    const shift = m.rematchShift(tA.analysis, targets, 3);
    row('match again: a take put 3 s late', shift, 's', '−3 ± 0.1', Math.abs(shift + 3) <= 0.1);
  }
  const forced = m.planComp([tA, tB], phrases, { only: [{ from: phrases[3].from, to: phrases[3].to, take: 'B' }] });
  row('choice: a take asked for in one phrase sings it, cut between the notes', plays(forced.segments, phrases[3]), '', 'B, no cut in a note', plays(forced.segments, phrases[3]) === 'B' && forced.segments.slice(1).every((s) => !inNote(tA, s.from) && !inNote(tB, s.from)));
  {
    const n = tB.analysis.align.notes.find((x) => x.target === phrases[1].targets[2]);
    const got = m.patchPart([tA, tB], [{ take: 'A', from: 0, to: 99, fadeMs: 10 }], 'B', n.start, n.end, phrases[1].from - 0.3, phrases[1].to + 0.3);
    const ok = got !== null && got.segments.length === 3 && got.segments[1].take === 'B' && !got.segments.slice(1).some((s) => inNote(tA, s.from) || inNote(tB, s.from));
    row('part of a phrase from another take: one note, a clean cut on both sides', got === null ? 'none' : got.segments.map((s) => s.take).join(''), '', 'ABA', ok);
  }

  /* ---- 2. Marks ---- */
  {
    const r = m.rng(77), g = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
    const kinds = [{ detune: 38 }, { detune: -34 }, { timing: 110 }, { clip: true }, { detune: 30, timing: 60 }];
    let notes = 0, right = 0, phraseOk = 0;
    for (let s = 0; s < 10; s += 1) {
      const at = new Map();
      for (let p = 0; p < 8; p += 1) at.set(p, [Math.floor(r() * 5), kinds[Math.floor(r() * kinds.length)]]);
      const tk = takeOf('M', plan(100 + s, (p, k) => (at.get(p)[0] === k ? at.get(p)[1] : null)), 100 + s);
      const f = m.factsOf([tk], phrases), seg = [{ take: 'M', from: 0, to: 99, fadeMs: 10 }];
      for (let p = 0; p < 8; p += 1) {
        const target = phrases[p].targets[at.get(p)[0]], n = tk.analysis.align.notes.find((x) => x.target === target);
        if (n === undefined) continue;
        for (let q = 0; q < 3; q += 1) {
          const press = n.start + 0.12 + Math.min(1.5, Math.max(0.3, 0.8 * Math.exp(0.35 * g())));
          const got = m.heardBefore(f, seg, () => null, press)[0];
          notes += 1;
          if (got?.note.target === target) right += 1;
          if (got?.phrase === p) phraseOk += 1;
        }
      }
    }
    row(`marks: the right note (${notes} presses 0.3–1.5 s after the fault)`, (100 * right) / notes, '%', '≥ 90', right / notes >= 0.9);
    row('marks: the right phrase', (100 * phraseOk) / notes, '%', '≥ 98', phraseOk / notes >= 0.98);
    const slow = m.reactionOf(Array.from({ length: 12 }, () => ({ s: 1.3 })));
    row('marks: the singer\'s own reaction time is learned', slow, 's', '0.8 → towards 1.3 after 12 marks', slow > 1.1 && slow < 1.3);
  }

  /* ---- 3. Questions ---- */
  const empty = m.R.emptyReview('s', 't');
  const factsAB = m.factsOf([tA, tB], phrases);
  const viewOf = (facts, segments, review, extra = {}) => m.placesOf({ facts, comp: { segments, auto: true }, segments, review: { ...review, applied: segments }, ...extra });
  const ask = (facts, segments, review = empty, edits = () => m.EMPTY_EDITS, pref = m.NO_PREFERENCE) => m.questionsOf({ facts, places: viewOf(facts, segments, review), review, pref, role: 'lead', thresholds: TH, editsOf: edits });
  {
    /* Two takes that differ audibly and score alike in three phrases. */
    const tG = takeOf('G', plan(11, (p, k) => (p < 3 && k === 1 ? { detune: 22 } : null)), 11), tH = takeOf('H', plan(12, (p, k) => (p < 3 && k === 3 ? { timing: 42 } : null)), 12);
    const f = m.factsOf([tG, tH], phrases), qs = ask(f, f.plan.segments);
    const takesAsked = qs.filter((q) => q.kind === 'take').map((q) => q.index);
    row('questions: asked where two different takes are about as good', `${qs.map((q) => `${q.kind}${q.index + 1}`).join(' ')}`, '', 'take questions only in phrases 1–3', takesAsked.length >= 2 && takesAsked.every((i) => i < 3));
    const one = qs[0], ref = (x) => JSON.stringify(x);
    row('questions: one kind of difference each', qs.length, 'questions', 'takes both as sung; corrections of one take', qs.every((q) => (q.kind === 'take' ? q.a.take !== q.b.take && q.a.strength === undefined && q.b.strength === undefined : q.a.take === q.b.take && ref(q.a) !== ref(q.b))));
    const answered = { ...empty, answers: { [one.id]: { from: one.from, to: one.to, kind: one.kind, a: one.a, b: one.b, diff: one.diff, choice: 'a', context: 'alone', made: '2026-12-26T10:00:00Z' } }, locks: { l1: { from: one.from, to: one.to, by: 'chosen', made: '2026-12-26T10:00:00Z' } } };
    row('questions: an answered place is not asked again', ask(f, f.plan.segments, answered).filter((q) => q.kind === one.kind && q.index === one.index).length, '', '0', ask(f, f.plan.segments, answered).every((q) => !(q.kind === one.kind && q.index === one.index)));
    const kept = { ...empty, locks: Object.fromEntries(phrases.map((p, i) => [`k${i}`, { from: p.from, to: p.to, by: 'kept', made: '2026-12-26T10:00:00Z' }])) };
    row('questions: none about kept phrases', ask(f, f.plan.segments, kept).length, '', '0', ask(f, f.plan.segments, kept).length === 0);
    row('questions: none with one good take only', ask(m.factsOf([tF], phrases), [{ take: 'F', from: 0, to: 99, fadeMs: 10 }]).length, '', '0', ask(m.factsOf([tF], phrases), [{ take: 'F', from: 0, to: 99, fadeMs: 10 }]).length === 0);
    const clear = m.factsOf([takeOf('X', plan(13), 13), takeOf('Y', plan(14, (p, k) => (k !== 'sag' ? { detune: 45, timing: 90 } : null)), 14)], phrases);
    row('questions: none where one take is clearly better', ask(clear, clear.plan.segments).filter((q) => q.kind === 'take').length, '', '0', ask(clear, clear.plan.segments).every((q) => q.kind !== 'take'));
    let first = 0;
    const r = m.rng(5);
    for (let i = 0; i < 400; i += 1) if (m.flipped(r)) first += 1;
    row('questions: which one is called 1 is random', first / 4, '%', '40 … 60', first > 160 && first < 240);
    row('questions: at most so many in one sitting', m.REGIE.sitting, '', '12', m.REGIE.sitting === 12);
    /* Rounds: the winner meets the next take; after "neither" the next pair; then sing again. */
    const fact = (take, value, cents) => ({ take, value, sung: 1, missing: [], aspects: {}, notes: [{ id: 'n', target: 1, cents, ms: 0, sag: 0, drift: 0, levelDb: 0 }] });
    const three = [fact('a', 90, 0), fact('b', 89, 15), fact('c', 88, -15)], ans = (a, b, choice, n) => ({ kind: 'take', a: { take: a }, b: { take: b }, choice, made: `${n}` });
    const n1 = m.nextPair(three, 'b', [ans('a', 'b', 'b', 1)]), n2 = m.nextPair(three, 'a', [ans('a', 'b', 'neither', 1)]), n3 = m.nextPair(three, 'a', [ans('a', 'b', 'neither', 1), ans('c', 'a', 'neither', 2)]), n4 = m.nextPair(three, 'c', [ans('a', 'b', 'b', 1), ans('b', 'c', 'b', 2)]);
    row('questions: the winner meets the next take; "neither" tries the next, then sing again', `${n1?.a}${n1?.b} ${n2?.a}${n2?.b} ${n3} ${n4}`, '', 'bc ca again null', n1?.a === 'b' && n1?.b === 'c' && n2?.a === 'c' && n3 === 'again' && n4 === null);
  }
  {
    /* Two versions as sound: 6 dB apart, brought together. */
    const quiet = tB.rd.audio.map((x) => x * 0.5), src = { A: { audio: tA.rd.audio, sr: tA.rd.sr, at: 0 }, B: { audio: quiet, sr: tB.rd.sr, at: 0 } };
    const p = phrases[1], lo = Math.max(0, p.from - 2), hi = p.to + 2, sr = tA.rd.sr;
    const v = m.matched(m.assembled([{ take: 'A', from: 0, to: 99, fadeMs: 10 }], (id) => src[id], lo, hi, sr), m.assembled([{ take: 'B', from: 0, to: 99, fadeMs: 10 }], (id) => src[id], lo, hi, sr), sr);
    const d = Math.abs(m.loudnessOf(v.a, sr) - m.loudnessOf(v.b, sr));
    row('questions: both versions equally loud', d, 'dB', `≤ ${m.REGIE.loudnessDb}; before ${Math.abs(v.gains[0] - v.gains[1]).toFixed(1)} dB apart`, d <= m.REGIE.loudnessDb && Math.abs(v.gains[0] - v.gains[1]) > 4);
    row('questions: both versions have the same length (switching keeps the place)', v.a.length - v.b.length, 'samples', '0', v.a.length === v.b.length && v.a.length === Math.round((hi - lo) * sr));
    /* The comp as the voice: one take in two segments is that take, sample for sample away from the border. */
    const whole = m.assembled([{ take: 'A', from: 0, to: 99, fadeMs: 10 }], (id) => src[id], 2, 6, sr);
    let off = 0;
    for (let i = 0; i < whole.length; i += 1) off = Math.max(off, Math.abs(whole[i] - tA.rd.audio[2 * sr + i]));
    row('versions: a take played whole is the take, sample for sample', off, '', '0', off === 0);
  }

  /* ---- 4. Retakes ---- */
  {
    const sagging = (seed) => takeOf(`S${seed}`, plan(seed, (p, k) => (p === 3 && k === 'sag' ? true : p === 6 && k !== 'sag' ? { timing: -120 } : seed === 22 && p === 1 && k !== 'sag' ? { detune: 45, timing: 100 } : null)), seed);
    const list = [sagging(21), sagging(22), sagging(23)], f = m.factsOf(list, phrases), places = viewOf(f, f.plan.segments, empty), again = m.retakesOf(f, places, empty, targets);
    const idx = again.flatMap((r) => r.phrases), reason = (i) => again.find((r) => r.phrases.includes(i))?.reasons[0].key;
    row('retakes: a place early in all three takes is listed, one bad in a single take is not', idx.map((i) => `${i + 1}:${reason(i)}`).join(' '), '', '7:early, not 2', idx.includes(6) && reason(6) === 'early' && !idx.includes(1));
    row('retakes: the reason of a sinking end', m.reasonOf(f.phrases[3].takes, f.phrases[3].targets).key, '', 'sag', m.reasonOf(f.phrases[3].takes, f.phrases[3].targets).key === 'sag');
    const asked = { ...empty, retakes: { r1: { from: phrases[0].from, to: phrases[0].to, by: 'me', state: 'open', reason: { key: 'asked' }, rounds: 0, made: '1' }, r2: { from: phrases[1].from, to: phrases[1].to, by: 'me', state: 'open', reason: { key: 'asked' }, rounds: 0, made: '2' } } };
    const joined = m.retakesOf(f, viewOf(f, f.plan.segments, asked), asked, targets);
    row('retakes: asked for by the singer; two neighbours are sung in one go', joined.map((r) => r.phrases.map((i) => i + 1).join('+')).join(' '), '', '1+2 …', joined.some((r) => r.phrases.join() === '0,1'));
    const order = m.kindOrder([0.95, 0.9, 0.2, 0.3, 0.8, 0.5, 0.1].map((demand, i) => ({ demand, from: i }))).map((x) => x.demand);
    row('retakes: easy ones first, the demanding ones never in a row while an easier one is left', order.join(' '), '', 'first < 0.75, no two ≥ 0.75 side by side', order[0] < 0.75 && order.every((x, i) => i === 0 || !(x >= 0.75 && order[i - 1] >= 0.75)));
    row('retakes: the word after a round', [m.verdictOf(60, 90), m.verdictOf(60, 70), m.verdictOf(60, 61), m.verdictOf(60, 40)].join(' '), '', 'clear better similar notYet', [m.verdictOf(60, 90), m.verdictOf(60, 70), m.verdictOf(60, 61), m.verdictOf(60, 40)].join() === 'clear,better,similar,notYet');
  }

  /* ---- 5. Remedies ---- */
  {
    const note = factsAB.phrases[5].takes[0].notes[1];
    const kinds = (o) => m.remediesFor({ takes: factsAB.phrases[5].takes, take: 'A', note, chips: [], cut: null, edits: m.EMPTY_EDITS, strength: 1, thresholds: TH, ...o }).map((x) => x.kind);
    const corrected = m.setNoteEdit(m.EMPTY_EDITS, note.id, { centerOffsetCents: 20 });
    const a = kinds({}), b = kinds({ edits: corrected, cut: note.start }), late = kinds({ chips: ['late'] });
    row('remedies: another take first, then part of it, then sing again; a correction or a cut is suspected first', `${a.join(' ')} / ${b.slice(0, 2).join(' ')}`, '', 'take part … again / original recut', a[0] === 'take' && a.includes('part') && a[a.length - 1] === 'again' && b[0] === 'original' && b[1] === 'recut' && !late.includes('gentle'));
    const g = m.gentleEdits(m.EMPTY_EDITS, factsAB.phrases[2].takes[0].notes, 1, TH);
    const sizes = Object.values(g.edits.notes).map((e) => Math.abs(e.centerOffsetCents ?? 0));
    row('gentle correction: small pitch edits only', `${g.notes} notes, up to ${Math.max(...sizes).toFixed(0)} ct`, '', `≤ ${m.REGIE.gentleCents} ct, nothing in time`, g.notes >= 4 && Math.max(...sizes) <= m.REGIE.gentleCents && Object.values(g.edits.notes).every((e) => e.onsetShiftMs === undefined && e.endShiftMs === undefined));
    const far = m.gentleEdits(m.EMPTY_EDITS, factsAB.phrases[2].takes[0].notes.map((n) => ({ ...n, cents: 60 })), 1, TH);
    row('gentle correction: a note 60 ct off is left for another take', far.notes, 'notes', '0', far.notes === 0);
  }

  /* ---- 6. Learning ---- */
  {
    const singer = (n, seed, natural) => {
      const r = m.rng(seed), list = [];
      for (let i = 0; i < n; i += 1) {
        const x = { pitch: 60 + 30 * r(), timing: 60 + 30 * r(), stability: 60 + 30 * r(), noise: 80, cuts: 0, edits: 15 + 15 * r() }, y = { ...x, pitch: x.pitch - 10 - 20 * r(), edits: 0 };
        const flip = r() < 0.5, diff = flip ? m.differenceOf(y, x) : m.differenceOf(x, y);
        const won = natural ? (flip ? 1 : 0) : r() < 0.5 ? 1 : 0;
        list.push({ id: `${i}`, diff, won });
      }
      return m.fitPreference(list);
    };
    const nat = singer(20, 3, true), w = m.weightsOf(nat), rand = Array.from({ length: 12 }, (_, i) => singer(20, 50 + i, false));
    const drift = rand.reduce((s, p) => s + Math.abs(p.shift.edits), 0) / rand.length;
    row('learning: 20 answers of a singer who always prefers the natural take', nat.shift.edits, 'logits', `clearly less than 0; correction cost ×${w.edit.toFixed(2)}, strength ${m.strengthOf(nat)}`, nat.shift.edits <= -m.REGIE.sayFrom && w.edit > 1.3 && m.strengthOf(nat) < 1);
    row('learning: said in words', m.learnedWords(nat).map((x) => x.key).join(' '), '', 'editsLess …', m.learnedWords(nat).some((x) => x.key === 'editsLess'));
    row('learning: 20 random answers hardly move it (mean of 12 singers)', drift, 'logits', `< a third of ${Math.abs(nat.shift.edits).toFixed(2)}`, drift < Math.abs(nat.shift.edits) / 3);
    row('learning: nothing answered, nothing changed', JSON.stringify(m.weightsOf(m.fitPreference([]))) === JSON.stringify(m.weightsOf()) ? 'the defaults' : 'moved', '', 'the defaults', JSON.stringify(m.weightsOf(m.fitPreference([]))) === JSON.stringify(m.weightsOf()));
  }

  /* ---- 7. Locks ---- */
  {
    const base = planAB.segments, bad0 = 5, p = phrases[bad0];
    /* The singer locks take A in the phrase where B is better: whatever is chosen, it stays to the sample. */
    const kept = m.planComp([tA, tB], phrases, { only: [{ from: p.from, to: p.to, take: 'A' }] }).segments;
    const review = { ...empty, applied: kept, locks: { l: { from: p.from, to: p.to, by: 'chosen', made: '1' } } };
    const places = m.placesOf({ facts: factsAB, comp: { segments: kept, auto: true }, segments: kept, review });
    const spans = m.lockedSpans(factsAB, places, kept);
    let same = 0, tries = 0;
    for (const weights of [m.DEFAULT_WEIGHTS, m.weightsOf({ shift: { pitch: 2, timing: 2, stability: 0, tone: 0, cuts: 1, edits: 1 }, answers: 9 }), { ...m.DEFAULT_WEIGHTS, cut: 0.34 }]) {
      const next = m.planComp([tA, tB], phrases, { locked: spans, weights }).segments;
      tries += 1;
      if (JSON.stringify(m.sliceOf(next, spans[0].from, spans[0].to).map(({ take, from, to }) => ({ take, from, to }))) === JSON.stringify(m.sliceOf(kept, spans[0].from, spans[0].to).map(({ take, from, to }) => ({ take, from, to })))) same += 1;
    }
    row('locks: a locked phrase stays to the sample, whatever is chosen around it', `${same} of ${tries}`, '', 'all; it plays A although B scores higher', same === tries && plays(kept, p) === 'A' && plays(base, p) === 'B' && places[bad0].state === 'mine');
    const hand = m.placesOf({ facts: factsAB, comp: { segments: base, auto: false }, segments: base, review: { ...empty, applied: kept } });
    row('locks: a phrase changed in the editor since counts as chosen by hand', hand.filter((x) => x.byHand).map((x) => x.index + 1).join(' '), '', String(bad0 + 1), hand[bad0].byHand && hand.filter((x) => x.byHand).length <= 3);
  }

  /* ---- 8. The store: one write per step, Undo exactly ---- */
  {
    const st = new m.FileStore('studio-r', 'area-r');
    const made = await m.S.createSession(st, { title: 'R', mode: 'free', tracks: [{ name: 'Sopran', role: 'lead' }] }), track = made.tracks[0];
    const dev = { inputId: 'i', inputLabel: '', outputId: 'o', outputLabel: '', channel: 0, sampleRate: 48000, bufferSize: 128, latencyMs: 0, spreadMs: 0, driftPpm: 0, measuredAt: '' };
    const wav = { encode: async (c) => new Uint8Array(c[0].buffer.slice(0)), decode: async (b) => ({ channels: [new Float32Array(b.buffer)], sr: 48000 }), ext: 'wav', mime: 'audio/wav' };
    const ids = [];
    for (let i = 0; i < 2; i += 1) ids.push((await m.T.saveTake(st, { session: made.id, track, channels: [new Float32Array(4800)], sr: 48000, at: 0, latencyMs: 0, driftPpm: 0, device: dev }, { codec: m.T.FLAC_CODEC ?? wav }).catch(async () => m.T.saveTake(st, { session: made.id, track, channels: [new Float32Array(4800)], sr: 48000, at: 0, latencyMs: 0, driftPpm: 0, device: dev }))).id);
    /* Everything but the review's own bookkeeping of steps, as it lies in the store. */
    const look = () => JSON.stringify(st.all().filter((e) => e.kind !== 'history').map((e) => { const { undo: _u, ...d } = e.data; return [e.id, e.kind, Object.fromEntries(Object.entries(d).filter(([, v]) => !(v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0)).sort(([a], [b]) => (a < b ? -1 : 1)))]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    const seg = (take, from, to) => ({ take, from, to, fadeMs: 10 });
    const edits = m.setNoteEdit(m.EMPTY_EDITS, 't1', { centerOffsetCents: 12 });
    await m.R.commitReview(st, track, { label: 'mark', marks: { m0: { kind: 'wrong', at: 1, made: '0', from: 0, to: 2, take: ids[0], state: 'open' } }, learn: { reactions: [{ id: 'x0', s: 0.9 }] } });
    const states = [look()];
    const steps = [
      { label: 'build', comp: { segments: [seg(ids[0], 0, 5), seg(ids[1], 5, 9)], auto: true }, edits: { [ids[0]]: edits } },
      { label: 'mark', marks: { m1: { kind: 'wrong', at: 3, made: '1', from: 2, to: 4, take: ids[1], note: 'n', state: 'open' } } },
      { label: 'answer', comp: { segments: [seg(ids[1], 0, 9)], auto: true }, answers: { q1: { from: 0, to: 2, kind: 'take', a: { take: ids[0] }, b: { take: ids[1] }, diff: { pitch: 1, timing: 0, stability: 0, tone: 0, cuts: 0, edits: 0 }, choice: 'b', context: 'alone', made: '2' } }, locks: { l1: { from: 0, to: 2, by: 'chosen', made: '2' } }, learn: { comparisons: [{ id: 'q1', diff: { pitch: 1, timing: 0, stability: 0, tone: 0, cuts: 0, edits: 0 }, won: 0 }] } },
      { label: 'mark', marks: { m1: null, m0: { kind: 'wrong', at: 1, made: '0', from: 0, to: 2, take: ids[0], state: 'fixed' } }, edits: { [ids[0]]: m.EMPTY_EDITS } },
      { label: 'move', at: { [ids[1]]: -0.03 }, set: { skipped: ['q9'] } }
    ];
    for (const s of steps) { await m.R.commitReview(st, track, s); states.push(look()); }
    let exact = 0;
    for (let i = steps.length - 1; i >= 0; i -= 1) { const u = await m.R.undoReview(st, track); if (u !== null && u.kept.length === 0 && look() === states[i]) exact += 1; }
    row('undo: every step back is exactly the state before (comp, edits, marks, answers, locks, moves, what was learned)', `${exact} of ${steps.length}`, '', 'all', exact === steps.length);
    row('undo: the editor\'s own history went back with it', m.loadHistory(st, ids[0]).past.length, 'steps', '0', m.loadHistory(st, ids[0]).past.length === 0);

    /* A comp changed by hand since stays. */
    await m.R.commitReview(st, track, steps[0]);
    await m.S.updateTrack(st, track, { comp: { segments: [seg(ids[0], 0, 9)], auto: false } });
    const u = await m.R.undoReview(st, track);
    row('undo: what the singer changed in the editor since stays', `${u?.kept.join()}, ${m.D.studioIndex(st).tracks.get(track).doc.comp?.segments.length} segment`, '', 'comp, 1 segment', u?.kept.join() === 'comp' && m.D.studioIndex(st).tracks.get(track).doc.comp?.segments.length === 1);

    /* Export and import; a deleted take. */
    for (const s of steps.slice(0, 3)) await m.R.commitReview(st, track, s);
    const { doc } = m.J.exportSession(st, made.id), name = Object.keys(doc.reviews)[0], out = doc.reviews[name];
    const other = new m.FileStore('studio-q', 'area-q'), files = new Map(Object.values(doc.takes).map((x) => [x.file.file, new Blob([new Uint8Array(8)])]));
    const back = await m.J.importSession(other, JSON.stringify(doc), files), ix = m.D.studioIndex(other), t2 = ix.tracksOf.get(back.session)[0], rv = ix.reviews.get(t2.id)?.doc;
    row('JSON: the review travels, its takes named and found again', `${Object.keys(rv?.marks ?? {}).length} marks, ${Object.keys(rv?.answers ?? {}).length} answer, ${Object.keys(rv?.locks ?? {}).length} lock`, '', 'marks 2, answers 1, locks 1; what was learned too', JSON.stringify(out).includes('@take-1-1') && !JSON.stringify(out).includes(ids[0]) && Object.keys(rv.marks).length === 2 && rv.answers.q1.b.take === t2.doc.takes[1] && Object.keys(rv.locks).length === 1 && [...ix.voices.values()].some((v) => v.doc.singer === true && v.doc.learned?.comparisons.length === 1));
    await m.T.deleteTake(st, ids[1]);
    const left = JSON.stringify(m.R.reviewOf(st, track));
    row('a deleted take: nothing in the review points to it', left.includes(ids[1]) ? 'still named' : 'clean', '', 'clean', !left.includes(ids[1]) && Object.keys(m.R.reviewOf(st, track).marks).length === 2);
    await m.S.deleteSession(st, made.id);
    row('a deleted session takes its reviews along', st.all().filter((e) => e.kind === 'review').length, '', '0', st.all().every((e) => e.kind !== 'review'));
  }

  /* ---- 8b. Entries from before the lines: they span the whole voice ---- */
  {
    const whole = { from: phrases[0].from, to: phrases[7].to }, noteOf = (i, k = 1) => factsAB.phrases[i].takes.find((t) => t.take === 'A').notes[k].id;
    const mark = (i, state, made) => ({ kind: 'wrong', at: phrases[i].to, made, ...whole, take: 'A', note: noteOf(i), state });
    const retake = { ...whole, by: 'me', state: 'open', reason: { key: 'asked', note: phrases[0].targets[1] }, rounds: 0, made: '1' };
    const old = { ...empty, retakes: { r: retake }, locks: { l: { ...whole, by: 'chosen', made: '3' } }, marks: { m5: mark(4, 'fixed', '2'), m7: mark(6, 'open', '4') } };
    const see = (review) => viewOf(factsAB, planAB.segments, review), list = (places, ok) => places.filter(ok).map((p) => p.index + 1).join(' ');
    const before = see(old), fitted = m.fittedTo(factsAB, old), next = m.withFitted(old, fitted), after = see(next), none = see(empty);
    const at = (x, i) => x.from === phrases[i].from && x.to === phrases[i].to;
    row('older entries, as they were kept: every line to sing again, every line locked', `${list(before, (p) => p.state === 'again')} / ${list(before, (p) => p.lock !== null)}`, '', 'all 8 / all 8', before.length === 8 && before.every((p) => p.state === 'again' && p.lock !== null));
    row('older entries: the retake goes to the line of its note, the lock to that of its mark, the open mark to its own', `${list(after, (p) => at(next.retakes.r, p.index))} / ${list(after, (p) => p.lock !== null)} / ${list(after, (p) => at(next.marks.m7, p.index))}`, '', '1 / 5 / 7',
      at(next.retakes.r, 0) && after[0].state === 'again' && list(after, (p) => p.lock !== null) === '5' && after[4].state === 'mine' && at(next.marks.m5, 4) && at(next.marks.m7, 6));
    row('older entries: all other lines stand as with an empty review', list(after, (p) => p.state !== none[p.index].state), '', 'only 1 5 may differ', after.every((p) => p.index === 0 || p.index === 4 || (p.state === none[p.index].state && p.lock === null)) && none[0].state !== 'again');
    const usual = { ...empty, retakes: { r: { ...retake, from: phrases[2].from, to: phrases[2].to } }, locks: { k: { from: phrases[3].from, to: phrases[3].to, by: 'kept', made: '1' } }, marks: { a: { ...mark(5, 'open', '1'), from: phrases[5].from, to: phrases[5].to } } };
    row('older entries: once put right nothing is left to do; a review of today is left alone', [m.fittedTo(factsAB, next), m.fittedTo(factsAB, usual), m.fittedTo(factsAB, empty)].map(String).join(' '), '', 'null null null', m.fittedTo(factsAB, next) === null && m.fittedTo(factsAB, usual) === null && m.fittedTo(factsAB, empty) === null);
    const { note: _n, ...noNote } = mark(4, 'left', '2');
    const unsure = [
      { ...empty, locks: { l: { ...whole, by: 'chosen', made: '3' }, l2: { ...whole, by: 'chosen', made: '4' } }, marks: { a: { ...mark(4, 'fixed', '2'), from: whole.from + 1 } } },
      { ...empty, locks: { l: { ...whole, by: 'kept', made: '3' } } }, { ...empty, locks: { l: { ...whole, by: 'chosen', made: '3' } }, marks: { a: noNote } }, { ...empty, retakes: { r: { ...retake, reason: { key: 'asked' } } } }
    ].map((x) => m.fittedTo(factsAB, x));
    row('older entries: what names no note stays as it is (locks without as many marks, kept, no note)', unsure.map((x) => (x === null ? 'null' : Object.keys(x.locks).length + Object.keys(x.retakes).length)).join(' '), '', '0 null null null', unsure[0] !== null && Object.keys(unsure[0].locks).length === 0 && unsure.slice(1).every((x) => x === null));

    /* The control room itself, over a review with two such locks (its facts put in by hand: there is no worker here). */
    const st = new m.FileStore('studio-o', 'area-o'), made = await m.S.createSession(st, { title: 'O', mode: 'free', tracks: [{ name: 'Alt', role: 'lead' }] }), track = made.tracks[0];
    await m.R.commitReview(st, track, { label: 'mark', retakes: old.retakes, locks: { ...old.locks, l3: { ...whole, by: 'chosen', made: '5' } }, marks: { ...old.marks, m3: mark(2, 'left', '1') } });
    const kept = () => JSON.stringify(m.R.reviewOf(st, track)), was = kept();
    const room = new m.ControlRoom(st, made.id, track, m.meterScore(96, 4, 4, 40), 60, false);
    for (let i = 0; i < 100 && room.facts === null; i += 1) await new Promise((r) => { setTimeout(r, 5); });
    room.facts = factsAB; room.targets = targets;
    const locked = () => list(room.view().places, (p) => p.lock !== null), opened = locked();
    row('older entries: opening the control room shows them put right and writes nothing', `${opened}, ${kept() === was ? 'unchanged' : 'written'}`, '', '3 5, unchanged', opened === '3 5' && kept() === was);
    await room.commit({ label: 'summary', set: { heard: 'x' }, quiet: true });
    row('older entries: a quiet write leaves them', m.R.reviewOf(st, track).locks.l.to === whole.to ? 'left' : 'changed', '', 'left', m.R.reviewOf(st, track).locks.l.to === whole.to);
    const start = kept();
    await room.release(4);
    const freed = m.R.reviewOf(st, track), left = Object.values(freed.locks);
    row('older entries: one line given back keeps the lock of the other; all are written with it', `${locked()}, ${left.length} lock`, '', '3, 1 lock', locked() === '3' && left.length === 1 && at(left[0], 2) && at(freed.retakes.r, 0) && m.fittedTo(factsAB, freed) === null);
    const again = room.view().retakes.find((r) => r.ids.includes('r'));
    await room.dropRetake(again);
    row('older entries: a step about one of them wins over putting it right', `${m.R.reviewOf(st, track).retakes.r.state}, line ${list(room.view().places, (p) => at(m.R.reviewOf(st, track).retakes.r, p.index))}`, '', 'dropped, line 1', m.R.reviewOf(st, track).retakes.r.state === 'dropped' && at(m.R.reviewOf(st, track).retakes.r, 0));
    await room.undo(); await room.undo();
    row('older entries: Undo brings back exactly what was there', kept() === start ? 'the same' : 'different', '', 'the same', kept() === start && locked() === '3 5');
    room.dispose();
  }

  /* ---- 9. A round of singing again: to the sample ---- */
  {
    const line = m.meterScore(96, 4, 4, 40), sr = 48000, bar = 4 * 60 / 96;
    let worst = 0, longest = 0, early = 1e9, onBeat = 0;
    const places = [[0, 2.2], [0.2, 2], [1.3, 4], [7.5, 11.25], [33.3333, 36.1]];
    for (const [from, to] of places) for (const latencyS of [0, 0.0098, 0.187]) {
      const p = m.roundPlan({ timeline: line, end: 100, from, to, latencyS, countInBars: 1 }), t0 = 5;
      /* The recorder starts at the first sample from `recordFrom` on. */
      const startAt = Math.ceil((t0 + p.recordFrom) * sr) / sr, at = m.placeTake(p, t0, startAt, latencyS * 1000);
      worst = Math.max(worst, (at - (from - m.REGIE.marginS)) * sr);
      longest = Math.max(longest, Math.abs((p.recordTo - p.recordFrom - (to - from) - 2 * m.REGIE.marginS) * sr));
      early = Math.min(early, p.lead + p.preRollS);
      const beats = p.preRollS / (60 / 96);
      if (Math.abs(beats - Math.round(beats)) < 1e-6 || p.playFrom <= 1e-9) onBeat += 1;
    }
    row('singing again: the first sample lies at the place minus its margin, the last one a margin after it', `${worst.toFixed(2)} / ${longest.toFixed(2)}`, 'samples', 'within 1', worst >= -1e-3 && worst <= 1.001 && longest <= 1);
    row('singing again: music (or a count-in) before the entrance, whole beats of it', `${early.toFixed(2)} s, ${onBeat} of 15`, '', `at least a bar (${bar} s); whole beats, or from the very beginning`, early >= bar - 1e-6 && onBeat === 15);
  }
  {
    const pl = (index, from, to, good, state = 'good') => ({ index, from, to, good, state });
    const s = m.sectionsOf([pl(0, 0, 3, 5), pl(1, 3.5, 6, 4), pl(2, 9, 12, 2, 'again'), pl(3, 12.4, 15, 3)], 2);
    /* 2026-12-29 — The stack of cards: on without deciding, round, an answer, a step back, a new card. */
    {
      const all = [{ id: 'c', at: 9 }, { id: 'a', at: 1 }, { id: 'b', at: 5 }], without = (...ids) => all.filter((x) => !ids.includes(x.id)), says = (t) => `${t.now}${m.placeIn(t).n}/${m.placeIn(t).of}`;
      const t0 = m.turned(null, all), t1 = m.stepped(t0, 1), t2 = m.turned(t1, without('b')), t3 = m.turned(t2, without('b', 'c')), t4 = m.turned(t3, without('b')), t5 = m.turned(t4, []);
      const got = [t0, t1, m.stepped(t0, -1), m.stepped(m.stepped(t1, 1), 1), t2, t3, t4].map(says).join(' '), want = 'a1/3 b2/3 c3/3 a1/3 c3/3 a1/3 c3/3';
      row('cards: next without an answer, round and round; an answer goes on, a step back brings its card back', `${got}; ${t5.now}, ${m.after(t3)}, ${m.after(t0)}`, '', `${want}; null, null, b`, got === want && t5.now === null && m.after(t3) === null && m.after(t0) === 'b' && m.turned(t1, all) === t1);
    }
    row('sections: apart where the voice rests a bar; enough takes; weak places named', s.map((x) => `${x.places.length}/${x.good}/${x.enough}/${x.weak}`).join(' '), '', '2/4/true/0 2/2/false/1', s.length === 2 && s[0].enough && !s[1].enough && s[1].weak === 1);
    const T = (index, lyric, syllabic) => ({ index, lyric, syllabic, start: index, end: index + 1, midi: 60 });
    const words = [T(0, 'zu', 'begin'), T(1, 'peł', 'middle'), T(2, undefined, undefined), T(3, 'nie', 'end'), T(4, 'Pan', 'single')];
    row('words: syllables joined, a melisma note keeps its word', `${m.phraseWords(words, [0, 1, 2, 3, 4])} · ${m.wordAt(words, 2)}`, '', 'zupełnie Pan · zupełnie', m.phraseWords(words, [0, 1, 2, 3, 4]) === 'zupełnie Pan' && m.wordAt(words, 2) === 'zupełnie');
  }

  /* ---- 10. All takes and the chosen version for another program ---- */
  {
    const sr = 8000, r = m.rng(4), noise = (n) => Float32Array.from({ length: n }, () => r() - 0.5);
    const takes = new Map([['a', { audio: noise(sr * 3), sr, at: 0 }], ['b', { audio: noise(sr * 2), sr, at: 1.5 }], ['c', { audio: noise(sr), sr, at: -0.25 }]]);
    const span = m.alignedSpan([...takes.values()].map((t) => ({ at: t.at, seconds: t.audio.length / sr, sr })), 48000);
    const files = [...takes].map(([id, t]) => [t, m.alignedTake(t, span)]), comp = m.alignedComp([{ take: 'a', from: 0, to: 2, fadeMs: 0 }, { take: 'b', from: 2, to: 3.5, fadeMs: 0 }], takes, span);
    const exact = files.every(([t, x]) => { const k = Math.round((t.at - span.from) * sr); return t.audio.every((v, i) => x[k + i] === v); });
    const inB = files[1][1].subarray(Math.round(2.3 * sr), Math.round(3.6 * sr)).every((v, i) => comp[Math.round(2.3 * sr) + i] === v);
    row('export: every take as sung and the chosen version begin together and are equally long', `${span.from} … ${span.to} s, ${exact ? 'exact' : 'changed'}`, '', '-0.25 … 3.5 s, exact', span.from === -0.25 && span.to === 3.5 && span.sr === sr && exact && inB && files.every(([, x]) => x.length === comp.length));
  }
  return rows;
}
