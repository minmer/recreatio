/**
 * 2026-12-27 — ONE WORD, KEEP OR DISCARD, ANOTHER OCTAVE (area `places` of `app-cantorium-check.mjs`; documentation/CANTORIUM.md "Places",
 * "Keep or discard", "Rows: voice, singer, octave"). Artificial voices, invented words.
 *
 *   octave      a take sung an octave lower as a whole is judged as the same take sung as written; one note that jumps is still seen;
 *               a take put half a line off is still found, in either octave.
 */
export async function run(kit) {
  const A = `${kit.APP}cantorium/`;
  const m = await kit.bundle(`
export { synthVoice, rng } from '${A}bench/synthVoice';
export { analyseTake } from '${A}dsp/pipeline';
export { matchOf, rematchShift } from '${A}dsp/regie/tone';
export { factsOf } from '${A}dsp/takes';
export { SOLO_THRESHOLDS } from '${A}dsp/types';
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
  return rows;
}
