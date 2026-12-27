/**
 * 2026-12-25 — THE CANTORIUM'S AI BRIEF, CHECKED (area `aibrief` of `app-cantorium-check.mjs`; documentation/MCP.md "Cantorium"):
 * a studio in memory (`MemoryStore` with an in-memory file layer, as `store.mjs`), a session on the quartet fixture
 * (`fixtures/music/cantorium-quartet.musicxml`, attached as a Library score) with a bass and a soprano track. The bass take is the
 * bass voice sung by `synthVoice` — every note on time and in tune except one, sung 25 ct flat and 40 ms late — analysed end to end
 * (`analyseTake`) and its analysis cached; one other note gets a correction by hand. The soprano take has no analysis.
 *
 * The brief (`links/aiStudio.ts` → `links/aiBrief.ts`) must say that note as it was sung: its bar, its syllable, about −25 ct and
 * +40 ms, with an open suggestion; the corrected note with what remains; the soprano take as not analysed; a newer analysis version
 * as "version"; the note limit keeps the clearest problem and says how many it cut. The snapshot document carries no audio and no
 * file id. Measured rows: the note's cents and ms, the size of the snapshot and the time to build it.
 */

const SR = 48000;
const CONS_MS = { s: 100, sz: 120, t: 50, k: 55, p: 45, m: 70, n: 70, l: 60, w: 60 };
/** Polish spelling → the synthesiser's consonant and vowel of a syllable (as `align.mjs` sings the quartet). */
const INITIAL = [['sz', 'sz'], ['cz', 'sz'], ['ch', 'sz'], ['rz', 'sz'], ['dz', 't'], ['ś', 's'], ['s', 's'], ['c', 's'], ['ć', 's'], ['z', 's'], ['ż', 'sz'], ['ź', 's'], ['t', 't'], ['d', 't'], ['k', 'k'], ['g', 'k'], ['p', 'p'], ['b', 'p'], ['m', 'm'], ['n', 'n'], ['ń', 'n'], ['l', 'l'], ['ł', 'w'], ['w', 'w'], ['r', 'l'], ['h', 'sz'], ['f', 's']];
const VOWEL = { a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', y: 'y', ó: 'u', ą: 'o', ę: 'e' };

/** Sing timed notes exactly as written, except `errors` (index in the voice → { detune ct, lateMs }). */
function sing(tn, errors) {
  const cons = tn.map((t) => { const w = (t.lyric ?? '').toLowerCase(); const hit = INITIAL.find(([p]) => w.startsWith(p)); return hit === undefined ? undefined : hit[1]; });
  const vowel = tn.map((t) => { for (const ch of (t.lyric ?? '').toLowerCase()) if (VOWEL[ch] !== undefined) return VOWEL[ch]; return 'a'; });
  const onsets = [];
  tn.forEach((t, i) => {
    let on = t.start + (errors.get(i)?.lateMs ?? 0) / 1000;
    if (i > 0) on = Math.max(on, onsets[i - 1] + 0.12);
    onsets.push(Math.max(0.05 + (cons[i] === undefined ? 0 : 0.12), on));
  });
  return tn.map((t, i) => {
    const next = tn[i + 1];
    const joined = next !== undefined && Math.abs(next.start - t.end) < 1e-6;
    let end;
    if (joined && cons[i + 1] === undefined) end = onsets[i + 1];
    else if (joined) end = onsets[i + 1] - (CONS_MS[cons[i + 1]] ?? 70) / 1000 - 0.03;
    else end = t.end - 0.05;
    end = Math.max(end, onsets[i] + 0.1);
    const note = { midi: t.midi, start: onsets[i], end, vowel: vowel[i], detune: errors.get(i)?.detune ?? 0 };
    if (cons[i] !== undefined) { note.consonant = cons[i]; note.consonantMs = CONS_MS[cons[i]] ?? 70; }
    return note;
  });
}

export async function run(kit) {
  const A = kit.APP;
  const S = `${A}cantorium/store/`;
  const m = await kit.bundle(`
    export { createSession } from '${S}sessions'; export { attachScore } from '${S}score';
    export { saveTake, updateTake } from '${S}takes';
    export { saveAnalysis } from '${S}analysisCache';
    export { studioIndex } from '${S}docs';
    export { FLAC_CODEC } from '${S}audio';
    export { encodeFlac } from '${A}cantorium/dsp/codec/flac';
    export { analyseTake } from '${A}cantorium/dsp/pipeline';
    export { ANALYSIS_VERSION, EMPTY_EDITS } from '${A}cantorium/dsp/types';
    export { synthVoice } from '${A}cantorium/bench/synthVoice';
    export { beatsOf, beatSecondsOf, thresholdsOf } from '${A}cantorium/analysis/inputs';
    export { parseMusicXml } from '${A}music/score/musicxml';
    export { voicesOf, timedNotes } from '${A}music/score/tempo';
    export { loadStudioBrief } from '${A}cantorium/links/aiStudio';
    export { studioSnapshotDoc } from '${A}cantorium/links/aiBrief';
    export { commitReview } from '${S}review';
    import { MemoryStore } from '${A}cogita/memoryBase';
    import type { MediaRef } from '${A}cogita/schema';

    /** A store without a service that keeps files in memory (what the service would hold sealed). */
    export class FileStore extends MemoryStore {
      files = new Map<string, Blob>();
      override async upload(file: File): Promise<MediaRef> {
        const id = crypto.randomUUID();
        this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
        return { file: id, type: file.type.startsWith('audio/') ? 'audio' : 'document', name: file.name, mime: file.type, library: this.libraryId };
      }
      override async fileBlob(ref: MediaRef): Promise<Blob | null> { return this.files.get(ref.file) ?? null; }
      override async removeFiles(files: readonly MediaRef[]): Promise<void> { for (const f of files) this.files.delete(f.file); }
    }
  `, 'aibrief');

  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('aibrief', name, value, unit, limit, ok));
  /* The brief never reads audio: FLAC when it is built, else the bytes of a stand-in that is never decoded. */
  let codec = m.FLAC_CODEC;
  try { m.encodeFlac([new Float32Array(64)], SR, 24); } catch { codec = { mime: 'audio/wav', ext: 'wav', encode: async (ch) => new Uint8Array(ch[0].length * 3), decode: async () => { throw new Error('not read'); } }; }
  const device = { inputId: 'in-1', inputLabel: 'Interface 1', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 0, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };

  const { readFile } = await import('node:fs/promises');
  const xml = await readFile(`${kit.FIXTURES}/music/cantorium-quartet.musicxml`, 'utf8');
  const score = m.parseMusicXml(xml);
  const voices = m.voicesOf(score);
  const bass = voices.find((v) => /bas/i.test(v.name)) ?? voices.filter((v) => m.timedNotes(score, v.partId, v.voice).every((t) => t.unpitched !== true)).at(-1);
  const soprano = voices.find((v) => /sopran/i.test(v.name)) ?? voices[0];
  const tn = m.timedNotes(score, bass.partId, bass.voice);
  /* The note to sing wrong: in the middle of the piece, with a syllable that starts with a consonant (a clean onset), long enough. */
  const isCons = (t) => INITIAL.some(([p]) => (t.lyric ?? '').toLowerCase().startsWith(p));
  const k = tn.findIndex((t, i) => i >= tn.length / 3 && t.lyric !== undefined && isCons(t) && t.end - t.start >= 0.4);
  /* The note corrected by hand: a later one with a syllable. */
  const j = tn.findIndex((t, i) => i > k + 3 && t.lyric !== undefined && t.end - t.start >= 0.3);
  const label = (t) => score.measures.find((x) => x.index === t.measure)?.label ?? String(t.measure);
  row('fixture: bass voice, its notes, the wrong note', `${bass.name} (${bass.partId}/${bass.voice}), ${tn.length} notes, note ${k}: bar ${label(tn[k])} „${tn[k].lyric}”`, '', 'a bass voice with lyrics', k > 0 && j > k);

  /* -- the studio: a session on the quartet, a bass and a soprano track ---------------------------------------------------------- */
  const store = new m.FileStore('studio-ai', 'area-ai');
  const created = await m.createSession(store, {
    title: 'Wieczór', work: 'Pieśni wieczorne', number: 'Nr 3', mode: 'score',
    tracks: [{ name: 'Bas', role: 'bass', part: { partId: bass.partId, voice: bass.voice } }, { name: 'Sopran', role: 'lead', part: { partId: soprano.partId, voice: soprano.voice } }]
  });
  const [bassTrack, sopranoTrack] = created.tracks;
  await m.attachScore(store, created.id, new File([xml], 'cantorium-quartet.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }),
    { from: 'library', library: { libraryId: 'library-l', entryId: 'entry-score', fileId: 'f-1', version: '2026-12-01' } });
  const session = m.studioIndex(store).sessions.get(created.id).doc;

  const { audio } = m.synthVoice(sing(tn, new Map([[k, { detune: -25, lateMs: 40 }]])), { sr: SR, vibrato: { rate: 5.5, extent: 50 }, fine: 3, breathGap: 0.35, noiseDb: -70, seed: 7, formantScale: 0.9 });
  const thresholds = m.thresholdsOf(session);
  const t0 = performance.now();
  const analysis = m.analyseTake(audio, SR, { role: 'bass', targets: tn, beatSeconds: m.beatSecondsOf(m.beatsOf(score)), offset: 0, ...(thresholds === undefined ? {} : { thresholds }) });
  row('bass take analysed (pipeline, end to end)', (performance.now() - t0) / 1000, 's', `${(audio.length / SR).toFixed(0)} s of singing`, null);
  const take = await m.saveTake(store, { session: created.id, track: bassTrack, channels: [audio], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }, { codec });
  await m.saveAnalysis(store, take.id, analysis);
  const fixId = `t${tn[j].index}`;
  await m.updateTake(store, take.id, { edits: { ...m.EMPTY_EDITS, notes: { [fixId]: { centerOffsetCents: 10, byHand: true } } } });
  const quiet = new Float32Array(2 * SR);
  await m.saveTake(store, { session: created.id, track: sopranoTrack, channels: [quiet], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }, { codec });

  /* -- the brief ------------------------------------------------------------------------------------------------------------------- */
  const t1 = performance.now();
  const brief = await m.loadStudioBrief(store);
  const ms1 = performance.now() - t1;
  const t2 = performance.now();
  await m.loadStudioBrief(store);
  const ms2 = performance.now() - t2;
  const s = brief.sessions[0];
  const bt = s?.tracks.find((t) => t.id === bassTrack);
  const st = s?.tracks.find((t) => t.id === sopranoTrack);
  const id = `t${tn[k].index}`;
  const note = bt?.notes.find((n) => n.id === id);
  const sung = analysis.measures.find((x) => x.id === id);
  row('session: title, work, number, mode, A4, score from the Library (ids only)', s === undefined ? 'missing' : `${s.title} / ${s.work} / ${s.number}, ${s.mode}, ${s.a4} Hz, ${s.score?.from} ${s.score?.library?.entryId}`, '', 'Wieczór / Pieśni wieczorne / Nr 3, score, 440 Hz, library entry-score',
    s?.title === 'Wieczór' && s.work === 'Pieśni wieczorne' && s.number === 'Nr 3' && s.mode === 'score' && s.a4 === 440 && s.score?.from === 'library' && s.score.library?.entryId === 'entry-score' && s.score.measures === score.measures.length);
  row('bass track: role, score voice, the take that counts (analysed)', bt === undefined ? 'missing' : `${bt.role}, ${bt.voice}, lane ${bt.counts[0]?.lane} ${bt.counts[0]?.analysis}`, '', `bass, ${bass.name}, lane 1 ok`,
    bt?.role === 'bass' && bt.voice === bass.name && bt.counts.length === 1 && bt.counts[0].analysis === 'ok' && bt.counts[0].take === take.id);
  row('the wrong note: its bar and syllable', note === undefined ? 'not listed' : `bar ${note.bar}, beat ${note.beat}, „${note.syl}” (${note.words}), ${note.pitch}`, '', `bar ${label(tn[k])}, „${tn[k].lyric}”`,
    note !== undefined && note.bar === label(tn[k]) && note.syl === tn[k].lyric?.trim());
  row('the wrong note: pitch, sung 25 ct flat', note?.ct ?? 'none', 'ct', '−25 ± 6', note?.ct !== undefined && Math.abs(note.ct + 25) <= 6);
  row('the wrong note: onset, sung 40 ms late', note?.ms ?? 'none', 'ms', '+40 ± 15', note?.ms !== undefined && Math.abs(note.ms - 40) <= 15);
  row('the wrong note: the brief rounds the measured values (ct, ms integers)', `${sung?.pitchError?.toFixed(2)} ct → ${note?.ct}, ${sung?.onsetMs?.toFixed(2)} ms → ${note?.ms}`, '', 'integers',
    note !== undefined && Number.isInteger(note.ct) && Number.isInteger(note.ms) && note.ct === Math.round(sung.pitchError) && note.ms === Math.round(sung.onsetMs));
  row('the wrong note: open suggestions', note?.open?.map((o) => `${o.kind} ${o.strength} ${o.size} (${o.why})`).join('; ') ?? 'none', '', 'pitch (flat) open', note?.open?.some((o) => o.kind === 'pitch' && o.why.toLowerCase().includes('flat')) === true);
  const fixed = bt?.notes.find((n) => n.id === fixId);
  row('a note corrected by hand: the correction and what remains', fixed === undefined ? 'not listed' : `fix ${JSON.stringify(fixed.fix)}, ct ${fixed.ct} → ${fixed.after?.ct}`, '', 'fix ct +10 by hand, after = ct + 10',
    fixed?.fix?.ct === 10 && fixed.fix.byHand === true && fixed.after?.ct === (fixed.ct ?? NaN) + 10 && bt.corrected.notes >= 1 && bt.corrected.pitch?.notes >= 1);
  const listedIds = bt?.notes.map((n) => n.id) ?? [];
  row('bass track: notes listed of sung (only those with something to say)', `${listedIds.length} of ${bt?.stats.notes}`, '', `< ${bt?.stats.notes}`, bt !== undefined && listedIds.length < bt.stats.notes && listedIds.length > 0);
  row('bass track: stats (pitch mean |ct|, onset mean |ms|), open, todo', bt === undefined ? 'missing' : `${bt.stats.pitch?.meanAbs} ct, ${bt.stats.onset?.meanAbs} ms, open ${bt.open.total} (${bt.open.clear} clear), todo ${bt.todo.length}`, '', '', null);
  row('soprano take without analysis: said as missing', st?.counts.map((c) => c.analysis).join() ?? 'none', '', 'missing', st?.counts[0]?.analysis === 'missing' && st.notes.length === 0);
  const newer = await m.loadStudioBrief(store, {}, m.ANALYSIS_VERSION + 1);
  row('analysis of an older version: said as "version", no notes', newer.sessions[0]?.tracks.find((t) => t.id === bassTrack)?.counts[0]?.analysis ?? 'none', '', 'version',
    newer.sessions[0]?.tracks.find((t) => t.id === bassTrack)?.counts[0]?.analysis === 'version' && newer.sessions[0].tracks.every((t) => t.notes.length === 0));
  const one = (await m.loadStudioBrief(store, { notesPerTrack: 1 })).sessions[0]?.tracks.find((t) => t.id === bassTrack);
  const weightOf = (n) => (n.open?.some((o) => o.strength === 'clear') ? 3 : n.open !== undefined ? 2 : 1);
  const best = Math.max(...(bt?.notes ?? []).map(weightOf));
  row('note limit 1: the clearest problem stays, the cut is counted', one === undefined ? 'missing' : `${one.notes.length} kept (${one.notes[0]?.id}), cut ${one.cut}`, '', `1 kept, cut ${listedIds.length - 1}`,
    one?.notes.length === 1 && one.cut === listedIds.length - 1 && weightOf(one.notes[0]) === best);

  /* -- the control room --------------------------------------------------------------------------------------------------------------- */
  row('without the control room: nothing said about it', bt?.regie === undefined ? 'nothing' : 'something', '', 'nothing', bt !== undefined && bt.regie === undefined);
  const w = tn[k], p2 = tn[j];
  await m.commitReview(store, bassTrack, {
    label: 'mark', marks: { m1: { kind: 'wrong', at: w.start + 0.8, made: '2026-12-26T10:00:00Z', from: w.start - 1, to: w.end + 1, take: take.id, note: id, chips: ['low'], state: 'again' } },
    retakes: { r1: { from: w.start - 1, to: w.end + 1, by: 'me', state: 'open', reason: { key: 'flat', note: w.index }, rounds: 0, made: '2026-12-26T10:00:05Z' } },
    answers: { q1: { from: p2.start, to: p2.end, kind: 'edit', a: { take: take.id, strength: 1 }, b: { take: take.id, strength: 0 }, diff: { pitch: 1, timing: 0, stability: 0, tone: 0, cuts: 0, edits: -1 }, choice: 'b', context: 'alone', made: '2026-12-26T10:01:00Z' } },
    locks: { l1: { from: p2.start, to: p2.end, by: 'chosen', made: '2026-12-26T10:01:00Z' } },
    set: { summary: { at: '2026-12-26T10:02:00Z', minutes: 6, phrases: [{ from: w.start - 1, to: w.end + 1, words: 'to był on', state: 'again', take: 1, score: 58 }], questions: [{ from: p2.start, kind: 'take', a: 1, b: 2 }] } }
  });
  const rg = (await m.loadStudioBrief(store)).sessions[0]?.tracks.find((t) => t.id === bassTrack)?.regie;
  row('the control room: phrase, mark with its chip, place to sing again with its reason, question, decision', JSON.stringify(rg).slice(0, 400), '', `bar ${label(tn[k])}; flat on „${w.lyric}”; as sung`,
    rg?.phrases?.[0]?.state === 'again' && rg.phrases[0].words === 'to był on' && rg.marks?.[0]?.chips?.[0] === 'low' && rg.marks[0].syl === w.lyric.trim() && rg.singAgain?.length === 1 && rg.singAgain[0].why === 'flat' && rg.singAgain[0].askedBy === 'singer'
    && rg.questions?.[0]?.between === 'take' && rg.decided?.[0]?.answer === 'as sung' && rg.minutesLeft === 6 && !JSON.stringify(rg).includes(take.id));

  /* -- the snapshot document --------------------------------------------------------------------------------------------------------- */
  const doc = m.studioSnapshotDoc(store.libraryId, 'Chór', '2026-12-25T12:00:00Z', brief);
  const json = JSON.stringify(doc);
  /* For a look at what the service gets (e.g. to feed `AiMcpTools.CantoriumOf` by hand): CANTORIUM_AIBRIEF_OUT=<file>. */
  if (process.env.CANTORIUM_AIBRIEF_OUT) await (await import('node:fs/promises')).writeFile(process.env.CANTORIUM_AIBRIEF_OUT, json);
  const files = [...store.files.keys()];
  const leaks = files.filter((f) => json.includes(f));
  row('snapshot: v 2, part studio, one light entry per session, the brief in studio', `v ${doc.v}, ${doc.part}, ${doc.entries.length} entry (${doc.entries[0]?.kind})`, '', 'v 2, studio, 1 entry (session)',
    doc.v === 2 && doc.part === 'studio' && doc.entries.length === 1 && doc.entries[0].kind === 'session' && doc.entries[0].id === created.id && doc.studio === brief);
  row('snapshot: no audio, no file id (takes, analyses, score)', leaks.length === 0 ? 'none' : `${leaks.length} file id(s)`, '', 'none', leaks.length === 0 && !/"(channels|audio|samples)"\s*:/.test(json));
  row('snapshot size (JSON, one session, 2 tracks)', json.length / 1024, 'KiB', '', null);
  row('building the brief: first time / again (digests and score kept per tab)', `${ms1.toFixed(0)} / ${ms2.toFixed(0)}`, 'ms', '', null);
  row('the wrong note in the brief', note === undefined ? 'none' : JSON.stringify(note), '', '', null);
  return rows;
}
