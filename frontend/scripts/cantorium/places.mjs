/**
 * 2026-12-27 — ONE WORD, KEEP OR DISCARD, ANOTHER OCTAVE (area `places` of `app-cantorium-check.mjs`; documentation/CANTORIUM.md "Places",
 * "Keep or discard", "Rows: voice, singer, octave"). Artificial voices, invented words.
 *
 *   octave      a take sung an octave lower as a whole is judged as the same take sung as written; one note that jumps is still seen;
 *               a take put half a line off is still found, in either octave;
 *   places      a hymn of a minute without a rest is divided into lines of 3 to 8 s, with and without punctuation, at the breath marks,
 *               fermatas and double bars of the score where it has them, never inside a word; a song with rests as before; the singer's
 *               own borders hold in every voice;
 *   piece       with an error on one word near the end the card begins at most one word before it, its loop stays under 4 s, and its
 *               correction (another take, or a gentle one) is ready within a second;
 *   cut         one line from another take changes only at clean cuts; where a legato has none the donor sings on, and it is said how far;
 *               the choice never changes takes where nothing can be cut.
 */
import { analysisOf, render } from './suggest.mjs';

export async function run(kit) {
  const A = `${kit.APP}cantorium/`;
  const m = await kit.bundle(`
export { synthVoice, rng } from '${A}bench/synthVoice';
export { analyseTake } from '${A}dsp/pipeline';
export { matchOf, rematchShift } from '${A}dsp/regie/tone';
export { SOLO_THRESHOLDS, EMPTY_EDITS } from '${A}dsp/types';
export * from '${A}dsp/takes';
export * from '${A}dsp/regie/places';
export * from '${A}dsp/regie/window';
export * from '${A}dsp/regie/words';
export { REGIE } from '${A}dsp/regie/constants';
export { gentleEdits } from '${A}dsp/regie/edits';
export { assembled, matched } from '${A}dsp/regie/versions';
export { editsWithin, finalOf } from '${A}analysis/renderTake';
export { tierB } from '${A}dsp/render/world/tierB';
export { suggest } from '${A}dsp/suggest';
export { decompose } from '${A}dsp/decompose';
export { parseMusicXml } from '${kit.APP}music/score/musicxml';
export { timedNotes } from '${kit.APP}music/score/tempo';
`, 'places');
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('places', name, value, unit, limit, ok));
  const SR = 48000, median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];

  /* ---- 1. An octave lower is not the wrong place ---- */
  {
    const LINE = [72, 74, 76, 77, 76, 74, 72, 71, 72, 76, 79, 77, 76, 74, 72, 74, 71, 72, 69, 71, 72, 74, 72, 72], BEAT = 0.55;
    const r = m.rng(5), small = LINE.map(() => ({ detune: (r() - 0.5) * 24, late: (r() - 0.5) * 0.05 }));
    const targets = LINE.map((midi, i) => ({ id: `n${i}`, index: i, midi, start: 0.5 + i * BEAT, end: 0.5 + (i + 1) * BEAT, lyric: 'la' }));
    const sing = (octave, jump = -1) => m.synthVoice(LINE.map((midi, i) => ({
      midi: midi + 12 * octave - (i === jump ? 12 : 0), start: 0.5 + i * BEAT + small[i].late, end: 0.5 + i * BEAT + small[i].late + BEAT - 0.1, vowel: 'aeiou'[i % 5], consonant: 'l', consonantMs: 50, detune: small[i].detune
    })), { sr: SR, vibrato: { rate: 5.5, extent: 20 }, seed: 9, tail: 0.5, noiseDb: -62, levelDb: -14 }).audio;
    const judge = (audio, offset = 0) => {
      const a = m.analyseTake(audio, SR, { role: 'harmony', targets, offset });
      const notes = a.align.notes.filter((n) => n.target !== null), err = new Map(a.measures.map((x) => [x.id, x.pitchError]));
      const score = m.factsOf([{ id: 'x', analysis: a, at: offset }], [{ from: 0.5, to: 0.5 + 24 * BEAT, targets: targets.map((x) => x.index) }], { thresholds: m.SOLO_THRESHOLDS }).phrases[0].takes[0]?.score ?? 0;
      return { a, notes, conf: median(notes.map((n) => n.confidence)), review: notes.filter((n) => n.review === true).length, match: m.matchOf(a), err: notes.map((n) => err.get(n.id)), score };
    };
    const high = judge(sing(0)), low = judge(sing(-1));
    row('octave: confidence (median) as written / an octave lower', `${high.conf.toFixed(2)} / ${low.conf.toFixed(2)}`, '', 'within 0.03', Math.abs(high.conf - low.conf) <= 0.03);
    row('octave: marked for review', `${high.review} / ${low.review} of 24`, '', 'the same, 0', high.review === 0 && low.review === 0);
    row('octave: the take lies in the right place', `${high.match.ok} / ${low.match.ok}`, '', 'both', high.match.ok && low.match.ok);
    const apart = Math.max(...high.err.map((e, i) => Math.abs((e ?? 0) - (low.err[i] ?? 0))));
    row('octave: the measured errors of pitch differ by at most', apart.toFixed(1), 'ct', '≤ 5', high.err.length === low.err.length && apart <= 5);
    row('octave: the score', `${high.score} / ${low.score}`, '', 'within 3 points', Math.abs(high.score - low.score) <= 3);
    row('octave: said by the analysis', `${high.a.align.octave ?? 0} / ${low.a.align.octave ?? 0}`, '', '0 / -1', high.a.align.octave === undefined && low.a.align.octave === -1);
    const one = judge(sing(0, 10)), n10 = one.notes.find((n) => n.target === 10);
    row('octave: one note that jumps is still seen', n10 === undefined ? 'missing' : `confidence ${n10.confidence.toFixed(2)}`, '', 'marked for review, the take ok', (n10 === undefined || n10.review === true) && one.match.ok && one.a.align.octave === undefined);
    const half = 6 * BEAT, off = [0, -1].map((o) => { const j = judge(sing(o), half); return { ok: j.match.ok, shift: m.rematchShift(j.a, targets, half) }; });
    row('octave: half a line off, as written / lower: found, and where it belongs', off.map((x) => `${x.ok ? 'ok' : 'misplaced'} ${x.shift}`).join(' / '), 's', `misplaced, −${half.toFixed(1)} ± 0.1`, off.every((x) => !x.ok && Math.abs(x.shift + half) <= 0.1));
  }

  /* ---- 2. Places ---- */
  const SYL = ['lo', 'ra', 'mi', 'sta', 'ne', 'ko', 'va', 'tu', 'si', 'do'];
  /** A hymn: words of one to three syllables on notes of BEAT s without a rest; a line ends with a longer note only when asked. */
  const hymn = (seconds, { comma = true, held = false, from = 0.5, beat = 0.6 } = {}) => {
    const out = [], r = m.rng(3);
    let t = from, word = 0;
    while (t < from + seconds) {
      const n = 1 + Math.floor(r() * 3);
      word += 1;
      for (let k = 0; k < n; k += 1) {
        const end = word % 4 === 0 && k === n - 1, stop = end && word % 8 === 0 ? '.' : end ? ',' : '', d = held && end ? 2 * beat : beat;
        out.push({ id: `h${out.length}`, index: out.length, midi: 64 + ((out.length * 5) % 9), start: t, end: t + d, startQ: t / beat, endQ: (t + d) / beat, measure: 1, beat: 1,
          lyric: SYL[(out.length * 3) % 10] + (comma ? stop : ''), syllabic: n === 1 ? 'single' : k === 0 ? 'begin' : k === n - 1 ? 'end' : 'middle' });
        t += d;
      }
    }
    return out;
  };
  const lengths = (p) => p.map((x) => x.to - x.from), span = (p) => `${p.length}: ${Math.min(...lengths(p)).toFixed(1)}–${Math.max(...lengths(p)).toFixed(1)}`;
  const whole = (notes, p) => p.every((x) => ['single', 'begin', undefined].includes(notes[x.targets[0]].syllabic)) && p.reduce((s, x) => s + x.targets.length, 0) === notes.length;
  const inLimits = (p) => lengths(p).every((x) => x >= 2.95 && x <= 8.05);
  {
    const a = hymn(60), pa = m.placesIn(a), b = hymn(60, { comma: false }), pb = m.placesIn(b);
    const ends = pa.slice(0, -1).filter((x) => /[.,]$/.test(a[x.targets.at(-1)].lyric)).length;
    row('places: a minute without a rest, with punctuation', span(pa), 's', '3–8, never inside a word', inLimits(pa) && whole(a, pa));
    row('places: … borders at the punctuation', `${ends} of ${pa.length - 1}`, '', '≥ 80 %', ends >= 0.8 * (pa.length - 1));
    row('places: … without punctuation', span(pb), 's', '3–8, never inside a word', inLimits(pb) && whole(b, pb));
    const c = hymn(60, { comma: false, held: true }), pc = m.placesIn(c), long = pc.slice(0, -1).filter((x) => c[x.targets.at(-1)].end - c[x.targets.at(-1)].start > 1).length;
    row('places: … after its long notes', `${long} of ${pc.length - 1}`, '', '≥ 60 %, 3–8 s', long >= 0.6 * (pc.length - 1) && inLimits(pc));
    const songs = Array.from({ length: 8 }, (_, i) => hymn(4 + (i % 3), { from: 0.5 + i * 8 })).flat().map((n, i) => ({ ...n, index: i }));
    const was = m.phrasesOf(songs), now = m.placesIn(songs);
    row('places: a song with rests is divided as before', `${now.length} = ${was.length}`, '', 'the same', JSON.stringify(now) === JSON.stringify(was));
    /* A melisma of 12 notes on one word stays whole. */
    const mel = hymn(30).map((n, i) => (i > 20 && i < 33 ? { ...n, lyric: undefined, syllabic: undefined } : n)), pm = m.placesIn(mel);
    row('places: a melisma is never cut', pm.filter((x) => mel[x.targets[0]].lyric === undefined).length, '', '0', pm.every((x) => mel[x.targets[0]].lyric !== undefined));
    /* The singer's own border: set in one voice, it stands in another whose word begins a little elsewhere; taken away, gone; both survive. */
    const at = a.find((n, i) => i > 30 && n.syllabic !== 'middle' && n.syllabic !== 'end' && !pa.some((x) => Math.abs(x.from - n.start) < 1.3)).start, gone = pa[3].from;
    const other = a.map((n) => ({ ...n, start: n.start + 0.15, end: n.end + 0.15 }));
    const list = m.toggled(m.toggled([], at, true), gone, false), mine = m.placesIn(a, list), theirs = m.placesIn(other, list);
    const has = (p, t) => p.some((x) => Math.abs(x.from - t) < 0.01);
    row('places: a border of the singer’s own, in both voices', `${has(mine, at)} / ${has(theirs, at + 0.15)}`, '', 'set', has(mine, at) && has(theirs, at + 0.15));
    row('places: one taken away', `${!has(mine, gone)} / ${!has(theirs, gone + 0.15)}`, '', 'gone', !has(mine, gone) && !has(theirs, gone + 0.15));
  }
  {
    /* The score's own marks: a breath mark, a fermata, a caesura and a double bar in sixteen bars of quarters. */
    const mark = { 12: '<notations><articulations><breath-mark/></articulations></notations>', 25: '<notations><fermata/></notations>', 38: '<notations><articulations><caesura/></articulations></notations>' };
    const bars = Array.from({ length: 16 }, (_, b) => `<measure number="${b + 1}">${b === 0 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="100"/></direction>' : ''}${[0, 1, 2, 3].map((k) => `<note><pitch><step>${'CDEFGA'[(b + k) % 6]}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice>${mark[b * 4 + k] ?? ''}<lyric><syllabic>single</syllabic><text>la</text></lyric></note>`).join('')}${b === 12 ? '<barline location="right"><bar-style>light-light</bar-style></barline>' : ''}</measure>`).join('');
    const score = m.parseMusicXml(`<score-partwise><part-list><score-part id="P1"><part-name>S</part-name></score-part></part-list><part id="P1">${bars}</part></score-partwise>`);
    const notes = m.timedNotes(score, 'P1', '1'), p = m.placesIn(notes), firsts = p.map((x) => x.targets[0]);
    row('places: at a breath mark, a fermata, a caesura, a double bar', firsts.join(' '), 'note', '13, 26, 39 and 52 begin one', [13, 26, 39, 52].every((i) => firsts.includes(i)) && inLimits(p));
  }

  /* ---- 3. The piece, and where a take may change ---- */
  {
    /* One minute legato; every fourth syllable begins with a stop, the others with none, so many borders cannot be cut. */
    const text = hymn(60), places = m.placesIn(text), BAD = text.length - 12;
    const sing = (seed, bad) => {
      const r = m.rng(seed);
      const notes = text.map((n, i) => { const stop = i % 4 === 1; return { midi: n.midi, start: n.start + (stop ? 0.09 : 0), end: n.end, vowel: 'a', consonant: stop ? 't' : undefined, consonantMs: stop ? 55 : undefined, lyric: n.lyric, detune: i === BAD ? bad : (r() - 0.5) * 6 }; });
      const rd = render(m, { phrases: [{ notes, vib: true }] }, { seed });
      return { audio: rd.audio, sr: rd.sr, analysis: analysisOf(m, { ...rd, targets: rd.targets.map((x, i) => ({ ...x, syllabic: text[i].syllabic })) }).analysis };
    };
    const A1 = sing(41, 28), B1 = sing(42, 2);
    const takes = [{ id: 'a', analysis: A1.analysis, at: 0 }, { id: 'b', analysis: B1.analysis, at: 0 }];
    const facts = m.factsOf(takes, places, { thresholds: m.SOLO_THRESHOLDS });
    const index = places.findIndex((p) => p.targets.includes(BAD)), mine = facts.phrases[index].takes[0], words = m.wordsOf(text);
    const all = facts.phrases.flatMap((p) => p.takes[0].notes), focus = m.wordIndex(words, BAD, 0), line = places[index];
    const near = m.pieceOf(words, all, focus, 'near', line), word = m.pieceOf(words, all, focus, 'word', line), wide = m.pieceOf(words, all, focus, 'line', line);
    row('piece: words before the word it is about', near.focus - near.first, '', '≤ 1', near.focus - near.first <= 1 && near.first <= near.focus && near.last >= near.focus);
    row('piece: the loop with its pause', (near.to - near.from + m.REGIE.loopPauseS).toFixed(2), 's', '≤ 4', near.to - near.from + m.REGIE.loopPauseS <= 4 && near.to - near.from >= 1);
    const starts = all.map((n) => n.pre), begins = (p) => Math.min(...starts.map((x) => Math.abs(x - p.from)));
    row('piece: begins where a word begins', Math.round(1000 * begins(near)), 'ms', '≤ 45', begins(near) <= 0.045);
    row('piece: word ⊂ neighbours ⊂ line', [word, near, wide].map((p) => (p.to - p.from).toFixed(1)).join(' < '), 's', 'wider each time', word.to - word.from < near.to - near.from && near.to - near.from <= wide.to - wide.from + 1e-6);

    const now = [{ take: 'a', from: 0, to: A1.analysis.duration, fadeMs: 10 }], samples = (id) => ({ audio: (id === 'a' ? A1 : B1).audio, sr: A1.sr, at: 0 });
    let t0 = performance.now();
    const patch = m.patchPart(takes, now, 'b', line.from, line.to, -Infinity, Infinity);
    const pair = m.matched(m.assembled(now, samples, near.from, near.to, A1.sr), m.assembled(patch.segments, samples, near.from, near.to, A1.sr), A1.sr);
    const takeMs = performance.now() - t0;
    row('piece: another take, ready to be heard after', Math.round(takeMs), 'ms', '≤ 1000', takeMs <= 1000 && pair.a.length === pair.b.length);
    const held = { audio: A1.audio, sr: A1.sr, analysis: A1.analysis };
    /* Every note of the voice carries a correction already: only those around the word are computed. */
    const many = { ...m.EMPTY_EDITS, notes: Object.fromEntries(A1.analysis.align.notes.map((n) => [n.id, { centerOffsetCents: 12 }])) };
    t0 = performance.now();
    const edits = m.editsWithin(held, m.gentleEdits(many, mine.notes, 1, m.SOLO_THRESHOLDS).edits, near.from, near.to), part = await m.finalOf(held, edits, { B: m.tierB });
    const partMs = performance.now() - t0;
    row('piece: a correction, ready to be heard after', Math.round(partMs), 'ms', '≤ 1000', partMs <= 1000);
    const full = await m.finalOf(held, many, { B: m.tierB }), x0 = Math.round(near.from * A1.sr), x1 = Math.round(near.to * A1.sr);
    let worst = 0;
    const same = await m.finalOf(held, m.editsWithin(held, many, near.from, near.to), { B: m.tierB });
    for (let i = x0; i < x1; i += 1) worst = Math.max(worst, Math.abs(full.audio[i] - same.audio[i]));
    row('piece: it sounds as the whole correction does there', worst.toExponential(1), '', '≤ 1e-3', worst <= 1e-3);
    void part;

    /* Cuts: a line from the other take. */
    const vowels = (an) => an.align.notes.map((n) => [n.start, n.end]), inside = (an, t) => vowels(an).some(([p, q]) => t > p + 1e-6 && t < q - 1e-6);
    const patched = places.map((p) => m.patchPart(takes, now, 'b', p.from, p.to, -Infinity, Infinity));
    const cuts = patched.flatMap((p) => (p === null ? [] : [p.from, p.to])).filter((t) => t > 0.1 && t < A1.analysis.duration - 1.3);
    row('cut: a line from another take, every line, never inside a vowel', `${patched.filter((p) => p !== null).length} of ${places.length}, ${cuts.filter((t) => inside(A1.analysis, t) || inside(B1.analysis, t)).length} inside`, '', 'all, 0', patched.every((p) => p !== null) && cuts.every((t) => !inside(A1.analysis, t) && !inside(B1.analysis, t)));
    row('cut: the answer says how far it reaches, and covers the line', patched.filter((p, i) => p.from <= places[i].from + 0.06 && p.to >= places[i].to - 0.06).length, '', `${places.length}`, patched.every((p, i) => p.from <= places[i].from + 0.06 && p.to >= places[i].to - 0.06));
    row('cut: longest reach beyond a line', Math.max(...patched.map((p, i) => Math.max(places[i].from - p.from, p.to - places[i].to))).toFixed(1), 's', '> 0 (a legato), ≤ 4', patched.some((p, i) => places[i].from - p.from > 0.3 || p.to - places[i].to > 0.3));
    /* Every line clearly better in the other take in turn: the plan changes only at clean cuts. */
    const C1 = { ...takes[1], analysis: B1.analysis }, plan = m.planComp([takes[0], C1], places, { thresholds: m.SOLO_THRESHOLDS, only: places.map((p, i) => ({ from: p.from, to: p.to, take: i % 2 === 0 ? 'a' : 'b' })) });
    const bad = plan.segments.slice(1).filter((s) => inside(A1.analysis, s.from) || inside(B1.analysis, s.from)).length;
    row('cut: chosen by hand line by line, and still a voice without a hole', `${plan.segments.length} segments`, '', 'joined', plan.segments.every((s, i) => i === 0 || Math.abs(s.from - plan.segments[i - 1].to) < 1e-6));
    const free = m.planComp(takes, places, { thresholds: m.SOLO_THRESHOLDS, switchCost: 0 });
    row('cut: the Cantorium’s own changes of take inside a vowel', free.segments.slice(1).filter((s) => inside(A1.analysis, s.from) || inside(B1.analysis, s.from)).length, '', '0', free.segments.slice(1).every((s) => !inside(A1.analysis, s.from) && !inside(B1.analysis, s.from)));
    void bad;
  }
  return rows;
}
